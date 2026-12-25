import Link from "next/link";
import { loadView, trailNames, frameData } from "@/ui/load";
import { Gate, Shell, sha } from "@/ui/Shell";
import { SubmitForm, type RunCandidate } from "./SubmitForm";
import { offScreen } from "@/ui/ModuleOff";
export const dynamic = "force-dynamic";
type Pkg = { package: { id: string; title: string; current_approved_revision: string | null } };
type Rev = { revision: { id: string; rev: number; content_sha256: string }; content: { criteria?: Array<{ id: string; text: string; check?: string }> }; members: Array<{ user_id: string; email: string }> };
type Del = { delivery: { id: string; title: string; package_id: string }; can_add_version: boolean; submissions: Array<{ version: number }> };
// Result form (T-GUI04-01, REQ-J05-01, AC-15): submits against the package's current approved revision; ?delivery=<id> adds a new version.
export default async function NewDelivery({ params, searchParams }: { params: Promise<{ projectId: string; packageId: string }>; searchParams: Promise<{ delivery?: string }> }) {
  const moduleOff = await offScreen("/projects/[projectId]/packages/[packageId]/deliveries/new"); if (moduleOff) return moduleOff;   // the module gate, after sign-in and before any read (T-MOD01-03)
  const { projectId, packageId } = await params; const { delivery } = await searchParams;
  const p = await loadView<Pkg>("package_view", { p_package: packageId });
  if (!p.actorId) return <Gate state="signed-out" />; if ("error" in p) return <Gate state={p.error} />;
  const frame = await frameData();   // the frame: account and the Organization link (REQ-UI-03 (1))
  const base = `/projects/${projectId}/packages/${packageId}`;
  const current = p.data.package.current_approved_revision;
  const crumbs = [{ href: `/projects/${projectId}`, label: (await trailNames(projectId)).project }, { href: base, label: p.data.package.title }, { href: `${base}/deliveries/new`, label: "Submit a delivery" }];
  if (!current) return <Shell frame={frame} trail={crumbs}>
    <h1>Submit a delivery</h1>
    <p data-purpose>Submit the result of an approved revision for acceptance.</p>
    <p>This package has no approved revision yet. Deliveries implement an approved revision only, so plan approval (Gate 1) comes first: the project approver decides on the revision&apos;s screen. <Link href={base}>The package</Link> lists its revisions.</p></Shell>;
  const r = await loadView<Rev>("revision_view", { p_revision: current });
  if ("error" in r || !r.actorId) return <Gate state={"error" in r ? r.error : "ERROR"} />;
  let existing: Del | null = null;
  const runs = await loadView<RunCandidate[]>("run_candidates", { p_package: packageId });   // the runs a version may name (DEC-133)
  if ("error" in runs || !runs.actorId) return <Gate state={"error" in runs ? runs.error : "ERROR"} />;
  if (delivery) { const d = await loadView<Del>("delivery_view", { p_delivery: delivery }); if ("error" in d || !d.actorId) return <Gate state={"error" in d ? d.error : "ERROR"} />; existing = d.data;
    // a delivery of another package is not found here; submit_delivery refuses it too (REC-AUDIT-005 ui-server-1#6)
    if (existing.delivery.package_id !== packageId) return <Gate state="NOT_FOUND" />; }
  // DEC-137: only the delivery's owners add a version; anyone else is told so here, not only when the server refuses the submission
  const heading = existing ? `New version of “${existing.delivery.title}”` : "Submit a delivery";
  if (existing && !existing.can_add_version) return (
    <Shell frame={frame} trail={crumbs}>
      <h1>{heading}</h1>
      <p data-purpose>Add a version to a delivery that waits for acceptance.</p>
      <p>Only this delivery&apos;s creator, its submitters and the humans they declared add a version to it.{" "}
        <Link href={`${base}/deliveries/new`}>Start a new delivery</Link> instead.</p></Shell>);
  return (
    <Shell frame={frame} trail={crumbs}>
      <h1>{heading}</h1>
      <div data-purpose>Implements revision #{r.data.revision.rev} {sha(r.data.revision.content_sha256)} (the current approved revision). Submitting records your result; it does not accept anything — acceptance is the project approver's delivery acceptance (Gate 2).</div>
      <SubmitForm projectId={projectId} packageId={packageId} revisionId={r.data.revision.id} revisionSha={r.data.revision.content_sha256}
        criteria={r.data.content.criteria ?? []} members={r.data.members} runs={runs.data} actorId={p.actorId} delivery={existing ? { id: existing.delivery.id, title: existing.delivery.title, nextVersion: (existing.submissions[0]?.version ?? 0) + 1 } : null} />
    </Shell>
  );
}
