// T-AGT01-02 deciding evidence, the requests and their grants (plan §6 rows INB-01 and 91, the inbox's part; spec SPEC v0.23 §31
// REQ-INB-01 to REQ-INB-04, SPEC v0.28 REQ-INB-02 and REQ-INB-04, AC-INB-01, AC-91; ADR-019 points 2, 3 and 6; DEC-456
// Q1 to Q3, written into ADR-019 points 2 and 3 and T-AGT01-02 by revision v0.27.3). For every kind: who_grants names the one person; that person, in a session,
// grants a kind with no act of its own and declines any kind. A person who is not a party is told the request does not exist. A
// party who is not that person is refused `agent:not_request_granter`. A current GOD holder is a party of each request that S
// grants, other than a GOD act request, and grants it for S: a person holder in a session, an agent holder only by a GOD act
// that sets aside the session-only rule, never an agent account that has a runner; the grant names S and the holder, and a
// decline stays S's (T-GOD03-10; D-083, Q22 A; REQ-INB-04, ADR-019 points 3 and 4). A bearer is refused
// `channel:approval_needs_session` on the grant and decline routes, and the functions refuse the channel agent. A gate, acceptance
// or GOD act request turns granted only when that act's own record is written for the same subject. A request whose subject
// changed is stale and is not granted. A new dangerous_merge request for the same pull request makes the same raiser's earlier
// ones stale (DEC-456 Q2; revision v0.27.4, DEC-459 (1)). A new approved_text_change request makes the same raiser's earlier ones
// for the same project and path stale (revision v0.27.4 Q5). The rule never names the raiser: a request whose granter is its
// raiser is refused at the raise, and a grant or decline by the raiser is refused (DEC-459 (2), Q6). The database's lists equal
// agents.ts's.
// Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { vi } from "vitest";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U, withRollback } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { ACT_REQUEST_KINDS, AGENT_CODES, GRANT_DECISIONS, GRANT_RECORD_KINDS, REQUEST_KINDS, REQUEST_STATES, type RequestKind } from "@/domain/agents";
vi.mock("@/db/server", () => serverMock());
import { GET as list, POST as raise } from "@/app/api/v1/requests/route";
import { GET as one } from "@/app/api/v1/requests/[requestId]/route";
import { POST as grant } from "@/app/api/v1/requests/[requestId]/grant/route";
import { POST as decline } from "@/app/api/v1/requests/[requestId]/decline/route";
import { POST as withdraw } from "@/app/api/v1/requests/[requestId]/withdrawal/route";

const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const get = (url: string, headers: Record<string, string> = {}) => new Request(`http://test.local${url}`, { headers });
const bearer = (credential: string) => ({ authorization: `Bearer ${credential}` });
async function asAgent<T>(call: () => Promise<T>): Promise<T> {
  as(null);
  try { return await call(); } finally { as(U.stephen); }
}
const f = teamFixtures(() => state.db!);
const words = { reason: "The agent needs this to go on.", ifGranted: "The agent goes on.", ifDeclined: "The agent stops and reports." };

let agent: { id: string; credential: string };
let approverB: string;      // the designated approver of project B, not S
let memberB: string;        // a member of project B
let projectB: string; let pkgB: string;
let holder: string;         // a person holding GOD, not S

/** Raise as `who` (a person's session, or the agent account by its credential): the route's answer. */
async function raiseAs(who: string | "agent", kind: string, subject: unknown, projectId: string | null = null) {
  const r = post("/api/v1/requests", { kind, projectId, subject, ...words, requestId: randomUUID() }, who === "agent" ? bearer(agent.credential) : {});
  if (who === "agent") return asAgent(() => res(raise(r)));
  as(who); try { return await res(raise(r)); } finally { as(U.stephen); }
}
async function decide(route: typeof grant, id: string, who: string | "agent") {
  const verb = route === grant ? "grant" : "decline";
  const r = post(`/api/v1/requests/${id}/${verb}`, { requestId: randomUUID() }, who === "agent" ? bearer(agent.credential) : {});
  if (who === "agent") return asAgent(() => res(route(r, ctx({ requestId: id }))));
  as(who); try { return await res(route(r, ctx({ requestId: id }))); } finally { as(U.stephen); }
}
const stored = async (id: string) => (await q<{ s: string }>(`select state as s from approval_requests where id = $1`, [id]))[0].s;
const stateOf = async (id: string) => (await q<{ s: string }>(`select request_state(r) as s from approval_requests r where id = $1`, [id]))[0].s;
const grants = async (id: string) => q<{ decision: string; person: string }>(`select decision, person from request_grants where request_id = $1 order by at`, [id]);
/** A package of its own, so that each test's revisions are approved apart from the others'. */
const newPackage = async () => (await rpc("create_package", [projectB, `Package ${randomUUID()}`, approverB, rid()])).package_id as string;
const merge = (pr: number, head = sha(`head-${pr}-${randomUUID()}`).slice(0, 40)) => ({ repository: "cyberskill-official/cyberos", pull_request: pr, head_sha: head });

beforeAll(async () => {
  await boot();
  const credential = newCredential();
  const r = await rpc("register_service_identity", ["Inbox agent", U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, randomUUID(), "session"]);
  agent = { id: r.identity_id, credential };
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, agent.id, U.stephen]);
  approverB = await f.person("Approver B"); memberB = await f.person("Member B"); holder = await f.person("Holder");
  ({ project: projectB, pkg: pkgB } = await f.project(approverB, [memberB, agent.id]));
  await rpc("grant_god", [holder, U.stephen, rid()]);
}, 120_000);

