// Prepares one isolated generation workspace (REQ-SRC-05) outside the repository: the declared inputs only, each checked
// against the contract, plus the container recipe pinned to the contract's image digests. Nothing else of the repository
// is copied. A run needs the approved contract: the committed contract file with every FILL: value filled and nothing
// else changed, so every run of one contract (runs 2 and 3 share gen-draft-v2's) cites one digest.
//   node generation/slice-proof/prepare.mjs gen-draft-v1|gen-draft-v2 <new empty directory> <approved contract.json>
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { contract } from "./contract.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const [name, target, approvedPath] = process.argv.slice(2);
if (!name || !target || !approvedPath) throw new Error("usage: node generation/slice-proof/prepare.mjs gen-draft-v1|gen-draft-v2 <new empty directory> <approved contract.json>");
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
for (const k of ["base_image", "relay_image"]) if (!/@sha256:[0-9a-f]{64}$/.test(String(approved.dependency_pins?.toolchain?.[k]))) bad.push(`/dependency_pins/toolchain/${k} is not an image digest (…@sha256: and 64 hex characters)`);
if (bad.length) throw new Error(`${approvedPath} is not the ${name} contract of this commit with its FILL: values filled:\n  ${bad.join("\n  ")}\n` +
  "(an input changed after the contract was written: rebuild it with contract.mjs --write and have it approved again)");

for (const i of built.allowed_inputs) { mkdirSync(dirname(join(dir, "inputs", i.ref)), { recursive: true }); cpSync(join(repo, i.ref), join(dir, "inputs", i.ref)); }
for (const f of ["Dockerfile", "compose.yaml", "observe.mjs", "smoke.mjs"]) cpSync(join(here, "workspace", f), join(dir, f));
for (const f of ["package.json", "package-lock.json"]) cpSync(join(repo, "app", f), join(dir, f));
mkdirSync(join(dir, "out")); mkdirSync(join(dir, "obs"));
writeFileSync(join(dir, "contract.json"), approvedText);
// docker compose reads .env: the images by the digests the contract names
writeFileSync(join(dir, ".env"), `BASE_IMAGE=${approved.dependency_pins.toolchain.base_image}\nRELAY_IMAGE=${approved.dependency_pins.toolchain.relay_image}\n`);
writeFileSync(join(dir, "PROMPT.txt"), `Read /work/inputs/app/generation/${name}.md and follow it exactly. Read only the files under /work/inputs. Write the three output files it names into /work/out.\n`);
console.log(`workspace ready: ${dir}\n  inputs: ${built.allowed_inputs.length} files, hashes as in the approved contract\n  next: the build in step 6 of sdd/plan/ops/slice-proof-run.md`);
