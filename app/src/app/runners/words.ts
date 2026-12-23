// The words the runner screens show for a runner's state, a work item's state and a runner's refusal (T-RUN01-02; spec REQ-RUN-05,
// REQ-RUN-07, AC-91). agents.ts's declaration keys each list, so a state with no words fails the type check, and
// tests/ui/runners.test.ts compares the keys with agents.ts. The server gives each state (runner_state, work_item_state). It also
// gives the claim refusal (runner_refusal) and the write refusal (runner_write_refusal). This file does not compute them.
import { AGENT_CODES, isAgentCode, RUNNER_SILENT_MINUTES, type RunnerState, type WorkItemState } from "@/domain/agents";

/** Each runner state, in plain words (REQ-RUN-05). runnerStateWordsOf words paused_at_cap by the write refusal. */
export const RUNNER_STATE_WORDS = {
  working: "Working",
  paused_at_cap: "Paused: it may not claim work now",
  stopped: "Stopped: its stop switch is set",
  not_heard_from: `Not heard from for ${RUNNER_SILENT_MINUTES} minutes or more`,
} as const satisfies Record<RunnerState, string>;

/** Each work item state, in plain words. A held item whose lease ended is queued again: the server says so. */
export const WORK_ITEM_STATE_WORDS = {
  queued: "Queued",
  claimed: "Claimed by its runner",
  working: "Working",
  waiting_on_request: "Waiting on a request",
  done: "Done",
  stopped: "Stopped",
} as const satisfies Record<WorkItemState, string>;

export const runnerStateWords = (s: string) => (RUNNER_STATE_WORDS as Record<string, string>)[s] ?? s;

/** The states beside which the screens also show "not heard from" when the server's heard_from is false (REQ-RUN-05; revision
 *  v0.33, DEC-531): the heartbeat sets last_seen_at in every state, so a silent runner is also shown while it is paused or stopped. */
const SHOWN_WITH_NOT_HEARD_FROM: readonly RunnerState[] = ["paused_at_cap", "stopped"];

/** A runner's state in plain words. For paused_at_cap the words follow the server's write refusal (ADR-019 point 4). When it is
 *  set, the runner may not claim work. It writes only its heartbeat, its spending reports and its spending requests (revisions
 *  v0.30 and v0.33). When it is null, only a claim refusal holds, so the runner may not claim work. When the server's heard_from
 *  (runner_heard_from) is false, the words of not_heard_from follow the words of paused_at_cap or stopped. This file does not
 *  compute heard_from. */
export function runnerStateWordsOf(r: { state: string; write_refusal?: string | null; heard_from?: boolean }): string {
  const words = r.state === "paused_at_cap" && r.write_refusal
    ? "Paused: it may not claim work, and it writes only its heartbeat, its spending reports and its spending requests"
    : runnerStateWords(r.state);
  return r.heard_from === false && (SHOWN_WITH_NOT_HEARD_FROM as readonly string[]).includes(r.state)
    ? `${words}. ${RUNNER_STATE_WORDS.not_heard_from}` : words;
}
export const workItemStateWords = (s: string) => (WORK_ITEM_STATE_WORDS as Record<string, string>)[s] ?? s;

/** Each step that the runner reports at the start of a work item's progress (`[runner:<step>] ...`), in plain words (state audit
 *  M-2 of 598bb4c6f). The runner reports many endings with the state done, so the screen shows the step beside the state, for
 *  example "Done: the review found findings". The runner declares the steps once, in MERGE_STEPS of app/cli/runner_merge.mjs.
 *  tests/ui/runners.test.ts compares these keys with each step that MERGE_STEPS does not mark "exit" or "log". */
