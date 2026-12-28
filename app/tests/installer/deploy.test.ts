// Installer deploy (T-DIST01-06, install-deploy; Stephen's choice A): the release's app/ tree becomes .vercel/output in a
// private directory and goes to production through the pinned Vercel CLI; the token reaches only the CLI's environment;
// a link may not lead out of the tree; a failed deploy leaves the database installed and says the application is not.
import { existsSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { DOMAIN_PAGES, DeployError, PRODUCTION, REREAD_MS, buildKeySwaps, deployBuild, deployedDetail, deploymentUrl, notServing, productionState, writeBuildOutput } from "../../installer/deploy.mjs";
import { secretsIn } from "./_secrets";
import { archiveOf, makeSigner, release, sshsig } from "./_release";
import { configFile, scanReports, tmp, values, world, FIXTURE_DOMAIN } from "./_world";

const SIGNER = makeSigner();

const NAME = "2027.1.8";   // the release that a deploy names (CYBEROS_RELEASE; tests/installer/release_env.test.ts)

describe("the build output", () => {
  it("is the archive's app/ tree under .vercel/output, links kept as links", () => {
    const r = release();
    const dir = tmp();
    const out = writeBuildOutput(r.files, r.links, dir, NAME);
    expect(readFileSync(join(out, "config.json"), "utf8")).toBe('{"version":3}\n');
    // the functions' traced project files sit beside .vercel/output, where vercel deploy --prebuilt reads them
    expect(readFileSync(join(dir, "node_modules", "dep", "index.js"), "utf8")).toBe("module.exports = 1;\n");
    expect(existsSync(join(out, "node_modules"))).toBe(false);
    expect(existsSync(join(out, "functions", "api.func", "index.js"))).toBe(true);
    expect(readlinkSync(join(out, "functions", "other.func"))).toBe("api.func");
    expect(existsSync(join(out, "installer"))).toBe(false);
  });
  it("refuses a link out of the tree and a release without a build", () => {
    const r = release();
    expect(() => writeBuildOutput(r.files, new Map([["app/static/x", "../../../outside"]]), tmp(), NAME)).toThrow(DeployError);
    const intoVercel = release({ edit: (x) => x.files.set("app-files/.vercel/output/config.json", Buffer.from("{}")) });
    expect(() => writeBuildOutput(intoVercel.files, intoVercel.links, tmp(), NAME)).toThrow(/inside \.vercel/);
    const nobuild = release({ edit: (x) => x.files.delete("app/config.json") });
    expect(() => writeBuildOutput(nobuild.files, new Map(), tmp(), NAME)).toThrow(/no application build/);
  });
  it("gives each installation its own Next build keys, in every file that holds them (dist01-09-build-host)", () => {
    const keys = { NEXT_SERVER_ACTIONS_ENCRYPTION_KEY: "A".repeat(43) + "=", __NEXT_PREVIEW_MODE_ID: "4".repeat(32),
      __NEXT_PREVIEW_MODE_SIGNING_KEY: "b".repeat(64), __NEXT_PREVIEW_MODE_ENCRYPTION_KEY: "d".repeat(64) };
    const r = release({ edit: (x) => {
      x.files.set("app/functions/mw.func/.vc-config.json", Buffer.from(JSON.stringify({ runtime: "edge", environment: keys }) + "\n"));
      x.files.set("app-files/.next/server/server-reference-manifest.json", Buffer.from(`{"encryptionKey":"${keys.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY}"}`));
      x.files.set("app-files/.next/prerender-manifest.json", Buffer.from(`{"preview":{"previewModeId":"${keys.__NEXT_PREVIEW_MODE_ID}","previewModeSigningKey":"${keys.__NEXT_PREVIEW_MODE_SIGNING_KEY}","previewModeEncryptionKey":"${keys.__NEXT_PREVIEW_MODE_ENCRYPTION_KEY}"},"x":"é"}`));
      x.files.set("app/config.json", Buffer.from(`{"version":3,"routes":[{"has":[{"type":"cookie","value":"${keys.__NEXT_PREVIEW_MODE_ID}"}]}]}`));
    } });
    const install = () => {
      const dir = tmp(); writeBuildOutput(r.files, r.links, dir, NAME);
      return {
        env: JSON.parse(readFileSync(join(dir, ".vercel", "output", "functions", "mw.func", ".vc-config.json"), "utf8")).environment,
        manifest: readFileSync(join(dir, ".next", "server", "server-reference-manifest.json"), "utf8"),
        prerender: readFileSync(join(dir, ".next", "prerender-manifest.json"), "utf8"),
      };
    };
    const tmpOut = (rel: typeof r) => { const dir = tmp(); return writeBuildOutput(rel.files, rel.links, dir, NAME); };
    const [a, b] = [install(), install()];
    for (const [k, v] of Object.entries(keys)) {
      expect(a.env[k] === v).toBe(false);
      expect(a.env[k].length).toBe(v.length);
      expect(a.env[k] === b.env[k]).toBe(false);   // never shared between two installations
    }
    expect(a.manifest === `{"encryptionKey":"${a.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY}"}`).toBe(true);
    expect(a.prerender === `{"preview":{"previewModeId":"${a.env.__NEXT_PREVIEW_MODE_ID}","previewModeSigningKey":"${a.env.__NEXT_PREVIEW_MODE_SIGNING_KEY}","previewModeEncryptionKey":"${a.env.__NEXT_PREVIEW_MODE_ENCRYPTION_KEY}"},"x":"é"}`).toBe(true);   // other bytes unchanged
    const cfg = readFileSync(join(tmpOut(r), "config.json"), "utf8");
    expect(cfg.includes(keys.__NEXT_PREVIEW_MODE_ID)).toBe(false);   // the routing rule that names the preview id too
    expect(buildKeySwaps(release().files).size).toBe(0);   // a build without them is written as it is
    // a middleware that is no longer an edge function: the keys are still found in Next's manifests
    const manifestsOnly = new Map([
      ["app-files/.next/server/server-reference-manifest.json", Buffer.from(JSON.stringify({ encryptionKey: keys.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY }))],
      ["app-files/.next/prerender-manifest.json", Buffer.from(JSON.stringify({ preview: { previewModeId: keys.__NEXT_PREVIEW_MODE_ID,
        previewModeSigningKey: keys.__NEXT_PREVIEW_MODE_SIGNING_KEY, previewModeEncryptionKey: keys.__NEXT_PREVIEW_MODE_ENCRYPTION_KEY } }))],
    ]);
    expect([...buildKeySwaps(manifestsOnly).keys()].sort().join() === Object.values(keys).sort().join()).toBe(true);
    // keys a Next upgrade moved: refused, never deployed shared (review 5726958278 L1)
    expect(() => buildKeySwaps(new Map([["app-files/.next/prerender-manifest.json", Buffer.from('{"previewKeys":{}}')]]))).toThrow(/does not hold Next's build keys/);
    expect(() => buildKeySwaps(new Map([["app-files/.next/server/server-reference-manifest.json", Buffer.from("not json")]]))).toThrow(DeployError);
  });
  it("reads the production URL from the CLI's output", () => {
    expect(deploymentUrl("Inspect: https://vercel.com/a/b\nProduction: https://sdd-x-1.vercel.app [2s]")).toBe("https://sdd-x-1.vercel.app");
    expect(deploymentUrl("Error: nothing")).toBeNull();
    // drill-d1-lows L1: an alias line, also after the deployment's own line, is not read; without a Production line the first URL
    expect(deploymentUrl("Production: https://sdd-x-1.vercel.app [2s]\nAliased: https://sdd-x.vercel.app [3s]")).toBe("https://sdd-x-1.vercel.app");
    expect(deploymentUrl("https://sdd-x-1.vercel.app\nAliased: https://sdd-x.vercel.app")).toBe("https://sdd-x-1.vercel.app");
    expect(deploymentUrl("Aliased: https://sdd-x.vercel.app")).toBeNull();
    expect(deploymentUrl("Preview: https://sdd-x-0.vercel.app\nProduction: https://sdd-x-1.vercel.app")).toBe("https://sdd-x-1.vercel.app");
  });
});

describe("deployBuild", () => {
  it("gives the token, organization and project to the CLI's environment only, and removes its directory", async () => {
    const w = world();
    const r = release();
    const d = await deployBuild({ files: r.files, links: r.links, release: NAME, values: values(), runVercel: w.io.runVercel!, fetch: w.io.fetch!, ambient: { PATH: "/usr/bin", SOME_TOKEN: "unrelated-ambient-value" } });
    expect(d).toEqual({ url: "https://sdd-example-abc123.vercel.app", domains: [`sdd.${FIXTURE_DOMAIN}`, "sdd-example.vercel.app"] });
    expect(deployedDetail(d)).toBe(`deployed to production (https://sdd-example-abc123.vercel.app), production-served: served at sdd.${FIXTURE_DOMAIN}, sdd-example.vercel.app`);
    const c = w.calls.vercel[0];
    expect(c.built).toBe(true);
    expect(c.args.slice(0, 4)).toEqual(["deploy", "--prebuilt", "--prod", "--yes"]);
    expect(secretsIn(c.args.join(" "))).toEqual([]);
    expect(c.env.VERCEL_TOKEN === values().VERCEL_TOKEN).toBe(true);
    expect([c.env.VERCEL_ORG_ID, c.env.VERCEL_PROJECT_ID, c.env.PATH]).toEqual([values().VERCEL_ORG_ID, values().VERCEL_PROJECT_ID, "/usr/bin"]);
    expect(c.env.SOME_TOKEN).toBeUndefined();
    expect(existsSync(c.cwd)).toBe(false);
  });
  it("throws when the CLI fails, and nothing reaches production", async () => {
    const w = world({ deploy: { status: 1 } });
    const r = release();
    await expect(deployBuild({ files: r.files, links: r.links, release: NAME, values: values(), runVercel: w.io.runVercel!, fetch: w.io.fetch! })).rejects.toThrow(/deploy: the CLI exited 1/);
    expect(w.state.deployed).toBe(false);
    expect(w.calls.fetch).toEqual([]);   // nothing to read back
  });
});

// drill-d1 (finding D1, sdd/plan/ops/drill-run-2026-11-13.md): after an Instant Rollback the CLI reports production while the
// production domains keep serving the old deployment; the deploy is done only when they serve the new one
describe("what production serves after the deploy (drill-d1)", () => {
  it("served: reads the deployment, the project's production domains and each domain's alias, the token in a header only", async () => {
    const w = world();
    const p = await productionState({ url: "https://sdd-example-abc123.vercel.app", values: values(), fetch: w.io.fetch! });
    expect(p).toEqual({ state: PRODUCTION.SERVED, domains: [`sdd.${FIXTURE_DOMAIN}`, "sdd-example.vercel.app"], other: [] });
    expect(w.calls.fetch).toEqual([
      "https://api.vercel.com/v13/deployments/sdd-example-abc123.vercel.app?teamId=team_abcdefghijklmnop",
      "https://api.vercel.com/v9/projects/prj_abcdefghijklmnopqrst/domains?production=true&redirects=false&limit=100&teamId=team_abcdefghijklmnop",
      `https://api.vercel.com/v4/aliases/sdd.${FIXTURE_DOMAIN}?projectId=prj_abcdefghijklmnopqrst&teamId=team_abcdefghijklmnop`,
      "https://api.vercel.com/v4/aliases/sdd-example.vercel.app?projectId=prj_abcdefghijklmnopqrst&teamId=team_abcdefghijklmnop",
    ]);
    expect(w.calls.headers.every((h) => h.Authorization === `Bearer ${values().VERCEL_TOKEN}`)).toBe(true);
  });
  it("not promoted: the deploy fails with the state's code and names the deployment to promote", async () => {
    const w = world({ production: "other" });
    const r = release();
    const e = await deployBuild({ files: r.files, links: r.links, release: NAME, values: values(), runVercel: w.io.runVercel!, fetch: w.io.fetch!, wait: w.io.wait }).catch((x) => x);
    expect(e).toBeInstanceOf(DeployError);
    expect(secretsIn(e.message)).toEqual([]);
    expect(e.message.replace(FIXTURE_DOMAIN, "FIXTURE")).toMatch(/^deploy: production-not-promoted: sdd\.FIXTURE, sdd-example\.vercel\.app still serve another deployment, so the project's automatic promotion is off \(an Instant Rollback turns it off\); promote https:\/\/sdd-example-abc123\.vercel\.app /);
    expect(e.message).toContain("`vercel promote https://sdd-example-abc123.vercel.app`");
  });
  it("unverified: an API that does not answer, or a CLI that printed no deployment URL, fails the deploy too", async () => {
    const r = release();
    const w = world({ production: "unreadable" });
    await expect(deployBuild({ files: r.files, links: r.links, release: NAME, values: values(), runVercel: w.io.runVercel!, fetch: w.io.fetch!, wait: w.io.wait }))
      .rejects.toThrow(/^deploy: production-unverified: the CLI deployed https:\/\/sdd-example-abc123\.vercel\.app but the deployment could not be read/);
    const noUrl = deployBuild({ files: r.files, links: r.links, release: NAME, values: values(), fetch: world().io.fetch!, runVercel: async () => ({ status: 0, stdout: `Production: https://sdd.${FIXTURE_DOMAIN} [2s]` }) });
    await expect(noUrl).rejects.toThrow(/^deploy: production-unverified: the CLI deployed but the CLI printed no vercel\.app deployment URL/);
    const offline = await productionState({ url: "https://sdd-example-abc123.vercel.app", values: values(), fetch: (async () => { throw new TypeError("fetch failed"); }) as typeof fetch });
    expect(offline.state).toBe(PRODUCTION.UNVERIFIED);
    // a personal account (not team_...) is addressed without teamId
    const own = world();
    await productionState({ url: "https://sdd-example-abc123.vercel.app", values: { ...values(), VERCEL_ORG_ID: "abcdefghijklmnop" }, fetch: own.io.fetch! });
    expect(own.calls.fetch.join(" ")).not.toContain("teamId");
  });
  it("reads only verified production domains, names each one not served, and an alias it cannot read is unverified, not a rollback", async () => {
    const domains = [{ name: `a.${FIXTURE_DOMAIN}`, redirect: null, gitBranch: null, verified: true }, { name: `b.${FIXTURE_DOMAIN}`, redirect: null, gitBranch: null },
      { name: `www.${FIXTURE_DOMAIN}`, redirect: `a.${FIXTURE_DOMAIN}` }, { name: `dev.${FIXTURE_DOMAIN}`, gitBranch: "dev" }, { name: `qa.${FIXTURE_DOMAIN}`, customEnvironmentId: "env_1" },
      { name: `pending.${FIXTURE_DOMAIN}`, verified: false }];
    const api = (alias: Record<string, number | string>) => (async (url: string | URL) => {
      const u = new URL(String(url));
      if (u.pathname.startsWith("/v13/deployments/")) return Response.json({ id: "dpl_new" });
      if (u.pathname.endsWith("/domains")) return Response.json({ domains });
      const a = alias[u.pathname.slice("/v4/aliases/".length)];
      return typeof a === "number" ? new Response(null, { status: a }) : a ? Response.json({ deploymentId: a }) : new Response(null, { status: 500 });
    }) as typeof fetch;
    const at = { url: "https://sdd-example-abc123.vercel.app", values: values() };
    expect(await productionState({ ...at, fetch: api({ [`a.${FIXTURE_DOMAIN}`]: "dpl_new", [`b.${FIXTURE_DOMAIN}`]: "dpl_old" }) }))
      .toEqual({ state: PRODUCTION.NOT_PROMOTED, domains: [`a.${FIXTURE_DOMAIN}`, `b.${FIXTURE_DOMAIN}`], other: [`b.${FIXTURE_DOMAIN}`] });
    expect((await productionState({ ...at, fetch: api({ [`a.${FIXTURE_DOMAIN}`]: "dpl_new", [`b.${FIXTURE_DOMAIN}`]: 404 }) })).other).toEqual([`b.${FIXTURE_DOMAIN}`]);   // no alias: not served
    for (const status of [403, 429, 500]) {
      const p = await productionState({ ...at, fetch: api({ [`a.${FIXTURE_DOMAIN}`]: "dpl_new", [`b.${FIXTURE_DOMAIN}`]: status }) });
      expect([status, p.state, p.why]).toEqual([status, PRODUCTION.UNVERIFIED, `what b.${FIXTURE_DOMAIN} serves could not be read`]);
    }
    expect(notServing(PRODUCTION.UNVERIFIED)).toBe("deployed, serving not confirmed (production-unverified); check the production address as the deploy step says");
    expect(Object.values(PRODUCTION)).toEqual(["production-served", "production-not-promoted", "production-unverified"]);   // as deploy.d.mts types them
  });
  // drill-d1-lows L3: the list of production domains is read page by page, as long as an answer names a next page
  it("reads every page of the production domains, and a project with more pages than it reads is unverified", async () => {
    const seen: string[] = [];
    const paged = (pages: number) => (async (url: string | URL) => {
      const u = new URL(String(url));
      if (u.pathname.startsWith("/v13/deployments/")) return Response.json({ id: "dpl_new" });
      if (u.pathname.endsWith("/domains")) {
        seen.push(u.searchParams.get("until") ?? "first");
        const n = u.searchParams.has("until") ? Number(u.searchParams.get("until")) : 0;
        return Response.json({ domains: [{ name: `d${n}.example.org` }], pagination: { next: n + 1 < pages ? n + 1 : null } });
      }
      return Response.json({ deploymentId: "dpl_new", projectId: values().VERCEL_PROJECT_ID });
    }) as typeof fetch;
    const at = { url: "https://sdd-example-abc123.vercel.app", values: values() };
    expect(await productionState({ ...at, fetch: paged(3) })).toEqual({ state: PRODUCTION.SERVED, domains: ["d0.example.org", "d1.example.org", "d2.example.org"], other: [] });
    expect(seen).toEqual(["first", "1", "2"]);
    expect(await productionState({ ...at, fetch: paged(DOMAIN_PAGES + 1) })).toMatchObject({ state: PRODUCTION.UNVERIFIED, why: `the project has more than ${DOMAIN_PAGES * 100} production domains` });
  });
  // drill-d1-lows L5: a domain whose alias another Vercel project holds is not this project's to promote
  it("a production domain that another project serves is unverified, not a rollback to promote", async () => {
    const api = (async (url: string | URL) => {
      const u = new URL(String(url));
      if (u.pathname.startsWith("/v13/deployments/")) return Response.json({ id: "dpl_new" });
      if (u.pathname.endsWith("/domains")) return Response.json({ domains: [{ name: "a.example.org" }, { name: "b.example.org" }] });
      return u.pathname.endsWith("/a.example.org") ? Response.json({ deploymentId: "dpl_new", projectId: values().VERCEL_PROJECT_ID })
        : Response.json({ deploymentId: "dpl_elsewhere", projectId: "prj_someoneelsesproject" });
    }) as typeof fetch;
    expect(await productionState({ url: "https://sdd-example-abc123.vercel.app", values: values(), fetch: api }))
      .toEqual({ state: PRODUCTION.UNVERIFIED, domains: [], other: [], why: "b.example.org is assigned to another Vercel project" });
  });
  // drill-d1-lows L2: Vercel can assign the production domains a few seconds after the CLI ends, so the deploy reads them again
  it("reads production again after each wait before it refuses, and succeeds when a later read shows the deployment served", async () => {
    const r = release();
    let reads = 0;
    const late = world();
    const base = late.io.fetch!;
    const fetchLate = (async (url: string | URL, init?: RequestInit) => {
      const u = new URL(String(url));
      if (u.pathname.startsWith("/v4/aliases/")) return Response.json({ deploymentId: reads >= 2 ? "dpl_new" : "dpl_old" });
      if (u.pathname.startsWith("/v13/deployments/")) reads++;
      return base(url, init);
    }) as typeof fetch;
    const waits: number[] = [], logged: string[] = [];
    const wait = async (ms: number) => { waits.push(ms); };
    const d = await deployBuild({ files: r.files, links: r.links, release: NAME, values: values(), runVercel: late.io.runVercel!, fetch: fetchLate, wait, log: (l) => logged.push(l) });
    expect(d.url).toBe("https://sdd-example-abc123.vercel.app");
    expect([reads, waits]).toEqual([2, [REREAD_MS[0]]]);
    expect(logged).toContain("  production: production-not-promoted; read again in 5 s");
    const never = world({ production: "other" }), neverWaits: number[] = [];
    await expect(deployBuild({ files: r.files, links: r.links, release: NAME, values: values(), runVercel: never.io.runVercel!, fetch: never.io.fetch!, wait: async (ms) => { neverWaits.push(ms); } }))
      .rejects.toThrow(/^deploy: production-not-promoted: /);
    expect(neverWaits).toEqual([...REREAD_MS]);
    expect(never.calls.fetch.filter((u) => u.includes("/v13/deployments/"))).toHaveLength(REREAD_MS.length + 1);
  });
});

describe("install with a deploy that fails", () => {
  it("reports the database installed and the application not deployed, exit 1, no token anywhere", async () => {
    const w = world({ deploy: { status: 1 } });
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    const report = join(dir, "install-report.json");
    const code = await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op", "--report", report], w.io);
    expect(code).toBe(1);
    expect(secretsIn(w.output())).toEqual([]);
    expect(secretsIn(readFileSync(report, "utf8"))).toEqual([]);
    const rep = JSON.parse(readFileSync(report, "utf8"));
    expect(rep.outcome).toBe("deploy failed; the database is installed, the application is not deployed");
    expect(rep.steps.at(-1)).toMatchObject({ step: "deploy", result: "failed" });
  });
});

describe("install with sign-up off (dist01-run3 S4), or with another way to sign in on (REQ-ACC-01)", () => {
  it.each([["sign-up off", { signup: false }, "\"Allow new users to sign up\" is off"], ["the Email provider on", { others: ["email"] }, "sign-in methods other than Google are on: email;"]])(
    "%s: is refused before apply: nothing pushed, nothing deployed", async (_what, o, says) => {
    const w = world(o);
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    expect(await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op", "--report", join(dir, "r.json")], w.io)).toBe(1);
    expect(w.output()).toContain(`refused: sign-in: ${says}`);
    expect([w.calls.cli.length, w.calls.vercel.length]).toEqual([0, 0]);   // a call holds the password or the token
    // the refusal comes before apply (dist01-run3-guide-fixes-lows): the database is only read, the first owner is not set and no
    // report is written, so the operator fixes the setting and runs install again on the same project
    expect(w.calls.queries.filter((q) => !/^\s*select\b/i.test(q))).toEqual([]);
    expect(w.state.firstOwner).toBeNull();
    expect(existsSync(join(dir, "r.json"))).toBe(false);
  });
});

describe("install output filter (dist01-run3 I1)", () => {
  it("prints the application origin as it is and still masks a secret the CLI echoes", async () => {
    const w = world({ deploy: { status: 1 } });
    w.io.runVercel = () => ({ status: 1, stdout: `Aliased: ${values().APP_ORIGIN}\nError: token ${values().VERCEL_TOKEN} refused` });
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    expect(await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op", "--report", join(dir, "r.json")], w.io)).toBe(1);
    expect(secretsIn(w.output())).toEqual([]);
    expect(w.output()).toContain(`vercel: Aliased: ${values().APP_ORIGIN}`);
    expect(w.output()).toContain("vercel: Error: token [secret] refused");
  });
});

describe("install whose deploy production does not serve (drill-d1)", () => {
  it("unverified: exit 1, the outcome says serving is not confirmed", async () => {
    const w = world({ production: "unreadable" });
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    const report = join(dir, "install-report.json");
    expect(await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op", "--report", report], w.io)).toBe(1);
    expect(JSON.parse(readFileSync(report, "utf8")).outcome).toBe("deployed, serving not confirmed (production-unverified); check the production address as the deploy step says; the database is installed, nothing else to run");
  });
  it("is not reported installed: exit 1, the deploy step names production-not-promoted", async () => {
    const w = world({ production: "other" });
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    const report = join(dir, "install-report.json");
    const code = await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), "--operator", "Op", "--report", report], w.io);
    expect(code).toBe(1);
    const rep = JSON.parse(readFileSync(report, "utf8"));
    expect(rep.outcome).toBe("deployed, not serving (production-not-promoted); promote the deployment the deploy step names; the database is installed, nothing else to run");
    expect(rep.steps.at(-1)).toMatchObject({ step: "deploy", result: "failed" });
    expect(rep.steps.at(-1).detail).toMatch(/^deploy: production-not-promoted: /);
    expect(w.output()).toMatch(/FAIL deploy: deploy: production-not-promoted: .*vercel promote https:\/\/sdd-example-abc123\.vercel\.app/);
  });
});

// keep last: the scan sees every report this file wrote
describe("plan §6 DIST-02", () => {
  it("every report this file wrote passes the gitleaks rules and the configured-value scan", () => {
    const s = scanReports();
    expect(s.reports).toBeGreaterThan(0);
    expect(s.findings).toEqual([]);
  });
});
