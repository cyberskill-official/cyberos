// The module declaration, declared once (spec §24 REQ-MOD-01, REQ-MOD-02, REQ-MOD-09; ADR-014 point 1, ADR-015 point 2; plan §22;
// DEC-248 clause 1; T-MOD01-01). Each module, and the core under the id `core`, which is never switchable, names its screens (page
// paths), operations (route paths), jobs (`vercel.json` cron paths), record kinds (tables), event kinds, the modules permitted to
// read its events (its stream readers), and help's glossary terms. tests/modules_declaration.test.ts pins every page file, route file and cron job to exactly one
// entry; help reads the terms from here (src/ui/help.ts). The database's switchable ids (migration 0143) are tested equal to this
// file (tests/modules_switch.test.ts, T-MOD01-02); its declared record kinds, its record-kind triggers and its core writers'
// table (migration 0144) too (tests/db/module_record_guard.test.ts, T-MOD01-03); its event kinds, stream readers and module ids
// in the stream (migration 0145) too (tests/module_events.test.ts, tests/module_events_reader.test.ts, T-MOD01-05), and the core's
// god_record_entry (migration 0146) too (tests/god_record.test.ts, T-GOD02-01). The guard at
// every entry reads this file: the route wrapper (app/src/app/api/_lib.ts), the page loader (screenOff and offered in
// app/src/ui/load.ts) and the job routes.
//
// A path pattern is exact, segment by segment, where a `[name]` segment stands for any one segment; a pattern ending in `/*` also
// covers every path below it. The screens, operations and jobs of the entries never overlap: each path matches one pattern at most.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "@/domain/errors";
import { isEntitlementState, type EntitlementReason } from "@/domain/entitlement";
import { TERMS, type Term } from "@/ui/terms";
import { PROGRESS_STATUSES } from "@/domain/packages";
import { FINDING_RESOLUTIONS, FINDING_SEVERITIES } from "@/domain/valueSets";

/** A module's state (REQ-MOD-03). No stored switch means the default, which only the database's `module_state` knows (ADR-014 point 2). */
export const MODULE_STATES = ["on", "off"] as const;
export type ModuleState = (typeof MODULE_STATES)[number];

/** The refusal codes of the module core (REQ-MOD-03, REQ-MOD-04, REQ-MOD-07; ADR-014 points 2 and 3, ADR-015 point 3). The
 *  database raises `[module:<id>:off]` (code `module_off`), `[module:not_owner]` and `[module:stream_not_permitted]`. */
export const MODULE_CODES = ["module_off", "not_owner", "stream_not_permitted"] as const;
export type ModuleCode = (typeof MODULE_CODES)[number];
/** True for a declared module code (errors.ts reads a `[module:<code>]` refusal against it). */
export const isModuleCode = (c: unknown): c is ModuleCode => typeof c === "string" && (MODULE_CODES as readonly string[]).includes(c);
/** The bracketed code a refusal of an off module carries, naming the module and its state (AC-85). */
export const moduleOffCode = (id: string) => `[module:${id}:off]`;
/** A module refusal's sentence and who clears it, shown for the code the response carries (REQ-MOD-03; DEC-248 clause 4). */
export const MODULE_CODE_TEXT = {
  not_owner: { sentence: "Only the organization owner switches a module on or off.", clears: "The organization owner, on the Organization screen's Modules tab." },
} as const satisfies Partial<Record<ModuleCode, { sentence: string; clears: string }>>;
/** Each module refusal's plain sentence, as the database writes it after its code (migrations 0143 to 0145; module_off's in lower
 *  case before a semicolon): the rule
 *  code's sentence in god.ts (GOD_RULE_CODES, `module:<code>`), which a GOD act's statement shows (REQ-GOD-04, REQ-GOD-05). */
export const MODULE_REFUSAL_SENTENCES = {
  module_off: "This module is off on this installation.",
  not_owner: MODULE_CODE_TEXT.not_owner.sentence,
  stream_not_permitted: "The module declaration permits this reader to read no module's events.",
} as const satisfies Record<ModuleCode, string>;
/** A module as people read it: its name, and its name spelled out where it has one (REQ-MOD-10). */
export const moduleLabel = (m: Pick<ModuleEntry, "name" | "fullName">) => (m.fullName ? `${m.name} (${m.fullName})` : m.name);
/** The module-off statement (spec §13 "Module off", REQ-MOD-04): the module, that it is off, and that the organization owner
 *  switches it on. The screen shows it with the code in the detail; a route answers it after the code. */
export const moduleOffStatement = (m: Pick<ModuleEntry, "name" | "fullName">) =>
  `${moduleLabel(m)} is off on this installation. The organization owner switches it on, on the Organization screen's Modules tab.`;
/** What a screen says in place of a module's part when the module's state could not be read (review round 3, L-E): the part is
 *  hidden as for an off module (shownState), but the module is not said to be off and no module_off code is shown. */
export const moduleUnreadStatement = (m: Pick<ModuleEntry, "name" | "fullName">) =>
  `Whether ${moduleLabel(m)} is on could not be read just now; try again shortly.`;
/** A refusal of an off module as the route and the database word it: the code first, naming the module and its state (AC-85). */
export const moduleOffMessage = (m: Pick<ModuleEntry, "id" | "name" | "fullName">) => `${moduleOffCode(m.id)} ${moduleOffStatement(m)}`;
/** The module a module-off code names (`[module:<id>:off]` first in a message), or null. */
export function moduleOffIn(message: string | undefined, modules: readonly ModuleEntry[] = MODULES): ModuleEntry | null {
  const id = /^\[module:([a-z_]+):off\]/.exec(message ?? "")?.[1];
  return id ? modules.find((m) => m.id === id && m.switchable) ?? null : null;
}

/** What publishes an event kind (ADR-015 point 2; REQ-MOD-08): the insert of a record of the kind, optionally only where columns
 *  hold the given values, or an update that changes one column to a value (`to`) or from null to a value (`set`); or a database
 *  function itself, which names the actor, the subject and the digest (`set_module_state` for `module_switched`). For a record
 *  kind the event's subject is the row's `id`, its actor the row's `actor` column, and its digest the row's stored digest column
 *  (`digest`) where the declaration names one, otherwise the SHA-256 of the row's canonical form (migration 0145,
 *  module_record_sha256). */
