// Installer deploy (T-DIST01-06, install-deploy; ADR-009 Decisions 2 and 3; Stephen's choice A, 2026-10-29 03:15 +07): the
// release's prebuilt application output (the archive's app/, the Vercel Build Output API's tree) is written to a private
// directory as .vercel/output and deployed to production with the pinned Vercel CLI (`vercel deploy --prebuilt --prod`).
// The functions' traced project files (the archive's app-files/, named by each .vc-config.json filePathMap) are written at
// the same paths beside .vercel/output, where the CLI looks for them (T-DIST01-09 first run, PRG-1402).
// The token, organization and project come from the configuration and reach the CLI only in its environment (VERCEL_TOKEN,
// VERCEL_ORG_ID, VERCEL_PROJECT_ID), never as an argument. Files are written before links, every path and link target is
// checked to stay inside the tree, and nothing is written through a link. A deploy that fails leaves the deployment that
// was serving in place: production moves only when the CLI succeeds. Next's build keys (the server-actions key and the
// preview-mode id and keys) are made per build, so every installation of a release would share them: each install
// replaces them with its own in every file it writes (dist01-09-build-host).
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";

export class DeployError extends Error {
  constructor(message) { super(`deploy: ${message}`); this.name = "DeployError"; }
}

const inside = (root, p) => { const r = relative(root, p); return r !== "" && !r.startsWith("..") && !r.startsWith(sep) && !r.includes(`..${sep}`); };

// each key's own format, so a replacement has the same length as the build's value
const BUILD_KEYS = {
  NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: () => randomBytes(32).toString("base64"),
  __NEXT_PREVIEW_MODE_ID: () => randomBytes(16).toString("hex"),
  __NEXT_PREVIEW_MODE_SIGNING_KEY: () => randomBytes(32).toString("hex"),
  __NEXT_PREVIEW_MODE_ENCRYPTION_KEY: () => randomBytes(32).toString("hex"),
};

// where Next keeps them besides an edge function's environment: the node functions read these two manifests
const MANIFEST_KEYS = [
  ["app-files/.next/server/server-reference-manifest.json", (m) => [["NEXT_SERVER_ACTIONS_ENCRYPTION_KEY", m?.encryptionKey]]],
  ["app-files/.next/prerender-manifest.json", (m) => [["__NEXT_PREVIEW_MODE_ID", m?.preview?.previewModeId],
    ["__NEXT_PREVIEW_MODE_SIGNING_KEY", m?.preview?.previewModeSigningKey], ["__NEXT_PREVIEW_MODE_ENCRYPTION_KEY", m?.preview?.previewModeEncryptionKey]]],
];

const json = (data) => { try { return JSON.parse(data.toString("utf8")); } catch { return undefined; } };

/** {build value: this installation's value} for the build keys a function's .vc-config.json environment or Next's
 *  manifests hold, so the swap does not depend on the middleware staying an edge function. */
export function buildKeySwaps(files) {
  const found = [];
  for (const [name, data] of files) {
    if (name.startsWith("app/functions/") && name.endsWith("/.vc-config.json")) {
      const env = json(data)?.environment;
      for (const key of Object.keys(BUILD_KEYS)) found.push([key, env?.[key]]);
    }
  }
  for (const [name, read] of MANIFEST_KEYS) {
    if (!files.has(name)) continue;
    const pairs = read(json(files.get(name)));
    // a manifest whose keys are not where this Next keeps them (an upgrade moved them): never deploy them shared
    if (!pairs.every(([, v]) => typeof v === "string" && v.length >= 16)) throw new DeployError(`${name} does not hold Next's build keys where this installer looks for them`);
    found.push(...pairs);
  }
  const swaps = new Map();
  for (const [key, v] of found) if (typeof v === "string" && v.length >= 16 && !swaps.has(v)) swaps.set(v, BUILD_KEYS[key]());
  return swaps;
}

const swapped = (data, swaps) => {
  if (!swaps.size) return data;
  let text = data.toString("latin1");   // byte for byte: the keys are ASCII, every other byte stays as it was
  for (const [from, to] of swaps) text = text.split(from).join(to);
  return Buffer.from(text, "latin1");
};

