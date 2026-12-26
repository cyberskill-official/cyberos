// The GOD record's entries as the screens show them (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-06, REQ-GOD-08, AC-GOD-02 badge part,
// AC-GOD-03 readers part; §13 vocabulary: the screens say "override act" and "override record" for GOD, AC-55). Read from the server
// (god_record_view, god_entries_for_project; migration 0149), never computed here: the record screen /god lists every entry for the
// organization owner and the holders; a project's Records tab lists the entries whose subject is in it for its members; and the
// badge shows an act wherever the evidence of the rule it set aside would have appeared (a delivery version's acceptance). Each
// entry's statement is the text the database kept, shown line by line, each name bounded by its quoting as the statement screen
// bounds it (statement.ts); codes, identifiers and fingerprints sit inside expandable detail (AC-70).
import { declaredCodeSentence, GOD_JOB_ROUTE_KIND, GOD_JOB_ROUTE_NAME, GOD_RECORD_KIND_NAMES, type GodEntryKind } from "@/domain/god";
import type { GodEntry } from "@/ops/godRecord";
import { when } from "@/ui/ItemList";
import { Panel, sha } from "@/ui/Shell";
import { isNameLine, isRiskLine, nameSegments, statementSections } from "./statement";
import { CorrectionForm } from "./CorrectionForm";

/** What each entry kind is, in plain words. */
export const ENTRY_KIND_TEXT: Record<GodEntryKind, string> = {
  grant: "Override right granted",
  revocation: "Override right revoked",
  act: "Override act applied",
  correction: "Correction of an earlier entry",
  carried: "Carried from before the override record",
  credential: "An agent's credential rotated (the right unchanged)",
  restore: "Restored from a backup",
};
const kindText = (k: string) => (k in ENTRY_KIND_TEXT ? ENTRY_KIND_TEXT[k as GodEntryKind] : k);
/** A rule an entry names, by its plain sentence; an unknown code by itself. An old entry can name a code that no act sets aside now. */
const ruleText = (code: string) => declaredCodeSentence(code) ?? code;
/** A record kind by its plain name; anything else as stored. */
// the installation by its declared plain name, with no id (GOD_RECORD_KIND_NAMES; DEC-385 S2), and a run_job act's job route, which is
// no record kind, in plain words (ADR-016 point 1a; T-GOD02-04a): neither entry records a subject id
const recordKind = (k: string | null) => (k === null ? "nothing" : (GOD_RECORD_KIND_NAMES as Record<string, string>)[k]
  ?? (k === "backup" ? "a backup" : k === GOD_JOB_ROUTE_KIND ? GOD_JOB_ROUTE_NAME : k));
const who = (name: string | null, kind?: string | null) => (name === null ? "nobody named" : `${name}${kind === "service" ? " (an agent)" : ""}`);

/** One line of a kept statement: on a line that holds names, each name inside its own isolated span, as the statement screen
 *  shows it; a warning in strong text, as there (T-GOD03-06); any other line as text. */
function StatementLine({ title, text }: { title: Parameters<typeof isNameLine>[0]; text: string }) {
  if (isRiskLine(text)) return <strong data-statement-risk>{text}</strong>;
  const segments = isNameLine(title, text) ? nameSegments(text) : null;
  if (segments === null) return <>{text}</>;
  return <>{segments.map((s, i) => s.name ? <span key={i} data-statement-name>&quot;<bdi>{s.text}</bdi>&quot;</span> : s.text)}</>;
}

/** The statement an entry keeps, in its parts when it has them, else line by line (a carried entry's note, a restore's). */
function KeptStatement({ text }: { text: string }) {
  const { head, parts, missing } = statementSections(text);
  if (parts.length === 0) return <p className="app-tight">{text.split("\n").map((l, i) => <span key={i}>{l}<br /></span>)}</p>;
  return <div data-kept-statement>
    <ul>{head.map((l, i) => <li key={i}><StatementLine title={null} text={l} /></li>)}</ul>
    {parts.map((p) => <div key={p.title}><strong>{p.title}</strong><ul>{p.lines.map((l, i) => <li key={i}><StatementLine title={p.title} text={l} /></li>)}</ul></div>)}
    {missing.length > 0 && <p><small>This kept statement lacks: {missing.join(", ")}.</small></p>}
  </div>;
}