export type EventSource =
  | {
      recordKind: string;
      on: { insert: true; where?: Record<string, string | number> } | { column: string; to: string } | { column: string; set: true };
      actor: string;
      digest?: string;
    }
  | { fn: string };
export type EventKind = { kind: string; source: EventSource };

/** A declared core writer (ADR-014 points 1 and 4; revision v0.26.1): what may write a switchable module's record kinds while
 *  that module is off, by its kind. A `function` (end_admission, for example) marks its own transaction with
 *  `cyberos.core_write = <name>` and is accepted by that name. An `owner session` (the operator's restore and the upgrade's
 *  migration apply, each the installer script at `path`) is accepted when the session's role (the `role` setting, else the login
 *  role) is a member of the role that owns the guarded table, never by a name alone; no request can take that role. */
/** Who may see a tool (REQ-CH-05): `admitted` any admitted person and any current agent account (ADR-017 point 7), `owner` the organization owner (S) only. The route the tool
 *  calls checks again, as for the browser (REQ-CH-02): a tool listed is never a right of its own. */
export const TOOL_RIGHTS = ["admitted", "owner"] as const;
export type ToolRights = (typeof TOOL_RIGHTS)[number];
/** A tool of a module or of the core (REQ-CH-05; T-CH01-03): its name, unique in the installation; `read` or `write`; the method
 *  and the route it calls, one of the declaring entry's operations, never an approval route (REQ-CH-06); one sentence for the
 *  caller; and who sees it. A read tool calls GET, a write tool another method. tests/api/tools.test.ts checks each against the
 *  route files. */
export type ToolEntry = { name: string; kind: "read" | "write"; method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE"; route: string;
  summary: string; rights: ToolRights; inputSchema: ToolInputSchema };
/** A tool's input as JSON Schema (ADR-017 point 3; review M3). It holds each parameter of the route's path, which the caller puts
 *  in the path, and each field of the body. The route checks the input again. */
export type ToolInputField = { type: "string"; description: string; format?: "uuid"; pattern?: string; enum?: readonly string[];
  minLength?: number; maxLength?: number };
export type ToolInputSchema = { type: "object"; properties: Readonly<Record<string, ToolInputField>>; required: readonly string[];
  additionalProperties: false };
const uuidIn = (description: string): ToolInputField => ({ type: "string", format: "uuid", description });
const shaIn = (description: string): ToolInputField => ({ type: "string", pattern: "^[0-9a-f]{64}$", description });
const textIn = (description: string, extra: Partial<ToolInputField> = {}): ToolInputField => ({ type: "string", description, ...extra });
const REQUEST_ID = uuidIn("A new random id for this request. Send it again only to repeat the same request.");
/** Text that the route requires to be not empty, up to 4000 characters (deliveries.ts `text`; review L-e). */
const longTextIn = (description: string): ToolInputField => ({ type: "string", description, minLength: 1, maxLength: 4000 });
const input = (properties: Record<string, ToolInputField>, required: readonly string[] = Object.keys(properties)): ToolInputSchema =>
  ({ type: "object", properties, required, additionalProperties: false });
/** The fields of a module-improvement note, for the tools that write and edit one (T-NOTE01-01; the limits of noteText.ts). */
const NOTE_FIELDS_IN: Record<string, ToolInputField> = {
  module: textIn("The module the note is about.", { enum: ["core", "sdd", "evolve"] }),   // the ids of MODULES below, tested equal
  moduleVersion: textIn("The version of the module: the release_version that notes_list gives. If that is null and nobody can tell you the version, give the word unknown.", { minLength: 1, maxLength: 100 }),
  place: textIn("Where you found it: a screen, a file or a command, in one line.", { minLength: 1, maxLength: 500 }),
  problem: textIn("What went wrong. Give no project content and no secret.", { minLength: 1, maxLength: 8000 }),
  proposal: textIn("The proposed change.", { minLength: 1, maxLength: 8000 }),
  evidence: textIn("The evidence. Give no project content and no secret.", { minLength: 1, maxLength: 8000 }),
};

// "row trigger": a function that is a row trigger on a module's table; while the module is not entitled, module_write_allowed lets
// an insert into that table pass, and the trigger keeps only the rows it allows (ADR-018 point 5a; migration entitlement)
export type CoreWriter = { name: string; does: string; by: "function" | "row trigger" } | { name: string; does: string; by: "owner session"; path: string };

