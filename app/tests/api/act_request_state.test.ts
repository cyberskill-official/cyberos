// T-AGT01-04, finding AGT-1 of the state audit of SDD-AGT-01 (plan §6 row INB-01; revision v0.43, items B1 and B2; DEC-573; spec
// REQ-INB-03, AC-INB-01; ADR-019 point 3; DEC-248 clauses 2 and 4). A declined request of an act kind becomes granted when its act
// is recorded later, and its decline record stays as it was. A withdrawn request, and a declined request of a cancelled or stale
// GOD act, do not change. A request for a gate reads stale while the gate refuses its subject because a newer approved revision
// exists; it leaves the waiting list and the waiting count. A GOD act that sets that rule aside makes such a request granted.
// Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { withSessionCode } from "../_session_code";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { openLocalAt, seed, U, type Db } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { STALE_CODES } from "@/domain/agents";
vi.mock("@/db/server", () => serverMock());
import { GET as list } from "@/app/api/v1/requests/route";
import { POST as decline } from "@/app/api/v1/requests/[requestId]/decline/route";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const words = ["The agent needs this to go on.", "The agent goes on.", "The agent stops and reports."];
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const f = teamFixtures(() => state.db!);
type Rev = { id: string; sha: string };

let approver: string; let member: string; let reviewer: string; let project: string; let agent: string;
const newPackage = async () => (await rpc("create_package", [project, `Package ${randomUUID()}`, approver, rid()])).package_id as string;
const raise = async (kind: string, subject: unknown, who = member) =>
  (await rpc("raise_request", [kind, null, JSON.stringify(subject), ...words, who, rid()])).request as { id: string; state: string; stale_code?: string | null };
const row = async (id: string) => (await q<{ stored: string; reads: string; closed: Date | null }>(
  `select r.state as stored, request_state(r) as reads, r.closed_at as closed from approval_requests r where id = $1`, [id]))[0];
const states = async (id: string) => { const r = await row(id); return [r.stored, r.reads]; };
const records = (id: string) => q(`select * from request_grants where request_id = $1 order by at, id`, [id]);
/** The person declines by the route, in a session. */
const declineAs = async (who: string, id: string) => {
  as(who);
  try {
    return await res(decline(new Request(`http://test.local/api/v1/requests/${id}/decline`, { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId: rid() }) }), ctx({ requestId: id })));
  } finally { as(U.stephen); }
};
const inbox = async (who: string) => {
  as(who);
  try { return (await res(list(new Request("http://test.local/api/v1/requests")))).body.inbox as { id: string; state: string; grants: { decision: string }[] }[]; }
  finally { as(U.stephen); }
};
const waiting = async (who: string) => (await q<{ n: number }>(`select requests_waiting($1) as n`, [who]))[0].n;
const failure = async (p: Promise<unknown>) => p.then(() => "ran", (e: Error) => /\[([A-Za-z_0-9:-]+)\]/.exec(e.message)?.[1] ?? e.message);
/** A GOD act of the approver, who holds GOD here, on `subject`: proposed and not yet approved. */
const propose = async (operation: string, codes: string[], kind: string, subject: string, args: Record<string, unknown>) => {
  const d = (await q<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, subject]))[0].s;
  return rpc("propose_god_act", [operation, JSON.stringify(await withSessionCode(q, operation, codes, kind, subject, args, approver)), kind, subject, d, JSON.stringify(args), null, null, approver, rid()]);
};
const applyAct = (a: { act_id: string; statement_sha256: string }) => rpc("approve_god_act", [a.act_id, a.statement_sha256, approver, rid()]);
const ownAct = () => propose("set_notice_setting", ["C-26"], "users", approver, { p_on: false });
/** An approved first revision and a ready second one that does not build on it. */
const superseded = async () => {
  const pkg = await newPackage();
  const old = await f.revision(pkg, member);
  return { pkg, old, approveNewer: async (): Promise<Rev> => { const newer = await f.revision(pkg, member); await f.approve(newer, approver); return newer; } };
};

