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

/** A runner's state in plain words. For paused_at_cap the words follow the server's write refusal (ADR-019 point 4). When it is
 *  set, the runner may not claim work. It writes only its spending reports and its spending requests (revision v0.30, R5). When
 *  it is null, only a claim refusal holds, so the runner may not claim work. */
export function runnerStateWordsOf(r: { state: string; write_refusal?: string | null }): string {
  if (r.state === "paused_at_cap" && r.write_refusal) return "Paused: it may not claim work, and it writes only its spending reports and spending requests";
  return runnerStateWords(r.state);
}
export const workItemStateWords = (s: string) => (WORK_ITEM_STATE_WORDS as Record<string, string>)[s] ?? s;

/** The sentence of the runner's refusal (`agent:<code>`), as agents.ts declares it; null when there is none. */
export function refusalWords(refusal: string | null): string | null {
  if (!refusal) return null;
  const code = refusal.startsWith("agent:") ? refusal.slice("agent:".length) : refusal;
  return isAgentCode(code) ? AGENT_CODES[code] : refusal;
}

/** A sum in USD, as the screens show it: two decimals, or "not set". */
export const usd = (v: number | string | null | undefined): string =>
  v === null || v === undefined || Number.isNaN(Number(v)) ? "not set" : `$${Number(v).toFixed(2)}`;
