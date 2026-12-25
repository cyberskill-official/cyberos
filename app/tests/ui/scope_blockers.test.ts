// C-37 review of the release-readiness branch: 0076 made out-of-scope work (AC-29) refused whatever override is cited, but the
// Gate 2 panel still counted it among the blockers a GOD override of C-12 stands in for, so it offered an acceptance the
// database refuses. The panel then matched scope blockers by the ending of the message; since 0079 delivery_view gives them as
// their own field (release-readiness-lows), and the panel shows what the generated-scope proof would refuse before the decision.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { proofBlockers, splitBlockers, type ScopeRun } from "@/ui/outcomes";

const panel = () => readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", "[deliveryId]", "ReviewActions.tsx"), "utf8");

describe("scope blockers are told apart from the ones a C-12 override stands in for (AC-29, 0076, 0079)", () => {
  it("delivery_view gives each version its scope blockers and named runs as fields", () => {   // the snapshot holds the newest definitions
    const sql = readFileSync(join(__dirname, "..", "..", "supabase", "schema.snapshot.sql"), "utf8");
    expect(sql).toContain("'scope_blockers', sb.blockers,");   // computed once per version (0081)
    expect(sql).toContain("cross join lateral (select counted_scope_runs(s.id) as counted) cr");   // counted once (0082)
    expect(sql).toContain("cross join lateral (select scope_blockers(s.id, null, cr.counted) as blockers) sb");
    expect(sql).toContain("'generated_scope', delivery_generated_scope(s.id, cr.counted),");
    expect(sql).toMatch(/'runs', coalesce\(\(select jsonb_agg\(sr\.run_manifest_id/);
  });
  it("the split uses the field, not the wording: a quoted scope message in a finding stays an evidence blocker", () => {
    const scope = "run 1 worked on task T-X, outside the approved revision's tasks: out-of-scope work cannot satisfy acceptance (AC-29)";
    const quoted = "[sdd:finding_open] blocking finding F-1 open: out-of-scope work cannot satisfy acceptance (AC-29)";
    expect(splitBlockers(["[sdd:criterion_not_assessed] criterion AC-02 not yet assessed", quoted, scope], [scope])).toEqual({ scope: [scope], evidence: ["[sdd:criterion_not_assessed] criterion AC-02 not yet assessed", quoted] });
    expect(splitBlockers([], [])).toEqual({ scope: [], evidence: [] });
  });
  it("the Gate 2 panel requires no scope blocker before it enables acceptance, and offers C-12 for the other blockers only", () => {
    const src = panel();
    expect(src).toMatch(/const \{ scope, evidence \} = splitBlockers\(blockers, scopeBlockers\);/);
    expect(src).toMatch(/const acceptable = changedUnits\.length > 0 && scope\.length === 0 &&/);
    expect(src).toMatch(/const evidenceOverride = evidence\.length \|\| gsUnproved \? last\("C-12"\)/);
  });
});

describe("the panel shows what the generated-scope proof would refuse (release-readiness-lows) and cites only named runs (DEC-133)", () => {
  const k = { id: "k1", contract_sha256: "a".repeat(64) };
  const good: ScopeRun = { id: "r1", contract_id: "k1", contract_sha256: "a".repeat(64), kind: "clean-regeneration", output_commit: "commit G", outputs: ["app/src/gen/a.ts"],
    all_checks_passed: true, source_matches: true, named: true, to_acknowledge: false, recorded_by: "reviewer.synthetic@example.test", out_of_scope_tasks: [],
    assessment: { verdict: "pass", assessor: "reviewer@example.test", at: "2026-10-14T07:00:00Z" } };
  const check = (run: ScopeRun | null, contract: typeof k | null = k, changed = ["app/src/gen/a.ts"]) => proofBlockers({ changed, contract, run, outputRef: "commit G" });

  it("a matching, named, independently assessed run gives no blocker", () => expect(check(good)).toEqual([]));
  it("each condition of generated_scope_proof is shown when it fails", () => {
    expect(check(good, null)).toEqual(["no generation manifest is attached"]);
    expect(check(null)).toEqual(["no regeneration run is attached for the delivered output commit G (only a run this version names can be cited; a new version can name one)"]);
    expect(check({ ...good, named: false })).toEqual(["the run is not one this version names"]);
    expect(check({ ...good, contract_id: "k2" })).toEqual(["the run used another generation contract than the attached manifest"]);
    expect(check({ ...good, contract_sha256: "b".repeat(64) })).toEqual(["the run used another generation contract than the attached manifest"]);
    expect(check({ ...good, source_matches: false })).toEqual(["the run did not start from the approved revision"]);
    expect(check({ ...good, output_commit: "commit H" })).toEqual(["the run is for another output (commit H)"]);
    expect(check({ ...good, output_commit: " Commit G " })).toEqual([]);   // DEC-135: trimmed and lower-cased, as the database
    expect(check(good, k, ["app/src/gen/a.ts", "app/src/gen/patched.ts"])).toEqual(["code-only patch: app/src/gen/patched.ts changed but the run did not produce it"]);
    expect(check(good, k, ["app/src/gen/patched.ts", " app/src/gen/patched.ts "])).toEqual(["code-only patch: app/src/gen/patched.ts changed but the run did not produce it"]);   // once, as the database
    expect(check({ ...good, all_checks_passed: false })).toEqual(["not every approved deciding check of the run passed"]);
    expect(check({ ...good, assessment: null })).toEqual(["the run's checks lack an independent assessment by the evidence reviewer"]);
    expect(check({ ...good, assessment: { ...good.assessment!, verdict: "fail" } })).toEqual(["the independent assessment of the run failed"]);
  });
  it("the panel derives unproved from those blockers and lists only the runs the version names", () => {
    const src = panel();
    expect(src).toMatch(/const named = generatedScope\.runs\.filter\(\(r\) => r\.named\);/);
    expect(src).toMatch(/const gsUnproved = gsBlockers\.length > 0;/);
    // with its place number in the version's run list, the same number as in the other lists (ux01-04; review R-2 of N2)
    expect(src).toMatch(/\{named\.map\(\(r\) => <option key=\{r\.id\} value=\{r\.id\}>\{runOption\(r, place\(r\.id\)\)\}/);
  });
});