beforeAll(async () => {
  await boot();
  approver = await f.person("Approver"); member = await f.person("Member"); reviewer = await f.person("Reviewer");
  ({ project } = await f.project(approver, [member, reviewer]));
  await f.designate(project, reviewer);
  await rpc("grant_god", [approver, U.stephen, rid()]);
  agent = (await rpc("register_service_identity", ["Gate agent", U.stephen, false, "agent", new Date(Date.now() + 30 * 864e5).toISOString(),
    credentialDigest(newCredential()), U.stephen, rid(), "session"])).identity_id as string;
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, agent, U.stephen]);
}, 120_000);

describe("a declined request follows its act (DEC-573; AC-INB-01)", () => {
  it("gate1: the approval after a decline makes it granted; the decline record is unchanged and the inbox shows both", async () => {
    const rev = await f.revision(await newPackage(), member);
    const r = await raise("gate1", { revision: rev.id });
    expect((await declineAs(approver, r.id)).body.status).toBe("declined");
    const before = await records(r.id);
    expect(before).toHaveLength(1);
    await f.approve(rev, approver);
    expect(await states(r.id)).toEqual(["granted", "granted"]);
    expect(await records(r.id)).toEqual(before);
    const [d] = await q<{ at: Date }>(`select decided_at as at from decisions where revision_id = $1`, [rev.id]);
    expect((await row(r.id)).closed).toEqual(d.at);   // closed_at takes the time of the act's record
    expect((await inbox(approver)).find((x) => x.id === r.id)).toMatchObject({ state: "granted", grants: [{ decision: "declined" }] });
  });
  it("gate2 and acceptance: the acceptance after the declines makes both granted", async () => {
    const pkg = await newPackage();
    const rev = await f.revision(pkg, member); await f.approve(rev, approver);
    const sub = await f.submit(pkg, rev, member);
    const ids: string[] = [];
    for (const kind of ["gate2", "acceptance"]) ids.push((await raise(kind, { submission: sub.id })).id);
    for (const id of ids) expect((await declineAs(approver, id)).body.status).toBe("declined");
    await f.assess(sub, reviewer);
    expect((await f.accept(sub, approver)).status).toBe("accepted");
    for (const id of ids) {
      expect(await states(id)).toEqual(["granted", "granted"]);
      expect(await records(id)).toMatchObject([{ decision: "declined", person: approver }]);
    }
  });
  it("god_act: the applied act makes a declined request granted; a cancelled act and a stale act leave it as it was", async () => {
    const applied = await ownAct(); const cancelled = await ownAct(); const stale = await ownAct();
    const ids: string[] = [];
    for (const a of [applied, cancelled, stale]) {
      const id = (await raise("god_act", { act: a.act_id }, U.stephen)).id;
      expect((await declineAs(approver, id)).body.status).toBe("declined");
      ids.push(id);
    }
    const before = [await row(ids[1]), await row(ids[2])];
    expect(await applyAct(applied)).toMatchObject({ status: "applied" });
    expect(await rpc("cancel_god_act", [cancelled.act_id, approver, rid()])).toMatchObject({ status: "cancelled" });
    await q(`update users set display_name = $2 where id = $1`, [approver, `Approver ${randomUUID().slice(0, 8)}`]);
    expect(await applyAct(stale)).toMatchObject({ state: "stale" });
    expect(await states(ids[0])).toEqual(["granted", "granted"]);
    expect(await records(ids[0])).toHaveLength(1);
    expect([await row(ids[1]), await row(ids[2])]).toEqual(before);   // the state and closed_at
    expect(before.map((x) => x.stored)).toEqual(["declined", "declined"]);
  });
  it("whatever the state of its raiser: a declined request of an agent that is no longer a member becomes granted; a waiting one becomes stale", async () => {
    const rev = await f.revision(await newPackage(), member);
    const declined = await raise("gate1", { revision: rev.id }, agent); const open = await raise("gate1", { revision: rev.id }, agent);
    await declineAs(approver, declined.id);
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 minute' where identity = $1`, [agent]);   // no writer: no mark
    expect([await states(declined.id), await states(open.id)]).toEqual([["declined", "declined"], ["pending", "stale"]]);
    await f.approve(rev, approver);
    expect([await states(declined.id), await states(open.id)]).toEqual([["granted", "granted"], ["stale", "stale"]]);
    await q(`update service_credentials set expires_at = now() + interval '30 days' where identity = $1`, [agent]);
  });
  it("a withdrawn request, a recorded stale one and a declined one of another digest or another revision do not change", async () => {
    const rev = await f.revision(await newPackage(), member);
    // another package with the same content, so its revision has the same digest: only the subject tells the two apart
    const same = (await q<{ content: unknown }>(`select content from package_revisions where id = $1`, [rev.id]))[0].content;
    const made = await rpc("create_revision", [await newPackage(), null, JSON.stringify(same), member, rid()]); const other: Rev = { id: made.revision_id, sha: made.content_sha256 };
    expect(other.sha).toBe(rev.sha);
    const [withdrawn, stale, digest, elsewhere] = [await raise("gate1", { revision: rev.id }), await raise("gate1", { revision: rev.id }),
      await raise("gate1", { revision: rev.id }), await raise("gate1", { revision: other.id })];
    await rpc("withdraw_request", [withdrawn.id, member, rid()]);
    await q(`update approval_requests set state = 'stale', closed_at = now() where id = $1`, [stale.id]);
    for (const x of [digest, elsewhere]) await declineAs(approver, x.id);
    await q(`update approval_requests set subject_sha256 = $2 where id = $1`, [digest.id, createHash("sha256").update("other").digest("hex")]);
    const ids = [withdrawn, stale, digest, elsewhere].map((x) => x.id);
    const before = await Promise.all(ids.map(row));
    await f.approve(rev, approver);
    expect(await Promise.all(ids.map(row))).toEqual(before);
    expect(before.map((x) => x.stored)).toEqual(["withdrawn", "stale", "declined", "declined"]);
  });
});

