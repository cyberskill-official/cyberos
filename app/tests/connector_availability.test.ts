// T-AIPORT01-04 deciding evidence, server side (migration 0030; architecture §7 "Failure"; spec REQ-AI-09, REQ-AI-10, §13
// "AI unavailable … or device asleep", AC-27; plan §4.9 rule 3): sleep and disconnect are recorded as availability events;
// a result computed under an earlier claim is rejected; the job is never offered to another member's device; the GUI view states
// "unavailable" with its reason while no paired workstation is connected; manual work continues; cancel; one request in flight.
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";

type Json = Record<string, unknown>;
let db: Db; let project: string; let draft: string; let profile: string; let TOK: string; let OTHER: string;
const rpc = async (fn: string, args: unknown[]) => { const ph = args.map((_, i) => `$${i + 1}`).join(","); return (await db.query<{ r: Json }>(`select ${fn}(${ph}) as r`, args)).rows[0].r; };
const h = (s: string) => createHash("sha256").update(s).digest("hex");
const T1 = { assurance: { tier: "T1" } };
const newConv = async () => (await rpc("start_conversation", [project, draft, "c", U.demo, randomUUID()])).conversation_id as string;
const queue = async (conv?: string) => (await rpc("create_inference_request", [conv ?? await newConv(), profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).job_id as string;
const claim = (tok = TOK) => rpc("connector_claim", [tok]);
const result = (job: string, claimId: unknown, intent = "x") => rpc("connector_result", [TOK, job, claimId, JSON.stringify({ proposal: { intent }, observed: T1 }), randomUUID()]);
const view = (job: string, actor = U.demo) => rpc("inference_job_view", [job, actor]);
const lapse = (job: string) => db.query(`update inference_jobs set lease_until = now() - interval '1 second' where id = $1`, [job]);
const seen = (tok: string, ago: string) => db.query(`update devices set last_seen_at = now() - $2::interval where token_hash = $1`, [tok, ago]);
/** Ends each job in flight, as the cancellation does. */
const clearAll = () => db.query(`update inference_jobs set status = 'cancelled', cancelled_at = now(), lease_until = null, claim_id = null where status in ('queued', 'claimed')`);
const row = async (job: string) => (await db.query<{ status: string; attempts: number; availability: Json[]; claim_id: string | null }>(`select status, attempts, availability, claim_id from inference_jobs where id = $1`, [job])).rows[0];

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  draft = (await rpc("create_draft", [project, "D", U.demo, randomUUID()])).draft_id as string;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, randomUUID()]);
  profile = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ('lm', 'lmstudio', 'local', 'm', true, 'T1') returning id`)).rows[0].id;
  await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, profile, U.stephen]);
});

describe("the GUI view before any workstation is paired", () => {
  it("states 'unavailable' because nothing is paired; manual work stays available and the draft saves", async () => {
    const job = await queue();
    expect(await view(job)).toMatchObject({ status: "queued", state: "unavailable", reason: "no workstation is paired for the requester", manual_work_available: true, workstation: { paired_devices: 0, connected: false } });
    expect((await rpc("save_draft", [project, draft, 1, JSON.stringify({ intent: "manual v2" }), U.demo, randomUUID()])).status).toBe("saved");
    expect((await rpc("cancel_inference_job", [job, U.demo, randomUUID()])).status).toBe("cancelled");
    TOK = h("device-availability"); OTHER = h("outsider-device");
    await rpc("pair_device", [(await rpc("create_pairing_code", [U.demo, randomUUID()])).code, "Demo's Mac", TOK]);
    await db.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3) on conflict do nothing`, [project, U.outsider, U.stephen]);
    await rpc("pair_device", [(await rpc("create_pairing_code", [U.outsider, randomUUID()])).code, "Another member's Mac", OTHER]);
  });
});

