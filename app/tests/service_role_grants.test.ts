// 0169 (open item service-role-extra-grants, PRG-3213; Stephen's answer of 2026-12-09 17:38 +07, batch 12 G1 A): service_role
// holds on each public table exactly the privileges the migrations declare, as schema.snapshot.sql shows them, and never
// MAINTAIN, REFERENCES, TRIGGER or TRUNCATE. The forbidden list is declared once, SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES in
// scripts/privilege-catalog.mjs; scripts/readonly-checks.mjs uses the same helpers. The test runs on PGlite and, in remote
// mode, on the staging branch.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, withRollback, type Db } from "./db";
import { SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES, SERVICE_ROLE_DECLARABLE_TABLE_PRIVILEGES, serviceRoleForbiddenKnown,
  serviceRoleForbiddenTableGrants, serviceRoleForbiddenMemberHolds, serviceRoleForbiddenDefaults } from "../scripts/privilege-catalog.mjs";

const MIGRATION = readFileSync(join(__dirname, "..", "supabase", "migrations", "0169_service_role_table_grants.sql"), "utf8");
const SNAPSHOT = readFileSync(join(__dirname, "..", "supabase", "schema.snapshot.sql"), "utf8");
/** The privileges a migration can declare for service_role on a public table: the table privileges minus the forbidden ones. */
const DECLARABLE = [...SERVICE_ROLE_DECLARABLE_TABLE_PRIVILEGES].sort();
/** The membership tests change roles: on PGlite only. On Supabase the migration role cannot alter service_role. */
const LOCAL = !process.env.STAGING_DATABASE_URL;

let db: Db;
beforeAll(async () => { db = await open(); });
afterAll(async () => { await db.close?.(); });

/** The privileges the snapshot gives service_role (the Tables and Views sections): by relation name, and by
 *  "relation (column)" for a column grant. */
function declared(): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of SNAPSHOT.matchAll(/^GRANT ([A-Z ,]+?)(?: \(([a-z0-9_]+)\))? ON (?:TABLE|MATERIALIZED VIEW) public\.([a-z0-9_]+) TO service_role;$/gm))
    out.set(m[2] ? `${m[3]} (${m[2]})` : m[3], m[1]);
  return out;
}

/** The privileges service_role holds by a direct grant, in the snapshot's form and keys: relation grants and column grants,
 *  so a REFERENCES grant on one column is also seen. */
async function held(): Promise<Map<string, string>> {
  const r = await db.query<{ k: string; privs: string }>(`
    with sr as (select oid from pg_roles where rolname = 'service_role'),
    rel as (
      select c.relname as k, a.privilege_type, a.is_grantable
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      cross join lateral aclexplode(coalesce(c.relacl, acldefault('r'::"char", c.relowner))) a
      where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and a.grantee = (select oid from sr)
      union all
      select c.relname || ' (' || att.attname || ')', a.privilege_type, a.is_grantable
      from pg_class c join pg_namespace n on n.oid = c.relnamespace join pg_attribute att on att.attrelid = c.oid
      cross join lateral aclexplode(att.attacl) a
      where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and att.attacl is not null and att.attnum > 0
        and not att.attisdropped and a.grantee = (select oid from sr))
    select k, string_agg(privilege_type || case when is_grantable then ' WITH GRANT OPTION' else '' end, ', '
             order by privilege_type) as privs
    from rel group by k order by 1`);
  return new Map(r.rows.map((x) => [x.k, x.privs]));
}

