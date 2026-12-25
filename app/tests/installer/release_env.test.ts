// T-ENT01-04 deciding evidence, plan section 6 row UPD-01, the installer's part (REQ-UPD-01; ADR-009 point 2, revision v0.44): the
// installer writes the name of the release into the environment of each function that it deploys, at an install and at an upgrade. The
// name comes from the verified release, never from the configuration or the installer's own environment. The database keeps no such
// record. The deploys of the whole install and upgrade commands: tests/installer/apply.test.ts and tests/installer/upgrade.test.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { deployBuild, DeployError, RELEASE_VARIABLE, writeBuildOutput } from "../../installer/deploy.mjs";
import { releaseName } from "../../installer/preflight.mjs";
import { CYBEROS_RELEASE, runningRelease } from "../../src/config/installation";
import { release } from "./_release";
import { tmp, values, world } from "./_world";

const FN = "app/functions/api.func/.vc-config.json", MW = "app/functions/mw.func/.vc-config.json";
const written = (dir: string, name: string) => JSON.parse(readFileSync(join(dir, ".vercel", "output", name.slice("app/".length)), "utf8")) as { environment?: Record<string, string> };
const build = () => release({ version: "2027.1.8", edit: (x) => {
  x.files.set(MW, Buffer.from(JSON.stringify({ runtime: "edge", environment: { KEPT: "value", [RELEASE_VARIABLE]: "2020.1.1" } }) + "\n"));
} });

describe("CYBEROS_RELEASE, written by the installer", () => {
  it("the installer and the application use one name, and the application reads what the installer writes", () => {
    expect(RELEASE_VARIABLE).toBe(CYBEROS_RELEASE);
    for (const m of [{ version: "2027.1.8" }, { version: "2027.1.8", candidate: true, candidate_number: 3 }]) {
      const name = releaseName(m as Parameters<typeof releaseName>[0]);
      expect(runningRelease({ [RELEASE_VARIABLE]: name })).toBe(name);
    }
  });
  it("each function gets the release's name; its other values stay, and a value that the build carried is replaced", () => {
    const r = build(), dir = tmp(); const before = JSON.parse(r.files.get(FN)!.toString()) as object;
    writeBuildOutput(r.files, r.links, dir, "2027.1.8");
    expect(written(dir, FN)).toEqual({ ...before, environment: { [RELEASE_VARIABLE]: "2027.1.8" } });
    expect(written(dir, MW)).toEqual({ runtime: "edge", environment: { KEPT: "value", [RELEASE_VARIABLE]: "2027.1.8" } });
  });
  it("a missing or malformed name, and a function configuration of another form, deploy nothing", () => {
    const r = build();
    for (const name of [undefined, "", "latest", "2027.1.8 x"]) expect(() => writeBuildOutput(r.files, r.links, tmp(), name as string), String(name)).toThrow(/the name of the release is missing or malformed/);
    for (const text of ["not json", "[]", "null", '{"environment":[]}', '{"environment":"x"}']) {
      const files = new Map(r.files); files.set(FN, Buffer.from(text));
      expect(() => writeBuildOutput(files, r.links, tmp(), "2027.1.8"), text).toThrow(DeployError);
    }
  });
  it("a deploy takes the name that its caller read from the release, never the installer's environment", async () => {
    const w = world(), r = build(); let seen: Record<string, string> | undefined;
    await deployBuild({ files: r.files, links: r.links, release: "2027.1.8-candidate.2", values: values(), fetch: w.io.fetch!, ambient: { PATH: "/usr/bin", [RELEASE_VARIABLE]: "2020.1.1" },
      runVercel: (args, o) => { seen = written(o.cwd, FN).environment; expect(o.env).not.toHaveProperty(RELEASE_VARIABLE); return w.io.runVercel!(args, o); } });
    expect(seen).toEqual({ [RELEASE_VARIABLE]: "2027.1.8-candidate.2" });
  });
});
