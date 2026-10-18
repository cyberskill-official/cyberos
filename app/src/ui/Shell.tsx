import Link from "next/link";
import type { ReactNode } from "react";
import { ruleName } from "@/ui/refusal";
/** Sign-out is a same-origin POST form: a link, a prefetch or a cross-site navigation cannot end the session (REC-AUDIT-004 F-039). */
export const SignOut = () => (
  <form method="post" action="/auth/signout" style={{ display: "inline" }}><button type="submit">Sign out</button></form>
);
export function Shell({ crumbs, children }: { crumbs: Array<{ href?: string; label: string }>; children: ReactNode }) {
  return (
    <main>
      <nav aria-label="Breadcrumb" style={{ fontSize: ".9rem", marginBottom: "1rem" }}>
        <Link href="/">Projects</Link>{crumbs.map((c, i) => <span key={i}> › {c.href ? <Link href={c.href}>{c.label}</Link> : c.label}</span>)}
        <div style={{ float: "right" }}><SignOut /></div>
      </nav>
      {children}
    </main>
  );
}
export const Gate = ({ state }: { state: "signed-out" | "FORBIDDEN" | "NOT_FOUND" | "ERROR" }) => (
  <main>{state === "signed-out" ? <p>Sign in to continue. <a href="/auth/signin">Sign in with your CyberSkill Google account</a></p>
    : state === "FORBIDDEN" ? <p>You are not a current member of this project.</p> : state === "NOT_FOUND" ? <p>Not found.</p> : <p>Something went wrong.</p>}</main>
);
export const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <section style={{ border: "1px solid #d1d5db", borderRadius: 8, padding: "1rem", marginBottom: "1rem" }}><h2 style={{ marginTop: 0, fontSize: "1.1rem" }}>{title}</h2>{children}</section>
);
export const sha = (s?: string | null) => (s ? <code title={s}>{s.slice(0, 12)}…</code> : <em>none</em>);

// ---- GOD overrides (D-026; spec §13 badge "<decision> — <rule> overridden by GOD <holder> (<time>)"; AC-34: never silent) ----
export type Override = { id: string; rule_id: string; subject_kind?: string; subject_id?: string; subject_sha256?: string; actor_id: string; actor_email: string; rationale: string; at: string };
/** Badge for a decision that names an override; rationale one click away (§13). */
export const OverrideBadge = ({ decision, o }: { decision: string; o: Override | null | undefined }) => o ? (
  <details style={{ display: "inline-block", verticalAlign: "middle" }}>
    <summary style={{ cursor: "pointer", background: "#fef3c7", border: "1px solid #b45309", borderRadius: 6, padding: "0 .4rem", fontSize: ".85rem", listStyle: "none" }}>
      {decision} — {ruleName(o.rule_id)} overridden by {o.actor_email} ({new Date(o.at).toLocaleString()})</summary>
    <div style={{ fontSize: ".85rem", padding: ".25rem .5rem" }}>Rationale: {o.rationale}</div>
    <div style={{ fontSize: ".85rem", padding: "0 .5rem" }}><small>Rule {o.rule_id}, recorded under the GOD role</small></div>
  </details>) : null;
/** The recorded overrides of a subject, package or project — actor, time, rule, digest, rationale, count (AC-34). */
export const OverrideList = ({ overrides, title = "Rule overrides" }: { overrides: Override[]; title?: string }) => (
  <Panel title={`${title} (${overrides.length}) — recorded, never changed, process rules only`}>
    {overrides.length === 0 ? <p>None recorded.</p> : <ul>{overrides.map((o) => <li key={o.id}>
      <strong>{ruleName(o.rule_id)}</strong> overridden by {o.actor_email} at {new Date(o.at).toLocaleString()}
      {o.subject_sha256 ? <> on {sha(o.subject_sha256)}</> : null}
      <details><summary>Rationale</summary><p style={{ margin: ".25rem 0" }}>{o.rationale}</p><small>Rule {o.rule_id} (C-32, GOD role) · override {o.id}</small></details></li>)}</ul>}
  </Panel>
);
