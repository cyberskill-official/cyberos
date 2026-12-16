// T-RUN01-01 deciding evidence, the work item (plan §6 rows RUN-01, the API part, and 91, the runner's part; spec SPEC v0.23 §31
// REQ-RUN-01, REQ-RUN-07, AC-RUN-01, AC-91; ADR-019 point 4; DEC-248). S or the project's approver makes a work item for an agent
// account that is a current member of the project. A runner claims only the work items of its own agent account on a project
// where that account is a current member, under a lease it renews. A held item whose lease ended reads queued again and another
// claim takes it; the runner that lost it is refused `agent:lease_lost`. The work item's states equal agents.ts's.
// Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, beforeEach } from "vitest";
import { randomUUID } from "node:crypto";
import { vi } from "vitest";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { WORK_ITEM_HELD_STATES, WORK_ITEM_REPORT_STATES, WORK_ITEM_STATES } from "@/domain/agents";
vi.mock("@/db/server", () => serverMock());
import { GET as list, POST as create } from "@/app/api/v1/work-items/route";
import { GET as one } from "@/app/api/v1/work-items/[workItemId]/route";
import { POST as report } from "@/app/api/v1/work-items/[workItemId]/report/route";
import { POST as stopItem } from "@/app/api/v1/work-items/[workItemId]/stop/route";
import { POST as claim } from "@/app/api/v1/runners/me/claim/route";
import { POST as heartbeat } from "@/app/api/v1/runners/me/heartbeat/route";

const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const send = (method: string, url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const bearer = (credential: string) => ({ authorization: `Bearer ${credential}` });
const f = teamFixtures(() => state.db!);

type Agent = { id: string; credential: string };
let approver: string; let member: string; let outsider: string; let project: string; let otherProject: string; let profile: string;

async function newAgent(name: string, projects: string[]): Promise<Agent> {
  const credential = newCredential();
  const r = await rpc("register_service_identity", [name, U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, randomUUID(), "session"]);
  for (const p of projects) await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [p, r.identity_id, U.stephen]);
  await rpc("set_runner", [r.identity_id, `Runner of ${name}`, profile, 100, 1000, true, U.stephen, rid(), "session"]);
  return { id: r.identity_id, credential };
}
async function asAgent<T>(call: () => Promise<T>): Promise<T> {
  as(null);
  try { return await call(); } finally { as(U.stephen); }
}
async function asPerson<T>(who: string, call: () => Promise<T>): Promise<T> {
  as(who);
  try { return await call(); } finally { as(U.stephen); }
}
const item = (agent: string, o: Record<string, unknown> = {}) => ({ projectId: project, agentAccount: agent, repository: "example-org/example-repo",
  baseBranch: "main", taskRef: "T-EX-01", instructions: "Do the work.", light: false, requestId: randomUUID(), ...o });
const createAs = (who: string, body: Record<string, unknown>) => asPerson(who, () => res(create(send("POST", "/api/v1/work-items", body))));
const claimAs = (a: Agent) => asAgent(() => res(claim(send("POST", "/api/v1/runners/me/claim", { requestId: randomUUID() }, bearer(a.credential)))));
const reportAs = (a: Agent, id: string, state: string, progress: string | null = null) =>
  asAgent(() => res(report(send("POST", `/api/v1/work-items/${id}/report`, { state, progress, requestId: randomUUID() }, bearer(a.credential)), ctx({ workItemId: id }))));
const stored = async (id: string) => (await q<{ s: string; d: string }>(`select state as s, work_item_state(w) as d from work_items w where id = $1`, [id]))[0];