export type ModuleEntry = {
  /** The identifier: the name in lower case, never changed (REQ-MOD-01). */
  id: string;
  name: string;
  /** How the name is spelled out where it is (REQ-MOD-10). */
  fullName?: string;
  /** Whether S can switch it; the core cannot be switched (ADR-014 point 1). */
  switchable: boolean;
  screens: readonly string[];
  /** Tabs of another entry's screen that belong to this module, as `<screen path>?tab=<key>` (REQ-MOD-02: the Organization
   *  screen's Projects tab is SDD's); while the module is off they are not offered (ADR-014 point 3). */
  tabs?: readonly string[];
  operations: readonly string[];
  /** The operations that are approvals (REQ-CH-06; ADR-017 point 4; T-CH01-01): a gate verdict, an acceptance, the approval of a
   *  GOD act, a direction token, a pairing's approval, S's acts that make or widen authority, the ten session-only acts of
   *  revision v0.27.1, the grant and the decline of an approval request, the switch of the entitlement fetch, a runner's caps and
   *  the clear of its stop switch, and the send of improvement notes (revision v0.43, DEC-574). Each is `<METHOD> <pattern>`: the writing method and a pattern of this entry's operations. A path that
   *  also has a read (`GET /api/v1/projects`, the read of the evidence reviewer) stays open to a credential for that read
   *  (AC-CH-01). The request reader refuses any bearer on a marked method and path `[channel:approval_needs_session]`, and
   *  the function behind each refuses again every channel but a browser session. tests/channels_declaration.test.ts fails
   *  on a route that calls an approval function and is not marked here. */
  approvals?: readonly `${"POST" | "PUT" | "PATCH" | "DELETE"} /${string}`[];
  /** S's exports of this module (REQ-MOD-04's list; REQ-ENT-05, ADR-018 point 5a; T-ENT01-01), each `<METHOD> <pattern>` of this
   *  entry's operations. While the module is not entitled, the guard lets these requests of the organization owner through (the
   *  route then makes its own checks), and the record-kind trigger stores S's export log entry; every other request is refused.
   *  An entitled module that is off refuses them too (REQ-MOD-04). */
  exports?: readonly `${"GET" | "POST"} /${string}`[];
  /** The tools this entry offers to the CLI and to MCP (REQ-CH-05; T-CH01-03). None while the module is off. */
  tools?: readonly ToolEntry[];
  jobs: readonly string[];
  recordKinds: readonly string[];
  eventKinds: readonly EventKind[];
  /** The modules permitted to read this module's events: the publisher's list of its readers (REQ-MOD-02 "which other module
   *  may read its events", REQ-MOD-07; ADR-015 point 3, whose proposed name for it is `readsStreamOf`). read_module_events
   *  (migration 0145) refuses `[module:stream_not_permitted]` to a reader no entry lists, and gives a listed reader the events of
   *  the modules that list it. The declaration changes only with a release, so no screen and no request grants a reader. None in
   *  the first release (D-048): the test reader `probe` is declared only in tests/module_events_reader.test.ts. */
  streamReaders: readonly string[];
  /** Help's glossary terms of this module, listed only while it is on (REQ-MOD-02). The core gives none: every term of the
   *  glossary is SDD's, so while SDD is off help lists no term. */
  terms: readonly Term[];
  /** The core only: the writers the record-kind trigger accepts while a module is off. */
  coreWriters?: readonly CoreWriter[];
};

