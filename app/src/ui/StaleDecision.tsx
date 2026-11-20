// Spec section 13 "Stale client on a decision": the decision is refused with the current subject shown and no substitution of
// changed content. One component for Gate 1 (RevisionActions) and Gate 2 (ReviewActions), so the state renders without a click
// and is tested as server-rendered markup (REC-AUDIT-004 F-024). No live role of its own: the screen's shared alert region announces
// the refusal (T-QUAL01-06, one region per message).
import { Plain } from "@/ui/refusal";
export function StaleDecision({ message, cited, current, onReload }: { message: string; cited: string; current: string | null | undefined; onReload: () => void }) {
  return (
    <div className="app-notice app-notice--warning">
      <strong>Decision refused — your view is out of date.</strong> <Plain text={message} />. You cited <code data-shown-value="stale subject">{cited.slice(0, 12)}…</code>; the current subject is{" "}
      {current ? <code data-shown-value="stale subject">{current.slice(0, 12)}…</code> : <em>unknown (reload to see it)</em>}. Nothing was substituted.{" "}
      <button onClick={onReload}>Reload the current subject</button>
    </div>
  );
}
