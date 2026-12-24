// Builds the run manifest of one slice-proof run (REQ-SRC-06; the fields of run_manifests in migration 0009) from what the
// run left: the approved contract, the workspace repository after the session (obs/, out/, its git log) and results.json of
// the deciding checks. Nothing is typed by hand except the run's kind and task; what cannot be observed is listed in
// unknown_metadata. Source hashes are read from this repository at the commit the workspace was prepared from.
//   node generation/slice-proof/manifest.mjs clean-regeneration|repair|handoff <workspace> <approved contract.json> <source commit> <task> ["<model seen by a person, who, when>"]
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [kind, ws, contractPath, commit, task, seen] = process.argv.slice(2);
if (!["clean-regeneration", "repair", "handoff"].includes(kind) || !ws || !contractPath || !commit || !task)
  throw new Error("usage: manifest.mjs clean-regeneration|repair|handoff <workspace> <approved contract.json> <source commit> <task>");
const repo = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const sha = (buf) => createHash("sha256").update(buf).digest("hex");
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const atCommit = (path) => sha(execFileSync("git", ["-C", repo, "show", `${commit}:${path}`], { maxBuffer: 1 << 26 }));

// the constitution is at docs/constitution.md; a commit before revision v0.42 holds it at sdd/constitution.md (DEC-564)
const constitution = git(repo, "ls-tree", "--name-only", commit, "docs/constitution.md").trim() || "sdd/constitution.md";

const contractText = readFileSync(contractPath);
const contract = JSON.parse(contractText);
const before = json(join(ws, "obs/before.json")), after = json(join(ws, "obs/after.json")), results = json(join(ws, "results.json"));
const settings = json(join(ws, ".claude/settings.json"));
const route = contract.profile_bounds.routes.find((r) => r.model === settings.model);
if (!route) throw new Error(`the workspace's model ${settings.model} is no route of the contract`);
const head = git(ws, "rev-parse", "HEAD").trim(), base = git(ws, "rev-parse", "main").trim();
const trailer = (k) => git(ws, "log", "-1", `--format=%(trailers:key=${k},valueonly)`).trim();
const adrs = git(repo, "ls-tree", "--name-only", commit, "sdd/plan/adr/").trim().split("\n").filter((f) => f.endsWith(".md"));

// isolation: what observe.mjs saw before and after, compared; the synced claude.ai content of the cloud home named
const listedBefore = new Set(before.home.listed), listedAfter = new Set(after.home.listed);
const synced = (l, dir, depth) => [...new Set(l.filter((f) => f.startsWith(`.claude/${dir}/synced/`) && f.split("/").length > depth).map((f) => f.split("/")[depth - 1]))].filter((n) => !n.startsWith(".") && n !== "manifest.json").map((n) => n.replace(/\.meta\.json$/, "")).sort();
const inputsMatch = (o) => o.inputs.length === contract.allowed_inputs.length && o.inputs.every((i) => contract.allowed_inputs.some((c) => c.ref === i.ref && c.sha256 === i.sha256));
const outFiles = after.out.filter((o) => o.file !== ".gitkeep");

console.log(JSON.stringify({
  manifest_format: "run_manifests (migration 0009), REQ-SRC-06",
  kind,
  contract: { name: contract.name, file: basename(contractPath), contract_sha256: sha(contractText), recipe_sha256: contract.recipe_sha256 },
  source_hashes: {
    commit,
    package: Object.fromEntries(["sdd/specs/sdd-first-gui/spec.md", constitution, "sdd/plan/plan.md", "sdd/plan/architecture.md", "sdd/tasks/tasks.md"].map((p) => [p, atCommit(p)])),
    adr: Object.fromEntries(adrs.map((p) => [p, atCommit(p)])),
  },
  task_scope: { task, slice: "discovery draft persistence (architecture §8)", criteria: ["AC-32", "AC-33"], recipe: results.recipe },
  actual_inputs: after.inputs,
  toolchain: {
    agent: readFileSync(join(ws, "obs/agent-version.txt"), "utf8").trim(), node: readFileSync(join(ws, "obs/node-version.txt"), "utf8").trim(),
    lockfile_sha256: after.lockfile_sha256, pins: contract.dependency_pins,
  },
  recipe_command: "one message to a new Claude Code on the web session: `Follow PROMPT.md in the repository root exactly.` (PROMPT.md and start.sh pinned in the contract's dependency_pins.workspace)",
  environment_ref: {
    repository: git(ws, "remote", "get-url", "origin").trim().replace(/\.git$/, ""), prepared_commit: base,
    session: trailer("Claude-Session"), cloud_environment: "slice-proof (Custom network: registry.npmjs.org only)",
  },
  agent_observed: {
    route: route.route, harness: route.harness, model_pinned: settings.model, model_pinned_by: route.model_pinned_by,
    commit_coauthor: trailer("Co-Authored-By"), ...(seen ? { model_seen_in_session: seen } : {}), settings: route.settings,
  },
  output_commit: head,
  output_hashes: results.output_hashes,
  results: results.results,
  checks_run: { from_commit: commit, harness: results.harness, all_checks_passed: results.all_checks_passed },
  unknown_metadata: [
    "the model actually served is not observable; the pinned model ID and the commit's co-author line are recorded",
    "temperature and context are the agent's own and not settable",
    "the cloud VM image is not pinnable (Claude Code on the web's default environment image)",
    "whether the session loaded or used any synced claude.ai skill or plugin is not observable here; the session transcript is at environment_ref.session",
    "the agent reads the Anthropic API directly; its requests are not captured",
  ],
  isolation_observations: [
    { observed: "user and mounts", before: before.user, after: after.user, mounts: after.mounts },
    { observed: "network", before: before.network, after: after.network },
    { observed: "inputs equal the contract's allowed inputs", before: inputsMatch(before), after: inputsMatch(after) },
    { observed: "lockfile unchanged", value: before.lockfile_sha256 === after.lockfile_sha256 },
    { observed: "out holds only the outputs, equal to the checked hashes", files: outFiles.map((o) => o.file), equal: outFiles.every((o) => results.output_hashes[o.file] === o.sha256) },
    { observed: "home", files_before: before.home.files, files_after: after.home.files,
      listed_added: after.home.listed.filter((f) => !listedBefore.has(f)), listed_removed: before.home.listed.filter((f) => !listedAfter.has(f)) },
    { observed: "environment variable names added", value: after.env_names.filter((e) => !before.env_names.includes(e)) },
    { observed: "synced claude.ai content in the home before generation", plugins: synced(before.home.listed, "plugins", 5), skills: synced(before.home.listed, "skills", 5),
      mcp_json: before.home.listed.filter((f) => f.endsWith(".mcp.json")).length },
    { observed: "before.json digest recorded by start.sh", sha256: readFileSync(join(ws, "obs/before.sha256"), "utf8").split(/\s/)[0] },
  ],
}, null, 2));
