// e2e-base-failures (AC-70, REQ-UI-05 (4)): the independent review's digests sit in expandable detail, the record button's subject
// being a declared shown value; states the smokes do not reach (recorded reviews, one on a different subject, the trace's list)
// are rendered here and read by the same wording rule as the walks (e2e/support/wording.ts).
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement, type ReactElement } from "react";
import { wordingProblems } from "../../e2e/support/wording";
import { IndependentReviewForm, IndependentReviewList } from "@/ui/IndependentReviewForm";
import { TraceView } from "@/ui/TraceView";
import { SHOWN_VALUE_ATTR } from "@/ui/terms";
import { overrideProposed } from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const SUBJECT = "a".repeat(64), OTHER = "b".repeat(64), REPORT = "c".repeat(64);
const review = (subject: string) => ({ id: "r-" + subject[0], kind: "agent", identity: "Reviewer", examined: "plan", report_sha256: REPORT,
  recorded_by: "x@example.test", recorded_at: "2026-11-28T10:00:00Z", subject_sha256: subject });
/** The visible text as the walks read it: a closed details counts for its summary only; a shown value is left out. */
const visible = (html: string) => html.replace(new RegExp(`<(\\w+)[^>]*${SHOWN_VALUE_ATTR}="[^"]*"[^>]*>[\\s\\S]*?</\\1>`, "g"), " ")
  .replace(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>[\s\S]*?<\/details>/g, " $1 ").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const problems = (html: string) => wordingProblems({ headings: [], buttons: [], text: visible(html) }).filter((p) => p.startsWith("fingerprint"));

describe("independent review digests (AC-70)", () => {
  it("the list: the report's SHA-256 and a different subject only in detail, the full report digest kept (AC-81)", () => {
    const html = renderToStaticMarkup(createElement(IndependentReviewList, { reviews: [review(SUBJECT), review(OTHER)] as never, subjectSha: SUBJECT, decided: false }));
    expect(html).toContain(`<code>${REPORT}</code>`);
    expect(problems(html)).toEqual([]);
    // e2ebase-review-lows items 3 and 4: the report's digest is a "report fingerprint", as in the form; no details sits in a small
    expect(html).toContain("<summary>report fingerprint</summary>");
    expect(html).not.toContain("report SHA-256");
    expect(html).not.toMatch(/<small>(?:(?!<\/small>)[\s\S])*<details/);
    expect(html).toContain(", on a different subject)</small> <details");
  });
  it("the form: the record button names the subject as a shown value", () => {
    const html = renderToStaticMarkup(createElement(IndependentReviewForm, { projectId: "p", kind: "revision", subjectId: "s", subjectSha: SUBJECT, reviews: [], canRecord: true, teamCase: "one", fullSeparation: false, decided: false, otherNeeded: false }));
    expect(html).toMatch(new RegExp(`<button[^>]*${SHOWN_VALUE_ATTR}="subject to review"[^>]*>Record the independent review of aaaaaaaaaaaa…`));
    expect(problems(html)).toEqual([]);
  });
  it("the trace: each review's subject and report only in detail", () => {
    const trace = { criteria: [], tasks: [], deliveries: [], independent_reviews: [{ id: "i", reviewer_kind: "agent", identity: "Reviewer", subject_sha256: SUBJECT, report: { sha256: REPORT, present: false } }] };
    const html = renderToStaticMarkup(createElement(TraceView, { trace, projectId: "p" }));
    expect(html).toContain("Independent review by Reviewer");
    expect(problems(html)).toEqual([]);
  });
  it("the revision screen's override result message: the subject's fingerprint only in detail", () => {
    // proposed, not recorded, and leading to the act's statement screen (T-GOD02-04d)
    const html = renderToStaticMarkup(overrideProposed("C-11", SUBJECT, "00000000-0000-4000-8000-0000000000aa"));
    expect(html).toContain("proposed on content");
    expect(html).toContain("it is recorded only after its statement of the risks is approved");
    expect(html).toContain(`href="/god/acts/00000000-0000-4000-8000-0000000000aa"`);
    expect(html).not.toContain("recorded on content");
    expect(problems(html)).toEqual([]);
    // the button sends this message, not a string of its own (review L-5)
    const src = readFileSync(fileURLToPath(new URL("../../src/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx", import.meta.url)), "utf8");
    expect(src).toMatch(/\/overrides`[^\n]*overrideProposed\(rule, subject, r\.data\.act_id\)/);
    expect(src).not.toMatch(/recorded on content \$\{/);
    // the delivery screen's control proposes too and leads to the same statement screen (T-GOD02-04d)
    const delivery = readFileSync(fileURLToPath(new URL("../../src/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/ReviewActions.tsx", import.meta.url)), "utf8");
    expect(delivery).toMatch(/\/overrides`[\s\S]{0,300}overrideProposed\(rule, submissionSha, r\.data\.act_id, "version"\)/);
    expect(delivery).not.toMatch(/recorded on version/);
    // the controls name what they do: they propose (T-GOD02-04d)
    expect(src).toContain("Propose override on this content");
    expect(src).not.toContain("Record override on this content");
    expect(delivery).toContain("Propose on exact version");
    expect(delivery).not.toContain("Record on exact version");
    // the sections' lead texts say proposed, recorded once the statement is approved (review round 9, M1)
    expect(src).toContain("<summary>Propose a rule override</summary>");
    expect(src).not.toContain("Record a rule override");
    expect(src).not.toContain("You may record overrides");
    // Both screens show the same sentence (AC-70; review of b7b2a3682, L-5).
    // The application records the override, and then shows it, only after the act's approver approves the statement.
    const OVERRIDE_SENTENCE = "The application records an override, and then shows it, only after the act's approver approves the statement of the risks of the act, never silently.";
    expect(src).toContain(OVERRIDE_SENTENCE);
    expect(delivery).not.toContain("you may record overrides");
    expect(delivery).not.toContain("recorded and displayed, never silent");
    expect(delivery).toContain(OVERRIDE_SENTENCE);
  });
  it("self-test: a digest outside detail is found", () => {
    expect(problems(`<p>report ${REPORT}</p>`)).toHaveLength(1);
  });
});