beforeAll(async () => {
  await boot();
  approver = await f.person("Work approver"); member = await f.person("Work member"); outsider = await f.person("Work outsider");
  ({ project } = await f.project(approver, [member]));
  ({ project: otherProject } = await f.project(await f.person("Other approver"), []));
  profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`, [`work-${randomUUID()}`]))[0].id;
}, 120_000);
beforeEach(async () => { await q(`update org_policy set cap_usd = 100000 where id = 1`); });

describe("the declaration equals the database (plan §6 row 91, the runner's part; DEC-248 clause 1)", () => {
  it("the work item's states are agents.ts's six; the held and reported states are among them", async () => {
    const def = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'work_items_state_check'`))[0].d;
    expect([...def.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1])).toEqual([...WORK_ITEM_STATES]);
    const held = (await q<{ d: string }>(`select pg_get_constraintdef(oid) as d from pg_constraint where conname = 'work_items_held'`))[0].d;
    expect([...held.matchAll(/'([a-z_]+)'::text/g)].map((m) => m[1])).toEqual([...WORK_ITEM_HELD_STATES]);
    for (const s of WORK_ITEM_REPORT_STATES) expect(WORK_ITEM_STATES).toContain(s);
  });
});

describe("who makes a work item (REQ-RUN-07)", () => {
  it("S and the project's approver make one for an agent account that is a member; it is queued", async () => {
    const a = await newAgent("Made agent", [project]);
    for (const who of [U.stephen, approver]) {
      const r = await createAs(who, item(a.id));
      expect([r.status, r.body.status, r.body.work_item.state, r.body.work_item.created_by]).toEqual([200, "created", "queued", who]);
    }
  });
  it("a member who is not the approver is refused agent:not_runner_manager; a person not of the project gets 404", async () => {
    const a = await newAgent("Refused agent", [project]);
    const byMember = await createAs(member, item(a.id));
    expect([byMember.status, byMember.body.reason]).toEqual([403, "agent:not_runner_manager"]);
    expect((await createAs(outsider, item(a.id))).status).toBe(404);
  });
  it("an agent account that is not a member of the project, a person, or a field of the wrong shape is refused 422", async () => {
    const a = await newAgent("Outside agent", [otherProject]);
    for (const body of [item(a.id), item(member), item(a.id, { projectId: project, agentAccount: a.id, taskRef: "" }),
      item(a.id, { instructions: "x".repeat(16001) }), item(a.id, { repository: " " })]) {
      const r = await createAs(U.stephen, body);
      expect(r.status).toBe(422);
    }
    expect((await createAs(U.stephen, { ...item(a.id), light: "no" })).status).toBe(422);
  });
  it("the agent account itself, by its credential, is refused: it makes no work item", async () => {
    const a = await newAgent("Self agent", [project]);
    const r = await asAgent(() => res(create(send("POST", "/api/v1/work-items", item(a.id), bearer(a.credential)))));
    expect([r.status, r.body.reason]).toEqual([403, "agent:not_runner_manager"]);   // a member of the project, but neither S nor its approver
  });
});

describe("the claim takes only its own agent account's work on its projects (plan §6 row RUN-01; AC-RUN-01)", () => {
  it("a runner is refused another agent account's work item and one on a project its account is not a member of", async () => {
    const a = await newAgent("Own agent", [project]); const b = await newAgent("Neighbour agent", [project]);
    await createAs(U.stephen, item(b.id));                         // another agent account's work
    const away = await createAs(U.stephen, item(a.id));
    await q(`update memberships set effective_to = now() where project_id = $1 and user_id = $2`, [project, a.id]);
    expect((await claimAs(a)).body.status).toBe("none");           // its own item, but no longer on a project where it is a member
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, a.id, U.stephen]);
    const c = await claimAs(a);
    expect([c.body.status, c.body.work_item.id, c.body.work_item.state]).toEqual(["claimed", away.body.work_item.id, "claimed"]);
    expect((await claimAs(a)).body.status).toBe("none");           // b's item stays b's
  });
  it("the claim takes the oldest queued item first, under a 15-minute lease", async () => {
    const a = await newAgent("Order agent", [project]);
    const first = (await createAs(U.stephen, item(a.id, { light: true }))).body.work_item.id;
    await createAs(U.stephen, item(a.id, { light: true }));
    const c = await claimAs(a);
    expect(c.body.work_item.id).toBe(first);
    const minutes = (new Date(c.body.work_item.lease_until).getTime() - Date.now()) / 60000;
    expect(minutes).toBeGreaterThan(14); expect(minutes).toBeLessThanOrEqual(15);
  });
});

