// The corrections of revision v0.48 (T-V048-01; migration v048_corrections; DEC-248 clauses 1, 2 and 4). Item A: no GOD act sets aside the
// 30-day limit of a workstation confirmation, and each place gives one expiry. Item D: each pairing records what ended it.
// Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";
import { boot, serverMock, state } from "./api/_harness";
import { withSessionCode } from "./_session_code";
import { openLocalAt, seed, U, withRollback, type Db } from "./db";
vi.mock("@/db/server", () => serverMock());
import { GodEntryList } from "@/app/god/GodEntries";
import { ATTESTATION_NEVER_SET_ASIDE, declaredCodeSentence, GOD_ATTESTATION_UNDO, GOD_OPERATIONS, godRuleCodes } from "@/domain/god";
import { attestationEnds, attestationStatements } from "@/ui/attestation";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const CODE = "sdd:attestation_too_long", DAY = 86_400_000;
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => state.db!.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const rid = () => randomUUID();
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const later = (ms: number) => new Date(Date.now() + ms).toISOString();
const ms = (v: unknown) => new Date(v as string).getTime();
const STATEMENTS = JSON.stringify(Object.fromEntries(attestationStatements("ollama").map(([k]) => [k, true])));
const device = async (user: string = U.demo) => (await q<{ id: string }>(`insert into devices (user_id, name, token_hash) values ($1, 'desk', $2) returning id`, [user, sha(rid())]))[0].id;
const attest = (d: string, expires: string | null, by: string = U.demo) => rpc("record_attestation", [d, "ollama", sha("config"), STATEMENTS, expires, by, rid()]);
async function refused(fn: () => Promise<unknown>): Promise<string> {
  await state.db!.exec("savepoint r");
  try { await fn(); } catch (e) { await state.db!.exec("rollback to savepoint r"); return (e as Error).message; }
  await state.db!.exec("release savepoint r"); throw new Error("expected a refusal");
}
const propose = async (op: string, codes: string[], kind: string, id: string, args: object, who: string) => {
  const [{ s }] = await q<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, kind, id, JSON.stringify(args)]);
  return rpc("propose_god_act", [op, JSON.stringify(await withSessionCode(q, op, codes, kind, id, args, who)), kind, id, s, JSON.stringify(args), null, null, who, rid()]);
};
/** The expiry that each place gives for the confirmation of a device: the row's own columns on the Devices screen, and the two functions. */
const expiries = async (d: string) => {
  const [row] = await q<{ attested_at: string; expires_at: string }>(`select attested_at, expires_at from device_attestations where device_id = $1 and superseded_at is null`, [d]);
  const listed = (await rpc("attestation_listing", [U.stephen])).attestations.filter((a: { device_id: string; state: string }) => a.device_id === d && a.state === "current");
  return { current: ms((await rpc("current_attestation", [d])).expires_at), listed: ms(listed[0].expires_at),
    screen: ms(attestationEnds({ attested_at: new Date(row.attested_at).toISOString(), expires_at: new Date(row.expires_at).toISOString() })), end: ms(row.attested_at) + 30 * DAY, stored: ms(row.expires_at) };
};
const inTx = (f: () => Promise<void>) => () => withRollback(state.db!, f);
const migration = (suffix: string) => {
  const dir = join(process.cwd(), "supabase/migrations"); const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort(); const at = files.findIndex((f) => f.endsWith(suffix));
  return { before: files[at - 1].slice(0, 4), sql: readFileSync(join(dir, files[at]), "utf8") };
};
/** Runs `before` on the schema of the part before, then the migration, then `after`. */
const across = async (before: () => Promise<void>, after: () => Promise<void>) => {
  const m = migration("_v048_corrections.sql"); const old = await openLocalAt(m.before); const now = state.db;
  try { state.db = old as unknown as Db; await seed(state.db); await before(); await old.exec(m.sql); await after(); } finally { state.db = now; await old.close(); }
};
let holder: string;

beforeAll(async () => {
  await boot(); holder = rid();
  await q(`insert into users (id, email, display_name, admitted_at, admitted_by) values ($1, 'holder@example.test', 'Holder Person', now(), $2)`, [holder, U.stephen]);
  await rpc("grant_god", [holder, U.stephen, rid()]);
}, 120_000);

