// The parts of a screen that hold no state and read no setting: the panel, a fingerprint and the GOD overrides (PR #361 review, L5).
// A client component imports them from here and never from ui/Shell.tsx, which reads the installation's configuration on the
// server; so that module stays out of the browser's bundle (tests/ui/panel_import.test.ts).
import type { ReactNode } from "react";
import { gateRules } from "@/domain/god";
import { when } from "@/ui/ItemList";
import { ruleName } from "@/ui/refusal";

export const Panel = ({ title, children, id }: { title: string; children: ReactNode; id?: string }) => (
  <section className="cs-card app-flat app-panel" id={id}><h2>{title}</h2>{children}</section>
);
/** A fingerprint, shown in expandable detail (REQ-UI-05 (4); T-UX01-09): its first twelve characters, the whole one as the title. */
/** `label`: the summary, where two fingerprints sit side by side (the subject's and the report's). */
export const sha = (s?: string | null, label = "fingerprint") => (s ? <details className="app-inline-block"><summary>{label}</summary><code title={s}>{s.slice(0, 12)}…</code></details> : <em>none</em>);

// ---- GOD overrides (D-026; spec §13 badge "<decision> — <rule> overridden by GOD <holder> (<time>)"; AC-34: never silent) ----
export type Override = { id: string; rule_id: string; subject_kind?: string; subject_id?: string; subject_sha256?: string; actor_id: string; actor_email: string; rationale: string; at: string };
/** REQ-J05-09: in the detail of an override the gate of its subject does not honour (C-26 and the membership rule on either kind,
 *  C-12 on a revision, C-10 on a delivery version), the plain statement that no gate honours it. */
const NotHonoured = ({ o }: { o: Override }) => o.subject_kind && !gateRules(o.subject_kind).includes(o.rule_id)
  ? <div className="app-detail"><small>No gate honours this override: it is recorded and shown, and changes no decision.</small></div> : null;
/** Badge for a decision that names an override; rationale one click away (§13). */
export const OverrideBadge = ({ decision, o }: { decision: string; o: Override | null | undefined }) => o ? (
  <details className="app-inline-block">
    <summary className="app-tag app-tag-summary">
      {decision} — {ruleName(o.rule_id)} overridden by {o.actor_email} ({when(o.at)})</summary>
    <div className="app-detail">Rationale: {o.rationale}</div>
    <div className="app-detail"><small>Rule {o.rule_id}, recorded under the GOD role</small></div>
    <NotHonoured o={o} />
  </details>) : null;
/** The recorded overrides of a subject, package or project — actor, time, rule, digest, rationale, count (AC-34). */
export const OverrideList = ({ overrides, title = "Rule overrides" }: { overrides: Override[]; title?: string }) => (
  <Panel title={title}>
    <p>{overrides.length} recorded; never changed; gate rules only; override acts are in the override record.</p>
    {overrides.length === 0 ? <p>None recorded.</p> : <ul>{overrides.map((o) => <li key={o.id}>
      <strong>{ruleName(o.rule_id)}</strong> overridden by {o.actor_email} at {when(o.at)}
      {o.subject_sha256 ? <> on {sha(o.subject_sha256)}</> : null}
      <details><summary>Rationale</summary><p className="app-tight">{o.rationale}</p><small>Rule {o.rule_id} (C-32, GOD role) · override {o.id}</small><NotHonoured o={o} /></details></li>)}</ul>}
  </Panel>
);
