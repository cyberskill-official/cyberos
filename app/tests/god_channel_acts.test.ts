// Review M1 of T-CH01-01 (spec REQ-CH-06; ADR-017 point 4): a GOD act runs no session-only act of S. It reaches an approval function
// only when it names channel:approval_needs_session; until revision v0.27.1 decides the mechanism, an act that does not name it is
// refused. god_run_operation passes the channel itself, session, never by the default and never from the act's arguments.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { open, seed, U, type Db } from "./db";

let db: Db;
beforeAll(async () => { db = await open(); await seed(db); });

/** Runs an operation as an act with these codes and arguments would run it: god_run_operation on a god_acts value. */
const run = (operation: string, ruleCodes: string[], args: Record<string, unknown> = {}) =>
  db.query(`select god_run_operation(jsonb_populate_record(null::god_acts, $1::jsonb))`, [JSON.stringify({
    id: randomUUID(), operation, rule_codes: ruleCodes, args, holder: U.stephen, subject_kind: "package_revisions",
    subject_id: randomUUID(), run_request_id: randomUUID() })]);
const message = (p: Promise<unknown>) => p.then(() => "ran", (e: Error) => e.message);

describe("god_run_operation and the channel (REQ-CH-06; review M1)", () => {
  it("an act that runs set_answerable_person, a session-only act of S, is refused god:session_only, whatever it names", async () => {
    for (const codes of [[], ["channel:approval_needs_session"], ["god:session_only"]])
      expect(await message(run("set_answerable_person", codes)), codes.join()).toMatch(/^ERR_FORBIDDEN: \[god:session_only\]/);
  });
  it("an act that runs an approval function and does not name channel:approval_needs_session is refused that code", async () => {
    for (const op of ["gate1_approve", "gate2_accept", "register_service_identity", "retire_service_identity", "rotate_service_credential"])
      expect(await message(run(op, ["C-26"])), op).toMatch(/^ERR_FORBIDDEN: \[channel:approval_needs_session\]/);
  });
  it("an act that names the code reaches the function with the channel session, also when its arguments name another channel", async () => {
    // gate1_approve refuses each channel but session as its first act. So a refusal of the made-up revision shows that the
    // runner passed the channel session and dropped the act's p_channel (review L-b).
    const out = await message(run("gate1_approve", ["channel:approval_needs_session"], { p_subject_sha256: "0".repeat(64), p_channel: "paired" }));
    expect(out).toBe("ERR_NOT_FOUND: [sdd:record_missing] The record named does not exist.");
    // the same call with the channel paired, made directly, is refused for the channel first
    expect(await message(db.query(`select gate1_approve($1, $2, $3, $4, null, null, 'paired')`,
      [randomUUID(), "0".repeat(64), U.stephen, randomUUID()]))).toMatch(/^ERR_FORBIDDEN: \[channel:approval_needs_session\]/);
  });
});
