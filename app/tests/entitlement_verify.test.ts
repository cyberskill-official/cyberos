// T-ENT01-01 deciding evidence, the file and its check (plan §6 row ENT-02; spec §29 REQ-ENT-01 to REQ-ENT-03, AC-ENT-02; ADR-018
// points 1 to 3). A throwaway ssh-ed25519 key made at test time stands in for the release's key (tests/installer/_release.ts), as
// the release migration would add its fingerprint. A file signed with another key, a file for another installation id and a file
// with an older serial are each refused, and the current file stays. The database runs on a PGlite of its own: the entitlement's
// tables are append-only, so what this file adds would stay on a shared database.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash } from "node:crypto";
import { openLocal, openMigrationsOnly, seed, TEST_INSTALLATION, type Db } from "./db";
import { makeSigner, sshsig, type Signer } from "./installer/_release";
import { canonicalBytes, ENTITLEMENT_NAMESPACE, ENTITLEMENT_SIGNER, EntitlementFileError, FILE_REFUSALS, installEntitlement, keyFingerprint,
  readEntitlementFile, signedBytes, verifyEntitlementFile, type EntitlementFile } from "@/security/entitlement";
import { ENTITLED_MODULES, entitlementSigner, REASON_TEXT } from "../installer/entitlement.mjs";
import { DomainError, fromPostgres } from "@/domain/errors";
import { ENTITLEMENT_INSTALL_CODES, ENTITLEMENT_REASON_TEXT } from "@/domain/entitlement";
import { MODULES } from "@/domain/modules";
import type { SupabaseClient } from "@supabase/supabase-js";

let db: Db;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
/** The service role's call of install_entitlement as supabase-js makes it: the answer, or the database's error. */
const client = () => ({
  rpc: async (fn: string, args: Record<string, unknown>) => {
    if (fn !== "install_entitlement") throw new Error(`unexpected ${fn}`);
    try { return { data: (await q<{ r: unknown }>(`select install_entitlement($1::jsonb, $2, $3) as r`, [JSON.stringify(args.p_body), args.p_key_fingerprint, args.p_source]))[0].r, error: null }; }
    catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  },
}) as unknown as SupabaseClient;

/** A file of these fields, signed by `signer` over its canonical bytes. */
function signed(signer: Signer, fields: Partial<Omit<EntitlementFile, "signature">> = {}, namespace = ENTITLEMENT_NAMESPACE): string {
  const f = { format: "cyberos-entitlement/1" as const, installation_id: TEST_INSTALLATION, modules: ["sdd"], not_after: "2999-01-01T00:00:00Z",
    serial: 10, issued_at: "2026-12-01T00:00:00Z", ...fields };
  return JSON.stringify({ ...f, signature: sshsig(canonicalBytes(f), signer, { namespace }) });
}
const refusal = (fn: () => unknown) => { try { fn(); } catch (e) { return e instanceof EntitlementFileError ? e.refusal : `other: ${(e as Error).message}`; } return "accepted"; };

let release: Signer;
beforeAll(async () => {
  db = await openLocal(); await seed(db);
  release = makeSigner("entitlement test key");
  // the release migration's row for this key (ADR-018 point 2): the harness's file turns invalid, as after a key change
  await q(`insert into entitlement_signers (fingerprint, release) values ($1, 'test-release')`, [keyFingerprint(release.line)]);
});
afterAll(async () => { await db.close?.(); });

describe("the file's form and canonical bytes (ADR-018 point 1)", () => {
  it("the canonical bytes put the keys in byte order with no whitespace, at every depth", () => {
    expect(canonicalBytes({ serial: 3, a: ["x", "y"], B: { z: "1", a: "2" } }).toString()).toBe('{"B":{"a":"2","z":"1"},"a":["x","y"],"serial":3}');
    expect(() => canonicalBytes({ x: 1.5 })).toThrow(EntitlementFileError);
    expect(() => canonicalBytes({ x: null })).toThrow(EntitlementFileError);
  });
  it("the signature covers every field but itself", () => {
    const text = signed(release);
    const f = readEntitlementFile(text);
    expect(signedBytes(f).toString()).toBe(canonicalBytes({ format: f.format, installation_id: f.installation_id, issued_at: f.issued_at,
      modules: f.modules, not_after: f.not_after, serial: f.serial }).toString());
  });
  it("a file that is not exactly the seven fields of their types is refused file_malformed", () => {
    const good = JSON.parse(signed(release)) as Record<string, unknown>;
    const bad: Record<string, unknown>[] = [
      { ...good, extra: "x" }, (({ serial: _s, ...r }) => r)(good), { ...good, format: "cyberos-entitlement/2" },
      { ...good, installation_id: TEST_INSTALLATION.toUpperCase() }, { ...good, modules: "sdd" }, { ...good, modules: ["sdd", "sdd"] },
      { ...good, modules: ["SDD"] }, { ...good, not_after: "2999-01-01T00:00:00+07:00" }, { ...good, issued_at: "yesterday" },
      { ...good, serial: 0 }, { ...good, serial: 1.5 }, { ...good, serial: "10" }, { ...good, signature: "" },
    ];
    for (const b of bad) expect(refusal(() => verifyEntitlementFile(JSON.stringify(b), release.line)), JSON.stringify(b).slice(0, 80)).toBe("file_malformed");
    expect(refusal(() => verifyEntitlementFile("not json", release.line))).toBe("file_malformed");
    expect(refusal(() => verifyEntitlementFile("[]", release.line))).toBe("file_malformed");
    expect(refusal(() => verifyEntitlementFile(" ".repeat(20_000), release.line))).toBe("file_malformed");
  });
});

