// Review EV1-01 to EV1-03 of the SDD-TEAM-01 delivery (AC-70, AC-83, AC-TEAM-04, AC-DAY-10): every sentence this package can show
// is read by the wording rules the e2e walks apply (e2e/support/wording.ts): no role letter or replaced term, no digest, record
// identifier, tier code or operation name outside detail or a declared shown value. States no smoke reaches are rendered here:
// the code's texts, the database's team sentences (from the schema snapshot), the trace with two-person labels, and the
// Organization screen's statement listing higher-case packages.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createElement, type ReactElement } from "react";
import { wordingProblems } from "../../e2e/support/wording";
import { CASE_TEXT, LABEL_TEXT, REVIEWER_REFUSAL_TEXT, SEPARATION_STATEMENT, STATEMENT_TEXT, TEAM_CODES, UNCOUNTED_PROOF_TEXT, type TeamLabel } from "@/domain/team";
import { TraceView, type Trace } from "@/ui/TraceView";
import { TeamStatement } from "@/ui/TeamStatement";
import { SHOWN_VALUE_ATTR } from "@/ui/terms";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const text = (t: string) => wordingProblems({ headings: [], buttons: [], text: t });
/** The visible text as the walks read it: a closed details counts for its summary only (an open one counts whole), a shown value
 *  is left out. */
