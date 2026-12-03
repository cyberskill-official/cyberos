import Link from "next/link";
import { targetHref, takesNextStep, type StageStatement } from "@/ui/steps";
import { TeamLabel, type TeamLabelView } from "@/ui/TeamLabel";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { termUses } from "@/ui/terms";
// The package's stage, what happens next and who does it, with the link for the viewer who does it (REQ-UI-03 (5); T-UX01-05 to
// -07): the same statement on the project, package, revision and delivery screens, from stageOf() alone; beside it, the label of the
// verdict the stage stands on (REQ-TEAM-06), when it has one.
export function StageLine({ stage, projectId, packageId, viewer, primary = false, label = null }: { stage: StageStatement; projectId: string; packageId: string; label?: TeamLabelView | null;
  viewer: { member: boolean; approver: boolean; evidenceReviewer: boolean; submitter: boolean }; primary?: boolean }) {
  const you = takesNextStep(stage, viewer) && stage.target && stage.action;
  const href = stage.target ? targetHref(projectId, packageId, stage.target) : null;
  // the glossary term in the statement (a gate's name) links to its help entry, as at a term's first use (REQ-DAY-08)
  const [term] = termUses(stage.next); const at = term ? stage.next.indexOf(term) : -1;
  const next = at < 0 ? stage.next : <>{stage.next.slice(0, at)}<Term offered={OWN_MODULE_SCREEN}>{term}</Term>{stage.next.slice(at + term.length)}</>;
  return (
    <p className="app-stage" data-stage={stage.stage}><strong><Link href={`/help?stage=${stage.stage}#stage-${stage.stage}`}>{stage.title}</Link>.</strong><TeamLabel view={label} /> {next}
      {stage.building ? <> {stage.building}</> : null}
      {you && href ? <> <Link href={href} {...(primary ? { className: "cs-button", "data-variant": "primary", "data-primary-action": true } : {})}>{stage.action}</Link></> : null}</p>
  );
}
