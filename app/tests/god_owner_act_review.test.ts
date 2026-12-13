// The review fixes of 0175 (T-GOD03-02; migration god_owner_act_review; revision v0.29; DEC-248 clause 2; D-082, REQ-DIST-15).
// H-1: a cause of god:not_owner lets an act through only by god_set_aside, when the act applies. The proposal and the approval
// only refuse early. M-1: inside a GOD act, the kind of the person whom a pending owner recovery names does not change.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { authStandIn, open, seed, U, withRollback, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";

let db: Db;
let f: ReturnType<typeof teamFixtures>;
let holder: string;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
/** The code an act of an approval function names, so its operation gets the channel session (ADR-017 point 4). */
const SESSION = "channel:approval_needs_session";
const digest = async (kind: string, id: string) => (await q<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, id]))[0].s;
/** The error message of `call`, or "ok" when it does not throw. A savepoint keeps the transaction usable. */
const outcome = async (call: () => Promise<unknown>) => {
  await db.exec("savepoint o");
  try { await call(); await db.exec("release savepoint o"); return "ok"; }
  catch (e) { await db.exec("rollback to savepoint o"); return (e as Error).message; }
};

beforeAll(async () => {
  db = await open(); await seed(db); await authStandIn(db);
  f = teamFixtures(() => db);
  holder = await f.person("Review Holder");
  await rpc("grant_god", [holder, U.stephen, rid()]);
}, 120_000);
afterAll(async () => { await db.close?.(); });

describe("H-1: the cause of god:not_owner is decided by god_set_aside when the act applies (DEC-248 clause 2)", () => {
  const ADMISSION = /^ERR_FORBIDDEN: \[god:not_owner\] Only a signed-in account is admitted, under that account's own sign-in address\.$/;
  /** An act of admit_user under an address that is not the account's own: the cause admission-account. */
  const proposeAdmission = async () => rpc("propose_god_act", ["admit_user", JSON.stringify(["god:not_owner", "core:not_owner", SESSION]), "users", U.pending,
    await digest("users", U.pending), JSON.stringify({ p_email: "not-the-account@example.test" }), null, null, holder, rid()]);

  it("an act that names god:not_owner passes the proposal; when god_set_aside answers no at apply, the cause refuses the act", async () => {
    await withRollback(db, async () => {
      const a = await proposeAdmission();
      expect(a).toMatchObject({ act_id: expect.any(String) });
      // god_set_aside is the one deciding function: when it answers no, nothing else lets the cause through
      await q(`create or replace function god_set_aside(p_code text, p_kind text, p_id text) returns boolean
               language sql stable security definer set search_path = public as $f$ select false $f$`);
      expect(await outcome(() => rpc("approve_god_act", [a.act_id, a.statement_sha256, holder, rid()]))).toMatch(ADMISSION);
      expect((await q<{ state: string }>(`select state from god_acts where id = $1`, [a.act_id]))[0].state).toBe("proposed");
    });
  });
  it("with god_set_aside as it is, the act that names the code is not refused for the cause", async () => {
    await withRollback(db, async () => {
      const a = await proposeAdmission();
      expect(await outcome(() => rpc("approve_god_act", [a.act_id, a.statement_sha256, holder, rid()]))).not.toMatch(ADMISSION);
    });
  });
  it("an act that does not name god:not_owner is refused for the cause at the proposal, as before", async () => {
    await withRollback(db, async () => {
      const subjectSha = await digest("users", U.pending);
      expect(await outcome(() => rpc("propose_god_act", ["admit_user", JSON.stringify(["core:not_owner", SESSION]), "users", U.pending,
        subjectSha, JSON.stringify({ p_email: "not-the-account@example.test" }), null, null, holder, rid()])))
        .toMatch(/\[god:not_owner\]/);
    });
  });
});

describe("M-1: the kind of the person whom a pending owner recovery names (D-082, REQ-DIST-15)", () => {
  /** A fixture act applying in this transaction that names god:not_owner on the person, as the restore writer writes one. */
  const applyingOn = async (id: string) => {
    const act = randomUUID();
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256,
               state, applying_txid, approved_by, request_id)
             values ($1, $2, 'owner:fixture', 'god_change', '{god:not_owner}', 'users', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, $5)`,
      [act, U.stephen, id, "0".repeat(64), rid()]);
    await q(`select set_config('cyberos.core_write', '', true)`);
    await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
  };
  const toService = (id: string) => outcome(() => q(`update users set kind = 'service' where id = $1`, [id]));
  const RECOVERY = /^ERR_FORBIDDEN: \[god:recovery_cancel_not_owner\] /;

  it("while a recovery names the person, a GOD change of the person's kind is refused with the cancel's code", async () => {
    await withRollback(db, async () => {
      expect(await rpc("start_owner_recovery", ["pending@example.test", "operator", "the drill", rid()])).toMatchObject({ status: "started" });
      await applyingOn(U.pending);
      expect(await toService(U.pending)).toMatch(RECOVERY);
    });
  });
  it("with no recovery pending, the act that names god:not_owner on the person changes the kind", async () => {
    await withRollback(db, async () => {
      await applyingOn(U.pending);
      expect(await toService(U.pending)).not.toMatch(RECOVERY);
      expect(await toService(U.pending)).not.toMatch(/\[god:not_owner\]/);
    });
  });
  it("a recovery that names another person does not stop the change", async () => {
    await withRollback(db, async () => {
      expect(await rpc("start_owner_recovery", ["someone.else@example.test", "operator", "the drill", rid()])).toMatchObject({ status: "started" });
      await applyingOn(U.pending);
      expect(await toService(U.pending)).not.toMatch(RECOVERY);
    });
  });
});