describe("a gate request whose revision a newer approved one replaced is stale (revision v0.43, item B2)", () => {
  it("gate1: it leaves the waiting list and the count when the newer revision is approved, and the gate refuses the same subject", async () => {
    const { old, approveNewer } = await superseded();
    const n = await waiting(approver);
    const r = await raise("gate1", { revision: old.id });
    expect([await states(r.id), await waiting(approver)]).toEqual([["pending", "pending"], n + 1]);
    await approveNewer();
    expect([await states(r.id), await waiting(approver)]).toEqual([["pending", "stale"], n]);
    expect((await inbox(approver)).find((x) => x.id === r.id)?.state).toBe("stale");
    expect(await failure(f.approve(old, approver))).toBe("sdd:revision_superseded");
    // the decline of a stale request records no decision
    expect((await declineAs(approver, r.id)).body).toMatchObject({ status: "unchanged", request: { state: "stale" } });
    expect(await records(r.id)).toEqual([]);
  });
  it("gate1: a revision that builds on the approved one stays waiting", async () => {
    const pkg = await newPackage();
    const first = await f.revision(pkg, member); await f.approve(first, approver);
    const next = await f.revision(pkg, member, { predecessor: first.id });
    expect((await raise("gate1", { revision: next.id })).state).toBe("pending");
  });
  it("gate2 and acceptance: a version of the replaced revision reads stale, and Gate 2 refuses it", async () => {
    const pkg = await newPackage();
    const first = await f.revision(pkg, member); await f.approve(first, approver);
    const sub = await f.submit(pkg, first, member); await f.assess(sub, reviewer);
    const ids: string[] = [];
    for (const kind of ["gate2", "acceptance"]) ids.push((await raise(kind, { submission: sub.id })).id);
    for (const id of ids) expect(await states(id)).toEqual(["pending", "pending"]);
    await f.approve(await f.revision(pkg, member, { predecessor: first.id }), approver);
    for (const id of ids) expect(await states(id)).toEqual(["pending", "stale"]);
    expect(await failure(f.accept(sub, approver))).toBe("sdd:revision_superseded");
  });
  it("a GOD act that sets the rule aside makes the waiting request granted; one with a raiser who left becomes stale", async () => {
    const { old, approveNewer } = await superseded();
    const r = await raise("gate1", { revision: old.id }); const left = await raise("gate1", { revision: old.id }, agent);
    await approveNewer();
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 minute' where identity = $1`, [agent]);
    const act = await propose("gate1_approve", ["sdd:revision_superseded", "channel:approval_needs_session"], "package_revisions", old.id, { p_subject_sha256: old.sha });
    expect([await states(r.id), await states(left.id)]).toEqual([["pending", "stale"], ["pending", "stale"]]);
    expect(await applyAct(act)).toMatchObject({ status: "applied", result: { status: "approved" } });
    expect([await states(r.id), await states(left.id)]).toEqual([["granted", "granted"], ["stale", "stale"]]);
    await q(`update service_credentials set expires_at = now() + interval '30 days' where identity = $1`, [agent]);
  });
  it("a request raised after its acceptance is granted at once, also when a newer revision is approved by then", async () => {
    const pkg = await newPackage();
    const first = await f.revision(pkg, member); await f.approve(first, approver);
    const sub = await f.submit(pkg, first, member); await f.assess(sub, reviewer);
    expect((await f.accept(sub, approver)).status).toBe("accepted");
    await f.approve(await f.revision(pkg, member, { predecessor: first.id }), approver);
    expect((await raise("gate2", { submission: sub.id })).state).toBe("granted");
    expect((await raise("gate1", { revision: first.id })).state).toBe("granted");
  });
  it("the gates and request_state read one function for each gate, and no client role runs the new functions", async () => {
    const body = async (fn: string) => (await q<{ b: string }>(`select prosrc as b from pg_proc where proname = $1`, [fn]))[0].b;
    expect(await body("gate1_approve")).toContain("any(gate_superseded_codes(1, p_revision))");
    for (const code of ["sdd:revision_superseded", "sdd:version_superseded"]) expect(await body("gate2_accept")).toContain(`'${code}' = any(gate_superseded_codes(2, p_submission))`);
    expect(await body("gate2_accept")).not.toContain("current_approved_revision");
    for (const fn of ["revision_out_of_date(", "submission_revision_superseded(", "submission_version_superseded("]) expect(await body("gate_superseded_codes")).toContain(fn);
    expect(await body("request_superseded_code")).toContain("gate_superseded_codes(");
    expect(await body("request_state")).toContain("request_takes_answer(r)");
    for (const fn of ["request_takes_answer", "request_stale_code"]) expect(await body(fn)).toContain("request_superseded_code(r)");
    // the codes of the database are STALE_CODES, and the first two are refusals of a gate
    const codes = [...(await body("gate_superseded_codes") + await body("request_stale_code")).matchAll(/'((?:sdd|agent):[a-z_]+)'/g)].map((m) => m[1]);
    expect([...new Set(codes)].sort()).toEqual([...STALE_CODES].sort());
    for (const fn of ["submission_revision_superseded(uuid)", "submission_version_superseded(uuid)", "gate_superseded_codes(integer, uuid)", "request_invalid(approval_requests)",
      "request_superseded_code(approval_requests)", "request_stale_code(approval_requests)",
      "request_state_after_act(approval_requests, text)"])
      for (const role of ["anon", "authenticated", "service_role"])
        expect([fn, role, (await q<{ x: boolean }>(`select has_function_privilege($1, $2, 'execute') as x`, [role, fn]))[0].x]).toEqual([fn, role, false]);
  });
});