describe("sleep, disconnect, unload (REQ-AI-10)", () => {
  it("a device that stops renewing (asleep) loses the job back to the queue with a recorded availability event; the view says unavailable while it is away", async () => {
    const job = await queue(); const c1 = await claim(); expect(c1).toMatchObject({ status: "claimed", job_id: job, attempt: 1 }); expect(c1.claim_id).toMatch(/^[0-9a-f-]{36}$/);
    expect((await view(job)).state).toBe("running");
    await lapse(job); await seen(TOK, "10 minutes");
    expect(await view(job)).toMatchObject({ status: "queued", state: "unavailable", attempts: 1, workstation: { paired_devices: 1, connected: false } });
    expect(String((await view(job)).reason)).toMatch(/asleep, offline or connector stopped.*never sent elsewhere/);
    const r = await row(job); expect(r.claim_id).toBeNull();
    expect(r.availability).toHaveLength(1); expect(r.availability[0]).toMatchObject({ event: "lease_lapsed" });
    expect(String(r.availability[0].detail)).toMatch(/asleep, disconnected, runtime unloaded or stopped/);
  });
  it("never rerouted: another member's connected device is offered nothing while the requester's device is away", async () => {
    expect((await claim(OTHER)).status).toBe("none");
  });
  it("on waking the device claims again (attempt 2); the result it computed under the earlier claim is stale; the new one is stored once", async () => {
    const job = (await db.query<{ id: string }>(`select id from inference_jobs where status = 'queued' order by created_at desc limit 1`)).rows[0].id;
    const old = (await row(job)).availability.length;
    const c2 = await claim(); expect(c2).toMatchObject({ job_id: job, attempt: 2 });
    const stale = (await db.query<{ claim_id: string }>(`select $1::uuid as claim_id`, [randomUUID()])).rows[0].claim_id;
    await expect(result(job, stale, "computed before sleeping")).rejects.toThrow(/result from an earlier claim/);
    await expect(rpc("connector_renew", [TOK, job, stale])).rejects.toThrow(/lease not held/);
    await expect(rpc("connector_fail", [TOK, job, stale, "runtime_unavailable", "", randomUUID()])).rejects.toThrow(/earlier claim/);
    await expect(result(job, null)).rejects.toThrow(/earlier claim/);
    expect((await rpc("connector_renew", [TOK, job, c2.claim_id])).status).toBe("renewed");
    expect((await result(job, c2.claim_id, "after waking")).status).toBe("stored");
    expect((await db.query<{ n: number }>(`select count(*)::int as n from proposals p join inference_jobs j on j.conversation_id = p.conversation_id where j.id = $1`, [job])).rows[0].n).toBe(1);
    expect(await view(job)).toMatchObject({ state: "completed", attempts: 2 }); expect((await row(job)).availability).toHaveLength(old);
  });
  it("the runtime stopped or unloaded: the connector reports runtime_unavailable; the job ends failed with that reason and nothing proposed", async () => {
    const job = await queue(); const c = await claim();
    await rpc("connector_fail", [TOK, job, c.claim_id, "runtime_unavailable", "runtime unreachable: connect ECONNREFUSED 127.0.0.1:1234", randomUUID()]);
    expect(await view(job)).toMatchObject({ status: "failed", state: "failed", reason: "runtime_unavailable", proposal_id: null });
  });
  it("expiry while waiting and while running are recorded; the reservation is released; the view says expired", async () => {
    const waiting = await queue();
    await db.query(`update inference_jobs set expires_at = now() - interval '1 second' where id = $1`, [waiting]);
    expect(await view(waiting)).toMatchObject({ status: "expired", state: "expired", reason: "no result before the job expired" });
    expect((await row(waiting)).availability.at(-1)).toMatchObject({ event: "expired_waiting" });
    expect((await db.query<{ status: string }>(`select status from allowance_reservations where job_id = $1`, [waiting])).rows.every((r) => r.status === "released")).toBe(true);
    const running = await queue(); await claim();
    await db.query(`update inference_jobs set expires_at = now() - interval '1 second' where id = $1`, [running]);
    expect((await view(running)).status).toBe("expired"); expect((await row(running)).availability.at(-1)).toMatchObject({ event: "expired_running" });
    // the end has its time, as each other end (state audit L-7)
    for (const j of [waiting, running]) expect((await db.query(`select 1 from inference_jobs where id = $1 and completed_at >= expires_at`, [j])).rows, j).toHaveLength(1);
  });
});

