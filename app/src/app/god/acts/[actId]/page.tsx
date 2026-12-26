import { frameData, loadView } from "@/ui/load";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { when } from "@/ui/ItemList";
import { offScreen } from "@/ui/ModuleOff";
import type { GodActView } from "@/domain/godActs";
import { tokenStateText } from "@/domain/god";
import { ACT_APPROVAL_STATE_TEXT, ACT_USE_STATE_TEXT, actStateText, isActState, isNameLine, isRiskLine, nameSegments, shownLines, statementSections, valueSegments, type StatementSection } from "../../statement";
import { StatementActions } from "./StatementActions";
export const dynamic = "force-dynamic";

// The statement of the risks of one GOD act (T-GOD02-03; spec SPEC v0.18 REQ-GOD-04, REQ-GOD-11, §13 "Statement of the risks";
// ADR-016 point 3): for its holder, its approver and the organization owner. The act's state, the statement and its digest are read
// from the server (god_act_view), never computed here; the statement is the text the database built, shown in its five parts; the
// approver approves it by naming that digest, or the holder or the approver cancels it, through the shared action hook. Nothing
// changes until it is approved. Anyone else gets not found. Each part shows its plain sentences; the lines that name values (the
// first line, a rule's code, the subject and its fingerprint, the arguments, each dependent's key and fingerprint) are inside
// expandable detail (AC-55, AC-70; review round 1, H2), and the statement's fingerprint is the value its approver approves.
export default async function GodActPage({ params }: { params: Promise<{ actId: string }> }) {
  const moduleOff = await offScreen("/god/acts/[actId]"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03); the core's screen never off
  const { actId } = await params;
  const v = await loadView<GodActView>("god_act_view", { p_act: actId });
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} />;
  const a = v.data;
  const frame = await frameData();
  const { head, parts, missing } = statementSections(a.statement);
  const headLines = shownLines(null, head);
  return (
    <Shell frame={frame}>
      <h1>Statement of the risks</h1>
      <p data-purpose>An override act sets aside the rules named below. Read what it changes, whether it can be undone, who it affects and what the override record keeps; nothing changes until its approver approves this statement.</p>
      <p data-act-state={a.state}><strong>{isActState(a.state) ? actStateText({ state: a.state, unattended: a.unattended }) : `State: ${a.state}`}</strong></p>
      {/* The server gives the approval state of a proposed act for this reader (review round 1, M-1). An act that is out of date
          cannot be approved, so the line below about the change replaces this text (review 1a M-1 of batch D2). */}
      {a.stale_reason === null && ACT_APPROVAL_STATE_TEXT[a.approval_state] && <p data-act-approval-state={a.approval_state}>{ACT_APPROVAL_STATE_TEXT[a.approval_state]}</p>}
      {/* The server gives the use state of an applied act that a later request uses (state audit of T-GOD02-08, M-1). */}
      {ACT_USE_STATE_TEXT[a.use_state] && <p data-act-use-state={a.use_state}>{ACT_USE_STATE_TEXT[a.use_state]}{a.used_at ? ` (${when(a.used_at)})` : ""}</p>}
      {/* who acts is plain lines of the statement's head, with no box of its own, so the five parts of REQ-GOD-04 are the screen's
          five sections (structure rule: at most five; N2 e2e run and review L-5) */}
      <p id="who-acts"><strong>Who acts</strong></p>
      <ul aria-labelledby="who-acts">
        {/* each name in the same bounded span as the statement's, so a name cannot pass as the fallback or the agent wording (review round 12, L4) */}
        <li>Holder: <Name text={a.holder} />{a.holder_kind === "service" ? ", an agent" : ""}</li>
        {/* an unattended act's approver of record is a person, by name (REQ-GOD-09; revision v0.44, T-GOD02-10); no name when that account is gone */}
        <li>Approver: {a.approver === null ? "the approver of record of this agent's override right, through the standing statement" : <Name text={a.approver} />}</li>
        {/* a directed act's direction token, by its state from the server: only a valid token lets the act be approved (revision v0.26.8) */}
        {a.direction_token_state !== null && <li data-direction-token-state={a.direction_token_state}>Direction token: {tokenStateText(a.direction_token_state)}
          {a.direction_token_state !== "valid" && a.state === "proposed" ? ". The act cannot be approved; it can be cancelled." : ""}</li>}
        {a.entry_seq !== null && <li>Override record entry: {a.entry_seq}</li>}
      </ul>
      {headLines.shown.map((l, i) => <p key={i}><Line title={null} text={l} /></p>)}
      <Detail title={null} lines={headLines.detail} />
      {parts.map((p) => {
        const l = shownLines(p.title, p.lines);
        return (
          <Panel key={p.title} title={p.title}>
            <ul data-statement-part={p.title}>{l.shown.map((t, i) => <li key={i}>{isRiskLine(t) ? <strong data-statement-risk>{t}</strong> : <Line title={p.title} text={t} />}</li>)}</ul>
            <Detail title={p.title} lines={l.detail} />
          </Panel>
        );
      })}
      {a.stale_reason !== null && a.state === "proposed" && <p data-act-stale>Something this act depends on changed since it was proposed, so approving it would only mark it out of date. Cancel the act and propose it again.</p>}
      {missing.length > 0 && <p data-statement-incomplete>This statement lacks: {missing.join(", ")}. Do not approve it; cancel the act and propose it again.</p>}
      <p>Statement fingerprint: <code data-shown-value="subject to approve" data-statement-digest>{a.statement_sha256}</code></p>
      {(a.can_approve || a.can_cancel) && missing.length === 0 && (
        <StatementActions actId={a.act_id} digest={a.statement_sha256} canApprove={a.can_approve} canCancel={a.can_cancel} />)}
      {a.can_cancel && missing.length > 0 && <StatementActions actId={a.act_id} digest={a.statement_sha256} canApprove={false} canCancel />}
    </Shell>
  );
}

