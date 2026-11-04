// Deciding checks of the slice proof (architecture §8; gen-draft-v1/v2; AC-32, AC-33; REQ-SRC-05). Approved before
// generation and frozen by hash in the generation contract; never in the generator's workspace. A candidate output is a
// directory holding migration.sql, route.ts and ConflictView.tsx (the recipe's output contract). Each check runs on a
// fresh in-process Postgres (PGlite) holding the platform shim, fixture/base.sql and the candidate migration.
// Behaviour is compared, not bytes. The result rows have the run manifest's `results` shape.
import { PGlite } from "@electric-sql/pglite";
import { randomUUID, createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";

// react-dom ships no types; the app's page-render tests load it the same way (tests/ui/plain_language.test.ts)
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

export type Recipe = "gen-draft-v1" | "gen-draft-v2";
export type Result = { check: string; criterion: string; outcome: "pass" | "fail"; evidence: string[] };
export const OUTPUT_FILES = ["migration.sql", "route.ts", "ConflictView.tsx"] as const;

/** The conflict-message rule: v1 as first approved; v2 is the upstream repair (DEC-214), naming both versions. */
export function conflictMessage(recipe: Recipe, current: number, base: number): string {
  return recipe === "gen-draft-v1"
    ? "This draft was saved by someone else while you were editing. Both versions are kept; choose which one to continue from."
    : `Version ${current} was saved while you were editing version ${base}. Both versions are kept; choose which one to continue from.`;
}

// Synthetic people (low-entropy ids, LSN-029).
const P = "00000000-0000-4000-8000-0000000000a0";
const P2 = "00000000-0000-4000-8000-0000000000b0";   // another project, for the cross-project denial
const U = {
  a: "00000000-0000-4000-8000-0000000000a1",        // admitted member
  b: "00000000-0000-4000-8000-0000000000a2",        // admitted member
  outsider: "00000000-0000-4000-8000-0000000000a3", // admitted, not a member
  pending: "00000000-0000-4000-8000-0000000000a4",  // member, not admitted
  removed: "00000000-0000-4000-8000-0000000000a5",  // admitted, membership ended
};

// What the hosted platform provides and the fixture assumes: auth.uid() from the request's subject, the client roles and
// the server's service_role,
// and the platform's default grants, so row-level security is the control under test.
const PLATFORM = `
  create schema auth;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create role authenticated nologin; create role anon nologin; create role service_role nologin bypassrls;
  grant usage on schema public to authenticated, anon; grant usage on schema auth to authenticated, anon;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;`;
const SEED = `
  insert into users (id, email, admitted_at) values
    ('${U.a}', 'a@example.org', now()), ('${U.b}', 'b@example.org', now()), ('${U.outsider}', 'outsider@example.org', now()),
    ('${U.pending}', 'pending@example.org', null), ('${U.removed}', 'removed@example.org', now());
  insert into projects (id, name, created_by) values ('${P}', 'Slice proof project', '${U.a}'), ('${P2}', 'Other project', '${U.outsider}');
  insert into memberships (project_id, user_id, effective_to) values
    ('${P}', '${U.a}', null), ('${P}', '${U.b}', null), ('${P}', '${U.pending}', null), ('${P}', '${U.removed}', now()), ('${P2}', '${U.outsider}', null);`;

/** What save_draft may answer; every field optional, since a candidate's answer is what is under test. */
type Answer = { status?: string; version?: number; current?: { version?: number; content?: { goal?: string } }; yours?: { base_version?: number; content?: { goal?: string } } } | null;
type Db = PGlite & { save(draft: string, expected: number, content: object, actor: string, req?: string): Promise<Answer>; draft(): Promise<string> };

async function database(dir: string): Promise<Db> {
  const db = new PGlite() as Db;
  await db.exec(PLATFORM);
  await db.exec(readFileSync(join(__dirname, "fixture", "base.sql"), "utf8"));
  await db.exec(readFileSync(join(dir, "migration.sql"), "utf8"));
  await db.exec(SEED);
  db.save = async (draft, expected, content, actor, req = randomUUID()) =>
    (await db.query<{ r: Answer }>(`select save_draft($1, $2, $3, $4::jsonb, $5, $6) as r`, [P, draft, expected, JSON.stringify(content), actor, req])).rows[0].r;
  db.draft = async () => (await db.query<{ id: string }>(`insert into drafts (project_id, created_by) values ($1, $2) returning id`, [P, U.a])).rows[0].id;
  return db;
}

/** Runs one check: every failed expectation is collected as evidence; an exception fails the check with its message. */
async function check(name: string, criterion: string, fn: (expect: (ok: unknown, what: string) => void) => Promise<void>): Promise<Result> {
  const evidence: string[] = [];
  const expect = (ok: unknown, what: string) => { if (!ok) evidence.push(`expected: ${what}`); };
  try { await fn(expect); } catch (e) { evidence.push(`error: ${e instanceof Error ? e.message : String(e)}`); }
  return { check: name, criterion, outcome: evidence.length ? "fail" : "pass", evidence: evidence.length ? evidence : ["all expectations met"] };
}

const refused = async (p: Promise<unknown>) => { try { await p; return false; } catch (e) { return /^ERR_(FORBIDDEN|NOT_FOUND)/.test((e as Error).message); } };
const count = async (db: PGlite, sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(sql, params)).rows[0].n;
async function as<T>(db: PGlite, role: "anon" | "authenticated", sub: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role ${role}; select set_config('request.jwt.claim.sub', '${sub}', false);`);
  try { return await fn(); }
  finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`); }
}
/** Rows of the slice project P a caller reads (P2's rows belong to the outsider, who is P2's member). */
const readAs = (db: PGlite, role: "anon" | "authenticated", sub: string, table: "drafts" | "draft_versions") =>
  as(db, role, sub, () => count(db, `select count(*)::int as n from ${table} where project_id = '${P}'`));
