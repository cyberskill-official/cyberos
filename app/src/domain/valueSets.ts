// The value sets that the application and the database both hold (state audit L-10; DEC-248 clause 1). A set that another module declares
// is not here. Each list is the check constraint of its column, in the same order. tests/value_sets.test.ts holds the two equal.
// This file imports nothing. So a screen, a route and a server module can each read it.

/** The toolkits that a projection is made for: adapter_configs.adapter and adapter_migrations.adapter. */
export const TOOLKIT_ADAPTERS = ["speckit", "openspec"] as const;
export type ToolkitAdapter = (typeof TOOLKIT_ADAPTERS)[number];
/** adapter_migrations.step */
export const MIGRATION_STEPS = ["dry_run", "failed", "applied", "rolled_back"] as const;
export type MigrationStep = (typeof MIGRATION_STEPS)[number];
/** assumptions.status. A new assumption is visible, and a person sets one of the other two. */
export const ASSUMPTION_STATUSES = ["visible", "confirmed", "retracted"] as const;
export type AssumptionStatus = (typeof ASSUMPTION_STATUSES)[number];
export const ASSUMPTION_SET_STATUSES = ["confirmed", "retracted"] as const satisfies readonly AssumptionStatus[];
export type AssumptionSetStatus = (typeof ASSUMPTION_SET_STATUSES)[number];
/** authorizations.state: whether external work on a package is allowed. */
export const AUTHORIZATION_STATES = ["active", "paused"] as const;
export type AuthorizationState = (typeof AUTHORIZATION_STATES)[number];
/** context_selections.ref_type */
export const CONTEXT_REF_TYPES = ["draft", "object"] as const;
export type RefType = (typeof CONTEXT_REF_TYPES)[number];
/** contributions.kind */
export const CONTRIBUTION_KINDS = ["authored", "applied", "directed"] as const;
export type ContributionKind = (typeof CONTRIBUTION_KINDS)[number];
/** conversations.status */
export const CONVERSATION_STATUSES = ["open", "closed"] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];
/** device_attestations.runtime: what runs the model on a workstation. */
export const RUNTIMES = ["lmstudio", "ollama"] as const;
export type Runtime = (typeof RUNTIMES)[number];
/** exports.kind. A person asks for one of EXPORT_REQUEST_KINDS; a handoff is made by its own act. */
export const EXPORT_KINDS = ["task-bundle", "project-archive", "handoff", "review-bundle"] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];
export const EXPORT_REQUEST_KINDS = ["task-bundle", "project-archive", "review-bundle"] as const satisfies readonly ExportKind[];
export type ExportRequestKind = (typeof EXPORT_REQUEST_KINDS)[number];
/** findings.severity */
export const FINDING_SEVERITIES = ["blocking", "non_blocking"] as const;
export type FindingSeverity = (typeof FINDING_SEVERITIES)[number];
/** finding_resolutions.status. A finding with no resolution is open (FINDING_STATUSES). */
export const FINDING_RESOLUTIONS = ["resolved", "reopened"] as const;
export type FindingResolution = (typeof FINDING_RESOLUTIONS)[number];
export const FINDING_STATUSES = ["open", ...FINDING_RESOLUTIONS] as const;
export type FindingStatus = (typeof FINDING_STATUSES)[number];
/** lessons.status */
export const LESSON_STATUSES = ["proposed", "adopted-in-revision", "declined"] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];
/** overrides.subject_kind and independent_reviews.subject_kind */
export const SUBJECT_KINDS = ["revision", "delivery"] as const;
export type SubjectKind = (typeof SUBJECT_KINDS)[number];
/** objects.mirror_status */
export const MIRROR_STATUSES = ["pending", "mirrored", "failed"] as const;
export type MirrorStatus = (typeof MIRROR_STATUSES)[number];
/** profiles.route_class: a workstation of a person, or a cloud provider. */
export const ROUTE_CLASSES = ["local", "cloud"] as const;
export type RouteClass = (typeof ROUTE_CLASSES)[number];
/** proofs.verdict */
export const PROOF_VERDICTS = ["pass", "fail"] as const;
export type ProofVerdict = (typeof PROOF_VERDICTS)[number];
/** The source of a question, an assumption and a proposal. */
export const RECORD_SOURCES = ["manual", "ai"] as const;
export type Source = (typeof RECORD_SOURCES)[number];
/** recovery_claims.status. The counts of an import name each one with "_" for "-" (src/domain/recovery.ts). */
export const RECOVERY_CLAIM_STATUSES = ["held", "differs", "claim", "claimed-before", "missing", "present", "bytes-verified"] as const;
/** recovery_imports.provenance */
export const RECOVERY_PROVENANCES = ["recorded-export", "operator-confirmed"] as const;
export type RecoveryProvenance = (typeof RECOVERY_PROVENANCES)[number];
/** submission_declarations.role */
export const DECLARATION_ROLES = ["contributor", "operator"] as const;
export type DeclarationRole = (typeof DECLARATION_ROLES)[number];

/** Whether a value from outside is in a set. */
export const inSet = <T extends string>(set: readonly T[], v: unknown): v is T => typeof v === "string" && (set as readonly string[]).includes(v);
