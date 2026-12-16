// T-RUN01-02 deciding evidence, the screens (plan §6 row RUN-01, the screens; spec REQ-RUN-03 to REQ-RUN-05, REQ-RUN-07, AC-RUN-01,
// AC-91; ADR-019 point 4). The runner screen shows each runner's state as the server gave it, its refusal, when it was last heard
// from, its current work and its spending against its caps. A runner not heard from for 15 minutes shows so. The stop switch is
// offered to each person who manages the runner; only S clears it and sets a runner and its caps, with the confirmation of the
// provider's limit when a profile is named. S and a project's approver make work items and stop them. The words of each state are
// keyed by agents.ts.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { RunnerList, RunnerSet, WorkItemForm, WorkItemList, doneWords, runnerBody, runnerFormFor, spendingLines, workItemBody } from "@/app/runners/RunnerList";
import { RUNNER_STATE_WORDS, RUNNER_STEP_WORDS, WORK_ITEM_STATE_WORDS, refusalWords, runnerStateWordsOf, runnerStepOf, usd, workItemWordsOf } from "@/app/runners/words";
import { MERGE_STEPS } from "../../cli/runner_merge.mjs";
import { AGENT_CODES, RUNNER_REFUSALS, RUNNER_SILENT_MINUTES, RUNNER_STATES, WORK_ITEM_STATES, type RunnerState } from "@/domain/agents";
import type { Runner, WorkItem } from "@/app/api/v1/runners/_runners";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const runner = (state: RunnerState, o: Partial<Runner> = {}): Runner => ({
  id: `r-${state}`, agent_account: `a-${state}`, agent_account_name: "Build agent", name: `Runner ${state}`, profile_id: "p1",
  profile_name: "Local model", profile_enabled: true, daily_cap_usd: 10, monthly_cap_usd: 100, profile_limit_confirmed_at: "2026-12-14T08:00:00Z",
  stop_set_at: null, stop_set_by: null, last_seen_at: "2026-12-14T09:00:00Z", heard_from: state !== "not_heard_from", state, refusal: null, write_refusal: null, write_refusals: [],
  spending: { day: "2026-12-14", month: "2026-12", day_usd: 2.5, month_usd: 40, day_allowance_usd: 0, month_allowance_usd: 0, daily_cap_usd: 10, monthly_cap_usd: 100 }, caps_reached: { day: false, month: false },
  current_work: [], refused_spend: { month_count: 0, month_usd: 0, last_at: null }, ...o });
const work = (state: WorkItem["state"], o: Partial<WorkItem> = {}): WorkItem => ({
  id: `w-${state}`, project_id: "p1", agent_account: "a1", agent_account_name: "Build agent", repository: "example-org/example-repo", base_branch: "main",
  task_ref: `T-EX-${state}`, instructions: "Do the work.", light: false, state, claimed_by: null, lease_until: null, progress: null, created_by: "s1",
  created_at: "2026-12-14T08:00:00Z", updated_at: "2026-12-14T08:00:00Z", closed_by: null, ...o });
const projects = [{ id: "p1", name: "Example project", agent_accounts: [{ id: "a1", name: "Build agent" }] }];
const html = (el: ReactElement) => renderToStaticMarkup(el);
const item = (h: string, attr: string, value: string) => {
  const start = h.indexOf(`<li ${attr}="${value}"`);
  if (start < 0) return "";
  const next = h.indexOf(`<li ${attr}=`, start + 1);
  return h.slice(start, next < 0 ? undefined : next);
};

describe("the words are keyed by agents.ts (AC-91)", () => {
  it("every runner state and work item state has its words, and no other key; each refusal has its agents.ts sentence", () => {
    expect(Object.keys(RUNNER_STATE_WORDS)).toEqual([...RUNNER_STATES]);
    expect(Object.keys(WORK_ITEM_STATE_WORDS)).toEqual([...WORK_ITEM_STATES]);
    for (const c of RUNNER_REFUSALS) expect(refusalWords(`agent:${c}`)).toBe(AGENT_CODES[c]);
    expect(refusalWords(null)).toBeNull();
  });
});

