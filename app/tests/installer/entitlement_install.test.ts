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

  // the audit of SDD-ENT-01, EN-5 to EN-7: the operator reads the held file and the state of each module, and what to do next
  it("`entitlement id` also gives the held file and the state of each module, and changes nothing", async () => {
    const before = await files(); const r = await run(() => ["id"]);
    expect(r.out).toMatch(/entitlement file: serial \d+, until \S+, naming sdd, evolve\n/); expect(r.out).toContain("module evolve: off");
    expect(await files()).toEqual(before);
  });
  it("the first file brings SDD on with no switch, and the installer says so (EN-5)", async () => {
    await db.query("begin");
    try {
      await db.query("set local session_replication_role = replica"); await db.query("delete from entitlement_files"); await db.query("set local session_replication_role = origin");
      const r = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 1, modules: ["sdd", "evolve"] })]);
      expect(r.code, r.out).toBe(0); expect(r.out).toContain("module sdd: on\n"); expect(r.out).toContain("module evolve: off; it is entitled, and the organization owner switches it on"); expect(r.out).not.toContain("attention:");
    } finally { await db.query("rollback"); }
  });
  it("a held file that entitles nothing is said with the next step: another key, another installation, ended, a module that the release does not have, and none", async () => {
    const id = async (change: () => Promise<unknown>) => { await db.query("begin"); try { await db.query("set local session_replication_role = replica"); await change(); return (await run(() => ["id"])).out; } finally { await db.query("rollback"); } };
    const file = (o: Record<string, unknown> = {}) => db.query(`insert into entitlement_files (serial, body, key_fingerprint, source) values (900, $1::jsonb, entitlement_signer_at(clock_timestamp()), 'installer')`,
      [JSON.stringify({ format: "cyberos-entitlement/1", installation_id: TEST_INSTALLATION, modules: ["sdd"], serial: 900, issued_at: "2026-01-01T00:00:00Z", not_after: "2999-01-01T00:00:00Z", signature: "test", ...o })]);
    const INVALID = "module sdd: off; the entitlement file does not verify on this installation";
    const key = await id(async () => { await file(); await db.query(`insert into entitlement_signers (fingerprint, release) values (repeat('a', 64), 'a later release')`); });
    expect(key).toContain("attention: the file is not signed with this release's key, so it entitles nothing here; ask the entitlement issuer for a new file with a serial above 900"); expect(key).toContain(INVALID);
    const other = await id(async () => { await db.query("delete from entitlement_files"); await file({ installation_id: "00000000-0000-4000-8000-00000000beef" }); });   // as after a restore into a new project
    expect(other).toContain("attention: the file names another installation"); expect(other).toContain(INVALID);
    const none = await id(() => db.query("delete from entitlement_files"));
    expect(none).toContain("entitlement file: none is installed"); expect(none).toContain("module sdd: off; no entitlement file is installed");
    const lapsed = await id(async () => { await db.query(`update entitlement_files set installed_at = now() - interval '2 days'`); await file({ not_after: new Date(Date.now() - 864e5).toISOString() });
      await db.query(`update entitlement_files set installed_at = now() - interval '36 hours' where serial = 900`); });
    expect(lapsed).toContain("attention: the file has ended; ask the entitlement issuer for a new file with a serial above 900"); expect(lapsed).toContain("module sdd: off; its entitlement ended");
  });
  it("a file that has ended, or that names no module of this release, is installed as the database allows, and the operator is told what is wrong", async () => {
    await db.query("begin");
    try {
      const r = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 800, modules: ["sddx"], notAfter: "2026-01-01T00:00:00Z" })]);
      expect(r.code, r.out).toBe(0);
      expect(r.out).toContain("attention: the file has ended"); expect(r.out).toContain("attention: the file names sddx, which this release does not have");
      expect(r.out).toContain("module sdd: off; the entitlement file does not name it");
      // the way back: a newer file with the right names; the module then waits for the owner's switch, and the installer says so
      const again = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 801, modules: ["sdd"] })]);
      expect(again.out).toContain("module sdd: off; it is entitled, and the organization owner switches it on, on the Organization screen's Modules tab");
    } finally { await db.query("rollback"); }
  });

  it("installs a verified file for this installation with a newer serial, recorded as the installer's", async () => {
    const before = await files();
    const r = await run((dir) => [entitlementFile(dir, { id: TEST_INSTALLATION, serial: 1000, modules: ["sdd"] })]);
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain('"entitlement": "installed"');
    // the release's key replaced the harness's before this file (beforeAll), so SDD waits for the owner's switch
    expect(r.out).toContain("module sdd: off; it is entitled, and the organization owner switches it on"); expect(r.out).toContain("module evolve: off; the entitlement file does not name it"); expect(r.out).not.toContain("attention:");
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
