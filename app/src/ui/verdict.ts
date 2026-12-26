// A gate verdict as every screen shows it: one word for one verdict (e2ebase-review-lows item 2). The verdicts are the values of
// decisions.verdict (its check constraint in the schema snapshot; tests/ui/verdict_text.test.ts holds the two together).
export const VERDICTS = ["approve", "accept", "reject"] as const;
export type Verdict = (typeof VERDICTS)[number];
export const VERDICT_TEXT: Record<Verdict, string> = { approve: "APPROVED", accept: "ACCEPTED", reject: "REJECTED" };
/** The shown word of a verdict; a value outside the declaration is shown as stored, in capitals. */
export const verdictText = (v: string): string => (Object.hasOwn(VERDICT_TEXT, v) ? VERDICT_TEXT[v as Verdict] : v.toUpperCase());

// An assessment's verdict, in the same way: the values of assessments.verdict, and one function for its words on every screen.
export const ASSESSMENT_VERDICTS = ["satisfied", "not_satisfied"] as const;
export type AssessmentVerdict = (typeof ASSESSMENT_VERDICTS)[number];
export const ASSESSMENT_TEXT: Record<AssessmentVerdict, string> = { satisfied: "satisfied", not_satisfied: "not satisfied" };
/** The shown words of an assessment's verdict; a value outside the declaration is shown as stored. */
export const assessmentText = (v: string): string => (Object.hasOwn(ASSESSMENT_TEXT, v) ? ASSESSMENT_TEXT[v as AssessmentVerdict] : v);

/** The words for `counts`, of an independent review (DEC-416), the same on the revision page, the delivery page and the trace. */
export const reviewCounts = (counts: boolean) => counts ? "counts at the gate" : "does not count at the gate";
/** Another independent review is necessary for this person. A person can record the verdict for the organization owner. An independent
 *  review that names this person counts for the owner. It does not count for this person when the person has a part in the subject
 *  (holder_review_condition_met, 0206). `met` is the view's review_condition_met, which has both conditions. When a review counts and
 *  `met` is false, only the condition of this person is open. */
export const needsOtherReview = (v: { met: boolean; decided: boolean; reviews: Array<{ counts: boolean }> }) =>
  !v.met && !v.decided && v.reviews.some((r) => r.counts);