describe("a gate request whose delivery has a later version is stale (T-AGT01-05; revision v0.46, item F)", () => {
  /** An approved revision with a delivery; `next` submits a later version of the same delivery, `accept` prepares the version for Gate 2. */
  const delivered = async () => {
    const pkg = await newPackage(); const rev = await f.revision(pkg, member); await f.approve(rev, approver);
    const first = await f.submit(pkg, rev, member); await f.assess(first, reviewer);
    return { pkg, rev, first, next: () => f.submit(pkg, rev, member, { delivery: first.delivery }) };
  };
  const seen = async (who: string, id: string) => (await inbox(who)).find((x) => x.id === id) as { state: string; stale_code?: string | null } | undefined;
  it("gate2 and acceptance: each leaves the waiting list and the count, with the code of the gate's refusal; the newest version still waits", async () => {
    const d = await delivered(); const n = await waiting(approver);
    const [gate, acceptance] = [await raise("gate2", { submission: d.first.id }), await raise("acceptance", { submission: d.first.id })];
    const plan = await raise("gate1", { revision: d.rev.id });   // granted at once: a later version of the delivery does not touch it
    expect([await states(gate.id), await states(acceptance.id), await waiting(approver)]).toEqual([["pending", "pending"], ["pending", "pending"], n + 2]);
    expect(await seen(approver, gate.id)).toMatchObject({ state: "pending", stale_code: null });
    const later = await d.next(); await f.assess(later, reviewer);
    // the delivery page calls the same version the latest one (is_latest)
    const versions = (await rpc("delivery_view", [d.first.delivery, approver])).submissions as { id: string; is_latest: boolean }[];
    for (const v of versions) expect((await q<{ old: boolean }>(`select submission_version_superseded($1) as old`, [v.id]))[0].old).toBe(!v.is_latest);
    expect(versions.map((v) => v.is_latest)).toEqual([true, false]);
    for (const r of [gate, acceptance]) {
      expect(await states(r.id)).toEqual(["pending", "stale"]);
      expect(await seen(approver, r.id)).toMatchObject({ state: "stale", stale_code: "sdd:version_superseded" });
    }
    expect((await states(plan.id))[1]).toBe("granted");
    expect(await waiting(approver)).toBe(n);
    expect(await failure(f.accept(d.first, approver))).toBe("sdd:version_superseded");
    // the raiser asks for the old version again: the answer says at once why it is stale
    expect(await raise("gate2", { submission: d.first.id })).toMatchObject({ state: "stale", stale_code: "sdd:version_superseded" });
    const now = await raise("gate2", { submission: later.id });
    expect(await states(now.id)).toEqual(["pending", "pending"]);
    expect((await f.accept(later, approver)).status).toBe("accepted");
    expect([await states(now.id), await states(gate.id)]).toEqual([["granted", "granted"], ["pending", "stale"]]);
    // the decline of a stale request records no decision, and the code stays
    expect((await declineAs(approver, gate.id)).body).toMatchObject({ status: "unchanged", request: { state: "stale", stale_code: "sdd:version_superseded" } });
    expect(await records(gate.id)).toEqual([]);
  });
  it("a later version of another delivery of the package does not make a request stale", async () => {
    const d = await delivered(); const r = await raise("gate2", { submission: d.first.id });
    const other = await f.submit(d.pkg, d.rev, member); await f.submit(d.pkg, d.rev, member, { delivery: other.delivery });
    expect(await states(r.id)).toEqual(["pending", "pending"]);
  });
  it("a GOD act that sets the rule aside makes the waiting request granted, and a declined one too; both rules: the first refusal of the gate is the code", async () => {
    const d = await delivered();
    const [open, declined] = [await raise("gate2", { submission: d.first.id }), await raise("gate2", { submission: d.first.id })];
    await declineAs(approver, declined.id);
    await d.next();
    const version = await rpc("coverage_inventory_version", [project]);
    const act = await propose("gate2_accept", ["sdd:version_superseded", "channel:approval_needs_session"], "submissions", d.first.id,
      { p_submission_sha256: d.first.sha, p_generated_scope: { applies: false, changed_units: ["app/src/hand.ts"], coverage_version: version } });
    expect([await states(open.id), await states(declined.id)]).toEqual([["pending", "stale"], ["declined", "declined"]]);
    expect(await applyAct(act)).toMatchObject({ status: "applied", result: { status: "accepted" } });
    expect([await states(open.id), await states(declined.id)]).toEqual([["granted", "granted"], ["granted", "granted"]]);
    expect(await seen(approver, open.id)).toMatchObject({ state: "granted", stale_code: null });
    const e = await delivered(); const both = await raise("gate2", { submission: e.first.id });
    await e.next(); await f.approve(await f.revision(e.pkg, member, { predecessor: e.rev.id }), approver);
    expect(await seen(approver, both.id)).toMatchObject({ state: "stale", stale_code: "sdd:revision_superseded" });
    expect(await failure(f.accept(e.first, approver))).toBe("sdd:revision_superseded");
  });
  it("each other reason gives agent:request_stale, also when the subject is not the newest too", async () => {
    const d = await delivered(); const r = await raise("gate2", { submission: d.first.id }); await d.next();
    await q(`update approval_requests set subject_sha256 = $2 where id = $1`, [r.id, createHash("sha256").update("changed").digest("hex")]);
    expect(await seen(approver, r.id)).toMatchObject({ state: "stale", stale_code: "agent:request_stale" });
  });
});

