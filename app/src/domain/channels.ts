// The access channels, declared once (spec §27 REQ-CH-02, REQ-CH-03, REQ-CH-06, REQ-CH-08; ADR-017 points 1, 2 and 4; plan §25;
// DEC-248 clause 1; T-CH01-01). The request reader (app/src/app/api/_lib.ts) reads one bearer and tells its kind by its prefix. The
// database's checks and raised codes are tested equal to this file (tests/channels_declaration.test.ts).
//
// A paired credential is `cyos_pat_` and 32 random bytes in base64url. The application makes it, shows it once and gives the
// database only its SHA-256 (hex). It carries the rights of its person and nothing more, lasts at most 90 days, and never approves.

/** How a request reached the application (ADR-017 point 2). The reader sets it from how the request was signed in: a browser
 *  session (`session`), a paired credential (`paired`) or an agent or service identity's credential (`agent`). Every database
 *  function a route reaches takes it as `p_channel`. */
export const CHANNELS = ["session", "paired", "agent"] as const;
export type Channel = (typeof CHANNELS)[number];
export const isChannel = (c: unknown): c is Channel => typeof c === "string" && (CHANNELS as readonly string[]).includes(c);

/** The prefix that tells a paired credential apart from a device token, the scheduler's secret and a service credential. */
export const PAIRED_CREDENTIAL_PREFIX = "cyos_pat_";
/** A paired credential's longest life, in days (REQ-CH-03). The SQL's paired_credential_expiry() is tested equal. */
export const PAIRED_CREDENTIAL_MAX_DAYS = 90;
/** How long an approved pairing's one-time code stays valid, in minutes (ADR-017 point 2). The SQL's is tested equal. */
export const PAIRING_CODE_MINUTES = 10;

/** The header in which a page names the person whom it shows, on a write: the id of the person, never an address. The sign-in of a browser can change while
 *  a page stays open. It is only a check: the rights always come from the sign-in (_lib.ts personGuard). */
export const PERSON_HEADER = "x-cyberos-person";
/** Is the person whom a page names the one who is signed in? Each check of a named person uses this one comparison. */
export const samePerson = (named: unknown, signedIn: string): boolean => typeof named === "string" && named.toLowerCase() === signedIn.toLowerCase();

/** The states of a paired credential (plan §25). paired_credential_state() decides them in this order, the last the else branch,
 *  and paired_credential_refusal() accepts only `valid`. */
export const CREDENTIAL_STATES = ["revoked", "expired", "valid"] as const;
export type CredentialState = (typeof CREDENTIAL_STATES)[number];
export const isCredentialState = (s: unknown): s is CredentialState => typeof s === "string" && (CREDENTIAL_STATES as readonly string[]).includes(s);

/** Where a paired credential came from (ADR-017 point 2): the CLI's pairing or the remote MCP flow. A credential of source
 *  `remote_mcp` is valid only while S's remote MCP switch is on. */
export const CREDENTIAL_SOURCES = ["cli", "remote_mcp"] as const;
export type CredentialSource = (typeof CREDENTIAL_SOURCES)[number];
export const isCredentialSource = (s: unknown): s is CredentialSource => typeof s === "string" && (CREDENTIAL_SOURCES as readonly string[]).includes(s);

/** The channel refusal codes (REQ-CH-03, REQ-CH-04, REQ-CH-06; ADR-017 points 2 and 4). Each has its plain sentence and who
 *  clears it. The reader answers five codes itself: `credential_invalid`, `credential_wrong_route`, `session_and_credential` and
 *  `agent_credential_unknown` (401), and `remote_mcp_off` (403). It answers `remote_mcp_off` when resolve_paired_credential gives that reason: the credential is
 *  valid in every other way, and S's switch is off. `approval_needs_session` is
 *  answered by the reader on an approval route and raised by the functions behind those routes as `[channel:approval_needs_session]`.
 *  `paired_not_god` is the answer of the two-argument is_current_god for a paired credential: it raises nothing, so it is not a
 *  rule code, and no act names it (revision v0.30, Q7 (ii)). revoke_paired_credential raises `not_credential_party` (revision
 *  v0.27.6). `approval_needs_session` and `not_credential_party` are rule codes (v0.8 proposal 12; god.ts godRuleCodes). */