describe("each runner: its state, its work and its spending against its caps (REQ-RUN-05)", () => {
  it("shows the server's state for each of the four states, and a runner not heard from for 15 minutes says so", () => {
    const h = html(createElement(RunnerList, { runners: RUNNER_STATES.map((s) => runner(s)), owner: false }));
    for (const s of RUNNER_STATES) expect(item(h, "data-runner-state", s)).toContain(RUNNER_STATE_WORDS[s]);
    expect(item(h, "data-runner-state", "not_heard_from")).toContain(`Not heard from for ${RUNNER_SILENT_MINUTES} minutes or more`);
  });
  it("shows the refusal's sentence, the current work and the spending against the caps and the granted allowances", () => {
    const r = runner("paused_at_cap", { refusal: "agent:runner_cap_reached", write_refusal: "agent:runner_cap_reached",
      current_work: [{ id: "w1", project_id: "p1", task_ref: "T-EX-01", state: "working", light: false, lease_until: "2026-12-14T09:10:00Z" }],
      spending: { day: "2026-12-14", month: "2026-12", day_usd: 12, month_usd: 40, day_allowance_usd: 5, month_allowance_usd: 0, daily_cap_usd: 10, monthly_cap_usd: 100 } });
    const h = html(createElement(RunnerList, { runners: [r], owner: false }));
    expect(h).toContain(AGENT_CODES.runner_cap_reached);
    expect(h).toContain("T-EX-01");
    expect(spendingLines(r)).toEqual(["Today (2026-12-14, UTC): $12.00 of the cap $10.00 and $5.00 granted",
      "This month (2026-12, UTC): $40.00 of the cap $100.00"]);
    expect(spendingLines(runner("paused_at_cap", { spending: { ...r.spending, daily_cap_usd: null } }))[0]).toContain("no cap set");
    expect(usd(null)).toBe("not set");
  });
  it("shows the refused spending reports of the month, so the owner sees them (security review of T-RUN01-01)", () => {
    const r = runner("paused_at_cap", { refused_spend: { month_count: 2, month_usd: 100009, last_at: "2026-12-14T09:05:00Z" } });
    const lines = spendingLines(r);
    expect(lines).toHaveLength(3);
    expect(lines[2]).toMatch(/^Refused this month: 2 spending reports for \$100009\.00, the last .+\. They do not count against the caps or the shared budget\.$/);
    expect(html(createElement(RunnerList, { runners: [r], owner: true }))).toContain("Refused this month: 2 spending reports");
    expect(spendingLines(runner("working"))).toHaveLength(2);
  });
  it("the form keeps the profile and the caps of the runner it changes; S removes a profile only by choosing None (review of 64814ecab, M6)", () => {
    const r = runner("working", { agent_account: "a1", profile_id: "p1", daily_cap_usd: 10, monthly_cap_usd: 100 });
    expect(runnerFormFor(r)).toEqual({ profile: "p1", daily: "10", monthly: "100" });
    expect(runnerFormFor(undefined)).toEqual({ profile: "", daily: "", monthly: "" });
    const h = html(createElement(RunnerSet, { accounts: [{ id: "a1", name: "Build agent" }], runners: [r],
      profiles: [{ id: "p1", name: "Local model", enabled: true }] }));
    expect(h).toMatch(/<option value="p1" selected="">Local model<\/option>/);
    expect(h).toContain('value="10"'); expect(h).toContain('value="100"');
    expect(h).toContain('<option value="">None</option>');
  });
  it("paused_at_cap follows the write refusal: set, the runner may not claim or write; null, it may not claim only (reviews of 8ed0ce58e M-4, ee5acfc74 M-1)", () => {
    for (const refusal of ["agent:runner_cap_reached", "agent:runner_budget_reached"] as const)
      expect(runnerStateWordsOf(runner("paused_at_cap", { refusal, write_refusal: refusal })), refusal).toBe("Paused: it may not claim work, and it writes only its spending reports and spending requests");
    for (const refusal of ["agent:runner_caps_unset", "agent:runner_profile_not_enabled"] as const)
      expect(runnerStateWordsOf(runner("paused_at_cap", { refusal })), refusal).toBe("Paused: it may not claim work now");
    // two refusals: the claim refusal comes first, but the write refusal holds too, and the list says why the writes stop
    // (reviews of ee5acfc74 M-1, 352b5ca75 L-1)
    for (const write of ["agent:runner_cap_reached", "agent:runner_budget_reached"] as const) {
      const two = runner("paused_at_cap", { refusal: "agent:runner_profile_not_enabled", write_refusal: write });
      expect(runnerStateWordsOf(two), write).toBe("Paused: it may not claim work, and it writes only its spending reports and spending requests");
      const h = html(createElement(RunnerList, { runners: [two], owner: true }));
      expect(h, write).toContain(`data-runner-write-refusal="${write}"`);
      // the server render escapes an apostrophe of the sentence
      expect(h, write).toContain(`Writes: ${refusalWords(write)!.replaceAll("'", "&#x27;")}`);
    }
    // one refusal that is also the write refusal: no second line
    expect(html(createElement(RunnerList, { runners: [runner("paused_at_cap", { refusal: "agent:runner_cap_reached", write_refusal: "agent:runner_cap_reached" })], owner: true })))
      .not.toContain("data-runner-write-refusal");
    expect(runnerStateWordsOf(runner("working"))).toBe("Working");
    expect(html(createElement(RunnerList, { runners: [runner("paused_at_cap", { refusal: "agent:runner_profile_not_enabled" })], owner: true })))
      .toContain("Paused: it may not claim work now");
  });
  it("an empty list says so", () => {
    expect(html(createElement(RunnerList, { runners: [], owner: true }))).toContain("No runner is set");
  });
});

