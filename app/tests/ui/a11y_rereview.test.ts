// Re-review fixes of the accessibility pass (PR #350 agent re-review; T-QUAL01-06, AC-45, DEC-146), the parts that run without a
// browser: cancelling an AI request applies the job's re-read state before announcing, so the result settles with the Cancel button
// already gone and focus lands on the message, not on the body when the next poll removes the button (M-4); and a React submit event
// yields its submitter, never the form (L-6). Focus staying where the person moved during a slow action (L-8) is asserted in the J-04
// smoke against the real hook.
import { describe, it, expect } from "vitest";
import { triggerOf } from "@/ui/announce";
import { cancelRequest, nextJob } from "@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest";
import type { Resp } from "@/ui/outcomes";

describe("M-4: Cancel request re-reads the job before announcing", () => {
  it("applies the cancelled state first, then announces the result (one commit: the button is gone when focus is placed)", async () => {
    const log: string[] = [];
    const call = async (url: string): Promise<Resp> => {
      log.push(`call ${url.endsWith("/cancel") ? "cancel" : "job"}`);
      return url.endsWith("/cancel") ? { ok: true, status: 200, data: { status: "cancelled", job_id: "j1" } }
        : { ok: true, status: 200, data: { job_id: "j1", state: "cancelled", status: "cancelled", reason: null, failure: null, attempts: 1, availability: [] } };
    };
    await cancelRequest("j1", { call, setJob: (j) => log.push(`setJob ${j.state}`), markCancelled: () => log.push("markCancelled"), say: (m) => log.push(`say ${String(m)}`), fail: () => log.push("fail") });
    expect(log).toEqual(["call cancel", "call job", "setJob cancelled", "say Request cancelled."]);
  });
  it("a refused cancel (already finished) still applies the job's current state before the refusal", async () => {
    const log: string[] = [];
    const call = async (url: string): Promise<Resp> => url.endsWith("/cancel") ? { ok: false, status: 412, data: { error: "STALE", message: "the job already finished" } }
      : { ok: true, status: 200, data: { job_id: "j1", state: "completed", status: "completed", reason: null, failure: null, attempts: 1, availability: [] } };
    await cancelRequest("j1", { call, setJob: (j) => log.push(`setJob ${j.state}`), markCancelled: () => log.push("markCancelled"), say: () => log.push("say"), fail: () => log.push("fail") });
    expect(log).toEqual(["setJob completed", "fail"]);
  });
});

describe("L-9: the cancel succeeded but the re-read failed", () => {
  for (const reread of [null, { ok: false, status: 503, data: { error: "UNAVAILABLE" } }] as Resp[]) {
    it(`applies the cancel response itself before announcing (re-read ${reread ? `HTTP ${reread.status}` : "network failure"})`, async () => {
      const log: string[] = [];
      const call = async (url: string): Promise<Resp> => url.endsWith("/cancel") ? { ok: true, status: 200, data: { status: "cancelled", job_id: "j1" } } : reread;
      await cancelRequest("j1", { call, setJob: (j) => log.push(`setJob ${j.state}`), markCancelled: () => log.push("markCancelled"), say: () => log.push("say"), fail: () => log.push("fail") });
      expect(log).toEqual(["markCancelled", "say"]);
    });
  }
});

describe("L-10: a poll answered late never overwrites a final state of the same job", () => {
  const job = (state: string, id = "j1") => ({ job_id: id, state, status: state, reason: null, failure: null, attempts: 1, availability: [] }) as never as Parameters<typeof nextJob>[1];
  it("a non-final state read before the cancel, delivered after it, is ignored", () => {
    expect(nextJob(job("cancelled"), job("waiting")).state).toBe("cancelled");
    expect(nextJob(job("completed"), job("running")).state).toBe("completed");
  });
  it("otherwise the read is applied: the first read, a progression, another job", () => {
    expect(nextJob(null, job("waiting")).state).toBe("waiting");
    expect(nextJob(job("waiting"), job("running")).state).toBe("running");
    expect(nextJob(job("running"), job("cancelled")).state).toBe("cancelled");
    expect(nextJob(job("cancelled"), job("waiting", "j2")).job_id).toBe("j2");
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