describe("the database's lists are agents.ts's (DEC-248 clause 1; plan §6 row 91)", () => {
  const checkValues = async (name: string) => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = $1`, [name]))[0].d;
    return [...def.matchAll(/'([a-z_0-9]+)'::text/g)].map((m) => m[1]);
  };
  it("the kinds, the states and the decisions", async () => {
    expect(await checkValues("approval_requests_kind_check")).toEqual([...REQUEST_KINDS]);
    expect(await checkValues("approval_requests_state_check")).toEqual([...REQUEST_STATES]);
    expect(await checkValues("request_grants_decision_check")).toEqual([...GRANT_DECISIONS]);
  });
  it("no client role holds a privilege on the tables or on the functions", async () => {
    for (const t of ["approval_requests", "request_grants"]) for (const role of ["anon", "authenticated"]) {
      const [r] = await q<{ s: boolean; i: boolean }>(`select has_table_privilege($1, $2, 'select') as s, has_table_privilege($1, $2, 'insert') as i`, [role, t]);
      expect([t, role, r.s, r.i]).toEqual([t, role, false, false]);
    }
    for (const fn of ["who_grants(uuid)", "raise_request(text, uuid, jsonb, text, text, text, uuid, uuid)", "grant_request(uuid, uuid, uuid, text)",
      "decline_request(uuid, uuid, uuid, text)", "withdraw_request(uuid, uuid, uuid)", "requests_view(uuid, text)", "request_view(uuid, uuid, text)", "requests_waiting(uuid)"])
      for (const role of ["anon", "authenticated"]) expect([fn, role, (await q<{ x: boolean }>(`select has_function_privilege($1, $2, 'execute') as x`, [role, fn]))[0].x]).toEqual([fn, role, false]);
    for (const fn of ["who_grants(uuid)", "request_decide(uuid, text, uuid, uuid, text)", "request_subject_sha256(text, jsonb)",
      "request_state(approval_requests)", "request_project_approver(uuid)", "request_json(approval_requests)"])
      expect([fn, (await q<{ x: boolean }>(`select has_function_privilege('service_role', $1, 'execute') as x`, [fn]))[0].x]).toEqual([fn, false]);
  });
});

describe("who_grants names one person by kind (REQ-INB-04; DEC-456 Q1 and Q3)", () => {
  const granter = async (id: string) => (await q<{ g: string | null }>(`select who_grants($1) as g`, [id]))[0].g;
  it("the kinds with no act of their own: S for spending, db_push, tag_release and dangerous_merge; the approver for the others", async () => {
    const cases: [RequestKind, unknown, string | null, string][] = [
      ["spending", { amount_usd: 12.5, what: "a model run" }, projectB, U.stephen],
      ["db_push", { migration: "0165" }, projectB, U.stephen],
      ["tag_release", { tag: "v1.0.0" }, projectB, U.stephen],
      ["dangerous_merge", merge(1), projectB, U.stephen],
      ["approved_text_change", { path: "sdd/specs/spec.md", sha256: sha("spec") }, projectB, approverB],
      ["approved_text_change", { path: "sdd/constitution.md", sha256: sha("const"), constitution: true }, projectB, U.stephen],   // Q3
      ["approved_text_change", { path: "docs/constitution.md", sha256: sha("const-docs"), constitution: true }, projectB, U.stephen],   // revision v0.43, item E
      ["approved_text_change", { path: "a/b/Constitution.MD", sha256: sha("const-any"), constitution: true }, projectB, U.stephen],   // revision v0.45, item C
      ["approved_text_change", { path: "sdd/specs/spec.md", sha256: sha("spec"), constitution: false }, projectB, approverB],
      ["approved_text_change", { path: "docs/x.md", sha256: sha("x") }, null, U.stephen],   // no project named: S
      ["open_choice", { question: "Which one?" }, projectB, approverB],
      ["open_choice", { question: "Which one?" }, null, U.stephen],
      ["refused_action", { action: "push to main" }, projectB, approverB],
    ];
    for (const [kind, subject, project, who] of cases) {
      const r = await raiseAs("agent", kind, subject, project);
      expect([kind, r.status]).toEqual([kind, 200]);
      expect([kind, await granter(r.body.request.id)]).toEqual([kind, who]);
      expect(r.body.request).toMatchObject({ kind, state: "pending", granter: who, ...{ reason: words.reason, if_granted: words.ifGranted, if_declined: words.ifDeclined } });
    }
  });
  it("the act kinds: the project's approver for gate1, gate2 and acceptance (Q1); the act's approver for god_act", async () => {
    const rev = await f.revision(pkgB, memberB);
    const g1 = await raiseAs(memberB, "gate1", { revision: rev.id });
    expect([g1.status, g1.body.request.project_id, await granter(g1.body.request.id)]).toEqual([200, projectB, approverB]);
    await f.approve(rev, approverB);
    const sub = await f.submit(pkgB, rev, memberB);
    for (const kind of ["gate2", "acceptance"]) {
      const r = await raiseAs(memberB, kind, { submission: sub.id });
      expect([kind, await granter(r.body.request.id)]).toEqual([kind, approverB]);
    }
  });
  it("names no agent account and no one when the project has no current approver", async () => {
    const lone = (await q<{ id: string }>(`insert into projects (name, created_by) values ('No approver', $1) returning id`, [U.stephen]))[0].id;
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [lone, U.demo, U.stephen]);
    const r = await raiseAs(U.demo, "open_choice", { question: "Who decides?" }, lone);
    expect(await granter(r.body.request.id)).toBeNull();
    expect((await decide(grant, r.body.request.id, U.stephen)).status).toBe(404);   // S is not a party: no one grants it
    expect((await decide(grant, r.body.request.id, U.demo)).body.reason).toBe("agent:not_request_granter");   // the raiser
  });
});

describe("raise_request: a person or an agent account, a member of the project it names (ADR-019 point 2)", () => {
  it("refuses a non-member 404, a kind or subject of the wrong shape 422, a subject that does not exist 404", async () => {
    expect((await raiseAs(U.outsider, "open_choice", { question: "q" }, projectB)).status).toBe(404);
    expect((await raiseAs("agent", "not_a_kind", { a: 1 }, null)).status).toBe(422);
    expect((await raiseAs("agent", "open_choice", {}, null)).status).toBe(422);
    expect((await raiseAs("agent", "spending", { amount_usd: 0 }, null)).status).toBe(422);
    expect((await raiseAs("agent", "spending", { amount_usd: "12" }, null)).status).toBe(422);
    expect((await raiseAs("agent", "dangerous_merge", { repository: 7, pull_request: 1, head_sha: sha("h").slice(0, 40) }, null)).status).toBe(422);
    expect((await raiseAs("agent", "open_choice", { question: "x".repeat(16001) }, null)).status).toBe(422);
    // the constitution's file carries the flag, in one spelling, so it never goes to the approver (DEC-456 Q3; security review)
    for (const subject of [{ path: "sdd/constitution.md", sha256: sha("c") }, { path: "sdd/constitution.md", sha256: sha("c"), constitution: false },
      // revision v0.45, item C: the file name decides, in any folder and any case
      { path: "constitution.md", sha256: sha("c") }, { path: ".specify/memory/constitution.md", sha256: sha("c") }, { path: "a/b/c/CONSTITUTION.md", sha256: sha("c"), constitution: false },
      { path: "docs/constitution.md", sha256: sha("c") }, { path: "docs/constitution.md", sha256: sha("c"), constitution: false }, { path: "Docs/CONSTITUTION.md", sha256: sha("c") },
      { path: "SDD/Constitution.md", sha256: sha("c") }, { path: " sdd/constitution.md", sha256: sha("c"), constitution: true },
      { path: "sdd/./constitution.md", sha256: sha("c") }, { path: "sdd//constitution.md", sha256: sha("c") }, { path: "/sdd/constitution.md", sha256: sha("c") },
      { path: "sdd/specs/../constitution.md", sha256: sha("c") }, { path: "sdd\\constitution.md", sha256: sha("c") }])
      expect([subject.path, (await raiseAs("agent", "approved_text_change", subject, projectB)).status]).toEqual([subject.path, 422]);
    expect((await raiseAs("agent", "approved_text_change", { path: ".claude/settings.json", sha256: sha("s") }, projectB)).status).toBe(200);
    // another file name is not the constitution: the project's approver grants it (the folder of the constitution is a named case)
    for (const path of ["docs/my-constitution.md", "docs/constitution.md.bak", "constitution.md/notes.md", "docs/constitution-md", "docs/constitutionxmd", "docs"]) {
      const r = await raiseAs("agent", "approved_text_change", { path, sha256: sha(path) }, projectB);
      expect([path, r.status, r.body.request?.granter]).toEqual([path, 200, approverB]);
    }
    // the mark on another path only sends the request to S; a name with a space or a Vietnamese letter is a path too
    const elsewhere = await raiseAs("agent", "approved_text_change", { path: "docs/Hiến chương.md", sha256: sha("h"), constitution: true }, projectB);
    expect([elsewhere.status, elsewhere.body.request.granter]).toEqual([200, U.stephen]);
    // only an agent account asks for a dangerous merge (REQ-INB-02): a person is refused 403 with its own code, before the shape
    for (const subject of [merge(77), { repository: 7 }]) {
      const p = await raiseAs(memberB, "dangerous_merge", subject, null);
      expect([p.status, p.body.reason]).toEqual([403, "core:merge_request_not_agent"]);
    }
    expect((await raiseAs("agent", "dangerous_merge", { repository: "r", pull_request: 1, head_sha: "abc" }, null)).status).toBe(422);
    expect((await raiseAs("agent", "approved_text_change", { path: "a", sha256: sha("a"), constitution: "yes" }, null)).status).toBe(422);
    expect((await raiseAs("agent", "gate1", { revision: randomUUID() }, null)).status).toBe(404);
    expect((await raiseAs(U.pending, "open_choice", { question: "q" }, null)).status).toBe(403);   // not admitted
  });
  it("core:merge_request_not_agent is a fact: no GOD act sets it aside (review of a9d9b3aa4..bed4b5d4b, M-4)", async () => {
    const d = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [holder]))[0].s;
    await expect(rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["core:merge_request_not_agent"]), "users", holder, d,
      JSON.stringify({ p_on: false }), null, null, holder, rid()])).rejects.toThrow(/\[core:input_shape\].*core:merge_request_not_agent/);
    const facts = (await q<{ code: string }>(`select code from god_not_a_rule_codes()`)).map((r) => r.code);
    expect(facts).toContain("core:merge_request_not_agent");
    expect((await q(`select 1 from god_rule_texts() where code = 'core:merge_request_not_agent'`))).toEqual([]);
  });
  it("the act kinds take the subject's project; another project named is refused 422", async () => {
    const rev = await f.revision(pkgB, memberB, { ready: false });
    expect((await raiseAs(memberB, "gate1", { revision: rev.id }, state.project)).status).toBe(422);
  });
  it("an agent account that is not a member of the project is refused 404, as a person is (AC-AGT-01)", async () => {
    const other = (await q<{ id: string }>(`insert into projects (name, created_by) values ('Not the agent''s', $1) returning id`, [U.stephen]))[0].id;
    expect((await raiseAs("agent", "open_choice", { question: "q" }, other)).status).toBe(404);
  });
  it("the same requestId raises one request: the replay gives the first answer", async () => {
    const requestId = randomUUID();
    const body = { kind: "open_choice", projectId: projectB, subject: { question: "Once?" }, ...words, requestId };
    const a = await asAgent(() => res(raise(post("/api/v1/requests", body, bearer(agent.credential)))));
    const b = await asAgent(() => res(raise(post("/api/v1/requests", body, bearer(agent.credential)))));
    expect([a.status, b.status, b.body.request.id]).toEqual([200, 200, a.body.request.id]);
    expect((await q<{ n: number }>(`select count(*)::int as n from approval_requests where subject = '{"question":"Once?"}'::jsonb`))[0].n).toBe(1);
  });
});

describe("grant and decline: only who_grants's person, in a session (REQ-INB-02, REQ-INB-04, REQ-CH-06; AC-INB-01)", () => {
  it("S grants a spending request: one grant record, the request granted; a second grant changes nothing", async () => {
    const r = await raiseAs("agent", "spending", { amount_usd: 5 }, projectB);
    const id = r.body.request.id;
    const g = await decide(grant, id, U.stephen);
    expect([g.status, g.body.status, g.body.request.state]).toEqual([200, "granted", "granted"]);
    expect(await grants(id)).toEqual([{ decision: "granted", person: U.stephen }]);
    expect((await decide(grant, id, U.stephen)).body.status).toBe("unchanged");
    expect((await decide(decline, id, U.stephen)).body.status).toBe("unchanged");
    expect(await grants(id)).toHaveLength(1);
  });
  it("a person who is not a party gets 404, as for a request that does not exist; the raiser gets 403; nothing changes", async () => {
    const r = await raiseAs(memberB, "db_push", { migration: "0165" }, projectB);
    const id = r.body.request.id;
    for (const who of [approverB, U.demo]) {   // the approver on an S kind, and a person of another project
      for (const route of [grant, decline]) {
        const x = await decide(route, id, who);
        expect([who, x.status, x.body.reason]).toEqual([who, 404, undefined]);   // an unknown record: no reason is given
      }
    }
    expect((await decide(grant, randomUUID(), approverB)).status).toBe(404);
    for (const route of [grant, decline]) expect((await decide(route, id, memberB)).body.reason).toBe("agent:not_request_granter");
    expect(await stateOf(id)).toBe("pending");
    expect(await grants(id)).toEqual([]);
  });
  it("a missing record is a fact and a caller who is not a party is a rule: two codes, one 404 with no reason (REQ-GOD-05, DEC-385; review of a1022cc16, H1)", async () => {
    const code = async (sql: string, args: unknown[]) => {
      try { await q(sql, args); return "no refusal"; } catch (e) { return /^ERR_NOT_FOUND: \[([A-Za-z_0-9:-]+)\]/.exec((e as Error).message)?.[1]; }
    };
    const r = await raiseAs(memberB, "db_push", { migration: "0167" }, projectB);
    const id = r.body.request.id;
    for (const fn of ["grant_request", "decline_request"]) {
      expect([fn, await code(`select ${fn}($1, $2, $3)`, [randomUUID(), approverB, randomUUID()])]).toEqual([fn, "core:record_missing"]);
      expect([fn, await code(`select ${fn}($1, $2, $3)`, [id, approverB, randomUUID()])]).toEqual([fn, "agent:not_request_party"]);
    }
    expect(await code(`select withdraw_request($1, $2, $3)`, [randomUUID(), memberB, randomUUID()])).toBe("core:record_missing");
    expect(await code(`select withdraw_request($1, $2, $3)`, [id, approverB, randomUUID()])).toBe("agent:not_request_party");
    // the act: no such act is the fact, a person who is not a party the act's own rule
    const raiseAct = (act: string) => code(`select raise_request('god_act', null, $1::jsonb, 'r', 'g', 'd', $2, $3)`, [JSON.stringify({ act }), memberB, randomUUID()]);
    expect(await raiseAct(randomUUID())).toBe("core:record_missing");
    const d = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [holder]))[0].s;
    const act = await rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", holder, d, JSON.stringify({ p_on: false }), null, null, holder, rid()]);
    expect(await raiseAct(act.act_id)).toBe("god:not_act_party");
    // the routes give no reason for either: the caller cannot tell a missing request from another person's
    for (const target of [randomUUID(), id]) for (const route of [grant, decline]) {
      const x = await decide(route, target, approverB);
      expect([x.status, x.body.reason]).toEqual([404, undefined]);
    }
    expect([await stateOf(id), (await grants(id)).length]).toEqual(["pending", 0]);
    expect((await q<{ code: string }>(`select code from god_rule_texts() where code = 'agent:not_request_party'`)).map((x) => x.code)).toEqual(["agent:not_request_party"]);
  });
  it("the agent account's credential and a paired credential are refused on both routes by the reader, 403 approval_needs_session", async () => {
    const r = await raiseAs("agent", "open_choice", { question: "Go on?" }, projectB);
    const id = r.body.request.id;
    for (const route of [grant, decline]) {
      const x = await decide(route, id, "agent");
      expect([x.status, x.body.reason]).toEqual([403, "channel:approval_needs_session"]);
      const verb = route === grant ? "grant" : "decline";
      const paired = post(`/api/v1/requests/${id}/${verb}`, { requestId: randomUUID() }, bearer(`cyos_pat_${randomUUID().replace(/-/g, "")}`));
      const y = await asAgent(() => res(route(paired, ctx({ requestId: id }))));
      expect([y.status, y.body.reason]).toEqual([403, "channel:approval_needs_session"]);
    }
    expect([await stateOf(id), (await grants(id)).length]).toEqual(["pending", 0]);
  });
  it("the functions refuse the channel agent and an agent account that the rule does not name as the actor, also without the route", async () => {
    const r = await raiseAs("agent", "open_choice", { question: "Go on?" }, projectB);
    const id = r.body.request.id;
    const refused = async (sql: string, args: unknown[]) => {
      try { await q(sql, args); return "no refusal"; } catch (e) { return /\[([a-z_]+:[a-z_]+)\]/.exec((e as Error).message)?.[1]; }
    };
    for (const fn of ["grant_request", "decline_request"]) {
      expect(await refused(`select ${fn}($1, $2, $3, 'agent')`, [id, approverB, randomUUID()])).toBe("channel:approval_needs_session");
      expect(await refused(`select ${fn}($1, $2, $3, 'paired')`, [id, approverB, randomUUID()])).toBe("channel:approval_needs_session");
      expect(await refused(`select ${fn}($1, $2, $3)`, [id, agent.id, randomUUID()])).toBe("agent:not_request_granter");
    }
    expect([await stateOf(id), (await grants(id)).length]).toEqual(["pending", 0]);
  });
  it("a request whose granter is its raiser is refused at the raise, 403 request_own_grant, and nothing is written (revision v0.27.4, DEC-459 (2))", async () => {
    const count = async () => (await q<{ n: number }>(`select count(*)::int as n from approval_requests`))[0].n;
    const before = await count();
    const cases: [string, RequestKind, unknown, string | null][] = [
      [U.stephen, "spending", { amount_usd: 7 }, null],   // S raises a kind S grants
      [U.stephen, "approved_text_change", { path: "docs/own.md", sha256: sha("own") }, null],   // no project named: S grants it
      [approverB, "open_choice", { question: "Mine?" }, projectB],   // the project's approver
    ];
    for (const [who, kind, subject, project] of cases) {
      const r = await raiseAs(who, kind, subject, project);
      expect([kind, r.status, r.body.reason]).toEqual([kind, 403, "agent:request_own_grant"]);
    }
    expect(await count()).toBe(before);
    // the email notice's count is the inbox's waiting requests: an agent's request counts
    as(U.stephen);
    const v = (await res(list(get("/api/v1/requests")))).body;
    const waiting = (await q<{ n: number }>(`select requests_waiting($1) as n`, [U.stephen]))[0].n;
    expect(waiting).toBe((v.inbox as { state: string }[]).filter((x) => x.state === "pending").length);
    await raiseAs("agent", "db_push", { migration: "0166" }, null);
    expect((await q<{ n: number }>(`select requests_waiting($1) as n`, [U.stephen]))[0].n).toBe(waiting + 1);
  });
  it("a raiser whom the rule names after the raise never grants or declines it, a gate request included; it is not in the raiser's inbox (revision v0.27.4 Q6)", async () => {
    const first = await f.person("Approver at the raise"); const turned = await f.person("Raiser, then approver");
    const { project, pkg } = await f.project(first, [turned]);
    const path = `sdd/plan/own-${randomUUID().slice(0, 8)}.md`;
    const oc = await raiseAs(turned, "open_choice", { question: "Who decides?" }, project);
    const text = await raiseAs(turned, "approved_text_change", { path, sha256: sha("own 1") }, project);
    const rev = await f.revision(pkg, turned);
    const g1 = await raiseAs(turned, "gate1", { revision: rev.id });
    expect([oc.status, text.status, g1.status]).toEqual([200, 200, 200]);
    // before the appointment the rule does not name the raiser: who_grants's check refuses first
    for (const route of [grant, decline]) expect((await decide(route, oc.body.request.id, turned)).body.reason).toBe("agent:not_request_granter");
    await rpc("appoint_approver", [project, turned, U.stephen, rid()]);
    for (const r of [oc, text, g1]) {
      const id = r.body.request.id; const kind = r.body.request.kind;
      expect([kind, (await q<{ g: string | null }>(`select who_grants($1) as g`, [id]))[0].g]).toEqual([kind, turned]);
      for (const route of [grant, decline]) {   // before the 422 of an act kind's grant
        const x = await decide(route, id, turned);
        // the person raised the request: the declared sentence, with no Detail (0196, the review of 2cb808ceb, L-2)
        expect([kind, x.status, x.body.reason, x.body.message]).toEqual([kind, 403, "agent:request_own_grant", `[agent:request_own_grant] ${AGENT_CODES.request_own_grant}`]);
      }
      expect([kind, await stateOf(id), (await grants(id)).length]).toEqual([kind, "pending", 0]);
    }
    as(turned);
    try {
      const v = (await res(list(get("/api/v1/requests")))).body;
      const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
      expect(ids(v.inbox)).not.toContain(oc.body.request.id);
      expect(ids(v.raised)).toEqual(expect.arrayContaining([oc.body.request.id, text.body.request.id, g1.body.request.id]));
    } finally { as(U.stephen); }
    expect((await q<{ n: number }>(`select requests_waiting($1) as n`, [turned]))[0].n).toBe(0);
    // a new request for the same file, now granted by its raiser, is refused: the stale mark rolls back with it
    const again = await raiseAs(turned, "approved_text_change", { path, sha256: sha("own 2") }, project);
    expect([again.status, again.body.reason]).toEqual([403, "agent:request_own_grant"]);
    expect(await stored(text.body.request.id)).toBe("pending");
  });
  it("the approver declines an approved_text_change request: one decline record, the request declined", async () => {
    const r = await raiseAs("agent", "approved_text_change", { path: "sdd/plan/plan.md", sha256: sha("plan") }, projectB);
    const d = await decide(decline, r.body.request.id, approverB);
    expect([d.status, d.body.status, d.body.request.state]).toEqual([200, "declined", "declined"]);
    expect(await grants(r.body.request.id)).toEqual([{ decision: "declined", person: approverB }]);
  });
});

describe("the act kinds: granted only by the act's own record for the same subject (ADR-019 point 3; DEC-456 Q1)", () => {
  it("gate1: grant_request refuses 422; a Gate 1 approval of another revision leaves it; the approval of its revision grants it", async () => {
    const rev = await f.revision(await newPackage(), memberB);
    const other = await f.revision(await newPackage(), memberB);
    const r = await raiseAs("agent", "gate1", { revision: rev.id });
    const id = r.body.request.id;
    expect((await decide(grant, id, approverB)).status).toBe(422);
    await f.approve(other, approverB);
    expect(await stateOf(id)).toBe("pending");
    await f.approve(rev, approverB);
    expect(await stateOf(id)).toBe("granted");
    expect(await grants(id)).toEqual([]);   // the decision is the grant: no grant record
  });
  it("gate1: a subject uuid in another form is stored canonical, so the approval closes it; a request raised after the approval is closed at once", async () => {
    const rev = await f.revision(await newPackage(), memberB);
    const upper = await raiseAs(memberB, "gate1", { revision: rev.id.toUpperCase() });
    expect(upper.body.request.subject).toEqual({ revision: rev.id });
    await f.approve(rev, approverB);
    expect(await stateOf(upper.body.request.id)).toBe("granted");
    const late = await raiseAs(memberB, "gate1", { revision: rev.id });
    expect([late.status, late.body.request.state]).toEqual([200, "granted"]);
  });
  it("gate2 and acceptance: the Gate 2 acceptance of the same delivery version grants both", async () => {
    const pkg = await newPackage();
    const reviewer = await f.person("Evidence reviewer B");   // Gate 2 needs a designated evidence reviewer, a member (T-TEAM01-04)
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [projectB, reviewer, U.stephen]);
    await f.designate(projectB, reviewer);
    const rev = await f.revision(pkg, memberB); await f.approve(rev, approverB);
    const sub = await f.submit(pkg, rev, memberB);
    const ids = [];
    for (const kind of ["gate2", "acceptance"]) ids.push((await raiseAs(memberB, kind, { submission: sub.id })).body.request.id);
    await f.assess(sub, reviewer);
    const a = await f.accept(sub, approverB);
    expect(a.status).toBe("accepted");
    for (const id of ids) expect(await stateOf(id)).toBe("granted");
  });
  it("a declined gate request has a decline record and no verdict; the gate's own records stay as they were", async () => {
    const rev = await f.revision(await newPackage(), memberB);
    const r = await raiseAs(memberB, "gate1", { revision: rev.id });
    const before = (await q<{ n: number }>(`select count(*)::int as n from decisions where revision_id = $1`, [rev.id]))[0].n;
    const d = await decide(decline, r.body.request.id, approverB);
    expect([d.status, d.body.request.state]).toEqual([200, "declined"]);
    expect(await grants(r.body.request.id)).toEqual([{ decision: "declined", person: approverB }]);
    expect((await q<{ n: number }>(`select count(*)::int as n from decisions where revision_id = $1`, [rev.id]))[0].n).toBe(before);
    expect((await q<{ s: string }>(`select status as s from package_revisions where id = $1`, [rev.id]))[0].s).toBe("ready");
  });
  it("god_act: only a party raises; the act's approver is who_grants; an applied act grants it, a cancelled act declines it", async () => {
    // an operation on the holder's own record (as tests/god_acts.test.ts applies one): no project, so the request names none
    const propose = async () => {
      const d = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [holder]))[0].s;
      return rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", holder, d, JSON.stringify({ p_on: false }), null, null, holder, rid()]);
    };
    const applied = await propose(); const cancelled = await propose();
    const notParty = await raiseAs(memberB, "god_act", { act: applied.act_id });
    expect([notParty.status, notParty.body.reason]).toEqual([404, undefined]);   // god:not_act_party, answered as an unknown record (REQ-GOD-11)
    expect((await raiseAs(memberB, "god_act", { act: randomUUID() })).status).toBe(404);   // the same answer: nothing disclosed
    const ra = await raiseAs(U.stephen, "god_act", { act: applied.act_id });   // S is a party to every act
    const rc = await raiseAs(U.stephen, "god_act", { act: cancelled.act_id });
    // the holder is a party too, but the act's approver: the rule names the raiser, so the raise is refused (DEC-459 (2))
    const own = await raiseAs(holder, "god_act", { act: cancelled.act_id });
    expect([own.status, own.body.reason]).toEqual([403, "agent:request_own_grant"]);
    expect([ra.status, ra.body.request.project_id, ra.body.request.granter]).toEqual([200, null, holder]);
    expect((await decide(grant, ra.body.request.id, holder)).status).toBe(422);
    expect((await decide(decline, ra.body.request.id, memberB)).status).toBe(404);
    expect(await rpc("cancel_god_act", [cancelled.act_id, holder, rid()])).toMatchObject({ status: "cancelled" });
    expect(await rpc("approve_god_act", [applied.act_id, applied.statement_sha256, holder, rid()])).toMatchObject({ status: "applied" });
    expect([await stateOf(ra.body.request.id), await stateOf(rc.body.request.id)]).toEqual(["granted", "declined"]);
    expect([...(await grants(ra.body.request.id)), ...(await grants(rc.body.request.id))]).toEqual([]);   // the act's record is the grant
    // a request raised after the act is decided is closed at once
    expect((await raiseAs(U.stephen, "god_act", { act: applied.act_id })).body.request.state).toBe("granted");
  });
  it("an act closes a request that reads stale as stale, never granted: the Gate 1 approval and the applied GOD act (review of a9d9b3aa4..bed4b5d4b, M-1)", async () => {
    const rev = await f.revision(await newPackage(), memberB);
    const g = await raiseAs(memberB, "gate1", { revision: rev.id });
    const d = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [holder]))[0].s;
    const act = await rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", holder, d, JSON.stringify({ p_on: false }), null, null, holder, rid()]);
    const ga = await raiseAs(U.stephen, "god_act", { act: act.act_id });
    // each request reads stale with no mark: its stored digest is not its subject's
    for (const id of [g.body.request.id, ga.body.request.id]) {
      await q(`update approval_requests set subject_sha256 = $2 where id = $1`, [id, sha(`other ${id}`)]);
      expect([await stored(id), await stateOf(id)]).toEqual(["pending", "stale"]);
    }
    // the triggers match on the digest for a gate: the approval of the same revision closes no request of another digest
    await f.approve(rev, approverB);
    expect(await stored(g.body.request.id)).toBe("pending");
    expect(await rpc("approve_god_act", [act.act_id, act.statement_sha256, holder, rid()])).toMatchObject({ status: "applied" });
    expect(await stored(ga.body.request.id)).toBe("stale");
    expect(await grants(ga.body.request.id)).toEqual([]);
    // a gate request of the same digest whose raiser no longer passes the checks: the approval closes it as stale
    const rev2 = await f.revision(await newPackage(), memberB);
    const credential = newCredential();
    const other = (await rpc("register_service_identity", ["Gate agent", U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, randomUUID(), "session"])).identity_id as string;
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [projectB, other, U.stephen]);
    const byAgent = (await rpc("raise_request", ["gate1", null, JSON.stringify({ revision: rev2.id }), words.reason, words.ifGranted, words.ifDeclined, other, rid()])).request.id as string;
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 minute' where identity = $1`, [other]);   // no writer: no mark
    expect([await stored(byAgent), await stateOf(byAgent)]).toEqual(["pending", "stale"]);
    await f.approve(rev2, approverB);
    expect(await stored(byAgent)).toBe("stale");
  });
  it("god_act: a stale act makes its request stale", async () => {
    const d = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [holder]))[0].s;
    const act = await rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", holder, d, JSON.stringify({ p_on: true }), null, null, holder, rid()]);
    const r = await raiseAs(U.stephen, "god_act", { act: act.act_id });   // S is a party; the holder approves the act
    // the subject changes after the statement, so the approval finds the act stale (tests/god_acts.test.ts, the stale act)
    await q(`update users set display_name = $2 where id = $1`, [holder, `Holder ${randomUUID().slice(0, 8)}`]);
    expect(await rpc("approve_god_act", [act.act_id, act.statement_sha256, holder, rid()])).toMatchObject({ state: "stale" });
    expect(await stateOf(r.body.request.id)).toBe("stale");
    expect(await grants(r.body.request.id)).toEqual([]);
  });
  it("grant_request refuses 422 for each act kind, also to the person who_grants names (review of fc0215f11..a9d9b3aa4, L-1)", async () => {
    const pkg = await newPackage();
    const done = await f.revision(pkg, memberB); await f.approve(done, approverB);
    const sub = await f.submit(pkg, done, memberB);
    const open = await f.revision(await newPackage(), memberB);
    const d = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [holder]))[0].s;
    const act = await rpc("propose_god_act", ["set_notice_setting", JSON.stringify(["C-26"]), "users", holder, d, JSON.stringify({ p_on: false }), null, null, holder, rid()]);
    const subjects: Record<string, [string, unknown, string]> = {
      gate1: [memberB, { revision: open.id }, approverB], gate2: [memberB, { submission: sub.id }, approverB],
      acceptance: [memberB, { submission: sub.id }, approverB], god_act: [U.stephen, { act: act.act_id }, holder] };
    for (const kind of ACT_REQUEST_KINDS) {
      const [raiser, subject, granter] = subjects[kind];
      const r = await raiseAs(raiser, kind, subject);
      expect([kind, r.status, r.body.request.state, r.body.request.granter]).toEqual([kind, 200, "pending", granter]);
      expect([kind, (await decide(grant, r.body.request.id, granter)).status]).toEqual([kind, 422]);
      expect([kind, await stateOf(r.body.request.id), (await grants(r.body.request.id)).length]).toEqual([kind, "pending", 0]);
    }
  });
  it("every act kind is one of agents.ts's act kinds, and the others are its grant-record kinds", () => {
    expect([...ACT_REQUEST_KINDS]).toEqual(["gate1", "gate2", "acceptance", "god_act"]);
    expect(GRANT_RECORD_KINDS).toContain("dangerous_merge");
  });
});

