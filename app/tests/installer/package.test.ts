// The installer's own dependencies (installer-runtime-deps, Stephen's choice A): a release ships installer/package.json
// and its lockfile, and the operator runs `npm ci --omit=dev --ignore-scripts` there once. The lockfile pins exactly the
// `pg` tree the application is tested with: every entry equals app/package-lock.json's (version, resolved, integrity,
// licence, dependencies), none is missing and none is extra. The connection helper lives in installer/ beside them.
import { cpSync, existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { world } from "./_world";

const APP = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(APP, p), "utf8"));
type Entry = { version: string; resolved?: string; integrity?: string; dependencies?: Record<string, string>; optionalDependencies?: Record<string, string>; dev?: boolean; link?: boolean; inBundle?: boolean };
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

// lock-integrity-gap: npm ci checks a package only against the hash of its entry, so an entry with no hash is not checked
describe("each lockfile lets npm ci check each package", () => {
  it.each([["package-lock.json", appLock], ["installer/package-lock.json", lock.packages as Record<string, Entry>]])(
    "%s: each entry has its SHA-512 and an address on the public npm registry", (_file, packages) => {
      const entries = Object.entries(packages).filter(([k, e]) => k !== "" && !e.link && !e.inBundle);
      expect(entries.length).toBeGreaterThan(10);
      const bad = entries.filter(([, e]) => !/^sha512-[A-Za-z0-9+/]{86}==$/.test(e.integrity ?? "") || !e.resolved?.startsWith("https://registry.npmjs.org/"));
      expect(bad.map(([k]) => k)).toEqual([]);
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
  it("run from a copy of installer/ alone, with no node_modules, it names npm ci (pr375-review-lows L2)", () => {
    // the copy sits outside app/, so Node finds no pg in a parent node_modules. This is how a release unpacks it, before npm ci
    const dir = realpathSync(mkdtempSync(join(tmpdir(), "sdd-installer-alone-")));   // real path: cli.mjs runs main only when argv[1] is its own URL
    try {
      cpSync(join(APP, "installer"), join(dir, "installer"), { recursive: true, filter: (src) => !src.includes("node_modules") });
      expect(existsSync(join(dir, "installer", "node_modules"))).toBe(false);
      const r = spawnSync(process.execPath, [join(dir, "installer", "cli.mjs"), "install", "--archive", "a", "--signature", "s", "--operator", "Op",
        "--report", join(dir, "never-written.json")], { cwd: dir, encoding: "utf8", env: { PATH: process.env.PATH ?? "", NODE_ENV: "production" }, timeout: 60_000 });
      expect(r.status).toBe(1);
      expect(`${r.stdout}${r.stderr}`).toMatch(/the installer's dependencies are not installed; run `npm ci --omit=dev --ignore-scripts` in the installer directory first/);
      expect(existsSync(join(dir, "never-written.json"))).toBe(false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
