"use client";
// The statement's controls (T-GOD02-03; the screen says "override act" and "override record" for GOD, AC-55; spec SPEC v0.18 REQ-GOD-04, REQ-GOD-11; DEC-248 clause 5): Approve names the digest of the
// statement shown, Cancel withdraws the act; both through the shared action hook (busy until settled, one request id per intent,
// failure announced). The result names the state the route answered; a stale or already-decided act refreshes the page, which
// reads the state back from the server.
import { useAction } from "@/ui/announce";
import type { ApiResult } from "@/ui/api";
import { codeOf } from "@/ui/refusal";

/** The approval's result in words, from the state the server answered. */
export function approvedText(r: Pick<ApiResult, "data">): string {
  const d = (r.data ?? {}) as { state?: string; entry_seq?: number };
  return d.state === "applied" ? `Approved and applied: the act ran, and the override record holds it as entry ${d.entry_seq}.`
    : "The server did not say the act's state; the page shows it as stored.";
}
export function cancelledText(r: Pick<ApiResult, "data">): string {
  const d = (r.data ?? {}) as { state?: string };
  return d.state === "cancelled" ? "Cancelled: nothing changed and no entry was added." : "The server did not say the act's state; the page shows it as stored.";
}
/** A refusal naming a newer state of the act (stale, or no longer proposed), or of its direction token (no longer valid; revision
 *  v0.26.8), changes what the screen shows: refresh it. */
export const actStateMoved = (r: Pick<ApiResult, "status"> & { data?: unknown }) =>
  r.status === 412 || r.status === 409 || codeOf(r.data, "god") === "direction_missing";   // the answer's reason, qualified (REQ-UI-02): its bare GOD code

export function StatementActions({ actId, digest, canApprove, canCancel }: { actId: string; digest: string; canApprove: boolean; canCancel: boolean }) {
  const { run, busy, region } = useAction({ lead: "Not done: " });
  return (
    <div data-statement-actions>
      {/* the screen's one primary action when the act waits for this person's approval (PRIMARY_ACTIONS "statement") */}
      {canApprove && <button className="cs-button" data-variant="primary" data-primary-action disabled={busy} onClick={() => void run({ url: `/api/v1/god/acts/${actId}/approval`, body: { statementSha256: digest } },
        approvedText, { refreshAfter: actStateMoved })}>Approve this statement and run the act</button>}{" "}
      {canCancel && <button disabled={busy} onClick={() => void run({ url: `/api/v1/god/acts/${actId}/cancellation`, body: {} },
        cancelledText, { refreshAfter: actStateMoved })}>Cancel the act</button>}
      {region}
    </div>
  );
}
