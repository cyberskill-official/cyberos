"use client";
// The independent review (spec §23 REQ-TEAM-05, AC-81; ADR-013 point 5; migration 0123): every member sees the records on this exact
// subject (kind, identity, what was examined, the report's SHA-256); the approver of a one-person package records one, the report
// going through the existing stage → upload → bind of an attachment (spec section 7 steps 1-2), as on the delivery form. The checks
// and their refusals are record_independent_review's; the screen shows the declared sentence of a team refusal (refusal.tsx).
import { useState } from "react";
import { useAction } from "@/ui/announce";
import { sha } from "@/ui/Panel";
import { when } from "@/ui/ItemList";
import { ENDED_FILE_AGAIN, ENDED_TEXT_KEPT, refusal } from "@/ui/refusal";
import { downloadZip } from "@/ui/zip";
import { EXAMINED_MAX, IDENTITY_MAX, REVIEWER_KINDS, type IndependentReview, type SubjectKind } from "@/domain/independentReviews";
import type { TeamCase } from "@/domain/team";
import { putStored } from "@/ui/outcomes";
import { reviewCounts } from "@/ui/verdict";

/** The report as the form holds it: none, uploading, or bound (its upload id and SHA-256). */
type Report = { state: "none" } | { state: "uploading" } | { state: "bound"; uploadId: string; sha256: string; size: number };

export function IndependentReviewList({ reviews, subjectSha, decided }: { reviews: IndependentReview[]; subjectSha: string; decided: boolean }) {
  if (reviews.length === 0) return <p>No independent review is recorded on this subject.</p>;
  return <><ul>{reviews.map((r) => <li key={r.id} data-independent-review={r.id}>
    {r.kind === "agent" ? "Agent" : "Person"} <strong>{r.identity}</strong>: examined &quot;{r.examined}&quot; — <details className="app-inline-block"><summary>report fingerprint</summary><code>{r.report_sha256}</code></details>{" "}
    {/* one name for the report's digest, in the list and the form; a details never sits inside a small (e2ebase-review-lows items 3, 4) */}
    <small>(recorded by {r.recorded_by} at {when(r.recorded_at)}{r.subject_sha256 !== subjectSha ? ", on a different subject" : ""})</small>{r.subject_sha256 !== subjectSha ? <> {sha(r.subject_sha256, "subject fingerprint")}</> : null}
    {" "}— <strong data-review-counts={String(r.counts)}>{reviewCounts(r.counts)}</strong></li>)}</ul>
    {!reviews.some((r) => r.counts) && <p>{decided ? "The recorded decision counted none of these reviews."
      : "The gate counts none of these reviews. A review counts when it names exactly this content, its report is in this project, and it does not name the project approver. The gate counts the newest such review. It counts one only while one person is counted for this package and full separation is not required."}</p>}</>;
}

