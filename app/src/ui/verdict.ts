// A gate verdict as every screen shows it: one word for one verdict (e2ebase-review-lows item 2). The verdicts are the values of
// decisions.verdict (its check constraint in the schema snapshot; tests/ui/verdict_text.test.ts holds the two together).
export const VERDICTS = ["approve", "accept", "reject"] as const;
export type Verdict = (typeof VERDICTS)[number];
export const VERDICT_TEXT: Record<Verdict, string> = { approve: "APPROVED", accept: "ACCEPTED", reject: "REJECTED" };
/** The shown word of a verdict; a value outside the declaration is shown as stored, in capitals. */
export const verdictText = (v: string): string => (Object.hasOwn(VERDICT_TEXT, v) ? VERDICT_TEXT[v as Verdict] : v.toUpperCase());