describe("the signature (REQ-ENT-01, REQ-ENT-03; ADR-018 point 1)", () => {
  it("a file signed by the release's key verifies, with the key's fingerprint: the SHA-256 of the key, whatever the line's comment", () => {
    const r = verifyEntitlementFile(signed(release), release.line);
    expect(r.keyFingerprint).toBe(createHash("sha256").update(release.blob).digest("hex"));
    expect(keyFingerprint(release.line.replace("entitlement test key", "another comment"))).toBe(r.keyFingerprint);
    expect(r.file.serial).toBe(10);
  });
  it("a file signed with another key, a changed field and another namespace are refused signature_invalid", () => {
    const other = makeSigner("not the release key");
    expect(refusal(() => verifyEntitlementFile(signed(other), release.line))).toBe("signature_invalid");
    const changed = JSON.parse(signed(release)) as Record<string, unknown>;
    changed.not_after = "3999-01-01T00:00:00Z";
    expect(refusal(() => verifyEntitlementFile(JSON.stringify(changed), release.line))).toBe("signature_invalid");
    expect(refusal(() => verifyEntitlementFile(signed(release, {}, "sdd-release"), release.line))).toBe("signature_invalid");
  });
  it("while a release holds no key every file is refused no_signer; with its key, a file of this run's key is refused", () => {
    expect(refusal(() => verifyEntitlementFile(signed(release), null))).toBe("no_signer");
    expect(refusal(() => verifyEntitlementFile(signed(release)))).toBe(ENTITLEMENT_SIGNER === null ? "no_signer" : "signature_invalid");
    expect(refusal(() => verifyEntitlementFile(signed(release), "ssh-rsa AAAA not-ed25519"))).toBe("no_signer");
  });
  it("the migrations bring only the release's key: none while entitlement-signer.pub has none, and else that key as the current one (DEC-571)", async () => {
    const bare = await openMigrationsOnly();
    try {
      const signers = (await bare.query<{ fingerprint: string }>(`select fingerprint from entitlement_signers order by added_at desc, seq desc`)).rows.map((r) => r.fingerprint);
      const line = entitlementSigner();
      if (line === null) expect(signers).toEqual([]);
      else expect(signers[0]).toBe(keyFingerprint(line));
      expect((await bare.query(`select 1 from entitlement_files`)).rows).toEqual([]);   // nothing of the harness is in it
    } finally { await bare.close(); }
  });
  it("the application's key equals the installer's entitlement-signer.pub, and the file refusals' sentences are entitlement.ts's", () => {
    expect(entitlementSigner()).toBe(ENTITLEMENT_SIGNER);
    for (const [code, sentence] of Object.entries(FILE_REFUSALS)) expect(ENTITLEMENT_INSTALL_CODES[code as keyof typeof ENTITLEMENT_INSTALL_CODES], code).toBe(sentence);
  });
  it("the installer's list of modules and its words for a reason are the application's", () => {
    expect([...ENTITLED_MODULES]).toEqual(MODULES.filter((m) => m.switchable).map((m) => m.id));
    expect(REASON_TEXT).toEqual(ENTITLEMENT_REASON_TEXT);
  });
  it("each refusal names its declared code and sentence", () => {
    try { verifyEntitlementFile(signed(release), null); } catch (e) { expect((e as Error).message).toBe(`[entitlement:no_signer] ${ENTITLEMENT_INSTALL_CODES.no_signer}`); }
  });
});