const CORE: ModuleEntry = {
  id: "core", name: "Core", switchable: false,
  // sign-in, the waiting statement and the frame of My work; the Organization screen (its People, AI, Maintenance and Modules
  // tabs are the core's, its Projects tab SDD's); help's frame (REQ-MOD-02)
  screens: ["/", "/admin", "/help", "/god/*",   // /god/*: the GOD record screen /god (T-GOD02-06) and the statement of a GOD act (T-GOD02-03)
    "/account",                                 // My account: a person's own direction tokens (T-GOD02-09) and, while SDD is off, their own keys and email notices (T-STATE02-05)
    "/inbox",                                   // the approval inbox: the requests a person grants and the requests a person raised (T-AGT01-03)
    "/connect", "/connect/cli",                 // the person's paired credentials and the CLI's pairing approval (T-CH01-02)
    "/notes",                                   // the module-improvement notes: write, preview and send (REQ-NOTE-01; T-NOTE01-01)
    "/connect/mcp",                             // the approval of a remote MCP client (T-CH01-05)
    "/runners"],                                // the runner screens: each runner's state, work and spending; work items (T-RUN01-02)
  operations: [
    "/auth/*",
    "/connect/authorize", "/connect/token",     // pairing: the authorization-code and token endpoints (ADR-017 points 2 and 5; T-CH01-02)
    "/connect/credentials/*",                   // the revocation of a paired credential by its person or S (T-CH01-02)
    "/connect/mcp/register",                    // the registration of a remote MCP client (ADR-017 point 6; T-CH01-05)
    "/.well-known/oauth-authorization-server", "/.well-known/oauth-protected-resource/api/v1/mcp",   // the metadata of the MCP authorization flow (T-CH01-05)
    "/api/v1/mcp",                              // remote MCP (REQ-CH-04; T-CH01-05)
    "/api/v1/admin/remote-mcp",                 // S's switch of remote MCP (the Maintenance tab; T-CH01-05)
    "/api/v1/admin/users/*",            // admission and its end
    "/api/v1/admin/owner/*",            // the owner's handover and recovery
    "/api/v1/admin/god/*",              // GOD grants and revocations
    "/api/v1/admin/identities/*",       // service identities: registration, credential rotation, retirement (REQ-GOD-02)
    "/api/v1/god/*",                    // GOD acts, their statement, approval and cancellation, and direction tokens (REQ-GOD-04, REQ-GOD-09); the GOD record, its export and a project's entries (REQ-GOD-08)
    "/api/v1/admin/maintenance",
    "/api/v1/admin/modules/*",          // the module switch (the Modules tab)
    "/api/v1/admin/entitlement/*",      // S's switch of the entitlement fetch (the Modules tab; REQ-UPD-02, T-ENT01-03)
    "/api/v1/admin/update-check",       // the owner's switch of the update check (the Maintenance tab; REQ-UPD-01, T-ENT01-04)
    "/api/v1/admin/profiles/*",         // the AI tab (Gate 1 question Q-c, recommended answer)
    "/api/v1/health",
    "/api/v1/account/keys", "/api/v1/account/notices-off",   // a person's own settings, also while SDD is off (REQ-MOD-02; T-STATE02-05)
    "/api/v1/tools",                    // the tools a caller may use now (REQ-CH-05; T-CH01-03)
    "/api/v1/requests/*",               // the approval inbox: raise, read, withdraw, grant, decline (ADR-019 point 2; T-AGT01-02)
    "/api/v1/runners/*",                // the runners: S's runner and caps, the stop switch, a runner's claim, heartbeat and spending (ADR-019 point 4; T-RUN01-01)
    "/api/v1/work-items/*",             // the work items: made by S or a project's approver, reported by the runner (REQ-RUN-07; T-RUN01-01)
    "/api/v1/notes/*",                  // the module-improvement notes: written, previewed and sent (REQ-NOTE-01 to REQ-NOTE-04; T-NOTE01-01)
  ],
  approvals: [
    "POST /api/v1/admin/god/grants", "POST /api/v1/admin/god/revocations",  // grant_god, revoke_god
    "POST /api/v1/admin/identities",                                        // register_service_identity
    "POST /api/v1/admin/identities/[identityId]/credentials",               // rotate_service_credential
    "POST /api/v1/admin/identities/[identityId]/retirement",                // retire_service_identity
    "POST /api/v1/admin/identities/[identityId]/answerable",                // set_answerable_person
    "POST /api/v1/god/acts/[actId]/approval",                               // approve_god_act
    "POST /api/v1/god/direction-tokens", "POST /api/v1/god/direction-tokens/[tokenId]/revocation",   // create_ and revoke_direction_token
    "POST /api/v1/god/record/corrections",                                  // correct_god_entry
    // the session-only acts of revision v0.27.1 (DEC-448, DEC-449)
    "POST /api/v1/admin/owner/handover",                                    // hand_over_org_admin
    "POST /api/v1/admin/owner/recovery/cancel",                             // cancel_owner_recovery
    "POST /api/v1/admin/users",                                             // admit_user
    "DELETE /api/v1/admin/users/[userId]/admission",                        // end_admission
    "PUT /api/v1/admin/modules/[module]",                                   // set_module_state
    "PUT /api/v1/admin/entitlement/fetch",                                  // set_entitlement_fetch (REQ-UPD-02; T-ENT01-03)
    "PUT /api/v1/admin/remote-mcp",                                         // set_remote_mcp (REQ-CH-04; T-CH01-05)
    "PUT /api/v1/admin/update-check",                                       // set_update_check (REQ-UPD-01, REQ-CH-06; T-ENT01-04)
    "POST /api/v1/requests/[requestId]/grant",                              // grant_request (ADR-019 point 3; T-AGT01-02)
    "POST /api/v1/requests/[requestId]/decline",                            // decline_request
    "POST /connect/authorize",                                              // approve_pairing (ADR-017 point 4; T-CH01-02)
    "POST /api/v1/runners",                                                 // set_runner: a runner's caps (REQ-CH-06; T-RUN01-01)
    "POST /api/v1/runners/[runnerId]/stop/clearance",                       // clear_runner_stop
    "POST /api/v1/notes/send",                                              // send_notes (REQ-CH-06, revision v0.43, DEC-574; T-NOTE01-01)
    // the rule of revision v0.46 (REQ-CH-06, DEC-592; T-CH01-07): S's acts on access, secrets, the places data goes and the run
    "POST /api/v1/admin/maintenance",                                       // set_maintenance
    "POST /api/v1/admin/profiles",                                          // add_catalog_profile
    "POST /api/v1/admin/profiles/[profileId]/enablement",                   // set_profile_enabled
    "POST /api/v1/admin/profiles/[profileId]/member-keys",                  // set_member_keys
    "POST /api/v1/admin/profiles/[profileId]/organization-key",             // save_provider_key, the organization's key
    "DELETE /api/v1/admin/profiles/[profileId]/organization-key",           // remove_provider_key, the organization's key
    "DELETE /api/v1/admin/profiles/[profileId]/member-keys/[userId]",       // remove_provider_key, S removes a member's key
  ],
  tools: [
    { name: "god_act_view", kind: "read", method: "GET", route: "/api/v1/god/acts/[actId]", rights: "admitted",
      summary: "Shows a GOD act and its statement to a party of the act.",
      inputSchema: input({ actId: uuidIn("The GOD act.") }) },
    { name: "god_act_cancel", kind: "write", method: "POST", route: "/api/v1/god/acts/[actId]/cancellation", rights: "admitted",
      summary: "Cancels a proposed GOD act: its holder, its approver, or the organization owner when its token or its holding is no longer valid.",
      inputSchema: input({ actId: uuidIn("The GOD act."), requestId: REQUEST_ID }) },
    // the module-improvement notes (REQ-NOTE-01; T-NOTE01-01). No tool sends a note: a person sends it, after its preview (REQ-NOTE-02)
    { name: "notes_list", kind: "read", method: "GET", route: "/api/v1/notes", rights: "admitted",
      summary: "Lists the module-improvement notes that you may read, the newest 200 first, and the version of the modules.",
      inputSchema: input({ projectId: uuidIn("The project, to list its notes only."), before: uuidIn("The id of the last note of an answer, to list the notes older than it.") }, []) },
    { name: "note_preview", kind: "read", method: "GET", route: "/api/v1/notes/preview", rights: "admitted",
      summary: "Shows the exact text that a send of a module-improvement note gives and each flagged line, and sends nothing.",
      inputSchema: input({ notes: textIn("The ids of the notes, with a comma between them. The notes are of one module and one version.") }) },
    { name: "note_write", kind: "write", method: "POST", route: "/api/v1/notes", rights: "admitted",
      summary: "Writes a module-improvement note, which stays in the installation until a person sends it.",
      inputSchema: input({ projectId: uuidIn("The project you worked in. Leave it out for a note with no project, which only the organization owner reads."), ...NOTE_FIELDS_IN, requestId: REQUEST_ID },
        [...Object.keys(NOTE_FIELDS_IN), "requestId"]) },
    { name: "note_edit", kind: "write", method: "PUT", route: "/api/v1/notes/[noteId]", rights: "admitted",
      summary: "Changes the text of a module-improvement note that is not sent.",
      inputSchema: input({ noteId: uuidIn("The note."), expectedSha256: shaIn("The content_sha256 of the note, as you read it."), ...NOTE_FIELDS_IN, requestId: REQUEST_ID }) },
  ],
  // the backup (D-025), the health check and the nightly GOD record check (REQ-GOD-07; T-GOD02-06)
  // the daily entitlement fetch (REQ-UPD-02; T-ENT01-03): the core's, so it runs whatever a module's state
  jobs: ["/api/v1/cron/export", "/api/v1/cron/mirror", "/api/v1/ops/health-check", "/api/v1/ops/god-check", "/api/v1/cron/entitlement",
    "/api/v1/cron/update-check"],   // the daily update check (REQ-UPD-01; T-ENT01-04)
  recordKinds: [
    "users", "org_admins", "god_holders", "installation_settings", "installation_decisions", "shell_handovers", "maintenance_windows",
    "org_policy", "profiles", "profile_enablements", "request_log", "export_runs", "export_files", "objects", "object_mirror_log",
    "mirror_parity_runs",
    // the AI tab is the core's (Gate 1 answer Q-c (a)): its key routes write both tables in one transaction (save_provider_key,
    // remove_provider_key, set_member_keys), as end_admission does through drop_provider_keys (T-MOD01-03)
    "provider_keys", "provider_key_events",
    "module_switches",                  // the switch's history (migration 0143)
    "module_record_kinds", "module_core_writers",   // the declaration's mirror in the database (migration 0144)
    "module_events",                    // the stream (migration 0145; ADR-015 point 1)
    "god_record",                       // the GOD record, append-only and chained (migration 0146; ADR-016 point 5)
    "service_identities", "service_credentials",   // service identities and their credentials (migration 0147; ADR-016 point 1)
    "god_acts", "god_direction_tokens",            // GOD acts and the direction tokens of directed agents (migration 0148; ADR-016 point 3)
    "service_identity_answerable_changes",         // the changes of an identity's answerable person (migration god_state_gaps; revision v0.26.8)
    "paired_credentials", "pairing_authorizations",  // paired credentials and approved pairings (migration paired_credentials; T-CH01-01)
    "mcp_clients",                                  // the approved remote MCP clients (migration mcp_clients; T-CH01-05)
    "approval_requests", "request_grants",         // the approval inbox's requests and grant records (migration approval_inbox; T-AGT01-02)
    "installation", "entitlement_signers", "entitlement_files",   // the installation id and the entitlement (migration entitlement; T-ENT01-01)
    "entitlement_fetch_switches",                                // S's switch of the entitlement fetch (T-ENT01-03)
    "update_check_switches", "update_check_state",               // the update check: the owner's switch and the row of the last result (T-ENT01-04)
    "runners", "work_items", "runner_spend", "runner_spend_refused", "runner_allowances",   // the runner contract (migration runners; T-RUN01-01)
    "improvement_notes", "object_line_digests",   // the module-improvement notes, and the line digests of stored files for their preview (T-NOTE01-01)
  ],
  eventKinds: [
    { kind: "module_switched", source: { fn: "set_module_state" } },
    // each GOD record entry, published by its one writer (migration 0146; ADR-015 point 2, ADR-016 point 5; T-GOD02-01): its
    // subject the entry's id, its digest the entry's entry_sha256, its actor the entry's approver, else its holder
    { kind: "god_record_entry", source: { fn: "append_god_entry" } },
  ],
  streamReaders: [],
  terms: [],                           // every glossary term is SDD's (REQ-MOD-02); the roles part of help's frame is the core's
  coreWriters: [
    { name: "end_admission", does: "ending a person's admission", by: "function" },
    { name: "hand_over_org_admin", does: "the organization owner's handover", by: "function" },
    // T-GOD02-12 (DEC-584): called by end_admission and retire_service_identity, and by the triggers of a GOD change or a GOD delete
    { name: "end_admission_rights", does: "the end of what a person holds, when the admission ends", by: "function" },
    { name: "end_identity_rights", does: "the end of what an identity holds, when the identity ends", by: "function" },
    // the trigger of 0165 that ends a retired identity's memberships (T-AGT01-01, ADR-019 point 1)
    // T-GOD03-11 (spec REQ-GOD-01): both end the holder's queued and handed-out AI requests, which are SDD's records
    { name: "revoke_god", does: "the end of a revoked holder's waiting AI requests", by: "function" },
    { name: "retire_service_identity", does: "the end of a retired identity's waiting AI requests", by: "function" },
    { name: "service_identity_retired_memberships", does: "the end of a retired identity's memberships", by: "function" },
    // T-STATE02-05 (REQ-MOD-02, REQ-MOD-09): it writes only "off", only for its actor
    { name: "turn_notices_off", does: "turning a person's own email notices off", by: "function" },
    // the export log's row trigger of migration entitlement (ADR-018 point 5a; T-ENT01-01): while a module is not entitled, S's
    // export of it is stored and no other write
    { name: "exports_entitled_export", does: "S's export of a module that is not entitled", by: "row trigger" },
    { name: "restore", does: "the restore of a backup", by: "owner session", path: "installer/restore-export.mjs" },
    // the upgrade's migrations, pushed by the installer's apply step through the Supabase CLI (revision v0.26.1)
    { name: "upgrade", does: "the upgrade's migrations", by: "owner session", path: "installer/apply.mjs" },
  ],
};

