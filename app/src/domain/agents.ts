// This module declares the lists of the agent account, the approval inbox and the runner once (DEC-248).
// Sources: T-AGT01-01; spec SPEC v0.23 §31 REQ-AGT-01 to 03, REQ-INB-01 to 07, REQ-RUN-01 to 08, AC-AGT-01, AC-91; SPEC v0.28
// REQ-INB-02 and REQ-INB-04 for the dangerous merge; ADR-019 points 1 to 3 and 6; plan §29.
// This module carries no authority. The database decides. The tests compare the database's checks and the screens' labels with
// these lists (plan §6 row 91).
//
// Which part is in the database now:
// - IDENTITY_PURPOSES: migration agent_accounts (service_identities.purpose), this task.
// - REQUEST_KINDS, REQUEST_STATES, GRANT_DECISIONS: migration approval_inbox (T-AGT01-02).
// - WORK_ITEM_STATES, RUNNER_STATES, RUNNER_REFUSALS: migration runners (T-RUN01-01).
// - AGENT_CODES: raised by approval_inbox, runners and agent_account_refusals (account_not_current, revision v0.27.6).
//   `approval_needs_session` (ADR-019 point 6) is declared in channels.ts by T-CH01-01, which owns it; this module does not
//   declare it a second time.

/** service_identities.purpose (ADR-019 point 1). An agent account is an identity of purpose `agent`; `job` is every other identity,
 *  the identities registered before this migration included. The purpose is set at registration and never changes. */
export const IDENTITY_PURPOSES = ["agent", "job"] as const;
export type IdentityPurpose = (typeof IDENTITY_PURPOSES)[number];
export const isIdentityPurpose = (v: unknown): v is IdentityPurpose =>
  typeof v === "string" && (IDENTITY_PURPOSES as readonly string[]).includes(v);
/** What an identity is, in the lists of the Organization screen and in the result of a registration (DEC-248 clause 4). */
export const IDENTITY_NAMES = { agent: "an agent account", job: "a job identity" } as const satisfies Record<IdentityPurpose, string>;
/** The name for the purpose that the server gave. A purpose that agents.ts does not declare is said as unknown, never as a job. */
export const identityName = (purpose: unknown): string => (isIdentityPurpose(purpose) ? IDENTITY_NAMES[purpose] : "an identity of unknown purpose");

/** A current member of a project as project_members_json gives it (migration 0239). The fields after `email` are absent in the views
 *  that do not use that function. `kind` is users.kind: `person`, or `service` for an identity. For a person, `name`, `purpose` and `not_current` are null. */
export type ProjectMember = { user_id: string; email: string; is_approver?: boolean; kind?: string; name?: string | null; purpose?: string | null; not_current?: string | null };
/** An agent account that a project can add now, as agent_accounts_to_add gives it (migration 0239). `answerable_email` is null when the
 *  person who answers for the account is not admitted now. */
export type AgentAccountChoice = { user_id: string; name: string; purpose: string; answerable_email: string | null };
/** An agent account in the list of choices: its name, what it is, and who answers for it. */
export const accountChoiceText = (a: AgentAccountChoice): string =>
  `${a.name} (${identityName(a.purpose)}; ${a.answerable_email ? `${a.answerable_email} answers for it` : "the person who answers for it is not admitted now"})`;
export const isAgentMember = (m: ProjectMember): boolean => m.kind !== undefined && m.kind !== "person";
/** What the screens call a member: a person by the email address, an agent account by its registered name. */
export const memberName = (m: ProjectMember): string => (isAgentMember(m) ? (m.name ?? m.email) : m.email);
/** An agent account in a list of members: its name, what it is, and why the application refuses it now, if it does. */
export const agentMemberText = (m: ProjectMember): string => `${memberName(m)} (${identityName(m.purpose)}${m.not_current ? `; ${m.not_current}` : ""})`;

/** The kinds of an approval request (ADR-019 point 2; REQ-INB-02). The first four have an act of their own; the inbox links to that
 *  act's screen. The others get a grant record. `dangerous_merge` is the kind of revision v0.28 (REQ-INB-02, REQ-MERGE-01). */