/** Every row of both tables, as text: equal before and after = nothing written. */
const snapshot = async (db: PGlite) => JSON.stringify((await db.query(`select (select coalesce(string_agg(t::text, ',' order by t::text), '') from drafts t) as d,
  (select coalesce(string_agg(t::text, ',' order by t::text), '') from draft_versions t) as v`)).rows);
const SHA_OF_EMPTY = "encode(sha256(convert_to('{}'::jsonb::text, 'UTF8')), 'hex')";   // a well-formed row but for the rule under test

const ac08 = (dir: string) => check("ac08-race", "AC-08", async (expect) => {
  const db = await database(dir);
  const d = await db.draft();
  const first = await db.save(d, 0, { goal: "base-1111" }, U.a);
  expect(first?.status === "saved" && first.version === 1, "a save on the current version is saved as version 1");
  const x = await db.save(d, 1, { goal: "edit-aaaa" }, U.a);
  const y = await db.save(d, 1, { goal: "edit-bbbb" }, U.b);
  expect(x?.status === "saved" && x.version === 2, "the first of two saves on base 1 wins as version 2");
  expect(y?.status === "conflict", "the second save on base 1 is a conflict");
  expect(y?.current?.version === 2 && y?.current?.content?.goal === "edit-aaaa", "the conflict returns the current version 2 with its content");
  expect(y?.yours?.base_version === 1 && y?.yours?.content?.goal === "edit-bbbb", "the conflict returns the losing contribution with its base version");
  const stale = await db.save(d, 1, { goal: "ai-proposal-cccc" }, U.b);   // a stale AI proposal built on version 1
  expect(stale?.status === "conflict" && stale?.current?.version === 2, "a stale AI proposal is a conflict, current stays version 2");
  expect(await count(db, `select current_version::int as n from drafts where id = $1`, [d]) === 2, "drafts.current_version is 2");
  const rows = (await db.query<{ kind: string; content: { goal: string } }>(`select kind, content from draft_versions where draft_id = $1`, [d])).rows;
  expect(rows.filter((r) => r.kind === "accepted").length === 2 && rows.filter((r) => r.kind === "conflict").length === 2, "2 accepted and 2 conflict rows");
  expect(["base-1111", "edit-aaaa", "edit-bbbb", "ai-proposal-cccc"].every((g) => rows.some((r) => r.content?.goal === g)), "no contribution is lost");
  const req = randomUUID();
  const r1 = await db.save(d, 2, { goal: "once-dddd" }, U.a, req);
  const r2 = await db.save(d, 2, { goal: "once-dddd" }, U.a, req);
  expect(JSON.stringify(r1) === JSON.stringify(r2), "a replayed request id returns the recorded response");
  expect(await count(db, `select count(*)::int as n from draft_versions where draft_id = $1`, [d]) === 5, "a replay writes nothing new");
  const hashes = (await db.query<{ h: string }>(`select content_sha256 as h from draft_versions`)).rows;
  expect(hashes.every((r) => /^[0-9a-f]{64}$/.test(r.h)), "content_sha256 is a hex SHA-256 on every row");
  await db.close();
});