const SDD: ModuleEntry = {
  id: "sdd", name: "SDD", fullName: "Spec-Driven Delivery", switchable: true,
  screens: ["/projects/*", "/devices", "/keys", "/help/example"],
  tabs: ["/admin?tab=projects"],        // the Organization screen's Projects tab (REQ-MOD-02)
  operations: [
    "/api/v1/admin/projects/*",         // the Organization screen's Projects tab
    "/api/v1/admin/attestations",
    "/api/v1/admin/recovery-imports",
    "/api/v1/admin/separation",
    "/api/v1/assumptions/*", "/api/v1/attachments/*", "/api/v1/attestations/*", "/api/v1/connector/*", "/api/v1/conversations/*",
    "/api/v1/deliveries/*", "/api/v1/devices/*", "/api/v1/exports", "/api/v1/findings/*", "/api/v1/handoffs/*", "/api/v1/inference/*",
    "/api/v1/keys", "/api/v1/me/*", "/api/v1/objects/*", "/api/v1/packages/*", "/api/v1/projections/*", "/api/v1/projects/*",
    "/api/v1/proposals/*", "/api/v1/questions/*", "/api/v1/reviews/*", "/api/v1/revisions/*", "/api/v1/run-manifests/*",
    "/api/v1/submissions/*",
  ],
  approvals: [
    "POST /api/v1/revisions/[revisionId]/approve", "POST /api/v1/submissions/[submissionId]/accept",   // gate1_approve, gate2_accept
    // the session-only acts of revision v0.27.1 (DEC-448, DEC-449); the two shared paths keep their GET open (AC-CH-01)
    "POST /api/v1/devices/pairing-codes",                                   // create_pairing_code
    "POST /api/v1/projects",                                                // create_project; GET is projects_list
    "POST /api/v1/projects/[projectId]/approver",                           // appoint_approver
    "POST /api/v1/projects/[projectId]/evidence-reviewer",                  // designate_evidence_reviewer; GET reads the reviewer
    "PUT /api/v1/admin/separation",                                         // set_full_separation
    // the rule of revision v0.46 (REQ-CH-06, DEC-592; T-CH01-07)
    "POST /api/v1/admin/recovery-imports",                                  // import_project_archive
    "DELETE /api/v1/admin/projects/[projectId]/members/[userId]",           // remove_member_by_owner
    "POST /api/v1/projects/[projectId]/releases",                           // record_release
  ],
  // REQ-MOD-04's exports: the complete project archive, the task bundle and the review bundle (one route), the trace and the
  // handoff export; and for the archive, its next pages and the content of its attached files (T-ENT01-07)
  exports: ["POST /api/v1/exports", "GET /api/v1/exports", "POST /api/v1/objects/[sha]/access", "GET /api/v1/revisions/[revisionId]/trace", "GET /api/v1/handoffs/[handoffId]"],
  tools: [
    { name: "my_turn", kind: "read", method: "GET", route: "/api/v1/me/turn", rights: "admitted",
      summary: "Counts the items that wait for you in My work.",
      inputSchema: input({}) },
    { name: "projects_list", kind: "read", method: "GET", route: "/api/v1/projects", rights: "admitted",
      summary: "Lists the projects you are a member of.",
      inputSchema: input({}) },
    { name: "delivery_view", kind: "read", method: "GET", route: "/api/v1/deliveries/[deliveryId]", rights: "admitted",
      summary: "Shows a delivery, its versions and its Gate 2 state, to a member of its project.",
      inputSchema: input({ deliveryId: uuidIn("The delivery.") }) },
    { name: "revision_trace", kind: "read", method: "GET", route: "/api/v1/revisions/[revisionId]/trace", rights: "admitted",
      summary: "Shows the trace of a package revision, to a member of its project.",
      inputSchema: input({ revisionId: uuidIn("The package revision.") }) },
    { name: "attestations_list", kind: "read", method: "GET", route: "/api/v1/admin/attestations", rights: "owner",
      summary: "Lists the device attestations of the organization, for the organization owner.",
      inputSchema: input({}) },
    { name: "revision_ready", kind: "write", method: "POST", route: "/api/v1/revisions/[revisionId]/ready", rights: "admitted",
      summary: "Marks a package revision ready for Gate 1.",
      inputSchema: input({ revisionId: uuidIn("The package revision."), subjectSha256: shaIn("The SHA-256 of the revision's content, as you read it."), requestId: REQUEST_ID }) },
    { name: "finding_add", kind: "write", method: "POST", route: "/api/v1/submissions/[submissionId]/findings", rights: "admitted",
      summary: "Adds a finding to a delivery version.",
      inputSchema: input({ submissionId: uuidIn("The delivery version."), submissionSha256: shaIn("The SHA-256 of the delivery version, as you read it."), severity: textIn("How the finding blocks Gate 2.", { enum: [...FINDING_SEVERITIES] }), criterionId: textIn("The acceptance criterion the finding is about, if any.", { maxLength: 50 }), text: longTextIn("What you found."), requestId: REQUEST_ID }, ["submissionId", "submissionSha256", "severity", "text", "requestId"]) },
    { name: "finding_resolve", kind: "write", method: "POST", route: "/api/v1/findings/[findingId]/resolutions", rights: "admitted",
      summary: "Records the resolution of a finding.",
      inputSchema: input({ findingId: uuidIn("The finding."), status: textIn("The new state of the finding.", { enum: [...FINDING_RESOLUTIONS] }), rationale: longTextIn("Why."), requestId: REQUEST_ID }) },
    { name: "progress_report", kind: "write", method: "POST", route: "/api/v1/packages/[packageId]/progress", rights: "admitted",
      summary: "Adds a progress report to a package.",
      inputSchema: input({ packageId: uuidIn("The package."), revisionId: uuidIn("The package revision the report is about, if any."), taskRef: textIn("The task the report is about, if any."), status: textIn("The state of the work.", { enum: PROGRESS_STATUSES }), note: textIn("A note, if any."), requestId: REQUEST_ID }, ["packageId", "status", "requestId"]) },
  ],
  jobs: ["/api/v1/cron/inference", "/api/v1/cron/notices", "/api/v1/ops/journal-check"],
  recordKinds: [
    "projects", "project_settings", "memberships", "approver_assignments", "evidence_reviewer_designations", "separation_settings",
    "drafts", "draft_versions", "conversations", "questions", "answers", "assumptions", "proposals", "context_selections",
    "packages", "package_revisions", "contributions", "reviews", "review_finding_resolutions", "independent_reviews", "overrides",
    "decisions", "authorizations", "handoffs", "projections", "generation_contracts", "run_manifests", "submission_runs",
    "submissions", "submission_declarations", "submission_reviews", "evidence_items", "assessments", "findings",
    "finding_resolutions", "proofs", "deliveries", "progress_reports", "lessons", "capability_reconciliations", "coverage_units",
    "releases", "release_items", "adapter_configs", "adapter_migrations", "exports", "journal", "bootstrap_loads",
    "bootstrap_provenance", "recovery_claims", "recovery_imports", "object_uploads", "object_bindings", "object_access_log",
    "devices", "device_attestations", "pairing_codes", "pairing_failures", "project_profiles", "inference_jobs", "allowance_reservations", "sent_notices", "notice_observations",
    "person_notice_settings",
  ],
  // REQ-MOD-08: a revision made ready, the gate verdicts, a delivery version submitted, an assessment, a regeneration proof, a
  // review, an independent review, a finding raised and resolved, a release, and a membership, approver or evidence-reviewer change
  eventKinds: [
    { kind: "revision_ready", source: { recordKind: "package_revisions", on: { column: "status", to: "ready" }, actor: "ready_by", digest: "content_sha256" } },
    { kind: "gate1_verdict", source: { recordKind: "decisions", on: { insert: true, where: { gate: 1 } }, actor: "actor_id" } },
    { kind: "gate2_verdict", source: { recordKind: "decisions", on: { insert: true, where: { gate: 2 } }, actor: "actor_id" } },
    { kind: "delivery_submitted", source: { recordKind: "submissions", on: { insert: true }, actor: "submitter_id", digest: "content_sha256" } },
    { kind: "assessment_recorded", source: { recordKind: "assessments", on: { insert: true }, actor: "assessor_id" } },
    { kind: "regeneration_proof_recorded", source: { recordKind: "proofs", on: { insert: true }, actor: "assessed_by" } },
    { kind: "review_recorded", source: { recordKind: "reviews", on: { insert: true }, actor: "reviewer_id" } },
    { kind: "delivery_review_recorded", source: { recordKind: "submission_reviews", on: { insert: true }, actor: "reviewer_id" } },
    { kind: "independent_review_recorded", source: { recordKind: "independent_reviews", on: { insert: true }, actor: "recorded_by" } },
    { kind: "finding_raised", source: { recordKind: "findings", on: { insert: true }, actor: "raised_by" } },
    { kind: "finding_resolution_recorded", source: { recordKind: "finding_resolutions", on: { insert: true }, actor: "actor_id" } },
    { kind: "review_finding_resolved", source: { recordKind: "review_finding_resolutions", on: { insert: true }, actor: "actor_id" } },
    { kind: "release_recorded", source: { recordKind: "releases", on: { insert: true }, actor: "actor_id", digest: "content_sha256" } },
    { kind: "membership_started", source: { recordKind: "memberships", on: { insert: true }, actor: "created_by" } },
    // ended_by (0145) is set with effective_to by its four writers: remove_member, remove_member_by_owner, end_admission and the
    // retirement of an identity (0165)
    { kind: "membership_ended", source: { recordKind: "memberships", on: { column: "effective_to", set: true }, actor: "ended_by" } },
    // an approver change is a new assignment: appoint_approver, the only writer that ends one, assigns the next in the same
    // transaction, so approver_assigned is the change; T-MOD01-01's approver_ended, whose row names no actor either, is not declared
    { kind: "approver_assigned", source: { recordKind: "approver_assignments", on: { insert: true }, actor: "created_by" } },
    { kind: "evidence_reviewer_designated", source: { recordKind: "evidence_reviewer_designations", on: { insert: true }, actor: "designated_by" } },
    { kind: "evidence_reviewer_ended", source: { recordKind: "evidence_reviewer_designations", on: { column: "effective_to", set: true }, actor: "ended_by" } },
  ],
  streamReaders: [],
  terms: TERMS,                        // help's glossary terms (REQ-MOD-02), listed only while SDD is on (AC-MOD-01)
};

