// The statement of the risks as the screen shows it (T-GOD02-03; spec SPEC v0.18 REQ-GOD-04, §13 "Statement of the risks"): the
// text the database built and keeps, with its digest, read back from the server and split at the five declared headings
// (god.ts GOD_STATEMENT_PARTS), never rebuilt or reworded here, so what the approver reads is what the digest names.
import { GOD_ACT_STATES, GOD_STATEMENT_LINE_PREFIXES, GOD_STATEMENT_PARTS, GOD_STATEMENT_TEXT, type GodActState } from "@/domain/god";

export type StatementSection = { title: (typeof GOD_STATEMENT_PARTS)[number]; lines: string[] };
/** The lines before the first part (who proposes, who approves) and each of the five parts in order; a part the text lacks is
 *  reported as missing, so a statement without one is never shown as complete. A heading counts only when its line occurs once
 *  and after the headings before it (review round 6, M1): a heading line that occurs twice, or out of order, is not trusted, its
 *  part reported missing, so the screen offers no approval. The database writes every stored name on one line (god_one_line),
 *  so a name cannot start a heading line; this is the screen's own check. */
export function statementSections(text: string): { head: string[]; parts: StatementSection[]; missing: string[] } {
  const lines = text.split("\n");
  let last = -1;
  const at = GOD_STATEMENT_PARTS.map((t, i) => {
    const h = `${i + 1}. ${t}`, j = lines.indexOf(h);
    if (j < 0 || j <= last || lines.indexOf(h, j + 1) >= 0) return -1;
    last = j; return j;
  });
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

/** One part's lines as the screen shows them (AC-55, AC-70; review round 1, H2): `shown` the plain sentences, `detail` the lines
 *  that name values (a rule's code, the subject and its fingerprint, the arguments by their parameter names, each dependent's key
 *  and fingerprint), which the screen keeps inside expandable detail. A rule line `- <code>: <sentence>` shows its sentence and
 *  keeps the whole line in the detail; every line of the text is in one of the two, none reworded. For the lines before the first
 *  part (`title` null): the first line and the standing statement's fingerprint are detail. */
export function shownLines(title: StatementSection["title"] | null, lines: string[]): { shown: string[]; detail: string[] } {
  const shown: string[] = [], detail: string[] = [];
  const P = GOD_STATEMENT_LINE_PREFIXES;
  let dependents = false;
  for (const l of lines) {
    const rule = /^- (\S+): (.+)$/.exec(l);
    if (title === null && (l.startsWith(P.first) || l.startsWith(P.standing))) detail.push(l);
    else if ((title === GOD_STATEMENT_PARTS[0] || title === GOD_STATEMENT_PARTS[2]) && rule) { shown.push(rule[2]); detail.push(l.slice(2)); }
    else if (title === GOD_STATEMENT_PARTS[1] && (l.startsWith(P.subject) || l.startsWith(P.with))) detail.push(l);
    else if (title === GOD_STATEMENT_PARTS[1] && dependents && l.startsWith("- ")) detail.push(l.slice(2));
    else { shown.push(l.replace(/^- /, "")); if (l === GOD_STATEMENT_TEXT.dependents) dependents = true; }
  }
  return { shown, detail };
}

/** What the screen says of an act's state, the state as the server holds it (DEC-248 clause 4). */
export const ACT_STATE_TEXT: Record<GodActState, string> = {
  proposed: "Proposed: nothing has changed. It waits for its approver to approve the statement below, or to cancel it.",
  applying: "Being applied now.",
  applied: "Applied: the act ran and its entry is in the override record.",
  cancelled: "Cancelled: nothing changed and no entry was added.",
  stale: "Stale: the holding, the subject or what the statement lists changed after the statement was made, so nothing changed and no entry was added. Propose the act again to approve a new statement.",
};
export const isActState = (s: unknown): s is GodActState => typeof s === "string" && (GOD_ACT_STATES as readonly string[]).includes(s);