describe("stale: a request whose subject changed is not granted (ADR-019 points 2 and 3; DEC-456 Q2)", () => {
  it("a gate1 request on a digest that no longer matches reads stale; a decline records the stale mark and changes nothing more", async () => {
    // This case turns a trigger off. Thus it runs in one transaction on one connection. The test rolls back that transaction.
    await withRollback(state.db!, async () => {
      const rev = await f.revision(await newPackage(), memberB);
      const r = await raiseAs(memberB, "gate1", { revision: rev.id });
      const id = r.body.request.id;
      await q(`alter table package_revisions disable trigger user`);
      try { await q(`update package_revisions set content_sha256 = $2 where id = $1`, [rev.id, sha("changed")]); }
      finally { await q(`alter table package_revisions enable trigger user`); }
      expect(await stateOf(id)).toBe("stale");
      const x = await decide(decline, id, approverB);
      expect([x.status, x.body.status, x.body.request.state]).toEqual([200, "unchanged", "stale"]);
      expect((await q<{ s: string }>(`select state as s from approval_requests where id = $1`, [id]))[0].s).toBe("stale");
      expect(await grants(id)).toEqual([]);
    });
  });
  it("a spending request whose stored digest no longer matches: a grant is refused 412 request_stale and the mark is recorded", async () => {
    const r = await raiseAs("agent", "spending", { amount_usd: 3 }, projectB);
    const id = r.body.request.id;
    await q(`update approval_requests set subject_sha256 = $2 where id = $1`, [id, sha("another subject")]);
    const x = await decide(grant, id, U.stephen);
    expect([x.status, x.body.reason]).toEqual([412, "agent:request_stale"]);
    expect(x.body.message).toBe(`[agent:request_stale] ${AGENT_CODES.request_stale}`);
    expect(AGENT_CODES.request_stale).toMatch(/subject of the request changed .*, or its raiser can no longer raise it\./);
    expect((await q<{ s: string }>(`select state as s from approval_requests where id = $1`, [id]))[0].s).toBe("stale");
    expect(await grants(id)).toEqual([]);
  });
  it("a request whose raiser can no longer raise it reads stale: a retired agent account, a person no longer a member (review of fc0215f11..a9d9b3aa4, L-4)", async () => {
    const credential = newCredential();
    const other = (await rpc("register_service_identity", ["Second agent", U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, randomUUID(), "session"])).identity_id as string;
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [projectB, other, U.stephen]);
    const byAgent = await rpc("raise_request", ["spending", projectB, JSON.stringify({ amount_usd: 4 }), words.reason, words.ifGranted, words.ifDeclined, other, rid()]);
    expect(byAgent.request.state).toBe("pending");
    await rpc("retire_service_identity", [other, U.stephen, rid()]);
    // the retirement wrote the stale mark in its transaction (M-2): a grant changes nothing
    expect([await stored(byAgent.request.id), await stateOf(byAgent.request.id)]).toEqual(["stale", "stale"]);
    const x = await decide(grant, byAgent.request.id, U.stephen);
    expect([x.status, x.body.status]).toEqual([200, "unchanged"]);
    expect(await grants(byAgent.request.id)).toEqual([]);
    const leaver = await f.person("Leaver B");
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [projectB, leaver, U.stephen]);
    const byPerson = await raiseAs(leaver, "open_choice", { question: "Still here?" }, projectB);
    expect(await stateOf(byPerson.body.request.id)).toBe("pending");
    await rpc("remove_member", [projectB, leaver, approverB, rid()]);
    expect(await stateOf(byPerson.body.request.id)).toBe("stale");
    // the end of the membership wrote the stale mark: the request stays stale after the person is a member again (M-2)
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [projectB, leaver, U.stephen]);
    expect(await stored(byPerson.body.request.id)).toBe("stale");
    expect(await stateOf(byPerson.body.request.id)).toBe("stale");
    // closed as stale: a grant now changes nothing
    expect((await decide(grant, byPerson.body.request.id, approverB)).body.status).toBe("unchanged");
    expect(await grants(byPerson.body.request.id)).toEqual([]);
  });
  it("a request with no project by a person whose admission ended stays stale after a new admission; a grant is refused 412 (review of a9d9b3aa4..bed4b5d4b, M-2, L-5)", async () => {
    // This case turns a trigger off. Thus it runs in one transaction on one connection. The test rolls back that transaction.
    await withRollback(state.db!, async () => {
      const person = await f.person("Ends B");
      const r = await raiseAs(person, "spending", { amount_usd: 2 }, null);
      const id = r.body.request.id;
      expect(r.body.request.granter).toBe(U.stephen);
      await rpc("end_admission", [person, "left the organization", U.stephen, rid(), "session"]);
      expect([await stored(id), await stateOf(id)]).toEqual(["stale", "stale"]);
      await q(`update users set admitted_at = now(), admitted_by = $2 where id = $1`, [person, U.stephen]);
      expect([await stored(id), await stateOf(id)]).toEqual(["stale", "stale"]);
      expect((await decide(grant, id, U.stephen)).body.status).toBe("unchanged");
      // a request that reads stale but has no mark yet is refused 412 by the grant, which records the mark
      const other = await f.person("Ends C");
      const o = await raiseAs(other, "spending", { amount_usd: 2 }, null);
      await q(`alter table users disable trigger users_stale_requests`);
      try { await q(`update users set admitted_at = null where id = $1`, [other]); }
      finally { await q(`alter table users enable trigger users_stale_requests`); }
      expect([await stored(o.body.request.id), await stateOf(o.body.request.id)]).toEqual(["pending", "stale"]);
      const x = await decide(grant, o.body.request.id, U.stephen);
      expect([x.status, x.body.reason, await stored(o.body.request.id)]).toEqual([412, "agent:request_stale", "stale"]);
    });
  });
  it("a request with no project by an agent account whose last credential ended is stale; one whose credential expired reads stale (review of a9d9b3aa4..bed4b5d4b, L-5)", async () => {
    const mk = async (name: string) => (await rpc("register_service_identity", [name, U.stephen, false, "agent", later(),
      credentialDigest(newCredential()), U.stephen, randomUUID(), "session"])).identity_id as string;
    const ended = await mk("Ended agent"); const expired = await mk("Expired agent");
    const raiseBy = async (who: string) => (await rpc("raise_request", ["open_choice", null, JSON.stringify({ question: `By ${who}?` }),
      words.reason, words.ifGranted, words.ifDeclined, who, rid()])).request.id as string;
    const a = await raiseBy(ended); const b = await raiseBy(expired);
    await q(`update service_credentials set ended_at = now() where identity = $1 and ended_at is null`, [ended]);
    expect([await stored(a), await stateOf(a)]).toEqual(["stale", "stale"]);
    // an expiry has no writer (the known limit of the 0166 header): the request reads stale, and the grant records the mark
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 minute' where identity = $1`, [expired]);
    expect([await stored(b), await stateOf(b)]).toEqual(["pending", "stale"]);
    expect((await decide(grant, b, U.stephen)).status).toBe(412);
    expect(await stored(b)).toBe("stale");
  });
  it("a rotation of an agent account's credential leaves its requests pending; a rotation after the expiry leaves them stale (review of bed4b5d4b..33ea8e7f9, H-1)", async () => {
    const mk = async (name: string) => (await rpc("register_service_identity", [name, U.stephen, false, "agent", later(),
      credentialDigest(newCredential()), U.stephen, randomUUID(), "session"])).identity_id as string;
    const rotated = await mk("Rotated agent"); const lapsed = await mk("Lapsed agent");
    const raiseBy = async (who: string) => (await rpc("raise_request", ["open_choice", null, JSON.stringify({ question: `By ${who}?` }),
      words.reason, words.ifGranted, words.ifDeclined, who, rid()])).request.id as string;
    const a = await raiseBy(rotated); const b = await raiseBy(lapsed);
    // the old credential ends before the new one is added: the deferred trigger reads the account at the commit
    await rpc("rotate_service_credential", [rotated, later(), credentialDigest(newCredential()), U.stephen, rid()]);
    expect([await stored(a), await stateOf(a)]).toEqual(["pending", "pending"]);
    await q(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 minute' where identity = $1`, [lapsed]);
    expect([await stored(b), await stateOf(b)]).toEqual(["pending", "stale"]);
    await rpc("rotate_service_credential", [lapsed, later(), credentialDigest(newCredential()), U.stephen, rid()]);
    expect([await stored(b), await stateOf(b)]).toEqual(["stale", "stale"]);   // the rotation does not make it pending again
  });
  it("a new dangerous_merge request for the same pull request makes the same raiser's earlier pending ones stale; another pull request's and another raiser's stay", async () => {
    const first = await raiseAs("agent", "dangerous_merge", merge(42));
    const elsewhere = await raiseAs("agent", "dangerous_merge", merge(43));
    const second = await raiseAs("agent", "dangerous_merge", merge(42));
    expect(second.body.made_stale).toBe(1);
    expect([await stateOf(first.body.request.id), await stateOf(elsewhere.body.request.id), await stateOf(second.body.request.id)])
      .toEqual(["stale", "pending", "pending"]);
    const x = await decide(grant, first.body.request.id, U.stephen);
    expect([x.status, x.body.status, x.body.request.state]).toEqual([200, "unchanged", "stale"]);   // closed as stale: nothing changes
    expect(await grants(first.body.request.id)).toEqual([]);
    // the repository in another form is the same pull request
    const third = await raiseAs("agent", "dangerous_merge", { ...merge(42), repository: " CyberSkill-Official/CyberOS " });
    expect([third.body.made_stale, third.body.request.subject.repository]).toEqual([1, "cyberskill-official/cyberos"]);
    expect(await stateOf(second.body.request.id)).toBe("stale");
    // another agent account's request for the same pull request leaves this raiser's pending (revision v0.27.4, DEC-459 (1))
    const other = (await rpc("register_service_identity", ["Merge agent", U.stephen, false, "agent", later(), credentialDigest(newCredential()), U.stephen, randomUUID(), "session"])).identity_id as string;
    const theirs = await rpc("raise_request", ["dangerous_merge", null, JSON.stringify(merge(42)), words.reason, words.ifGranted, words.ifDeclined, other, rid()]);
    expect([theirs.made_stale, await stateOf(third.body.request.id), await stateOf(theirs.request.id)]).toEqual([0, "pending", "pending"]);
    const g = await decide(grant, third.body.request.id, U.stephen);
    expect([g.status, g.body.request.state, g.body.request.subject_sha256]).toEqual([200, "granted", third.body.request.subject.head_sha]);
  });
  it("a new approved_text_change request makes the same raiser's earlier pending one for the same project and path stale; the others stay (revision v0.27.4 Q5)", async () => {
    const path = `sdd/specs/q5-${randomUUID().slice(0, 8)}.md`;
    const first = await raiseAs("agent", "approved_text_change", { path, sha256: sha("v1") }, projectB);
    const theirs = await raiseAs(memberB, "approved_text_change", { path, sha256: sha("v1") }, projectB);   // another raiser
    const otherPath = await raiseAs("agent", "approved_text_change", { path: `${path}.x`, sha256: sha("v1") }, projectB);
    const noProject = await raiseAs("agent", "approved_text_change", { path, sha256: sha("v1") }, null);
    for (const r of [first, theirs, otherPath, noProject]) expect([r.status, r.body.made_stale]).toEqual([200, 0]);
    const second = await raiseAs("agent", "approved_text_change", { path, sha256: sha("v2") }, projectB);
    expect(second.body.made_stale).toBe(1);
    const states: string[] = [];
    for (const r of [first, theirs, otherPath, noProject, second]) states.push(await stateOf(r.body.request.id));
    expect(states).toEqual(["stale", "pending", "pending", "pending", "pending"]);
    const x = await decide(grant, first.body.request.id, approverB);
    expect([x.status, x.body.status, x.body.request.state]).toEqual([200, "unchanged", "stale"]);   // closed as stale
    expect(await grants(first.body.request.id)).toEqual([]);
    // no project named is a project of its own: the raiser's earlier request with no project goes stale
    const third = await raiseAs("agent", "approved_text_change", { path, sha256: sha("v2") }, null);
    expect([third.body.made_stale, await stateOf(noProject.body.request.id), await stateOf(second.body.request.id)]).toEqual([1, "stale", "pending"]);
  });
});