/** One correction beside the entry it corrects (REQ-GOD-06; revision v0.26.8): who recorded it and when, the reason, and only the
 *  fields it corrects; identifiers and fingerprints in expandable detail. */
function CorrectionItem({ c }: { c: GodEntry }) {
  const changed = [
    c.holder_id !== null && `the holder is ${who(c.holder, c.holder_kind)}`,
    c.holder_id === null && c.holder_kind !== null && `the holder is ${c.holder_kind === "service" ? "an agent" : "a person"}`,
    c.granter_id !== null && `the right was granted by ${c.granter ?? "nobody named"}`,
    c.rule_codes.length > 0 && `the rules set aside are: ${c.rule_codes.map(ruleText).join("; ")}`,
    c.subject_kind !== null && `the subject is ${recordKind(c.subject_kind)}`,
    c.operation !== null && "the operation is another one",
    c.subject_id !== null && c.subject_kind === null && "the subject is another record of the same kind",
    c.subject_sha256 !== null && "the subject's fingerprint is another one",
    c.before_sha256 !== null && "the fingerprint of what was there before is another one",
  ].filter((x): x is string => typeof x === "string");
  return (
    <li data-god-entry={c.seq} data-entry-kind="correction" data-cites={c.cites_seq ?? undefined}>
      <strong>Correction</strong> — entry {c.seq}, {when(c.occurred_at)}, by {who(c.approver)}
      <div>Reason: {c.statement}</div>
      <div>{changed.length === 0 ? "It corrects no field; the reason says what it corrects." : `It says that ${changed.join("; ")}.`}</div>
      <details>
        <summary>Corrected fields, codes and fingerprints</summary>
        <ul>
          {c.operation && <li>Operation: <code>{c.operation}</code></li>}
          {c.holder_id && <li>Holder: <code>{c.holder_id}</code></li>}
          {c.granter_id && <li>Granter: <code>{c.granter_id}</code></li>}
          {c.rule_codes.length > 0 && <li>Rule codes: {c.rule_codes.map((x) => <code key={x}>{x} </code>)}</li>}
          {(c.subject_kind !== null || c.subject_id !== null) && <li>Subject: {c.subject_kind ? <code>{c.subject_kind}</code> : null} {c.subject_id ? <code>{c.subject_id}</code> : null}</li>}
          {c.subject_sha256 && <li>Subject: {sha(c.subject_sha256, "subject fingerprint")}</li>}
          {c.before_sha256 && <li>Before the act: {sha(c.before_sha256, "fingerprint of what was there")}</li>}
          {c.statement_sha256 && <li>Reason: {sha(c.statement_sha256, "reason fingerprint")}</li>}
          <li>Cites entry {c.cites_seq}</li>
          <li>Chain: {sha(c.prev_sha256, "previous entry")} {sha(c.entry_sha256, "this entry")}</li>
        </ul>
      </details>
    </li>
  );
}

/** One entry: what it is, who, when, the rules, the subject, and in detail the statement and the chain. Beside it, each correction
 *  that cites it, and for the organization owner the control that records one (revision v0.26.8). */
