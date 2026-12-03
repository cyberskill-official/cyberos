import Link from "next/link";
import { Term } from "@/ui/Term";
import { OWN_MODULE_SCREEN } from "@/ui/terms";
import { CASE_TEXT, STATEMENT_TEXT, type TeamStatementView } from "@/domain/team";
// Small teams said on screen (REQ-TEAM-09, AC-DAY-10; migration 0129), in team.ts's words: the case the project's current members
// make, what each gate needs and from whom, and each package whose case is higher with its reason. Members see each package by its
// title (project_team_statement); S on the Organization screen by its identifier only (org_admin_view), never its title.

/** What each gate needs and from whom, for the case shown. */
export function statementText(v: TeamStatementView, viewerApproves = true): string {
  if (v.full_separation_required) return `${STATEMENT_TEXT.required} ${STATEMENT_TEXT.full}`;
  if (v.case === "one") return viewerApproves ? STATEMENT_TEXT.one : STATEMENT_TEXT.oneOther(v.approver ?? "The approver");
  if (v.case === "two") return STATEMENT_TEXT.two(v.approver ?? "none appointed", v.evidence_reviewer ?? null);
  return STATEMENT_TEXT.full;
}

/** `viewerApproves`: false where the viewer may not be the approver (the Organization screen), so the one-person rule names them. */
export function TeamStatement({ view: v, name, projectId, viewerApproves = true }: { view: TeamStatementView; name: string; projectId?: string; viewerApproves?: boolean }) {
  const heading = `Who counts on ${name}`;
  return (
    <section aria-label={heading} data-team-statement={v.case}>
      <p><strong>{STATEMENT_TEXT.counted(v.counted)}: {v.case === "full" ? <Term offered={OWN_MODULE_SCREEN}>{CASE_TEXT.full}</Term> : CASE_TEXT[v.case]}.</strong> {statementText(v, viewerApproves)}</p>
      {v.packages.length > 0 && <>
        <p>{STATEMENT_TEXT.higherIntro}</p>
        <ul aria-label={`Packages of ${name} with a higher case`}>{v.packages.map((p) => (
          <li key={p.package_id}>{p.title !== undefined && projectId ? <Link href={`/projects/${projectId}/packages/${p.package_id}`}>{p.title}</Link>
            // the Organization screen names a package by its identifier, never its title (REQ-TEAM-09): a declared shown value (AC-70)
            : <code data-shown-value="package identifier">{p.package_id}</code>}
            {" — "}{CASE_TEXT[p.case]}: {STATEMENT_TEXT.reason(p.former_members, p.declared_non_members)}.</li>))}</ul>
      </>}
    </section>
  );
}