describe("the stop switch and S's caps (REQ-RUN-03, REQ-RUN-04, REQ-RUN-07; REQ-CH-06)", () => {
  it("a manager sets the stop switch; only S is offered the clear", () => {
    const stopped = runner("stopped", { stop_set_at: "2026-12-14T09:05:00Z", stop_set_by: "u1", refusal: "agent:runner_stopped" });
    const approver = html(createElement(RunnerList, { runners: [runner("working"), stopped], owner: false }));
    expect(item(approver, "data-runner-state", "working")).toContain("Set the stop switch");
    expect(item(approver, "data-runner-state", "stopped")).not.toContain("Clear the stop switch");
    expect(item(approver, "data-runner-state", "stopped")).toContain("Only the organization owner clears it.");
    const owner = html(createElement(RunnerList, { runners: [stopped], owner: true }));
    expect(owner).toContain("Clear the stop switch");
    expect(owner).not.toContain("Set the stop switch");
  });
  it("S's form sends both caps and the profile with the confirmation; no profile sends null", () => {
    const h = html(createElement(RunnerSet, { accounts: [{ id: "a1", name: "Build agent" }], profiles: [{ id: "p1", name: "Local model", enabled: true },
      { id: "p2", name: "Cloud model", enabled: false }], runners: [] }));
    expect(h).toContain("Daily cap in USD");
    expect(h).toContain("Monthly cap in USD");
    expect(h).toContain("Cloud model (not enabled)");
    expect(h).toContain("Set the runner");
    expect(runnerBody({ agentAccount: "a1", name: " R ", profileId: "p1", daily: "5", monthly: "50", confirmed: true }))
      .toEqual({ agentAccount: "a1", name: "R", profileId: "p1", dailyCapUsd: 5, monthlyCapUsd: 50, providerLimitConfirmed: true });
    expect(runnerBody({ agentAccount: "a1", name: "R", profileId: "", daily: "5", monthly: "50", confirmed: false }).profileId).toBeNull();
    // S registers an agent account on the Organization screen (REQ-GOD-02); the first use of the term links to help (REQ-DAY-08)
    const none = html(createElement(RunnerSet, { accounts: [], profiles: [], runners: [] }));
    expect(none).toContain("No agent account is registered. Register one on the ");
    expect(none).toMatch(/<a [^>]*href="\/help#term-organization"[^>]*>Organization<\/a> screen first\./);
  });
  it("the message reads the server's answer: unchanged gives the state now (DEC-248 clause 4)", () => {
    const answer = (data: unknown) => ({ ok: true, status: 200, data });
    expect(doneWords(answer({ status: "stopped", runner: { state: "stopped" } }), "Set.")).toBe("Set.");
    expect(doneWords(answer({ status: "unchanged", runner: { state: "stopped" } }), "Set.")).toBe(`Nothing changed. It is now: ${RUNNER_STATE_WORDS.stopped}.`);
    expect(doneWords(answer({ status: "unchanged", work_item: { state: "done" } }), "Stopped.")).toBe("Nothing changed. It is now: Done.");
  });
});

