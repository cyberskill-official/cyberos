// T-SEC01-04 — catalog sweep (AC-39 sweep part; REQ-SEC-03; ADR-008 §4–5; REC-AUDIT-002 F-09).
// The sweep itself is installer/sweep.mjs, one implementation for this suite and the installer's verify step (T-DIST01-05):
// it lists every privilege PUBLIC, anon and authenticated hold in schema public, effectively and by default, and compares
// them with the declared catalog app/supabase/privilege-catalog.ts: any privilege outside it, and any declared privilege the
// database does not hold, fails. Also: role changes in the tests happen only inside asRole (tests/db.ts).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { open, withRollback, type Db } from "./db";
import { PRIVILEGE_CATALOG, type CatalogEntry } from "../supabase/privilege-catalog";
import { key, sweep as sweepWith, sweepReport as report, type SweepResult } from "../installer/sweep.mjs";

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
