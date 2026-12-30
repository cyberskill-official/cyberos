// The first release with entitlement, from the issuer's key to SDD on (spec REQ-ENT-01, REQ-ENT-03, REQ-ENT-04, REQ-ENT-06; AC-ENT-02;
// ADR-018 points 1 to 4; DEC-571, DEC-572). Two parts: the step that puts the public key into the release (scripts/entitlement-signer.mjs),
// on a copy of the files that it changes, and the full way of a file on a new installation, with the migration that the step writes.
// The key is made for each run and never stored; the release's own files are only read.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { main } from "../installer/cli.mjs";
import { canonicalBytes, entitlementSigner, keyFingerprint, makeInstallation } from "../installer/entitlement.mjs";
import { setSigner, signerMigration } from "../scripts/entitlement-signer.mjs";
import { ENTITLEMENT_NAMESPACE, ENTITLEMENT_SIGNER } from "@/security/entitlement";
import { openMigrationsOnly } from "./db";
import { entitlementText } from "./installer/_entitlement";
import { makeSigner, sshsig } from "./installer/_release";
import { configFile, tmp, world } from "./installer/_world";

const APP = join(__dirname, "..");
const KEY = makeSigner("person@machine"), OTHER = makeSigner("another key");
const FP = keyFingerprint(KEY.line), RELEASE = "2026.12.1";

describe("the step that puts the public key into the release", () => {
  /** The four places as a release with no key holds them, whatever the checked-out release holds. */
  const copy = () => {
    const dir = tmp();
    for (const d of ["installer", "src/security", "src/domain", "supabase/migrations"]) mkdirSync(join(dir, d), { recursive: true });
    writeFileSync(join(dir, "installer/entitlement-signer.pub"), "# no key\n");
    const ts = readFileSync(join(APP, "src/security/entitlement.ts"), "utf8");
    writeFileSync(join(dir, "src/security/entitlement.ts"), ts.replace(/^(export const ENTITLEMENT_SIGNER: string \| null = ).*;$/m, "$1null;"));
    writeFileSync(join(dir, "src/domain/export.ts"), 'export const SCHEMA_MIGRATION = "0175";\n');
    cpSync(join(APP, "supabase/migrations/0175_entitlement.sql"), join(dir, "supabase/migrations/0175_entitlement.sql"));
    return dir;
  };
  const all = (dir: string) => ["installer", "src/security", "src/domain", "supabase/migrations"].flatMap((d) => readdirSync(join(dir, d)).sort().map((f) => [f, readFileSync(join(dir, d, f), "utf8")]));

  it("writes the same key in each place, with the next migration number, and without the comment of the given line", () => {
    const dir = copy();
    expect(setSigner({ key: KEY.line, fingerprint: FP, release: RELEASE }, dir)).toEqual({ line: KEY.line.replace("person@machine", "cyberos-entitlement"), fingerprint: FP, migration: "0176_entitlement_signer_key.sql" });
    const line = entitlementSigner(join(dir, "installer/entitlement-signer.pub"))!;
    expect(keyFingerprint(line)).toBe(FP);
    expect(readFileSync(join(dir, "src/security/entitlement.ts"), "utf8")).toContain(`export const ENTITLEMENT_SIGNER: string | null = "${line}";`);
    expect(readFileSync(join(dir, "supabase/migrations/0176_entitlement_signer_key.sql"), "utf8")).toBe(signerMigration(KEY.line, RELEASE));
    expect(readFileSync(join(dir, "src/domain/export.ts"), "utf8")).toBe('export const SCHEMA_MIGRATION = "0176";\n');
    expect(JSON.stringify(all(dir))).not.toContain("person@machine");
  });
  it("refuses, with nothing written, a key that is not the one of the fingerprint, a private key, another key type, a bad release name and a second key", () => {
    const dir = copy(), before = all(dir), good = { key: KEY.line, fingerprint: FP, release: RELEASE };
    for (const [change, why] of [[{ fingerprint: keyFingerprint(OTHER.line) }, /another one/], [{ key: "-----BEGIN OPENSSH PRIVATE KEY-----" }, /private key/],
      [{ key: `${KEY.line}\n${OTHER.line}` }, /not one line/], [{ key: "ssh-rsa AAAA" }, /ssh-ed25519/], [{ release: "'); drop table x; --" }, /YEAR\.MONTH\.BUILD/],
      [{ replace: true }, /none to replace/]] as const) expect(() => setSigner({ ...good, ...change }, dir), String(why)).toThrow(why);
    expect(all(dir)).toEqual(before);
    setSigner(good, dir);
    const held = all(dir);
    expect(() => setSigner({ key: OTHER.line, fingerprint: keyFingerprint(OTHER.line), release: RELEASE }, dir)).toThrow(/holds an entitlement key already/);
    expect(all(dir)).toEqual(held);
  });
  it("replaces a lost or a stolen key with a migration of its own, and a replaced key never comes back", () => {
    const dir = copy();
    setSigner({ key: KEY.line, fingerprint: FP, release: RELEASE }, dir);
    expect(setSigner({ key: OTHER.line, fingerprint: keyFingerprint(OTHER.line), release: "2027.1.2", replace: true }, dir).migration).toBe("0177_entitlement_signer_key.sql");
    expect(keyFingerprint(entitlementSigner(join(dir, "installer/entitlement-signer.pub"))!)).toBe(keyFingerprint(OTHER.line));
    expect(() => setSigner({ key: KEY.line, fingerprint: FP, release: "2027.1.3", replace: true }, dir)).toThrow(/never comes back/);
  });
});

