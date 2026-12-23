// A package revision's status as every screen shows it (sm-audit-lows, class 2; DEC-248 clause 1). The statuses are the values of
// package_revisions_status_check; tests/ui/revision_status.test.ts holds the two together. The words say what the status means for
// the reader, so a screen never shows the stored value.
export const REVISION_STATUSES = ["draft", "ready", "approved", "superseded"] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];
export const REVISION_STATUS_TEXT: Record<RevisionStatus, string> = {
  draft: "draft", ready: "ready for plan approval", approved: "approved", superseded: "replaced by a newer approved revision",
};
/** The words of a status; a value outside the declaration is shown as stored. */
export const revisionStatusText = (v: string): string => (Object.hasOwn(REVISION_STATUS_TEXT, v) ? REVISION_STATUS_TEXT[v as RevisionStatus] : v);
