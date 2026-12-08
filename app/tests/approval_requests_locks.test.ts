// T-AGT01-02: a raise and the act on the same subject run one after the other (ADR-019 point 3; review of a9d9b3aa4..bed4b5d4b,
// L-6). Two parts. The first reads the order of the locks in raise_request's body in the schema snapshot; it runs everywhere. The
// second runs a raise and approve_god_act at the same time on real Postgres (staging only: PGlite is one connection, so nothing
// interleaves there). The raise holds its share lock on the act's row, the approval waits for it, and after the raise commits the
// approval closes the request as granted.
// The act is a synthetic GOD holder's act on the holder's own record, and S raises its request: S is a party to every act, and the
// holder is the act's approver, so the rule does not name the raiser (revision v0.27.4, DEC-459 (2) refuses a request whose
// granter is its raiser). The test revokes the holder's GOD at its end.
// What the staging part leaves: the act, its GOD record entries, the request, the synthetic holder and the request_log rows are
// append-only. They stay until the next reset of the staging tables (db.ts open, cyberos.staging_reset), as the rows of the other
// staging lock tests do (admission_end_locks, audit4_races).
// A second staging case holds a raise open while end_admission of the raiser waits for the users row (review round 3, L-3). It
// leaves a synthetic person whose admission ended, until the same reset.
// Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { open, seed, U, withSessions, type Db, type Session } from "./db";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
const snapshot = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8");
/** The body of the one form of a function in the snapshot, its comments left out. */
const body = (fn: string) => {
  const forms = [...snapshot.matchAll(new RegExp(`^CREATE OR REPLACE FUNCTION public\\.${fn}\\([\\s\\S]*?^AS \\$function\\$([\\s\\S]*?)\\$function\\$;`, "gm"))];
  expect(forms.length, fn).toBe(1);
  return forms[0][1].replace(/--.*$/gm, "");
};
const at = (text: string, p: RegExp) => { const i = text.search(p); expect(i, String(p)).toBeGreaterThan(-1); return i; };

describe("raise_request locks the act's record before it reads whether the act is recorded", () => {
  it("the package for gate1, gate2 and acceptance, and the god_acts row for god_act, each before the insert", () => {
    const b = body("raise_request");
    const insert = at(b, /insert into approval_requests/);
    const locks = [...b.matchAll(/perform 1 from packages where id = v_package for share;/g)].map((m) => m.index ?? -1);
    expect(locks).toHaveLength(2);
    for (const i of locks) expect(i).toBeLessThan(insert);
    expect(at(b, /select \* into a from god_acts where id = \(p_subject->>'act'\)::uuid for share;/)).toBeLessThan(insert);
    // the immediate close reads the decisions and the act's state after the insert
    expect(at(b, /exists \(select 1 from decisions d where d\.gate = 1/)).toBeGreaterThan(insert);
  });
  it("the raiser's users row before the admission check and the project before the membership check, FOR KEY SHARE (review of bed4b5d4b..33ea8e7f9, M-a)", () => {
    const b = body("raise_request");
    expect(at(b, /perform 1 from users where id = p_actor for key share;/)).toBeLessThan(at(b, /is_admitted\(p_actor\)/));
    expect(at(b, /perform 1 from projects where id = v_project for key share;/)).toBeLessThan(at(b, /is_current_member\(v_project, p_actor\)/));
    // end_admission and remove_member take the locks that conflict with these
    expect(body("end_admission")).toMatch(/from users where id = p_user for update/);
    expect(body("remove_member")).toMatch(/from projects where id = p_project for update/);
  });
});

let db: Db;
beforeAll(async () => { db = await open(); await seed(db); });
afterAll(async () => { await db.close?.(); });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Waits until session `waiter` waits for session `holder`. */
async function blockedOn(waiter: Session, holder: Session, what: string) {
  for (let t = 0; ; t += 50) {
    const w = await db.query<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [holder.pid, waiter.pid]);
    if (w.rows[0].w) return;
    if (t > 15000) throw new Error(`timed out: ${what}`);
    await sleep(50);
  }
}

describe.skipIf(!REMOTE)("a raise held open and the approval of its GOD act (staging)", () => {
  it("the approval waits for the raise; after the raise commits, the approval closes the request as granted", async () => {
    const h = randomUUID();
    await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [h, `holder-${h}@example.test`]);
    await db.query(`select grant_god($1, $2, $3) as r`, [h, U.stephen, randomUUID()]);
    try {   // each step after the grant: the holder holds GOD no more at the end, also when a step fails
      const d = (await db.query<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [h])).rows[0].s;
      const act = (await db.query<{ r: { act_id: string; statement_sha256: string } }>(
        `select propose_god_act('set_notice_setting', $1::jsonb, 'users', $2, $3, $4::jsonb, null, null, $5, $6) as r`,   // the holder is $2 (text) and $5 (uuid): one parameter has one type
        [JSON.stringify(["C-26"]), h, d, JSON.stringify({ p_on: false }), h, randomUUID()])).rows[0].r;
      await withSessions(db, 2, async ([a, b]) => {
        await a.query("begin");
        const raised = await a.query<{ r: { request: { id: string; state: string } } }>(
          `select raise_request('god_act', null, $1::jsonb, 'r', 'g', 'd', $2, $3) as r`,
          [JSON.stringify({ act: act.act_id }), U.stephen, randomUUID()]);
        const id = raised.rows[0].r.request.id;
        const approval = b.query(`select approve_god_act($1, $2, $3, $4) as r`, [act.act_id, act.statement_sha256, h, randomUUID()]);
        await blockedOn(b, a, "approve_god_act waits for the raise's share lock");
        await a.query("commit");
        await approval;
        const s = (await db.query<{ s: string }>(`select state as s from approval_requests where id = $1`, [id])).rows[0].s;
        expect(s).toBe("granted");
      });
    } finally {
      await db.query(`select revoke_god($1, $2, $3)`, [h, U.stephen, randomUUID()]);
    }
  });
  it("an end of the raiser's admission waits for a raise held open; after the raise commits, the end marks the request stale (review round 3, L-3)", async () => {
    const x = randomUUID();
    await db.query(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [x, `raiser-${x}@example.test`]);
    await withSessions(db, 2, async ([a, b]) => {
      await a.query("begin");
      const raised = await a.query<{ r: { request: { id: string } } }>(
        `select raise_request('open_choice', null, $1::jsonb, 'r', 'g', 'd', $2, $3) as r`,
        [JSON.stringify({ question: "Held open?" }), x, randomUUID()]);
      const id = raised.rows[0].r.request.id;
      const end = b.query(`select end_admission($1, 'locks', $2, $3) as r`, [x, U.stephen, randomUUID()]);
      await blockedOn(b, a, "end_admission waits for the raise's lock on the users row");
      await a.query("commit");
      await end;
      const s = (await db.query<{ s: string }>(`select state as s from approval_requests where id = $1`, [id])).rows[0].s;
      expect(s).toBe("stale");
    });
  });
});
