// T-V047-01, items A, D and G (revision v0.47; plan section 6 rows KEY-02, INB-01 and CH-01; spec section 27 REQ-CH-06, REQ-AI-14, REQ-KEY-06,
// REQ-GOD-04; ADR-017 point 4). The removal of a member by S, and S's revocation of another person's attestation, are done only in the
// signed-in browser session; the approver who is not S and the owner of the device keep the present way. The effect of a GOD act decides if
// it must name the session-only rule, not its operation. The statement of an act that sets aside the membership rule for an AI request says
// that the send still refuses the request. Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { authStandIn, open, seed, withRollback, U, type Db } from "./db";
import { teamFixtures } from "./team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { GOD_MEMBERSHIP_SEND_REFUSES, GOD_UNDO_RECORDED } from "@/domain/god";
import { CHANNELS, RULE_RECORDS } from "@/domain/channels";

let db: Db, project = "", theirs = "", agent = "";
const rid = () => randomUUID();
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => db.query<T>(sql, p).then((r) => r.rows);
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const outcome = (p: Promise<unknown>) => p.then(() => "ran", (e: Error) => e.message);
const NEEDS_SESSION = /^ERR_FORBIDDEN: \[channel:approval_needs_session\]/;
// the effect of the act, or an owner's act of a shared function by its name (revision v0.44)
const NAME_THE_CODE = /^ERR_UNPROCESSABLE: \[core:input_shape\] .*(has the effect of an act that is done only in the signed-in browser session|is an approval) \(channel:approval_needs_session\)/;
const CODE = "channel:approval_needs_session";

