// T-SEC01-04 — catalog sweep (AC-39 sweep part; REQ-SEC-03; ADR-008 §4–5; REC-AUDIT-002 F-09).
// Lists every privilege PUBLIC, anon and authenticated hold on the tables, views, sequences, columns and functions of
// schema public, every default privilege granted to them (explicit rows of pg_default_acl, and the built-in defaults
// of the migration role and of every owner of public objects where no global row replaces them), and every privilege
// anon or authenticated hold effectively (through PUBLIC or role membership). Compares them with the declared catalog
// app/tests/privilege-catalog.ts: any privilege outside it, and any declared privilege the database does not hold,
// fails. Also: role changes in the tests happen only inside asRole (tests/db.ts).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { open, type Db } from "./db";
import { PRIVILEGE_CATALOG, type CatalogEntry } from "./privilege-catalog";

type Held = { grantee: string; kind: string; object: string; privilege: string; source: string };
const GRANTEES = ["PUBLIC", "anon", "authenticated"] as const;
const key = (e: { grantee: string; kind: string; object: string; privilege: string }) => `${e.kind}|${e.grantee}|${e.object}|${e.privilege}`;
const KIND: Record<string, string> = { r: "table", p: "table", v: "view", m: "materialized view", f: "foreign table", S: "sequence" };
const DEFAULT_WHAT: Record<string, string> = { r: "tables", S: "sequences", f: "functions" };
const ACLDEFAULT_CODE: Record<string, string> = { r: "r", S: "s", f: "f" };   // pg_default_acl objtype → acldefault() code

// aclexplode() rows for the three grantees; grantee 0 is PUBLIC.
const GRANTEE_SQL = `case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end`;
const GRANTEE_FILTER = `(a.grantee = 0 or a.grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated')))`;

/** Everything the three grantees hold in schema public, read from the system catalog. */
export async function heldPrivileges(db: Db): Promise<Held[]> {
  const out: Held[] = [];
  const rel = await db.query<{ relkind: string; object: string; grantee: string; privilege: string }>(`
    select c.relkind::text as relkind, n.nspname || '.' || c.relname as object, ${GRANTEE_SQL} as grantee, a.privilege_type as privilege
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(coalesce(c.relacl, acldefault((case when c.relkind = 'S' then 's' else 'r' end)::"char", c.relowner))) a
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f', 'S') and ${GRANTEE_FILTER}`);
  for (const r of rel.rows) out.push({ grantee: r.grantee, kind: KIND[r.relkind], object: r.object, privilege: r.privilege, source: "acl" });

  const col = await db.query<{ object: string; grantee: string; privilege: string }>(`
    select n.nspname || '.' || c.relname || '.' || att.attname as object, ${GRANTEE_SQL} as grantee, a.privilege_type as privilege
    from pg_attribute att join pg_class c on c.oid = att.attrelid join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(att.attacl) a
    where n.nspname = 'public' and att.attnum > 0 and not att.attisdropped and att.attacl is not null and ${GRANTEE_FILTER}`);
  for (const r of col.rows) out.push({ grantee: r.grantee, kind: "column", object: r.object, privilege: r.privilege, source: "acl" });

  const fn = await db.query<{ object: string; grantee: string; privilege: string; is_trigger: boolean }>(`
    select n.nspname || '.' || p.proname || '(' || oidvectortypes(p.proargtypes) || ')' as object, ${GRANTEE_SQL} as grantee,
           a.privilege_type as privilege, p.prorettype = 'trigger'::regtype as is_trigger
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f'::"char", p.proowner))) a
    where n.nspname = 'public' and ${GRANTEE_FILTER}`);
  for (const r of fn.rows) out.push({ grantee: r.grantee, kind: "function", object: r.object, privilege: r.privilege, source: r.is_trigger ? "acl (trigger function)" : "acl" });

  // Explicit default privileges: rows for schema public and global rows (namespace 0), any owner role.
  const def = await db.query<{ role: string; schema: string; objtype: string; grantee: string; privilege: string }>(`
    select pg_get_userbyid(d.defaclrole) as role, coalesce(n.nspname, '*') as schema, d.defaclobjtype::text as objtype,
           ${GRANTEE_SQL} as grantee, a.privilege_type as privilege
    from pg_default_acl d left join pg_namespace n on n.oid = d.defaclnamespace
    cross join lateral aclexplode(d.defaclacl) a
    where (d.defaclnamespace = 0 or n.nspname = 'public') and d.defaclobjtype in ('r', 'S', 'f') and ${GRANTEE_FILTER}`);
  for (const r of def.rows) out.push({ grantee: r.grantee, kind: "default", object: `default:${r.role}:${r.schema}:${DEFAULT_WHAT[r.objtype]}`, privilege: r.privilege, source: "pg_default_acl" });

  // Built-in defaults (no global pg_default_acl row replaces them) of the migration role and of every owner of
  // objects in public — e.g. EXECUTE to PUBLIC on every new function. A per-schema row can only add to these.
  const builtin = await db.query<{ role: string; objtype: string; grantee: string; privilege: string }>(`
    with owners as (
      select current_user::name as role
      union select pg_get_userbyid(c.relowner) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public'
      union select pg_get_userbyid(p.proowner) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'),
    kinds(objtype, code) as (values ('r', 'r'), ('S', 's'), ('f', 'f'))
    select o.role, k.objtype, ${GRANTEE_SQL} as grantee, a.privilege_type as privilege
    from owners o cross join kinds k
    cross join lateral aclexplode(acldefault(k.code::"char", (select oid from pg_roles where rolname = o.role))) a
    where not exists (select 1 from pg_default_acl d where d.defaclrole = (select oid from pg_roles where rolname = o.role)
                        and d.defaclnamespace = 0 and d.defaclobjtype::text = k.objtype)
      and ${GRANTEE_FILTER}`);
  for (const r of builtin.rows) out.push({ grantee: r.grantee, kind: "default", object: `default:${r.role}:*:${DEFAULT_WHAT[r.objtype]}`, privilege: r.privilege, source: `built-in default (${ACLDEFAULT_CODE[r.objtype]})` });
  return out;
}