describe("the reads and the withdrawal (REQ-INB-03, REQ-INB-04)", () => {
  it("the inbox lists a request only to who_grants's person; the raiser sees it in raised; anyone else sees it nowhere", async () => {
    const r = await raiseAs("agent", "refused_action", { action: "force-push" }, projectB);
    const id = r.body.request.id;
    const view = async (who: string) => { as(who); try { return (await res(list(get("/api/v1/requests")))).body; } finally { as(U.stephen); } };
    const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
    expect(ids((await view(approverB)).inbox)).toContain(id);
    expect(ids((await view(U.stephen)).inbox)).not.toContain(id);
    expect(ids((await view(memberB)).inbox)).not.toContain(id);
    const mine = await asAgent(() => res(list(get("/api/v1/requests", bearer(agent.credential)))));
    expect(ids(mine.body.raised)).toContain(id);
    const read = async (who: string) => { as(who); try { return await res(one(get(`/api/v1/requests/${id}`), ctx({ requestId: id }))); } finally { as(U.stephen); } };
    expect((await read(approverB)).status).toBe(200);
    expect((await read(memberB)).status).toBe(404);
  });
  it("the person who decided a request still reads it after another person became its granter (review of fc0215f11..a9d9b3aa4, L-3)", async () => {
    // This case turns a trigger off. Thus it runs in one transaction on one connection. The test rolls back that transaction.
    await withRollback(state.db!, async () => {
      const first = await f.person("First approver");
      const { project } = await f.project(first, [agent.id]);
      const r = await raiseAs("agent", "open_choice", { question: "Which way?" }, project);
      const id = r.body.request.id;
      expect((await decide(decline, id, first)).status).toBe(200);
      await q(`alter table approver_assignments disable trigger user`);
      try { await q(`update approver_assignments set effective_to = now() where project_id = $1 and effective_to is null`, [project]); }
      finally { await q(`alter table approver_assignments enable trigger user`); }
      expect((await q<{ g: string | null }>(`select who_grants($1) as g`, [id]))[0].g).toBeNull();
      as(first);
      try { expect((await res(one(get(`/api/v1/requests/${id}`), ctx({ requestId: id })))).status).toBe(200); }
      finally { as(U.stephen); }
    });
  });
  it("the raiser withdraws its pending request; anyone else gets 404; a closed request stays as it is", async () => {
    const r = await raiseAs("agent", "tag_release", { tag: "v9" }, projectB);
    const id = r.body.request.id;
    as(memberB);
    try { expect((await res(withdraw(post(`/api/v1/requests/${id}/withdrawal`, { requestId: randomUUID() }), ctx({ requestId: id })))).status).toBe(404); }
    finally { as(U.stephen); }
    const w = await asAgent(() => res(withdraw(post(`/api/v1/requests/${id}/withdrawal`, { requestId: randomUUID() }, bearer(agent.credential)), ctx({ requestId: id }))));
    expect([w.status, w.body.status, w.body.request.state]).toEqual([200, "withdrawn", "withdrawn"]);
    expect((await decide(grant, id, U.stephen)).body.status).toBe("unchanged");
  });
});

