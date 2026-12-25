"use client";
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { pageStateMoved } from "@/ui/outcomes";
import { downloadZip } from "@/ui/zip";
import { refusal } from "@/ui/refusal";
import { EXPORT_WARNING, ExportSummary, type ExportManifest } from "@/ui/ExportSummary";
/** What the archive has and what it does not have, as export_project_archive writes it. The records it lacks are an open item
 *  (ent01-06-archive-records): change both sentences, and docs/guide/org-admin.md, when the archive gets them. */
export const ARCHIVE_HAS = "Each export has the package revisions, the decisions, the reviews, the independent reviews and the draft versions of the project. It also has the times of the decisions and of the saved drafts.";
export const ARCHIVE_LACKS = "It does not have the other records, for example deliveries, evidence, contributions, assessments, findings, proofs and members. It lists the attached files by fingerprint, without their content. In the summary of an export, \"Complete\" is only about these files.";
/** The export after the end of the entitlement (T-ENT01-06; REQ-ENT-05, DEC-593) on the Modules tab: the organization owner exports each
 *  project, also one they are not a member of. The server gives the list (projects_for_final_export) and decides each export again. The
 *  rows have one result region, and every button is disabled while an export runs. */
export function ExportAfterEnd({ projects }: { projects: Array<{ project_id: string; name: string; last: string | null }> }) {
  const { guard, send, busy, region, s } = useAction({ lead: "Not done: " });
  const [exported, setExported] = useState<{ id: string; manifest: ExportManifest } | null>(null);
  const exportProject = (p: { project_id: string; name: string }) => guard(async () => {
    s.begin();
    const r = await send({ url: "/api/v1/exports", key: `export-after-end:${p.project_id}`, body: { kind: "project-archive", scope: { projectId: p.project_id } } });
    if (!r.ok) { s.say(refusal(r, `${p.name} not exported: `), { tone: "alert", refresh: pageStateMoved(r) }); return; }
    setExported({ id: r.data.export_id, manifest: r.data.manifest });
    downloadZip(`project-archive-${r.data.export_id}`, r.data); s.say(`${p.name} exported. Its contents are listed below the projects.`, { refresh: true });
  });
  return (
    <div>
      <ul aria-label="Projects to export">{projects.map((p) => <li key={p.project_id}>{p.name} <small>{p.last ? `last exported by you ${p.last}` : "not exported by you yet"}</small>{" "}
        <button aria-label={`Export this project: ${p.name}`} disabled={busy} onClick={() => void exportProject(p)}>Export this project</button></li>)}</ul>
      <p><small>{ARCHIVE_HAS} {ARCHIVE_LACKS} {EXPORT_WARNING}</small></p>
      {exported && <ExportSummary manifest={exported.manifest} exportId={exported.id} />}
      {region}
    </div>
  );
}
