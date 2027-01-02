"use client";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { DraftContent, SaveResult } from "@/domain/drafts";
import { useActionStatus, useIntentSend } from "@/ui/announce";
import { saveOutcome } from "@/ui/outcomes";
import { keptText as store, OWN_HOLDER, unsavedKey } from "@/ui/keptText";
import { addTextHolder } from "@/ui/signedOut";
import { ConflictState } from "./ConflictState";
import { draftPrimary, useEditorHolds } from "./DraftActions";
import { PRIMARY } from "@/ui/primary";
import { personChanged } from "@/ui/refusal";

// Unsaved text survives failures (REQ-J02-04; spec section 13; REC-AUDIT-004 F-097): every save outcome is a visible state, and the
// text is kept in this tab's session storage until a save succeeds, so a reload offers it back. It is kept per person (ui/keptText.tsx).

/** What "Re-apply mine on top of current" saves (REC-AUDIT-005 db-discovery-ai-1#3): the text in the box when it was edited after
 *  the conflict appeared, else the contribution the conflict kept ("yours"). `atConflict` is the box's text when the conflict
 *  appeared, null when the box no longer held the text that was sent (typed while the save was in flight). Throws on invalid JSON. */
export const keptContent = (text: string, atConflict: string | null, yours: DraftContent): { content: DraftContent; edited: boolean } =>
  text === atConflict ? { content: yours, edited: false } : { content: JSON.parse(text) as DraftContent, edited: true };