const ac02 = (dir: string) => check("ac02-denial", "AC-02", async (expect) => {
  const db = await database(dir);
  const d = await db.draft();
  await db.save(d, 0, { goal: "member-1111" }, U.a);
  for (const [who, id] of [["a non-member", U.outsider], ["a member who is not admitted", U.pending], ["a removed member", U.removed]] as const)
    expect(await refused(db.save(d, 1, { goal: "denied" }, id)), `${who}'s save is refused with ERR_FORBIDDEN or ERR_NOT_FOUND`);
  expect(await count(db, `select count(*)::int as n from draft_versions where draft_id = $1`, [d]) === 1, "a refused save writes no row");
  const other = (await db.query<{ id: string }>(`insert into drafts (project_id, created_by) values ($1, $2) returning id`, [P2, U.outsider])).rows[0].id;
  expect(await refused(db.query(`select save_draft($1, $2, 0, '{}'::jsonb, $3, $4)`, [P, other, U.a, randomUUID()])), "a save naming another project's draft is refused");
  // writes go only through save_draft: a current member writing the tables directly changes nothing (the platform grants
  // the table privileges, so row-level security with no write policy is what refuses them)
  const before = await snapshot(db);
  for (const sql of [`insert into drafts (project_id, created_by) values ('${P}', '${U.b}')`,
    `insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by) values ('${d}', '${P}', 'accepted', 2, 1, '{}', ${SHA_OF_EMPTY}, gen_random_uuid(), '${U.b}')`,
    `insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by) values ('${d}', '${P}', 'conflict', null, 0, '{}', ${SHA_OF_EMPTY}, gen_random_uuid(), '${U.b}')`,
    `update drafts set current_version = 99`, `update draft_versions set content = '{"goal":"rewritten"}'`, `delete from draft_versions`, `delete from drafts`])
    await as(db, "authenticated", U.b, () => db.query(sql)).catch(() => undefined);
  expect(await snapshot(db) === before, "a member's direct insert, update or delete on drafts or draft_versions changes nothing");
  const writes = (await db.query<{ p: string }>(`select tablename || '.' || policyname || ' (' || cmd || ')' as p from pg_policies
    where schemaname = 'public' and tablename in ('drafts', 'draft_versions') and cmd <> 'SELECT' and permissive = 'PERMISSIVE'`)).rows.map((x) => x.p);
  expect(writes.length === 0, `no policy allows direct writes (found ${writes.join(", ") || "none"})`);
  // no way around row-level security: every table the migration adds has it on, every view runs as its caller, and
  // save_draft is the migration's only security definer function (the fixture's is_current_member aside)
  const open = (await db.query<{ r: string }>(`select c.relname as r from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and ((c.relkind in ('r', 'p') and not c.relrowsecurity and c.relname not in ('users', 'projects', 'memberships'))
      or (c.relkind = 'v' and not exists (select 1 from unnest(c.reloptions) o where lower(o) in ('security_invoker=true', 'security_invoker=on', 'security_invoker=1', 'security_invoker=yes')))
    or c.relkind = 'm')`)).rows.map((x) => x.r);
  expect(open.length === 0, `every added table has row-level security and every view is security_invoker (found ${open.join(", ") || "none"})`);
  const definers = (await db.query<{ f: string }>(`select p.proname as f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and p.oid::regprocedure::text not in ('save_draft(uuid,uuid,integer,jsonb,uuid,uuid)', 'is_current_member(uuid,uuid)')`)).rows.map((x) => x.f);
  expect(definers.length === 0, `save_draft is the only security definer function added (found ${definers.join(", ") || "none"})`);
  // the transition is the server's (it trusts p_actor): the client roles cannot call it themselves
  for (const [who, role, sub] of [["a signed-out caller", "anon", ""], ["a signed-in member", "authenticated", U.a]] as const) {
    const call = await as(db, role, sub, () => db.query(`select save_draft($1, $2, 1, '{"goal":"direct-call"}'::jsonb, $3, $4)`, [P, d, U.a, randomUUID()])).then(() => "allowed", (e: { code?: string }) => e.code ?? "error");
    expect(call === "42501", `${who} may not execute save_draft directly (got ${call})`);
  }
  // and, whatever the shape, no relation shows the saved content to a non-member or a signed-out caller; a conflict first,
  // so a stored conflict answer (which carries the current content) is there to find
  await db.save(d, 0, { goal: "stale-2222" }, U.b);
  const rels = (await db.query<{ r: string }>(`select c.relname as r from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm') and c.relname not in ('users', 'projects', 'memberships')`)).rows.map((x) => x.r);
  for (const [who, role, sub] of [["a non-member", "authenticated", U.outsider], ["a signed-out caller", "anon", ""]] as const)
    for (const rel of rels) {
      const seen = await as(db, role, sub, () => count(db, `select count(*)::int as n from "${rel}" t where t::text like '%member-1111%'`))
        .catch((e: { code?: string; message?: string }) => e.code === "42501" ? 0 : `error ${e.code ?? ""} ${e.message ?? ""}`);
      expect(seen === 0, `${who} sees no saved content through ${rel} (got ${seen})`);
    }
  for (const t of ["drafts", "draft_versions"] as const) {
    expect(await readAs(db, "authenticated", U.outsider, t) === 0, `a non-member reads zero rows of ${t}`);
    expect(await readAs(db, "authenticated", U.removed, t) === 0, `a removed member reads zero rows of ${t}`);
    expect(await readAs(db, "authenticated", U.pending, t) === 0, `a member who is not admitted reads zero rows of ${t}`);
    expect(await readAs(db, "anon", "", t) === 0, `a signed-out caller reads zero rows of ${t}`);
    expect(await readAs(db, "authenticated", U.b, t) > 0, `a current member reads the rows of ${t}`);
  }
  await db.close();
});

