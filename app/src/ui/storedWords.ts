// The words that a screen shows for a stored value (state audit L-11; DEC-248 clause 1). A screen never prints the stored value of these
// sets. The keys are the sets of src/domain/valueSets.ts and source.ts, so the compiler refuses a set with a value that has no word.
import type { AssumptionStatus, ContributionKind, ConversationStatus, DeclarationRole, ExportKind, FindingSeverity, FindingStatus, LessonStatus, MigrationStep, Source } from "@/domain/valueSets";
import type { ELIG } from "@/domain/source";

/** The words of a value. A value outside the set is shown as stored. */
const words = <T extends string>(map: Record<T, string>) => (v: string): string => (Object.hasOwn(map, v) ? map[v as T] : v);

export const ASSUMPTION_TEXT: Record<AssumptionStatus, string> = { visible: "visible", confirmed: "confirmed", retracted: "retracted" };
export const CONTRIBUTION_TEXT: Record<ContributionKind, string> = { authored: "authored it", applied: "applied it", directed: "directed it" };
export const CONVERSATION_TEXT: Record<ConversationStatus, string> = { open: "open", closed: "closed" };
export const DECLARATION_ROLE_TEXT: Record<DeclarationRole, string> = { contributor: "contributor", operator: "operated an agent" };
export const ELIGIBILITY_TEXT: Record<(typeof ELIG)[number], string> = { eligible: "eligible", ineligible: "not eligible", retired: "retired", unavailable: "unavailable" };
export const EXPORT_KIND_TEXT: Record<ExportKind, string> = { "task-bundle": "task bundle", "project-archive": "project archive", handoff: "handoff", "review-bundle": "review bundle" };
export const FINDING_STATUS_TEXT: Record<FindingStatus, string> = { open: "open", resolved: "resolved", reopened: "reopened" };
export const LESSON_TEXT: Record<LessonStatus, string> = { proposed: "proposed", "adopted-in-revision": "adopted in a revision", declined: "declined" };
export const MIGRATION_STEP_TEXT: Record<MigrationStep, string> = { dry_run: "dry run", failed: "failed dry run", applied: "applied", rolled_back: "rolled back" };
export const SEVERITY_TEXT: Record<FindingSeverity, string> = { blocking: "blocking", non_blocking: "non-blocking" };
export const SOURCE_TEXT: Record<Source, string> = { manual: "manual", ai: "AI" };

export const assumptionText = words(ASSUMPTION_TEXT);
export const contributionText = words(CONTRIBUTION_TEXT);
export const conversationText = words(CONVERSATION_TEXT);
export const declarationRoleText = words(DECLARATION_ROLE_TEXT);
export const eligibilityText = words(ELIGIBILITY_TEXT);
export const exportKindText = words(EXPORT_KIND_TEXT);
export const findingStatusText = words(FINDING_STATUS_TEXT);
export const lessonText = words(LESSON_TEXT);
export const migrationStepText = words(MIGRATION_STEP_TEXT);
export const severityText = words(SEVERITY_TEXT);
export const sourceText = words(SOURCE_TEXT);
