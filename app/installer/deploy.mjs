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
// Each function's environment gets the name of the release (CYBEROS_RELEASE), so the application knows which release it is; the
// database keeps no such record (T-ENT01-04; ADR-009 point 2, revision v0.44).
// After the CLI succeeds, the deploy is done only when every production domain of the project serves the new deployment
// (drill-d1, finding D1 of sdd/plan/ops/drill-run-2026-11-13.md): after an Instant Rollback Vercel stops assigning the
// production domains to new deployments while the CLI still reports production. The installer refuses with the state's
// code and names the deployment to promote; it does not promote it itself, because promoting undoes an operator's rollback
// and turns the project's automatic promotion back on, a hosting setting ADR-009's deploy step does not own.
import { randomBytes } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { RELEASE_NAME } from "./preflight.mjs";

export class DeployError extends Error {
  /** `state`: the PRODUCTION state when the CLI deployed but production was not read back as serving it, else undefined. */
  constructor(message, state) { super(`deploy: ${message}`); this.name = "DeployError"; this.state = state; }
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

/** The variable that tells the application which release it is (T-ENT01-04; ADR-009 point 2; src/config/installation.ts). */
export const RELEASE_VARIABLE = "CYBEROS_RELEASE";

/** A function's .vc-config.json with the release's name in its environment. Its other values stay as they are. */
function withRelease(name, data, release) {
  const config = json(data), env = config?.environment ?? {};
  if (typeof config !== "object" || config === null || Array.isArray(config) || typeof env !== "object" || Array.isArray(env)) throw new DeployError(`${name} is not a function configuration that the installer can write the release name in`);
  return Buffer.from(`${JSON.stringify({ ...config, environment: { ...env, [RELEASE_VARIABLE]: release } })}\n`);
}

/** Write the release's app/ members to <dir>/.vercel/output (files, then links) and its app-files/ members to <dir>.
 *  `release` is the name of the release, which each function gets in its environment. Returns the output directory. */
export function writeBuildOutput(files, links, dir, release) {
  if (!RELEASE_NAME.test(release)) throw new DeployError("the name of the release is missing or malformed");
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
    const data = swapped(files.get(name), swaps);
    writeFileSync(p, name.startsWith("app/functions/") && name.endsWith("/.vc-config.json") ? withRelease(name, data, release) : data, { flag: "wx", mode: 0o644 });   // wx: never through an existing file or link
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

/** The deployment URL the CLI prints, or null: the vercel.app URL of its "Production:" line, else its first vercel.app URL. A line
 *  that names an alias is never read, because an alias such as <project>.vercel.app can still serve the earlier deployment
 *  (drill-d1-lows L1). */
export const deploymentUrl = (output) => {
  const url = (line) => line.match(/https:\/\/[A-Za-z0-9.-]+\.vercel\.app\b/)?.[0] ?? null;
  const lines = String(output).split("\n").filter((l) => !/alias/i.test(l) && url(l));
  return url(lines.find((l) => /^\W*Production:/.test(l)) ?? lines[0] ?? "");
};

/** The step detail of a deploy that production serves; it names the state, as the report of a refused deploy does (L4). */
export const deployedDetail = (d) => `deployed to production (${d.url}), ${PRODUCTION.SERVED}: served at ${d.domains.join(", ")}`;

/** What production serves after a deploy (DEC-248: declared once; the deploy step, its refusals and the tests read these). */
export const PRODUCTION = Object.freeze({ SERVED: "production-served", NOT_PROMOTED: "production-not-promoted", UNVERIFIED: "production-unverified" });

/** The waits, in milliseconds, before each read again of what production serves when a read does not show it served: Vercel can
 *  assign the production domains a few seconds after the CLI ends (drill-d1-lows L2). */
export const REREAD_MS = Object.freeze([5000, 10000]);
/** The most pages of the project's production domains read, 100 a page; a project with more is unverified (L3). */
export const DOMAIN_PAGES = 20;

/** The outcome words for a deploy the CLI made that production was not read back as serving: one text per state, for
 *  install, upgrade and restore alike. */
export const notServing = (state) => state === PRODUCTION.NOT_PROMOTED
  ? "deployed, not serving (production-not-promoted); promote the deployment the deploy step names"
  : "deployed, serving not confirmed (production-unverified); check the production address as the deploy step says";

/**
 * Whether every production domain of the configured project serves the deployment at `url`, read back from the Vercel API
 * (the deployment by its hostname, the project's production domains, each domain's alias) → {state, domains, other}:
 * `domains` the production domains, `other` those serving another deployment. Anything that cannot be read is UNVERIFIED.
 */
export async function productionState({ url, values, fetch, timeoutMs = 15000 }) {
  const unverified = (why) => ({ state: PRODUCTION.UNVERIFIED, domains: [], other: [], why });
  if (!url) return unverified("the CLI printed no vercel.app deployment URL");
  const team = values.VERCEL_ORG_ID.startsWith("team_") ? `teamId=${encodeURIComponent(values.VERCEL_ORG_ID)}` : "";
  // → the answer's body on 200, NOT_FOUND on 404 (an alias that does not exist), null otherwise (refused, limited, failed)
  const NOT_FOUND = {};
  const get = async (path, query = "") => {
    const q = [query, team].filter(Boolean).join("&");
    const r = await fetch(`https://api.vercel.com${path}${q ? `?${q}` : ""}`, { redirect: "manual", signal: globalThis.AbortSignal.timeout(timeoutMs),
      headers: { Authorization: `Bearer ${values.VERCEL_TOKEN}` } });
    return r.status === 200 ? r.json().catch(() => null) : r.status === 404 ? NOT_FOUND : null;
  };
  try {
    const project = encodeURIComponent(values.VERCEL_PROJECT_ID);
    const id = (await get(`/v13/deployments/${encodeURIComponent(new URL(url).hostname)}`))?.id;
    if (typeof id !== "string") return unverified("the deployment could not be read");
    // every page of the list (L3): each answer names the next page's start in pagination.next, until it names none
    const domains = [];
    for (let page = 0, until = null; ; page++) {
      if (page === DOMAIN_PAGES) return unverified(`the project has more than ${DOMAIN_PAGES * 100} production domains`);
      const body = await get(`/v9/projects/${project}/domains`, `production=true&redirects=false&limit=100${until === null ? "" : `&until=${until}`}`);
      if (!Array.isArray(body?.domains)) return unverified("the project's production domains could not be read");
      domains.push(...body.domains.filter((d) => typeof d?.name === "string" && !d.redirect && !d.gitBranch && !d.customEnvironmentId && d.verified !== false).map((d) => d.name));
      until = body.pagination?.next;
      if (!Number.isSafeInteger(until)) break;
    }
    if (!domains.length) return unverified("the project's production domains could not be read");
    const other = [];
    for (const name of domains) {
      const alias = await get(`/v4/aliases/${encodeURIComponent(name)}`, `projectId=${project}`);
      if (alias === null || (alias !== NOT_FOUND && typeof alias?.deploymentId !== "string")) return unverified(`what ${name} serves could not be read`);
      // a domain that another project's deployment serves is not this project's to promote (L5)
      if (alias !== NOT_FOUND && typeof alias.projectId === "string" && alias.projectId !== values.VERCEL_PROJECT_ID) {
        return unverified(`${name} is assigned to another Vercel project`);
      }
      if (alias === NOT_FOUND || alias.deploymentId !== id) other.push(name);
    }
    return { state: other.length ? PRODUCTION.NOT_PROMOTED : PRODUCTION.SERVED, domains, other };
  } catch {
    return unverified("the Vercel API is not reachable over verified HTTPS");
  }
}

/**
 * Deploy the release's application build to production; `release` is its name (releaseName of its manifest). `runVercel(args, {cwd, env})` runs the pinned CLI → {status,
 * signal, error, stdout}; `fetch` reads back what production serves, again after each wait of REREAD_MS (`wait`; the tests give
 * one that does not wait) while it does not show it served. Returns {url, domains} once every production domain serves the
 * deployment; throws DeployError otherwise, its message led by the PRODUCTION state. The working directory is removed afterwards.
 */
export async function deployBuild({ files, links, release, values, runVercel, fetch, ambient = process.env, log = () => {}, wait = (ms) => new Promise((r) => globalThis.setTimeout(r, ms)) }) {
  let dir;
  try {
    // any failure here (a full disk, a refused path) is a deploy failure: nothing reached production
    try { dir = mkdtempSync(join(tmpdir(), "sdd-deploy-")); writeBuildOutput(files, links, dir, release); }
    catch (e) { throw e instanceof DeployError ? e : new DeployError(`the build output could not be written (${typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : "error"})`); }
    const env = Object.fromEntries(["PATH", "HOME", "TMPDIR", "LANG", "LC_ALL"].filter((k) => ambient[k] !== undefined).map((k) => [k, ambient[k]]));
    Object.assign(env, { VERCEL_TOKEN: values.VERCEL_TOKEN, VERCEL_ORG_ID: values.VERCEL_ORG_ID, VERCEL_PROJECT_ID: values.VERCEL_PROJECT_ID, VERCEL_TELEMETRY_DISABLED: "1" });
    const r = await runVercel(["deploy", "--prebuilt", "--prod", "--yes", "--cwd", dir], { cwd: dir, env });
    for (const line of String(r.stdout ?? "").split("\n")) if (line.trim()) log(`  vercel: ${line}`);
    if (r.status !== 0) throw new DeployError(r.error ? `the CLI did not complete (${String(r.error).replace(/[^A-Z0-9_]/gi, "")})` : r.signal ? `the CLI was stopped (${r.signal})` : `the CLI exited ${r.status}`);
    // the CLI succeeded; production moved only if the production domains serve the deployment (drill-d1)
    const url = deploymentUrl(r.stdout);
    let p = await productionState({ url, values, fetch });
    for (const ms of REREAD_MS) {   // read again before a refusal (L2); a CLI that printed no URL gives nothing to read again
      if (p.state === PRODUCTION.SERVED || !url) break;
      log(`  production: ${p.state}; read again in ${ms / 1000} s`);
      await wait(ms);
      p = await productionState({ url, values, fetch });
    }
    if (p.state === PRODUCTION.NOT_PROMOTED) throw new DeployError(`${p.state}: ${p.other.join(", ")} still serve${p.other.length > 1 ? "" : "s"} another deployment, `
      + `so the project's automatic promotion is off (an Instant Rollback turns it off); promote ${url} (Vercel dashboard: Deployments, the deployment's menu, `
      + `Promote; or \`vercel promote ${url}\`), which turns it back on, then check ${p.other[0]} shows the new release`, p.state);
    if (p.state !== PRODUCTION.SERVED) throw new DeployError(`${p.state}: the CLI deployed${url ? ` ${url}` : ""} but ${p.why}, so it is not known that production `
      + "serves it; check the project's production domain shows the new release, and promote the deployment if it does not", p.state);
    return { url, domains: p.domains };
  } finally {
    // cleanup never decides the outcome: a deploy that succeeded stays reported as one
    if (dir) try { rmSync(dir, { recursive: true, force: true }); } catch { /* left behind: the release's own build output */ }
  }
}