describe("service_role table privileges (0169, batch 12 G1 A)", () => {
  it("the one declaration names the four privileges, and 0169's privilege list is exactly them", () => {
    expect([...SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES].sort()).toEqual(["MAINTAIN", "REFERENCES", "TRIGGER", "TRUNCATE"]);
    expect(DECLARABLE).toEqual(["DELETE", "INSERT", "SELECT", "UPDATE"]);
    // v_privs: three privileges always, MAINTAIN only from PostgreSQL 17 (server_version_num 170000)
    const m = MIGRATION.match(/v_privs text := '([a-z, ]+)'\s*\|\| case when current_setting\('server_version_num'\)::int >= 170000 then ', ([a-z]+)' else '' end;/);
    expect(m, "the v_privs expression of 0169").not.toBeNull();
    expect([...m![1].split(", "), m![2]].map((p) => p.toUpperCase()).sort()).toEqual([...SERVICE_ROLE_FORBIDDEN_TABLE_PRIVILEGES].sort());
    expect(m![2]).toBe("maintain");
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
      expect(r.rows.map((x) => x.privilege_type).sort()).toEqual(DECLARABLE);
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

  it("a REFERENCES grant on one column is found, and 0169 run again removes it", async () => {
    await withRollback(db, async () => {
      await db.exec(`grant references (id) on public.drafts to service_role`);
      expect(await serviceRoleForbiddenTableGrants(db)).toEqual([{ object: "public.drafts", privilege: "REFERENCES" }]);
      expect((await held()).get("drafts (id)")).toBe("REFERENCES");
      await db.exec(MIGRATION);
      expect(await serviceRoleForbiddenTableGrants(db)).toEqual([]);
      expect((await held()).has("drafts (id)")).toBe(false);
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

// PRG-3247: a membership without INHERIT also gives service_role the privileges of the role, because the session can switch
// to that role. The helpers find a forbidden privilege that service_role can get that way (the logic of the 0169 guard,
// membershipBad).
describe("service_role table privileges through a role membership (PRG-3247)", () => {
  it("on a clean database no role of service_role owns a public relation or holds a forbidden privilege on one", async () => {
    expect(await serviceRoleForbiddenMemberHolds(db)).toEqual([]);
    expect(await serviceRoleForbiddenTableGrants(db)).toEqual([]);
  });

  it.skipIf(!LOCAL)("service_role without INHERIT and a pg_maintain membership without INHERIT: MAINTAIN on each public relation is found", async (ctx) => {
    if (!(await serviceRoleForbiddenKnown(db)).includes("MAINTAIN")) ctx.skip();   // pg_maintain and MAINTAIN: PostgreSQL 17 and later
    await withRollback(db, async () => {
      await db.exec(`alter role service_role noinherit; grant pg_maintain to service_role with inherit false`);
      // has_table_privilege alone does not see it: the membership is not inherited
      const direct = await db.query<{ n: number }>(`select count(*)::int as n from pg_class c join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') and has_table_privilege('service_role', c.oid, 'MAINTAIN')`);
      expect(direct.rows[0].n).toBe(0);
      const rels = (await db.query<{ object: string }>(`select n.nspname || '.' || c.relname as object from pg_class c
        join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'f') order by 1`)).rows;
      expect(rels.length).toBeGreaterThan(70);
      const found = await serviceRoleForbiddenTableGrants(db);
      expect(found).toEqual(rels.map((r) => ({ object: r.object, privilege: "MAINTAIN" })));
      const holds = await serviceRoleForbiddenMemberHolds(db);
      expect([...new Set(holds.map((h) => h.role))]).toEqual(["pg_maintain"]);
      expect(holds.length).toBe(rels.length);
    });
  });

  it.skipIf(!LOCAL)("a role of service_role that owns a public relation, or holds a forbidden privilege on one, is found", async () => {
    const privs = await serviceRoleForbiddenKnown(db);
    await withRollback(db, async () => {
      await db.exec(`alter role service_role noinherit;
        create role sr_probe_owner nologin; create role sr_probe_holder nologin;
        grant sr_probe_owner to service_role with inherit false; grant sr_probe_holder to service_role with inherit false;
        create table public.sr_probe_owned (id int); alter table public.sr_probe_owned owner to sr_probe_owner;
        grant trigger on public.drafts to sr_probe_holder`);
      const found = await serviceRoleForbiddenTableGrants(db);
      expect(found).toEqual([{ object: "public.drafts", privilege: "TRIGGER" },
        ...privs.map((privilege) => ({ object: "public.sr_probe_owned", privilege })).sort((a, b) => a.privilege.localeCompare(b.privilege))]);
      const holds = await serviceRoleForbiddenMemberHolds(db);
      expect(holds.filter((h) => h.role === "sr_probe_holder")).toEqual([{ role: "sr_probe_holder", object: "public.drafts", privilege: "TRIGGER", owner: false }]);
      expect(holds.filter((h) => h.role === "sr_probe_owner").map((h) => [h.object, h.owner]))
        .toEqual(privs.map(() => ["public.sr_probe_owned", true]));
    });
  });

  it.skipIf(!LOCAL)("a REFERENCES grant on one column to a role of service_role, and a membership through a second role, are found", async () => {
    await withRollback(db, async () => {
      await db.exec(`create role sr_probe_outer nologin; create role sr_probe_inner nologin;
        grant sr_probe_inner to sr_probe_outer with inherit false; grant sr_probe_outer to service_role with inherit false;
        grant references (id) on public.drafts to sr_probe_inner`);
      expect(await serviceRoleForbiddenTableGrants(db)).toEqual([{ object: "public.drafts", privilege: "REFERENCES" }]);
      expect((await serviceRoleForbiddenMemberHolds(db)).map((h) => h.role)).toEqual(["sr_probe_inner"]);
    });
  });

  it.skipIf(!LOCAL)("a public relation that service_role owns is found, also after the owner revokes its own privileges (review of cda8970c2, M2)", async () => {
    const privs = await serviceRoleForbiddenKnown(db);
    await withRollback(db, async () => {
      await db.exec(`create table public.sr_probe_self (id int); alter table public.sr_probe_self owner to service_role;
        revoke all on public.sr_probe_self from service_role`);
      const has = await db.query<{ ok: boolean }>(`select has_table_privilege('service_role', 'public.sr_probe_self', 'TRUNCATE') as ok`);
      expect(has.rows[0].ok).toBe(false);
      expect(await serviceRoleForbiddenTableGrants(db)).toEqual(privs.map((privilege) => ({ object: "public.sr_probe_self", privilege })));
    });
  });
});
