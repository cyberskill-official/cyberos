// 0169 (open item service-role-extra-grants, PRG-3213; Stephen's answer of 2026-12-09 17:38 +07, batch 12 G1 A): service_role
// holds on each public table exactly the privileges the migrations declare, as schema.snapshot.sql shows them, and never
// MAINTAIN, REFERENCES, TRIGGER or TRUNCATE. The forbidden list is declared once, SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES in
// scripts/privilege-catalog.mjs; scripts/readonly-checks.mjs uses the same helpers. The test runs on PGlite and, in remote
// mode, on the staging branch.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, withRollback, type Db } from "./db";
import { SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES, serviceRoleForbiddenKnown, serviceRoleForbiddenTableGrants, serviceRoleForbiddenDefaults }
  from "../scripts/privilege-catalog.mjs";

const MIGRATION = readFileSync(join(__dirname, "..", "supabase", "migrations", "0169_service_role_table_grants.sql"), "utf8");
const SNAPSHOT = readFileSync(join(__dirname, "..", "supabase", "schema.snapshot.sql"), "utf8");
/** The privileges a migration can declare for service_role on a public table (0011). */
const DECLARABLE = ["DELETE", "INSERT", "SELECT", "UPDATE"];

let db: Db;
beforeAll(async () => { db = await open(); });
afterAll(async () => { await db.close?.(); });

/** The relation-level privileges the snapshot gives service_role, by relation name (the Tables and Views sections). */
function declared(): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of SNAPSHOT.matchAll(/^GRANT ([A-Z ,]+) ON (?:TABLE|MATERIALIZED VIEW) public\.([a-z0-9_]+) TO service_role;$/gm))
    out.set(m[2], m[1]);
  return out;
}

/** The relation-level privileges service_role holds by a direct grant, by relation name, in the snapshot's form. */
async function held(): Promise<Map<string, string>> {
  const r = await db.query<{ relname: string; privs: string }>(`
    select c.relname, string_agg(a.privilege_type || case when a.is_grantable then ' WITH GRANT OPTION' else '' end, ', '
             order by a.privilege_type) as privs
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(coalesce(c.relacl, acldefault('r'::"char", c.relowner))) a
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and a.grantee = (select oid from pg_roles where rolname = 'service_role')
    group by c.relname order by 1`);
  return new Map(r.rows.map((x) => [x.relname, x.privs]));
}

describe("service_role table privileges (0169, batch 12 G1 A)", () => {
  it("the one declaration names the four privileges, and 0169 revokes each of them", () => {
    expect([...SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES].sort()).toEqual(["MAINTAIN", "REFERENCES", "TRIGGER", "TRUNCATE"]);
    for (const p of SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES) expect(MIGRATION.toLowerCase()).toContain(p.toLowerCase());
    expect(MIGRATION).toMatch(/revoke %s on all tables in schema public from service_role/);
    expect(MIGRATION).toMatch(/alter default privileges for role %I in schema public revoke %s on tables from service_role/);
  });

  it("the snapshot declares for service_role only SELECT, INSERT, UPDATE and DELETE", () => {
    const d = declared();
    expect(d.size).toBeGreaterThan(70);
    for (const [t, privs] of d) for (const p of privs.split(", ")) expect(DECLARABLE, `${t}: ${p}`).toContain(p);
  });

  it("on every public table, view and materialized view service_role holds exactly what the snapshot declares", async () => {
    expect(Object.fromEntries(await held())).toEqual(Object.fromEntries(declared()));
  });

  it("no public relation gives service_role a forbidden privilege, directly, through PUBLIC or through a role", async () => {
    expect(await serviceRoleForbiddenTableGrants(db)).toEqual([]);
  });

  it("no default privilege of a role the migration role can act for gives service_role a forbidden privilege on new tables", async () => {
    expect((await serviceRoleForbiddenDefaults(db)).filter((d) => !d.platform)).toEqual([]);
  });

  it("a new table that the migration role creates gives service_role only the declarable privileges", async () => {
    await withRollback(db, async () => {
      await db.exec(`create table public.sr_grants_probe (id int)`);
      const r = await db.query<{ privilege_type: string }>(`select a.privilege_type from pg_class c
        cross join lateral aclexplode(coalesce(c.relacl, acldefault('r'::"char", c.relowner))) a
        where c.oid = 'public.sr_grants_probe'::regclass and a.grantee = (select oid from pg_roles where rolname = 'service_role')`);
      for (const x of r.rows) expect(DECLARABLE).toContain(x.privilege_type);
    });
  });

  it("a seeded grant of each forbidden privilege, and a seeded default, are found", async () => {
    const privs = await serviceRoleForbiddenKnown(db);
    await withRollback(db, async () => {
      const role = (await db.query<{ r: string }>(`select current_user::text as r`)).rows[0].r;
      await db.exec(`grant ${privs.join(", ")} on public.drafts to service_role;
        alter default privileges in schema public grant trigger on tables to service_role`);
      expect(await serviceRoleForbiddenTableGrants(db)).toEqual(privs.map((privilege) => ({ object: "public.drafts", privilege })));
      expect((await serviceRoleForbiddenDefaults(db)).filter((d) => !d.platform))
        .toEqual([{ owner: role, scope: "public", privilege: "TRIGGER", platform: false }]);
    });
  });

  it("0169 run again on a drifted database converges it to the declaration, and changes nothing the snapshot declares", async () => {
    const before = Object.fromEntries(await held());
    await withRollback(db, async () => {
      await db.exec(`grant all on public.drafts, public.god_holders to service_role;
        alter default privileges in schema public grant all on tables to service_role`);
      expect((await serviceRoleForbiddenTableGrants(db)).length).toBeGreaterThan(0);
      await db.exec(MIGRATION);
      expect(await serviceRoleForbiddenTableGrants(db)).toEqual([]);
      expect((await serviceRoleForbiddenDefaults(db)).filter((d) => !d.platform)).toEqual([]);
      // the seeded `grant all` added INSERT, UPDATE and DELETE on god_holders, which 0169 does not touch
      const after = Object.fromEntries(await held());
      expect({ ...after, god_holders: before.god_holders }).toEqual(before);
    });
  });
});