export const CHANNEL_CODES = {
  credential_invalid: { sentence: "This credential is not valid: it is unknown, expired or revoked, or its person is no longer admitted.",
    clears: "The person pairs the device again, signed in in the browser." },
  credential_wrong_route: { sentence: "A paired credential signs in on the application's routes, never on a connector route or a job route.",
    clears: "Use the paired credential on the application's routes. A workstation connector uses its device token." },
  remote_mcp_off: { sentence: "Remote MCP is off on this installation.",
    clears: "The organization owner turns remote MCP on, on the Organization screen's Maintenance tab." },
  approval_needs_session: { sentence: "An approval is given only in the person's signed-in browser session, never with a credential.",
    clears: "The person signs in in the browser and gives the approval there." },
  paired_not_god: { sentence: "A paired credential is never a GOD holding.",
    clears: "The GOD holder acts in their signed-in browser session." },
  /** revision v0.27.6 (DEC-468 C1; migration revoke_credential_refusals): revoke_paired_credential refuses an actor who is neither
   *  the credential's person nor S, 404 with this sentence and no detail, as for a credential that does not exist (DEC-160). */
  not_credential_party: { sentence: "This is refused because only the credential's person and the organization owner see it.",
    clears: "The credential's person or the organization owner revokes it." },
  /** T-CH01-02 (the coordinator's reading M-4; pending:ch01-bearer-revoke): a bearer on the revoke route revokes only the
   *  credential that signs the request. A browser session keeps the rules of revoke_paired_credential. */
  credential_not_self: { sentence: "A credential revokes only itself.",
    clears: "Revoke another device in the browser, on the Connected devices screen." },
  /** T-CH01-05: the endpoint of remote MCP refuses a request that a page of another site sends (the transport's rule on Origin). */
  foreign_origin: { sentence: "A web page of another site sent this request.",
    clears: "Use an MCP client that is not a web page of another site." },
  /** T-CH01-06 (audit CH-1): the reader refuses a request with a browser session and a credential, 401. It does not guess whose act it is. */
  session_and_credential: { sentence: "A request carries a browser session or a credential, not both.",
    clears: "Send the credential without the cookies of the browser, or use the browser without a credential." },
  /** A page names the person whom it shows: in the approval of a pairing, and in the header PERSON_HEADER of a write. The server refuses it, 403, when the
   *  request is of another person. */
  person_changed: { sentence: "The account that is signed in now is not the one that this page showed.",
    clears: "Open the page again and read the account before you go on. If you did not start this, close the page." },
  /** T-CH01-06 (audit CH-1): the credential of an agent account or a service identity that no identity holds, 401. One that
   *  expired or was ended keeps its own code, `god:credential_expired`. */
  agent_credential_unknown: { sentence: "This credential of an agent account or a service identity is not known here.",
    clears: "Check that the whole credential is sent, and to its own installation. If it is lost, the organization owner makes a new one on the Organization screen." },
} as const satisfies Record<string, { sentence: string; clears: string }>;
export type ChannelCode = keyof typeof CHANNEL_CODES;
export const isChannelCode = (c: unknown): c is ChannelCode => typeof c === "string" && Object.hasOwn(CHANNEL_CODES, c);
/** The channel codes that are rule codes, qualified as a GOD act names them (ADR-017 point 4). */
export const CHANNEL_RULE_CODES = ["approval_needs_session", "not_credential_party"] as const satisfies readonly ChannelCode[];
/** A channel refusal as the reader and the database write it: `[channel:<code>] <sentence>`. */
export const channelRefusal = (c: ChannelCode) => `[channel:${c}] ${CHANNEL_CODES[c].sentence}`;
/** The declared next step of a refusal's reason (`channel:<code>`), else null. Each answer with a channel code carries it as `clears`
 *  (state rule clause 4; T-CH01-06, audit CH-1). */
export function channelClears(reason: string | undefined): string | null {
  const code = reason?.startsWith("channel:") ? reason.slice("channel:".length) : null;
  return isChannelCode(code) ? CHANNEL_CODES[code].clears : null;
}