describe("the lease and the reports (REQ-RUN-07)", () => {
  it("the runner reports working, waiting on a request and done; done ends the lease", async () => {
    const a = await newAgent("Report agent", [project]);
    const id = (await createAs(U.stephen, item(a.id))).body.work_item.id;
    await claimAs(a);
    for (const s of ["working", "waiting_on_request", "working", "done"]) {
      const r = await reportAs(a, id, s, `now ${s}`);
      expect([s, r.status, r.body.work_item.state, r.body.work_item.progress]).toEqual([s, 200, s, `now ${s}`]);
    }
    expect((await reportAs(a, id, "working")).body.reason).toBe("agent:lease_lost");
    expect((await reportAs(a, id, "claimed")).status).toBe(422);
  });
  it("a held item whose lease ended reads queued; another claim takes it, and the runner that lost it is refused agent:lease_lost", async () => {
    const a = await newAgent("Lease agent", [project]);
    const id = (await createAs(U.stephen, item(a.id))).body.work_item.id;
    await claimAs(a);
    await reportAs(a, id, "working");
    await q(`update work_items set lease_until = now() - interval '1 second' where id = $1`, [id]);
    expect(await stored(id)).toEqual({ s: "working", d: "queued" });
    expect((await reportAs(a, id, "done")).body.reason).toBe("agent:lease_lost");
    expect((await claimAs(a)).body.work_item.id).toBe(id);         // the claim takes it again, under a new lease
    expect((await reportAs(a, id, "done")).status).toBe(200);
  });
  it("a heartbeat renews the lease of each item the runner holds", async () => {
    const a = await newAgent("Renew agent", [project]);
    const id = (await createAs(U.stephen, item(a.id))).body.work_item.id;
    await claimAs(a);
    await q(`update work_items set lease_until = now() + interval '1 minute' where id = $1`, [id]);
    await asAgent(() => res(heartbeat(send("POST", "/api/v1/runners/me/heartbeat", { requestId: randomUUID() }, bearer(a.credential)))));
    const until = (await q<{ m: number }>(`select extract(epoch from lease_until - now()) / 60 as m from work_items where id = $1`, [id]))[0].m;
    expect(Number(until)).toBeGreaterThan(14);
  });
  it("the approver stops a work item; the runner loses it; a stopped item stays stopped", async () => {
    const a = await newAgent("Stopped agent", [project]);
    const id = (await createAs(U.stephen, item(a.id))).body.work_item.id;
    await claimAs(a);
    const byMember = await asPerson(member, () => res(stopItem(send("POST", `/api/v1/work-items/${id}/stop`, { requestId: randomUUID() }), ctx({ workItemId: id }))));
    expect(byMember.status).toBe(404);
    const s = await asPerson(approver, () => res(stopItem(send("POST", `/api/v1/work-items/${id}/stop`, { requestId: randomUUID() }), ctx({ workItemId: id }))));
    expect([s.status, s.body.status, s.body.work_item.state, s.body.work_item.claimed_by]).toEqual([200, "stopped", "stopped", null]);
    expect((await reportAs(a, id, "working")).body.reason).toBe("agent:lease_lost");
    expect((await claimAs(a)).body.status).toBe("none");
    const again = await res(stopItem(send("POST", `/api/v1/work-items/${id}/stop`, { requestId: randomUUID() }), ctx({ workItemId: id })));
    expect(again.body.status).toBe("unchanged");
  });
  it("another agent account's runner gets 404 for the item; a runner whose stop switch is set is refused agent:runner_stopped", async () => {
    const a = await newAgent("Holder agent", [project]); const b = await newAgent("Stranger agent", [project]);
    const id = (await createAs(U.stephen, item(a.id))).body.work_item.id;
    await claimAs(a);
    expect((await reportAs(b, id, "working")).status).toBe(404);
    await rpc("set_runner_stop", [(await q<{ id: string }>(`select id from runners where agent_account = $1`, [a.id]))[0].id, U.stephen, rid()]);
    const r = await reportAs(a, id, "working");
    expect([r.status, r.body.reason]).toEqual([403, "agent:runner_stopped"]);
  });
});

