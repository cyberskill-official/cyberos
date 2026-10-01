// Test database: PGlite (in-process Postgres) with the real migrations applied.
// Supabase provides the `auth` schema; here it is shimmed so auth.uid() reads a session setting.
// Real-branch runs (Vitest against a Supabase branch, architecture §1) replace this file's `open()` only.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export async function open(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(`
    create schema if not exists auth;
    create or replace function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role authenticated nologin;
    grant usage on schema public to authenticated;
  `);
  const dir = join(__dirname, "..", "supabase", "migrations");
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(join(dir, f), "utf8"));
  }
  await db.exec(`grant select on all tables in schema public to authenticated;`);
  return db;
}

export async function asUser(db: PGlite, userId: string | null, fn: () => Promise<void>) {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId ?? ""}', false);`);
  try { await fn(); } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}

export const U = {
  stephen: "00000000-0000-4000-8000-000000000001",
  demo:    "00000000-0000-4000-8000-000000000002",
  outsider:"00000000-0000-4000-8000-000000000003",
  pending: "00000000-0000-4000-8000-000000000004",
};

export async function seed(db: PGlite): Promise<{ project: string }> {
  await db.exec(`
    insert into users (id, email, admitted_at) values
      ('${U.stephen}', 'thai-anh.trinh@cyberskill.world', now()),
      ('${U.demo}',    'demo@cyberskill.world', now()),
      ('${U.outsider}','outsider@example.test', now()),
      ('${U.pending}', 'pending@cyberskill.world', null);
  `);
  const r = await db.query<{ id: string }>(
    `insert into projects (name, created_by) values ('First project', '${U.stephen}') returning id`);
  const project = r.rows[0].id;
  await db.exec(`
    insert into memberships (project_id, user_id, created_by) values
      ('${project}', '${U.stephen}', '${U.stephen}'), ('${project}', '${U.demo}', '${U.stephen}'),
      ('${project}', '${U.pending}', '${U.stephen}');
    insert into approver_assignments (project_id, user_id, created_by) values ('${project}', '${U.stephen}', '${U.stephen}');
    insert into org_admins (user_id, created_by) values ('${U.stephen}', '${U.stephen}');
  `);
  return { project };
}