/** Privileges anon/authenticated hold *effectively* (via PUBLIC, membership or a direct grant) on public objects. */
async function effectivePrivileges(db: Db): Promise<Held[]> {
  const v = (await db.query<{ n: number }>(`select current_setting('server_version_num')::int as n`)).rows[0].n;
  const tablePrivs = ["SELECT", "INSERT", "UPDATE", "DELETE", "TRUNCATE", "REFERENCES", "TRIGGER", ...(v >= 170000 ? ["MAINTAIN"] : [])];
  const r = await db.query<{ grantee: string; relkind: string; object: string; privilege: string }>(`
    select g.rolname as grantee, c.relkind::text as relkind, n.nspname || '.' || c.relname as object, p.priv as privilege
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) g
    cross join unnest($1::text[]) as p(priv)
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and has_table_privilege(g.rolname, c.oid, p.priv)
    union all
    select g.rolname, 'S', n.nspname || '.' || c.relname, p.priv
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) g
    cross join unnest(array['USAGE', 'SELECT', 'UPDATE']) as p(priv)
    where n.nspname = 'public' and c.relkind = 'S' and has_sequence_privilege(g.rolname, c.oid, p.priv)
    union all
    select g.rolname, 'F', n.nspname || '.' || pr.proname || '(' || oidvectortypes(pr.proargtypes) || ')', 'EXECUTE'
    from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
    cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) g
    where n.nspname = 'public' and has_function_privilege(g.rolname, pr.oid, 'EXECUTE')`, [tablePrivs]);
  return r.rows.map((x) => ({ grantee: x.grantee, kind: x.relkind === "F" ? "function" : KIND[x.relkind], object: x.object, privilege: x.privilege, source: "effective" }));
}

export type SweepResult = { undeclared: Held[]; missing: CatalogEntry[] };

/** Compare what the database grants with the declared catalog. */
export async function sweep(db: Db, catalog: readonly CatalogEntry[] = PRIVILEGE_CATALOG): Promise<SweepResult> {
  const exact = new Set(catalog.map(key));
  const platform = catalog.filter((e) => e.platform);
  const covered = (h: { grantee: string; kind: string; object: string; privilege: string }) =>
    exact.has(key(h)) || platform.some((p) => p.grantee === h.grantee && p.kind === h.kind && p.object === h.object && (p.privilege === "*" || p.privilege === h.privilege));
  const held = await heldPrivileges(db);
  const undeclared = held.filter((h) => !covered(h));
  // effective privileges of anon/authenticated must be covered by a catalog entry for that role or for PUBLIC
  for (const e of await effectivePrivileges(db))
    if (!covered(e) && !covered({ ...e, grantee: "PUBLIC" }) && !undeclared.some((u) => key(u) === key(e))) undeclared.push(e);
  const heldKeys = new Set(held.map(key));
  const missing = catalog.filter((e) => !e.platform && !heldKeys.has(key(e)));
  const order = (a: { grantee: string; kind: string; object: string; privilege: string }, b: typeof a) => key(a).localeCompare(key(b));
  return { undeclared: undeclared.sort(order), missing: [...missing].sort(order) };
}

