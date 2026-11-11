import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ruleName } from "@/ui/refusal";
import { gateRules } from "@/domain/god";
import { PageStatus } from "@/ui/announce";
import { InstallationConfigError, organizationName } from "@/config/installation";
import { when } from "@/ui/ItemList";
/** Sign-out is a same-origin POST form: a link, a prefetch or a cross-site navigation cannot end the session (REC-AUDIT-004 F-039). */
export const SignOut = () => (
  <form method="post" action="/auth/signout" className="app-inline"><button type="submit">Sign out</button></form>
);
export function Shell({ crumbs, children }: { crumbs: Array<{ href?: string; label: string }>; children: ReactNode }) {
  return (
    <main>
      <nav aria-label="Breadcrumb" className="app-crumbs">
        <Link href="/">Projects</Link>{crumbs.map((c, i) => <span key={i}> › {c.href ? <Link href={c.href}>{c.label}</Link> : c.label}</span>)}
        <div className="app-signout"><SignOut /></div>
      </nav>
      {/* the page's result region: announces a result whose action area left the refreshed page (T-QUAL01-06, M-1) */}
      <PageStatus>{children}</PageStatus>
    </main>
  );
}
/** A page the signed-in person may not see answers with a real status (denial-page-status, 1A): 404 for a missing thing or a
 *  project the person is not a member of (the view functions answer NOT_FOUND for both since migration 0086, so existence is never confirmed), 403
 *  where the page says FORBIDDEN means a role the person lacks (`role`: /admin is S only). Signed-out keeps the sign-in prompt. A
 *  failed read (ERROR) is thrown to the error boundary (app/error.tsx), which offers a retry and a way home (REC-AUDIT-005 ui-server-1#2). */
export const Gate = ({ state, role = false, signin }: { state: "signed-out" | "FORBIDDEN" | "NOT_FOUND" | "ERROR"; role?: boolean; signin?: string }) => {
  if (state === "NOT_FOUND" || (state === "FORBIDDEN" && !role)) notFound();
  if (state === "FORBIDDEN") forbidden();
  if (state === "ERROR") throw new Error("page view read failed");
  return <main><SignInReason reason={signin} /><SignInPrompt /></main>;
};
/** Why the last sign-in ended, from the ?signin= value the callback and the middleware set (PR #364 review L1): a fixed text
 *  per known value, never the value itself, so the address cannot put words on the page. */
const SIGNIN_REASONS: Record<string, string> = {
  expired: "Your session expired after 7 days without use. Sign in again.",
  ended: "Your session ended. Sign in again.",
  "missing-code": "Sign-in did not finish. Try again.",
  failed: "Sign-in did not finish. Try again.",
  "wrong-domain": "That Google account is not in this organization's domain, so it was signed out. Sign in with your work account.",
  "not-configured": "Sign-in is not set up on this installation yet. Tell the person who runs it.",
  "users-row-failed": "Your account could not be recorded. Tell the person who runs this installation.",
};
const SignInReason = ({ reason }: { reason?: string }) => {
  const text = reason ? SIGNIN_REASONS[reason] : undefined;
  return text ? <p role="alert">{text}</p> : null;
};
/** The signed-out prompt names the configured organization; without a valid ORGANIZATION_NAME it names no organization
 *  (never another one) and says which variable is missing, keeping the link: sign-in itself needs only the sign-in domain (T-DIST01-01). */
const SignInPrompt = () => {
  let name: string | null;
  try { name = organizationName(); } catch (e) {
    if (!(e instanceof InstallationConfigError)) throw e;
    return <p>Sign in to continue. <a href="/auth/signin">Sign in with your Google work account</a> <span role="note">(the organization name is not configured: {e.variable} is {e.reason === "missing" ? "not set" : "malformed"})</span></p>;
  }
  return <p>Sign in to continue. <a href="/auth/signin">Sign in with your {name} Google account</a></p>;
};
export const Panel = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="cs-card cs-card--flat app-panel"><h2>{title}</h2>{children}</section>
);
export const sha = (s?: string | null) => (s ? <code title={s}>{s.slice(0, 12)}…</code> : <em>none</em>);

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
  <Panel title={`${title} (${overrides.length}) — recorded, never changed, process rules only`}>
    {overrides.length === 0 ? <p>None recorded.</p> : <ul>{overrides.map((o) => <li key={o.id}>
      <strong>{ruleName(o.rule_id)}</strong> overridden by {o.actor_email} at {when(o.at)}
      {o.subject_sha256 ? <> on {sha(o.subject_sha256)}</> : null}
      <details><summary>Rationale</summary><p className="app-tight">{o.rationale}</p><small>Rule {o.rule_id} (C-32, GOD role) · override {o.id}</small><NotHonoured o={o} /></details></li>)}</ul>}
  </Panel>
);
