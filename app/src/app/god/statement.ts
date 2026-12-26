// The statement of the risks as the screen shows it (T-GOD02-03; spec SPEC v0.18 REQ-GOD-04, §13 "Statement of the risks"): the
// text the database built and keeps, with its digest, read back from the server and split at the five declared headings
// (god.ts GOD_STATEMENT_PARTS), never rebuilt or reworded here, so what the approver reads is what the digest names.
import { GOD_ACT_STATES, GOD_RISK_TEXT, GOD_STATEMENT_LINE_PREFIXES, GOD_STATEMENT_PARTS, GOD_STATEMENT_SUBJECT_TEXT, GOD_STATEMENT_TEXT, type GodActApprovalState, type GodActState, type GodActUseState } from "@/domain/god";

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
  // a line that holds names and whose quoting does not parse is not trusted: reported missing, so the screen offers no approval
  // (review round 11, B-L1 and B-L2)
  const unbounded = [...head.map((l) => [null, l] as const), ...parts.flatMap((p) => p.lines.map((l) => [p.title, l] as const))]
    .filter(([t, l]) => isNameLine(t, l) && nameSegments(l) === null).map(([t, l]) => unboundedNames(t, l));
  return { head, parts, missing: [...missing, ...new Set(unbounded)] };
}

/** The text the screen reports, in place of a part, for a line holding names whose quoting does not parse. */
export const unboundedNames = (title: StatementSection["title"] | null, line: string) =>
  title === GOD_STATEMENT_PARTS[1] ? "words the screen can bound on the standing statement's line"
    : `names the screen can bound on the ${title === null ? (line.startsWith(GOD_STATEMENT_LINE_PREFIXES.first) ? "first" : "approver") : "people"} line`;

/** The lines the database writes stored names on, each name quoted by god_quote (review round 11, B-L1): the first line (the
 *  holder), the approver line naming the directing person or the approver of record, and part 4's People line (the project and its members, or the person).
 *  Part 2's line with the granter's words of a standing statement has the same quoting (T-GOD03-06), so the same bound shows
 *  where the words start and end. */
export function isNameLine(title: StatementSection["title"] | null, line: string): boolean {
  if (title === null) return line.startsWith(GOD_STATEMENT_LINE_PREFIXES.first) || (line.startsWith("Approver: ") && line.includes(" That person: "));
  return (title === GOD_STATEMENT_PARTS[3] && line.startsWith("People: ")) || (title === GOD_STATEMENT_PARTS[1] && line.startsWith(GOD_STATEMENT_LINE_PREFIXES.words));
}

export type NameSegment = { text: string; name: boolean };
/** A name line split at the exact quoting god_quote writes (review round 11, B-L1 and B-L2): a `"`, then any run of `""` or of
 *  characters other than `"`, then the closing `"`; each name with its `""` read as one `"`. The screen bounds each name by this
 *  structure, never by what its characters look like. A `"` never closed (the line holds an odd count of `"`) does not parse:
 *  null. */
export function nameSegments(line: string): NameSegment[] | null {
  const out: NameSegment[] = [];
  let plain = "", i = 0;
  while (i < line.length) {
    if (line[i] !== '"') { plain += line[i++]; continue; }
    let name = "", j = i + 1, closed = false;
    while (j < line.length) {
      if (line[j] !== '"') { name += line[j++]; continue; }
      if (line[j + 1] === '"') { name += '"'; j += 2; continue; }
      closed = true; break;
    }
    if (!closed) return null;
    if (plain) out.push({ text: plain, name: false });
    out.push({ text: name, name: true });
    plain = ""; i = j + 1;
  }
  if (plain) out.push({ text: plain, name: false });
  return out;
}

/** A value line of part 2 split around its free text (review round 12, L3): the With line's arguments, or a dependent's key between
 *  its kind and its fingerprint (`<kind> <key>: <sha256>`, as the detail shows it). These lines carry no name bound; the screen only
 *  isolates the free text in <bdi>. Null for any other line. */
export function valueSegments(title: StatementSection["title"] | null, line: string): { before: string; free: string; after: string } | null {
  if (title !== GOD_STATEMENT_PARTS[1]) return null;
  if (line.startsWith(GOD_STATEMENT_LINE_PREFIXES.with)) return { before: GOD_STATEMENT_LINE_PREFIXES.with, free: line.slice(GOD_STATEMENT_LINE_PREFIXES.with.length), after: "" };
  const dep = /^(\S+ )(.*)(: [0-9a-f]{64})$/.exec(line);
  return dep ? { before: dep[1], free: dep[2], after: dep[3] } : null;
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
    else { shown.push(l.replace(/^- /, "")); if (l === GOD_STATEMENT_TEXT.dependents || l === GOD_STATEMENT_SUBJECT_TEXT.reads) dependents = true; }
  }
  return { shown, detail };
}

/** A warning of the statement (REQ-GOD-04; T-GOD03-06): the screen shows this line in strong text. */
export const isRiskLine = (line: string): boolean => line === GOD_RISK_TEXT.lockOut || line === GOD_RISK_TEXT.auditLoss || line === GOD_RISK_TEXT.auditChange;

/** What the screen says of an act's state, the state as the server holds it (DEC-248 clause 4). */
export const ACT_STATE_TEXT: Record<GodActState, string> = {
  proposed: "Proposed: nothing has changed. The act runs only when its approver approves the statement below.",
  applying: "Being applied now.",
  applied: "Applied: its approver approved the statement, and its entry is in the override record.",
  cancelled: "Cancelled: nothing changed and no entry was added.",
  stale: "Stale: the holding, the subject or what the statement lists changed after the statement was made, so nothing changed and no entry was added. Propose the act again to approve a new statement.",
};
/** The same line for one act. No person approved the statement of an unattended act: the standing statement covers it (REQ-GOD-09;
 *  state audit of GOD, L-1). */
export const actStateText = (a: { state: GodActState; unattended: boolean }): string => a.state === "applied" && a.unattended
  ? "Applied at once under the standing statement of the agent's override right, and its entry is in the override record." : ACT_STATE_TEXT[a.state];
/** What the screen says of an applied act's use state, from the server (state audit of T-GOD02-08, M-1); none says nothing. */
export const ACT_USE_STATE_TEXT: Record<GodActUseState, string | null> = {
  none: null,
  unused: "Not used yet: the request that the act lets through has not come.",
  used: "Used: the request that the act lets through came, and the act cannot be used again.",
  lapsed: "Not used, and its time to be used ended: propose the act again.",
  holding_changed: "Not used, and it cannot be used: its holder's override right changed after the approval. Propose the act again.",
};
/** What the screen says of a proposed act's approval state for the reader, from the server (review round 1, M-1). The states that
 *  need no line say nothing: the token's state has its own line on the screen. */
export const ACT_APPROVAL_STATE_TEXT: Record<GodActApprovalState, string | null> = {
  not_proposed: null,
  not_approver: null,
  approver_not_admitted: "You are its approver, but you are not admitted now, so you cannot approve it. The organization owner admits a person again on the Organization screen. The owner does this for themselves too.",
  token_not_valid: null,
  holding_changed: "Its holder's override right changed after the proposal, so nobody can approve it. Cancel it, or propose it again.",
  secret_in_input: "An input of this act holds a secret value, so nobody can approve it. Cancel it, and propose it again without that value.",
  waits: "It waits for your approval: approve the statement below, or cancel the act.",
};
export const isActState = (s: unknown): s is GodActState => typeof s === "string" && (GOD_ACT_STATES as readonly string[]).includes(s);
