// T-GOD02-04a (revision v0.26.5; ADR-016 point 1a, DEC-368, DEC-386, DEC-387; migration 0150): the pairing act. An identity's
// create_pairing_code act on its own record issues a code that records the act (pairing_codes.god_act_id); pair_device uses that act
// once at redemption, skipping only the refusals whose codes the act names, and checks connector:pair_person_only before the
// owner's admission. During an open window a redemption is refused with maintenance_guard's own refusal unless the act names
// core:maintenance, the act left unused; a person's code, with no act, is redeemed as before, and refused during a window.
// Security-sensitive (sign-in and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, seed, U, withRollback, type Db } from "./db";
import { teamFixtures, rid } from "./team-fixtures";

let db: Db;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const MAINT = /ERR_MAINTENANCE: \[core:maintenance\] A write is refused while a maintenance window is open/;

async function refused(fn: () => Promise<unknown>): Promise<string> {
  await db.exec("savepoint r");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint r"); return (e as Error).message; }
  await db.exec("release savepoint r");
  throw new Error("expected a refusal");
}

let nightly: string;   // an unattended identity holding GOD: its act applies at proposal
/** The identity's pairing act on its own record, applied at once; the code it issued. */
const pairingAct = async (codes: string[]) => {
  const s = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [nightly]))[0].s;
  // the pairing act names channel:approval_needs_session (ADR-016 point 1a; revision v0.27.1)
  const r = await rpc("propose_god_act", ["create_pairing_code", JSON.stringify([...codes, "channel:approval_needs_session"]), "users", nightly, s, "{}", null, null, nightly, rid()]);
  expect(r).toMatchObject({ status: "applied", state: "applied", result: { status: "issued" } });
  return { act: r.act_id as string, code: r.result.code as string };
};
const used = async (act: string) => (await q<{ u: boolean }>(`select used_at is not null as u from god_acts where id = $1`, [act]))[0].u;

beforeAll(async () => {
  db = await open(); await seed(db);
  const person = await teamFixtures(() => db).person("Answering Person");
  nightly = (await rpc("register_service_identity", ["Nightly Job", person, true, later(86_400_000), sha(randomUUID()), U.stephen, rid()])).identity_id as string;
  await rpc("grant_god", [nightly, "Standing statement: the nightly job may pair its workstation.", U.stephen, rid(), "session"]);
}, 120_000);

