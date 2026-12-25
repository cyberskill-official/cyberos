// Re-review fixes of the accessibility pass (PR #350 agent re-review; T-QUAL01-06, AC-45, DEC-146), the parts that run without a
// browser: cancelling an AI request applies the job's re-read state before announcing, so the result settles with the Cancel button
// already gone and focus lands on the message, not on the body when the next poll removes the button (M-4); and a React submit event
// yields its submitter, never the form (L-6). Focus staying where the person moved during a slow action (L-8) is asserted in the J-04
// smoke against the real hook.
import { ENDED_RELOAD, refusal } from "@/ui/refusal";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { triggerOf } from "@/ui/announce";
import { asCancelled, cancelRequest, FollowedJob, nextJob, pollJob } from "@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest";
import type { Resp } from "@/ui/outcomes";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

// The job as the screen holds it, updated the way React applies a state updater: the tests run the same updaters the component
// passes to setJob (review L-12), so a handler that bypassed nextJob or skipped the cancelled patch fails here.
type Job = Parameters<typeof nextJob>[1];
const job = (state: string, o: Partial<Job> = {}, id = "j1") => ({ job_id: id, state, status: state, reason: null, failure: null, attempts: 1, availability: [], ...o }) as never as Job;
const screen = (initial: Job | null) => {
  let cur = initial; const log: string[] = [];
  return { log, get: () => cur, setJob: (u: (c: Job | null) => Job | null) => { cur = u(cur); log.push(`job ${cur?.state ?? "none"}`); },
    say: (m: unknown) => log.push(`say ${String(m)}`), fail: () => log.push("fail") };
};
const asleep = job("unavailable", { reason: "no paired workstation is connected; the request waits until it expires" });
const ok = (data: unknown): Resp => ({ ok: true, status: 200, data });

describe("M-4: Cancel request re-reads the job and applies it before announcing", () => {
  it("cancel, re-read, apply the cancelled state, then announce (the button is gone when focus is placed)", async () => {
    const s = screen(asleep); const calls: string[] = [];
    const call = async (url: string): Promise<Resp> => { calls.push(url.endsWith("/cancel") ? "cancel" : "job"); return url.endsWith("/cancel") ? ok({ status: "cancelled", job_id: "j1" }) : ok(job("cancelled")); };
    await cancelRequest("j1", { call, cancel: (id) => call(`/api/v1/inference/jobs/${id}/cancel`), ...s });
    expect(calls).toEqual(["cancel", "job"]);
    expect(s.log).toEqual(["job cancelled", "say Request cancelled."]);
  });
  it("a refused cancel (already finished) still applies the job's current state before the refusal", async () => {
    const s = screen(asleep);
    const call = async (url: string): Promise<Resp> => url.endsWith("/cancel") ? { ok: false, status: 412, data: { error: "STALE", message: "the job already finished" } } : ok(job("completed"));
    await cancelRequest("j1", { call, cancel: (id) => call(`/api/v1/inference/jobs/${id}/cancel`), ...s });
    expect(s.log).toEqual(["job completed", "fail"]);
  });
  it("the session ended: the refusal asks for a reload and names no button, because the next poll removes the button", async () => {
    const ended = { ok: false, status: 401, data: { error: "UNAUTHENTICATED", message: "session ended; sign in again" } }; const said: unknown[] = [];
    await cancelRequest("j1", { call: async () => ended, cancel: async () => ended, ...screen(asleep), fail: (m) => { said.push(m); } });
    expect(said).toEqual([refusal(ended, "Not cancelled: ", "", { ended: ENDED_RELOAD })]);
  });
});

describe("L-9 and L-11: the cancel succeeded but the re-read failed — the cancel response itself is applied", () => {
  for (const reread of [null, { ok: false, status: 503, data: { error: "UNAVAILABLE" } }] as Resp[]) {
    it(`cancelled before the announcement, without the earlier reason (re-read ${reread ? `HTTP ${reread.status}` : "network failure"})`, async () => {
      const s = screen(asleep);
      const call = async (url: string): Promise<Resp> => (url.endsWith("/cancel") ? ok({ status: "cancelled", job_id: "j1" }) : reread);
      await cancelRequest("j1", { call, cancel: (id) => call(`/api/v1/inference/jobs/${id}/cancel`), ...s });
      expect(s.log).toEqual(["job cancelled", "say Request cancelled."]);
      expect(s.get()).toMatchObject({ state: "cancelled", status: "cancelled", reason: null, failure: null });
    });
  }
  it("asCancelled: the server's view of a cancelled job (no reason, no failure); nothing when no job is shown", () => {
    expect(asCancelled(job("failed", { reason: "x", failure: { reason: "r", detail: "d" } }))).toMatchObject({ state: "cancelled", status: "cancelled", reason: null, failure: null });
    expect(asCancelled(null)).toBeNull();
  });
});