describe("work items (REQ-RUN-07)", () => {
  it("the form offers the projects and their agent accounts and sends the fields trimmed", () => {
    const h = html(createElement(WorkItemForm, { projects }));
    expect(h).toContain("Example project");
    expect(h).toContain("Build agent");
    expect(h).toContain("Make the work item");
    expect(workItemBody({ projectId: "p1", agentAccount: "a1", repository: " org/repo ", baseBranch: " main ", taskRef: " T-1 ", instructions: " Do it. ", light: true }))
      .toEqual({ projectId: "p1", agentAccount: "a1", repository: "org/repo", baseBranch: "main", taskRef: "T-1", instructions: "Do it.", light: true });
    expect(html(createElement(WorkItemForm, { projects: [{ id: "p2", name: "Empty", agent_accounts: [] }] }))).toContain("No agent account is a member of this project.");
  });
  it("each work item shows the server's state; one that is not done or stopped offers the stop", () => {
    const h = html(createElement(WorkItemList, { items: WORK_ITEM_STATES.map((s) => work(s)), projects }));
    for (const s of WORK_ITEM_STATES) expect(item(h, "data-work-item-state", s)).toContain(WORK_ITEM_STATE_WORDS[s]);
    for (const s of ["queued", "claimed", "working", "waiting_on_request"] as const) expect(item(h, "data-work-item-state", s)).toContain("Stop this work item");
    for (const s of ["done", "stopped"] as const) expect(item(h, "data-work-item-state", s)).not.toContain("Stop this work item");
    expect(html(createElement(WorkItemList, { items: [], projects }))).toContain("No work item that you see.");
  });
});

describe("the runner's step beside the work item's state (state audit M-2 of 598bb4c6f)", () => {
  it("each step that the runner reports to a work item has its words, and no other key", () => {
    const reported = Object.entries(MERGE_STEPS).filter(([, v]) => v.via !== "exit" && v.via !== "log").map(([k]) => k).sort();
    expect(Object.keys(RUNNER_STEP_WORDS).sort()).toEqual(reported);
  });
  it("a done item says which ending it had; a progress with no runner step shows the state only", () => {
    expect(workItemWordsOf({ state: "done", progress: "[runner:review_findings] The review session found findings." })).toBe("Done: the review found findings");
    expect(workItemWordsOf({ state: "done", progress: "[runner:merged] The pull request is merged." })).toBe("Done: the pull request is merged");
    expect(workItemWordsOf({ state: "working", progress: "[agent] the work is committed" })).toBe("Working");
    expect(workItemWordsOf({ state: "done", progress: "[runner:not_a_step] x" })).toBe("Done");
    expect(runnerStepOf(null)).toBeNull();
    const h = html(createElement(WorkItemList, { items: [work("done", { progress: "[runner:agent_stopped] (agent:runner_stopped)" })], projects }));
    expect(item(h, "data-work-item-state", "done")).toContain("Done: the runner stopped the coding agent, and its work is not sent");
  });
});