// Until revision v0.27 EVOLVE holds its identifier and name and nothing else (REQ-MOD-02).
const EVOLVE: ModuleEntry = {
  id: "evolve", name: "EVOLVE", switchable: true,
  screens: [], operations: [], jobs: [], recordKinds: [], eventKinds: [], streamReaders: [], terms: [],
};

export const MODULES: readonly ModuleEntry[] = [CORE, SDD, EVOLVE];
/** The identifiers S can switch, in declaration order. */
export const switchableIds = (modules: readonly ModuleEntry[] = MODULES) => modules.filter((m) => m.switchable).map((m) => m.id);

const segments = (p: string) => p.split("/").filter(Boolean);
/** Whether a path (a request's, or a file's route with its `[name]` segments) matches a declared pattern. */
export function pathMatches(pattern: string, path: string): boolean {
  const subtree = pattern.endsWith("/*");
  const pat = segments(subtree ? pattern.slice(0, -2) : pattern), seg = segments(path);
  if (subtree ? seg.length < pat.length : seg.length !== pat.length) return false;
  return pat.every((s, i) => (s.startsWith("[") && s.endsWith("]")) || s === seg[i]);
}

export type EntryKind = "screens" | "operations" | "jobs";
/** Every module entry with a pattern of these kinds that matches the path. A declared path has exactly one. */
export function entriesOf(path: string, kinds: readonly EntryKind[], modules: readonly ModuleEntry[] = MODULES): ModuleEntry[] {
  return modules.filter((m) => kinds.some((k) => m[k].some((p) => pathMatches(p, path))));
}
/** A declared approval read as its method and its path pattern. */
export const approvalMark = (mark: string): { method: string; pattern: string } => {
  const [method, pattern] = mark.split(" ");
  return { method, pattern };
};
/** Whether a request is an approval (REQ-CH-06; ADR-017 point 4): its method and its path are one of the declared approvals of
 *  any entry. The method decides on a path that also has a read. */