describe("the pairing act (ADR-016 point 1a, DEC-368)", () => {
  it("without an act an identity is refused a code, connector:pair_person_only first", async () => {
    await expect(rpc("create_pairing_code", [nightly, rid()])).rejects.toThrow(/ERR_FORBIDDEN: \[connector:pair_person_only\]/);
  });
  it("an identity's act issues a code recording it; pair_device uses it once and pairs the identity's workstation", async () => {
    await withRollback(db, async () => {
      const { act, code } = await pairingAct(["connector:pair_person_only", "core:not_admitted"]);
      expect((await q<{ god_act_id: string }>(`select god_act_id from pairing_codes where code_sha256 = $1`, [sha(code)]))[0].god_act_id).toBe(act);
      expect(await used(act)).toBe(false);
      expect(await rpc("pair_device", [code, "runner", sha("t1")])).toMatchObject({ status: "paired", user_id: nightly });
      expect(await used(act)).toBe(true);
    });
  });
  it("pair_device checks connector:pair_person_only before the owner's admission; an act not naming it does not pair", async () => {
    await withRollback(db, async () => {
      // a code of an identity with no act (written directly: create_pairing_code refuses it): the first refusal is pair_person_only
      await q(`insert into pairing_codes (code_sha256, user_id, expires_at) values ($2, $1, now() + interval '10 minutes')`, [nightly, sha("AAAAAAAAAAAAAAAAAAAA")]);
      expect(await refused(() => rpc("pair_device", ["AAAAAAAAAAAAAAAAAAAA", "runner", sha("t2")]))).toMatch(/\[connector:pair_person_only\]/);
      // an act naming only core:not_admitted is refused at issue by pair_person_only, nothing issued
      const n = Number((await q<{ n: number }>(`select count(*)::int as n from pairing_codes where user_id = $1`, [nightly]))[0].n);
      const s = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [nightly]))[0].s;
      expect(await refused(() => rpc("propose_god_act", ["create_pairing_code", JSON.stringify(["core:not_admitted", "channel:approval_needs_session"]), "users", nightly, s, "{}", null, null, nightly, rid()])))
        .toMatch(/\[connector:pair_person_only\]/);
      expect(Number((await q<{ n: number }>(`select count(*)::int as n from pairing_codes where user_id = $1`, [nightly]))[0].n)).toBe(n);
    });
  });
  it("during a window a redemption under an act not naming core:maintenance is refused, the act unused; one naming it redeems", async () => {
    await withRollback(db, async () => {
      const without = await pairingAct(["connector:pair_person_only", "core:not_admitted"]);
      const withCode = await pairingAct(["connector:pair_person_only", "core:maintenance", "core:not_admitted"]);
      await rpc("set_maintenance", [true, "restore drill", U.stephen, rid()]);
      expect(await refused(() => rpc("pair_device", [without.code, "runner", sha("t3")]))).toMatch(MAINT);
      expect(await used(without.act)).toBe(false);
      expect(await rpc("pair_device", [withCode.code, "runner", sha("t4")])).toMatchObject({ status: "paired", user_id: nightly });
      expect(await used(withCode.act)).toBe(true);
      // a person's code, with no act, is refused during the window as before
      await rpc("set_maintenance", [false, "pause", U.stephen, rid()]);
      const code = (await rpc("create_pairing_code", [U.demo, rid()])).code as string;
      await rpc("set_maintenance", [true, "restore drill", U.stephen, rid()]);
      expect(await refused(() => rpc("pair_device", [code, "mac", sha("t5")]))).toMatch(MAINT);
      await rpc("set_maintenance", [false, "drill over", U.stephen, rid()]);
    });
  });
  // the review of fc59262e5, H-6 (migration 0186): the table keeps the code's SHA-256, so no act, entry or log holds a live code
  it("a code is kept as its SHA-256: the table, the request log, a replay and a GOD act's statement and entry hold no plain code", async () => {
    await withRollback(db, async () => {
      const req = rid();
      const r = await rpc("create_pairing_code", [U.demo, req]);
      const code = r.code as string;
      expect(code).toMatch(/^[0-9A-F]{20}$/);
      expect(await q(`select user_id from pairing_codes where code_sha256 = $1`, [sha(code)])).toEqual([{ user_id: U.demo }]);
      expect(await q(`select 1 from pairing_codes where code_sha256 = $1 or code_sha256 = lower($1)`, [code])).toEqual([]);
      // the request log keeps no code, so a replay of the same request answers issued_before, with no code (0191, L-1)
      expect(JSON.stringify(await q(`select response from request_log where request_id = $1`, [req]))).not.toContain(code);
      expect(await rpc("create_pairing_code", [U.demo, req])).toEqual({ status: "issued_before" });
      // an act on the row names its digest: the act, its statement and its entry hold no code
      const s = (await q<{ s: string }>(`select god_subject_sha256('pairing_codes', $1) as s`, [sha(code)]))[0].s;
      const a = await rpc("propose_god_act", ["god_read", JSON.stringify(["C-26"]), "pairing_codes", sha(code), s, "{}", null, null, nightly, rid()]);
      expect(a).toMatchObject({ status: "applied", subject_id: sha(code) });
      expect(JSON.stringify(await q(`select * from god_acts where id = $1`, [a.act_id]))).not.toContain(code);
      expect(JSON.stringify(await q(`select * from god_record where act_id = $1`, [a.act_id]))).not.toContain(code);
      // the person still pairs with the plain code, in any case and with spaces or dashes
      expect(await rpc("pair_device", [` ${code.slice(0, 10).toLowerCase()}-${code.slice(10)} `, "mac", sha("t7")])).toMatchObject({ status: "paired", user_id: U.demo });
    });
  });
  // the review of ea4d103c1, L-2 (migration 0191): the migration stops while a GOD act or a GOD record entry names a pairing_codes
  // row by its plain code. The review of 2cb808ceb, L-1: it stops only when that code is live (not used and not expired). This runs
  // the migration's check block on such states, and on the state as it is.
  it("the check of 0191 raises only when a GOD record entry names a live pairing code by its plain code", async () => {
    const text = readFileSync(join(__dirname, "..", "supabase", "migrations", "0191_pairing_code_replay.sql"), "utf8");
    const check = /^do \$check\$[\s\S]*?^end \$check\$;/m.exec(text)![0];
    const plain = "ABCDEF0123456789ABCD";
    await withRollback(db, async () => {
      await db.exec(check);   // every row names its digest: the check passes
      await q(`select append_god_entry('act', jsonb_build_object('operation', 'god_read', 'subject_kind', 'pairing_codes', 'subject_id', $1::text))`, [plain]);
      await db.exec(check);   // the plain code names no pairing_codes row: it is no key, and the check passes
      await q(`insert into pairing_codes (code_sha256, user_id, expires_at) values ($1, $2, now() + interval '10 minutes')`, [sha(plain), U.demo]);
      await db.exec("savepoint c");   // the refusal aborts the transaction: the savepoint keeps it usable
      await expect(db.exec(check)).rejects.toThrow(
        /^0191: a GOD act or a GOD record entry names a pairing code by its plain code\. The code is not used and not expired\. Wait until the expires_at time of its pairing_codes row\. Then run the migration again\.$/);
      await db.exec("rollback to savepoint c");
      await q(`update pairing_codes set used_at = now() where code_sha256 = $1`, [sha(plain)]);
      await db.exec(check);   // a used code is no key
      await q(`update pairing_codes set used_at = null, expires_at = now() - interval '1 second' where code_sha256 = $1`, [sha(plain)]);
      await db.exec(check);   // an expired code is no key
    });
  });
  it("a person's code is unchanged: no act recorded, redeemed as before", async () => {
    const code = (await rpc("create_pairing_code", [U.demo, rid()])).code as string;
    expect((await q<{ god_act_id: string | null }>(`select god_act_id from pairing_codes where code_sha256 = $1`, [sha(code)]))[0].god_act_id).toBeNull();
    expect(await rpc("pair_device", [code, "mac", sha("t6")])).toMatchObject({ status: "paired", user_id: U.demo });
  });
});