export const REQUEST_KINDS = ["gate1", "gate2", "acceptance", "god_act", "spending", "db_push", "tag_release",
  "approved_text_change", "open_choice", "refused_action", "dangerous_merge"] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];
/** The kinds whose grant is the act's own record (ADR-019 point 3): a gate verdict, an acceptance or a GOD act. */
export const ACT_REQUEST_KINDS = ["gate1", "gate2", "acceptance", "god_act"] as const satisfies readonly RequestKind[];
/** The kinds that grant_request and decline_request record in request_grants (ADR-019 point 3). */
export const GRANT_RECORD_KINDS = REQUEST_KINDS.filter((k): k is Exclude<RequestKind, (typeof ACT_REQUEST_KINDS)[number]> =>
  !(ACT_REQUEST_KINDS as readonly string[]).includes(k));

/** The states of a request (ADR-019 point 2; REQ-INB-03). Only `pending` is open. A request whose subject digest no longer matches,
 *  or whose raiser no longer passes the checks of a new request, is `stale` and cannot be granted. A request for a gate is also `stale`
 *  while the gate refuses its subject because the subject is no longer the newest (STALE_CODES; revisions v0.43 and v0.46). A `declined` request of an act kind
 *  becomes `granted` when its act is recorded later, and its decline record stays (DEC-573). */
export const REQUEST_STATES = ["pending", "granted", "declined", "withdrawn", "stale"] as const;
export type RequestState = (typeof REQUEST_STATES)[number];
/** Why a request is stale (request_json's stale_code; request_stale_code in the database, tested equal). The gate of the request refuses
 *  the subject with the first two codes (god.ts GOD_SDD_CODES): a newer approved revision, or a later version of the delivery. The
 *  third code is each other reason that stays: the subject changed, or its raiser can no longer raise it (AGENT_CODES). The last code:
 *  nobody can approve its GOD act now (request_act_blocked). That reason is not stored. The request can still be declined and withdrawn,
 *  and it is pending again when the act can be approved again. */
export const STALE_CODES = ["sdd:revision_superseded", "sdd:version_superseded", "agent:request_stale", "agent:request_not_approvable_now"] as const;
export type StaleCode = (typeof STALE_CODES)[number];
export const REQUEST_OPEN_STATES = ["pending"] as const satisfies readonly RequestState[];

/** request_grants.decision (ADR-019 point 3; REQ-INB-02): a grant and a decline are recorded the same way. */
export const GRANT_DECISIONS = ["granted", "declined"] as const;
export type GrantDecision = (typeof GRANT_DECISIONS)[number];

/** The states of a work item (REQ-RUN-07). */
export const WORK_ITEM_STATES = ["queued", "claimed", "working", "waiting_on_request", "done", "stopped"] as const;
export type WorkItemState = (typeof WORK_ITEM_STATES)[number];

/** The states of a runner as CyberOS shows them (REQ-RUN-05). A runner not heard from for RUNNER_SILENT_MINUTES is `not_heard_from`. */
export const RUNNER_STATES = ["working", "paused_at_cap", "stopped", "not_heard_from"] as const;
export type RunnerState = (typeof RUNNER_STATES)[number];
export const RUNNER_SILENT_MINUTES = 15;
/** The work item's lease (REQ-RUN-07): renewed every minute, it expires after 15. */
export const WORK_ITEM_LEASE_MINUTES = 15;
export const WORK_ITEM_HEARTBEAT_SECONDS = 60;

/** The refusal codes of the request, the grant and the runner (ADR-019 point 6), each with its sentence. They are ordinary rule codes:
 *  a GOD act may set them aside for a customer's agent account that S granted GOD (REQ-AGT-03). request_stale,
 *  request_not_approvable_now and runner_owner_act are the exceptions: no GOD act sets them aside (REQ-INB-03, D-083; god.ts GOD_STATUS_NEVER_CODES). */
