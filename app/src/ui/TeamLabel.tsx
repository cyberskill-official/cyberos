import { CASE_TEXT, LABEL_TEXT, type TeamCase, type TeamLabel as Label } from "@/domain/team";
// The team-size label beside a verdict (REQ-TEAM-06; ADR-013 point 6), in team.ts's words: what happened, never an override, so never
// the override badge's style or count. A verdict with no label (before 0125, or a bootstrap load) and a full-separation verdict show
// nothing; a two-person Gate 1 verdict shows a label only when a review was recorded.
/** A verdict's label as the views give it (team_label_view, migration 0127): the stored label, its gate, the independent reviewer's
 *  identity and the names of the people it lists, by id. */
export type TeamLabelView = { label: Label; gate: number; reviewer: string | null; names: Record<string, string> };

export function labelText(v: TeamLabelView | null | undefined): string | null {
  if (!v) return null;
  const { label: l, gate } = v; const names = (ids: string[]) => ids.map((id) => v.names[id] ?? id).join(", ");
  if (l.case === "one") return `${LABEL_TEXT.one}; ${v.reviewer ? LABEL_TEXT.oneByReview(v.reviewer) : LABEL_TEXT.oneByOverride}`;
  if (l.case !== "two") return null;
  if (gate === 2) return [l.assessed_by.length ? LABEL_TEXT.twoAssessed(names(l.assessed_by)) : CASE_TEXT.two,
    ...(l.reviewed_by.length ? [LABEL_TEXT.alsoReviewed(names(l.reviewed_by))] : [])].join(", ");
  return l.reviewed_by.length ? LABEL_TEXT.twoReviewed(names(l.reviewed_by)) : null;
}

/** The case a gate not yet taken will apply (My work's decide and accept items), in the label's words. */
export const pendingText = (c: TeamCase | null | undefined) => (c === "one" ? LABEL_TEXT.one : c === "two" ? CASE_TEXT.two : null);

export function TeamLabel({ view, pending }: { view?: TeamLabelView | null; pending?: TeamCase | null }) {
  const text = view !== undefined ? labelText(view) : pendingText(pending);
  return text ? <small data-team-label={view?.label.case ?? pending}> ({text})</small> : null;
}
