// T-KEYS01-01 deciding evidence, encryption part (ADR-010 point 2; REQ-KEY-07, REQ-KEY-08; plan §6 rows 73 and KEY-03): AES-256-GCM
// under the current key-encryption key with the row's identity as additional data, so a ciphertext copied to another row, slot or
// version does not decrypt; the application and the installer's `keys rotate` seal alike; the key-encryption keys are optional,
// and a malformed one is refused by its name, never its value. Keys and key-encryption keys here are synthetic and low-entropy.
import { describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { InstallationConfigError, kekBytes, providerKeyEncryptionKeys } from "@/config/installation";
import { configuredKeks, decryptForSend, removeKey, requireKeyShape, saveKey, seal, slotAad, unseal, type SlotIdentity } from "@/domain/keys";
import * as installer from "../installer/keys.mjs";
import { kekBytes as installerKekBytes } from "../installer/config.mjs";

const KEK1 = Buffer.alloc(32, 1), KEK2 = Buffer.alloc(32, 2);
const KEY = "sk-test-" + "k".repeat(40);
const slot = (o: Partial<SlotIdentity> = {}): SlotIdentity =>
  ({ keyId: randomUUID(), profileId: randomUUID(), ownerKind: "member", ownerUser: randomUUID(), kekVersion: 1, ...o });

describe("sealing a key (ADR-010 point 2)", () => {
  it("round-trips under the same identity and key-encryption key, and the stored text is not the key in any form", () => {
    const s = slot(), sealed = seal(KEY, s, KEK1);
    expect(unseal(sealed, s, KEK1)).toBe(KEY);
    for (const form of [KEY, Buffer.from(KEY).toString("base64"), Buffer.from(KEY).toString("hex")]) expect(JSON.stringify(sealed)).not.toContain(form);
    expect(Buffer.from(sealed.nonce, "base64")).toHaveLength(12);
    expect(seal(KEY, s, KEK1).nonce).not.toBe(sealed.nonce);   // a random nonce per save
  });
  it("a ciphertext moved to another row, slot, owner or version, or read with another key-encryption key, does not decrypt", () => {
    const s = slot(), sealed = seal(KEY, s, KEK1);
    for (const other of [{ keyId: randomUUID() }, { profileId: randomUUID() }, { ownerUser: randomUUID() }, { ownerKind: "organization" as const, ownerUser: null }, { kekVersion: 2 }])
      expect(unseal(sealed, { ...s, ...other }, KEK1)).toBeNull();
    expect(unseal(sealed, s, KEK2)).toBeNull();
    const body = Buffer.from(sealed.ciphertext, "base64"); body[0] ^= 1;
    expect(unseal({ ...sealed, ciphertext: body.toString("base64") }, s, KEK1)).toBeNull();
  });
  it("the application and the installer's keys rotate seal alike: each opens the other's ciphertext", () => {
    const s = slot({ ownerKind: "organization", ownerUser: null });
    expect(installer.slotAad(s).equals(slotAad(s))).toBe(true);
    expect(installer.unseal(seal(KEY, s, KEK1), s, KEK1)).toBe(KEY);
    expect(unseal(installer.seal(KEY, s, KEK2), s, KEK2)).toBe(KEY);
  });
});

describe("the key-encryption keys are optional server-only configuration (REQ-KEY-07)", () => {
  const b64 = (b: Buffer) => b.toString("base64");
  it("without CURRENT there are none: a save and a removal by S and a send answer core:key_unavailable (decryptForSend: key_unavailable), and no key function runs (sm2 C-8)", async () => {
    expect(providerKeyEncryptionKeys({})).toBeNull();
    expect(providerKeyEncryptionKeys({ PROVIDER_KEY_ENCRYPTION_KEY_V1: b64(KEK1) })).toBeNull();
    // the save reads the actor's admission and S first (authority before availability); nothing else is called
    const rpc = vi.fn(async (fn: string) => ({ data: fn === "is_org_admin", error: null }));
    const db = { rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { admitted_at: "2026-01-01T00:00:00Z" }, error: null }) }) }) }) } as never;
    expect(await saveKey(db, { profileId: randomUUID(), ownerKind: "organization", key: KEY, actorId: randomUUID(), requestId: randomUUID() }, null))
      .toEqual({ status: "refused", reason: "core:key_unavailable" });
    expect(await removeKey(db, { profileId: randomUUID(), ownerKind: "organization", ownerUser: null, cause: "removed_by_owner", actorId: randomUUID(), requestId: randomUUID() }, null))
      .toEqual({ status: "refused", reason: "core:key_unavailable" });
    expect(await decryptForSend(db, randomUUID(), null)).toEqual({ ok: false, code: "key_unavailable" });
    expect(rpc.mock.calls.map((c) => c[0])).toEqual(["is_org_admin", "is_org_admin"]);   // the authority reads only
  });
  it("reads every configured version and the current one", () => {
    const k = providerKeyEncryptionKeys({ PROVIDER_KEY_ENCRYPTION_KEY_V1: b64(KEK1), PROVIDER_KEY_ENCRYPTION_KEY_V2: b64(KEK2), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "2" })!;
    expect([k.current, [...k.keys.keys()].sort(), k.keys.get(2)!.equals(KEK2)]).toEqual([2, [1, 2], true]);
  });
  it("a short, long or non-base64 key, or a CURRENT naming no configured version, is refused by its name and never printed", () => {
    const short = Buffer.alloc(16, 3).toString("base64"), long = Buffer.alloc(48, 3).toString("base64"), notB64 = "z".repeat(43) + "!";
    for (const bad of [short, long, notB64]) {
      let e: unknown;
      try { providerKeyEncryptionKeys({ PROVIDER_KEY_ENCRYPTION_KEY_V1: bad, PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" }); } catch (x) { e = x; }
      expect(e).toBeInstanceOf(InstallationConfigError);
      expect((e as InstallationConfigError).variable).toBe("PROVIDER_KEY_ENCRYPTION_KEY_V1");
      expect((e as Error).message).not.toContain(bad);
    }
    expect(() => providerKeyEncryptionKeys({ PROVIDER_KEY_ENCRYPTION_KEY_V1: b64(KEK1), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "3" })).toThrow(/PROVIDER_KEY_ENCRYPTION_KEY_V3 is not set/);
    expect(() => providerKeyEncryptionKeys({ PROVIDER_KEY_ENCRYPTION_KEY_V1: b64(KEK1), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "one" })).toThrow(/PROVIDER_KEY_ENCRYPTION_KEY_CURRENT is malformed/);
  });
  it("the application keeps serving with a malformed one: key actions are unavailable and the log names the variable only", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const short = Buffer.alloc(16, 3).toString("base64");
    expect(configuredKeks({ PROVIDER_KEY_ENCRYPTION_KEY_V1: short, PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" })).toBeNull();
    expect(spy.mock.calls.flat().join(" ")).toMatch(/PROVIDER_KEY_ENCRYPTION_KEY_V1 malformed/);
    expect(spy.mock.calls.flat().join(" ")).not.toContain(short);
    spy.mockRestore();
  });
  it("the application and the installer accept exactly the same values", () => {
    for (const v of [KEK1.toString("base64"), Buffer.alloc(31).toString("base64"), Buffer.alloc(33).toString("base64"), KEK1.toString("hex"), ` ${KEK1.toString("base64")} `, ""])
      expect(Boolean(installerKekBytes(v)), v).toBe(Boolean(kekBytes(v)));
  });
});

describe("a key's shape as it arrives (REQ-KEY-08)", () => {
  it("one line of printable characters without spaces; the error never echoes it", () => {
    expect(requireKeyShape(KEY)).toBe(KEY);
    for (const bad of ["short", `${KEY} x`, `${KEY}\n`, "k".repeat(513), 42, null]) {
      let msg = "";
      try { requireKeyShape(bad); } catch (e) { msg = (e as Error).message; }
      expect(msg).toMatch(/key must be/);
      if (typeof bad === "string") expect(msg).not.toContain(bad);
    }
  });
});
