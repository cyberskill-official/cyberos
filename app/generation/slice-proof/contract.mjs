// Builds the generation contract inputs of the slice proof (REQ-SRC-01; migration 0009 create_generation_contract) from
// the files at the current commit: every hash computed, nothing typed by hand. From revision r5 the routes are cloud
// routes (DEC-227, DEC-228; architecture v0.3 §8): Claude Code on the web, two different models, each `FILL:` model ID
// named by Stephen; the contract is approved and frozen only after that. r1 to r4 (local routes) stay as approved files.
// r7: the recipes say a draft_versions row is created with only the listed columns given (DEC-230).
// r6: observe.mjs skips files that vanish while it reads $HOME (run 1 attempt 14 stopped there) and probes the Anthropic API.
//   node generation/slice-proof/contract.mjs gen-draft-v1|gen-draft-v2 [--write]   (prints, or writes contract-<name>.json)
// prepare.mjs refuses a run when a committed contract file differs from what this builds at the checked-out commit.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const ref = (r, extra = {}) => ({ ref: r, sha256: createHash("sha256").update(readFileSync(join(repo, r))).digest("hex"), ...extra });
const route = (id) => ({
  route: id, harness: "Claude Code on the web (claude.ai/code), a fresh cloud session per attempt",
  harness_version: "not pinnable: recorded per run by start.sh (claude --version, obs/agent-version.txt) and disclosed in the manifest (DEC-228)",
  model: "FILL: exact model ID (for example claude-opus-5-5)", model_pinned_by: ".claude/settings.json of the workspace repository, written by prepare.mjs",
  settings: { smoke_check_runs_max: 8, temperature: "the agent's own, not settable", context: "the agent's own, not settable" },
});
export function contract(name) {
  if (!["gen-draft-v1", "gen-draft-v2"].includes(name)) throw new Error("name must be gen-draft-v1 or gen-draft-v2");
  const harness = ["checks.ts", "run.check.ts", "vitest.config.mts", "fixture/base.sql"].map((f) => ref(`app/generation/slice-proof/${f}`));
  const check = (c, criterion, expected) => ({ check: c, criterion, expected, harness });
  return {
    name,
    recipe_sha256: ref(`app/generation/${name}.md`).sha256,
    allowed_inputs: [
      ref("sdd/specs/sdd-first-gui/spec.md", { governs: "§3 J-02 (REQ-J02-01..05), §4 discovery group, §6 Save discovery/source draft, §13 Save conflict, §14" }),
      ref("docs/constitution.md", { governs: "C-07, C-08" }),
      ref("sdd/plan/architecture.md", { governs: "§§1-4" }),
      ref(`app/generation/${name}.md`, { governs: "the recipe" }),
      ref("app/generation/slice-proof/fixture/base.sql", { governs: "base schema the migration runs on" }),
      ref("app/package.json", { governs: "dependency manifest" }),
      ref("app/package-lock.json", { governs: "dependency pins" }),
    ],
    dependency_pins: {
      lockfile: ref("app/package-lock.json"),
      workspace: ["observe.mjs", "smoke.mjs", "cloud/start.sh", "cloud/PROMPT.md"].map((f) => ref(`app/generation/slice-proof/workspace/${f}`)),
      toolchain: { node: "the cloud VM's, recorded by start.sh (obs/node-version.txt)", cloud_vm: "Claude Code on the web's default environment image (Ubuntu 24.04), not pinnable" },
    },
    profile_bounds: {
      reading: "DEC-227, DEC-228 (architecture v0.3 §8, Gate 1 DEC-229): cloud routes after both local routes failed run 1 (DEC-213, PRG-1653)",
      cost_basis: "Stephen's existing Claude Team plan, extra usage off for the runs, no marginal spend; DEC-021's USD 0 cap governs SDD's own AI requests, not external generation",
      data_terms: "Claude Team plan: no training on inputs or outputs (D-022)",
      locality: "Claude Code on the web; a new private workspace repository per attempt holding only the declared inputs, the checks the generator runs and .claude/settings.json",
      inputs: "public (the specification set) and synthetic; no secret in the workspace repository or the cloud environment", timebox_days_per_route: 2,
      routes: [route("C"), route("D")],
      handoff: "route C runs 1 and 2, route D run 3 (another model, same contract and checks)",
    },
    declared_network: [
      { kind: "package registry", ref: "https://registry.npmjs.org, the environment's custom allowlist and its only host", when: "start.sh (npm ci of the pinned lockfile); nothing else is installed" },
      { kind: "inference", ref: "the Anthropic API, the agent's own requests (reachable at every network level)", when: "generation" },
      { kind: "git", ref: "GitHub through Claude Code's GitHub proxy, independent of the allowlist: clone of the workspace repository, push of the session branch", when: "session start and end" },
    ],
    deciding_checks: [
      check("ac08-race", "AC-08", "two saves on one base: first saved, second a conflict with both contents; a stale AI proposal a conflict; no row lost; replay idempotent"),
      check("ac02-denial", "AC-02", "non-member, not admitted and removed member saves refused (ERR_FORBIDDEN or ERR_NOT_FOUND), nothing written; RLS: zero rows to them and to anon, rows to a member"),
      check("schema-conformance", "REQ-J02-04", "drafts and draft_versions columns and types of the recipe; RLS on; one accepted row per version; kind accepted|conflict"),
      check("api-contract", "architecture §3", "200 saved / 409 conflict with both versions / 401 / 404 unknown draft or non-member (DEC-160) / 422 bad body"),
      check("conflict-ui", "spec §13 Save conflict", `both contents, the ${name} conflict message, keep-current and use-mine buttons, nothing resolved on render`),
    ],
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [name, flag] = process.argv.slice(2);
  const text = JSON.stringify(contract(name), null, 2) + "\n";
  if (flag === "--write") writeFileSync(join(here, `contract-${name}.json`), text); else process.stdout.write(text);
}