describe("the full way of a file on a new installation", () => {
  let db: PGlite, id: string;
  const DAY = 864e5, at = (ms: number) => new Date(Date.now() + ms).toISOString();
  beforeAll(async () => {
    db = await openMigrationsOnly();                       // the release's migrations and nothing of the harness
    await db.exec(signerMigration(KEY.line, RELEASE));     // the migration of the step, with this run's key
    id = await makeInstallation(db);                       // what the install does
  });
  afterAll(async () => { await db.close(); });
  /** Runs the operator's command on `text`, with this run's key as the release's key. */
  const install = async (text: string, signer: string | null = KEY.line) => {
    const w = world(), dir = tmp(), path = join(dir, "entitlement.json"); writeFileSync(path, text);
    w.io.connect = () => ({ connect: async () => {}, query: (sql: string, params?: unknown[]) => db.query(sql, params) as never, end: async () => {} });
    w.io.entitlementSigner = signer;
    return { code: await main(["entitlement", path, "--config", configFile(dir)], w.io), out: w.output() };
  };
  const state = async () => (await db.query(`select module_state('sdd') as sdd, entitlement_state('sdd') as why, (select count(*)::int from entitlement_files) as files`)).rows[0];
  /** Runs `f` and takes back what it wrote: the accepted files are append-only. */
  const undone = async (f: () => Promise<void>) => { await db.query("begin"); try { await f(); } finally { await db.query("rollback"); } };
  const NONE = { sdd: "off", why: "missing", files: 0 };

  it("before a file SDD is off; the release's own key decides: with no key every file is refused no_signer", async () => {
    expect(await state()).toEqual(NONE);
    const r = await install(entitlementText({ id, key: KEY }), null);
    expect([r.code, r.out]).toEqual([1, expect.stringContaining("[entitlement:no_signer]")]);
    if (ENTITLEMENT_SIGNER !== null) expect(keyFingerprint(ENTITLEMENT_SIGNER)).not.toBe(FP);   // this run's key is never the release's
  });
  it("a file of another key, a changed file and a file of another installation are refused, nothing is stored and SDD stays off", async () => {
    const good = entitlementText({ id, key: KEY });
    const cases: [string, string, string][] = [
      ["another key", entitlementText({ id, key: OTHER }), "signature_invalid"],
      ["a changed end", good.replace("2999-", "3999-"), "signature_invalid"],
      ["a changed module list", good.replace('["sdd","evolve"]', '["sdd"]'), "signature_invalid"],
      ["another installation", entitlementText({ id: "00000000-0000-4000-8000-00000000beef", key: KEY }), "wrong_installation"],
    ];
    for (const [what, text, code] of cases) {
      const r = await install(text);
      expect([r.code, r.out], what).toEqual([1, expect.stringContaining(`[entitlement:${code}]`)]);
      expect(await state(), what).toEqual(NONE);
    }
  });
  // REQ-ENT-03 gives three reasons to refuse a file: the signature, the installation id and the serial. The end is not one of them. A file
  // that has ended is stored, and it entitles nothing (REQ-ENT-04, reason `ended`).
  it("a file that has ended is stored, SDD stays off with the reason `ended`, and the operator is told to get another file", async () => {
    await undone(async () => {
      const r = await install(entitlementText({ id, key: KEY, notAfter: at(-DAY) }));
      expect(r.code, r.out).toBe(0);
      expect(r.out).toContain("attention: the file has ended"); expect(r.out).toContain("module sdd: off; its entitlement ended");
      expect(await state()).toEqual({ sdd: "off", why: "ended", files: 1 });
    });
  });
  it("the file for this installation is accepted, and SDD is on with no switch", async () => {
    const f = { format: "cyberos-entitlement/1", installation_id: id, modules: ["sdd"], not_after: at(365 * DAY), serial: 1, issued_at: at(0) };
    const r = await install(JSON.stringify({ ...f, signature: sshsig(canonicalBytes(f), KEY, { namespace: ENTITLEMENT_NAMESPACE }) }));
    expect(r.code, r.out).toBe(0);
    expect(r.out).toContain("module sdd: on"); expect(r.out).not.toContain("attention:");
    expect(await state()).toEqual({ sdd: "on", why: "entitled", files: 1 });
  });
});