export const AGENT_CODES = {
  /** T-GOD03-10 (D-083; Q22 A, DEC-503): a current GOD holder also grants a request that S grants, other than one of kind god_act,
   *  recorded for S with the holder named. A decline stays with the person that who_grants names. */
  not_request_granter: "This is refused because only the person that the rule names grants or declines this request. A GOD holder also grants a request of the organization owner, but not a GOD act request, and does not decline it. An agent account grants only as a GOD holder, by a GOD act.",
  request_stale: "This is refused because the subject of the request changed after it was raised, or its raiser can no longer raise it. The raiser raises a new request.",
  /** A request of kind god_act while nobody can approve its act (REQ-INB-03; ADR-019 points 3 and 6). It is a reason (STALE_CODES), and
   *  no function refuses with it. No GOD act sets it aside. */
  request_not_approvable_now: "This is refused because nobody can approve the GOD act of this request now. The request waits again when the act can be approved again.",
  runner_stopped: "This is refused because the runner's stop switch is set. The organization owner clears it.",
  runner_cap_reached: "This is refused because the runner reached its daily or monthly spending cap. The organization owner grants more by a spending request.",
  /** T-AGT01-01 (revision v0.27.4, DEC-459 (4)): register_service_identity's refusal of an unattended agent account. */
  agent_unattended: "This is refused because an agent account does not run unattended until an approved text allows it. Register it without the unattended mark.",
  /** T-AGT01-02 (revision v0.27.4, DEC-459 (2) and Q6): raise_request when who_grants names the raiser; grant_request and
   *  decline_request when the rule names the raiser after the raise. */
  request_own_grant: "This is refused because a person never grants or declines a request that the same person raised.",
  /** Review of a1022cc16, H1 (REQ-GOD-05, DEC-385): withdraw_request and request_decide when the caller is not a party to the
   *  request. It answers 404 with no reason, as for a request that does not exist (DEC-160). Stephen's answer of 2026-12-09
   *  01:31 +07 names the code and its sentence (progress row PRG-3186); no approved text names it yet
   *  (pending:agt01-not-request-party-text: ADR-019 point 6 and AC-89). */
  not_request_party: "This is refused because only the person who raised the request and the person the rule names see it.",
  /** T-AGT01-01 (revision v0.27.6, DEC-468 A1; migration agent_account_refusals): add_member and the memberships trigger refuse an
   *  agent account that is retired or has no current credential, 403. The detail names the cause: "the agent account is retired" or
   *  "the agent account has no current credential" (Gate 1 reading Q3 A). */
  account_not_current: "This is refused because the agent account is retired or has no current credential.",
  /** T-RUN01-01 (migration runners): the runner's other refusals. REQ-RUN-03, REQ-RUN-04 and REQ-RUN-07 state the rules.
   *  ADR-019 point 6 lists these seven codes. Its paragraph "GOD and these rules" makes them ordinary rule codes (revision v0.30,
   *  R3). The first three are claim refusals of RUNNER_REFUSALS, with runner_stopped and runner_cap_reached. */
  runner_caps_unset: "This is refused because the runner's daily or monthly spending cap is not set. The organization owner sets both caps.",
  runner_profile_not_enabled: "This is refused because the runner's AI profile is not an enabled profile of the organization owner's catalog. The organization owner enables it and names it for the runner.",
  runner_budget_reached: "This is refused because the organization's shared AI budget for this month is reached. The organization owner raises the budget, or the runner waits for the next month.",
  /** set_runner without S's confirmation of the provider's own limit on the runner's key (REQ-RUN-04). */
  runner_limit_not_confirmed: "This is refused because the organization owner names an AI profile for a runner only after confirming that the provider's own spending limit on the runner's key is no higher than its daily cap. Confirm it.",
  /** set_runner_stop, create_work_item and stop_work_item for a person who is neither S nor an approver of the project (REQ-RUN-07). */
  not_runner_manager: "This is refused because only the organization owner, or the approver of a project where the runner's agent account works, does this.",
  /** report_work_item for a work item that the runner no longer holds (REQ-RUN-07). */
  lease_lost: "This is refused because the runner no longer holds the work item: its lease ended, it was stopped or it is done. The runner claims work again.",
  /** report_runner_spend for a report above the runner's daily cap, after a cap is reached, or while a cap is not set (security
   *  review of T-RUN01-01, budget integrity). The report is recorded in runner_spend_refused; it does not count. */
  runner_spend_refused: "This is refused because a spending report counts only up to the runner's daily cap, and not after a cap is reached or while a cap is not set. The report is recorded as refused, and each reader of the runner sees it.",
  /** T-GOD03-10 (D-083; ADR-019 point 4; REQ-CH-06, AC-RUN-01): gate1_approve, gate2_accept, grant_request and set_member_keys
   *  refuse an agent account that has a runner, also when a GOD act runs them. No GOD act sets it aside: god.ts
   *  GOD_STATUS_NEVER_CODES lists it, and godRuleCodes leaves it out, as request_stale. */
  runner_owner_act: "This is refused because an agent account that has a runner does not do the acts of the organization owner: a gate verdict, an acceptance, the grant of a request or a decision on member keys. No GOD act sets this aside.",
  /** migration owner_access: who accepts a delivery (REQ-GOD-05). gate2_accept raises it, and the proposal of an act that gives the acceptance.
   *  An act of an identity is refused too when it takes a part or an assessment away. The same holds when it changes the maker of a run that an identity
   *  made, or when it names the code. */
  own_delivery: "This is refused because an agent or service identity does not accept a delivery in which it did a part or whose evidence it assessed. Its act does not take such a part or assessment away from any account. It does not change the maker of a run that an identity made. Another account accepts the delivery.",
} as const;
export type AgentCode = keyof typeof AGENT_CODES;
/** The refusals of runner_refusal, in the order it decides them (ADR-019 point 4; REQ-RUN-03, REQ-RUN-04, REQ-RUN-07). Each of
 *  them refuses a claim. The first, the fourth and the fifth also refuse each write of the agent account (runner_write_refusals).
 *  The screen shows the runner `stopped` for the first and `paused_at_cap` for the others (runner_state). */