const visible = (html: string) => html.replace(new RegExp(`<(\\w+)[^>]*${SHOWN_VALUE_ATTR}="[^"]*"[^>]*>[\\s\\S]*?</\\1>`, "g"), " ")
  .replace(/<details(?![^>]*\sopen)[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>[\s\S]*?<\/details>/g, " $1 ")
  .replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
/** Full-separation sentences kept verbatim by ADR-013 point 3 (REQ-TEAM-11, AC-TEAM-03), except that the role letter is now the
 *  glossary's words (DEC-335 answer 11, T-TEAM01-11, migration 0140). Exact sentences, never a pattern. */
const FULL_VERBATIM = ["No evidence reviewer is designated for this project; nobody can record assessments (the organization owner designates one)."];
const A = "11111111-1111-4111-8111-111111111111", B = "22222222-2222-4222-8222-222222222222";
const NAMES = { [A]: "ann@example.test", [B]: "ben@example.test" };

describe("the team package's texts read as the walks read a screen", () => {
  it("team.ts: every refusal sentence and who clears it, the statement, the labels, the setting and the uncounted proof", () => {
    const all = [
      ...Object.values(TEAM_CODES).flatMap((c) => Object.values(c) as string[]),
      CASE_TEXT.one, CASE_TEXT.two, CASE_TEXT.full, SEPARATION_STATEMENT,
      STATEMENT_TEXT.counted(1), STATEMENT_TEXT.counted(3), STATEMENT_TEXT.one, STATEMENT_TEXT.two("ann@example.test", null),
      STATEMENT_TEXT.two("ann@example.test", "ben@example.test"), STATEMENT_TEXT.full, STATEMENT_TEXT.required, STATEMENT_TEXT.higherIntro,
      STATEMENT_TEXT.reason(2, 1), LABEL_TEXT.one, LABEL_TEXT.oneByReview("Agent X 1.0"), LABEL_TEXT.oneByOverride,
      LABEL_TEXT.twoAssessed("ann@example.test"), LABEL_TEXT.twoReviewed("ben@example.test"), LABEL_TEXT.alsoReviewed("ben@example.test"),
      UNCOUNTED_PROOF_TEXT.lead, ...Object.values(UNCOUNTED_PROOF_TEXT.reasons),
      REVIEWER_REFUSAL_TEXT.lead, REVIEWER_REFUSAL_TEXT.way, ...Object.values(REVIEWER_REFUSAL_TEXT.reasons),
    ];
    expect(all.flatMap((t) => text(t).map((p) => `${p} in "${t}"`))).toEqual([]);
    // team01-wording-lows L-5: every entry of the text maps, not only the hand-listed ones; a function is called with names and
    // with numbers for each of its parameters, so a text added later is read too
    const every = [CASE_TEXT, STATEMENT_TEXT, LABEL_TEXT, UNCOUNTED_PROOF_TEXT.reasons, REVIEWER_REFUSAL_TEXT.reasons].flatMap((m) => Object.values(m as Record<string, unknown>)).flatMap((v) =>
      typeof v === "string" ? [v] : typeof v === "function" ? [v(...Array(v.length).fill("ann@example.test")), v(...Array(v.length).fill(2))] as string[] : []);
    const entries = [CASE_TEXT, STATEMENT_TEXT, LABEL_TEXT, UNCOUNTED_PROOF_TEXT.reasons, REVIEWER_REFUSAL_TEXT.reasons].reduce((n, m) => n + Object.keys(m).length, 0);
    expect(every.length).toBeGreaterThanOrEqual(entries);   // each entry gave at least one text
    expect(every.flatMap((t) => text(t).map((p) => `${p} in "${t}"`))).toEqual([]);
  });

  it("the database: every [team:…] sentence and the team blockers and refusals the gate and the delivery screen show", () => {
    const snap = readFileSync(fileURLToPath(new URL("../../supabase/schema.snapshot.sql", import.meta.url)), "utf8");
    // the literal after the code is the screen's sentence; the code itself is shown in the detail
    const team = [...snap.matchAll(/\[team:[a-z_]+\] ((?:[^']|'')+)'/g)].map((m) => m[1].replace(/''/g, "'"));
    const blockers = [...snap.matchAll(/'(No evidence reviewer is designated for this project;(?:[^']|'')+)'/g)].map((m) => m[1].replace(/''/g, "'"));
    expect(team.length).toBeGreaterThan(10); expect(blockers.length).toBeGreaterThan(0);
    expect(blockers).toEqual(expect.arrayContaining(FULL_VERBATIM));   // still verbatim
    expect([...new Set([...team, ...blockers])].filter((t) => !FULL_VERBATIM.includes(t)).flatMap((t) => text(t).map((p) => `${p} in "${t}"`))).toEqual([]);
  });

  it("the trace with two-person labels names the people by name, never by id (EV1-01)", () => {
    const label = (gate: number): TeamLabel => ({ case: "two", counted: [A, B], full_separation_required: false, independent_review_id: null,
      assessed_by: gate === 2 ? [B] : [], reviewed_by: [B] });
    const trace: Trace = { criteria: [{ id: "AC-1", check: "vitest" }], tasks: [],
      decisions: [{ id: "d1", gate: 1, verdict: "approve", decided_at: "2026-11-29T00:00:00Z", team_label: label(1) }],
      deliveries: [{ id: "x", title: "D", submissions: [{ id: "s", version: 1, is_latest: true, stale: false, accepted: true,
        criteria: [{ criterion_id: "AC-1", check: "vitest", tasks: [], evidence: [], assessment: { verdict: "satisfied", version: 1, at: "2026-11-29T00:00:00Z" } }],
        decision: { verdict: "accept", decided_at: "2026-11-29T00:00:00Z", team_label: label(2) } }] }] };
    const html = renderToStaticMarkup(createElement(TraceView, { trace, projectId: "p", names: NAMES }));
    expect(html).toContain(LABEL_TEXT.twoAssessed("ben@example.test"));
    expect(text(visible(html))).toEqual([]);
    // the self-test: without the names the rule finds the id
    expect(text(visible(renderToStaticMarkup(createElement(TraceView, { trace, projectId: "p" }))))).toContain(`record identifier outside detail: "${B}"`);
  });

  it("both screens that show the trace pass it the names (the capabilities screen shows it in an open details; review L-4)", () => {
    for (const page of ["capabilities/page.tsx", "packages/[packageId]/revisions/[revisionId]/page.tsx"]) {
      const src = readFileSync(fileURLToPath(new URL(`../../src/app/projects/[projectId]/${page}`, import.meta.url)), "utf8");
      expect(src, page).toContain('"trace_label_names"'); expect(src, page).toMatch(/<TraceView [^>]*names=\{/);
      // the names passed are the names read, not an empty object (team01-wording-lows)
      expect(src, page).not.toMatch(/names=\{\{\}\}/);
      expect(src, page).toMatch(page.startsWith("capabilities") ? /names=\{\(\(\) => \{ const n = traceNames\.get/ : /names=\{"data" in trNames \? trNames\.data : \{\}\}/);
    }
  });

  it("the Organization screen's statement lists a higher-case package by its identifier as a declared shown value (EV1-03)", () => {
    const html = renderToStaticMarkup(createElement(TeamStatement, { name: "Alpha", view: { counted: 3, case: "full", full_separation_required: true,
      approver: "ann@example.test", evidence_reviewer: "ben@example.test", packages: [{ package_id: A, case: "full", former_members: 1, declared_non_members: 0 }] } }));
    expect(html).toContain(`${SHOWN_VALUE_ATTR}="package identifier"`);
    expect(text(visible(html))).toEqual([]);
  });
});