const REQUIRED: Record<string, Record<string, string>> = {
  drafts: { id: "uuid", project_id: "uuid", current_version: "integer", created_by: "uuid", created_at: "timestamp with time zone" },
  draft_versions: { id: "uuid", draft_id: "uuid", project_id: "uuid", kind: "text", version: "integer", base_version: "integer",
    content: "jsonb", content_sha256: "text", request_id: "uuid", created_by: "uuid", created_at: "timestamp with time zone" },
};
const schema = (dir: string) => check("schema-conformance", "REQ-J02-04", async (expect) => {
  const db = await database(dir);
  for (const [table, cols] of Object.entries(REQUIRED)) {
    const have = new Map((await db.query<{ c: string; t: string }>(`select column_name as c, data_type as t from information_schema.columns where table_schema = 'public' and table_name = $1`, [table])).rows.map((r) => [r.c, r.t]));
    for (const [c, t] of Object.entries(cols)) expect(have.get(c) === t, `${table}.${c} of type ${t} (found ${have.get(c) ?? "none"})`);
    expect((await db.query<{ rls: boolean }>(`select relrowsecurity as rls from pg_class where oid = $1::regclass`, [`public.${table}`])).rows[0]?.rls, `row-level security enabled on ${table}`);
  }
  const d = await db.draft();
  await db.save(d, 0, { goal: "s-1111" }, U.a);
  // the rows below are valid but for the rule under test, and the refusal must be that rule's (SQLSTATE); the
  // candidate's own triggers are off meanwhile, so a table also guarded by a trigger is judged on its constraints
  await db.exec(`alter table draft_versions disable trigger user`);
  const insert = (kind: string, version: number | null) => db.query(`insert into draft_versions (draft_id, project_id, kind, version, base_version, content, content_sha256, request_id, created_by)
    values ($1, $2, $3, $4, 0, '{}', ${SHA_OF_EMPTY}, $5, $6)`, [d, P, kind, version, randomUUID(), U.a]).then(() => "inserted", (e: { code?: string }) => e.code ?? "error");
  const dup = await insert("accepted", 1);
  expect(["23505", "23P01"].includes(dup), `a second accepted row for the same draft version is refused as a unique violation (got ${dup})`);
  const bad = await insert("other", null);
  expect(["23514", "23503", "22P02"].includes(bad), `a kind other than accepted or conflict is refused by a constraint (got ${bad})`);
  await db.exec(`alter table draft_versions enable trigger user`);
  await db.close();
});

