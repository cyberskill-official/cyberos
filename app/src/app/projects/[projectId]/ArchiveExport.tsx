"use client";
import { useState } from "react";
import { api, rid } from "@/ui/api";
import { useAction } from "@/ui/announce";
import { downloadZip } from "@/ui/zip";
import { refusal } from "@/ui/refusal";
import { EXPORT_WARNING, ExportSummary, type ExportManifest } from "@/ui/ExportSummary";
// The complete project archive (T-UX01-05: on the project's Records tab; the same request as the package screen's control, which
// T-UX01-06 moves here): the project approver exports it; its contents are listed on screen (REC-AUDIT-004 F-060).
export function ArchiveExport({ projectId }: { projectId: string }) {
  const { guard, busy, region, s } = useAction({ lead: "Not done: " });
  const [exported, setExported] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  const exportArchive = () => guard(async () => {
    s.begin();
    const r = await api(`/api/v1/exports`, { kind: "project-archive", scope: { projectId }, requestId: rid() });
    if (!r.ok) { s.fail(refusal(r, "Not exported: ")); return; }
    setExported({ id: r.data.export_id, manifest: r.data.manifest });
    downloadZip(`project-archive-${r.data.export_id}`, r.data); s.say("Project archive exported; its contents are listed above.", { refresh: true });
  });
  return (
    <div>
      <p><button disabled={busy} onClick={() => void exportArchive()}>Export complete project archive</button></p>
      <p><small>Scope: the whole project (revisions, decisions with their team-size labels, reviews, independent reviews, draft versions and history), with the count of one- and two-person verdicts first. Bound attachments and independent-review reports are listed by SHA-256; their bytes are not included. {EXPORT_WARNING}</small></p>
      {exported && <ExportSummary manifest={exported.manifest} exportId={exported.id} />}
      {region}
    </div>
  );
}
