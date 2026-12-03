// The module declaration, declared once (spec §24 REQ-MOD-01, REQ-MOD-02, REQ-MOD-09; ADR-014 point 1, ADR-015 point 2; plan §22;
// DEC-248 clause 1; T-MOD01-01). Each module, and the core under the id `core`, which is never switchable, names its screens (page
// paths), operations (route paths), jobs (`vercel.json` cron paths), record kinds (tables), event kinds, the modules whose stream it
// reads, and help's glossary terms. tests/modules_declaration.test.ts pins every page file, route file and cron job to exactly one
// entry; help reads the terms from here (src/ui/help.ts). The database's switchable ids (migration 0143) are tested equal to this
// file (tests/modules_switch.test.ts, T-MOD01-02); its record-kind triggers and core writers once migration 0144 adds them (T-MOD01-03).
//
// A path pattern is exact, segment by segment, where a `[name]` segment stands for any one segment; a pattern ending in `/*` also
// covers every path below it. The screens, operations and jobs of the entries never overlap: each path matches one pattern at most.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "@/domain/errors";
import { TERMS, type Term } from "@/ui/terms";

/** A module's state (REQ-MOD-03). No stored switch means the default, which only the database's `module_state` knows (ADR-014 point 2). */
export const MODULE_STATES = ["on", "off"] as const;
export type ModuleState = (typeof MODULE_STATES)[number];

/** The refusal codes of the module core (REQ-MOD-03, REQ-MOD-04, REQ-MOD-07; ADR-014 points 2 and 3, ADR-015 point 3). The
 *  database raises `[module:<id>:off]` (code `module_off`), `[module:not_owner]` and `[module:stream_not_permitted]`. */
export const MODULE_CODES = ["module_off", "not_owner", "stream_not_permitted"] as const;
export type ModuleCode = (typeof MODULE_CODES)[number];
/** The bracketed code a refusal of an off module carries, naming the module and its state (AC-85). */
export const moduleOffCode = (id: string) => `[module:${id}:off]`;
/** A module refusal's sentence and who clears it, shown for the code the response carries (REQ-MOD-03; DEC-248 clause 4). */
export const MODULE_CODE_TEXT = {
  not_owner: { sentence: "Only the organization owner switches a module on or off.", clears: "The organization owner, on the Organization screen's Modules tab." },
} as const satisfies Partial<Record<ModuleCode, { sentence: string; clears: string }>>;

/** What publishes an event kind (ADR-015 point 2): the insert of a record of the kind, optionally only where columns hold the
 *  given values, or the change of one column to a value (`to`) or from null to any value (`set`); or a database function itself. */
export type EventSource =
  | { recordKind: string; on: { insert: true; where?: Record<string, string | number> } | { column: string; to: string } | { column: string; set: true } }
  | { fn: string };
export type EventKind = { kind: string; source: EventSource };

/** A declared core writer (ADR-014 point 4): a database function, or the installer's restore script, that may write a switchable
 *  module's record kinds while that module is off; it marks its transaction with `cyberos.core_write = <name>`. */
export type CoreWriter = { name: string; does: string; by: "function" } | { name: string; does: string; by: "script"; path: string };

export type ModuleEntry = {
  /** The identifier: the name in lower case, never changed (REQ-MOD-01). */
  id: string;
  name: string;
  /** How the name is spelled out where it is (REQ-MOD-10). */
  fullName?: string;
  /** Whether S can switch it; the core cannot be switched (ADR-014 point 1). */
  switchable: boolean;
  screens: readonly string[];
  operations: readonly string[];
  jobs: readonly string[];
  recordKinds: readonly string[];
  eventKinds: readonly EventKind[];
  /** The modules whose events this module may read (ADR-014 point 1, ADR-015 point 3). None in the first release (D-048). */
  readsStreamOf: readonly string[];
  /** Help's glossary terms of this module, listed only while it is on (REQ-MOD-02). */
  terms: readonly Term[];
  /** The core only: the writers the record-kind trigger accepts while a module is off. */
  coreWriters?: readonly CoreWriter[];
};

const CORE: ModuleEntry = {
  id: "core", name: "Core", switchable: false,
  // sign-in, the waiting statement and the frame of My work; the Organization screen (its People, AI, Maintenance and Modules
  // tabs are the core's, its Projects tab SDD's); help's frame (REQ-MOD-02)
  screens: ["/", "/admin", "/help"],
  operations: [
    "/auth/*",
    "/api/v1/admin/users/*",            // admission and its end
    "/api/v1/admin/owner/*",            // the owner's handover and recovery
    "/api/v1/admin/god/*",              // GOD grants and revocations
    "/api/v1/admin/maintenance",
    "/api/v1/admin/modules/*",          // the module switch (the Modules tab)
    "/api/v1/admin/profiles/*",         // the AI tab (Gate 1 question Q-c, recommended answer)
    "/api/v1/health",
  ],
  // the backup (D-025) and the health check
  jobs: ["/api/v1/cron/export", "/api/v1/cron/mirror", "/api/v1/ops/health-check"],
  recordKinds: [
    "users", "org_admins", "god_holders", "installation_settings", "installation_decisions", "shell_handovers", "maintenance_windows",
    "org_policy", "profiles", "profile_enablements", "request_log", "export_runs", "export_files", "objects", "object_mirror_log",
    "mirror_parity_runs",
    "provider_keys",                    // the AI tab is the core's (Gate 1 answer Q-c (a)), and its key routes write this table
    "module_switches",                  // the switch's history (migration 0143)
  ],
  eventKinds: [{ kind: "module_switched", source: { fn: "set_module_state" } }],
  readsStreamOf: [],
  terms: [],
  coreWriters: [
    { name: "end_admission", does: "ending a person's admission", by: "function" },
    { name: "hand_over_org_admin", does: "the organization owner's handover", by: "function" },
    { name: "restore", does: "the restore of a backup", by: "script", path: "installer/restore-export.mjs" },
  ],
};