describe("item A: the 30-day limit of a workstation confirmation (DEC-083, REQ-GOD-05)", () => {
  it("the answer, current_attestation, the list and the Devices screen give one expiry", inTx(async () => {
    const whole = await device(); const a = await attest(whole, null); const e = await expiries(whole);
    expect([ms(a.expires_at), e.current, e.listed, e.screen]).toEqual([e.end, e.end, e.end, e.end]);
    const short = await device(); const b = await attest(short, later(5 * DAY)); const f = await expiries(short);
    expect([ms(b.expires_at), f.current, f.listed, f.screen]).toEqual([f.stored, f.stored, f.stored, f.stored]); expect(f.stored).toBeLessThan(f.end);
  }));
  it("a later expiry is refused, also in an act that names the code, and nothing is written", inTx(async () => {
    const d = await device(holder);
    expect(await refused(() => attest(d, later(31 * DAY), holder))).toMatch(/^ERR_UNPROCESSABLE: \[sdd:attestation_too_long\] /);
    // the state of an act that applies: propose_god_act refuses the code, so the act is written directly
    await q(`select set_config('cyberos.core_write', 'restore', true)`);
    const act = rid(); await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, applying_txid, approved_by, request_id)
      values ($1, $2, 'owner:fixture', 'record_attestation', $3, 'devices', $4, $5, 's', $6, 'applying', txid_current(), $2, $7)`, [act, holder, [CODE], d, "0".repeat(64), sha("s"), rid()]);
    await q(`select set_config('cyberos.core_write', '', true), set_config('cyberos.god_act', $1, true)`, [act]);
    expect(await refused(() => attest(d, later(31 * DAY), holder))).toMatch(/\[sdd:attestation_too_long\]/);
    expect(await q(`select 1 from device_attestations where device_id = $1`, [d])).toEqual([]);
  }));
  it("a proposal that names the code is refused, and the code is in no list of the rules an act names", inTx(async () => {
    const d = await device(holder);
    expect(await refused(() => propose("record_attestation", [CODE], "devices", d, { p_runtime: "ollama", p_config_sha256: sha("config"), p_statements: JSON.parse(STATEMENTS), p_expires_at: later(90 * DAY) }, holder)))
      .toContain("the rule code sdd:attestation_too_long is never set aside by a GOD act");
    expect(await q(`select 1 from god_rule_texts() where code = $1`, [CODE])).toEqual([]); expect(godRuleCodes()).not.toHaveProperty([CODE]);
  }));
  it("a GOD change that makes the time later, or sets an expiry that has no effect, is refused and does not say applied; an earlier expiry applies", inTx(async () => {
    const d = await device(holder); const a = await attest(d, null, holder); const row = async () => (await q(`select attested_at, expires_at from device_attestations where id = $1`, [a.attestation_id]))[0]; const was = await row();
    const change = (f: object) => propose("god_change", ["god:not_owner", "core:range_ended_once"], "device_attestations", a.attestation_id, { p_fields: f }, holder)
      .then((p) => rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()]));
    for (const f of [{ expires_at: later(31 * DAY) }, { expires_at: "infinity" }, { attested_at: later(DAY) }, { attested_at: later(60 * DAY), expires_at: later(61 * DAY) }, { attested_at: later(-DAY), expires_at: later(30 * DAY) }])
      expect(await refused(() => change(f)), JSON.stringify(f)).toContain(`ERR_UNPROCESSABLE: [${CODE}] ${ATTESTATION_NEVER_SET_ASIDE[CODE]} Detail: `);
    expect(await row()).toEqual(was);
    const at = later(2 * DAY); expect(await change({ expires_at: at })).toMatchObject({ status: "applied" }); const e = await expiries(d); expect([e.current, e.listed, e.screen]).toEqual([ms(at), ms(at), ms(at)]);
    expect(await change({ attested_at: later(-DAY) })).toMatchObject({ status: "applied" });   // an earlier time makes the confirmation end sooner, or not later
  }));
  it("a GOD change can move a confirmation to another device, or clear its end: the entry keeps the rule set aside, and the 30 days do not move", inTx(async () => {
    const d = await device(holder); const e = await device(holder); const first = (await attest(d, null, holder)).attestation_id; const second = (await attest(d, null, holder)).attestation_id;
    await rpc("revoke_attestation", [second, holder, rid()]);
    const [{ end }] = await q<{ end: string }>(`select attested_at + interval '30 days' as end from device_attestations where id = $1`, [first]);
    const current = async (id: string) => { const c = await rpc("current_attestation", [id]); return c && [c.id, ms(c.expires_at)]; };
    const codes = ["god:not_owner", "core:range_ended_once"], fields = async (id: string, f: object) => {
      expect(await refused(async () => { const p = await propose("god_change", ["god:not_owner"], "device_attestations", id, { p_fields: f }, holder); await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()]); })).toContain("[core:range_ended_once]");
      const p = await propose("god_change", codes, "device_attestations", id, { p_fields: f }, holder); expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()])).toMatchObject({ status: "applied" });
      const [entry] = await q<{ rule_codes: string[]; subject_id: string }>(`select rule_codes, subject_id from god_record order by seq desc limit 1`); expect(entry.subject_id).toBe(id); expect(entry.rule_codes).toEqual(expect.arrayContaining(codes));
    };
    expect(await current(d)).toBeNull();
    await fields(second, { revoked_at: null, revoked_by: null }); expect(await current(d)).toEqual([second, ms(end)]);
    await rpc("revoke_attestation", [second, holder, rid()]); await fields(first, { superseded_at: null }); expect(await current(d)).toEqual([first, ms(end)]);
    await fields(first, { device_id: e }); expect([await current(d), await current(e)]).toEqual([null, [first, ms(end)]]);
  }));
  it("the statement of a GOD change says which value of a confirmation a later act cannot change back, and the later act agrees", inTx(async () => {
    const codes = ["god:not_owner", "core:range_ended_once"], note = GOD_OPERATIONS.god_change.undo, days = (n: number, from: unknown) => new Date(ms(from) + n * DAY).toISOString();
    const act = async (id: string, f: object) => { const p = await propose("god_change", codes, "device_attestations", id, { p_fields: f }, holder); const l = (p.statement as string).split("\n"); return { undo: l[l.indexOf("3. Can it be undone") + 1], apply: () => rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()]) }; };
    const row = async () => { const id = (await attest(await device(holder), null, holder)).attestation_id as string; return { id, ...(await q<{ attested_at: string; expires_at: string }>(`select attested_at::text, expires_at::text from device_attestations where id = $1`, [id]))[0] }; };
    // an earlier time: it and the old expiry stay refused
    const a = await row(), early = await act(a.id, { attested_at: days(-1, a.attested_at) }); expect(early.undo).toBe(GOD_ATTESTATION_UNDO.time); expect(await early.apply()).toMatchObject({ status: "applied" });
    for (const f of [{ attested_at: a.attested_at }, { attested_at: a.attested_at, expires_at: a.expires_at }]) expect(await refused(async () => (await act(a.id, f)).apply())).toContain(`[${CODE}]`);
    // an earlier expiry within the limit: a later act writes the old one again
    const b = await row(), short = await act(b.id, { expires_at: days(5, b.attested_at) }); expect(short.undo).toBe(note); expect(await short.apply()).toMatchObject({ status: "applied" });
    const back = await act(b.id, { expires_at: b.expires_at }); expect(back.undo).toBe(note); expect(await back.apply()).toMatchObject({ status: "applied" });
    // an old row with an expiry after the limit: no later act writes it again
    const c = await row(), long = days(90, c.attested_at);
    await q(`alter table device_attestations disable trigger user`); await q(`update device_attestations set expires_at = $2 where id = $1`, [c.id, long]); await q(`alter table device_attestations enable trigger user`);
    expect((await act(c.id, { superseded_at: later(0) })).undo).toBe(note);
    const cut = await act(c.id, { expires_at: days(5, c.attested_at) }); expect(cut.undo).toBe(GOD_ATTESTATION_UNDO.expiry); expect(await cut.apply()).toMatchObject({ status: "applied" });
    expect(await refused(async () => (await act(c.id, { expires_at: long })).apply())).toContain(`[${CODE}]`);
    expect(await q(`select god_attestation_undo('device_attestations', $1, '{"attested_at": "no time"}') as bad, god_attestation_undo('devices', $1, '{"attested_at": null}') as other`, [a.id])).toEqual([{ bad: null, other: null }]);
  }));
  it("the refusal and an old entry of the override record keep the sentence", () => {
    const sentence = ATTESTATION_NEVER_SET_ASIDE[CODE]; expect(declaredCodeSentence(CODE)).toBe(sentence);
    const entry = { seq: 1, root_seq: 1, statement: null, entry_kind: "act", occurred_at: later(0), holder: "Holder Person", approver: "Holder Person", operation: "record_attestation", rule_codes: [CODE], subject_kind: "devices", subject_id: rid() };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the fields that the list reads
    expect(renderToStaticMarkup(GodEntryList({ entries: [entry as any], title: "Entries", empty: "None" }) as ReactElement)).toContain(`<li>${sentence}</li>`);
  });
  it("the migration ends an act that waits and names the code, no other act; a longer expiry of before reads as its end", async () => {
    const ids: Record<string, string> = {};
    await across(async () => {
      const mk = async (code: string, state0: string) => { const id = rid(); await q(`select set_config('cyberos.core_write', 'restore', false)`);
        await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, decided_at, request_id)
          values ($1, $2, 'owner:fixture', 'record_attestation', $3, 'devices', $4, $5, 's', $6, $7, case when $7 = 'proposed' then null else now() end, $8)`, [id, U.stephen, [code], rid(), "0".repeat(64), sha("s"), state0, rid()]);
        await q(`select set_config('cyberos.core_write', '', false)`); return id; };
      ids.waits = await mk(CODE, "proposed"); ids.other = await mk("sdd:device_revoked", "proposed"); ids.cancelled = await mk(CODE, "cancelled"); ids.device = await device();
      await q(`insert into device_attestations (device_id, runtime, config_sha256, statements, attested_by, expires_at, request_id) values ($1, 'ollama', $2, $3, $4, now() + interval '90 days', $5)`, [ids.device, sha("config"), STATEMENTS, U.demo, rid()]);
    }, async () => {
      const st = async (id: string) => (await q<{ state: string }>(`select state from god_acts where id = $1`, [id]))[0].state;
      expect([await st(ids.waits), await st(ids.other), await st(ids.cancelled)]).toEqual(["stale", "proposed", "cancelled"]);
      const e = await expiries(ids.device); expect(e.stored).toBeGreaterThan(e.end); expect([e.current, e.listed, e.screen]).toEqual([e.end, e.end, e.end]);
    });
  }, 120_000);
});

