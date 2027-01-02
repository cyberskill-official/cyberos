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
import { AUTO_MERGE_AT_STOP_WORDS, REQUIRED_CHECK_DANGEROUS_MARK, REQUIRED_CHECK_DANGEROUS_WORDS, RUNNER_STATE_WORDS, RUNNER_STEP_WORDS, WORK_ITEM_STATE_WORDS, refusalWords, runnerStateWordsOf, runnerStepOf, usd, workItemWordsOf } from "@/app/runners/words";
import { CHECK_FAILED_AUTO_MERGE_TEXT, CHECK_FAILED_DANGEROUS_TEXT, MERGE_STEPS } from "../../cli/runner_merge.mjs";
import { AGENT_CODES, RUNNER_REFUSALS, RUNNER_SILENT_MINUTES, RUNNER_STATES, WORK_ITEM_STATES, type RunnerState } from "@/domain/agents";
import type { Runner, WorkItem } from "@/app/api/v1/runners/_runners";
import { OWNER_ACCESS_ENDED_WAITS } from "@/ui/ownerAccessEnded";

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
    const h = html(createElement(RunnerSet, { states: { sdd: "on" }, accounts: [{ id: "a1", name: "Build agent" }], runners: [r],
      profiles: [{ id: "p1", name: "Local model", enabled: true }] }));
    expect(h).toMatch(/<option value="p1" selected="">Local model<\/option>/);
    expect(h).toContain('value="10"'); expect(h).toContain('value="100"');
    expect(h).toContain('<option value="">None</option>');
  });
  it("paused_at_cap follows the write refusal: set, the runner may not claim or write; null, it may not claim only (reviews of 8ed0ce58e M-4, ee5acfc74 M-1)", () => {
    for (const refusal of ["agent:runner_cap_reached", "agent:runner_budget_reached"] as const)
      expect(runnerStateWordsOf(runner("paused_at_cap", { refusal, write_refusal: refusal })), refusal).toBe("Paused: it may not claim work, and it writes only its heartbeat, its spending reports and its spending requests");
    for (const refusal of ["agent:runner_caps_unset", "agent:runner_profile_not_enabled"] as const)
      expect(runnerStateWordsOf(runner("paused_at_cap", { refusal })), refusal).toBe("Paused: it may not claim work now");
    // two refusals: the claim refusal comes first, but the write refusal holds too, and the list says why the writes stop
    // (reviews of ee5acfc74 M-1, 352b5ca75 L-1)
    for (const write of ["agent:runner_cap_reached", "agent:runner_budget_reached"] as const) {
      const two = runner("paused_at_cap", { refusal: "agent:runner_profile_not_enabled", write_refusal: write });
      expect(runnerStateWordsOf(two), write).toBe("Paused: it may not claim work, and it writes only its heartbeat, its spending reports and its spending requests");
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
    const h = html(createElement(RunnerSet, { states: { sdd: "on" }, accounts: [{ id: "a1", name: "Build agent" }], profiles: [{ id: "p1", name: "Local model", enabled: true },
      { id: "p2", name: "Cloud model", enabled: false }], runners: [] }));
    expect(h).toContain("Daily cap in USD");
    expect(h).toContain("Monthly cap in USD");
    expect(h).toContain("Cloud model (not enabled)");
    expect(h).toContain("Set the runner");
    expect(runnerBody({ agentAccount: "a1", name: " R ", profileId: "p1", daily: "5", monthly: "50", confirmed: true }))
      .toEqual({ agentAccount: "a1", name: "R", profileId: "p1", dailyCapUsd: 5, monthlyCapUsd: 50, providerLimitConfirmed: true });
    expect(runnerBody({ agentAccount: "a1", name: "R", profileId: "", daily: "5", monthly: "50", confirmed: false }).profileId).toBeNull();
    // S registers an agent account on the Organization screen (REQ-GOD-02); the first use of the term links to help (REQ-DAY-08)
    const none = html(createElement(RunnerSet, { states: { sdd: "on" }, accounts: [], profiles: [], runners: [] }));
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

describe("revision v0.33 (DEC-531, DEC-532): not heard from beside a pause or a stop, and the words of a request's end", () => {
  it("a runner paused at a cap or stopped also shows not heard from when the server's heard_from is false; a working runner does not", () => {
    const words = RUNNER_STATE_WORDS.not_heard_from;
    const silent = [runner("paused_at_cap", { refusal: "agent:runner_cap_reached", write_refusal: "agent:runner_cap_reached", heard_from: false }),
      runner("stopped", { refusal: "agent:runner_stopped", write_refusal: "agent:runner_stopped", heard_from: false })];
    const h = html(createElement(RunnerList, { runners: silent, owner: false }));
    expect(item(h, "data-runner-state", "paused_at_cap")).toContain(`Paused: it may not claim work, and it writes only its heartbeat, its spending reports and its spending requests. ${words}`);
    expect(item(h, "data-runner-state", "stopped")).toContain(`${RUNNER_STATE_WORDS.stopped}. ${words}`);
    // heard from: the state words only
    expect(runnerStateWordsOf(runner("stopped", { heard_from: true }))).toBe(RUNNER_STATE_WORDS.stopped);
    expect(runnerStateWordsOf(runner("paused_at_cap", { refusal: "agent:runner_caps_unset", heard_from: false }))).toBe(`Paused: it may not claim work now. ${words}`);
    // the state working is heard from by its definition; not_heard_from shows its own words once
    expect(runnerStateWordsOf(runner("not_heard_from"))).toBe(words);
    // the message of an unchanged act reads heard_from from the server's answer (DEC-248 clause 4)
    expect(doneWords({ ok: true, status: 200, data: { status: "unchanged", runner: { state: "stopped", write_refusal: "agent:runner_stopped", heard_from: false } } }, "x"))
      .toBe(`Nothing changed. It is now: ${RUNNER_STATE_WORDS.stopped}. ${words}.`);
  });
  it("the three ends of a request that the coding agent asked for tell the person what to do next", () => {
    expect(workItemWordsOf({ state: "done", progress: `[runner:agent_request_granted] ${MERGE_STEPS.agent_request_granted.text}` }))
      .toBe(`Done: ${RUNNER_STEP_WORDS.agent_request_granted}`);
    expect(workItemWordsOf({ state: "stopped", progress: `[runner:agent_request_declined] ${MERGE_STEPS.agent_request_declined.text}` }))
      .toMatch(/^Stopped: the request that the coding agent asked for is declined\. A person reads the reason of the decline\./);
    expect(workItemWordsOf({ state: "stopped", progress: `[runner:agent_request_closed] ${MERGE_STEPS.agent_request_closed.text}` }))
      .toMatch(/^Stopped: the request that the coding agent asked for closed with no decision/);
    for (const k of ["agent_request_granted", "agent_request_declined", "agent_request_closed"] as const) {
      expect(RUNNER_STEP_WORDS[k], k).toMatch(/auto-merge off: a person (merges or closes|closes or merges) it, or makes a new work item that continues the branch$/);
    }
    // the states that the runner reports with each code (revision v0.33 "Codes")
    expect([MERGE_STEPS.agent_request_granted, MERGE_STEPS.agent_request_declined, MERGE_STEPS.agent_request_closed].map((v) => [v.done, v.stops ?? false]))
      .toEqual([[true, false], [true, true], [true, true]]);
  });
});

describe("state audit of the v0.33 code: L-4, L-6 and the words of agent_request_unknown", () => {
  it("L-4: while the runner that holds the item is stopped, auto_merge_on says that the runner turns auto-merge off; else the usual words", () => {
    const wi = work("working", { claimed_by: "r1", progress: `[runner:auto_merge_on] ${MERGE_STEPS.auto_merge_on.text}` });
    const at = (state: RunnerState) => html(createElement(WorkItemList, { items: [wi], projects, runners: [runner(state, { id: "r1" })] }));
    expect(item(at("stopped"), "data-work-item-state", "working")).toContain(`Working: ${AUTO_MERGE_AT_STOP_WORDS}`);
    expect(item(at("working"), "data-work-item-state", "working")).toContain(`Working: ${RUNNER_STEP_WORDS.auto_merge_on}`);
    // no runner on the screen: the usual words; another step is not changed by a stopped runner
    expect(workItemWordsOf(wi)).toBe(`Working: ${RUNNER_STEP_WORDS.auto_merge_on}`);
    expect(workItemWordsOf({ state: "working", progress: "[runner:waiting_checks] x" }, "stopped")).toBe(`Working: ${RUNNER_STEP_WORDS.waiting_checks}`);
  });
  it("L-6 and L-3: agent_request_closed says stale; agent_request_unknown is a stopped end with words that say what to do next", () => {
    expect(RUNNER_STEP_WORDS.agent_request_closed).toContain("it was withdrawn or it is stale");
    expect([MERGE_STEPS.agent_request_unknown.done, MERGE_STEPS.agent_request_unknown.stops]).toEqual([true, true]);
    expect(workItemWordsOf({ state: "stopped", progress: `[runner:agent_request_unknown] ${MERGE_STEPS.agent_request_unknown.text}` }))
      .toMatch(/^Stopped: the runner cannot find the request that the coding agent asked for, so the work item stopped\. An open pull request stays open with auto-merge off/);
  });
});

describe("revision v0.34 G1 (DEC-537): the words of required_check_failed for a dangerous pull request", () => {
  it("a dangerous pull request: the words say nothing about auto-merge; a pull request that is not dangerous keeps the auto-merge words", () => {
    expect(REQUIRED_CHECK_DANGEROUS_MARK).toBe(CHECK_FAILED_DANGEROUS_TEXT);
    const dangerous = `[runner:required_check_failed] ${MERGE_STEPS.required_check_failed.text} ${CHECK_FAILED_DANGEROUS_TEXT} The required check gate failed: its latest check run gives failure.`;
    const ordinary = `[runner:required_check_failed] ${MERGE_STEPS.required_check_failed.text} ${CHECK_FAILED_AUTO_MERGE_TEXT} The required check gate failed: its latest check run gives failure.`;
    expect(workItemWordsOf({ state: "stopped", progress: dangerous })).toBe(`Stopped: ${REQUIRED_CHECK_DANGEROUS_WORDS}`);
    expect(REQUIRED_CHECK_DANGEROUS_WORDS).not.toMatch(/auto-merge/);
    expect(workItemWordsOf({ state: "stopped", progress: ordinary })).toBe(`Stopped: ${RUNNER_STEP_WORDS.required_check_failed}`);
    expect(MERGE_STEPS.required_check_failed.text).not.toMatch(/auto-merge/);
    const h = html(createElement(WorkItemList, { items: [work("stopped", { progress: dangerous })], projects }));
    expect(item(h, "data-work-item-state", "stopped")).toContain(`Stopped: ${REQUIRED_CHECK_DANGEROUS_WORDS}`);
    expect(item(h, "data-work-item-state", "stopped")).not.toContain("turned auto-merge off");
  });
});

describe("the organization owner whose access ended reads the runners and acts on nothing (REQ-DIST-14, AC-LAD-20; DEC-248)", () => {
  it("each runner and work item shows, with the sentence that the acts wait, and no stop control", () => {
    const h = html(createElement(RunnerList, { runners: [runner("working")], owner: false, waits: true }));
    expect(h).toContain(OWNER_ACCESS_ENDED_WAITS); expect(h).toContain("Runner working"); expect(h).not.toContain("Set the stop switch");
    const w = html(createElement(WorkItemList, { items: [work("queued")], projects, waits: true }));
    expect(w).toContain(OWNER_ACCESS_ENDED_WAITS); expect(w).toContain("T-EX-queued"); expect(w).not.toContain("Stop this work item");
    expect(html(createElement(RunnerList, { runners: [runner("working")], owner: false }))).toContain("Set the stop switch");
    expect(html(createElement(WorkItemList, { items: [work("queued")], projects }))).toContain("Stop this work item");
  });
});