/** The functions behind an approval or a session-only act (REQ-CH-06; ADR-017 point 4). Each takes `p_channel` and refuses
 *  every channel but `session`. Each refuses with `[channel:approval_needs_session]`, except those in
 *  SESSION_ONLY_GOD_FUNCTIONS. The last ten are the session-only acts of revision v0.27.1 (DEC-448, DEC-449): a workstation
 *  pairing code, the owner's handover, an admission and its end, an approver, a module switch, the cancel of an owner
 *  recovery, a new project, an evidence reviewer and full separation. Then come the inbox's grant and decline (T-AGT01-02),
 *  and a runner's caps and the clear of its stop switch (T-RUN01-01). Later packages add their functions to this list. An
 *  example is the switch of the update check. */
export const APPROVAL_FUNCTIONS = ["gate1_approve", "gate2_accept", "approve_god_act", "create_direction_token", "revoke_direction_token",
  "approve_pairing", "register_service_identity", "retire_service_identity", "rotate_service_credential",
  "grant_god", "revoke_god", "correct_god_entry", "set_answerable_person",
  "create_pairing_code", "hand_over_org_admin", "admit_user", "end_admission", "appoint_approver", "set_module_state",
  "cancel_owner_recovery", "create_project", "designate_evidence_reviewer", "set_full_separation",
  "grant_request", "decline_request",
  // T-ENT01-03: S's switch of the entitlement fetch (REQ-UPD-02, ADR-018 point 6)
  "set_entitlement_fetch",
  // T-ENT01-04: the owner's switch of the update check (REQ-UPD-01, ADR-018 point 7)
  "set_update_check",
  // T-CH01-05: S's switch of remote MCP (REQ-CH-04, REQ-CH-06)
  "set_remote_mcp",
  // T-RUN01-01: S sets a runner and its caps, and clears its stop switch (REQ-CH-06)
  "set_runner", "clear_runner_stop",
  // T-CH01-07 (DEC-592): the rule of REQ-CH-06, the functions that serve only S
  "set_maintenance", "set_member_keys", "add_catalog_profile", "set_profile_enabled", "import_project_archive",
  "remove_member_by_owner", "record_release"] as const;
/** The functions that refuse with the `god:` code `session_only` in place of approval_needs_session: these acts are session-only
 *  by the specification (REQ-CH-06, REQ-GOD-05; revision v0.26.8). Each is an operation of a GOD act, and its channel guard asks
 *  god_set_aside for god:session_only, so an applied act that names the code runs it (revision v0.29, Q32 A, DEC-507;
 *  T-GOD03-02). */
export const SESSION_ONLY_GOD_FUNCTIONS = ["grant_god", "revoke_god", "correct_god_entry", "set_answerable_person"] as const satisfies readonly (typeof APPROVAL_FUNCTIONS)[number][];

/** The session-only functions that no GOD act runs (REQ-CH-06; ADR-017 point 4; revision v0.43, DEC-574, DEC-578; T-NOTE01-01): the
 *  send of a note. Its route is an approval route, so the reader refuses a bearer with approval_needs_session. The function takes
 *  `p_channel` and first refuses every channel but `session`, with `[core:note_send_needs_session]` (god.ts GOD_NOT_A_RULE_CODES).
 *  That code is a fact, so no act sets it aside. */
export const SESSION_SEND_FUNCTIONS = ["send_notes"] as const;

/** The reads that say what the caller may do in its channel (DEC-248 clause 2; T-NOTE01-01): the list of the notes gives may_send
 *  with the function that the send asks (note_sender), so it does not offer a send to a credential. */
export const CHANNEL_READ_FUNCTIONS = ["notes_view"] as const;

/** The functions that serve S and another role (REQ-CH-06; T-CH01-07, DEC-592). Each takes `p_channel`. Only the act of S refuses
 *  another channel, with `[channel:approval_needs_session]`; the other role keeps the present way. The database function
 *  owner_act_of_shared() decides which act that is. `ownerRoutes` names the routes that serve only the act of S: each is an approval
 *  route (modules.ts `approvals`). A route that serves both is none, and the function refuses there. */