describe("the reads (REQ-RUN-05, REQ-RUN-07)", () => {
  it("S and the approver read the project's work items; the agent account reads its own; a member and an outsider read none", async () => {
    const a = await newAgent("Listed agent", [project]); const b = await newAgent("Unlisted agent", [project]);
    const ida = (await createAs(U.stephen, item(a.id))).body.work_item.id;
    const idb = (await createAs(U.stephen, item(b.id))).body.work_item.id;
    const ids = (r: { body: { work_items: { id: string }[] } }) => r.body.work_items.map((w) => w.id);
    const url = `http://test.local/api/v1/work-items?projectId=${project}`;
    expect(ids(await res(list(new Request(url))))).toEqual(expect.arrayContaining([ida, idb]));
    expect(ids(await asPerson(approver, () => res(list(new Request(url)))))).toEqual(expect.arrayContaining([ida, idb]));
    expect(await asPerson(member, () => res(list(new Request(url))))).toMatchObject({ status: 200, body: { work_items: [] } });
    expect(await asPerson(outsider, () => res(list(new Request(url))))).toMatchObject({ status: 200, body: { work_items: [] } });
    const own = await asAgent(() => res(list(new Request(url, { headers: bearer(a.credential) }))));
    expect(ids(own)).toEqual([ida]);
    expect((await asPerson(member, () => res(one(new Request(`http://test.local/api/v1/work-items/${ida}`), ctx({ workItemId: ida }))))).status).toBe(404);
    expect((await asAgent(() => res(one(new Request(`http://test.local/api/v1/work-items/${idb}`, { headers: bearer(a.credential) }), ctx({ workItemId: idb }))))).status).toBe(404);
    const mine = await asAgent(() => res(one(new Request(`http://test.local/api/v1/work-items/${ida}`, { headers: bearer(a.credential) }), ctx({ workItemId: ida }))));
    expect([mine.status, mine.body.id, mine.body.state]).toEqual([200, ida, "queued"]);
  });
});

describe("state audit of 598bb4c6f: the reported states and the refusal agent:lease_lost (L-2, L-3)", () => {
  it("report_work_item takes each state of WORK_ITEM_REPORT_STATES and refuses each other work item state", async () => {
    for (const st of WORK_ITEM_STATES) {
      const a = await newAgent(`States agent ${st}`, [project]);
      const id = (await createAs(U.stephen, item(a.id))).body.work_item.id;
      await claimAs(a);
      const r = await reportAs(a, id, st);
      const takes = (WORK_ITEM_REPORT_STATES as readonly string[]).includes(st);
      expect([st, r.status]).toEqual([st, takes ? 200 : 422]);
    }
  });
  it("agent:lease_lost names the work item's state and whether the agent account is a current member", async () => {
    const a = await newAgent("Lost agent", [project]);
    const stoppedId = (await createAs(U.stephen, item(a.id))).body.work_item.id;
    await claimAs(a);
    await rpc("stop_work_item", [stoppedId, U.stephen, rid()]);
    const byStop = await reportAs(a, stoppedId, "working");
    expect([byStop.status, byStop.body.reason, byStop.body.work_item_state, byStop.body.current_member]).toEqual([409, "agent:lease_lost", "stopped", true]);
    const lapsedId = (await createAs(U.stephen, item(a.id))).body.work_item.id;
    await claimAs(a);
    await q(`update work_items set lease_until = now() - interval '1 second' where id = $1`, [lapsedId]);
    const byLease = await reportAs(a, lapsedId, "working");
    expect([byLease.body.reason, byLease.body.work_item_state, byLease.body.current_member]).toEqual(["agent:lease_lost", "queued", true]);
  });
});
