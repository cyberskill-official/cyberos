// The installer's own dependencies (installer-runtime-deps, Stephen's choice A): a release ships installer/package.json
// and its lockfile, and the operator runs `npm ci --omit=dev --ignore-scripts` there once. The lockfile pins exactly the
// `pg` tree the application is tested with: every entry equals app/package-lock.json's (version, resolved, integrity,
// licence, dependencies), none is missing and none is extra. The connection helper lives in installer/ beside them.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { world } from "./_world";

const APP = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(APP, p), "utf8"));
type Entry = { version: string; resolved?: string; integrity?: string; dependencies?: Record<string, string>; optionalDependencies?: Record<string, string>; dev?: boolean };
const appLock: Record<string, Entry> = read("package-lock.json").packages;
const pkg = read("installer/package.json");
const lock = read("installer/package-lock.json");

describe("installer/package.json and its lockfile", () => {
  it("depend on pg and nodemailer (email notices, T-DAY01-06), at the exact versions the application's lockfile holds", () => {
    expect(pkg.dependencies).toEqual({ nodemailer: appLock["node_modules/nodemailer"].version, pg: appLock["node_modules/pg"].version });
    expect(lock.packages[""].dependencies).toEqual(pkg.dependencies);
    expect(lock.lockfileVersion).toBe(3);
  });
  it("hold exactly the dependency trees of pg and nodemailer, each entry equal to the application's", () => {
    const want = new Set<string>();
    const todo = ["pg", "nodemailer"];
    while (todo.length) {
      const n = todo.shift()!;
      if (want.has(n)) continue;
      want.add(n);
      const e = appLock[`node_modules/${n}`];
      todo.push(...Object.keys(e.dependencies ?? {}), ...Object.keys(e.optionalDependencies ?? {}));
    }
    const have = Object.keys(lock.packages).filter((k) => k !== "").map((k) => k.slice("node_modules/".length));
    expect(have.sort()).toEqual([...want].sort());
    for (const n of want) {
      const { dev: _dev, ...app } = appLock[`node_modules/${n}`];
      expect(lock.packages[`node_modules/${n}`], n).toEqual(app);
      expect(lock.packages[`node_modules/${n}`].integrity, n).toMatch(/^sha512-/);
    }
  });
});

describe("the installer refuses to start without its dependencies", () => {
  it("names the command to run, before any connection", async () => {
    const w = world();
    w.io.loadPgConnect = async () => { throw Object.assign(new Error("Cannot find package 'pg'"), { code: "ERR_MODULE_NOT_FOUND" }); };
    const code = await main(["install", "--archive", "a", "--signature", "s", "--operator", "Op", "--report", join(APP, "tests", "never-written.json")], w.io);
    expect(code).toBe(1);
    expect(w.output()).toMatch(/the installer's dependencies are not installed; run `npm ci --omit=dev --ignore-scripts` in the installer directory first/);
    expect(w.calls.connect).toBe(0);
    expect(w.calls.fetch).toEqual([]);
  });
  it("names any other load failure as it is, not as a missing install", async () => {
    const w = world();
    w.io.loadPgConnect = async () => { throw new SyntaxError("Unexpected token in pg-connect.mjs"); };
    const code = await main(["install", "--archive", "a", "--signature", "s", "--operator", "Op", "--report", join(APP, "tests", "never-written.json")], w.io);
    expect(code).toBe(1);
    expect(w.output()).toMatch(/the installer's database helper did not load: Unexpected token in pg-connect\.mjs/);
    expect(w.output()).not.toMatch(/npm ci/);
    expect(w.calls.connect).toBe(0);
    // the helper file itself missing: npm ci would not bring it back, so it is named as it is
    const gone = world();
    gone.io.loadPgConnect = async () => { throw Object.assign(new Error("Cannot find module '/x/installer/pg-connect.mjs'"), { code: "ERR_MODULE_NOT_FOUND" }); };
    expect(await main(["install", "--archive", "a", "--signature", "s", "--operator", "Op", "--report", join(APP, "tests", "never-written.json")], gone.io)).toBe(1);
    expect(gone.output()).toMatch(/did not load: Cannot find module/);
    expect(gone.output()).not.toMatch(/npm ci/);
  });
});