/** A proposal by Demo, a holder of GOD who is a person and not S. */
const propose = async (operation: string, kind: string, id: string, args: Record<string, unknown> = {}, codes = ["C-26"], holder: string = U.demo) => {
  const sha = (await q<{ d: string }>(`select god_subject_sha256($1, $2) as d`, [kind, id]))[0].d;
  return rpc("propose_god_act", [operation, JSON.stringify(codes), kind, id, sha, JSON.stringify(args), null, null, holder, rid()]);
};
const change = (kind: string, id: string, fields: Record<string, unknown>, codes?: string[]) => propose("god_change", kind, id, { p_fields: fields }, codes);
const membership = async (p: string, u: string) => (await q<{ id: string }>(`select id from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [p, u]))[0]?.id;
const attestation = async (owner: string) => {
  const device = (await q<{ id: string }>(`insert into devices (user_id, name, token_hash) values ($1, 'station', $2) returning id`, [owner, credentialDigest(randomUUID())]))[0].id;
  return (await q<{ id: string }>(`insert into device_attestations (device_id, runtime, config_sha256, statements, attested_by, request_id) values ($1, 'ollama', $2, '{}', $3, $4) returning id`,
    [device, "a".repeat(64), owner, rid()]))[0].id;
};
const undone = (what: () => Promise<void>) => withRollback(db, what);

beforeAll(async () => {
  db = await open(); project = (await seed(db)).project; await authStandIn(db);
  const t = teamFixtures(() => db); const more = async (p: string) => {   // so the removal of one member keeps the case of the project
    for (let i = 0; i < 3; i++) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, await t.person(), U.stephen]); };
  await more(project);
  // a project whose approver is Demo, and an agent account
  theirs = (await rpc("create_project", ["Theirs", U.demo, U.stephen, rid()])).project_id; await more(theirs);
  agent = (await rpc("register_service_identity", [`agent ${randomUUID().slice(0, 8)}`, U.stephen, false, "agent", new Date(Date.now() + 864e5).toISOString(),
    credentialDigest(newCredential()), U.stephen, rid(), "session"])).identity_id;
  await rpc("grant_god", [U.demo, U.stephen, rid()]);
}, 120_000);

describe("the acts of S in the browser only (REQ-CH-06, revision v0.47)", () => {
  it("S removes a member only in the session, also as the project's approver; an approver who is not S removes one on each channel", async () => {
    for (const channel of CHANNELS) await undone(async () => {
      const out = await outcome(rpc("remove_member", [project, U.demo, U.stephen, rid(), channel]));
      if (channel === "session") expect(out).toBe("ran"); else expect(out).toMatch(NEEDS_SESSION);
      if (channel === "session") expect(await membership(project, U.demo)).toBeUndefined();
    });
    for (const channel of CHANNELS) await undone(async () => {
      await rpc("add_member", [theirs, U.outsider, U.demo, rid(), channel]);
      expect(await rpc("remove_member", [theirs, U.outsider, U.demo, rid(), channel])).toMatchObject({ status: "removed" });
    });
  });
  it("S adds an agent account only in the session, and a person as the approver on each channel", async () => {
    for (const channel of CHANNELS) await undone(async () => {
      const out = await outcome(rpc("add_member", [project, agent, U.stephen, rid(), channel]));
      if (channel === "session") expect(out).toBe("ran"); else expect(out).toMatch(NEEDS_SESSION);
    });
    for (const channel of CHANNELS) await undone(async () => {
      expect(await rpc("add_member", [project, U.outsider, U.stephen, rid(), channel])).toMatchObject({ status: "added" });
    });
  });
  it("S revokes another person's attestation only in the session; the owner of a device, S included, revokes their own on each channel", async () => {
    for (const channel of CHANNELS) await undone(async () => {
      const out = await outcome(rpc("revoke_attestation", [await attestation(U.demo), U.stephen, rid(), channel]));
      if (channel === "session") expect(out).toBe("ran"); else expect(out).toMatch(NEEDS_SESSION);
    });
    for (const person of [U.demo, U.stephen]) for (const channel of CHANNELS) await undone(async () => {
      expect(await rpc("revoke_attestation", [await attestation(person), person, rid(), channel])).toMatchObject({ status: "revoked" });
    });
  });
  it("a credential does not get the first answer of a removal that S made in the browser", async () => {
    await undone(async () => {
      const request = rid();
      await rpc("remove_member", [project, U.demo, U.stephen, request, "session"]);
      await expect(rpc("remove_member", [project, U.demo, U.stephen, request, "paired"])).rejects.toThrow(NEEDS_SESSION);
    });
  });
});

describe("the effect of a GOD act decides if it names the session-only rule (REQ-CH-06, revision v0.47)", () => {
  /** The act is refused without the code, and it is proposed with the code. `more`: the other codes that the act names (0275). */
  const needs = async (go: (codes: string[]) => Promise<unknown>, more: string[] = []) => {
    await undone(async () => { expect(await outcome(go(["C-26", ...more]))).toMatch(NAME_THE_CODE); });
    await undone(async () => { expect(await go(["C-26", CODE, ...more])).toMatchObject({ status: "proposed" }); });
  };
  const free = (go: (codes: string[]) => Promise<unknown>, more: string[] = []) => undone(async () => { expect(await go(["C-26", ...more])).toMatchObject({ status: "proposed" }); });

  it("a change of an AI profile that enables it or moves its data; not a change of its price", async () => {
    const id = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id) values ($1, 'r', 'local', 'm') returning id`, [`p-${rid()}`]))[0].id;
    await needs((c) => change("profiles", id, { enabled: true }, c));
    await needs((c) => change("profiles", id, { model_id: "other" }, c));
    await needs((c) => change("profiles", id, { tier: "T1" }, c));   // the tier says if an attestation is necessary
    await free((c) => change("profiles", id, { est_cost_usd: 1 }, c));
    await needs((c) => propose("god_delete", "profiles", id, {}, c));
  });
  it("the end of a membership by a holder who is not the project's approver, by each way; the approver's own keeps the present way", async () => {
    const id = await membership(project, U.stephen);
    const removal = ["team:not_owner", "team:removal_lowers_case", "sdd:approver_removal"];   // S is the approver of this project
    await needs((c) => change("memberships", id, { effective_to: "2030-01-01T00:00:00Z", ended_by: U.demo }, c), removal);
    await needs((c) => propose("god_delete", "memberships", id, {}, c), removal);
    await needs((c) => propose("remove_member", "projects", project, { p_user: U.stephen }, c));
    const own = await membership(theirs, U.demo);
    await free((c) => change("memberships", own, { effective_to: "2030-01-01T00:00:00Z", ended_by: U.demo }, c), ["team:removal_lowers_case", "sdd:approver_removal"]);
    await free((c) => propose("remove_member", "projects", theirs, { p_user: U.outsider }, c));
    await needs((c) => change("memberships", own, { project_id: project }, c), ["team:removal_lowers_case", "sdd:approver_removal", "sdd:not_approver"]);   // a member of another project
    // S who is the approver is not an approver only: the act of S names the code
    await needs((c) => propose("remove_member", "projects", project, { p_user: U.demo }, c, U.stephen));
    await needs((c) => propose("god_delete", "memberships", id, {}, c, U.stephen), ["sdd:approver_removal"]);
  });
  it("an agent account added by a holder who is not the approver; not a person, and not the approver's own", async () => {
    await needs((c) => propose("add_member", "projects", project, { p_user: agent }, c));
    await free((c) => propose("add_member", "projects", project, { p_user: U.outsider }, c));
    await free((c) => propose("add_member", "projects", theirs, { p_user: agent }, c));
  });
  it("the revocation of the attestation of another person's device, by its operation and by a change; not of the holder's own", async () => {
    await undone(async () => {
      const other = await attestation(U.stephen), own = await attestation(U.demo);
      for (const [id, free] of [[other, false], [own, true]] as const) {
        expect(await outcome(propose("revoke_attestation", "device_attestations", id, {}, ["C-26", CODE]))).toBe("ran");
        for (const go of [() => propose("revoke_attestation", "device_attestations", id), () => change("device_attestations", id, { revoked_at: "2030-01-01T00:00:00Z", revoked_by: U.demo })]) {
          await q("savepoint s"); const out = await outcome(go()); await q("rollback to savepoint s");
          if (free) expect(out).toBe("ran"); else expect(out).toMatch(NAME_THE_CODE);
        }
      }
    });
  });
  it("a change of each field by which an attestation ends or moves, and of the source of a credential (review of 850fd2fdb, H-1, M-1)", async () => {
    await undone(async () => {
      const other = await attestation(U.stephen), own = await attestation(U.demo);
      const values = { superseded_at: "2026-01-01T00:00:00Z", attested_at: "2020-01-01T00:00:00Z", expires_at: "2020-01-01T00:00:00Z", device_id: rid(), runtime: "lmstudio", config_sha256: "b".repeat(64) };
      for (const [field, value] of Object.entries(values)) for (const [id, free] of [[other, false], [own, field !== "device_id"]] as const) {
        await q("savepoint s"); const out = await outcome(change("device_attestations", id, { [field]: value })); await q("rollback to savepoint s");
        // the owner's own act can still need another code; it never needs the code of the session
        if (free) expect(out, field).not.toMatch(NAME_THE_CODE); else expect(out, field).toMatch(NAME_THE_CODE);
      }
      const credential = (await q<{ id: string }>(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, 'x', 'remote_mcp', $2, now() + interval '1 day') returning id`, [U.demo, "c".repeat(64)]))[0].id;
      expect(await outcome(change("paired_credentials", credential, { source: "cli" }, ["C-26", "god:not_owner", "core:range_ended_once", "core:record_immutable"]))).toMatch(NAME_THE_CODE);
    });
  });
  it("a change of the id moves the record, so it needs the code for each kind of the list (review of fc8731ec5, H-1)", async () => {
    await needs((c) => change("users", U.outsider, { id: rid() }, c));
    const effect = async (kind: string, id: string) => (await q<{ r: boolean }>(`select god_record_has_rule_effect($1, $2, $3::jsonb, $4) as r`, [kind, id, JSON.stringify({ id: rid() }), U.demo]))[0].r;
    for (const kind of Object.keys(RULE_RECORDS)) expect(await effect(kind, rid()), kind).toBe(true);
    expect(await effect("memberships", await membership(theirs, U.demo)), "also by the approver").toBe(true);
    expect(await effect("drafts", rid())).toBe(false);
  });
  it("a delete of a record that takes such a record with it; a stop is free and its clear is not", async () => {
    await needs((c) => propose("god_delete", "projects", theirs, {}, c));
    const has = async (kind: string, id: string, fields: object | null) => (await q<{ r: boolean }>(`select god_record_has_rule_effect($1, $2, $3::jsonb, $4) as r`, [kind, id, fields && JSON.stringify(fields), U.demo]))[0].r;
    expect(await has("runners", rid(), { stop_set_at: "2030-01-01T00:00:00Z" })).toBe(false);
    expect(await has("runners", rid(), { stop_set_at: null })).toBe(true);
    expect(await has("paired_credentials", rid(), { revoked_at: "2030-01-01T00:00:00Z" })).toBe(false);
    expect(await has("paired_credentials", rid(), { revoked_at: null })).toBe(true);
    expect(await has("paired_credentials", rid(), null)).toBe(false);
    expect(await has("drafts", rid(), { title: "x" })).toBe(false);
    await undone(async () => {   // the delete of the holder's own AI key keeps the present way; a change of it does not, and another person's key does not
      const profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id) values ($1, 'r', 'cloud', 'm') returning id`, [`p-${rid()}`]))[0].id;
      const key = async (owner: string) => (await q<{ id: string }>(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by)
        values (gen_random_uuid(), $1, 'member', $2, 'x', 'saved', repeat('A', 40), repeat('B', 16), 1, $2) returning id`, [profile, owner]))[0].id;
      const own = await key(U.demo), other = await key(U.stephen);
      expect([await has("provider_keys", own, null), await has("provider_keys", own, { kek_version: 2 }), await has("provider_keys", other, null)]).toEqual([false, true, true]);
    });
    await undone(async () => {   // a membership that ended before: its delete takes no access away
      await rpc("add_member", [theirs, U.outsider, U.demo, rid()]); const m = await membership(theirs, U.outsider);
      expect((await q<{ r: boolean }>(`select god_record_has_rule_effect('memberships', $1, null, $2) as r`, [m, U.stephen]))[0].r).toBe(true);
      await rpc("remove_member", [theirs, U.outsider, U.demo, rid()]);
      expect((await q<{ r: boolean }>(`select god_record_has_rule_effect('memberships', $1, null, $2) as r`, [m, U.stephen]))[0].r).toBe(false);
    });
  });
  it("an act without the code is stale when its effect needs the code at the approval: the owner of the device changed after the proposal", async () => {
    await undone(async () => {
      const id = await attestation(U.demo); const act = await propose("revoke_attestation", "device_attestations", id);
      const reason = async () => (await q<{ r: string | null }>(`select god_act_stale_reason(a, $2) as r from god_acts a where a.id = $1`, [act.act_id, U.demo]))[0].r;
      expect(await reason()).toBeNull();
      await q(`update devices set user_id = $2 where id = (select device_id from device_attestations where id = $1)`, [id, U.stephen]);
      expect(await reason()).toBe("statement_stale");
      expect(await rpc("approve_god_act", [act.act_id, act.statement_sha256, U.demo, rid()])).toMatchObject({ status: "stale" });
      expect(await q(`select revoked_at from device_attestations where id = $1`, [id])).toEqual([{ revoked_at: null }]);
    });
  });
  it("a holder who is no longer the approver at the approval: the act is stale, and nothing changes", async () => {
    await undone(async () => {
      await rpc("add_member", [theirs, U.outsider, U.demo, rid()]);
      const id = await membership(theirs, U.outsider);
      const act = await propose("remove_member", "projects", theirs, { p_user: U.outsider }, ["sdd:not_approver"]);
      await rpc("appoint_approver", [theirs, U.stephen, U.stephen, rid()]);
      expect(await rpc("approve_god_act", [act.act_id, act.statement_sha256, U.demo, rid()])).toMatchObject({ status: "stale" });
      expect(await membership(theirs, U.outsider)).toBe(id);
    });
  });
  it("the database's list of the records is channels.ts's, and each field is a column of its table", async () => {
    const rows = await q<{ kind: string; fields: string[]; cleared: string[]; on_delete: boolean }>(`select * from god_rule_records()`);
    expect(Object.fromEntries(rows.map((r) => [r.kind, { fields: r.fields, cleared: r.cleared, onDelete: r.on_delete }])))
      .toEqual(Object.fromEntries(Object.entries(RULE_RECORDS).map(([k, r]) => [k, { cleared: [], ...r }])));
    const columns = await q<{ c: string }>(`select table_name || '.' || column_name as c from information_schema.columns where table_schema = 'public'`);
    const known = new Set(columns.map((c) => c.c));
    expect(Object.entries(RULE_RECORDS).flatMap(([k, r]) => [...r.fields, ...(r.cleared ?? [])].map((f) => `${k}.${f}`)).filter((c) => !known.has(c))).toEqual([]);
    expect((await q<{ k: string }>(`select kind as k from god_rule_records() where not god_kind_named(kind)`))).toEqual([]);
  });
});

describe("the file name of the constitution with Unicode case folding (REQ-INB-01, revision v0.47)", () => {
  it("each character that folds to letters of the name makes the constitution's name; another letter does not", async () => {
    // full case folding: the lower case of the upper case. The capital I with a dot is not the letter i in full case folding
    const name = "constitution.md", folds: [string, string][] = [];
    for (let c = 0x80; c <= 0x10ffff; c++) {
      if (c >= 0xd800 && c <= 0xdfff) continue;
      const ch = String.fromCodePoint(c), f = ch.toUpperCase().toLowerCase();
      if (/^[a-z.]+$/.test(f) && name.includes(f) && c !== 0x131) folds.push([ch, f]);   // U+0131 (dotless i) folds to itself
    }
    expect(folds.map(([ch]) => ch.codePointAt(0)!.toString(16))).toEqual(["17f", "fb05", "fb06"]);
    const raise = (path: string, more = {}) => rpc("raise_request", ["approved_text_change", project, JSON.stringify({ path, sha256: "a".repeat(64), ...more }), "why", "It changes.", "It stays.", U.demo, rid()]);
    for (const [ch, f] of folds) for (const path of [name.replace(f, ch), `docs/${name.toUpperCase().replace(f.toUpperCase(), ch)}`]) await undone(async () => {
      await q("savepoint s"); expect(await outcome(raise(path))).toMatch(/core:input_shape/); await q("rollback to savepoint s");
      expect(await outcome(raise(path, { constitution: true }))).toBe("ran");
    });
    for (const path of ["cons\u0131tution.md", "docs/con\u015ftitution.md"]) await undone(async () => { expect(await outcome(raise(path))).toBe("ran"); });
  });
});

describe("the statement of an act that sets aside the membership rule for an AI request (REQ-KEY-06, revision v0.47)", () => {
  it("says that the send still refuses the request, and the send does; an act of another operation with the code does not say it", async () => {
    await undone(async () => {
      const draft = (await rpc("create_draft", [theirs, "A", U.demo, rid()])).draft_id;
      await rpc("save_draft", [theirs, draft, 0, JSON.stringify({ intent: "x" }), U.demo, rid()]);
      const conv = (await rpc("start_conversation", [theirs, draft, "ctx", U.demo, rid()])).conversation_id;
      const profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, paid, est_cost_usd, enabled) values ($1, 'cloud:x', 'cloud', 'x-1', true, 0.01, true) returning id`, [`p-${rid()}`]))[0].id;
      await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [theirs, profile, U.demo]);
      await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values (gen_random_uuid(), $1, 'organization', 'x', 'saved', repeat('A', 40), repeat('B', 16), 1, $2)`, [profile, U.stephen]);
      await q(`update org_policy set cap_usd = 5 where id = 1`);
      const line = `- C-06-membership: ${GOD_UNDO_RECORDED} ${GOD_MEMBERSHIP_SEND_REFUSES}`;
      const act = await propose("create_inference_request", "conversations", conv, { p_profile: profile, p_operation: "discovery.propose", p_prompt_version: "gen-draft-v1" }, ["C-06-membership"], U.stephen);
      expect(act.statement.split("\n")).toContain(line);
      const other = await propose("ask_question", "conversations", conv, { p_text: "Why?", p_source: "manual" }, ["C-06-membership"], U.stephen);
      expect(other.statement).not.toContain(GOD_MEMBERSHIP_SEND_REFUSES);
      // S is no member of this project: the act creates the request, and the check before the send refuses it
      expect(await membership(theirs, U.stephen)).toBeUndefined();
      expect(await rpc("approve_god_act", [act.act_id, act.statement_sha256, U.stephen, rid()])).toMatchObject({ status: "applied" });
      const job = (await q<{ id: string }>(`select id from inference_jobs where conversation_id = $1`, [conv]))[0].id;
      expect(await q(`select cloud_job_refusal($1) as r`, [job])).toEqual([{ r: "requester_not_member" }]);
    });
  });
});