describe("installing (AC-ENT-02; ADR-018 point 3)", () => {
  const current = async () => (await q<{ c: { serial: number; key_current: boolean } | null }>(`select current_entitlement() as c`))[0].c;
  const reason = async (p: Promise<unknown>) => { try { await p; return "accepted"; } catch (e) { return e instanceof DomainError ? e.reason : (e as Error).message; } };

  it("a verified file of this installation is installed; the current file is the one with the highest serial", async () => {
    expect((await current())?.key_current).toBe(false);   // the harness's file: another key, so not current
    const r = await installEntitlement(client(), verifyEntitlementFile(signed(release, { serial: 10 }), release.line), "installer");
    expect(r).toMatchObject({ status: "installed", serial: 10, modules: ["sdd"] });
    expect(await current()).toMatchObject({ serial: 10, key_current: true, installation_id: TEST_INSTALLATION });
    expect((await q(`select entitlement_state('sdd') as s`))[0]).toEqual({ s: "entitled" });
  });
  it("a file for another installation id, an older serial and a key that is not the release's are each refused; the current file stays", async () => {
    const other = makeSigner("other");
    const cases: [Promise<unknown>, string][] = [
      [installEntitlement(client(), verifyEntitlementFile(signed(release, { serial: 11, installation_id: "00000000-0000-4000-8000-0000000000ff" }), release.line), "installer"), "entitlement:wrong_installation"],
      [installEntitlement(client(), verifyEntitlementFile(signed(release, { serial: 9 }), release.line), "installer"), "entitlement:serial_not_newer"],
      [installEntitlement(client(), verifyEntitlementFile(signed(release, { serial: 10 }), release.line), "installer"), "entitlement:serial_not_newer"],
      // a file verified with another key (a caller that skipped the release's key) is refused by the fingerprint check
      [installEntitlement(client(), verifyEntitlementFile(signed(other, { serial: 12 }), other.line), "installer"), "entitlement:key_not_current"],
    ];
    for (const [p, code] of cases) expect(await reason(p)).toBe(code);
    expect(await current()).toMatchObject({ serial: 10, key_current: true });
  });
  it("the database checks the body's form again, and the source", async () => {
    const fp = keyFingerprint(release.line);
    const body = JSON.parse(signed(release, { serial: 13 })) as Record<string, unknown>;
    for (const b of [{ ...body, serial: "13" }, { ...body, serial: 13.5 }, { ...body, not_after: "never" }, { ...body, installation_id: "x" },
      { ...body, modules: [1] }, { ...body, format: "x" }, (({ signature: _s, ...r }) => r)(body)]) {
      await expect(q(`select install_entitlement($1::jsonb, $2, 'installer')`, [JSON.stringify(b), fp])).rejects.toThrow(/\[entitlement:file_malformed\]/);
    }
    await expect(q(`select install_entitlement($1::jsonb, $2, 'other')`, [JSON.stringify(body), fp])).rejects.toThrow(/\[core:input_shape\]/);
    expect(await current()).toMatchObject({ serial: 10 });
  });
  it("the database's refusal sentences are entitlement.ts's", async () => {
    const e = fromPostgres({ message: "ERR_UNPROCESSABLE: [entitlement:serial_not_newer] The entitlement file's serial is not newer than the installed file's." });
    expect(e).toBeInstanceOf(DomainError);
    expect((e as DomainError).reason).toBe("entitlement:serial_not_newer");
    const body = (await q<{ d: string }>(`select pg_get_functiondef('public.install_entitlement(jsonb, text, text)'::regprocedure) as d`))[0].d
      + (await q<{ d: string }>(`select pg_get_functiondef('public.entitlement_append_only()'::regprocedure) as d`))[0].d;
    for (const [code, text] of [...body.matchAll(/\[entitlement:([a-z_]+)\] ([^']*(?:''[^']*)*)'/g)].map((m) => [m[1], m[2].replace(/''/g, "'")]))
      expect(text, code).toBe(ENTITLEMENT_INSTALL_CODES[code as keyof typeof ENTITLEMENT_INSTALL_CODES]);
  });
  it("only the service role calls install_entitlement; no client role reads or writes the tables", async () => {
    for (const role of ["anon", "authenticated", "service_role"]) {
      expect((await q<{ y: boolean }>(`select has_function_privilege($1, 'public.install_entitlement(jsonb, text, text)', 'execute') as y`, [role]))[0].y, role).toBe(role === "service_role");
      for (const t of ["installation", "entitlement_signers", "entitlement_files"])
        for (const p of ["select", "insert", "update", "delete"])
          expect((await q<{ y: boolean }>(`select has_table_privilege($1, $2, $3) as y`, [role, `public.${t}`, p]))[0].y, `${role} ${p} ${t}`).toBe(false);
    }
  });
});
