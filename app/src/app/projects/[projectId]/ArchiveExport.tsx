"use client";
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { pageStateMoved } from "@/ui/outcomes";
import { ARCHIVE_HAS, ARCHIVE_LACKS, ARCHIVE_PERSONS, notSaved, saveArchive } from "@/ui/archive";
import { refusal } from "@/ui/refusal";
import { EXPORT_WARNING, ExportSummary, type ExportManifest } from "@/ui/ExportSummary";
// The complete project archive (T-UX01-05: on the project's Records tab; the same request as the package screen's control, which
// T-UX01-06 moves here): the project approver exports it; its contents are listed on screen (REC-AUDIT-004 F-060).
export function ArchiveExport({ projectId }: { projectId: string }) {
  const { guard, send, busy, region, s } = useAction({ lead: "Not done: " });
  const [exported, setExported] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  const exportArchive = () => guard(async () => {
    s.begin();
    const r = await send({ url: `/api/v1/exports`, body: { kind: "project-archive", scope: { projectId } } });
    if (!r.ok) { s.say(refusal(r, "Not exported: "), { tone: "alert", refresh: pageStateMoved(r) }); return; }
    const saved = await saveArchive(r.data, projectId);
    if (!saved.ok) { s.say("refused" in saved ? refusal(saved.refused, "Not exported: ", notSaved("")) : `Not exported: ${notSaved(saved.lost)}`, { tone: "alert", refresh: false }); return; }
    setExported(saved); s.say("Project archive exported; its contents are listed above.", { refresh: true });
  });
  return (
    <div>
      <p>{ARCHIVE_PERSONS}</p>
      <p><button disabled={busy} onClick={() => void exportArchive()}>Export complete project archive</button></p>
      <p><small>{ARCHIVE_HAS} The count of one- and two-person verdicts is first in its manifest. {ARCHIVE_LACKS} {EXPORT_WARNING}</small></p>
      {exported && <ExportSummary manifest={exported.manifest} exportId={exported.id} />}
      {region}
    </div>
  );
}