export const SHARED_OWNER_FUNCTIONS = {
  save_provider_key: { ownerAct: "S saves the organization's key. A member still saves their own key.",
    ownerRoutes: ["POST /api/v1/admin/profiles/[profileId]/organization-key"] },
  remove_provider_key: { ownerAct: "S removes the organization's key, or a member's key. A member still removes their own key.",
    ownerRoutes: ["DELETE /api/v1/admin/profiles/[profileId]/organization-key", "DELETE /api/v1/admin/profiles/[profileId]/member-keys/[userId]"] },
  add_member: { ownerAct: "S adds an agent account to a project. The approver still adds a person or an agent account.", ownerRoutes: [] },
  remove_member: { ownerAct: "S removes a member, also when S is the project's approver. An approver who is not S still removes a member.", ownerRoutes: [] },
  revoke_attestation: { ownerAct: "S revokes the attestation of a device that S does not own. The owner of a device still revokes their own.", ownerRoutes: [] },
} as const satisfies Record<string, { ownerAct: string; ownerRoutes: readonly `${string} /${string}`[] }>;
/** The records that hold the result of an act of S that REQ-CH-06 makes session-only (revision v0.47, item G; T-V047-01): the effect of a GOD
 *  act decides, not its operation. A `god_change` of one of `fields` has such an effect. A field in `cleared` has it only when the change
 *  empties the field, because that gives an access back or ends a stop. `onDelete`: a `god_delete` of the record has it. The database's
 *  god_rule_records() is the same list. tests/channels_declaration.test.ts holds the two equal, and it fails when a function of the rule
 *  writes to a table that is neither here nor in RULE_TABLES_OUTSIDE. */
export const RULE_RECORDS: Record<string, { fields: readonly string[]; cleared?: readonly string[]; onDelete: boolean }> = {
  users: { fields: ["admitted_at", "kind"], onDelete: true },
  memberships: { fields: ["project_id", "user_id", "effective_from", "effective_to"], onDelete: true },
  approver_assignments: { fields: ["project_id", "user_id", "effective_from", "effective_to"], onDelete: true },
  evidence_reviewer_designations: { fields: ["project_id", "user_id", "effective_from", "effective_to"], onDelete: true },
  separation_settings: { fields: ["required", "effective_from"], onDelete: true },
  org_admins: { fields: ["user_id", "effective_from", "effective_to", "god_revoked_at"], onDelete: true },
  god_holders: { fields: ["user_id", "effective_from", "effective_to", "granted_by"], onDelete: true },
  god_direction_tokens: { fields: ["token_sha256", "identity", "person", "session_id", "expires_at", "revoked_at"], onDelete: true },
  service_identities: { fields: ["user_id", "answerable_user_id", "unattended", "purpose", "retired_at"], onDelete: true },
  service_credentials: { fields: ["identity", "credential_sha256", "expires_at", "ended_at"], onDelete: true },
  pairing_codes: { fields: ["code_sha256", "user_id", "expires_at", "god_act_id"], cleared: ["used_at"], onDelete: false },
  pairing_authorizations: { fields: ["code_sha256", "user_id", "expires_at", "client", "source", "code_challenge", "redirect_uri"], cleared: ["used_at"], onDelete: false },
  // a revocation of a paired credential has its own rule (REQ-CH-03); only an access given back counts
  paired_credentials: { fields: ["user_id", "hash", "expires_at", "source"], cleared: ["revoked_at"], onDelete: false },
  devices: { fields: ["user_id", "token_hash"], cleared: ["revoked_at"], onDelete: false },
  device_attestations: { fields: ["revoked_at", "superseded_at", "attested_at", "expires_at", "device_id", "runtime", "config_sha256"], onDelete: true },
  provider_keys: { fields: ["profile_id", "owner_kind", "owner_user", "provider", "ciphertext", "nonce", "kek_version", "state"], onDelete: true },
  installation_decisions: { fields: ["method", "profile_id", "decided_at", "god_act_id", "holder_id"], onDelete: true },
  profiles: { fields: ["enabled", "runtime", "route_class", "model_id", "adapter", "endpoint", "paid", "tier"], onDelete: true },
  installation_settings: { fields: ["owner_recovery_email", "owner_recovery_started_at", "owner_recovery_decision_id", "remote_mcp_on"], onDelete: true },
  update_check_switches: { fields: ["state", "seq"], onDelete: true },
  module_switches: { fields: ["module", "state", "seq"], onDelete: true },
  maintenance_windows: { fields: ["started_at", "ended_at"], onDelete: true },
  // the stop of a runner stays open on every channel; only its clear counts
  runners: { fields: ["agent_account", "profile_id", "daily_cap_usd", "monthly_cap_usd"], cleared: ["stop_set_at"], onDelete: false },
  runner_allowances: { fields: ["runner_id", "usd", "applies_to_day", "applies_to_month"], onDelete: false },
  releases: { fields: ["project_id", "version_label", "deployed_ref", "schema_version", "config_sha256"], onDelete: false },
  release_items: { fields: ["release_id", "submission_id"], onDelete: false },
};
/** The other columns of those records: a change of one of them has no effect of an act of the rule. `id` is in no list. A change
 *  of it has the effect for each record, because it moves the record to another person or key (god_record_has_rule_effect). A new
 *  column of a record is in one of the lists, or tests/channels_declaration.test.ts fails. */
