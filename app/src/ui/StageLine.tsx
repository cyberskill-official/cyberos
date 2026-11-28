import Link from "next/link";
import { targetHref, takesNextStep, type StageStatement } from "@/ui/steps";
import { TeamLabel, type TeamLabelView } from "@/ui/TeamLabel";
// The package's stage, what happens next and who does it, with the link for the viewer who does it (REQ-UI-03 (5); T-UX01-05 to
// -07): the same statement on the project, package, revision and delivery screens, from stageOf() alone; beside it, the label of the
// verdict the stage stands on (REQ-TEAM-06), when it has one.
export function StageLine({ stage, projectId, packageId, viewer, primary = false, label = null }: { stage: StageStatement; projectId: string; packageId: string; label?: TeamLabelView | null;
  viewer: { member: boolean; approver: boolean; evidenceReviewer: boolean; submitter: boolean }; primary?: boolean }) {
  const you = takesNextStep(stage, viewer) && stage.target && stage.action;
  const href = stage.target ? targetHref(projectId, packageId, stage.target) : null;
  return (
    <p className="app-stage" data-stage={stage.stage}><strong><Link href={`/help?stage=${stage.stage}#stage-${stage.stage}`}>{stage.title}</Link>.</strong><TeamLabel view={label} /> {stage.next}
      {stage.building ? <> {stage.building}</> : null}
      {you && href ? <> <Link href={href} {...(primary ? { className: "cs-button", "data-variant": "primary", "data-primary-action": true } : {})}>{stage.action}</Link></> : null}</p>
  );
}
