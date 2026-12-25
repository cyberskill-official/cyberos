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
/** A person records the verdict for the organization owner, has a part in the subject, and an independent review counts for the owner only,
 *  because it names this person (holder_review_condition_met, 0206). `met` is the view's review_condition_met, with both conditions: a
 *  review counts and it is false, so only the condition of this person is open. */
export const needsOtherReview = (v: { met: boolean; decided: boolean; reviews: Array<{ counts: boolean }> }) =>
  !v.met && !v.decided && v.reviews.some((r) => r.counts);