describe("a GOD holder does the acts of S (T-GOD03-10; D-083, Q22 A; REQ-INB-04, REQ-CH-06, REQ-KEY-02; ADR-019 points 3 and 4; AC-GOD-07, AC-INB-01, AC-RUN-01)", () => {
  const grantsFull = async (id: string) =>
    q<{ decision: string; person: string; holder_id: string | null }>(`select decision, person, holder_id from request_grants where request_id = $1 order by at`, [id]);
  const inboxOf = async (who: string) => { as(who); try { return (await res(list(get("/api/v1/requests")))).body; } finally { as(U.stephen); } };
  const waiting = async (who: string) => (await q<{ n: number }>(`select requests_waiting($1) as n`, [who]))[0].n;
  const failure = async (p: Promise<unknown>) => p.then(() => "ran", (e: Error) => /\[([A-Za-z_0-9:-]+)\]/.exec(e.message)?.[1] ?? e.message);
  /** An agent account, directed by S, that holds GOD (an agent account is never unattended here: agent:agent_unattended). */
  const agentHolder = async (name: string) => {
    const id = (await rpc("register_service_identity", [name, U.stephen, false, "agent", later(), credentialDigest(newCredential()), U.stephen, rid(), "session"])).identity_id as string;
    await rpc("grant_god", [id, `Standing statement: ${name} may act for the organization owner when the owner directs it.`, U.stephen, rid(), "session"]);
    return id;
  };
  /** The holder proposes an act of the operation on its subject, under S's direction token; S approves it in S's session. */
  const act = async (holderId: string, operation: string, codes: string[], kind: string, subject: string, args: Record<string, unknown>) => {
    const d = (await q<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, subject]))[0].s;
    const session = `session-${randomUUID()}`; const token = `cyos_dir_${randomUUID()}`;
    await rpc("create_direction_token", [holderId, session, later(1), sha(token), U.stephen, rid()]);
    const p = await rpc("propose_god_act", [operation, JSON.stringify(codes), kind, subject, d, JSON.stringify(args), sha(token), session, holderId, rid()]);
    return rpc("approve_god_act", [p.act_id, p.statement_sha256, U.stephen, rid()]);
  };
  /** The runner of an agent account (ADR-019 point 4). The table comes with migration runners (T-RUN01-01). */
  const giveRunner = async (account: string) => {
    await q(`insert into public.runners (agent_account, name, created_by) values ($1, 'Runner', $2)`, [account, U.stephen]);
  };

  it("a person holder sees S's request in the inbox, marked as_holder, grants it for S; the grant names S and the holder; a second grant changes nothing", async () => {
    const r = await raiseAs("agent", "spending", { amount_usd: 6 }, projectB);
    const id = r.body.request.id;
    expect(r.body.request.granter).toBe(U.stephen);
    const before = await waiting(holder);
    const v = await inboxOf(holder);
    const item = (v.inbox as { id: string; as_holder: boolean }[]).find((x) => x.id === id);
    expect(item?.as_holder).toBe(true);
    expect((await inboxOf(U.stephen)).inbox.find((x: { id: string }) => x.id === id)?.as_holder).toBe(false);
    as(holder);
    try { expect((await res(one(get(`/api/v1/requests/${id}`), ctx({ requestId: id })))).status).toBe(200); } finally { as(U.stephen); }
    const g = await decide(grant, id, holder);
    expect([g.status, g.body.status, g.body.request.state]).toEqual([200, "granted", "granted"]);
    expect(g.body.request.grants).toMatchObject([{ decision: "granted", person: U.stephen, holder_id: holder }]);
    expect(await grantsFull(id)).toEqual([{ decision: "granted", person: U.stephen, holder_id: holder }]);
    expect(await waiting(holder)).toBe(before - 1);
    expect((await decide(grant, id, holder)).body.status).toBe("unchanged");
    expect(await grants(id)).toHaveLength(1);
    // the holder still reads the request it decided, as S's other grants read
    expect((await inboxOf(holder)).inbox.map((x: { id: string }) => x.id)).toContain(id);
  });
  it("a holder's decline is refused 403 not_request_granter: only the person that who_grants names declines; S's decline names S alone", async () => {
    const r = await raiseAs("agent", "tag_release", { tag: `v-${randomUUID().slice(0, 8)}` }, projectB);
    const id = r.body.request.id;
    expect(r.body.request.granter).toBe(U.stephen);
    const x = await decide(decline, id, holder);
    expect([x.status, x.body.reason, x.body.message]).toEqual([403, "agent:not_request_granter", `[agent:not_request_granter] ${AGENT_CODES.not_request_granter}`]);
    expect([await stateOf(id), (await grants(id)).length]).toEqual(["pending", 0]);
    expect((await decide(decline, id, U.stephen)).status).toBe(200);
    expect(await grantsFull(id)).toEqual([{ decision: "declined", person: U.stephen, holder_id: null }]);
  });
  it("a holder is no party of a request that another person grants, and of a GOD act request; a holder who is no longer current is no party", async () => {
    const r = await raiseAs("agent", "open_choice", { question: "Which?" }, projectB);   // approverB grants it
    for (const route of [grant, decline]) expect((await decide(route, r.body.request.id, holder)).status).toBe(404);
    expect((await inboxOf(holder)).inbox.map((x: { id: string }) => x.id)).not.toContain(r.body.request.id);
    const s = await raiseAs("agent", "spending", { amount_usd: 8 }, projectB);
    // the same request read as a GOD act request: the helper gives no owner, so no holder is its party
    expect((await q<{ o: string | null }>(`select request_holder_owner(jsonb_populate_record(r, '{"kind":"god_act"}'), $2, 'session') as o from approval_requests r where id = $1`,
      [s.body.request.id, holder]))[0].o).toBeNull();
    expect((await q<{ o: string | null }>(`select request_holder_owner(r, $2, 'session') as o from approval_requests r where id = $1`, [s.body.request.id, holder]))[0].o).toBe(U.stephen);
    await q(`update god_holders set effective_to = now(), revoked_by = $2 where user_id = $1 and effective_to is null`, [holder, U.stephen]);
    try {
      expect((await decide(grant, s.body.request.id, holder)).status).toBe(404);
      expect((await inboxOf(holder)).inbox.map((x: { id: string }) => x.id)).not.toContain(s.body.request.id);
    } finally {
      await rpc("grant_god", [holder, U.stephen, rid()]);
    }
  });
  it("an agent holder: the inbox shows S's request; the credential is refused approval_needs_session; a direct call is refused not_request_granter; a GOD act that names channel:approval_needs_session grants it for S", async () => {
    const holderAgent = await agentHolder("Holder agent");
    const r = await raiseAs("agent", "spending", { amount_usd: 9 }, projectB);
    const id = r.body.request.id;
    const shows = async (channel: string) => (await q<{ a: boolean }>(`select (requests_view($1, $3)->'inbox') @> jsonb_build_array(jsonb_build_object('id', $2::text, 'as_holder', true)) as a`, [holderAgent, id, channel]))[0].a;
    expect([await shows("agent"), await shows("paired")]).toEqual([true, false]);
    expect(await failure(q(`select grant_request($1, $2, $3, 'agent')`, [id, holderAgent, rid()]))).toBe("channel:approval_needs_session");
    expect(await failure(q(`select grant_request($1, $2, $3)`, [id, holderAgent, rid()]))).toBe("agent:not_request_granter");
    expect(await failure(act(holderAgent, "grant_request", ["agent:not_request_granter"], "approval_requests", id, {}))).toBe("core:input_shape");
    const a = await act(holderAgent, "grant_request", ["channel:approval_needs_session"], "approval_requests", id, {});
    expect(a).toMatchObject({ status: "applied", result: { status: "granted" } });
    expect(await grantsFull(id)).toEqual([{ decision: "granted", person: U.stephen, holder_id: holderAgent }]);
    // the decline by a GOD act stays refused: only the person who_grants names declines
    const d = await raiseAs("agent", "spending", { amount_usd: 10 }, projectB);
    expect(await failure(act(holderAgent, "decline_request", ["channel:approval_needs_session"], "approval_requests", d.body.request.id, {})))
      .toBe("agent:not_request_granter");
    expect([await stateOf(d.body.request.id), (await grants(d.body.request.id)).length]).toEqual(["pending", 0]);
  });
  it("an agent account that has a runner is refused runner_owner_act on the grant, also by a GOD act, and nothing is written (ADR-019 point 4)", async () => {
    const runnerAgent = await agentHolder("Runner agent");
    await giveRunner(runnerAgent);
    const r = await raiseAs("agent", "spending", { amount_usd: 11 }, projectB);
    const id = r.body.request.id;
    expect(await failure(q(`select grant_request($1, $2, $3)`, [id, runnerAgent, rid()]))).toBe("agent:runner_owner_act");
    expect(await failure(act(runnerAgent, "grant_request", ["channel:approval_needs_session", "agent:runner_owner_act"], "approval_requests", id, {})))
      .toBe("core:input_shape");   // agent:runner_owner_act is never set aside, so the proposal is refused (L-4 of the review of ea4d103c1)
    expect(await failure(act(runnerAgent, "grant_request", ["channel:approval_needs_session"], "approval_requests", id, {}))).toBe("agent:runner_owner_act");
    expect([await stateOf(id), (await grants(id)).length]).toEqual(["pending", 0]);
    expect((await q<{ n: number }>(`select count(*)::int as n from god_never_set_aside() where code = 'agent:runner_owner_act'`))[0].n).toBe(1);
  });
  it("a person holder records S's Gate 1 verdict and Gate 2 acceptance where S is the approver: each decision names S and the holder, and closes its request (ADR-019 point 3)", async () => {
    const { project, pkg } = await f.project(U.stephen, [memberB]);
    const reviewer = await f.person("Evidence reviewer S");
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, reviewer, U.stephen]);
    await f.designate(project, reviewer);
    const rev = await f.revision(pkg, memberB);
    const r1 = await raiseAs(memberB, "gate1", { revision: rev.id });
    expect(r1.body.request.granter).toBe(U.stephen);
    expect((await inboxOf(holder)).inbox.find((x: { id: string }) => x.id === r1.body.request.id)?.as_holder).toBe(true);
    // the screen: the holder is no member, reads it as itself and records S's verdict; S reads it as before
    const view = await rpc("revision_view", [rev.id, holder, "session"]);
    expect([view.is_approver, view.for_owner, view.reader_member]).toEqual([false, true, false]);
    expect(await rpc("revision_view", [rev.id, U.stephen, "session"])).toMatchObject({ is_approver: true, for_owner: false, reader_member: true });
    // a paired credential is never GOD (ADR-017 point 2): the holder who is no member does not read the screen
    await expect(rpc("revision_view", [rev.id, holder, "paired"])).rejects.toThrow(/C-06-membership/);
    const a = await f.approve(rev, holder);
    expect(a.status).toBe("approved");
    expect(await q(`select actor_id, holder_id from decisions where id = $1`, [a.decision_id])).toEqual([{ actor_id: U.stephen, holder_id: holder }]);
    expect(await stateOf(r1.body.request.id)).toBe("granted");
    const sub = await f.submit(pkg, rev, memberB);
    expect(await rpc("delivery_view", [sub.delivery, holder, "session"])).toMatchObject({ is_approver: false, for_owner: true, reader_member: false });
    await expect(rpc("delivery_view", [sub.delivery, holder, "paired"])).rejects.toThrow(/C-06-membership/);
    const r2 = await raiseAs(memberB, "acceptance", { submission: sub.id });
    expect(r2.body.request.granter).toBe(U.stephen);
    await f.assess(sub, reviewer);
    const g = await f.accept(sub, holder);
    expect(g.status).toBe("accepted");
    expect(await q(`select actor_id, holder_id from decisions where id = $1`, [g.decision_id])).toEqual([{ actor_id: U.stephen, holder_id: holder }]);
    expect(await stateOf(r2.body.request.id)).toBe("granted");
    // where S is not the approver, the holder is refused as before: the verdict is approverB's
    const other = await f.revision(await newPackage(), memberB);
    expect(await failure(f.approve(other, holder))).not.toBe("ran");
    expect(await f.count(`decisions where revision_id = $1`, [other.id])).toBe(0);
  });
  // the security review of 0185 (HIGH; migration 0190): the separation check runs for the holder as well as for S (C-11)
  it("a holder who has a part in the subject is refused C-11 as S, the screen shows the review condition not met, until another person reviews it", async () => {
    const { project, pkg } = await f.project(U.stephen, [memberB, holder]);
    const reviewer = await f.person("Evidence reviewer H");
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, reviewer, U.stephen]);
    await f.designate(project, reviewer);
    // Gate 1: the holder authored the revision; S did not, so S's own condition holds
    const rev = await f.revision(pkg, holder);
    expect((await rpc("revision_view", [rev.id, holder, "session"])).review_condition_met).toBe(false);
    expect((await rpc("revision_view", [rev.id, U.stephen, "session"])).review_condition_met).toBe(true);
    expect(await failure(f.approve(rev, holder))).toBe("C-11");
    expect(await f.count(`decisions where revision_id = $1`, [rev.id])).toBe(0);
    await f.review(rev, memberB);
    expect((await rpc("revision_view", [rev.id, holder, "session"])).review_condition_met).toBe(true);
    const a = await f.approve(rev, holder);
    expect(await q(`select actor_id, holder_id from decisions where id = $1`, [a.decision_id])).toEqual([{ actor_id: U.stephen, holder_id: holder }]);
    // Gate 2: the holder submitted the delivery version
    const sub = await f.submit(pkg, rev, holder);
    await f.assess(sub, reviewer);
    const met = async () => ((await rpc("delivery_view", [sub.delivery, holder, "session"])).submissions as { id: string; review_condition_met: boolean }[])
      .find((v) => v.id === sub.id)!.review_condition_met;
    expect(await met()).toBe(false);
    expect(await failure(f.accept(sub, holder))).toBe("C-11");
    expect(await f.count(`decisions where submission_id = $1`, [sub.id])).toBe(0);
    await f.deliveryReview(sub, memberB);
    expect(await met()).toBe(true);
    expect((await f.accept(sub, holder)).status).toBe("accepted");
  });
  // the review of ea4d103c1, L-3: one case for each part that 0190 reads, each refused C-11 alone
  it("each part of the holder alone is refused C-11 as S: a declared contribution, ready_by, a raised gate1 request; a submission declaration, a raised gate2 or acceptance request", async () => {
    const { project } = await f.project(U.stephen, [memberB, holder]);
    const reviewer = await f.person("Evidence reviewer L3");
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, reviewer, U.stephen]);
    await f.designate(project, reviewer);
    const pkg = async () => (await rpc("create_package", [project, `Package ${randomUUID()}`, U.stephen, rid()])).package_id as string;
    // Gate 1: memberB made each revision; the holder has one part in each
    const declared = await f.revision(await pkg(), memberB, { ready: false });
    await rpc("declare_contribution", [declared.id, holder, "authored", null, holder, rid()]);
    await rpc("mark_ready", [declared.id, declared.sha, memberB, rid()]);
    const ready = await f.revision(await pkg(), memberB, { ready: false });
    await rpc("mark_ready", [ready.id, ready.sha, holder, rid()]);
    const raised = await f.revision(await pkg(), memberB);
    expect((await raiseAs(holder, "gate1", { revision: raised.id })).status).toBe(200);
    for (const [what, rev] of [["declared", declared], ["ready_by", ready], ["gate1 raised", raised]] as const) {
      expect([what, await failure(f.approve(rev, holder))]).toEqual([what, "C-11"]);
      expect([what, await f.count(`decisions where revision_id = $1`, [rev.id])]).toEqual([what, 0]);
    }
    // Gate 2: S approved the revision; memberB submitted each delivery version; the holder has one part in each
    const p2 = await pkg();
    const rev = await f.revision(p2, memberB);
    expect((await f.approve(rev, U.stephen)).status).toBe("approved");
    const subDeclared = await f.submit(p2, rev, memberB, { declared: [memberB, holder] });
    const subGate2 = await f.submit(p2, rev, memberB);
    expect((await raiseAs(holder, "gate2", { submission: subGate2.id })).status).toBe(200);
    const subAcceptance = await f.submit(p2, rev, memberB);
    expect((await raiseAs(holder, "acceptance", { submission: subAcceptance.id })).status).toBe(200);
    for (const [what, sub] of [["declared", subDeclared], ["gate2 raised", subGate2], ["acceptance raised", subAcceptance]] as const) {
      await f.assess(sub, reviewer);
      expect([what, await failure(f.accept(sub, holder))]).toEqual([what, "C-11"]);
      expect([what, await f.count(`decisions where submission_id = $1`, [sub.id])]).toEqual([what, 0]);
    }
  });
  // the review of ea4d103c1, M-4: the own-grant rule holds for S when a holder grants for S
  it("a holder's grant for S of a request that S raised is refused 403 request_own_grant, and nothing is written", async () => {
    const first = await f.person("Approver at S's raise");
    const { project } = await f.project(first, [U.stephen, memberB]);
    const r = await raiseAs(U.stephen, "open_choice", { question: "Mine, later?" }, project);
    expect(r.status).toBe(200);
    const before = await waiting(holder);
    await rpc("appoint_approver", [project, U.stephen, U.stephen, rid()]);
    const id = r.body.request.id;
    expect((await q<{ g: string | null }>(`select who_grants($1) as g`, [id]))[0].g).toBe(U.stephen);
    // what the holder reads follows the guard (T-AGT01-04, AGT-4): the row stays in the inbox (REQ-INB-04), is not counted as waiting,
    // and is marked as one that the holder cannot grant
    expect((await inboxOf(holder)).inbox.find((y: { id: string }) => y.id === id)).toMatchObject({ state: "pending", as_holder: true, holder_may_grant: false });
    expect(await waiting(holder)).toBe(before);
    const x = await decide(grant, id, holder);
    // the holder did not raise it: the Detail says who raised it and for whom the holder grants (0196, the review of 2cb808ceb, L-2)
    expect([x.status, x.body.reason, x.body.message]).toEqual([403, "agent:request_own_grant", `[agent:request_own_grant] ${AGENT_CODES.request_own_grant}`
      + " Detail: the organization owner raised this request. The GOD holder grants it for the organization owner."]);
    expect([await stateOf(id), (await grants(id)).length]).toEqual(["pending", 0]);
    // the same case raised by another person: counted, grantable, and granted
    const other = await raiseAs(memberB, "open_choice", { question: "Theirs?" }, project);
    expect([other.status, other.body.request.granter]).toEqual([200, U.stephen]);
    expect(await waiting(holder)).toBe(before + 1);
    expect((await inboxOf(holder)).inbox.find((y: { id: string }) => y.id === other.body.request.id)).toMatchObject({ as_holder: true, holder_may_grant: true });
    expect((await inboxOf(U.stephen)).inbox.find((y: { id: string }) => y.id === other.body.request.id)).toMatchObject({ as_holder: false, holder_may_grant: false });
    expect((await decide(grant, other.body.request.id, holder)).body.status).toBe("granted");
  });
  it("a gate request that S raised and S now decides still waits for a holder: the holder records S's verdict on the gate's own screen (REQ-INB-04)", async () => {
    const first = await f.person("Approver at S's gate raise");
    const { project, pkg } = await f.project(first, [U.stephen, memberB]);
    const rev = await f.revision(pkg, memberB);
    const r = await raiseAs(U.stephen, "gate1", { revision: rev.id });
    expect(r.status).toBe(200);
    const before = await waiting(holder);
    await rpc("appoint_approver", [project, U.stephen, U.stephen, rid()]);
    const id = r.body.request.id;
    expect(await waiting(holder)).toBe(before + 1);
    expect((await inboxOf(holder)).inbox.find((y: { id: string }) => y.id === id)).toMatchObject({ as_holder: true, holder_may_grant: true });
    // the inbox grants no gate request: the refusal names the gate's own act, and nothing is written
    const x = await decide(grant, id, holder);
    expect([x.status, x.body.reason]).toEqual([422, "core:input_shape"]);
    expect([await stateOf(id), (await grants(id)).length]).toEqual(["pending", 0]);
    expect((await f.approve(rev, holder)).status).toBe("approved");
    expect(await stateOf(id)).toBe("granted");
  });
  it("an agent holder records S's Gate 1 verdict only by a GOD act that names channel:approval_needs_session; a runner's agent never (ADR-019 point 4)", async () => {
    const holderAgent = await agentHolder("Gate agent");
    const { pkg } = await f.project(U.stephen, [memberB]);
    const rev = await f.revision(pkg, memberB);
    expect(await failure(f.approve(rev, holderAgent))).not.toBe("ran");   // a direct call: no act, so no verdict for S
    expect(await f.count(`decisions where revision_id = $1`, [rev.id])).toBe(0);
    const a = await act(holderAgent, "gate1_approve", ["channel:approval_needs_session"], "package_revisions", rev.id, { p_subject_sha256: rev.sha, p_rationale: "the holder decides for S" });
    expect(a).toMatchObject({ status: "applied", result: { status: "approved" } });
    expect(await q(`select actor_id, holder_id from decisions where revision_id = $1`, [rev.id])).toEqual([{ actor_id: U.stephen, holder_id: holderAgent }]);
    const runnerAgent = await agentHolder("Gate runner agent");
    await giveRunner(runnerAgent);
    // another package: a revision that does not build on the approved one is out of date, and mark_ready refuses it (T-PILOT01-13)
    const rev2 = await f.revision((await f.project(U.stephen, [memberB])).pkg, memberB);
    expect(await failure(act(runnerAgent, "gate1_approve", ["channel:approval_needs_session"], "package_revisions", rev2.id, { p_subject_sha256: rev2.sha, p_rationale: "r" })))
      .toBe("agent:runner_owner_act");
    expect(await f.count(`decisions where revision_id = $1`, [rev2.id])).toBe(0);
  });
  it("member keys: an agent holder decides for S only by a GOD act that names core:not_owner and the session-only rule; a runner's agent never (REQ-KEY-02, AC-KEY-01)", async () => {
    const holderAgent = await agentHolder("Keys agent");
    const p = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64)) returning id`, [`c-${randomUUID()}`]))[0].id;
    const st = (await q<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`))[0].s;
    expect((await rpc("set_member_keys", [p, true, st, holderAgent, rid()])).reason).toBe("core:not_owner");
    expect(await failure(act(holderAgent, "set_member_keys", ["core:not_owner"], "profiles", p, { p_allowed: true, p_statement_sha256: st }))).toBe("core:input_shape");
    const a = await act(holderAgent, "set_member_keys", ["core:not_owner", "channel:approval_needs_session"], "profiles", p, { p_allowed: true, p_statement_sha256: st });
    expect(a).toMatchObject({ status: "applied", result: { status: "allowed" } });
    expect(await q(`select method, actor_id, holder_id from installation_decisions where profile_id = $1`, [p]))
      .toEqual([{ method: "member-keys-allowed", actor_id: U.stephen, holder_id: holderAgent }]);
    const runnerAgent = await agentHolder("Keys runner agent");
    await giveRunner(runnerAgent);
    expect(await failure(act(runnerAgent, "set_member_keys", ["core:not_owner", "channel:approval_needs_session"], "profiles", p, { p_allowed: false, p_statement_sha256: null })))
      .toBe("agent:runner_owner_act");
    expect(await f.count(`installation_decisions where profile_id = $1`, [p])).toBe(1);
  });
});
