// Runs the deciding checks on one candidate output and writes the manifest-ready results file.
//   SLICE_OUT=<dir with the three output files> SLICE_RECIPE=gen-draft-v1|gen-draft-v2 SLICE_RESULTS=<file.json> npm run slice:check
// The results file is written whether the checks pass or fail; the run fails when any check fails.
import { it, expect } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { outputHashes, runChecks, type Recipe } from "./checks";

const sha = (p: string) => createHash("sha256").update(readFileSync(p)).digest("hex");

it("deciding checks of the slice proof", async () => {
  const out = process.env.SLICE_OUT, recipe = process.env.SLICE_RECIPE as Recipe, file = process.env.SLICE_RESULTS;
  if (!out || !file || !["gen-draft-v1", "gen-draft-v2"].includes(recipe)) throw new Error("set SLICE_OUT, SLICE_RECIPE (gen-draft-v1|gen-draft-v2) and SLICE_RESULTS");
  // hashed before any candidate code runs in this process; the recording session compares them with the contract's
  const harness = Object.fromEntries(["checks.ts", "run.check.ts", "vitest.config.mts", "fixture/base.sql"].map((f) => [`app/generation/slice-proof/${f}`, sha(join(__dirname, f))]));
  const results = await runChecks(resolve(out), recipe);
  writeFileSync(resolve(file), JSON.stringify({
    recipe,
    harness,
    output_hashes: outputHashes(resolve(out)),
    all_checks_passed: results.every((r) => r.outcome === "pass"),
    results,
  }, null, 2) + "\n");
  expect(results.filter((r) => r.outcome === "fail")).toEqual([]);
});