export function GodEntryItem({ e, corrections = [], canCorrect = false }: { e: GodEntry; corrections?: GodEntry[]; canCorrect?: boolean }) {
  return (
    <li data-god-entry={e.seq} data-entry-kind={e.entry_kind}>
      <strong>{kindText(e.entry_kind)}</strong> — entry {e.seq}, {when(e.occurred_at)}
      <div>Holder: {who(e.holder, e.holder_kind)}{e.granter ? ` · granted the right by ${e.granter}` : ""} · Approver: {who(e.approver)}</div>
      {e.rule_codes.length > 0 && <div>Rules set aside: <ul>{e.rule_codes.map((c) => <li key={c}>{ruleText(c)}</li>)}</ul></div>}
      {e.subject_kind !== null && <div>Subject: {recordKind(e.subject_kind)}{e.content_gone ? " — the act deleted it; the record keeps only its fingerprint" : ""}</div>}
      <details>
        <summary>Statement, codes and fingerprints</summary>
        {e.statement !== null ? <KeptStatement text={e.statement} /> : <p><em>No statement kept.</em></p>}
        <ul>
          {e.operation && <li>Operation: <code>{e.operation}</code></li>}
          {e.rule_codes.length > 0 && <li>Rule codes: {e.rule_codes.map((c) => <code key={c}>{c} </code>)}</li>}
          {e.subject_kind !== null && <li>Subject: <code>{e.subject_kind}</code> {e.subject_id ? <code>{e.subject_id}</code> : null} {sha(e.subject_sha256, "subject fingerprint")}</li>}
          {e.before_sha256 && <li>Before the act: {sha(e.before_sha256, "fingerprint of what was there")}</li>}
          {e.statement_sha256 && <li>Statement: {sha(e.statement_sha256, "statement fingerprint")}</li>}
          {e.cites_seq !== null && <li>Cites entry {e.cites_seq}</li>}
          <li>Chain: {sha(e.prev_sha256, "previous entry")} {sha(e.entry_sha256, "this entry")}</li>
        </ul>
      </details>
      {corrections.length > 0 && <div data-corrections={e.seq}>Corrections of this entry:<ul>{corrections.map((c) => <CorrectionItem key={c.seq} c={c} />)}</ul></div>}
      {canCorrect && <CorrectionForm seq={e.seq} />}
    </li>
  );
}

/** The entries with each correction beside the entry it corrects (REQ-GOD-06: whoever reads an entry reads each correction that
 *  cites it; god_entries_for_project gives a project's members both). Grouped by the root the server sends with each entry
 *  (root_seq, from god_entry_chain; state audit of T-GOD02-08, L-2), never by a chain walked here. A correction whose root is not
 *  listed stays out of the list. The server sends whole groups, so this does not occur. */
export function groupCorrections(entries: GodEntry[]): Array<{ entry: GodEntry; corrections: GodEntry[] }> {
  const out = new Map<number, { entry: GodEntry; corrections: GodEntry[] }>();
  for (const e of entries) if (e.root_seq === e.seq) out.set(e.seq, { entry: e, corrections: [] });
  for (const e of entries) if (e.root_seq !== e.seq) out.get(e.root_seq)?.corrections.push(e);
  return [...out.values()];
}

/** A list of entries, newest first, in a panel; each correction beside the entry it corrects. */
export function GodEntryList({ entries, title, empty, canCorrect = false }: { entries: GodEntry[]; title: string; empty: string; canCorrect?: boolean }) {
  const groups = groupCorrections(entries);
  return (
    <Panel title={title}>
      <p>{entries.length} entries; never changed or deleted. A correction is a new entry, shown beside the entry it corrects.</p>
      {entries.length === 0 ? <p>{empty}</p> : <ul data-god-entries>{[...groups].reverse().map((g) =>
        <GodEntryItem key={g.entry.seq} e={g.entry} corrections={g.corrections} canCorrect={canCorrect} />)}</ul>}
    </Panel>
  );
}

/** The badge where the set-aside rule's evidence appears (AC-GOD-02; D-026, AC-34: never silent): each override act whose subject
 *  is this record, with the rules it set aside, its holder, its approver and its time; the entry one click away. */
export function GodBadges({ entries, subjectKind, subjectId, decision }: { entries: GodEntry[]; subjectKind: string; subjectId: string; decision: string }) {
  // an act whose subject a correction changed to this record shows here too, with its corrections (revision v0.26.8, REQ-GOD-06).
  // The subject is the kind and the id each entry names after the corrections before it, as the server's chain reads them (L-2)
  const names = (e: GodEntry) => e.chain_subject_kind === subjectKind && e.chain_subject_id === subjectId;
  const groups = groupCorrections(entries).filter((g) => g.entry.entry_kind === "act" && (names(g.entry) || g.corrections.some(names)));
  if (groups.length === 0) return null;
  return <>{groups.map(({ entry: e, corrections }) => (
    <details key={e.seq} className="app-inline-block" data-god-badge={e.seq}>
      <summary className="app-tag app-tag-summary">
        {decision} — {e.rule_codes.map(ruleText).join("; ")} set aside by an override act of {who(e.holder, e.holder_kind)}, approved by {who(e.approver)} ({when(e.occurred_at)})</summary>
      <ul><GodEntryItem e={e} corrections={corrections} /></ul>
    </details>))}</>;
}