export const RUNNER_REFUSALS = ["runner_stopped", "runner_caps_unset", "runner_profile_not_enabled", "runner_cap_reached",
  "runner_budget_reached"] as const satisfies readonly AgentCode[];
export type RunnerRefusal = (typeof RUNNER_REFUSALS)[number];
/** The write refusals under which the API still takes a spending request of the runner's agent account whose subject names that
 *  runner: a cap or the shared budget is reached. The stop switch is not one of them (revision v0.30, Q5b A; ADR-019 point 4; spec
 *  REQ-RUN-07, AC-RUN-01). So a runner at its cap asks S for an allowance, and a stopped runner asks for nothing. */
export const RUNNER_SPENDING_REQUEST_REFUSALS = ["runner_cap_reached", "runner_budget_reached"] as const satisfies readonly RunnerRefusal[];
/** The states a runner may report for a work item it holds (report_work_item). `claimed` is the claim's, `queued` the lease's end
 *  (work_item_state). `stopped` is also the maker's (stop_work_item); the runner reports it for the codes of revision v0.31 that
 *  stop a work item (migration 0208). done and stopped end the runner's hold. */
export const WORK_ITEM_REPORT_STATES = ["working", "waiting_on_request", "done", "stopped"] as const satisfies readonly WorkItemState[];
/** Why a spending report does not count (runner_spend_refused.cause; migration 0207's check constraint, which
 *  tests/api/runners.test.ts compares with this list; state audit L-3 of 598bb4c6f). */
export const RUNNER_SPEND_REFUSED_CAUSES = ["stopped", "caps_unset", "above_daily_cap", "cap_reached"] as const;
export type RunnerSpendRefusedCause = (typeof RUNNER_SPEND_REFUSED_CAUSES)[number];
/** The states in which a runner holds a work item under its lease. */
export const WORK_ITEM_HELD_STATES = ["claimed", "working", "waiting_on_request"] as const satisfies readonly WorkItemState[];
export const isAgentCode = (c: unknown): c is AgentCode => typeof c === "string" && Object.hasOwn(AGENT_CODES, c);
