// scope-binding-lows (PRG-856) and the C-37 review of afa50299 (PRG-866): the submit form listed only runs whose commit is exactly
// the delivered version, and the delivery page hid its no-run notice as soon as any run matched, though only a named run can be
// cited; normCommit trimmed spaces only; the cited-run label had no test. The client mirrors same_commit (0079, 0081); the
// database decides, and these cases are checked against it.
import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, type Db } from "../db";
import { noNamedRun, normCommit, runStanding, sameCommit, unacknowledged } from "@/ui/outcomes";
import { parseGeneratedScope } from "@/domain/deliveries";
import { MACHINE_UNITS, REPO_UNITS } from "../machine-paths";

const src = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", ...p), "utf8");
const CASES: [string | null, string | null][] = [
  ["abcdef0123456789abcdef0123456789abcdef01", "abcdef0"], ["abcdef0123", "abcdef"], ["ABCDEF0123", "abcdef0"], ["abcdefg123", "abcdefg"],
  ["abcdef0-x", "abcdef0"], ["a".repeat(65), "a".repeat(7)], ["release 1", " RELEASE 1 "], ["release-1", "release 1"], ["\tcommit q\n", "Commit Q"],
  ["commit q ", "​COMMIT Q"], ["﻿abcdef0123⁠", "ABCDEF0"], [null, "abcdef0"], ["", ""], ["1234567", "12345678"],
];

let db: Db;
beforeAll(async () => { db = await open(); });

describe("the client reads commits as the database does (DEC-135, 0081)", () => {
  it("sameCommit agrees with same_commit on every case", async () => {
    for (const [a, b] of CASES) {
      const m = (await db.query<{ m: boolean }>(`select same_commit($1, $2) as m`, [a, b])).rows[0].m;
      expect([a, b, sameCommit(a, b)]).toEqual([a, b, m]);
    }
  });
  it("normCommit agrees with norm_commit on whitespace of every kind", async () => {
    for (const [a] of CASES.filter(([x]) => x !== null)) {
      const n = (await db.query<{ n: string }>(`select norm_commit($1) as n`, [a])).rows[0].n;
      expect([a, normCommit(a)]).toEqual([a, n]);
    }
  });
});

describe("runs on the delivery page and the submit form (DEC-133, scope-binding-lows)", () => {
  it("a run is labelled named, cited by the decision, or unnamed", () => {
    expect(runStanding({ id: "r1", named: true }, "r1")).toBe("named");
    expect(runStanding({ id: "r1", named: false }, "r1")).toBe("cited");
    expect(runStanding({ id: "r1", named: false }, "r2")).toBe("unnamed");
    expect(runStanding({ id: "r1", named: false }, null)).toBe("unnamed");
    expect(src("[deliveryId]", "page.tsx")).toMatch(/runStanding\(r, decided\?\.run_manifest_id\) === "cited" \? "cited by the decision"/);
  });
  it("the page warns that no run can be cited while no listed run is named, even when some match by prefix", () => {
    expect(noNamedRun([])).toBe(true);
    expect(noNamedRun([{ named: false }])).toBe(true);
    expect(noNamedRun([{ named: false }, { named: true }])).toBe(false);
    expect(src("[deliveryId]", "page.tsx")).toMatch(/gs\.generated_units\.length > 0 && noNamedRun\(gs\.runs\)/);
  });
  it("the submit form lists the runs that match only by prefix, as counted but not nameable", () => {
    const f = src("new", "SubmitForm.tsx");
    expect(f).toMatch(/const byPrefix = runs\.filter\(\(x\) => normCommit\(outputRef\) !== "" && !forOutput\.includes\(x\) && sameCommit\(x\.output_commit, outputRef\)\);/);
    expect(f).toMatch(/byPrefix\.length > 0 &&/);
  });
});

describe("the approver acknowledges uncounted out-of-scope runs (DEC-136) and only owners add versions (DEC-137)", () => {
  it("acceptance waits until every run to acknowledge is ticked; runs that need none are ignored", () => {
    const runs = [{ id: "a", to_acknowledge: true }, { id: "b", to_acknowledge: false }, { id: "c", to_acknowledge: true }];
    expect(unacknowledged(runs, [])).toEqual(["a", "c"]);
    expect(unacknowledged(runs, ["a"])).toEqual(["c"]);
    expect(unacknowledged(runs, ["a", "c", "b"])).toEqual([]);
    const panel = src("[deliveryId]", "ReviewActions.tsx");
    expect(panel).toMatch(/const acceptable = changedUnits\.length > 0 && scope\.length === 0 && pendingAck\.length === 0 &&/);
    expect(panel).toMatch(/acknowledgedRuns: toAcknowledge\.map\(\(r\) => r\.id\)\.filter\(\(id\) => acked\.includes\(id\)\)/);
  });
  it("the route passes acknowledged runs on as ids, and refuses anything else", () => {
    const base = { applies: false, changedUnits: ["app/src/x.ts"], coverageVersion: "a".repeat(64) };
    const id = "11111111-1111-4111-8111-111111111111";
    expect(parseGeneratedScope({ ...base, acknowledgedRuns: [id] })).toMatchObject({ acknowledged_runs: [id] });
    expect(parseGeneratedScope(base)).not.toHaveProperty("acknowledged_runs");
    expect(() => parseGeneratedScope({ ...base, acknowledgedRuns: "all" })).toThrow(/acknowledgedRuns must list run manifest ids/);
    expect(() => parseGeneratedScope({ ...base, acknowledgedRuns: ["not-a-uuid"] })).toThrow();
  });
  it("the page offers a new version only to the delivery's owners", () => {
    expect(src("[deliveryId]", "page.tsx")).toMatch(/\{v\.can_add_version \? <Link href=\{`\$\{base\}\/deliveries\/new\?delivery=/);
    // and the new-version page tells anyone else before they fill the form (C-37 review of 7b6ecd62, low 4)
    expect(src("new", "page.tsx")).toMatch(/if \(existing && !existing\.can_add_version\) return \(/);
  });
});

describe("W4 (DEC-202): a changed unit is a repository-relative path or a component name, never a machine path", () => {
  const base = { applies: false, coverageVersion: "a".repeat(64) };
  it("refuses absolute, home, drive and parent-relative paths; keeps relative paths and names", () => {
    for (const u of MACHINE_UNITS) expect(() => parseGeneratedScope({ ...base, changedUnits: [u] }), u).toThrow(/repository-relative/);
    expect(parseGeneratedScope({ ...base, changedUnits: ["TEST/walkthrough-delivery.md", "app/src/ui", "discovery draft slice"] })).toMatchObject({ changed_units: ["TEST/walkthrough-delivery.md", "app/src/ui", "discovery draft slice"] });
  });
  it("PR #425 review 5748356193 low 4: repo aliases and one-letter names pass, single-slash URIs and home forms do not, and a refused alias is named", () => {
    for (const u of REPO_UNITS) expect(parseGeneratedScope({ ...base, changedUnits: [u] }), u).toMatchObject({ changed_units: [u.trim()] });
    for (const u of ["file:/Users/x/y.md", "File:/x", "~alice/x.md", "~", " /Users/x", " ../x.md", "a/.. ", "${HOME}/x", "$USERPROFILE\\x"])
      expect(() => parseGeneratedScope({ ...base, changedUnits: [u] }), u).toThrow(/repository-relative/);
    expect(() => parseGeneratedScope({ ...base, changedUnits: ["~/components/Button.tsx"] })).toThrow(/~\/ import alias is refused too/);
  });
});
