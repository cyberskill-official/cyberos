"use client";
import { useEffect, useState } from "react";
import type { SaveResult } from "@/domain/drafts";
import { api } from "@/ui/api";
import { useActionStatus } from "@/ui/announce";
import { saveOutcome, unsavedKey } from "@/ui/outcomes";
import { ConflictState } from "./ConflictState";

// Unsaved text survives failures (REQ-J02-04; spec section 13; REC-AUDIT-004 F-097): every save outcome is a visible state, and the
// text is kept in this tab's session storage until a save succeeds, so a reload offers it back. Storage errors are ignored: the
// textarea still holds the text.
const store = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* unavailable: the textarea still holds it */ } },
  del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* unavailable */ } },
};

export function DraftEditor({ projectId, draftId, initialVersion, initialContent }: {
  projectId: string; draftId: string; initialVersion: number; initialContent: Record<string, unknown>;
}) {
  const saved = JSON.stringify(initialContent, null, 2);
  const [version, setVersion] = useState(initialVersion);
  const [text, setText] = useState(saved);
  const [recovered, setRecovered] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Extract<SaveResult, { status: "conflict" }> | null>(null);
  const s = useActionStatus();
  const key = unsavedKey(draftId);

  useEffect(() => { const copy = store.get(key); if (copy !== null && copy !== saved) setRecovered(copy); }, [key, saved]);
  const edit = (v: string) => { setText(v); store.set(key, v); };

  async function save(expectedVersion: number, content: Record<string, unknown>) {
    const r = await api(`/api/v1/projects/${projectId}/drafts/${draftId}`, { expectedVersion, content, requestId: crypto.randomUUID() }, "PUT").catch(() => null);
    const o = saveOutcome<Extract<SaveResult, { status: "conflict" }>>(r);
    if (o.kind === "conflict") { setConflict(o.conflict); s.fail("Not saved: someone saved a newer version (both are shown below)."); return; }
    if (o.kind === "message") { s.fail(o.message); return; }
    store.del(key); setVersion(o.version); setConflict(null); s.say(`Saved as version ${o.version}`);
  }

  return (
    <div>
      <p>Draft version {version}</p>
      {/* the notice in the status region, its buttons outside it, so they are not read out as part of it (PR #350 review N-6) */}
      <div role="status">{recovered !== null && <p>Unsaved text from an earlier visit is kept in this tab.</p>}</div>
      {/* both buttons leave with the choice: the hook announces it and focus goes to the message (REQ-UI-01; REC-AUDIT-005 ui-client-1#1) */}
      {recovered !== null && <p><button onClick={() => { s.begin(); setText(recovered); setRecovered(null); s.say("Unsaved text restored."); }}>Restore it</button>{" "}
        <button onClick={() => { s.begin(); store.del(key); setRecovered(null); s.say("Unsaved text discarded."); }}>Discard it</button></p>}
      <textarea aria-label="Draft content (JSON)" value={text} onChange={(e) => edit(e.target.value)} rows={12} className="app-w-full cs-mono" />
      <div><button onClick={() => { s.begin(); try { void save(version, JSON.parse(text)); } catch { s.fail("Content must be valid JSON"); } }}>Save</button></div>
      {s.region}
      {conflict && (
        <ConflictState conflict={conflict}
          onRetryOnCurrent={(cur) => { s.begin(); setVersion(cur.version); setText(JSON.stringify(cur.content, null, 2)); setConflict(null); s.say("Continuing from the current version."); }}
          onKeepMine={(yours) => { s.begin(); setVersion(conflict.current.version); void save(conflict.current.version, yours.content); }} />
      )}
    </div>
  );
}