export const RUNNER_STEP_WORDS: Record<string, string> = {
  working: "the coding agent works on it",
  failed: "the runner failed before the coding agent finished",
  restarted: "the runner restarted while it held the item",
  no_repository: "the runner is not set up for this repository",
  not_started: "the runner was stopped before the coding agent started",
  agent_stopped: "the runner stopped the coding agent, and its work is not sent",
  agent_failed: "the coding agent ended with an error",
  no_change: "the coding agent changed no file",
  pr_closed: "the pull request is merged or closed, so the runner sent nothing",
  deliver_failed: "the runner could not send the work",
  not_pushed: "auto-merge is on, so the runner sent nothing",
  waiting_on_request: "the runner waits on the request that the coding agent asked for",
  evidence_other_project: "the coding agent named a package of another project",
  runner_login_holds_god: "the repository settings give the runner's login full rights, so the runner does no work there",
  open_only: "the runner opened the pull request only and does not merge it",
  merged: "the pull request is merged",
  closed: "the pull request is closed without a merge",
  auto_merge_on: "auto-merge is on, and the pull request merges when its checks pass",
  required_check_failed: "a required check failed, and the runner turned auto-merge off",
  waiting_review: "the runner waits for the review of the newest change",
  review_findings: "the review found findings",
  review_failed: "the review gave no result that the runner can use",
  head_moved: "the newest change moved, and the runner looks at it again",
  base_changed: "the pull request now goes to another branch",
  records_failed: "the records check did not pass",
  waiting_grant: "the runner waits for the organization owner to grant the merge",
  waiting_approval: "the runner waits for an approver's approval of the pull request",
  waiting_checks: "the runner waits for the required checks",
  base_updated: "the runner brought the newest base into its branch",
  base_conflict: "the newest base does not merge into the runner's branch",
  base_update_failed: "the runner could not send the update of its branch",
  worktree_replaced: "the runner's work folder was replaced, so the runner sent nothing",
  // a request that the coding agent asked for, decided or closed (revision v0.33, DEC-532): the words say what the person does next
  agent_request_granted: "the request that the coding agent asked for is granted. A person does the granted act. An open pull request stays open with auto-merge off: a person merges or closes it, or makes a new work item that continues the branch",
  agent_request_declined: "the request that the coding agent asked for is declined. A person reads the reason of the decline. An open pull request stays open with auto-merge off: a person closes or merges it, or makes a new work item that continues the branch",
  agent_request_unknown: "the runner cannot find the request that the coding agent asked for, so the work item stopped. An open pull request stays open with auto-merge off: a person closes or merges it, or makes a new work item that continues the branch",
  agent_request_closed: "the request that the coding agent asked for closed with no decision: it was withdrawn or it is stale. An open pull request stays open with auto-merge off: a person closes or merges it, or makes a new work item that continues the branch",
};

/** The step at the start of a work item's progress, when the runner wrote one; null otherwise. */
export function runnerStepOf(progress: string | null | undefined): string | null {
  const m = /^\[runner:([a-z_]+)\]/.exec(progress ?? "");
  return m && Object.hasOwn(RUNNER_STEP_WORDS, m[1]) ? m[1] : null;
}

/** The words of auto_merge_on while the runner that holds the item is stopped (state audit L-4 of the v0.33 code): the progress
 *  still names auto_merge_on, but the runner turns auto-merge off while its stop switch is set (DEC-533). */
export const AUTO_MERGE_AT_STOP_WORDS = "auto-merge was on, and the runner turns it off while its stop switch is set";

/** The words of required_check_failed for a dangerous pull request (revision v0.34 G1, DEC-537). A dangerous pull request has no
 *  auto-merge, so the words say nothing about it. The runner's progress then contains REQUIRED_CHECK_DANGEROUS_MARK, the
 *  sentence CHECK_FAILED_DANGEROUS_TEXT of app/cli/runner_merge.mjs (tests/ui/runners.test.ts compares the two). */
export const REQUIRED_CHECK_DANGEROUS_MARK = "A dangerous pull request has no auto-merge. If the runner had a pending request to merge the pull request, it withdrew that request.";
export const REQUIRED_CHECK_DANGEROUS_WORDS = "a required check failed";

/** A work item's state in plain words, with the runner's step beside it: "Done: the review found findings". `runnerState` is the
 *  server's state of the runner that holds the item, when the screen reads it. */
export function workItemWordsOf(w: { state: string; progress?: string | null }, runnerState?: string | null): string {
  const step = runnerStepOf(w.progress);
  if (!step) return workItemStateWords(w.state);
  const words = step === "auto_merge_on" && runnerState === "stopped" ? AUTO_MERGE_AT_STOP_WORDS
    : step === "required_check_failed" && (w.progress ?? "").includes(REQUIRED_CHECK_DANGEROUS_MARK) ? REQUIRED_CHECK_DANGEROUS_WORDS
      : RUNNER_STEP_WORDS[step];
  return `${workItemStateWords(w.state)}: ${words}`;
}

/** The sentence of the runner's refusal (`agent:<code>`), as agents.ts declares it; null when there is none. */
export function refusalWords(refusal: string | null): string | null {
  if (!refusal) return null;
  const code = refusal.startsWith("agent:") ? refusal.slice("agent:".length) : refusal;
  return isAgentCode(code) ? AGENT_CODES[code] : refusal;
}

/** A sum in USD, as the screens show it: two decimals, or "not set". */
export const usd = (v: number | string | null | undefined): string =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? "not set" : `$${Number(v).toFixed(2)}`;