export function DraftEditor({ person, projectId, draftId, initialVersion, initialContent, initialConflict = null, primary = false }: {
  /** The id of the signed-in person, whose unsaved text this is. */ person: string;
  projectId: string; draftId: string; initialVersion: number; initialContent: Record<string, unknown>;
  /** Saving is the screen's primary action while the draft has no content (T-UX01-05, REQ-UI-04). */ primary?: boolean;
  /** The viewer's save conflict still to reconcile, read by the page (readDraft): opened from the resume queue, another tab or a
   *  later visit, the page shows it as the tab that saved did (REC-AUDIT-005 db-discovery-ai-1#0). */
  initialConflict?: Extract<SaveResult, { status: "conflict" }> | null;
}) {
  const saved = JSON.stringify(initialContent, null, 2);
  const [version, setVersion] = useState(initialVersion);
  const [text, setText] = useState(saved);
  const [recovered, setRecovered] = useState<string | null>(null);
  const [conflict, setConflict] = useState(initialConflict);
  // continuing from the current version leaves saving as the act until the save reconciles the conflict (review L3)
  const [continued, setContinued] = useState(false);
  // while a conflict is open or its reconciling save is still to make, the editor holds the one primary act (F-UX-08)
  const { setHolds, saved: savedHere, setSaved } = useEditorHolds();
  // before paint, so a conflict met while editing never shows beside a second primary (review L1)
  useLayoutEffect(() => { setHolds(!!conflict || continued); }, [conflict, continued, setHolds]);
  const s = useActionStatus();
  const key = unsavedKey(person, draftId);
  // busy while a save is in flight (a double click saved twice on one version and reported the user's own save as a conflict);
  // one request id per intent (this draft, this version, this content), reused after an unanswered save, so save_draft replays
  // the save that did happen instead of recording it again as a conflict (REC-AUDIT-005 db-discovery-ai-1#1, #2)
  const [saving, setSaving] = useState(false);
  const sendIntent = useIntentSend();
  const typed = useRef(saved);                      // the box's text now, for a save's answer that arrives after an await
  const atConflict = useRef<string | null>(saved);  // the box's text when the conflict appeared (keptContent); a read one: at load

  useEffect(() => { store.keepOnly(person); const copy = store.get(key); if (copy === saved) store.del(key); else if (copy !== null) setRecovered(copy); }, [person, key, saved]);
  // the sign-out asks also for text that only the box holds: after a refused save of another account, or with no session storage
  const clean = useRef(saved);   // the text of the box that is saved
  useEffect(() => addTextHolder(() => typed.current !== clean.current), []);
  const other = useRef(false);   // another account is signed in: the tab keeps no text of this page until a save succeeds
  const put = (v: string) => { setText(v); typed.current = v; };
  // text equal to the saved content is not unsaved text, so nothing is kept and the sign-out does not ask
  const edit = (v: string) => { put(v); if (v === saved && version === initialVersion) store.del(key); else if (!other.current) store.set(key, v); };

  // `sent` is the box's text at the click; `shown`: put the saved content in the box when it is not what the box holds
  async function save(expectedVersion: number, content: DraftContent, sent: string, shown = false) {
    setSaving(true);
    try {
      // the intent form (REQ-UI-03 (7)): a retry of the same save keeps its request id; a conflict settles the intent, as a success does
      const r = await sendIntent({ url: `/api/v1/projects/${projectId}/drafts/${draftId}`, body: { expectedVersion, content }, method: "PUT",
        settled: (x) => saveOutcome({ ok: x.ok, status: x.status ?? 0, data: x.data }).kind !== "message" });
      const o = saveOutcome<Extract<SaveResult, { status: "conflict" }>>(r);
      if (personChanged(r)) { other.current = true; store.del(key); }
      if (o.kind === "message") { s.fail(o.message); return; }   // no answer or a refusal: the same intent keeps its request id
      if (o.kind === "conflict") { atConflict.current = typed.current === sent ? sent : null; setConflict(o.conflict); s.fail("Not saved: someone saved a newer version (both are shown below)."); return; }
      other.current = false; clean.current = sent;
      // the kept copy goes only when it is the text that was saved: text typed while the save was in flight stays kept
      if (store.get(key) === sent) store.del(key);
      if (shown && typed.current === sent) { clean.current = JSON.stringify(content, null, 2); put(clean.current); }
      setVersion(o.version); setConflict(null); setContinued(false); s.say(`Saved as version ${o.version}`);
      if (Object.keys(content).length > 0) setSaved(true);   // the draft has content now: making a package becomes the primary act
    } finally { setSaving(false); }
  }
  function keepMine(yours: DraftContent, base: number) {
    if (saving) return;
    s.begin();
    let k;
    try { k = keptContent(text, atConflict.current, yours); } catch { s.fail("Content must be valid JSON"); return; }
    setVersion(base); void save(base, k.content, text, !k.edited);
  }

  return (
    <div>
      <p><Term offered={OWN_MODULE_SCREEN}>Draft</Term> version {version}</p>
      {/* the notice in the status region, its buttons outside it, so they are not read out as part of it (PR #350 review N-6) */}
      <div role="status">{recovered !== null && <p>Unsaved text from an earlier visit is kept in this tab.</p>}</div>
      {/* both buttons leave with the choice: the hook announces it and focus goes to the message (REQ-UI-01; REC-AUDIT-005 ui-client-1#1) */}
      {recovered !== null && <p><button onClick={() => { s.begin(); put(recovered); setRecovered(null); s.say("Unsaved text restored."); }}>Restore it</button>{" "}
        <button onClick={() => { s.begin(); store.del(key); setRecovered(null); s.say("Unsaved text discarded."); }}>Discard it</button></p>}
      <textarea {...OWN_HOLDER} aria-label="Draft content (JSON)" value={text} onChange={(e) => edit(e.target.value)} rows={12} className="app-w-full app-mono" />
      <div><button disabled={saving} onClick={() => { s.begin(); try { void save(version, JSON.parse(text), text); } catch { s.fail("Content must be valid JSON"); } }} {...(draftPrimary({ hasContent: !primary || savedHere, conflict: !!conflict, continued }) === "save" ? PRIMARY : {})}>Save</button></div>
      {s.region}
      {conflict && (
        <ConflictState conflict={conflict} busy={saving} primary
          onRetryOnCurrent={(cur) => { s.begin(); setVersion(cur.version); clean.current = JSON.stringify(cur.content, null, 2); put(clean.current); setContinued(true); setConflict(null); s.say("Continuing from the current version. The conflict stays in your queue until you save."); }}
          onKeepMine={(yours) => keepMine(yours.content, conflict.current.version)} />
      )}
    </div>
  );
}
