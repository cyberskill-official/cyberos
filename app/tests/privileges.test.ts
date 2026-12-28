// T-SEC01-04 — catalog sweep (AC-39 sweep part; REQ-SEC-03; ADR-008 §4–5; REC-AUDIT-002 F-09).
// The sweep itself is installer/sweep.mjs, one implementation for this suite and the installer's verify step (T-DIST01-05):
// it lists every privilege PUBLIC, anon and authenticated hold in schema public, effectively and by default, and compares
// them with the declared catalog app/supabase/privilege-catalog.ts: any privilege outside it, and any declared privilege the
// database does not hold, fails. Also: role changes in the tests happen only inside asRole (tests/db.ts).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { open, withRollback, type Db } from "./db";
import { buildSnapshot, PRIVATE_SCHEMA as SNAPSHOT_SCHEMA } from "../scripts/schema-snapshot.mjs";
import { PRIVILEGE_CATALOG, type CatalogEntry } from "../supabase/privilege-catalog";
import { key, PRIVATE_SCHEMA, privateSchemaAccess, sweep as sweepWith, sweepReport as report, type SweepResult } from "../installer/sweep.mjs";

const GRANTEES = ["PUBLIC", "anon", "authenticated"] as const;

/** Compare what the database grants with the declared catalog (the repository's own by default). */
const sweep = (db: Db, catalog: readonly CatalogEntry[] = PRIVILEGE_CATALOG): Promise<SweepResult<CatalogEntry>> => sweepWith(db, catalog);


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
    expect(report(r), "privileges outside (or missing from) app/supabase/privilege-catalog.ts").toEqual([]);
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
      await withRollback(db, async () => {
        const role = (await db.query<{ r: string }>(`select current_user::text as r`)).rows[0].r;
        await db.exec(sql);
        const keys = (await sweep(db)).undeclared.map(key);
        expect(keys).toContain(expected.replace("<role>", role));
      });
    });
  }

  it("migration 0025 converges a drifted database back to the catalog (T-SEC01-05)", async () => {
    const lockdown = readFileSync(join(__dirname, "..", "supabase", "migrations", "0025_privilege_lockdown.sql"), "utf8");
    await withRollback(db, async () => {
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
      const revokedLater = [{ grantee: "authenticated", kind: "function", object: "public.is_current_member(uuid, uuid)", privilege: "EXECUTE", source: "acl" },
        // SELECT on the table inference_jobs, replaced in 0276 by a grant on the columns that do not name an AI key (REQ-KEY-10)
        { grantee: "authenticated", kind: "table", object: "public.inference_jobs", privilege: "SELECT", source: "acl" }];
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

describe("the private schema (T-CH01-05): the catalog covers public only, so this schema has its own check", () => {
  it("no role of the API has access to it, and each seeded way in is found", async () => {
    expect(await privateSchemaAccess(db)).toEqual([]);
    for (const [sql, found] of [
      [`grant usage on schema cyberos_private to public`, ["anon|schema|USAGE", "authenticated|schema|USAGE", "service_role|schema|USAGE"]],
      [`grant update on cyberos_private.mcp_client_key to anon`, ["anon|table|UPDATE"]],
      [`grant select (key) on cyberos_private.mcp_client_key to service_role`, ["service_role|table|SELECT"]],
      [`create function cyberos_private.seeded() returns int language sql as 'select 1'; revoke all on function cyberos_private.seeded() from public; grant execute on function cyberos_private.seeded() to authenticated`, ["authenticated|function|EXECUTE"]],
    ] as const)
      await withRollback(db, async () => {
        await db.exec(sql);
        expect((await privateSchemaAccess(db)).map((a) => `${a.grantee}|${a.kind}|${a.privilege}`), sql).toEqual(found);
      });
  });
  it("one name for the schema: the snapshot, the installer's check and the migration", () => {
    expect(SNAPSHOT_SCHEMA).toBe(PRIVATE_SCHEMA);
    expect(readFileSync(join(__dirname, "..", "supabase", "migrations", "0252_mcp_clients.sql"), "utf8").match(/^create schema (\w+);$/m)?.[1]).toBe(PRIVATE_SCHEMA);
  });
  it("the operator's read-only check and the API settings know the schema", () => {
    const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");
    expect(read("scripts/readonly-checks.mjs")).toMatch(/privateSchemaAccess\(client\)/);
    expect(read("supabase/config.toml").match(/^(schemas|extra_search_path) = .*$/gm)?.join()).not.toContain(PRIVATE_SCHEMA);
  });
  it("the schema snapshot shows the schema, its table and no row, and stops at a schema or a thing that it does not show", async () => {
    const snapshot = async (sql: string) => {
      const dir = mkdtempSync(join(tmpdir(), "snapshot-"));
      try { writeFileSync(join(dir, "0001_seeded.sql"), sql); return (await buildSnapshot(dir)).text; }
      finally { rmSync(dir, { recursive: true, force: true }); }
    };
    const table = `create schema cyberos_private; create table cyberos_private.seeded (x text primary key); insert into cyberos_private.seeded values ('the row');`;
    const text = await snapshot(`${table} alter table cyberos_private.seeded enable row level security; grant usage on schema cyberos_private to anon; grant select on cyberos_private.seeded to anon;`);
    for (const line of ["CREATE TABLE cyberos_private.seeded (", "ALTER TABLE cyberos_private.seeded ENABLE ROW LEVEL SECURITY;", "GRANT USAGE ON SCHEMA cyberos_private TO anon;", "GRANT SELECT ON TABLE cyberos_private.seeded TO anon;"]) expect(text).toContain(line);
    expect(text).not.toContain("the row");
    expect(await snapshot(table)).toContain("-- no privilege beyond the owner: SCHEMA cyberos_private");
    await expect(snapshot(`create schema seeded_schema;`)).rejects.toThrow("the snapshot does not show the schema seeded_schema");
    await expect(snapshot(`${table} create view cyberos_private.seeded_view as select 1 as x;`)).rejects.toThrow("it holds seeded_view");
    await expect(snapshot(`${table} create function cyberos_private.seeded_fn() returns int language sql as 'select 1';`)).rejects.toThrow("it holds seeded_fn");
    expect(readFileSync(join(__dirname, "..", "supabase", "schema.snapshot.sql"), "utf8")).toContain("CREATE TABLE cyberos_private.mcp_client_key (");
  });
});