export function IndependentReviewForm({ projectId, kind, subjectId, subjectSha, reviews, canRecord, teamCase, fullSeparation, decided, otherNeeded }: {
  projectId: string; kind: SubjectKind; subjectId: string; subjectSha: string; reviews: IndependentReview[]; canRecord: boolean;
  /** the package's case and the organization's setting (team_case); a gate decision on this subject is recorded; needsOtherReview (verdict.ts) */
  teamCase: TeamCase; fullSeparation: boolean; decided: boolean; otherNeeded: boolean;
}) {
  const act = useAction({ lead: "Not recorded: ", ended: ENDED_TEXT_KEPT }); const { busy, s: status } = act;
  const [reviewerKind, setReviewerKind] = useState<(typeof REVIEWER_KINDS)[number]>("agent");
  const [identity, setIdentity] = useState(""); const [examined, setExamined] = useState(""); const [report, setReport] = useState<Report>({ state: "none" });
  const [recorded, setRecorded] = useState(0);   // the key of the file input: a new, empty input after each recorded review, so the same file can be chosen again

  // Stage → upload → bind, as SubmitForm attaches evidence: the digest computed here, the bytes put straight to the private bucket
  // through the signed URL, the server verifying them before binding them to the project.
  // The input is made empty when the report is not attached, because a browser gives no change when the same file is chosen again.
  const attach = (box: HTMLInputElement, file = box.files?.[0]) => file && act.guard(async () => {
    status.begin(); setReport({ state: "uploading" }); let bound = false;
    try {
      const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))).map((b) => b.toString(16).padStart(2, "0")).join("");
      const s = await act.send({ url: `/api/v1/projects/${projectId}/attachments`, key: `report-upload:${sha256}`, body: { sha256, size: file.size, mime: file.type || "application/octet-stream" } });
      if (!s.ok) { setReport({ state: "none" }); status.fail(refusal(s, "Report not attached: ", "", { ended: ENDED_FILE_AGAIN })); return; }
      if (s.data.status !== "staged") {
        // Already bound in this project. If the person's own upload bound it (for example before a reload, L-9), the server returns
        // that upload, and the form names it. Then the report is not uploaded again.
        if (typeof s.data.upload_id === "string") {
          setReport({ state: "bound", uploadId: s.data.upload_id, sha256, size: file.size }); bound = true;
          status.say("Report already in this project and verified; this review uses it."); return;
        }
        // another member's file, or a file from no upload: refused, a new file is asked for (REQ-TEAM-05)
        setReport({ state: "none" }); status.fail("Report not attached: this exact file is already in the project, and you did not upload it. Attach the report as a new file (for example with its date in it)."); return;
      }
      const put = await fetch(s.data.upload_url, { method: "PUT", headers: { "content-type": s.data.mime, "x-upsert": "false" }, body: file });
      if (!putStored(put)) { setReport({ state: "none" }); status.fail(`Report not attached: upload failed (${put.status})`); return; }
      const b = await act.send({ url: `/api/v1/attachments/${s.data.upload_id}/bind`, key: `report-bind:${s.data.upload_id}`, body: {} });
      if (!b.ok) { setReport({ state: "none" }); status.fail(refusal(b, "Report not attached: ", "", { ended: ENDED_FILE_AGAIN })); return; }
      setReport({ state: "bound", uploadId: s.data.upload_id, sha256, size: file.size }); bound = true;
      status.say("Report attached and verified.");   // its fingerprint is beside the field (AC-70)
    } catch (e) { setReport({ state: "none" }); status.fail(`Report not attached: ${e instanceof Error ? e.message : "network error"}`); }
    finally { if (!bound) box.value = ""; }
  });
  const record = () => act.run({ url: `/api/v1/${kind === "revision" ? "revisions" : "submissions"}/${subjectId}/independent-reviews`, key: "independent-review", body: { subjectSha256: subjectSha, reviewerKind, identity, examined, uploadId: report.state === "bound" ? report.uploadId : null } },
    "Independent review recorded.", { onOk: () => { setIdentity(""); setExamined(""); setReport({ state: "none" }); setRecorded((n) => n + 1); } });

  // The review bundle (DEC-314, Q7; ADR-013 point 7): only this exact subject, its digest and the package's count, to hand the reviewer.
  const download = () => act.guard(async () => {
    status.begin();
    const r = await act.send({ url: `/api/v1/exports`, key: "review-bundle-export", body: { kind: "review-bundle", scope: kind === "revision" ? { revisionId: subjectId } : { submissionId: subjectId } } });
    if (!r.ok) { status.fail(refusal(r, "Not exported: ", "", { ended: ENDED_TEXT_KEPT })); return; }
    downloadZip(`review-bundle-${r.data.export_id}`, r.data); status.say("Review bundle exported.");
  });

  return (
    <section><h3>Independent review</h3>
      {decided ? <p>The decision on this subject is recorded. The list says which review that decision counted.</p>
        : teamCase === "one" ? <p>One person is counted for this package, so an agent or a person other than the approver reviews exactly this content, and the approver records it with the report.</p>
        : fullSeparation ? <p>The organization owner requires full separation. The gate then counts the review by another member, and not an independent review.</p>
        : <p>More than one person is counted for this package now. The gate then counts the review by another member, and not an independent review.</p>}
      <IndependentReviewList reviews={reviews} subjectSha={subjectSha} decided={decided} />
      {otherNeeded && <p>You have a part in this content, and the review that counts for the organization owner names you. So it does not count for a verdict that you record. The owner can record an independent review that does not name you, or record the verdict.</p>}
      {canRecord && <div>
        <p><button className="cs-button" disabled={busy} onClick={() => void download()}>Download for the independent reviewer</button>{" "}
          <small>only this exact {kind === "revision" ? "revision" : "delivery version"} and its fingerprint</small></p>
        <p><label>Reviewer{" "}<select value={reviewerKind} onChange={(e) => setReviewerKind(e.target.value as typeof reviewerKind)}>
          <option value="agent">an agent</option><option value="person">a person</option></select></label>{" "}
          <input aria-label="Reviewer identity" value={identity} onChange={(e) => setIdentity(e.target.value)} maxLength={IDENTITY_MAX} placeholder="Who reviewed (an agent's name and version, or a person's name)" className="app-w-md" /></p>
        <p><label>What was examined<br /><textarea value={examined} onChange={(e) => setExamined(e.target.value)} maxLength={EXAMINED_MAX} rows={2} className="app-w-md" /></label></p>
        <p><label>Report (uploaded and bound to this project){" "}<input key={recorded} type="file" disabled={busy} onChange={(e) => void attach(e.target)} /></label>{" "}
          {report.state === "uploading" && <small>uploading…</small>}
          {report.state === "bound" && <><small>bound ({report.size} bytes)</small> {sha(report.sha256, "report fingerprint")}</>}</p>
        {/* the subject's fingerprint, compared with the review bundle's, is a shown value (REQ-UI-05 (4), AC-70) */}
        <p><button className="cs-button" disabled={busy || report.state !== "bound" || !identity.trim() || !examined.trim()} data-shown-value="subject to review" onClick={() => void record()}>
          Record the independent review of {subjectSha.slice(0, 12)}…</button></p>
      </div>}
      {act.region}
    </section>
  );
}
