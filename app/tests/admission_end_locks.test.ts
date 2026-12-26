// T-CH01-01 (DEC-421; ADR-013 point 1; revision v0.27.1 question Q8, DEC-451): end_admission locks the GOD record, then the
// org_admins rows, then each project where the person has a current membership in id order, then the users row and its refusal
// checks. appoint_approver, add_member and designate_evidence_reviewer lock the project and then the users row. So the two orders
// agree. An act of end_admission (approve_god_act, and propose_god_act for an act applied at once) takes the org_admins rows and
// the projects in the same order before it locks its subject, the users row. So the act path agrees too (review of 23dbfb00c, H1).
// If a membership starts between the act's project locks and its users row lock, the act refuses with god:subject_stale and
// changes nothing (review of 071da7e15, M-1). The act locks the users row FOR UPDATE, so no membership starts after that.
// An act that names core:maintenance takes the ROW SHARE lock of maintenance_windows before its row locks (review of 8b9dc7e84,
// L-1). A third part checks the ROW SHARE lock of resolve_paired_credential (DEC-126). From migration 0164, end_admission revokes
// the person's paired credentials and uses up their open approved pairings after the users row. redeem_pairing_code,
// approve_pairing and revoke_paired_credential lock that users row FOR KEY SHARE first (security review of 08ac048bb).
// god_act_subject_lock holds the act's subject lock and the race check once (review of 736ca8df8, L-c). An act of
// hand_over_org_admin takes the owner lock before the GOD record's lock, as the handover itself does (review of e10bed65c, M1;
// revision v0.29: the cancel of an owner recovery is no operation, and the handover is one, T-GOD03-02).
//
// Two parts. The first reads the order of the locks in the function bodies of the schema snapshot; it runs everywhere. The second
// runs the calls at the same time on real Postgres (staging only: PGlite is one connection, so nothing interleaves there). A
// third session holds the person's users row, so each call stops in the middle of its locks: the end after its project locks,
// the other call after its project lock. Then the third session lets go. With the order users row then projects, the two calls
// would each hold what the other waits for, and Postgres would end one of them with "deadlock detected" (40P01).
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { open, seed, U, withSessions, type Db, type Session } from "./db";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
const snapshot = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8");
/** The body of the one form of a function in the snapshot, its comments left out. */
const body = (fn: string) => {
  const forms = [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?^AS \\$function\\$([\\s\\S]*?)\\$function\\$;`, "gm"))];
  expect(forms.length, fn).toBe(1);
  return forms[0][1].replace(/--.*$/gm, "");
};
/** The place of each pattern in the text, in the order given; each must be found. */
const places = (text: string, patterns: RegExp[]) => patterns.map((p) => { const i = text.search(p); expect(i, String(p)).toBeGreaterThan(-1); return i; });
const increasing = (xs: number[]) => xs.every((x, i) => i === 0 || xs[i - 1] < x);

const GOD_RECORD = /pg_advisory_xact_lock\(hashtextextended\('god:record', 0\)\)/;
const OWNER_ROWS = /from org_admins where effective_to is null for update/;
const PROJECTS = /from projects p where p\.id in \(select ms\.project_id from memberships ms where ms\.user_id = p_user and ms\.effective_to is null\)\s+order by p\.id for no key update/;
const USERS_ROW = /from users where id = p_user for update/;

describe("the lock order of end_admission and of the calls it meets (DEC-421, DEC-451)", () => {
  it("end_admission: the GOD record, the org_admins rows, the person's projects in id order, then the users row and its checks", () => {
    const b = body("end_admission");
    const at = places(b, [GOD_RECORD, OWNER_ROWS, PROJECTS, USERS_ROW, /v_refusal := case/]);
    expect(increasing(at), JSON.stringify(at)).toBe(true);
    // no other lock of a projects row or a users row comes before the users row's
    expect(b.slice(0, at[3]).match(/\bfor (no key update|update|key share|share)\b/g)?.length).toBe(2);
  });
  it("god_act_subject_lock, the one subject lock of the act path: the org_admins rows, the projects, the subject, then the race check", () => {
    const b = body("god_act_subject_lock");
    const at = places(b, [/if v_person then\s+perform 1 from org_admins where effective_to is null for update;/,
      /from projects p\s+where p\.id in \(select ms\.project_id from memberships ms where ms\.user_id = try_uuid\(p_id\) and ms\.effective_to is null\)\s+order by p\.id for no key update/,
      // the subject's row by its key of any type (T-GOD03-04)
      /execute format\('select 1 from public\.%I t, jsonb_populate_record\(null::public\.%I, \$1\) k where %s for '\s+\|\| case when p_change = 'delete' or v_person or p_kind = 'service_identities' then 'update'/,
      // a membership that started between the project locks and the users row lock: refused (review of 071da7e15, M-1)
      /if v_person and exists \(select 1 from memberships ms where ms\.user_id = try_uuid\(p_id\) and ms\.effective_to is null\s+and ms\.project_id <> all\(v_locked\)\) then\s+raise exception 'ERR_STALE: \[god:subject_stale\]/]);
    expect(increasing(at), JSON.stringify(at)).toBe(true);
    // a GOD change of a users row can end the admission, so it takes the same locks (T-GOD02-12)
    expect(b).toContain("v_person boolean := p_fn = 'end_admission' or (p_fn = 'god_change' and p_kind is not distinct from 'users')");
  });
  it.each(["approve_god_act", "propose_god_act"])("%s: the GOD record's lock, then god_act_subject_lock, before the act applies or is written", (fn) => {
    const b = body(fn);
    const at = places(b, [GOD_RECORD, /\bgod_act_subject_lock\(op\.fn, op\.change, /,
      fn === "approve_god_act" ? /\bgod_apply_act\(/ : /\binsert into god_acts\b/]);
    expect(increasing(at), JSON.stringify(at)).toBe(true);
    expect(b.match(/\bgod_act_subject_lock\(/g)).toHaveLength(1);
    // before the subject lock, no lock of a projects row or a users row (review of 071da7e15, L-2)
    const before = b.slice(0, at[1]);
    expect(before.match(/from (projects|users)\b[^;]*\bfor (no key update|update|key share|share)\b/g) ?? []).toEqual([]);
    // with core:maintenance the act still takes the ROW SHARE lock of maintenance_windows before it (review of 8b9dc7e84, L-1)
    expect(before).toMatch(/then perform maintenance_guard\(\); else lock table maintenance_windows in row share mode; end if;/);
  });
  it.each(["approve_god_act", "propose_god_act", "hand_over_org_admin", "move_org_admin"])(
    "%s takes the owner lock before the GOD record's lock (review of e10bed65c, M1)", (fn) => {
      const b = body(fn);
      const at = places(b, [/lock table installation_settings in exclusive mode;/, GOD_RECORD]);
      expect(increasing(at), fn).toBe(true);
    });
  it("an act of an operation that can change the owner takes the table lock of the owner right after the owner lock", () => {
    // the operation alone gives the mode (T-OWNER01-03; ADR-015 point 2); owner_handover.test.ts holds the rule for each function
    for (const fn of ["approve_god_act", "propose_god_act"])
      expect(body(fn), fn).toMatch(/perform owner_lock\(v_owner\);\s+if v_owner then lock table installation_settings in exclusive mode; end if;/);
  });
  it.each(["appoint_approver", "add_member", "designate_evidence_reviewer"])("%s locks the project, then the users row", (fn) => {
    const at = places(body(fn), [/from projects where id = p_project for update/, /from users where id = p_user for share/]);
    expect(increasing(at), fn).toBe(true);
  });
  // migration 0164 (security review of 08ac048bb): end_admission revokes the person's paired credentials and uses up their open
  // approved pairings after the users row. The pairing functions lock the users row first too, so the two orders agree.
  it("end_admission: the users row, then the person's paired credentials and approved pairings", () => {
    const at = places(body("end_admission"), [USERS_ROW, /v_ends := end_admission_rights\(p_user, /]);   // T-GOD02-12: one function ends the rights
    expect(increasing(at), JSON.stringify(at)).toBe(true);
    const ends = places(body("end_admission_rights"), [/update paired_credentials set revoked_at = now\(\), revoked_by = p_actor where user_id = p_user and revoked_at is null;/,
      /update pairing_authorizations set used_at = now\(\), end_cause = 'admission_ended' where user_id = p_user and used_at is null and expires_at > now\(\);/]);
    expect(increasing(ends), JSON.stringify(ends)).toBe(true);
  });
  it.each([
    ["redeem_pairing_code", /from users u where u\.id = \(select x\.user_id from pairing_authorizations x where x\.code_sha256 = p_code_sha256\) for key share;/,
      [/from pairing_authorizations where code_sha256 = p_code_sha256 for update;/, /not is_admitted\(a\.user_id\)/, /update paired_credentials set/]],
    ["approve_pairing", /from users where id = p_actor for key share;/, [/not is_admitted\(p_actor\)/, /insert into pairing_authorizations/]],
    // 0173 (DEC-468 C1): the fact is read first without a lock; then the users row, the admission check, the party check, the credential
    ["revoke_paired_credential", /from users u where u\.id = v_person for key share;/,
      [/not is_admitted\(p_actor\)/, /\[channel:not_credential_party\]/, /from paired_credentials where id = p_credential for update;/, /update paired_credentials set/]],
  ] as const)("%s locks the person's users row FOR KEY SHARE before its admission check and its pairing rows", (fn, users, after) => {
    const b = body(fn);
    const at = places(b, [users, ...after]);
    expect(increasing(at), JSON.stringify(at)).toBe(true);
    // no other row lock comes before the users row's
    expect(b.slice(0, at[0]).match(/\bfor (no key update|update|key share|share)\b/g) ?? []).toEqual([]);
  });
});

let db: Db;
beforeAll(async () => { db = await open(); await seed(db); });
afterAll(async () => { await db.close?.(); });

const call = (fn: string, args: unknown[]) => `select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
type Settled = { ok: true; r: Record<string, unknown> } | { ok: false; e: Error & { code?: string } };
const settle = (p: Promise<{ rows: { r: Record<string, unknown> }[] }>): Promise<Settled> =>
  p.then((x) => ({ ok: true as const, r: x.rows[0].r }), (e) => ({ ok: false as const, e }));
const noDeadlock = (s: Settled, what: string) => {
  if (!s.ok) expect(s.e.code === "40P01" || /deadlock/i.test(s.e.message), `${what}: ${s.e.message}`).toBe(false);
};
/** Waits until session `waiter` waits for session `holder`. */
async function blockedOn(waiter: Session, holder: Session, what: string) {
  for (let t = 0; ; t += 50) {
    const w = await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [holder.pid, waiter.pid]);
    if (w.rows[0].w) return;
    if (t > 15000) throw new Error(`timed out: ${what}`);
    await sleep(50);
  }
}

describe("resolve_paired_credential and a maintenance window (DEC-126; review of 736ca8df8, L-b)", () => {
  it("takes the ROW SHARE lock of maintenance_guard before it reads whether a window is open", () => {
    const b = body("resolve_paired_credential");
    const at = places(b, [/lock table maintenance_windows in row share mode;/, /exists \(select 1 from maintenance_windows/]);
    expect(increasing(at)).toBe(true);
  });
});

describe("an act of end_admission runs with the act-path locks (review of 071da7e15, L-2)", () => {
  it("S's approved act ends the admission of a member of a project; the act applies", async () => {
    const p = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('act locks', $1) returning id`, [U.stephen])).rows[0].id;
    const x = randomUUID();
    await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [x, `act-locks-${x.slice(0, 8)}@example.test`]);
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, x, U.stephen]);
    // a paired credential and an open approved pairing of the person: the act revokes the one and uses up the other (migration 0164)
    const hex = (s: string) => createHash("sha256").update(s).digest("hex");
    const cred = (await db.query<{ id: string }>(`insert into paired_credentials (user_id, device_label, source, hash, expires_at)
      values ($1, 'act laptop', 'cli', $2, now() + interval '1 day') returning id`, [x, hex(`cred-${x}`)])).rows[0].id;
    await db.query(`insert into pairing_authorizations (code_sha256, user_id, client, device_label, source, code_challenge, redirect_uri, expires_at)
      values ($1, $2, 'cyberos cli', 'act desk', 'cli', repeat('a', 43), 'http://127.0.0.1:5000/callback', now() + interval '5 minutes')`, [hex(`code-${x}`), x]);
    const args = JSON.stringify({ p_reason: "act locks" });
    const sha = (await db.query<{ d: string }>(`select god_act_subject_sha256('end_admission', 'users', $1, god_operation_input('end_admission', $2::jsonb, $1)) as d`, [x, args])).rows[0].d;
    const act = (await db.query<{ r: { act_id: string; statement_sha256: string } }>(
      `select propose_god_act('end_admission', $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, $6) as r`,
      [JSON.stringify(["core:not_owner", "channel:approval_needs_session"]), x, sha, args, U.stephen, randomUUID()])).rows[0].r;
    const out = (await db.query<{ r: Record<string, unknown> }>(`select approve_god_act($1, $2, $3, $4) as r`,
      [act.act_id, act.statement_sha256, U.stephen, randomUUID()])).rows[0].r;
    expect(out).toMatchObject({ status: "applied", result: { status: "ended", credentials_revoked: 1 } });
    expect((await db.query(`select 1 from memberships where user_id = $1 and effective_to is null`, [x])).rows).toEqual([]);
    expect((await db.query(`select revoked_by from paired_credentials where id = $1`, [cred])).rows).toEqual([{ revoked_by: U.stephen }]);
    expect((await db.query(`select used_at is not null as used from pairing_authorizations where user_id = $1`, [x])).rows).toEqual([{ used: true }]);
  });
});

describe.skipIf(!REMOTE)("end_admission at the same time as appoint_approver, add_member and designate_evidence_reviewer (staging)", () => {
  /** A project of its own with S as approver; a new admitted person who is a current member of it. */
  async function fixture(): Promise<{ p: string; x: string }> {
    const p = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('locks', $1) returning id`, [U.stephen])).rows[0].id;
    const x = randomUUID();
    await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [x, `locks-${x.slice(0, 8)}@example.test`]);
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2), ($1, $3, $2)`, [p, U.stephen, x]);
    await db.query(`insert into approver_assignments (project_id, user_id, created_by) values ($1, $2, $2)`, [p, U.stephen]);
    return { p, x };
  }
  const rivals = (p: string, x: string): [string, unknown[]][] => [
    ["appoint_approver", [p, x, U.stephen, randomUUID()]],
    ["add_member", [p, x, U.stephen, randomUUID()]],
    ["designate_evidence_reviewer", [p, x, U.stephen, randomUUID()]],
  ];
  /** Session c holds the person's users row. Session a starts `first` and waits for c. Session b starts `second` and waits too.
   *  Then c lets go of the row. The result tells how each call ended. */
  async function interleave([a, b, c]: Session[], x: string, first: [string, unknown[]], second: [string, unknown[]]) {
    await c.query("begin");
    await c.query(`select 1 from users where id = $1 for update`, [x]);
    const pa = settle(a.query(call(...first), first[1]));
    await blockedOn(a, c, `${first[0]} to wait for the held users row`);
    const pb = settle(b.query(call(...second), second[1]));
    await blockedOn(b, a, `${second[0]} to wait for ${first[0]}`).catch(() => blockedOn(b, c, `${second[0]} to wait`));
    await c.query("commit");
    return { a: await pa, b: await pb };
  }

  for (const order of ["the end first", "the other call first"] as const) {
    it(`${order}: each of the three calls and the end both finish, no deadlock; no role outlives the admission`, async () => {
      for (const i of [0, 1, 2]) {
        const { p, x } = await fixture();
        const end: [string, unknown[]] = ["end_admission", [x, "locks", U.stephen, randomUUID()]];
        const rival = rivals(p, x)[i];
        await withSessions(db, 3, async (s) => {
          const r = order === "the end first" ? await interleave(s, x, end, rival) : await interleave(s, x, rival, end);
          const [e, o] = order === "the end first" ? [r.a, r.b] : [r.b, r.a];
          noDeadlock(e, `end_admission against ${rival[0]}`); noDeadlock(o, rival[0]);
          if (!e.ok) throw e.e;
          // the end ended the admission, or refused it because the rival made the person the approver first
          expect(["ended", "refused"], rival[0]).toContain(e.r.status);
          if (e.r.status === "ended") {
            const left = await db.query(`select 1 from memberships where user_id = $1 and effective_to is null
              union all select 1 from approver_assignments where user_id = $1 and effective_to is null
              union all select 1 from evidence_reviewer_designations where user_id = $1 and effective_to is null`, [x]);
            expect(left.rows.length, `${rival[0]}: a role outlives the end`).toBe(0);
          }
        });
      }
    }, 120_000);
  }
});

/** The two acts that end an admission: the operation, and a GOD change of the users row (T-GOD02-12). */
const ENDING: [string, string[], object][] = [["end_admission", ["core:not_owner", "channel:approval_needs_session"], { p_reason: "act race" }],
  ["god_change", ["god:not_owner", "channel:approval_needs_session"], { p_fields: { admitted_at: null } }]];
describe.skipIf(!REMOTE).each(ENDING)("an act of %s that ends an admission, and a membership that starts while it runs (staging; review of 736ca8df8, L-a)", (op, codes, input) => {
  it("the act refuses god:subject_stale, changes nothing and stays proposed", async () => {
    const p = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('act race', $1) returning id`, [U.stephen])).rows[0].id;
    const q2 = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('act race 2', $1) returning id`, [U.stephen])).rows[0].id;
    const x = randomUUID();
    await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [x, `act-race-${x.slice(0, 8)}@example.test`]);
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, x, U.stephen]);
    const args = JSON.stringify(input);
    const sha = (await db.query<{ d: string }>(`select god_act_subject_sha256($3, 'users', $1, god_operation_input($3, $2::jsonb, $1)) as d`, [x, args, op])).rows[0].d;
    const act = (await db.query<{ r: { act_id: string; statement_sha256: string } }>(
      `select propose_god_act($7, $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, $6) as r`,
      [JSON.stringify(codes), x, sha, args, U.stephen, randomUUID(), op])).rows[0].r;
    await withSessions(db, 2, async ([a, c]) => {
      // session c starts a membership as add_member does: the users row FOR SHARE, then the insert
      await c.query("begin");
      await c.query(`select 1 from users where id = $1 for share`, [x]);
      const pa = settle(a.query(call("approve_god_act", [0, 0, 0, 0]), [act.act_id, act.statement_sha256, U.stephen, randomUUID()]));
      await blockedOn(a, c, "the act to wait for the users row");
      await c.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [q2, x, U.stephen]);
      await c.query("commit");
      const out = await pa;
      expect(out.ok).toBe(false);
      if (!out.ok) expect(out.e.message).toMatch(/^ERR_STALE: \[god:subject_stale\] A membership of the person started while the act ran\./);
    });
    expect((await db.query<{ state: string }>(`select state from god_acts where id = $1`, [act.act_id])).rows[0].state).toBe("proposed");
    expect((await db.query(`select 1 from memberships where user_id = $1 and effective_to is null`, [x])).rows.length).toBe(2);
  }, 120_000);

  it("a bare insert into memberships waits for the act's FOR UPDATE lock of the users row (review of 8b9dc7e84, L-3)", async () => {
    const p = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('act hold', $1) returning id`, [U.stephen])).rows[0].id;
    const x = randomUUID();
    await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [x, `act-hold-${x.slice(0, 8)}@example.test`]);
    const args = JSON.stringify(input);
    const sha = (await db.query<{ d: string }>(`select god_act_subject_sha256($3, 'users', $1, god_operation_input($3, $2::jsonb, $1)) as d`, [x, args, op])).rows[0].d;
    const act = (await db.query<{ r: { act_id: string; statement_sha256: string } }>(
      `select propose_god_act($7, $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, $6) as r`,
      [JSON.stringify(codes), x, sha, args, U.stephen, randomUUID(), op])).rows[0].r;
    await withSessions(db, 2, async ([a, c]) => {
      // session a applies the act and keeps its transaction open; session c inserts a membership with no lock first, as
      // bootstrap_load does. The foreign key check of c takes FOR KEY SHARE on the users row, which waits for FOR UPDATE.
      await a.query("begin");
      await a.query(call("approve_god_act", [0, 0, 0, 0]), [act.act_id, act.statement_sha256, U.stephen, randomUUID()]);
      const pc = settle(c.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3) returning 1 as r`, [p, x, U.stephen]));
      await blockedOn(c, a, "the insert to wait for the act's users row lock");
      await a.query("commit");
      noDeadlock(await pc, "the insert after the act");
    });
  }, 120_000);
});

describe.skipIf(!REMOTE)("an end at the same time as an AI request, a pairing code and a direction token (staging)", () => {
  const person = async () => {
    const x = randomUUID(); await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [x, `n1-${x.slice(0, 8)}@example.test`]); return x;
  };
  const rpc = async (fn: string, args: unknown[]) => (await db.query<{ r: Record<string, string> }>(call(fn, args), args)).rows[0].r;
  const hex = () => createHash("sha256").update(randomUUID()).digest("hex");
  const agent = async (who: string) => (await rpc("register_service_identity", ["Race Agent", who, false, "agent", new Date(Date.now() + 86_400_000).toISOString(), hex(), U.stephen, randomUUID(), "session"])).identity_id;
  const refused = (o: Settled, re: RegExp) => { expect(o.ok).toBe(false); if (!o.ok) expect(o.e.message).toMatch(re); };
  /** Session a ends the admission and keeps its transaction open. Session b starts `other` and waits for a. Then a commits. */
  const during = async (x: string, other: [string, unknown[]], end: [string, unknown[]] = ["end_admission", [x, "race", U.stephen, randomUUID()]]) => {
    let o!: Settled;
    await withSessions(db, 2, async ([a, b]) => {
      await a.query("begin"); const e = await settle(a.query(call(...end), end[1])); if (!e.ok) throw e.e;
      const pb = settle(b.query(call(...other), other[1])); await blockedOn(b, a, `${other[0]} to wait for the end`);
      await a.query("commit"); o = await pb; noDeadlock(o, other[0]);
    });
    return o;
  };
  /** A person with a workstation and a conversation in a project that can use one AI profile. */
  const requester = async (cloud: boolean) => {
    const x = await person(); const p = (await db.query<{ id: string }>(`insert into projects (name, created_by) values ('ai race', $1) returning id`, [U.stephen])).rows[0].id;
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, x, U.stephen]);
    const draft = (await rpc("create_draft", [p, "D", x, randomUUID()])).draft_id; await rpc("save_draft", [p, draft, 0, JSON.stringify({ intent: "v1" }), x, randomUUID()]);
    const conversation = (await rpc("start_conversation", [p, draft, "c", x, randomUUID()])).conversation_id;
    const profile = (await db.query<{ id: string }>(cloud
      ? `insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd) values ($1, 'cloud:anthropic', 'cloud', 'm-1', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`
      : `insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm-1', true, 'T1') returning id`, [`race-${p.slice(0, 8)}`])).rows[0].id;
    if (cloud) await db.query(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'anthropic', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [profile, U.stephen]);
    await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [p, profile, U.stephen]);
    return { x, project: p, ask: ["create_inference_request", [conversation, profile, "discovery.propose", "gen-draft-v1", x, randomUUID()]] as [string, unknown[]] };
  };
  const workstation = async (x: string) => {
    const hash = hex(); const { code } = await rpc("create_pairing_code", [x, randomUUID()]);
    expect(await rpc("pair_device", [code, "race laptop", hash])).toMatchObject({ status: "paired" }); return hash;
  };
  it("a cloud request that waits while the end runs is refused, and nothing is recorded or reserved", async () => {
    const { x, ask } = await requester(true); refused(await during(x, ask), /\[C-06-membership\]/);
    expect((await db.query(`select 1 from inference_jobs where created_by = $1`, [x])).rows).toEqual([]);
  }, 120_000);
  it("a request of an agent identity that waits while the agent is retired is refused", async () => {
    const a = await agent(U.stephen); const { project, ask } = await requester(true); await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, a, U.stephen]);
    refused(await during(a, [ask[0], [...ask[1].slice(0, 4), a, randomUUID()]], ["retire_service_identity", [a, U.stephen, randomUUID()]]), /\[C-06-membership\]/);
    expect((await db.query(`select 1 from inference_jobs where created_by = $1`, [a])).rows).toEqual([]);
  }, 120_000);
  it("a request that comes first is ended by the end that waits for it", async () => {
    const { x, ask } = await requester(false); const end = [x, "race", U.stephen, randomUUID()];
    await withSessions(db, 2, async ([a, b]) => {
      await a.query("begin"); const [{ r }] = (await a.query<{ r: Record<string, string> }>(call(...ask), ask[1])).rows; expect(r.status).toBe("queued");
      const pb = settle(b.query(call("end_admission", end), end)); await blockedOn(b, a, "the end to wait for the request"); await a.query("commit");
      const o = await pb; noDeadlock(o, "the end after the request"); expect(o.ok && o.r).toMatchObject({ status: "ended", requests_ended: 1 });
      expect((await db.query(`select status, refusal_reason from inference_jobs where id = $1`, [r.job_id])).rows).toEqual([{ status: "refused", refusal_reason: "requester_not_member" }]);
    });
  }, 120_000);
  it("a new pairing code, a redeemed code and a new direction token each wait for the end, and then are refused", async () => {
    const x = await person(); refused(await during(x, ["create_pairing_code", [x, randomUUID()]]), /\[core:not_admitted\]/);
    const z = await person(); refused(await during(z, ["create_direction_token", [await agent(U.stephen), "race", new Date(Date.now() + 3_600_000).toISOString(), hex(), z, randomUUID()]]), /\[god:direction_not_admitted\]/);
    const y = await person(); const { code } = await rpc("create_pairing_code", [y, randomUUID()]);
    const paired = await during(y, ["pair_device", [code, "race laptop", hex()]]);
    expect(paired.ok && paired.r).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
    expect((await db.query(`select 1 from pairing_codes where user_id = any($1) and used_at is null union all select 1 from devices where user_id = any($1) union all select 1 from god_direction_tokens where person = any($1)`, [[x, y, z]])).rows).toEqual([]);
  }, 120_000);
  it("a code that is redeemed after the end has the users row, and before it comes to the codes, makes no deadlock", async () => {
    const x = await person(); const { code } = await rpc("create_pairing_code", [x, randomUUID()]); const end = [x, "race", U.stephen, randomUUID()];
    await withSessions(db, 2, async ([a, b]) => {
      await a.query("begin"); await a.query(`select 1 from users where id = $1 for update`, [x]);   // the first lock of the end
      const p = [code, "race laptop", hex()]; const pb = settle(b.query(call("pair_device", p), p)); await blockedOn(b, a, "the pairing to wait for the users row");
      const e = await settle(a.query(call("end_admission", end), end)); noDeadlock(e, "the end"); expect(e.ok && e.r).toMatchObject({ status: "ended" });
      await a.query("commit"); const o = await pb; noDeadlock(o, "the pairing"); expect(o.ok && o.r).toEqual({ status: "refused", reason: "sdd:pairing_invalid" });
    });
  }, 120_000);
  it("a workstation request that waits while the end runs does not wait for a new admission", async () => {
    const { x, project, ask } = await requester(false); const o = await during(x, ask);
    await rpc("admit_user", [x, (await db.query<{ email: string }>(`select email from users where id = $1`, [x])).rows[0].email, U.stephen, randomUUID()]);
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, x, U.stephen]);
    expect(await rpc("connector_claim", [await workstation(x)])).toEqual({ status: "none" });
    refused(o, /\[C-06-membership\]/);
    expect((await db.query(`select 1 from inference_jobs where created_by = $1`, [x])).rows).toEqual([]);
  }, 120_000);
});