export const isApprovalRoute = (method: string, path: string, modules: readonly ModuleEntry[] = MODULES): boolean =>
  modules.some((m) => (m.approvals ?? []).some((a) => {
    const mark = approvalMark(a);
    return mark.method === method.toUpperCase() && pathMatches(mark.pattern, path);
  }));
/** Whether a request is one of S's exports of a module (ADR-018 point 5a): its method and its path are one of the entry's exports. */
export const isExportRoute = (m: Pick<ModuleEntry, "exports">, method: string, path: string): boolean =>
  (m.exports ?? []).some((e) => {
    const mark = approvalMark(e);
    return mark.method === method.toUpperCase() && pathMatches(mark.pattern, path);
  });
/** The module a path belongs to, or null for a path no entry declares. */
export function moduleOf(path: string, kinds: readonly EntryKind[], modules: readonly ModuleEntry[] = MODULES): ModuleEntry | null {
  return entriesOf(path, kinds, modules)[0] ?? null;
}

/** A request's path as the router serves it (ADR-014 point 3): each segment percent-decoded, so that an encoded spelling of a
 *  declared path is still that path; a slash inside one segment stays encoded, so the segments stay those the router saw. */
export function servedPath(url: string): string {
  const raw = new URL(url, "http://local").pathname.split("/").filter(Boolean);
  return "/" + raw.map((s) => { try { return decodeURIComponent(s).replace(/\//g, "%2F"); } catch { return s; } }).join("/");
}

/** The parts of the core's screens and frame that send a module's requests, by the operation each sends (REQ-MOD-09, AC-85): the
 *  frame's waiting count (polls), My work's notice setting, and the Organization screen's attestation list and recovery import.
 *  A screen asks `offered(PART_OPERATIONS.<part>)`, so the operation's module, read from the declaration, decides; the screens
 *  name no route here (the action inventory reads every route literal of the screens as a request). */
export const PART_OPERATIONS = {
  turnCount: "/api/v1/me/turn",
  noticeSetting: "/api/v1/me/notices",
  attestations: "/api/v1/admin/attestations",
  recoveryImport: "/api/v1/admin/recovery-imports",
} as const;

/** Each switchable module's state for the screens, as screenStates read it: `on`, `off`, or the reason why the module is not
 *  entitled (REQ-ENT-04). Null means that the state could not be read. One module's failure leaves the others' states as read
 *  (review round 2, M2). */
export type ModuleStates = Readonly<Record<string, ModuleState | EntitlementReason | null>>;

/** The one fallback for what a screen shows and offers (review round 2, L4): a module that is not `on` is treated as off, also when
 *  it is not entitled or its state could not be read, so nothing is shown or offered that the server may refuse. The routes do not
 *  use it: their guard answers a failed read with 500 and runs nothing, and the database refuses an off module's writes whatever a
 *  screen showed. */
export const shownState = (states: ModuleStates, id: string): ModuleState => (states[id] === "on" ? "on" : "off");

/** Why a module's part is not shown: it is off, it is not entitled (the reason), or its state could not be read (review round 3, L-E). */
export type Hidden = { module: ModuleEntry; why: "off" | "unread" | EntitlementReason };
/** Why a module's part is hidden, from the states read (null while it is on). A state that could not be read is hidden as off
 *  (shownState) but said as unread. A module that is not entitled gives its reason. Neither is said as off (ADR-018 point 5). */
export const hiddenWhy = (states: ModuleStates, m: ModuleEntry): Hidden | null => {
  const s = states[m.id] ?? "unread";
  return s === "on" ? null : { module: m, why: s };
};

/** Why a link or an address is not offered (REQ-MOD-04, REQ-MOD-09; AC-85): the module of its screen, tab or operation, and hiddenWhy's
 *  answer. Null when it is offered: its module is on, or it is the core's or of no module. */
export function hiddenAt(states: ModuleStates, href: string, modules: readonly ModuleEntry[] = MODULES): Hidden | null {
  const u = new URL(href, "http://local"); const path = servedPath(u.href); const tab = u.searchParams.get("tab");
  const owner = (tab !== null ? modules.find((m) => m.tabs?.includes(`${path}?tab=${tab}`)) : undefined) ?? moduleOf(path, ["screens", "operations", "jobs"], modules);
  return owner?.switchable ? hiddenWhy(states, owner) : null;
}
/** Whether a link or an address is offered (hiddenAt). */
export const offeredIn = (states: ModuleStates, href: string, modules: readonly ModuleEntry[] = MODULES): boolean => hiddenAt(states, href, modules) === null;

/** Each switchable module's state, read from the database's one state function `module_state(p_module)` (ADR-014 point 2,
 *  DEC-248 clause 2; migration 0143, T-MOD01-02), one read per id: an id whose read fails, or answers outside the declared states,
 *  is null and the others keep their answers (review round 2, M2). Never throws. Nothing here computes a default. */
export async function moduleStates(db: SupabaseClient, ids: readonly string[]): Promise<Readonly<Record<string, ModuleState | null>>> {
  const reads = await Promise.allSettled(ids.map(async (id) => db.rpc("module_state", { p_module: id })));
  return Object.fromEntries(ids.map((id, i) => {
    const r = reads[i];
    const ok = r.status === "fulfilled" && !r.value.error && (MODULE_STATES as readonly unknown[]).includes(r.value.data);
    return [id, ok ? (r.value.data as ModuleState) : null];
  }));
}

/** The states that the screens use (REQ-ENT-04; ADR-018 point 5): moduleStates, and for each module that is off, the reason from
 *  entitlement_state when it is not entitled, as the route guard reads it. A failed read of the entitlement is null, not off: the
 *  screen must not say that the owner can switch the module on when that is not known. Never throws. */
export async function screenStates(db: SupabaseClient, ids: readonly string[]): Promise<ModuleStates> {
  const states = await moduleStates(db, ids);
  return Object.fromEntries(await Promise.all(ids.map(async (id): Promise<[string, ModuleStates[string]]> => {
    if (states[id] !== "off") return [id, states[id]];
    const ent = await Promise.resolve(db.rpc("entitlement_state", { p_module: id })).then((r) => (r.error ? null : r.data as unknown), () => null);
    return [id, !isEntitlementState(ent) ? null : ent === "entitled" ? "off" : ent];
  })));
}

/** S switches a module on or off (set_module_state, migration 0143; the authority is there, this module carries none). The answer
 *  names the state the server holds after the call: `set` with the new state, or `unchanged` when it already was. */
export async function setModuleState(db: SupabaseClient, a: { module: string; state: unknown; actorId: string; requestId: string }) {
  if (!(MODULE_STATES as readonly unknown[]).includes(a.state)) throw new DomainError("UNPROCESSABLE", "state must be on or off");
  const { data, error } = await db.rpc("set_module_state", { p_module: a.module, p_state: a.state, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "set" | "unchanged"; module: string; state: ModuleState; set_at?: string };
}
