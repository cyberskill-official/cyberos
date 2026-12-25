// scripts/readonly-checks.mjs (RW-SAFE-07) allows a public function to be executable by anon or authenticated exactly as the
// privilege catalog declares it, read from supabase/privilege-catalog.ts through scripts/privilege-catalog.mjs, not from a
// second hand-written list: 0144's module_readable(text) grant to authenticated is declared and passes; an undeclared
// grant fails. The query and the verdict are the script's own (EXECUTABLE_FUNCTIONS_SQL, undeclaredExecutors).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, withRollback, type Db } from "./db";
import { PRIVILEGE_CATALOG } from "../supabase/privilege-catalog";
import { loadPrivilegeCatalog, executableBy, EXECUTABLE_FUNCTIONS_SQL, undeclaredExecutors, type ExecutableFunction,
  serviceRoleForbiddenKnown, serviceRoleForbiddenTableGrants, serviceRoleForbiddenDefaults } from "../scripts/privilege-catalog.mjs";

let db: Db;
beforeAll(async () => { db = await open(); });
afterAll(async () => { await db.close?.(); });

const problems = async () => {
  const rows = (await db.query<ExecutableFunction>(EXECUTABLE_FUNCTIONS_SQL)).rows;
  return rows.flatMap((f) => undeclaredExecutors(f, PRIVILEGE_CATALOG).map((role) => `${f.object} ${role}`));
};

describe("readonly-checks: function grants as the privilege catalog declares them", () => {
  it("the script reads the catalog file the sweep imports, and keeps no list of its own", async () => {
    const loaded = await loadPrivilegeCatalog();
    expect(loaded.map((e) => [e.grantee, e.kind, e.object, e.privilege].join("|")))
      .toEqual(PRIVILEGE_CATALOG.map((e) => [e.grantee, e.kind, e.object, e.privilege].join("|")));
    const script = readFileSync(join(__dirname, "..", "scripts", "readonly-checks.mjs"), "utf8");
    expect(script).toMatch(/loadPrivilegeCatalog\(\)/);
    expect(script).not.toMatch(/new Set\(\[\s*"is_member_here"/);
  });

  it("authenticated may execute is_member_here(uuid) and module_readable(text), the catalog's entries; anon nothing", () => {
    expect([...executableBy(PRIVILEGE_CATALOG, "authenticated")].sort()).toEqual(["public.is_member_here(uuid)", "public.module_readable(text)"]);
    expect([...executableBy(PRIVILEGE_CATALOG, "anon")]).toEqual([]);
  });

  it("the migrated database passes: module_readable's grant (0144) is declared, so it is not flagged", async () => {
    const rows = (await db.query<ExecutableFunction>(EXECUTABLE_FUNCTIONS_SQL)).rows;
    expect(rows.find((f) => f.object === "public.module_readable(text)")?.authenticated).toBe(true);
    expect(await problems()).toEqual([]);
  });

  it("an undeclared grant fails: EXECUTE on a transition function to authenticated, and module_readable to anon", async () => {
    await withRollback(db, async () => {
      await db.exec(`grant execute on function public.my_projects(uuid) to authenticated; grant execute on function public.module_readable(text) to anon`);
      expect((await problems()).sort()).toEqual(["public.module_readable(text) anon", "public.my_projects(uuid) authenticated"]);
    });
  });

  it("a catalog without the 0144 entry flags module_readable for authenticated", async () => {
    const without = PRIVILEGE_CATALOG.filter((e) => e.object !== "public.module_readable(text)");
    const rows = (await db.query<ExecutableFunction>(EXECUTABLE_FUNCTIONS_SQL)).rows;
    expect(rows.flatMap((f) => undeclaredExecutors(f, without).map((role) => `${f.object} ${role}`))).toEqual(["public.module_readable(text) authenticated"]);
  });
});

describe("readonly-checks: the private schema (0252, T-CH01-05)", () => {
  it("each privilege of a role of the API there, and each table without row-level security, is a problem", () => {
    const script = readFileSync(join(__dirname, "..", "scripts", "readonly-checks.mjs"), "utf8");
    expect(script).toMatch(/const access = await privateSchemaAccess\(client\);/);
    expect(script).toMatch(/for \(const a of access\) \{[^}]*\}[^}]*\}[^}]*\}[^}]*\}[^}]*problems\.push\(`\$\{a\.grantee\} holds \$\{a\.privilege\} on \$\{a\.kind\} \$\{a\.object\}`\);/);
    expect(script).toMatch(/where n\.nspname in \('public', '\$\{PRIVATE_SCHEMA\}'\) and c\.relkind = 'r' and not c\.relrowsecurity/);
    expect(script).toMatch(/for \(const r of noRls\) problems\.push\(/);
  });
});

describe("readonly-checks: service_role table privileges (0169, batch 12 G1 A)", () => {
  it("the script reads the forbidden privileges through the shared helpers and fails on them, the platform default excepted", () => {
    const script = readFileSync(join(__dirname, "..", "scripts", "readonly-checks.mjs"), "utf8");
    expect(script).toMatch(/serviceRoleForbiddenTableGrants\(client\)/);
    expect(script).toMatch(/serviceRoleForbiddenDefaults\(client\)/);
    expect(script).toMatch(/problems\.push\(`service_role holds or can get \$\{g\.privilege\} on \$\{g\.object\}`\)/);
    expect(script).toMatch(/serviceRoleForbiddenMemberHolds\(client\)/);   // the roles of a membership (PRG-3247)
    expect(script).toMatch(/if \(!d\.platform\) problems\.push\(/);
    expect(script).not.toMatch(/\["MAINTAIN", "REFERENCES"/);   // no second list of the four
  });

  it("the migrated database passes; each of the four privileges granted to service_role fails", async () => {
    expect(await serviceRoleForbiddenTableGrants(db)).toEqual([]);
    expect((await serviceRoleForbiddenDefaults(db)).filter((d) => !d.platform)).toEqual([]);
    const known = await serviceRoleForbiddenKnown(db);
    expect(known.length).toBeGreaterThanOrEqual(3);
    for (const p of known) {
      await withRollback(db, async () => {
        await db.exec(`grant ${p} on public.memberships to service_role`);
        expect(await serviceRoleForbiddenTableGrants(db)).toEqual([{ object: "public.memberships", privilege: p }]);
      });
    }
  });
});
