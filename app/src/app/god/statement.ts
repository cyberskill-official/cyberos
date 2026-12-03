// The statement of the risks as the screen shows it (T-GOD02-03; spec SPEC v0.18 REQ-GOD-04, §13 "Statement of the risks"): the
// text the database built and keeps, with its digest, read back from the server and split at the five declared headings
// (god.ts GOD_STATEMENT_PARTS), never rebuilt or reworded here, so what the approver reads is what the digest names.
import { GOD_ACT_STATES, GOD_STATEMENT_PARTS, type GodActState } from "@/domain/god";

export type StatementSection = { title: (typeof GOD_STATEMENT_PARTS)[number]; lines: string[] };
/** The lines before the first part (who proposes, who approves) and each of the five parts in order; a part the text lacks is
 *  reported as missing, so a statement without one is never shown as complete. */
export function statementSections(text: string): { head: string[]; parts: StatementSection[]; missing: string[] } {
  const lines = text.split("\n");
  const at = GOD_STATEMENT_PARTS.map((t, i) => lines.indexOf(`${i + 1}. ${t}`));
  const missing = GOD_STATEMENT_PARTS.filter((_, i) => at[i] < 0);
  const first = Math.min(...at.filter((i) => i >= 0), lines.length);
  const head = lines.slice(0, first).filter((l) => l.trim());
  const parts = GOD_STATEMENT_PARTS.flatMap((title, i) => {
    if (at[i] < 0) return [];
    const end = at.slice(i + 1).find((j) => j > at[i]) ?? lines.length;
    return [{ title, lines: lines.slice(at[i] + 1, end).filter((l) => l.trim()) }];
  });
  return { head, parts, missing };
}

/** What the screen says of an act's state, the state as the server holds it (DEC-248 clause 4). */
export const ACT_STATE_TEXT: Record<GodActState, string> = {
  proposed: "Proposed: nothing has changed. It waits for its approver to approve the statement below, or to cancel it.",
  applying: "Being applied now.",
  applied: "Applied: the act ran and its entry is in the override record.",
  cancelled: "Cancelled: nothing changed and no entry was added.",
  stale: "Stale: the holding or the subject changed after the statement was made, so nothing changed and no entry was added. Propose the act again to approve a new statement.",
};
export const isActState = (s: unknown): s is GodActState => typeof s === "string" && (GOD_ACT_STATES as readonly string[]).includes(s);
