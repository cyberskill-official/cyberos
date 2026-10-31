// Installer deploy (T-DIST01-06, install-deploy; Stephen's choice A): the release's app/ tree becomes .vercel/output in a
// private directory and goes to production through the pinned Vercel CLI; the token reaches only the CLI's environment;
// a link may not lead out of the tree; a failed deploy leaves the database installed and says the application is not.
import { existsSync, readFileSync, readlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { DeployError, deployBuild, deployedDetail, deploymentUrl, writeBuildOutput } from "../../installer/deploy.mjs";
import { archiveOf, makeSigner, release, sshsig } from "./_release";
import { configFile, scanReports, tmp, values, world } from "./_world";

const SIGNER = makeSigner();

describe("the build output", () => {
  it("is the archive's app/ tree under .vercel/output, links kept as links", () => {
    const r = release();
    const dir = tmp();
    const out = writeBuildOutput(r.files, r.links, dir);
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
    expect(() => writeBuildOutput(r.files, new Map([["app/static/x", "../../../outside"]]), tmp())).toThrow(DeployError);
    const intoVercel = release({ edit: (x) => x.files.set("app-files/.vercel/output/config.json", Buffer.from("{}")) });
    expect(() => writeBuildOutput(intoVercel.files, intoVercel.links, tmp())).toThrow(/inside \.vercel/);
    const nobuild = release({ edit: (x) => x.files.delete("app/config.json") });
    expect(() => writeBuildOutput(nobuild.files, new Map(), tmp())).toThrow(/no application build/);
  });
  it("reads the production URL from the CLI's output", () => {
    expect(deploymentUrl("Inspect: https://vercel.com/a/b\nProduction: https://sdd-x-1.vercel.app [2s]")).toBe("https://sdd-x-1.vercel.app");
    expect(deploymentUrl("Error: nothing")).toBeNull();
  });
});

describe("deployBuild", () => {
  it("gives the token, organization and project to the CLI's environment only, and removes its directory", async () => {
    const w = world();
    const r = release();
    const d = await deployBuild({ files: r.files, links: r.links, values: values(), runVercel: w.io.runVercel!, ambient: { PATH: "/usr/bin", SOME_TOKEN: "unrelated-ambient-value" } });
    expect(d.url).toBe("https://sdd-example-abc123.vercel.app");
    const c = w.calls.vercel[0];
    expect(c.built).toBe(true);
    expect(c.args.slice(0, 4)).toEqual(["deploy", "--prebuilt", "--prod", "--yes"]);
    expect(c.args.join(" ")).not.toContain(values().VERCEL_TOKEN);
    expect(c.env).toMatchObject({ VERCEL_TOKEN: values().VERCEL_TOKEN, VERCEL_ORG_ID: values().VERCEL_ORG_ID, VERCEL_PROJECT_ID: values().VERCEL_PROJECT_ID, PATH: "/usr/bin" });
    expect(c.env.SOME_TOKEN).toBeUndefined();
    expect(existsSync(c.cwd)).toBe(false);
  });
  it("throws when the CLI fails, and nothing reaches production", async () => {
    const w = world({ deploy: { status: 1 } });
    const r = release();
    await expect(deployBuild({ files: r.files, links: r.links, values: values(), runVercel: w.io.runVercel! })).rejects.toThrow(/deploy: the CLI exited 1/);
    expect(w.state.deployed).toBe(false);
  });
  it("a CLI that exits 0 without a *.vercel.app URL is still a deploy: production moved", async () => {
    const r = release();
    const d = await deployBuild({ files: r.files, links: r.links, values: values(), runVercel: async () => ({ status: 0, stdout: "Production: https://sdd.example.org [2s]" }) });
    expect(d.url).toBeNull();
    expect(deployedDetail(d)).toBe("deployed to production; the CLI printed no vercel.app URL (a custom domain only?), the hosting project shows the deployment");
    expect(deployedDetail({ url: "https://x.vercel.app" })).toBe("deployed to production (https://x.vercel.app)");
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
    const rep = JSON.parse(readFileSync(report, "utf8"));
    expect(rep.outcome).toBe("deploy failed; the database is installed, the application is not deployed");
    expect(rep.steps.at(-1)).toMatchObject({ step: "deploy", result: "failed" });
    expect(w.output()).not.toContain(values().VERCEL_TOKEN);
    expect(readFileSync(report, "utf8")).not.toContain(values().VERCEL_TOKEN);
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
