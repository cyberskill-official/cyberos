"use client";
import { useState } from "react";
import type { SaveResult } from "@/domain/drafts";
import { ConflictState } from "./ConflictState";

export function DraftEditor({ projectId, draftId, initialVersion, initialContent }: {
  projectId: string; draftId: string; initialVersion: number; initialContent: Record<string, unknown>;
}) {
  const [version, setVersion] = useState(initialVersion);
  const [text, setText] = useState(JSON.stringify(initialContent, null, 2));
  const [conflict, setConflict] = useState<Extract<SaveResult, { status: "conflict" }> | null>(null);
  const [message, setMessage] = useState<string>("");

  async function save(expectedVersion: number, content: Record<string, unknown>) {
    const res = await fetch(`/api/v1/projects/${projectId}/drafts/${draftId}`, {
      method: "PUT", headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedVersion, content, requestId: crypto.randomUUID() }),
    });
    const body = (await res.json()) as SaveResult | { error: string; message?: string };
    if (res.status === 409 && "status" in body && body.status === "conflict") { setConflict(body); return; }
    if (!res.ok) { setMessage(`Not saved: ${"error" in body ? body.error : res.status}`); return; }
    if ("version" in body) { setVersion(body.version); setConflict(null); setMessage(`Saved as version ${body.version}`); }
  }

  return (
    <div>
      <p>Draft version {version}</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} style={{ width: "100%", fontFamily: "monospace" }} />
      <p><button onClick={() => { try { void save(version, JSON.parse(text)); } catch { setMessage("Content must be valid JSON"); } }}>Save</button> {message}</p>
      {conflict && (
        <ConflictState conflict={conflict}
          onRetryOnCurrent={(cur) => { setVersion(cur.version); setText(JSON.stringify(cur.content, null, 2)); setConflict(null); }}
          onKeepMine={(yours) => { setVersion(conflict.current.version); void save(conflict.current.version, yours.content); }} />
      )}
    </div>
  );
}