/** A part's lines that name values, inside expandable detail; nothing when it has none. */
function Detail({ title, lines }: { title: StatementSection["title"] | null; lines: string[] }) {
  if (lines.length === 0) return null;
  return <details data-statement-detail><summary>Codes and fingerprints</summary><ul>{lines.map((t, i) => <li key={i}><Line title={title} text={t} /></li>)}</ul></details>;
}

/** One line of the statement. On a line that holds names, each name is bounded by the quoting the database wrote, never by its
 *  characters: inside a span between its quotes, its text isolated in <bdi>, so a right-to-left name or a character that looks like
 *  a quote cannot move the line's punctuation or leave its span (review round 11, B-L1, B-L2). A name line that does not parse is
 *  reported missing by statementSections, and shown as the text it is. A value line of part 2 (the With line, a dependent's key)
 *  has no name bound: its free text is only isolated in <bdi> (review round 12, L3). */
function Line({ title, text }: { title: StatementSection["title"] | null; text: string }) {
  const value = valueSegments(title, text);
  if (value !== null) return <>{value.before}<bdi>{value.free}</bdi>{value.after}</>;
  const segments = isNameLine(title, text) ? nameSegments(text) : null;
  if (segments === null) return <>{text}</>;
  return <>{segments.map((s, i) => s.name ? <Name key={i} text={s.text} /> : s.text)}</>;
}

/** One name, each `"` in it still written twice as god_quote writes it, between its quotes in a span with a visible edge
 *  (globals.css), its text isolated in <bdi> (review round 12, M1, L1). A name of the statement is god_quote's own text. A name of
 *  "Who acts" comes from god_actor_name, which does not replace the quote lookalikes that god_quote replaces: such a character can
 *  show there, inside the name's edge. That is an accepted residual (review round 13, L-a). */
function Name({ text }: { text: string }) {
  return <span data-statement-name>&quot;<bdi>{text.replaceAll('"', '""')}</bdi>&quot;</span>;
}