describe("L-10: a read answered late never overwrites a final state of the same job", () => {
  it("nextJob: a non-final read is ignored after a final one; otherwise the read is applied", () => {
    expect(nextJob(job("cancelled"), job("waiting")).state).toBe("cancelled");
    expect(nextJob(job("completed"), job("running")).state).toBe("completed");
    expect(nextJob(null, job("waiting")).state).toBe("waiting");
    expect(nextJob(job("waiting"), job("running")).state).toBe("running");
    expect(nextJob(job("running"), job("cancelled")).state).toBe("cancelled");
    expect(nextJob(job("cancelled"), job("waiting", {}, "j2")).job_id).toBe("j2");
  });
  it("the poll: a waiting read delivered after the cancel was applied leaves the job cancelled", async () => {
    const s = screen(job("cancelled"));
    const again = await pollJob("j1", { call: async () => ok(job("waiting")), setJob: s.setJob });
    expect(s.get()?.state).toBe("cancelled");
    expect(again).toBe(true);   // the read was not final: one more poll, which reads the final state and stops (N-12)
  });
  it("the poll: a final read stops polling; a failed read keeps polling and changes nothing", async () => {
    const s = screen(asleep);
    expect(await pollJob("j1", { call: async () => null, setJob: s.setJob })).toBe(true);
    expect(s.get()).toBe(asleep);
    expect(await pollJob("j1", { call: async () => ok(job("completed")), setJob: s.setJob })).toBe(false);
    expect(s.get()?.state).toBe("completed");
  });
  // REC-AUDIT-005 db-discovery-ai-3#1: a failed poll meant "poll again" forever, the screen still saying "Waiting" with no sign it
  // lost contact; a refused read (the session or the membership ended) is final, and a read with no answer is said to be retried
  it("the poll: a refused read (4xx) is final, the job is no longer shown and the refusal is passed on; contact is not claimed", async () => {
    for (const status of [401, 403, 404]) {
      const s = screen(asleep); const lost: Resp[] = []; const contact: boolean[] = [];
      const r: Resp = { ok: false, status, data: { error: "x" } };
      expect(await pollJob("j1", { call: async () => r, setJob: s.setJob, lost: (x) => lost.push(x), contact: (a) => contact.push(a) })).toBe(false);
      expect(s.get()).toBeNull(); expect(lost).toEqual([r]); expect(contact).toEqual([]);
    }
  });
  it("the poll: no answer or a server error keeps polling, says contact was lost, and an answered read says it is back", async () => {
    for (const r of [null, { ok: false, status: 0, data: null }, { ok: false, status: 503, data: { error: "UNAVAILABLE" } }] as Resp[]) {
      const s = screen(asleep); const lost: Resp[] = []; const contact: boolean[] = [];
      const d = { setJob: s.setJob, lost: (x: Resp) => lost.push(x), contact: (a: boolean) => contact.push(a) };
      expect(await pollJob("j1", { call: async () => r, ...d })).toBe(true);
      expect(s.get()).toBe(asleep); expect(lost).toEqual([]);
      await pollJob("j1", { call: async () => ok(job("running")), ...d });
      expect(contact).toEqual([false, true]);
    }
  });
  it("the screen shows what the polls say in the job's own status region", () => {
    expect(renderToStaticMarkup(createElement(FollowedJob, { job: asleep, note: "Lost contact with the server; still trying to follow the AI request." })))
      .toMatch(/^<div role="status"><p>.*<\/p><div>Lost contact with the server; still trying to follow the AI request\.<\/div><\/div>$/);
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]", "ContextAndRequest.tsx"), "utf8");
    expect(src).toMatch(/lost: \(r\) => \{ if \(!stop\) setPollNote\(refusal\(r, "Lost track of the AI request: ", "", \{ ended: ENDED_RELOAD \}\)\); \}/);
    expect(src).toMatch(/<FollowedJob job=\{job\} mine=\{followed\?\.mine \?\? true\} note=\{pollNote\} \/>/);
  });
  it("the cancel's re-read goes through the same rule: a stale waiting re-read after a cancelled poll does not undo it", async () => {
    const s = screen(job("cancelled"));
    const call = async (url: string) => (url.endsWith("/cancel") ? ok({ status: "cancelled", job_id: "j1" }) : ok(job("waiting")));
    await cancelRequest("j1", { call, cancel: (id) => call(`/api/v1/inference/jobs/${id}/cancel`), ...s });
    expect(s.get()?.state).toBe("cancelled");
  });
});

describe("L-6: a React submit event yields the button that submitted, not the form", () => {
  const body = { name: "body" };
  const button = { name: "submit button", tagName: "BUTTON" };
  const form = { name: "form", tagName: "FORM", closest: () => null };
  it("nativeEvent.submitter before currentTarget", () => {
    expect(triggerOf({ type: "submit", nativeEvent: { submitter: button }, currentTarget: form, target: form }, body, body)).toBe(button);
  });
  it("a form as currentTarget is never the trigger: the focused element instead, else nothing", () => {
    const focused = { name: "focused input" };
    expect(triggerOf({ type: "submit", nativeEvent: {}, currentTarget: form, target: form }, focused, body)).toBe(focused);
    expect(triggerOf({ type: "submit", nativeEvent: {}, currentTarget: form, target: form }, body, body)).toBeNull();
  });
});
