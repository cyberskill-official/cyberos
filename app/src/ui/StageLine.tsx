import Link from "next/link";
import type { ReactNode } from "react";
import type { ModuleStates } from "@/domain/modules";
import { targetHref, takesNextStep, type StageStatement } from "@/ui/steps";
import { TeamLabel, type TeamLabelView } from "@/ui/TeamLabel";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { termUses } from "@/ui/terms";
import { PRIMARY } from "./primary";
// The package's stage, what happens next and who does it, with the link for the viewer who does it (REQ-UI-03 (5); T-UX01-05 to
// -07): the same statement on the project, package, revision and delivery screens, from stageOf() alone; beside it, the label of the
// verdict the stage stands on (REQ-TEAM-06), when it has one.
/** Each glossary term in a statement (a gate's name, a role) links to its help entry at its first use there (REQ-DAY-08); every
 *  term, not only the first one (e2ebase-review-lows item 5). A longer term is found before a shorter one inside it. A core screen
 *  passes `states`, as for Term. */
export function linkTerms(text: string, states?: ModuleStates) {
  let masked = text; const spans: Array<{ at: number; term: string }> = [];
  for (const term of termUses(text)) {
    const m = new RegExp(`(?<![\\p{L}\\p{N}])${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u").exec(masked);
    if (!m) continue;
    spans.push({ at: m.index, term }); masked = masked.slice(0, m.index) + " ".repeat(term.length) + masked.slice(m.index + term.length);
  }
  if (spans.length === 0) return text;
  spans.sort((x, y) => x.at - y.at);
  const parts: ReactNode[] = []; let from = 0;
  spans.forEach(({ at, term }, i) => { parts.push(text.slice(from, at), states ? <Term key={i} states={states}>{term}</Term> : <Term key={i} offered={OWN_MODULE_SCREEN}>{term}</Term>); from = at + term.length; });
  parts.push(text.slice(from));
  return <>{parts}</>;
}

/** The line in place of the stage when there is none to show (loadPackageStage gives null): the screen says why and never hides it.
 *  The read failed, or the reader is not a member of the project (reader_member of the view). A holder of the rule-override right can
 *  read a revision and a delivery for the organization owner (D-083), but the stage comes from views that only a member can read. */
export const StageUnavailable = ({ member = true }: { member?: boolean }) =>
  <p>{member ? "The stage is unavailable right now." : "The members of the project see the stage of the package."}</p>;

export function StageLine({ stage, projectId, packageId, viewer, primary = false, label = null }: { stage: StageStatement; projectId: string; packageId: string; label?: TeamLabelView | null;
  viewer: { member: boolean; approver: boolean; evidenceReviewer: boolean; submitter: boolean }; primary?: boolean }) {
  const you = takesNextStep(stage, viewer) && stage.target && stage.action;
  const href = stage.target ? targetHref(projectId, packageId, stage.target) : null;
  const next = linkTerms(stage.next);
  return (
    <p className="app-stage" data-stage={stage.stage}><strong><Link href={`/help?stage=${stage.stage}#stage-${stage.stage}`}>{stage.title}</Link>.</strong><TeamLabel view={label} /> {next}
      {stage.building ? <> {stage.building}</> : null}
      {you && href ? <> <Link href={href} {...(primary ? PRIMARY : {})}>{stage.action}</Link></> : null}</p>
  );
}