const SDD: ModuleEntry = {
  id: "sdd", name: "SDD", fullName: "Spec-Driven Delivery", switchable: true,
  screens: ["/projects/*", "/devices", "/keys", "/help/example"],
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
    "devices", "device_attestations", "pairing_codes", "pairing_failures", "project_profiles", "provider_key_events", "inference_jobs", "allowance_reservations", "sent_notices", "notice_observations",
    "person_notice_settings",
  ],
  // REQ-MOD-08: a revision made ready, the gate verdicts, a delivery version submitted, an assessment, a regeneration proof, a
  // review, an independent review, a finding raised and resolved, a release, and a membership, approver or evidence-reviewer change
  eventKinds: [
    { kind: "revision_ready", source: { recordKind: "package_revisions", on: { column: "status", to: "ready" } } },
    { kind: "gate1_verdict", source: { recordKind: "decisions", on: { insert: true, where: { gate: 1 } } } },
    { kind: "gate2_verdict", source: { recordKind: "decisions", on: { insert: true, where: { gate: 2 } } } },
    { kind: "delivery_submitted", source: { recordKind: "submissions", on: { insert: true } } },
    { kind: "assessment_recorded", source: { recordKind: "assessments", on: { insert: true } } },
    { kind: "regeneration_proof_recorded", source: { recordKind: "proofs", on: { insert: true } } },
    { kind: "review_recorded", source: { recordKind: "reviews", on: { insert: true } } },
    { kind: "delivery_review_recorded", source: { recordKind: "submission_reviews", on: { insert: true } } },
    { kind: "independent_review_recorded", source: { recordKind: "independent_reviews", on: { insert: true } } },
    { kind: "finding_raised", source: { recordKind: "findings", on: { insert: true } } },
    { kind: "finding_resolution_recorded", source: { recordKind: "finding_resolutions", on: { insert: true } } },
    { kind: "review_finding_resolved", source: { recordKind: "review_finding_resolutions", on: { insert: true } } },
    { kind: "release_recorded", source: { recordKind: "releases", on: { insert: true } } },
    { kind: "membership_started", source: { recordKind: "memberships", on: { insert: true } } },
    { kind: "membership_ended", source: { recordKind: "memberships", on: { column: "effective_to", set: true } } },
    { kind: "approver_assigned", source: { recordKind: "approver_assignments", on: { insert: true } } },
    { kind: "approver_ended", source: { recordKind: "approver_assignments", on: { column: "effective_to", set: true } } },
    { kind: "evidence_reviewer_designated", source: { recordKind: "evidence_reviewer_designations", on: { insert: true } } },
    { kind: "evidence_reviewer_ended", source: { recordKind: "evidence_reviewer_designations", on: { column: "effective_to", set: true } } },
  ],
  readsStreamOf: [],
  terms: TERMS,
};

// Until revision v0.27 EVOLVE holds its identifier and name and nothing else (REQ-MOD-02).
const EVOLVE: ModuleEntry = {
  id: "evolve", name: "EVOLVE", switchable: true,
  screens: [], operations: [], jobs: [], recordKinds: [], eventKinds: [], readsStreamOf: [], terms: [],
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
/** The module a path belongs to, or null for a path no entry declares. */
export function moduleOf(path: string, kinds: readonly EntryKind[], modules: readonly ModuleEntry[] = MODULES): ModuleEntry | null {
  return entriesOf(path, kinds, modules)[0] ?? null;
}

/** Each switchable module's state, read from the database's one state function `module_state(p_module)` (ADR-014 point 2,
 *  DEC-248 clause 2; migration 0143, T-MOD01-02); null when any read fails. Nothing here computes a default. */
export async function moduleStates(db: SupabaseClient, ids: readonly string[]): Promise<Record<string, ModuleState> | null> {
  const reads = await Promise.all(ids.map((id) => db.rpc("module_state", { p_module: id })));
  const out: Record<string, ModuleState> = {};
  for (const [i, r] of reads.entries()) {
    if (r.error || !(MODULE_STATES as readonly unknown[]).includes(r.data)) return null;
    out[ids[i]] = r.data as ModuleState;
  }
  return out;
}

/** S switches a module on or off (set_module_state, migration 0143; the authority is there, this module carries none). The answer
 *  names the state the server holds after the call: `set` with the new state, or `unchanged` when it already was. */
export async function setModuleState(db: SupabaseClient, a: { module: string; state: unknown; actorId: string; requestId: string }) {
  if (!(MODULE_STATES as readonly unknown[]).includes(a.state)) throw new DomainError("UNPROCESSABLE", "state must be on or off");
  const { data, error } = await db.rpc("set_module_state", { p_module: a.module, p_state: a.state, p_actor: a.actorId, p_request_id: a.requestId });
  if (error) throw fromPostgres(error);
  return data as { status: "set" | "unchanged"; module: string; state: ModuleState; set_at?: string };
}
