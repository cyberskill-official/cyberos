import { frameData, loadView } from "@/ui/load";
import { Gate, Panel, Shell } from "@/ui/Shell";
import { offScreen } from "@/ui/ModuleOff";
import type { GodActView } from "@/domain/godActs";
import { ACT_STATE_TEXT, isActState, statementSections } from "../../statement";
import { StatementActions } from "./StatementActions";
export const dynamic = "force-dynamic";

// The statement of the risks of one GOD act (T-GOD02-03; spec SPEC v0.18 REQ-GOD-04, REQ-GOD-11, §13 "Statement of the risks";
// ADR-016 point 3): for its holder, its approver and the organization owner. The act's state, the statement and its digest are read
// from the server (god_act_view), never computed here; the statement is the text the database built, shown in its five parts; the
// approver approves it by naming that digest, or the holder or the approver cancels it, through the shared action hook. Nothing
// changes until it is approved. Anyone else gets not found.
export default async function GodActPage({ params }: { params: Promise<{ actId: string }> }) {
  const moduleOff = await offScreen("/god/acts/[actId]"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03); the core's screen never off
  const { actId } = await params;
  const v = await loadView<GodActView>("god_act_view", { p_act: actId });
  if (v.actorId === null) return <Gate state="signed-out" />;
  if ("error" in v) return <Gate state={v.error} />;
  const a = v.data;
  const frame = await frameData();
  const { head, parts, missing } = statementSections(a.statement);
  return (
    <Shell frame={frame}>
      <h1>Statement of the risks</h1>
      <p data-purpose>An override act sets aside the rules named below. Read what it changes, whether it can be undone, who it affects and what the override record keeps; nothing changes until its approver approves this statement.</p>
      <p data-act-state={a.state}><strong>{isActState(a.state) ? ACT_STATE_TEXT[a.state] : `State: ${a.state}`}</strong></p>
      <Panel title="Who acts">
        <ul>
          <li>Holder: {a.holder}{a.holder_kind === "service" ? ", an agent" : ""}</li>
          <li>Approver: {a.approver ?? "the organization owner, through the standing statement"}</li>
          {a.entry_seq !== null && <li>Override record entry: {a.entry_seq}</li>}
        </ul>
        {head.map((l, i) => <p key={i}>{l}</p>)}
      </Panel>
      {parts.map((p) => (
        <Panel key={p.title} title={p.title}>
          <ul data-statement-part={p.title}>{p.lines.map((l, i) => <li key={i}>{l.replace(/^- /, "")}</li>)}</ul>
        </Panel>
      ))}
      {missing.length > 0 && <p data-statement-incomplete>This statement lacks: {missing.join(", ")}. Do not approve it; cancel the act and propose it again.</p>}
      <p>Statement fingerprint: <code data-statement-digest>{a.statement_sha256}</code></p>
      {(a.can_approve || a.can_cancel) && missing.length === 0 && (
        <StatementActions actId={a.act_id} digest={a.statement_sha256} canApprove={a.can_approve} canCancel={a.can_cancel} />)}
      {a.can_cancel && missing.length > 0 && <StatementActions actId={a.act_id} digest={a.statement_sha256} canApprove={false} canCancel />}
    </Shell>
  );
}