const report = (r: SweepResult) => [
  ...r.undeclared.map((u) => `UNDECLARED ${u.grantee} ${u.privilege} on ${u.kind} ${u.object} [${u.source}]`),
  ...r.missing.map((m) => `MISSING (declared, not held) ${m.grantee} ${m.privilege} on ${m.kind} ${m.object}`),
];

/** Run `fn` inside a transaction that is always rolled back (remote mode: on one pinned connection). */
async function rolledBack(db: Db, fn: () => Promise<void>) {
  const run = async () => { await db.exec("begin"); try { await fn(); } finally { await db.exec("rollback"); } };
  const pin = (db as Db & { pin?: (f: () => Promise<void>) => Promise<void> }).pin;   // remote mode only (tests/db.ts)
  if (pin) await pin(run); else await run();
}

let db: Db;
beforeAll(async () => { db = await open(); });
afterAll(async () => { await db.close?.(); });

describe("privilege catalog (ADR-008 §5)", () => {
  it("every entry names a grantee among PUBLIC/anon/authenticated, an object, a privilege and a reason; no duplicates", () => {
    const seen = new Set<string>();
    for (const e of PRIVILEGE_CATALOG) {
      expect(GRANTEES).toContain(e.grantee);
      expect(e.object).toMatch(/^(public\.|default:)/);
      expect(e.privilege).toMatch(e.platform ? /^(\*|[A-Z]+)$/ : /^[A-Z]+$/);
      expect(e.reason.trim().length).toBeGreaterThan(10);
      expect(seen.has(key(e)), `duplicate ${key(e)}`).toBe(false);
      seen.add(key(e));
    }
  });
});

describe("AC-39 catalog sweep", () => {
  it("PUBLIC, anon and authenticated hold exactly the declared catalog — no trigger or internal function executable, no default privilege", async () => {
    const r = await sweep(db);
    expect(report(r), "privileges outside (or missing from) app/tests/privilege-catalog.ts").toEqual([]);
  });

  const seeds: Array<[label: string, sql: string, expected: string]> = [
    ["EXECUTE on a trigger function to authenticated", `grant execute on function public.forbid_change() to authenticated`, "function|authenticated|public.forbid_change()|EXECUTE"],
    ["EXECUTE on a transition function to anon", `grant execute on function public.my_projects(uuid) to anon`, "function|anon|public.my_projects(uuid)|EXECUTE"],
    ["INSERT on a table to authenticated", `grant insert on public.drafts to authenticated`, "table|authenticated|public.drafts|INSERT"],
    ["SELECT on a log table to PUBLIC", `grant select on public.request_log to public`, "table|PUBLIC|public.request_log|SELECT"],
    ["UPDATE on one column to anon", `grant update (email) on public.users to anon`, "column|anon|public.users.email|UPDATE"],
    ["a view readable by authenticated", `create view public.seeded_view as select 1 as x; grant select on public.seeded_view to authenticated`, "view|authenticated|public.seeded_view|SELECT"],
    ["a sequence usable by anon", `create sequence public.seeded_seq; grant usage on sequence public.seeded_seq to anon`, "sequence|anon|public.seeded_seq|USAGE"],
    ["a default privilege in schema public to anon", `alter default privileges in schema public grant execute on functions to anon`, `default|anon|default:${"<role>"}:public:functions|EXECUTE`],
    ["a global default privilege to authenticated", `alter default privileges grant select on tables to authenticated`, `default|authenticated|default:${"<role>"}:*:tables|SELECT`],
  ];
  for (const [label, sql, expected] of seeds) {
    it(`a seeded undeclared grant fails the sweep: ${label}`, async () => {
      await rolledBack(db, async () => {
        const role = (await db.query<{ r: string }>(`select current_user::text as r`)).rows[0].r;
        await db.exec(sql);
        const keys = (await sweep(db)).undeclared.map(key);
        expect(keys).toContain(expected.replace("<role>", role));
      });
    });
  }

  it("migration 0025 converges a drifted database back to the catalog (T-SEC01-05)", async () => {
    const lockdown = readFileSync(join(__dirname, "..", "supabase", "migrations", "0025_privilege_lockdown.sql"), "utf8");
    await rolledBack(db, async () => {
      // drift as found or produced before 0025: the old remote harness grant, a callable trigger function, open defaults
      await db.exec(`grant select on all tables in schema public to authenticated;
        grant execute on function public.overrides_immutable() to public, anon, authenticated;
        grant execute on function public.my_projects(uuid) to anon;
        alter default privileges in schema public grant select on tables to authenticated;
        alter default privileges grant execute on functions to public;`);
      expect((await sweep(db)).undeclared.length).toBeGreaterThan(0);
      await db.exec(lockdown);
      // 0025 converges to the catalog as of 0025; what a later migration grants (catalog `since` > 0025, e.g. 0027's
      // evidence_reviewer_designations) is granted by that migration, so after re-running 0025 alone it is the only difference.
      const later = PRIVILEGE_CATALOG.filter((e) => !e.platform && (e.since ?? "") > "0025");
      // ...and what 0025 grants that a later migration revoked comes back: EXECUTE on is_current_member(uuid, uuid), replaced by
      // is_member_here(uuid) in 0047 (REC-AUDIT-004 F-037).
      const revokedLater = [{ grantee: "authenticated", kind: "function", object: "public.is_current_member(uuid, uuid)", privilege: "EXECUTE", source: "acl" }];
      expect(report(await sweep(db))).toEqual(report({ undeclared: revokedLater, missing: [...later].sort((x, y) => key(x).localeCompare(key(y))) }));
    });
  });

  it("a declared entry the database does not hold fails the sweep (catalog and migrations stay equal)", async () => {
    const extra: CatalogEntry = { grantee: "authenticated", kind: "table", object: "public.request_log", privilege: "SELECT", reason: "seeded stale catalog entry for the test" };
    const r = await sweep(db, [...PRIVILEGE_CATALOG, extra]);
    expect(r.missing.map(key)).toContain(key(extra));
  });
});