export const RULE_COLUMNS_FREE: Record<string, readonly string[]> = {
  // who did it, when it was written, its request, and a reason: they say how the record came, and no check of an access reads them
  // email: no act of the rule changes the address of a person who has a row, and the sign-in uses the address in auth.users
  users: ["email", "display_name", "admitted_by", "created_at"],
  memberships: ["role", "created_at", "created_by", "ended_by"],   // role has one value
  approver_assignments: ["created_at", "created_by"],
  evidence_reviewer_designations: ["designated_by", "ended_by", "request_id", "created_at"],
  separation_settings: ["set_by", "request_id"],
  org_admins: ["created_at", "created_by"],
  god_holders: ["revoked_by", "created_at", "standing_statement", "standing_statement_sha256"],
  god_direction_tokens: ["request_id", "created_at", "revoked_by"],
  service_identities: ["name", "created_by", "created_at", "retired_by"],
  service_credentials: ["created_by", "created_at"],
  pairing_codes: ["created_at", "end_cause"],
  pairing_authorizations: ["device_label", "created_at", "credential_id", "end_cause"],
  paired_credentials: ["device_label", "created_at", "revoked_by", "last_used_at"],
  devices: ["name", "paired_at", "last_seen_at", "revoked_by"],
  device_attestations: ["statements", "attested_by", "revoked_by", "request_id"],
  provider_keys: ["saved_at", "saved_by"],
  installation_decisions: ["actor_id", "email", "request_id", "operator", "reason", "statement_sha256", "subject_user", "no_holding_cause"],
  // its price and what its evaluation said; the enabling reads the evaluation again
  profiles: ["name", "model_digest", "est_cost_usd", "created_at", "created_by", "evaluation_ref", "evaluation_sha256", "evaluated_at"],
  // the first owner's address has no use when an owner exists; no act of the rule sets the mail
  installation_settings: ["first_owner_email", "updated_at", "mail_host", "mail_port", "mail_user", "mail_sender", "mail_digest", "mail_salt", "mail_digest_params",
    "mail_verified_at", "mail_state", "mail_state_at"],
  update_check_switches: ["set_by", "set_at", "request_id"],
  module_switches: ["set_by", "set_at", "request_id", "mail_verified"],
  maintenance_windows: ["reason", "started_by", "ended_by", "end_reason", "end_operator"],
  runners: ["name", "profile_limit_confirmed_at", "profile_limit_confirmed_by", "stop_set_by", "last_seen_at", "created_by", "created_at"],
  runner_allowances: ["request_id", "at"],
  releases: ["seq", "note", "actor_id", "content_sha256", "request_id", "created_at"],
  release_items: ["project_id"],
};
/** The other tables that the functions of the rule write, each with the reason that a change of it is no act of the rule. */
export const RULE_TABLES_OUTSIDE: Record<string, string> = {
  request_log: "The log of the requests. It decides nothing.",
  module_events: "The log of a module's records. It decides nothing.",
  provider_key_events: "The log of the AI keys. provider_keys holds the keys.",
  profile_enablements: "The history of a profile. profiles.enabled holds its state.",
  service_identity_answerable_changes: "The history of an answerable person. service_identities holds the person.",
  update_check_state: "The result of the last check. The switch is in update_check_switches.",
  recovery_imports: "The record that a project was restored. A change of it restores nothing.",
  recovery_claims: "What an imported archive says of its origin. It gives nobody access.",
  projects: "A project's name. Who has access is in memberships and approver_assignments, and a delete of a project removes those too.",
  mcp_clients: "A client registers itself, and it has no access until a person approves its pairing.",
  allowance_reservations: "The money that an AI request reserves. It gives nobody access.",
  inference_jobs: "An AI request. The profile and the key that it needs are records of the rule.",
  entitlement_fetch_switches: "No GOD act names a row of it (god_kind_named).",
  // an approval of a person is session-only by its own sentence of REQ-CH-06 and is no act of S
  decisions: "A verdict of a gate. It is the approver's act, not an act of S.",
  package_revisions: "The status of a revision after a verdict of Gate 1. A direct GOD change to approved names the codes of gate1_rule_codes(), this rule's code among them. A change to ready names those of mark_ready (0275).",
  packages: "The approved revision of a package after a verdict of Gate 1. A direct GOD change of it names the same codes. One that takes an approval back names sdd:status_forward_only.",
  approval_requests: "A request for a decision. The decision itself changes a record of this list, or it is a verdict.",
  request_grants: "The record of a grant or a decline.",
  god_record: "The log of the GOD acts and of the acts of S in it. It decides nothing, and no GOD act changes it (god:god_record_append_only).",
  god_acts: "A GOD act. Its own functions decide its state (REQ-GOD-04).",
};
/** The writing functions that ask who S is, but whose act of S is outside the rule of REQ-CH-06, each with its reason (T-CH01-07).
 *  tests/api/approval_routes.test.ts reads each writing function of S from the schema. It fails when one is in none of these lists:
 *  this one, APPROVAL_FUNCTIONS, SHARED_OWNER_FUNCTIONS and FINAL_EXPORT_FUNCTIONS. So a new act of S gets a decision in its first build. */
