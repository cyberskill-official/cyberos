// The GOD record's entries as the screens show them (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-06, REQ-GOD-08, AC-GOD-02 badge part,
// AC-GOD-03 readers part; §13 vocabulary: the screens say "override act" and "override record" for GOD, AC-55). Read from the server
// (god_record_view, god_entries_for_project; migration 0149), never computed here: the record screen /god lists every entry for the
// organization owner and the holders; a project's Records tab lists the entries whose subject is in it for its members; and the
// badge shows an act wherever the evidence of the rule it set aside would have appeared (a delivery version's acceptance). Each
// entry's statement is the text the database kept, shown line by line, each name bounded by its quoting as the statement screen
// bounds it (statement.ts); codes, identifiers and fingerprints sit inside expandable detail (AC-70).
import { godRuleCodes, GOD_JOB_ROUTE_KIND, GOD_JOB_ROUTE_NAME, GOD_RECORD_KIND_NAMES, type GodEntryKind } from "@/domain/god";
import type { GodEntry } from "@/ops/godRecord";
import { when } from "@/ui/ItemList";
import { Panel, sha } from "@/ui/Shell";
import { isNameLine, nameSegments, statementSections } from "./statement";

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
/** A rule an entry names, by its plain sentence; an unknown code by itself. */
const ruleText = (code: string) => godRuleCodes()[code]?.sentence ?? code;
/** A record kind by its plain name; anything else as stored. */
// the installation by its declared plain name, with no id (GOD_RECORD_KIND_NAMES; DEC-385 S2), and a run_job act's job route, which is
// no record kind, in plain words (ADR-016 point 1a; T-GOD02-04a): neither entry records a subject id
const recordKind = (k: string | null) => (k === null ? "nothing" : (GOD_RECORD_KIND_NAMES as Record<string, string>)[k]
  ?? (k === "backup" ? "a backup" : k === GOD_JOB_ROUTE_KIND ? GOD_JOB_ROUTE_NAME : k));
const who = (name: string | null, kind?: string | null) => (name === null ? "nobody named" : `${name}${kind === "service" ? " (an agent)" : ""}`);

/** One line of a kept statement: on a line that holds names, each name inside its own isolated span, as the statement screen
 *  shows it; any other line as text. */
function StatementLine({ title, text }: { title: Parameters<typeof isNameLine>[0]; text: string }) {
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

/** One entry: what it is, who, when, the rules, the subject, and in detail the statement and the chain. */
export function GodEntryItem({ e }: { e: GodEntry }) {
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
    </li>
  );
}

/** A list of entries, newest first, in a panel. */
export function GodEntryList({ entries, title, empty }: { entries: GodEntry[]; title: string; empty: string }) {
  return (
    <Panel title={title}>
      <p>{entries.length} entries; never changed or deleted.</p>
      {entries.length === 0 ? <p>{empty}</p> : <ul data-god-entries>{[...entries].reverse().map((e) => <GodEntryItem key={e.seq} e={e} />)}</ul>}
    </Panel>
  );
}

/** The badge where the set-aside rule's evidence appears (AC-GOD-02; D-026, AC-34: never silent): each override act whose subject
 *  is this record, with the rules it set aside, its holder, its approver and its time; the entry one click away. */
export function GodBadges({ entries, subjectId, decision }: { entries: GodEntry[]; subjectId: string; decision: string }) {
  const acts = entries.filter((e) => e.entry_kind === "act" && e.subject_id === subjectId);
  if (acts.length === 0) return null;
  return <>{acts.map((e) => (
    <details key={e.seq} className="app-inline-block" data-god-badge={e.seq}>
      <summary className="app-tag app-tag-summary">
        {decision} — {e.rule_codes.map(ruleText).join("; ")} set aside by an override act of {who(e.holder, e.holder_kind)}, approved by {who(e.approver)} ({when(e.occurred_at)})</summary>
      <ul><GodEntryItem e={e} /></ul>
    </details>))}</>;
}