describe("REC-AUDIT-002 F-09: role changes only in the asRole helper", () => {
  // Matches a SQL statement that changes the session role (or resets it, or sets it through set_config), not a column named role.
  const ROLE_CHANGE = [/\b(?:re)?set\s+(?:session\s+|local\s+)?role\b(?!\s*=)/i, /set_config\(\s*'role'/i];
  const roots = ["tests", "e2e"].map((d) => join(__dirname, "..", d));
  const files = (dir: string): string[] => {
    try { statSync(dir); } catch { return []; }
    return readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? (f === "reports" ? [] : files(p)) : /\.(ts|tsx|mts|js|mjs|sql)$/.test(f) ? [p] : []; });
  };
  it("the detector recognizes a role change and ignores an UPDATE of a column named role", () => {
    const seeded = "await db.exec(`" + "se" + "t role anon`)";
    expect(ROLE_CHANGE.some((re) => re.test(seeded))).toBe(true);
    expect(ROLE_CHANGE.some((re) => re.test("update submission_declarations set role = 'operator'"))).toBe(false);
  });
  // The one helper of the Vitest harness, and — listed, with its reason — the e2e smoke's local stand-in for PostgREST,
  // whose asRole() is the platform's own per-request role switch (anon / authenticated with the JWT subject), not a probe.
  const ALLOWED: Record<string, string> = {
    [join("tests", "db.ts")]: "asRole helper (T-SEC01-04)",
    [join("e2e", "support", "local-supabase.mjs")]: "PostgREST stand-in of the Playwright smoke (T-QUAL01-04): runs each request as its role, as PostgREST does",
  };
  it("no test file other than tests/db.ts changes the database role (the e2e PostgREST stand-in listed)", () => {
    const offenders = roots.flatMap(files)
      .filter((p) => !(relative(join(__dirname, ".."), p) in ALLOWED))
      .flatMap((p) => readFileSync(p, "utf8").split("\n").map((line, i) => ({ p, line, i }))
        .filter(({ line }) => ROLE_CHANGE.some((re) => re.test(line)))
        .map(({ p, i }) => `${relative(join(__dirname, ".."), p)}:${i + 1}`));
    expect(offenders).toEqual([]);
  });
});