describe("the migration on an installation that already has requests", () => {
  it("a declined request whose act was recorded later becomes granted at the time of that record; each other one stays", async () => {
    const dir = join(__dirname, "..", "..", "supabase", "migrations");
    const file = readdirSync(dir).find((x) => x.endsWith("_act_request_state.sql"))!;
    const old = await openLocalAt(String(Number(file.slice(0, 4)) - 1).padStart(4, "0")); const db = old as unknown as Db;
    try {
      await seed(db);
      const one = async <T>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows[0];
      const g = teamFixtures(() => db);
      const a = await g.person("A"); const m = await g.person("M");
      const { pkg } = await g.project(a, [m]);
      const rev = await g.revision(pkg, m);
      const ask = async (kind: string, subject: unknown, who: string) =>
        (await g.rpc("raise_request", [kind, null, JSON.stringify(subject), ...words, who, rid()])).request.id as string;
      const say = async (id: string) => g.rpc("decline_request", [id, a, rid()]);
      const gate = await ask("gate1", { revision: rev.id }, m); await say(gate);
      const other = await ask("open_choice", { question: "Which one?" }, m);
      await db.query(`update approval_requests set state = 'declined', closed_at = now() where id = $1`, [other]);
      await g.rpc("grant_god", [a, U.stephen, rid()]);
      const d = (await one<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [a])).s;
      const act = async () => g.rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", a, d, JSON.stringify({ p_on: false }), null, null, a, rid()]);
      const applied = await act(); const cancelled = await act();
      const ra = await ask("god_act", { act: applied.act_id }, U.stephen); await say(ra);
      const rc = await ask("god_act", { act: cancelled.act_id }, U.stephen); await say(rc);
      await g.approve(rev, a);
      await g.rpc("approve_god_act", [applied.act_id, applied.statement_sha256, a, rid()]);
      await g.rpc("cancel_god_act", [cancelled.act_id, a, rid()]);
      const read = async (id: string) => one<{ state: string; closed: Date }>(`select state, closed_at as closed from approval_requests where id = $1`, [id]);
      const kept = [await read(rc), await read(other)];
      expect([(await read(gate)).state, (await read(ra)).state, ...kept.map((x) => x.state)]).toEqual(["declined", "declined", "declined", "declined"]);
      const notices: string[] = [];
      await old.exec(readFileSync(join(dir, file), "utf8"), { onNotice: (n) => { notices.push(n.message ?? ""); } });
      expect(notices.filter((x) => x.startsWith("act_request_state:"))).toEqual([
        "act_request_state: 1 declined gate or acceptance requests and 1 declined GOD act requests are now granted, because their act was recorded later"]);
      const at = await one<{ gate: Date; act: Date }>(`select (select decided_at from decisions where revision_id = $1) as gate, (select decided_at from god_acts where id = $2) as act`,
        [rev.id, applied.act_id]);
      expect([await read(gate), await read(ra)]).toEqual([{ state: "granted", closed: at.gate }, { state: "granted", closed: at.act }]);
      expect([await read(rc), await read(other)]).toEqual(kept);
    } finally { await old.close(); }
  }, 120_000);
  it.each([
    ["_inbox_constitution_path.sql", { plain: "docs/constitution.md", saysNo: "Docs/Constitution.md", other: "docs/other.md", declined: "DOCS/constitution.md" }],
    ["_inbox_constitution_name.sql", { plain: "a/constitution.md", saysNo: "b/C/Constitution.MD", other: "docs/my-constitution.md", declined: "constitution.md" }],   // revision v0.45, item C
  ])("%s: a pending request for the constitution without its mark becomes stale, and each other request stays as it is (ADR-019 point 2)", async (name, paths) => {
    const dir = join(process.cwd(), "supabase", "migrations");
    const file = readdirSync(dir).find((x) => x.endsWith(name))!;
    const old = await openLocalAt(String(Number(file.slice(0, 4)) - 1).padStart(4, "0")); const db = old as unknown as Db;
    try {
      await seed(db);
      const g = teamFixtures(() => db);
      const a = await g.person("A"); const m = await g.person("M"); const other = await g.person("O");
      const { project: p } = await g.project(a, [m, other]);
      const digest = createHash("sha256").update("text").digest("hex");
      const ask = async (path: string, mark?: boolean, who = m) => (await g.rpc("raise_request", ["approved_text_change", p,
        JSON.stringify({ path, sha256: digest, ...(mark === undefined ? {} : { constitution: mark }) }), ...words, who, rid()])).request.id as string;
      const plain = await ask(paths.plain); const saysNo = await ask(paths.saysNo, false);
      const kept = [await ask(paths.plain, true, other), await ask(paths.other), await ask(paths.declined)];
      await g.rpc("decline_request", [kept[2], a, rid()]);
      const read = async (id: string) => (await db.query<{ state: string; closed: boolean; granter: string }>(
        `select r.state, r.closed_at is not null as closed, who_grants(r.id) as granter from approval_requests r where id = $1`, [id])).rows[0];
      const before = await Promise.all(kept.map(read));
      expect(await read(plain)).toMatchObject({ state: "pending", granter: a });   // the approver could grant it
      const notices: string[] = [];
      await old.exec(readFileSync(join(dir, file), "utf8"), { onNotice: (n) => { notices.push(n.message ?? ""); } });
      expect(notices).toContain(`${name.slice(1, -4)}: 2 pending requests for the constitution without its mark are now stale; their raisers ask again`);
      for (const id of [plain, saysNo]) {
        expect(await read(id)).toMatchObject({ state: "stale", closed: true });
        expect(await g.rpc("grant_request", [id, a, rid()]).then((r) => r.status, () => "refused")).not.toBe("granted");
      }
      expect(await Promise.all(kept.map(read))).toEqual(before);
      expect(before.map((x) => x.state)).toEqual(["pending", "pending", "declined"]);
    } finally { await old.close(); }
  }, 120_000);
  it("0263: a waiting request for an old version reads stale at once, and its row does not change (T-AGT01-05)", async () => {
    const dir = join(process.cwd(), "supabase", "migrations");
    const file = readdirSync(dir).find((x) => x.endsWith("_request_newest_subject.sql"))!;
    const old = await openLocalAt(String(Number(file.slice(0, 4)) - 1).padStart(4, "0")); const db = old as unknown as Db;
    try {
      await seed(db);
      const g = teamFixtures(() => db);
      const a = await g.person("A"); const m = await g.person("M");
      const { pkg } = await g.project(a, [m]);
      const rev = await g.revision(pkg, m); await g.review(rev, m); await g.approve(rev, a);
      const v1 = await g.submit(pkg, rev, m); const other = await g.submit(pkg, rev, m);
      const ask = async (id: string) => (await g.rpc("raise_request", ["gate2", null, JSON.stringify({ submission: id }), ...words, m, rid()])).request.id as string;
      const [r, waits] = [await ask(v1.id), await ask(other.id)];
      await g.submit(pkg, rev, m, { delivery: v1.delivery });
      const read = async (id: string) => (await db.query<{ row: string; reads: string }>(`select r::text as row, request_state(r) as reads from approval_requests r where id = $1`, [id])).rows[0];
      const before = [await read(r), await read(waits)];
      expect(before.map((x) => x.reads)).toEqual(["pending", "pending"]);
      await old.exec(readFileSync(join(dir, file), "utf8"));
      expect([await read(r), await read(waits)]).toEqual([{ row: before[0].row, reads: "stale" }, before[1]]);
    } finally { await old.close(); }
  }, 120_000);
});