describe("item D: the cause of the end of a pairing (REQ-CH-03, REQ-KEY-09)", () => {
  const VERIFIER = "v".repeat(43), CHALLENGE = createHash("sha256").update(VERIFIER, "utf8").digest("base64url"), URI = "http://127.0.0.1:5000/callback";
  const approve = async (who: string) => { const code = sha(rid()); await rpc("approve_pairing", [code, "cyberos cli", "box", "cli", CHALLENGE, URI, who, rid()]); return code; };
  const redeem = (code: string, verifier = VERIFIER) => rpc("redeem_pairing_code", [code, verifier, "cyberos cli", URI, sha(rid())]);
  const approval = async (code: string) => (await q(`select end_cause, used_at is not null as ended, credential_id is not null as credential from pairing_authorizations where code_sha256 = $1`, [code]))[0];
  const codeRow = async (sha256: string) => (await q(`select end_cause, used_at is not null as ended from pairing_codes where code_sha256 = $1`, [sha256]))[0];
  const issue = async (who: string) => (await rpc("create_pairing_code", [who, rid()])).code as string;
  it("an approved pairing: open, redeemed, refused, ended with the admission, and expired with no use", inTx(async () => {
    const good = await approve(U.demo); expect(await approval(good)).toEqual({ end_cause: null, ended: false, credential: false });
    expect(await redeem(good)).toMatchObject({ status: "paired" }); expect(await approval(good)).toEqual({ end_cause: "redeemed", ended: true, credential: true });
    expect(await redeem(good)).toMatchObject({ status: "refused" }); expect(await approval(good)).toMatchObject({ end_cause: "redeemed" });   // a second use changes nothing
    const bad = await approve(U.demo); expect(await redeem(bad, "w".repeat(43))).toMatchObject({ status: "refused" }); expect(await approval(bad)).toEqual({ end_cause: "refused", ended: true, credential: false });
    const open = await approve(U.outsider); const old = await approve(U.outsider);
    await q(`update pairing_authorizations set created_at = now() - interval '20 minutes', expires_at = now() - interval '11 minutes' where code_sha256 = $1`, [old]);
    await rpc("end_admission", [U.outsider, "left", U.stephen, rid()]);
    expect(await approval(open)).toEqual({ end_cause: "admission_ended", ended: true, credential: false }); expect(await approval(old)).toEqual({ end_cause: null, ended: false, credential: false });
  }));
  it("a workstation code: open, redeemed, ended with the admission, and expired with no use", inTx(async () => {
    const good = await issue(U.demo); expect(await codeRow(sha(good))).toEqual({ end_cause: null, ended: false });
    expect(await rpc("pair_device", [good, "desk", sha(rid())])).toMatchObject({ status: "paired" }); expect(await codeRow(sha(good))).toEqual({ end_cause: "redeemed", ended: true });
    const open = await issue(U.outsider); const old = await issue(U.outsider); await q(`update pairing_codes set expires_at = now() - interval '1 minute' where code_sha256 = $1`, [sha(old)]);
    await rpc("end_admission", [U.outsider, "left", U.stephen, rid()]);
    expect(await codeRow(sha(open))).toEqual({ end_cause: "admission_ended", ended: true }); expect(await codeRow(sha(old))).toEqual({ end_cause: null, ended: false });
  }));
  it("a GOD change that ends the admission gives the same cause", inTx(async () => {
    const pairing = await approve(U.outsider); const code = await issue(U.outsider);
    const p = await propose("god_change", ["god:not_owner"], "users", U.outsider, { p_fields: { admitted_at: null } }, holder);
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, holder, rid()])).toMatchObject({ status: "applied" });
    expect(await approval(pairing)).toMatchObject({ end_cause: "admission_ended" }); expect(await codeRow(sha(code))).toMatchObject({ end_cause: "admission_ended" });
  }));
  it("the migration writes redeemed where the old rows prove it, and leaves each other old row with no cause", async () => {
    const c: Record<string, string> = {};
    await across(async () => {
      c.good = await approve(U.demo); await redeem(c.good); c.bad = await approve(U.demo); await redeem(c.bad, "w".repeat(43)); c.open = await approve(U.demo);
      const paired = await issue(U.demo); await rpc("pair_device", [paired, "desk", sha(rid())]); c.paired = sha(paired); c.free = sha(await issue(U.demo));
      // the code of another person, used at the time of a device that is not theirs
      const ended = await issue(U.outsider); c.ended = sha(ended); await q(`update pairing_codes set used_at = (select paired_at from devices where user_id = $1) where code_sha256 = $2`, [U.demo, c.ended]);
      // a code of a person who has a workstation, used at another time
      c.other = sha(await issue(U.demo)); await q(`update pairing_codes set used_at = now() + interval '1 minute' where code_sha256 = $1`, [c.other]);
    }, async () => {
      expect([await approval(c.good), await approval(c.bad), await approval(c.open)].map((r) => [(r as { end_cause: string }).end_cause, (r as { ended: boolean }).ended])).toEqual([["redeemed", true], [null, true], [null, false]]);
      expect([await codeRow(c.paired), await codeRow(c.ended), await codeRow(c.other), await codeRow(c.free)]).toEqual([{ end_cause: "redeemed", ended: true }, { end_cause: null, ended: true }, { end_cause: null, ended: true }, { end_cause: null, ended: false }]);
      for (const t of ["pairing_authorizations", "pairing_codes"])
        expect((await q<{ d: string }>(`select col_description($1::regclass, attnum) as d from pg_attribute where attrelid = $1::regclass and attname = 'end_cause'`, [t]))[0].d, t).toMatch(/before migration 0274.* or a GOD change wrote the time\. No cause was recorded then/);
    });
  }, 120_000);
});
