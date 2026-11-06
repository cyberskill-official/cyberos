// Isolation observations of the slice proof (REQ-SRC-05, run manifest isolation_observations). Run inside the generator
// workspace before and after generation (cloud/start.sh, PROMPT.md step 4):  node observe.mjs <label>
// Prints JSON: mounts, the inputs and their hashes, $HOME's files and digest (agent state), and network probes
// that show what the session could reach (registry, internet, inference: INFERENCE_URL, else the Anthropic API). Environment variable names only, never values.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const { fetch, AbortSignal } = globalThis;
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const walk = (d) => { try { return readdirSync(d).flatMap((f) => { const p = join(d, f); const s = statSync(p, { throwIfNoEntry: false }); return !s ? [] : s.isDirectory() ? walk(p) : s.isFile() ? [p] : []; }); } catch { return []; } };
const probe = async (url) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(5000) }); return `reached (HTTP ${r.status})`; } catch (e) { return `unreachable (${e.cause?.code ?? e.name})`; } };
const home = process.env.HOME;
// a file can vanish between listing and reading (npm's cache cleans its tmp/ after npm ci): left out, as if never listed
const gone = (e) => { if (e.code !== "ENOENT") throw e; return []; };
const homeHashed = walk(home).sort().flatMap((f) => { try { return [[f, sha(f)]]; } catch (e) { return gone(e); } });
const homeFiles = homeHashed.map(([f]) => f);
const digest = createHash("sha256");
for (const [f, h] of homeHashed) digest.update(`${relative(home, f)}\0${h}\0`);
const bulky = /^\.(local\/share\/pipx|local\/lib|cache|npm)\//;   // installed CLI code and caches: in the digest, not listed
console.log(JSON.stringify({
  label: process.argv[2] ?? "", at: new Date().toISOString(), user: process.env.USER ?? process.getuid?.(),
  mounts: readFileSync("/proc/mounts", "utf8").split("\n").filter((l) => l.includes(" /work")),
  inputs: walk("/work/inputs").sort().map((f) => ({ ref: relative("/work/inputs", f), sha256: sha(f) })),
  out: walk("/work/out").sort().map((f) => ({ file: relative("/work/out", f), sha256: sha(f) })),
  lockfile_sha256: sha("/work/package-lock.json"),
  home: { digest: digest.digest("hex"), files: homeFiles.length, listed: homeFiles.map((f) => relative(home, f)).filter((f) => !bulky.test(f)) },
  network: { registry: await probe("https://registry.npmjs.org/"), internet: await probe("https://example.com/"), inference: await probe(process.env.INFERENCE_URL ?? "https://api.anthropic.com/") },
  env_names: Object.keys(process.env).sort(),
}, null, 2));
