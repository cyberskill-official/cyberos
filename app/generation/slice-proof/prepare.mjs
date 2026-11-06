// Prepares one isolated generation workspace (REQ-SRC-05) outside the repository, as a git repository for a cloud route
// (contract r5, DEC-227): the declared inputs only, each checked against the contract, the checks the generator runs, the
// start script and prompt, and .claude/settings.json pinning the route's model. Nothing else of the repository is copied,
// and nothing the cloud session would load as configuration (no CLAUDE.md, rules, skills, agents, hooks, MCP). A run
// needs the approved contract: the committed contract file with every FILL: value filled and nothing else changed, so
// every run of one contract (runs 2 and 3 share gen-draft-v2's) cites one digest.
//   node generation/slice-proof/prepare.mjs gen-draft-v1|gen-draft-v2 <new empty directory> <approved contract.json> C|D
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { contract } from "./contract.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const [name, target, approvedPath, routeId] = process.argv.slice(2);
if (!name || !target || !approvedPath || !routeId) throw new Error("usage: node generation/slice-proof/prepare.mjs gen-draft-v1|gen-draft-v2 <new empty directory> <approved contract.json> C|D");
const dir = resolve(target);
if (existsSync(dir) && readdirSync(dir).length) throw new Error(`${dir} is not empty: use a new directory per run`);
// outside this checkout and outside the main checkout its worktrees share
const common = dirname(execFileSync("git", ["-C", repo, "rev-parse", "--path-format=absolute", "--git-common-dir"], { encoding: "utf8" }).trim());
let real = dir; while (!existsSync(real)) real = dirname(real);   // the nearest existing folder, symbolic links resolved
real = join(realpathSync(real), dir.slice(real.length));
for (const root of [realpathSync(repo), realpathSync(common)]) if (real === root || real.startsWith(root + "/")) throw new Error(`the workspace must be outside the repository (${root})`);

/** The approved contract equals the one built from the files at this commit, except that each FILL: value is filled. */
function differences(built, approved, at = "") {
  if (typeof built === "string" && built.startsWith("FILL")) return approved == null || approved === "" || (typeof approved === "string" && approved.startsWith("FILL")) ? [`${at} is not filled`] : [];
  if (built && typeof built === "object") {
    if (!approved || typeof approved !== "object" || Array.isArray(built) !== Array.isArray(approved)) return [`${at} differs`];
    const keys = new Set([...Object.keys(built), ...Object.keys(approved)]);
    return [...keys].flatMap((k) => differences(built[k], approved[k], `${at}/${k}`));
  }
  return built === approved ? [] : [`${at} differs`];
}
const approvedText = readFileSync(approvedPath, "utf8");
const approved = JSON.parse(approvedText);
const built = contract(name);
const bad = differences(built, approved);
const routes = approved.profile_bounds?.routes ?? [];
routes.forEach((r, i) => { if (!/^claude-[a-z0-9-]+$/.test(String(r.model))) bad.push(`/profile_bounds/routes/${i}/model is not a Claude model ID (claude-…)`); });
if (routes.length === 2 && routes[0].model === routes[1].model) bad.push("the two routes name the same model (DEC-227: two different models)");
const route = routes.find((r) => r.route === routeId);
if (!route) bad.push(`no route ${routeId} in the contract`);
if (bad.length) throw new Error(`${approvedPath} is not the ${name} contract of this commit with its FILL: values filled:\n  ${bad.join("\n  ")}\n` +
  "(an input changed after the contract was written: rebuild it with contract.mjs --write and have it approved again)");

for (const i of built.allowed_inputs) { mkdirSync(dirname(join(dir, "inputs", i.ref)), { recursive: true }); cpSync(join(repo, i.ref), join(dir, "inputs", i.ref)); }
for (const f of ["observe.mjs", "smoke.mjs", "cloud/start.sh", "cloud/PROMPT.md"]) cpSync(join(here, "workspace", f), join(dir, f.replace("cloud/", "")));
for (const f of ["package.json", "package-lock.json"]) cpSync(join(repo, "app", f), join(dir, f));
mkdirSync(join(dir, "out")); mkdirSync(join(dir, "obs")); mkdirSync(join(dir, ".claude"));
for (const d of ["out", "obs"]) writeFileSync(join(dir, d, ".gitkeep"), "");
writeFileSync(join(dir, ".gitignore"), "node_modules/\n.smoke/\n");
writeFileSync(join(dir, ".claude", "settings.json"), JSON.stringify({ model: route.model }, null, 2) + "\n");
// the approved contract stays beside the repository, not in it: it is no input of the generator
writeFileSync(join(dirname(dir), `${basename(dir)}.contract.json`), approvedText);
const git = (...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8" });
git("init", "-q", "-b", "main"); git("add", "-A");
git("-c", "user.name=slice-proof", "-c", "user.email=slice-proof@invalid", "commit", "-q", "-m", `slice proof workspace: ${name}, route ${routeId} (${route.model})`);
console.log(`workspace ready: ${dir}\n  inputs: ${built.allowed_inputs.length} files, hashes as in the approved contract\n  route ${routeId}: ${route.model} in .claude/settings.json\n  commit ${git("rev-parse", "HEAD").trim()}\n  next: step 6 of sdd/plan/ops/slice-proof-run.md (publish it)`);