describe.skipIf(!REMOTE)("an act of hand_over_org_admin and a handover at the same time (staging; review of e10bed65c, M1)", () => {
  it("the approval waits for the owner lock before the GOD record's lock, so the handover's next lock does not wait for it", async () => {
    // the act names S as the person to hand over to and does not name god:not_owner: when it applies the handover refuses `self`,
    // which is enough here
    const args = JSON.stringify({});
    const sha = (await db.query<{ d: string }>(`select god_act_subject_sha256('hand_over_org_admin', 'users', $1, god_operation_input('hand_over_org_admin', $2::jsonb, $1)) as d`, [U.stephen, args])).rows[0].d;
    const act = (await db.query<{ r: { act_id: string; statement_sha256: string } }>(
      `select propose_god_act('hand_over_org_admin', $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, $6) as r`,
      [JSON.stringify(["C-26", "channel:approval_needs_session"]), U.stephen, sha, args, U.stephen, randomUUID()])).rows[0].r;
    await withSessions(db, 2, async ([a, h]) => {
      // session h does what hand_over_org_admin does first: the owner lock, then the GOD record's lock
      await h.query("begin");
      await h.query(`lock table installation_settings in exclusive mode`);
      const pa = settle(a.query(call("approve_god_act", [0, 0, 0, 0]), [act.act_id, act.statement_sha256, U.stephen, randomUUID()]));
      await blockedOn(a, h, "the approval to wait for the owner lock");
      // the approval holds no GOD record's lock yet: h takes it at once
      await h.query(`select pg_advisory_xact_lock(hashtextextended('god:record', 0))`);
      await h.query("commit");
      noDeadlock(await pa, "the approval after the handover");
    });
  }, 120_000);
});