describe("the GUI view", () => {
  it("waiting while the requester's workstation has called in within 45 s; not found for a non-member", async () => {
    const job = await queue(); await seen(TOK, "5 seconds");
    expect(await view(job)).toMatchObject({ state: "waiting", reason: null, workstation: { connected: true } });
    await expect(view(job, U.pending)).rejects.toThrow(/ERR_NOT_FOUND/);
    await rpc("cancel_inference_job", [job, U.demo, randomUUID()]);
  });
});

describe("cancel and one request in flight (REQ-AI-09, REQ-AI-10)", () => {
  it("a second request on the same conversation is refused while one waits; allowed after cancel", async () => {
    const conv = await newConv(); const job = await queue(conv);
    await expect(queue(conv)).rejects.toThrow(/already waiting or running/);
    await expect(rpc("cancel_inference_job", [job, U.stephen, randomUUID()])).rejects.toThrow(/only the requester/);
    await expect(rpc("cancel_inference_job", [job, U.pending, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    const k = randomUUID(); const c = await rpc("cancel_inference_job", [job, U.demo, k]);
    expect(c).toEqual({ status: "cancelled", job_id: job, was: "queued" }); expect(await rpc("cancel_inference_job", [job, U.demo, k])).toEqual(c);
    await expect(rpc("cancel_inference_job", [job, U.demo, randomUUID()])).rejects.toThrow(/already cancelled/);
    const again = await queue(conv); expect((await view(again)).state).not.toBe("cancelled");
    await rpc("cancel_inference_job", [again, U.demo, randomUUID()]);
  });
  it("cancelling a running job takes the lease away: renew and result are refused, nothing is proposed", async () => {
    const job = await queue(); const c = await claim();
    expect((await rpc("cancel_inference_job", [job, U.demo, randomUUID()])).was).toBe("claimed");
    await expect(rpc("connector_renew", [TOK, job, c.claim_id])).rejects.toThrow(/lease not held/);
    await expect(result(job, c.claim_id)).rejects.toThrow(/job not held/);
    expect(await view(job)).toMatchObject({ state: "cancelled", proposal_id: null });
  });
  it("a claimed job past its deadline no longer blocks its conversation: a new request queues at once and is the one claimed next (REC-AUDIT-005 H9)", async () => {
    const conv = await newConv(); const dead = await queue(conv);
    expect((await claim()).job_id).toBe(dead);   // claimed; then the workstation sleeps past the job's deadline and nothing polls
    await db.query(`update inference_jobs set expires_at = now() - interval '1 second', lease_until = now() - interval '1 second' where id = $1`, [dead]);
    const next = await queue(conv);              // before 0102: refused "already waiting or running" until an unrelated poll swept the dead job
    expect(await claim()).toMatchObject({ status: "claimed", job_id: next });
    expect((await view(dead)).status).toBe("expired");
    await rpc("cancel_inference_job", [next, U.demo, randomUUID()]);
  });
  it("a refused request (AI paused) never blocks the conversation", async () => {
    const conv = await newConv();
    await rpc("set_ai_pause", [project, true, "x", U.stephen, randomUUID()]);
    expect((await rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).status).toBe("refused");
    await rpc("set_ai_pause", [project, false, null, U.stephen, randomUUID()]);
    expect((await rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).status).toBe("queued");
  });
  // REC-AUDIT-005 db-gates-2#5 (0109; spec.md:247 "with reason"): the refusal carries the pause reason in force when it was refused,
  // so a page opened before the pause shows that reason, not the settings it read at load (or "no reason given")
  it("a refusal for a pause carries the pause's reason; any other answer carries none", async () => {
    const conv = await newConv();
    await rpc("set_ai_pause", [project, true, "budget review", U.stephen, randomUUID()]);
    try {
      expect(await rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).toMatchObject({ status: "refused", reason: "sdd:ai_paused", paused_reason: "budget review" });
    } finally { await rpc("set_ai_pause", [project, false, null, U.stephen, randomUUID()]); }
    const q = await rpc("create_inference_request", [conv, profile, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()]);
    expect(q).toMatchObject({ status: "queued", paused_reason: null }); expect(q).toHaveProperty("paused_reason");
    await rpc("cancel_inference_job", [q.job_id, U.demo, randomUUID()]);
  });
});

// REQ-AI-13, AC-57 (plan §6 row 57; T-STATE01-03, DEC-251): the conditions a request met when it was created (AI not paused, its
// profile enabled and selected for the project) are read again at hand-out and at the result. A pause, a disable or a deselection
// ends the affected queued requests refused in the same change; a result for a request already handed out is answered refused with
// the reason code, stores nothing, ends the request refused and releases its reservation; a failure report for it is accepted.
describe("a pause reaches requests under way (REQ-AI-13, AC-57)", () => {
  let TOK3: string;
  const reservation = async (job: string) => (await db.query<{ status: string }>(`select status from allowance_reservations where job_id = $1`, [job])).rows.map((r) => r.status);
  const ended = async (job: string) => (await db.query<{ status: string; refusal_reason: string | null; result_proposal_id: string | null; proposals: number }>(
    `select j.status, j.refusal_reason, j.result_proposal_id, (select count(*)::int from proposals p where p.conversation_id = j.conversation_id) as proposals
       from inference_jobs j where j.id = $1`, [job])).rows[0];
  const queueWith = async (p: string) => (await rpc("create_inference_request", [await newConv(), p, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).job_id as string;
  const fail = (tok: string, job: string, claimId: unknown) => rpc("connector_fail", [tok, job, claimId, "runtime_error", "stopped", randomUUID()]);
  /** A synthetic catalog entry S can enable again through set_profile_enabled (it has an evaluation record), selected for the project. */
  const freshProfile = async () => {
    const p = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, evaluation_sha256) values ($1, 'lmstudio', 'local', 'm', true, 'T1', repeat('a', 64)) returning id`, [`syn-${randomUUID()}`])).rows[0].id;
    await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, p, U.stephen]);
    return p;
  };

  // each case starts with AI resumed and nothing in flight, so one failing case does not decide the next
  afterEach(async () => { await rpc("set_ai_pause", [project, false, null, U.stephen, randomUUID()]); await clearAll(); });
  beforeAll(async () => {
    await clearAll();   // earlier tests' leftovers
    TOK3 = h("device-availability-2");
    await rpc("pair_device", [(await rpc("create_pairing_code", [U.demo, randomUUID()])).code, "Demo's second Mac", TOK3]);
  });

  it("pausing ends queued requests refused (paused) and none is handed out; a result for one handed out before is refused, stores nothing and releases its reservation; a failure report is accepted; after resume they stay ended and a new request is claimed", async () => {
    const a = await queue(); const ca = await claim(); expect(ca.job_id).toBe(a);
    const b = await queue(); const cb = await claim(TOK3); expect(cb.job_id).toBe(b);
    const c = await queue();
    await rpc("set_ai_pause", [project, true, "budget review", U.stephen, randomUUID()]);
    expect(await ended(c)).toMatchObject({ status: "refused", refusal_reason: "paused" });                 // in the same change
    expect(await reservation(c)).toEqual(["released"]);
    expect(await view(c)).toMatchObject({ status: "refused", state: "refused", reason: "paused" });   // the view shows the stored reason
    const key = randomUUID();
    const r = await rpc("connector_result", [TOK, a, ca.claim_id, JSON.stringify({ proposal: { intent: "x" }, observed: T1 }), key]);
    expect(r).toEqual({ status: "refused", job_id: a, reason: "sdd:ai_paused", proposed: false });
    expect(await rpc("connector_result", [TOK, a, ca.claim_id, JSON.stringify({ proposal: { intent: "x" }, observed: T1 }), key])).toEqual(r);   // replayed, not re-run
    expect(await ended(a)).toEqual({ status: "refused", refusal_reason: "paused", result_proposal_id: null, proposals: 0 });
    expect((await db.query(`select completed_at from inference_jobs where id = $1 and completed_at is not null`, [a])).rows).toHaveLength(1);   // ended now, as connector_fail does
    expect(await reservation(a)).toEqual(["released"]);
    expect(await fail(TOK3, b, cb.claim_id)).toMatchObject({ status: "failed", job_id: b });
    expect((await row(b)).status).toBe("failed");
    expect((await claim()).status).toBe("none"); expect((await claim(TOK3)).status).toBe("none");
    await rpc("set_ai_pause", [project, false, null, U.stephen, randomUUID()]);
    expect((await ended(a)).status).toBe("refused"); expect((await ended(c)).status).toBe("refused"); expect((await row(b)).status).toBe("failed");
    const d = await queue(); expect(await claim()).toMatchObject({ status: "claimed", job_id: d });
    await rpc("cancel_inference_job", [d, U.demo, randomUUID()]);
  });

  it.each([
    ["disabled in the catalog", (p: string) => rpc("set_profile_enabled", [p, false, null, U.stephen, randomUUID()]),
      async (p: string) => rpc("set_profile_enabled", [p, true, (await rpc("profile_catalog_view", [U.stephen])).conditions_sha256, U.stephen, randomUUID()])],
    ["deselected for the project", (p: string) => rpc("select_project_profile", [project, p, false, false, U.stephen, randomUUID()]),
      (p: string) => rpc("select_project_profile", [project, p, true, false, U.stephen, randomUUID()])],
  ])("a profile %s: its queued requests end refused (profile_unavailable), a result is refused, a failure report is accepted, other profiles' requests proceed; selecting it again revives nothing", async (_what, takeAway, giveBack) => {
    const p = await freshProfile();
    const a = await queueWith(p); const ca = await claim(); expect(ca.job_id).toBe(a);
    const b = await queueWith(p); const cb = await claim(TOK3); expect(cb.job_id).toBe(b);
    const c = await queueWith(p); const other = await queue();
    await takeAway(p);
    expect(await ended(c)).toMatchObject({ status: "refused", refusal_reason: "profile_unavailable" });
    expect(await reservation(c)).toEqual(["released"]);
    expect((await row(other)).status).toBe("queued");                                                     // another profile's request is untouched
    expect(await result(a, ca.claim_id)).toEqual({ status: "refused", job_id: a, reason: "sdd:profile_unavailable", proposed: false });
    expect(await ended(a)).toEqual({ status: "refused", refusal_reason: "profile_unavailable", result_proposal_id: null, proposals: 0 });
    expect(await reservation(a)).toEqual(["released"]);
    expect(await fail(TOK3, b, cb.claim_id)).toMatchObject({ status: "failed" });
    expect(await claim()).toMatchObject({ status: "claimed", job_id: other });
    await rpc("cancel_inference_job", [other, U.demo, randomUUID()]);
    await giveBack(p);
    expect((await ended(a)).status).toBe("refused"); expect((await ended(c)).status).toBe("refused");
    const d = await queueWith(p); expect(await claim()).toMatchObject({ status: "claimed", job_id: d });
    await rpc("cancel_inference_job", [d, U.demo, randomUUID()]);
  });

  it("a queued request that no longer meets the conditions however that came about (a direct write) is never handed out: the hand-out ends it refused and takes the next", async () => {
    const p = await freshProfile();
    const stale = await queueWith(p); const next = await queue();
    await db.query(`delete from project_profiles where profile_id = $1`, [p]);                             // not through select_project_profile
    expect((await row(stale)).status).toBe("queued");
    expect(await claim()).toMatchObject({ status: "claimed", job_id: next });
    expect(await ended(stale)).toMatchObject({ status: "refused", refusal_reason: "profile_unavailable" });
    expect(await reservation(stale)).toEqual(["released"]);
    await rpc("cancel_inference_job", [next, U.demo, randomUUID()]);
  });
});

// db-discovery-ai-2 #5 (0219): last, so that its window and its job touch no other case
describe("the reason during a maintenance window", () => {
  it("during a maintenance window the unavailable reason names the recovery, not a missing workstation (db-discovery-ai-2 #5, 0219)", async () => {
    const job = await queue();
    // the claim is refused during the window, so the requester's workstations go unseen
    await db.query(`update devices set last_seen_at = now() - interval '1 hour' where user_id = $1`, [U.demo]);
    await rpc("set_maintenance", [true, "restore drill", U.stephen, randomUUID()]);
    try {
      expect(await view(job)).toMatchObject({ status: "queued", state: "unavailable", reason: "recovery in progress; the request waits and is never sent elsewhere" });
    } finally { await rpc("set_maintenance", [false, null, U.stephen, randomUUID()]); }
    expect((await view(job)).reason).not.toBe("recovery in progress; the request waits and is never sent elsewhere");
    await rpc("cancel_inference_job", [job, U.demo, randomUUID()]);
  });
  it("during a window a job whose time ended shows as it does after the window, and nothing is written (state audit L-5)", async () => {
    await clearAll();
    const p = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'lmstudio', 'local', 'm', true, 'T1') returning id`, [`gone-${randomUUID()}`])).rows[0].id;
    await db.query(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, p, U.stephen]);
    const jobs: Record<string, string> = {};
    for (const k of ["lapsed", "expired running", "expired waiting", "running"]) jobs[k] = await queue();
    jobs.deselected = (await rpc("create_inference_request", [await newConv(), p, "discovery.propose", "gen-draft-v1", U.demo, randomUUID()])).job_id as string;
    await db.query(`delete from project_profiles where profile_id = $1`, [p]);
    const claimed = `status = 'claimed', claim_id = gen_random_uuid(), attempts = 1`;
    await db.query(`update inference_jobs set ${claimed}, lease_until = now() - interval '5 minutes' where id = $1`, [jobs.lapsed]);
    await db.query(`update inference_jobs set ${claimed}, lease_until = now() - interval '3 minutes', expires_at = now() - interval '2 minutes' where id = $1`, [jobs["expired running"]]);
    await db.query(`update inference_jobs set expires_at = now() - interval '2 minutes' where id = $1`, [jobs["expired waiting"]]);
    await db.query(`update inference_jobs set ${claimed}, lease_until = now() + interval '5 minutes' where id = $1`, [jobs.running]);
    const shown = async () => Object.fromEntries(await Promise.all(Object.entries(jobs).map(async ([k, id]) => {
      const { status, state, held_by, waiting_for } = await view(id); return [k, { status, state, held_by, waiting_for }]; })));
    const stored = async () => (await db.query(`select id, status, lease_until, refusal_reason, availability from inference_jobs where id = any($1) order by id`, [Object.values(jobs)])).rows;
    await db.query(`update devices set last_seen_at = now() - interval '1 hour' where user_id = $1`, [U.demo]);
    const before = await stored();
    await rpc("set_maintenance", [true, "restore drill", U.stephen, randomUUID()]);
    let window; try { window = await shown(); expect(await stored()).toEqual(before); expect((await view(jobs.deselected)).reason).toBe("profile_unavailable"); }
    finally { await rpc("set_maintenance", [false, null, U.stephen, randomUUID()]); }
    expect(window).toEqual({
      lapsed: { status: "queued", state: "unavailable", held_by: null, waiting_for: "workstation" },
      "expired running": { status: "expired", state: "expired", held_by: null, waiting_for: null },
      "expired waiting": { status: "expired", state: "expired", held_by: null, waiting_for: null },
      running: { status: "claimed", state: "running", held_by: "server", waiting_for: null },
      deselected: { status: "refused", state: "refused", held_by: null, waiting_for: null },
    });
    expect(await shown()).toEqual(window);
    await clearAll();
  });
});