export const OWNER_ACTS_OUTSIDE_RULE = {
  bootstrap_load: "No route calls it. The load script writes the seed into the database one time, at the handover of an installation.",
  cancel_god_act: "It stops an act that waits. It gives nobody access and sends nothing.",
  claim_work_item: "It is the act of a runner's agent account. S has no act in it.",
  create_work_item: "S or an approver writes a task for a runner. A runner takes only the tasks that its own settings permit.",
  edit_note: "S or a member changes the text of a note. It gives nobody access and sends nothing.",
  first_owner: "The first sign-in to an installation that has no owner. No S exists yet.",
  heartbeat_runner: "It is the act of a runner's agent account. S has no act in it.",
  note_content_lines: "It compares a note with the records of a project. S or a member sees only which lines of their own note are the same.",
  propose_god_act: "It proposes a GOD act. An act for an act of the rule names the session-only rule, and a person approves it in the browser.",
  raise_request: "It asks S for a decision. The decision itself is session-only (grant_request, decline_request).",
  recover_owner: "The sign-in that completes an owner recovery. The database operator started the recovery.",
  report_runner_spend: "It is the act of a runner's agent account. S has no act in it.",
  revoke_paired_credential: "REQ-CH-03 gives its own rule: a revocation in the browser, or by the credential itself.",
  set_first_owner_email: "The installer runs it as the operator, before the installation has an owner.",
  set_runner_stop: "It stops a runner, and stopping stays open on every channel. The clear of the stop is session-only (clear_runner_stop).",
  start_owner_recovery: "The database operator runs it, with no sign-in.",
  stop_work_item: "It stops one task of a runner. The installation runs on.",
  withdraw_request: "A person takes back their own request. S has no act in it.",
} as const satisfies Record<string, string>;

/** The functions a route reaches that ask whether the caller holds GOD (ADR-017 point 2): each takes `p_channel` and asks the
 *  two-argument is_current_god with it, so a paired credential is never a GOD holding (`paired_not_god`). god_reads_record asks it for
 *  the reads of the GOD record (T-GOD02-10). */
export const ACTOR_GOD_FUNCTIONS = ["delivery_view", "god_entries_for_project", "god_reads_record", "god_record_view", "god_subject_digest", "package_view",
  "project_view", "propose_god_act", "revision_view",
  // T-ENT01-07: the holder of the GOD act that made an archive reads its pages
  "export_archive_page",
  // T-GOD03-10 (D-083): a current GOD holder reads the requests that S grants. set_member_keys also asks it, and is session-only
  // since T-CH01-07, so it is in APPROVAL_FUNCTIONS
  "request_view", "requests_view"] as const;
/** The export of the organization owner after the end of the entitlement (T-V048-01 item J; DEC-618; REQ-ENT-05, REQ-CH-06). For a
 *  project that the owner is not a member of, the export, its pages, its attached files and the record of its saved file need the
 *  browser session. Members use the same routes from a paired device, so the routes have no approval mark: the database decides for
 *  each call, by the one function final_export_needs_session. */