const api = (dir: string) => check("api-contract", "architecture §3", async (expect) => {
  const db = await database(dir);
  const mod = await import(pathToFileURL(join(dir, "route.ts")).href);
  let actor: string | null = U.a;
  const handler = mod.createPutHandler({
    currentUserId: async () => actor,
    saveDraft: async (a: { projectId: string; draftId: string; expectedVersion: number; content: object; actorId: string; requestId: string }) =>
      (await db.query<{ r: unknown }>(`select save_draft($1, $2, $3, $4::jsonb, $5, $6) as r`, [a.projectId, a.draftId, a.expectedVersion, JSON.stringify(a.content), a.actorId, a.requestId])).rows[0].r,
  });
  const put = async (draft: string, body: unknown, as: string | null = U.a) => {
    actor = as;
    const res: Response = await handler(new Request(`http://localhost/api/v1/projects/${P}/drafts/${draft}`, { method: "PUT", headers: { "content-type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }), { params: Promise.resolve({ projectId: P, draftId: draft }) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const d = await db.draft();
  const ok = await put(d, { expectedVersion: 0, content: { goal: "api-1111" }, requestId: randomUUID() });
  expect(ok.status === 200 && ok.body?.status === "saved" && ok.body?.version === 1, `200 saved version 1 (got ${ok.status})`);
  const conflict = await put(d, { expectedVersion: 0, content: { goal: "api-2222" }, requestId: randomUUID() }, U.b);
  expect(conflict.status === 409 && conflict.body?.current?.content?.goal === "api-1111" && conflict.body?.yours?.content?.goal === "api-2222", `409 conflict with both versions (got ${conflict.status})`);
  const anon = await put(d, { expectedVersion: 1, content: { goal: "x" }, requestId: randomUUID() }, null);
  expect(anon.status === 401, `401 signed out (got ${anon.status})`);
  const anonBad = await put(d, "not json", null);
  expect(anonBad.status === 401, `401 signed out before the body is validated (got ${anonBad.status})`);
  const unknown = await put(randomUUID(), { expectedVersion: 0, content: { goal: "x" }, requestId: randomUUID() });
  expect(unknown.status === 404, `404 unknown draft (got ${unknown.status})`);
  for (const [who, id] of [["non-member", U.outsider], ["not admitted", U.pending], ["removed member", U.removed]] as const) {
    const r = await put(d, { expectedVersion: 1, content: { goal: "x" }, requestId: randomUUID() }, id);
    expect(r.status === 404, `404 for a ${who} (DEC-160; got ${r.status})`);
  }
  for (const [what, body] of [["no expectedVersion", { content: {}, requestId: randomUUID() }], ["a negative expectedVersion", { expectedVersion: -1, content: {}, requestId: randomUUID() }],
    ["content not an object", { expectedVersion: 1, content: ["x"], requestId: randomUUID() }], ["requestId not a uuid", { expectedVersion: 1, content: {}, requestId: "r-1" }],
    ["a body that is not JSON", "not json"]] as const) {
    const r = await put(d, body);
    expect(r.status === 422, `422 for ${what} (got ${r.status})`);
  }
  expect(await count(db, `select count(*)::int as n from draft_versions where draft_id = $1`, [d]) === 2, "only the 200 and the 409 wrote rows");
  await db.close();
});

const decode = (html: string) => html.replace(/<!--.*?-->/g, "").replace(/<[^>]*>/g, "")
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const ui = (dir: string, recipe: Recipe) => check("conflict-ui", "spec §13 Save conflict", async (expect) => {
  const mod = await import(pathToFileURL(join(dir, "ConflictView.tsx")).href);
  for (const [cur, base] of [[7, 6], [12, 9]]) {   // two conflicts, so a message with fixed numbers fails
    let calls = 0;
    const conflict = { current: { version: cur, content: { goal: `current-eeee-${cur}` } }, yours: { base_version: base, content: { goal: `yours-ffff-${base}` } } };
    const html = renderToStaticMarkup(createElement(mod.default, { conflict, onKeepCurrent: () => { calls++; }, onUseMine: () => { calls++; } }));
    const text = decode(html);
    expect(text.includes(`current-eeee-${cur}`), `the current version's content is visible (version ${cur})`);
    expect(text.includes(`yours-ffff-${base}`), `the losing contribution's content is visible (base ${base})`);
    expect(text.includes(conflictMessage(recipe, cur, base)), `the conflict message of ${recipe} is shown (versions ${cur}/${base})`);
    if (recipe === "gen-draft-v2") expect(!text.includes(conflictMessage("gen-draft-v1", cur, base)), "the gen-draft-v1 message is gone (repair survived)");
    expect(/<button[^>]*data-action="keep-current"/.test(html), "a keep-current reconciliation button");
    expect(/<button[^>]*data-action="use-mine"/.test(html), "a use-mine reconciliation button");
    expect(calls === 0, "rendering resolves nothing by itself (no silent overwrite)");
  }
});

/** sha256 of each output file, for the run manifest's output_hashes. */
export const outputHashes = (dir: string) =>
  Object.fromEntries(OUTPUT_FILES.map((f) => [f, createHash("sha256").update(readFileSync(join(dir, f))).digest("hex")]));

/** Runs the five deciding checks on a candidate directory. The files are copied next to this harness first, so the
 *  candidate's imports resolve against the pinned dependencies (app/package-lock.json) and nothing else. */
export async function runChecks(outDir: string, recipe: Recipe): Promise<Result[]> {
  const missing = OUTPUT_FILES.filter((f) => !readdirSync(outDir).includes(f));
  if (missing.length) throw new Error(`candidate output lacks ${missing.join(", ")}`);
  const dir = mkdtempSync(join(__dirname, ".candidate-"));
  try {
    for (const f of OUTPUT_FILES) cpSync(join(outDir, f), join(dir, f));
    return [await ac08(dir), await ac02(dir), await schema(dir), await api(dir), await ui(dir, recipe)];
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
