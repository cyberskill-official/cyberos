// T-SOURCE01-04 (AC-33): the slice proof's own run manifests through the run-manifest route (POST /api/v1/run-manifests,
// REQ-SRC-06), against generation contracts made from the approved contract files. The real manifests of runs 1 to 3 are
// recorded; a mismatched proof (the manifest citing another contract digest) and a code-only patch (the hand-edited output
// presented as a run) are refused. The manifests and contracts are read as committed in sdd/records/evidence; only
// environment_ref is passed as JSON text, since the route takes text there.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { boot, req, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST } from "@/app/api/v1/run-manifests/route";

const EV = join(__dirname, "..", "..", "..", "sdd", "records", "evidence", "source", "2026-11-05");
const read = (p: string) => JSON.parse(readFileSync(join(EV, p), "utf8"));
const rid = () => randomUUID();
type K = { contract_id: string; contract_sha256: string };
let q: (fn: string, args: unknown[]) => Promise<K>;
const contract = (file: string): Promise<K> => {
  const c = read(file);
  return q("create_generation_contract", [state.project, null, c.name, c.recipe_sha256, ...["allowed_inputs", "dependency_pins", "profile_bounds", "declared_network", "deciding_checks"].map((f) => JSON.stringify(c[f])), U.stephen, rid()]);
};
const post = (m: Record<string, unknown>, k: K, over: Record<string, unknown> = {}) => res(POST(req("POST", {
  contractId: k.contract_id, contractSha256: k.contract_sha256, kind: m.kind, sourceHashes: m.source_hashes, taskScope: m.task_scope,
  actualInputs: m.actual_inputs, toolchain: m.toolchain, recipeCommand: m.recipe_command, environmentRef: JSON.stringify(m.environment_ref),
  agentObserved: m.agent_observed, outputCommit: m.output_commit, outputHashes: m.output_hashes, results: m.results,
  unknownMetadata: m.unknown_metadata, isolationObservations: m.isolation_observations, requestId: rid(), ...over,
})));

let v1: K, v2: K, v1r6: K;
const run1 = read("run-1/run-1-c4/manifest.json");
beforeAll(async () => {
  await boot(); const db = state.db!;
  q = async (fn, args) => (await db.query<{ r: K }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  v1 = await contract("contract-gen-draft-v1.r7.approved.json");
  v2 = await contract("contract-gen-draft-v2.r7.approved.json");
  v1r6 = await contract("contract-gen-draft-v1.r6.approved.json");
});

describe("slice proof manifests through the run-manifest route (T-SOURCE01-04, AC-33)", () => {
  it("records the real manifests of runs 1 to 3 against their contracts, every check passed", async () => {
    for (const [file, k] of [["run-1/run-1-c4/manifest.json", v1], ["run-2/run-2-c1/manifest.json", v2], ["run-3/run-3-d1/manifest.json", v2]] as const) {
      const r = await post(read(file), k);
      expect(r.status, file).toBe(201);
      expect(r.body).toMatchObject({ status: "recorded", all_checks_passed: true });
    }
  });

  it("refuses a mismatched proof: run 1's manifest citing another contract's digest (r6, whose recipe differs)", async () => {
    expect(v1r6.contract_sha256).not.toBe(v1.contract_sha256);
    const r = await post(run1, v1, { contractSha256: v1r6.contract_sha256 });
    expect(r.status).toBe(422); expect(r.body.message).toMatch(/mismatched proof/);
  });

  it("refuses a code-only patch: a hand-edited route.ts presented as a run, whether it reads the old output or skips the deciding checks", async () => {
    const patched = { ...run1.output_hashes, "route.ts": "f".repeat(64) };
    const readsOutput = await post(run1, v1, { outputHashes: patched, actualInputs: [...run1.actual_inputs, { ref: "out/route.ts", sha256: run1.output_hashes["route.ts"] }] });
    expect(readsOutput.status).toBe(422); expect(readsOutput.body.message).toMatch(/undeclared or changed inputs/);
    const smokeOnly = await post(run1, v1, { outputHashes: patched, results: [{ check: "smoke", criterion: "none", outcome: "pass", evidence: ["the three files load"] }] });
    expect(smokeOnly.status).toBe(422); expect(smokeOnly.body.message).toMatch(/exactly the approved deciding checks/);
  });
});
