"use client";
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { pageStateMoved } from "@/ui/outcomes";
import { ARCHIVE_HAS, ARCHIVE_LACKS, ARCHIVE_PERSONS, notSaved, saveArchive } from "@/ui/archive";
import { refusal } from "@/ui/refusal";
import { EXPORT_WARNING, ExportSummary, type ExportManifest } from "@/ui/ExportSummary";
/** The export after the end of the entitlement (T-ENT01-06; REQ-ENT-05, DEC-593) on the Modules tab: the organization owner exports each
 *  project, also one they are not a member of. The server gives the list (projects_for_final_export) and decides each export again. The
 *  rows have one result region, and every button is disabled while an export runs. */
const lastExport = (p: { saved: string | null; started: string | null }) =>
  [p.saved && `your last saved export: ${p.saved}`, p.started && `an export started ${p.started}, but no saved file is recorded for it`].filter(Boolean).join("; ") || "not exported by you yet";
export function ExportAfterEnd({ projects }: { projects: Array<{ project_id: string; name: string; saved: string | null; started: string | null }> }) {
  const { guard, send, busy, region, s } = useAction({ lead: "Not done: " });
  const [exported, setExported] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  const exportProject = (p: { project_id: string; name: string }) => guard(async () => {
    s.begin();
    const r = await send({ url: "/api/v1/exports", key: `export-after-end:${p.project_id}`, body: { kind: "project-archive", scope: { projectId: p.project_id } } });
    if (!r.ok) { s.say(refusal(r, `${p.name} not exported: `), { tone: "alert", refresh: pageStateMoved(r) }); return; }
    const saved = await saveArchive(r.data, p.project_id);
    if (!saved.ok) { s.say("refused" in saved ? refusal(saved.refused, `${p.name} not exported: `, notSaved("")) : `${p.name} not exported: ${notSaved(saved.lost)}`, { tone: "alert", refresh: false }); return; }
    setExported(saved);
    // the file is saved; when this record does not arrive, the list still says that the export only started, so the person must know it
    const noted = await send({ url: "/api/v1/exports", key: `archive-saved:${saved.id}`, body: { kind: "project-archive", saved: saved.id } });
    s.say(`${p.name} exported, and its file is saved. Its contents are listed below the projects.${noted.ok ? "" : " CyberOS did not record that the file is saved, so the list says that this export only started."}`, { refresh: true });
  });
  return (
    <div>
      <p>{ARCHIVE_PERSONS}</p>
      <ul aria-label="Projects to export">{projects.map((p) => <li key={p.project_id}>{p.name} <small>{lastExport(p)}</small>{" "}
        <button aria-label={`Export this project: ${p.name}`} disabled={busy} onClick={() => void exportProject(p)}>Export this project</button></li>)}</ul>
      <p><small>{ARCHIVE_HAS} {ARCHIVE_LACKS} {EXPORT_WARNING}</small></p>
      {exported && <ExportSummary manifest={exported.manifest} exportId={exported.id} />}
      {region}
    </div>
  );
}
