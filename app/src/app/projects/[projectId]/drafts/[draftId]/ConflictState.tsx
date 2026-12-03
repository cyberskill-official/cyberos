"use client";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
// Spec §13 conflict state: both versions shown, nothing discarded; the author chooses how to continue. No live role of its own: the
// screen's shared alert region announces the conflict (T-QUAL01-06, one region per message).
import type { SaveResult } from "@/domain/drafts";

type Conflict = Extract<SaveResult, { status: "conflict" }>;

export function ConflictState({ conflict, busy = false, primary = false, onRetryOnCurrent, onKeepMine }: {
  conflict: Conflict;
  busy?: boolean;                                              // a save is in flight: re-applying waits for its answer
  /** continuing from the current version is the screen's one primary act (F-UX-01: the queue's conflict item opens here) */
  primary?: boolean;
  onRetryOnCurrent: (current: Conflict["current"]) => void;   // rebase: edit from the current version
  onKeepMine: (yours: Conflict["yours"]) => void;              // re-submit my content on the current version
}) {
  return (
    <section aria-labelledby="conflict-title" className="app-notice app-notice--warning">
      <h2 id="conflict-title">A newer version exists</h2>
      <p>Someone saved a newer version while you were editing.</p>
      <p>Your contribution was kept as a conflict record (base version {conflict.yours.base_version}); the draft is now at version {conflict.current.version}. Nothing was lost.</p>
      <div className="app-cols-2">
        <article><h3>Current version</h3><p><Term offered={OWN_MODULE_SCREEN}>Version</Term> {conflict.current.version}.</p><pre>{JSON.stringify(conflict.current.content, null, 2)}</pre></article>
        <article><h3>Your text</h3><p>Written on version {conflict.yours.base_version}.</p><pre>{JSON.stringify(conflict.yours.content, null, 2)}</pre></article>
      </div>
      <p>
        <button disabled={busy} {...(primary ? { className: "cs-button", "data-variant": "primary", "data-primary-action": true } : {})} onClick={() => onRetryOnCurrent(conflict.current)}>Continue from current</button>{" "}
        <button disabled={busy} onClick={() => onKeepMine(conflict.yours)}>Re-apply mine on top of current</button>
      </p>
    </section>
  );
}