/** Write the release's app/ members to <dir>/.vercel/output (files, then links) and its app-files/ members to <dir>.
 *  Returns the output directory. */
export function writeBuildOutput(files, links, dir) {
  const out = join(dir, ".vercel", "output");
  mkdirSync(out, { recursive: true });
  const target = (name) => {
    const p = resolve(out, name.slice("app/".length));
    if (!inside(out, p)) throw new DeployError(`${name} lies outside the build output`);
    return p;
  };
  const swaps = buildKeySwaps(files);
  const app = [...files.keys()].filter((n) => n.startsWith("app/")).sort();
  if (!app.includes("app/config.json")) throw new DeployError("the release holds no application build (app/config.json)");
  for (const name of app) {
    const p = target(name);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, swapped(files.get(name), swaps), { flag: "wx", mode: 0o644 });   // wx: never through an existing file or link
  }
  for (const name of [...files.keys()].filter((n) => n.startsWith("app-files/")).sort()) {
    const p = resolve(dir, name.slice("app-files/".length));
    if (!inside(dir, p) || p === join(dir, ".vercel") || inside(join(dir, ".vercel"), p)) throw new DeployError(`${name} lies outside the project or inside .vercel`);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, swapped(files.get(name), swaps), { flag: "wx", mode: 0o644 });
  }
  for (const [name, link] of [...links].filter(([n]) => n.startsWith("app/")).sort()) {
    const p = target(name);
    if (!inside(out, resolve(dirname(p), link))) throw new DeployError(`${name} links outside the build output`);
    mkdirSync(dirname(p), { recursive: true });
    symlinkSync(link, p);
  }
  return out;
}

/** The deployment URL the CLI prints (its last https URL), or null. */
export const deploymentUrl = (output) => String(output).match(/https:\/\/[A-Za-z0-9.-]+\.vercel\.app\b/g)?.pop() ?? null;

/** The step detail of a deploy: the URL, or why there is none (a custom domain only, a changed output format). */
export const deployedDetail = (d) => d.url ? `deployed to production (${d.url})`
  : "deployed to production; the CLI printed no vercel.app URL (a custom domain only?), the hosting project shows the deployment";

/**
 * Deploy the release's application build to production. `runVercel(args, {cwd, env})` runs the pinned CLI → {status,
 * signal, error, stdout}. Returns {url}, null when the CLI printed no vercel.app URL; throws DeployError. The working directory is removed afterwards.
 */
export async function deployBuild({ files, links, values, runVercel, ambient = process.env, log = () => {} }) {
  let dir;
  try {
    // any failure here (a full disk, a refused path) is a deploy failure: nothing reached production
    try { dir = mkdtempSync(join(tmpdir(), "sdd-deploy-")); writeBuildOutput(files, links, dir); }
    catch (e) { throw e instanceof DeployError ? e : new DeployError(`the build output could not be written (${typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : "error"})`); }
    const env = Object.fromEntries(["PATH", "HOME", "TMPDIR", "LANG", "LC_ALL"].filter((k) => ambient[k] !== undefined).map((k) => [k, ambient[k]]));
    Object.assign(env, { VERCEL_TOKEN: values.VERCEL_TOKEN, VERCEL_ORG_ID: values.VERCEL_ORG_ID, VERCEL_PROJECT_ID: values.VERCEL_PROJECT_ID, VERCEL_TELEMETRY_DISABLED: "1" });
    const r = await runVercel(["deploy", "--prebuilt", "--prod", "--yes", "--cwd", dir], { cwd: dir, env });
    for (const line of String(r.stdout ?? "").split("\n")) if (line.trim()) log(`  vercel: ${line}`);
    if (r.status !== 0) throw new DeployError(r.error ? `the CLI did not complete (${String(r.error).replace(/[^A-Z0-9_]/gi, "")})` : r.signal ? `the CLI was stopped (${r.signal})` : `the CLI exited ${r.status}`);
    // the CLI succeeded, so production moved: a missing URL (a custom domain only, a changed output format) is not a failure
    return { url: deploymentUrl(r.stdout) };
  } finally {
    // cleanup never decides the outcome: a deploy that succeeded stays reported as one
    if (dir) try { rmSync(dir, { recursive: true, force: true }); } catch { /* left behind: the release's own build output */ }
  }
}