export const FINAL_EXPORT_FUNCTIONS = ["final_export_needs_session", "export_project_archive", "authorize_object_access", "record_archive_saved"] as const;
/** The refusal of that rule, as the database writes it. */
export const finalExportRefusal = () => `${channelRefusal("approval_needs_session")} Detail: After the end of the entitlement, the export of a project that you are not a member of runs only in the browser.`;
/** Every database function that takes `p_channel` (ADR-017 point 2). tests/channels_declaration.test.ts checks this list
 *  against the schema.
 *
 *  The application never passes `p_channel` itself. The transition client adds the reader's channel to each call of one of
 *  these functions (app/src/db/channel.ts). Thus no route passes a channel other than the reader's.
 *
 *  god_run_operation runs the operation of an approved GOD act and gives the channel itself, never by the default (ADR-017
 *  point 4; revision v0.27.1). It gives `agent` to a function in SESSION_ONLY_GOD_FUNCTIONS. The guard of such a function asks
 *  god_set_aside for god:session_only (revision v0.29; T-GOD03-02). Thus only an act that names that code runs one. To any
 *  other operation it gives the act's own channel: `session` when the act names `channel:approval_needs_session`, else `agent`.
 *  The function raises its own
 *  refusal. propose_god_act refuses at the proposal, with `core:input_shape`, an act whose operation would refuse its channel: a
 *  session-only function when the act does not name god:session_only, an approval function when it does not name
 *  channel:approval_needs_session, and the act of S of a shared function (owner_act_of_shared) when it does not name that code.
 *  The effect of an act counts too, whatever its operation is (god_act_has_rule_effect; revision v0.47). When it is the effect of an act
 *  of the rule of REQ-CH-06 and the act does not name that code, propose_god_act refuses it. RULE_RECORDS gives the records that hold such an effect.
 *  tests/channels_declaration.test.ts keeps the SQL lists of both equal to these lists. The
 *  owner's handover is an operation. The act's channel sets aside its approval_needs_session. approve_god_act and
 *  create_direction_token are no operations: the call names a used GOD act (`p_god_act`), and the function uses it once and asks
 *  god_set_aside (revision v0.30, R7; spec REQ-GOD-11). The reader lets a bearer reach these two only when the request names the
 *  act (_lib.ts). No act names paired_not_god (revision v0.30, Q7 (ii)).
 *
 *  Some functions ask is_current_god about another person: the subject of an act, the holder of an act, or a listed person.
 *  They pass the channel `session`, because they read that person's holding as it is. The connector's identity claim passes
 *  `agent`, because only the credential of an agent or a service identity reaches it. */
export const CHANNEL_FUNCTIONS = [...APPROVAL_FUNCTIONS, ...SESSION_SEND_FUNCTIONS, ...CHANNEL_READ_FUNCTIONS, ...ACTOR_GOD_FUNCTIONS, ...FINAL_EXPORT_FUNCTIONS, "save_provider_key", "remove_provider_key", "add_member",
  "remove_member", "revoke_attestation"] as const satisfies
  readonly ((typeof APPROVAL_FUNCTIONS)[number] | (typeof SESSION_SEND_FUNCTIONS)[number] | (typeof CHANNEL_READ_FUNCTIONS)[number] | (typeof ACTOR_GOD_FUNCTIONS)[number] | (typeof FINAL_EXPORT_FUNCTIONS)[number] | keyof typeof SHARED_OWNER_FUNCTIONS)[];
export const takesChannel = (fn: string): boolean => (CHANNEL_FUNCTIONS as readonly string[]).includes(fn);

/** The parameters of the pairing flows that are never logged (REQ-CH-08): the reader removes them from what it logs. */
export const FLOW_PARAMETERS = ["code", "code_verifier", "code_challenge", "state", "access_token", "refresh_token"] as const;
/** A request's address as it may be logged: the flow's parameters replaced by `[removed]` (REQ-CH-08, AC-CH-04). */
export function loggableUrl(url: string): string {
  let u: URL;
  try { u = new URL(url); } catch { return "[unreadable address]"; }
  for (const p of FLOW_PARAMETERS) if (u.searchParams.has(p)) u.searchParams.set(p, "[removed]");
  return u.toString();
}
