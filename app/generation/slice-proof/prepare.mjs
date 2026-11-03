// Prepares one isolated generation workspace (REQ-SRC-05) outside the repository: the declared inputs only, each checked
// against the committed contract file, plus the container recipe. Nothing else of the repository is copied.
//   node generation/slice-proof/prepare.mjs gen-draft-v1|gen-draft-v2 <new empty directory>
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { contract } from "./contract.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "..", "..", "..");
const [name, target] = process.argv.slice(2);
if (!name || !target) throw new Error("usage: node generation/slice-proof/prepare.mjs gen-draft-v1|gen-draft-v2 <new empty directory>");
const dir = resolve(target);
if (existsSync(dir) && readdirSync(dir).length) throw new Error(`${dir} is not empty: use a new directory per run`);
if (dir.startsWith(resolve(repo) + "/")) throw new Error("the workspace must be outside the repository");

const committed = readFileSync(join(here, `contract-${name}.json`), "utf8");
const built = contract(name);
if (JSON.stringify(built, null, 2) + "\n" !== committed) throw new Error(`contract-${name}.json differs from the files at this commit: the inputs changed after the contract was written`);

for (const i of built.allowed_inputs) { mkdirSync(dirname(join(dir, "inputs", i.ref)), { recursive: true }); cpSync(join(repo, i.ref), join(dir, "inputs", i.ref)); }
for (const f of ["Dockerfile", "compose.yaml", "observe.mjs"]) cpSync(join(here, "workspace", f), join(dir, f));
for (const f of ["package.json", "package-lock.json"]) cpSync(join(repo, "app", f), join(dir, f));
mkdirSync(join(dir, "out")); mkdirSync(join(dir, "obs"));
writeFileSync(join(dir, "contract.json"), committed);
writeFileSync(join(dir, "PROMPT.txt"), `Read /work/inputs/app/generation/${name}.md and follow it exactly. Read only the files under /work/inputs. Write the three output files it names into /work/out.\n`);
console.log(`workspace ready: ${dir}\n  inputs: ${built.allowed_inputs.length} files, hashes as in contract-${name}.json\n  next: fill the FILL: fields of ${join(dir, "contract.json")}, then build (see sdd/plan/ops/slice-proof-run.md)`);
