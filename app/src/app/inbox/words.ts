// The words the approval inbox shows for a request's kind and state (T-AGT01-03; spec REQ-INB-01 to REQ-INB-04, AC-91; ADR-019
// point 2). agents.ts's declaration keys each list, so a kind or a state with no words fails the type check, and
// tests/ui/inbox.test.ts compares the keys with agents.ts.
import { ACT_REQUEST_KINDS, type RequestKind, type RequestState, type StaleCode } from "@/domain/agents";

/** What each kind asks for, in plain words. */
export const REQUEST_KIND_WORDS = {
  gate1: "Plan approval of a revision",
  gate2: "Delivery acceptance of a delivery version",
  acceptance: "Acceptance of a delivery version",
  god_act: "Approval of an override act",
  spending: "Spending",
  db_push: "A database push",
  tag_release: "A tag or a release",
  approved_text_change: "A change to approved text",
  open_choice: "A choice the approved text does not settle",
  refused_action: "An action a rule refused",
  dangerous_merge: "A dangerous merge",
} as const satisfies Record<RequestKind, string>;

/** Each state, in plain words. The state is the server's (request_state): this file does not compute it. */
export const REQUEST_STATE_WORDS = {
  pending: "Waiting",
  granted: "Granted",
  declined: "Declined",
  withdrawn: "Withdrawn",
  stale: "Stale: the subject changed, a newer one replaced it, the one who asked can no longer ask, or nobody can approve its act now",
} as const satisfies Record<RequestState, string>;

/** Why a request is stale, one sentence for each code of the server (stale_code). */
export const STALE_CODE_WORDS = {
  "sdd:revision_superseded": "A newer approved revision exists, so the gate refuses this subject.",
  "sdd:version_superseded": "A later version of this delivery exists, so the gate refuses this version.",
  "agent:request_stale": "The subject changed after the request was raised, or its raiser can no longer raise it.",
  "agent:request_not_approvable_now": "Nobody can approve the override act now. The request waits again when the act can be approved again.",
} as const satisfies Record<StaleCode, string>;

export const kindWords = (k: string) => (REQUEST_KIND_WORDS as Record<string, string>)[k] ?? k;
export const stateWords = (s: string) => (REQUEST_STATE_WORDS as Record<string, string>)[s] ?? s;
/** True for a kind whose grant is its act's own record: the inbox links to that act's screen and offers no grant control. */
export const isActKind = (k: string) => (ACT_REQUEST_KINDS as readonly string[]).includes(k);
