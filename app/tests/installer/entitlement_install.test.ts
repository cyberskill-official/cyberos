// T-ENT01-02: the operator's `cli.mjs entitlement FILE` and `cli.mjs entitlement id` (spec §29 REQ-ENT-02, REQ-ENT-03, AC-ENT-02;
// ADR-018 points 1 to 3). On PGlite at every migration, through installer/cli.mjs main with the test world's configuration:
// the file's form and signature are checked before any configuration or connection; the database checks the id, the key and the
// serial; an accepted file is stored with its source, and a refusal names its code and leaves the current file. The release key is a
// throwaway test key (tests/installer/_entitlement.ts), added as the release migration of entitlement-issuer will add the real one.
import type { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { openLocal, seed, TEST_INSTALLATION } from "../db";
import { main } from "../../installer/cli.mjs";
import { keyFingerprint, parseEntitlementArgs } from "../../installer/entitlement.mjs";
import { ENT_KEY, entitlementFile } from "./_entitlement";
import { makeSigner } from "./_release";
import { configFile, tmp, world, type World } from "./_world";

let db: PGlite;
beforeAll(async () => {
  db = await openLocal(); await seed(db);
  await db.query(`insert into entitlement_signers (fingerprint, release) values ($1, 'test release')`, [keyFingerprint(ENT_KEY.line)]);
});

/** Runs `cli.mjs entitlement ...` against the PGlite database; counts the connections the command opens. */
async function run(args: (dir: string) => string[], signer: string | null = ENT_KEY.line) {
  const w: World = world(); const dir = tmp(); let connects = 0;
  w.io.connect = () => { connects++; return { connect: async () => {}, query: (sql: string, params?: unknown[]) => db.query(sql, params) as never, end: async () => {} }; };
  w.io.entitlementSigner = signer;
  const code = await main(["entitlement", ...args(dir), "--config", configFile(dir)], w.io);
  return { code, out: w.output(), connects };
}
const files = async () => (await db.query<{ serial: number; source: string }>(`select serial::int as serial, source from entitlement_files order by seq`)).rows;

describe("cli.mjs entitlement (REQ-ENT-02, REQ-ENT-03)", () => {
  it("reads its arguments: a file or `id`, with an optional --config; anything else is a usage error (2)", async () => {
    expect(parseEntitlementArgs(["entitlement", "id"])).toEqual({ command: "id" });
    expect(parseEntitlementArgs(["entitlement", "f.json", "--config", "c"])).toEqual({ command: "install", file: "f.json", config: "c" });
    for (const bad of [["entitlement"], ["entitlement", "--config", "c"], ["entitlement", "f", "--other", "x"], ["entitlement", "f", "--config"]])
      expect(parseEntitlementArgs(bad), bad.join(" ")).toBeNull();
    const w = world();
    expect(await main(["entitlement"], w.io)).toBe(2);
    expect(w.output()).toContain("usage: cli.mjs entitlement FILE");
  });

  it("`entitlement id` prints this installation's id", async () => {
    const r = await run(() => ["id"]);
    expect([r.code, r.out]).toEqual([0, expect.stringContaining(`installation id: ${TEST_INSTALLATION}`)]);
  });

  it("installs a verified file for this installation with a newer serial, recorded as the installer's", async () => {
    const before = await files();
    const r = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 1000, modules: ["sdd"] })]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('"entitlement": "installed"');
    expect(r.out).toContain("a new file never switches one on by itself");
    expect(await files()).toEqual([...before, { serial: 1000, source: "installer" }]);
    expect((await db.query(`select entitlement_state('sdd') as sdd, entitlement_state('evolve') as evolve`)).rows[0]).toEqual({ sdd: "entitled", evolve: "not_named" });
  });

  it("refuses, naming the code, a file for another installation, an older serial, and keeps the current file", async () => {
    const before = await files();
    const other = await run((dir) => [entitlementFile(dir, { id: "00000000-0000-4000-8000-00000000beef", serial: 2000 })]);
    expect([other.code, other.out]).toEqual([1, expect.stringContaining("[entitlement:wrong_installation]")]);
    const older = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 999 })]);
    expect([older.code, older.out]).toEqual([1, expect.stringContaining("[entitlement:serial_not_newer]")]);
    expect(await files()).toEqual(before);
  });

  it("refuses a file that does not verify, or any file while the release holds no key, before any configuration or connection", async () => {
    const bad = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 3000, key: makeSigner("not the release key") })]);
    expect([bad.code, bad.connects, bad.out]).toEqual([1, 0, expect.stringContaining("[entitlement:signature_invalid]")]);
    const none = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 3000 })], null);
    expect([none.code, none.connects, none.out]).toEqual([1, 0, expect.stringContaining("[entitlement:no_signer]")]);
    const missing = await run((dir) => [`${dir}/no-such-file.json`]);
    expect([missing.code, missing.connects, missing.out]).toEqual([1, 0, expect.stringContaining("[entitlement:file_malformed]")]);
  });

  it("never prints the file's signature", async () => {
    const r = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 4000 })]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).not.toMatch(/BEGIN SSH SIGNATURE|"signature"/);
  });
});
