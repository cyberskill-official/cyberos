// Release signature check (T-DIST01-04; ADR-009 Decision 1; AC-DIST-05): an SSHSIG (ssh-keygen -Y sign -n sdd-release) by an
// ssh-ed25519 key over the release archive, checked offline against the signer pinned in installer/signer.pub. The same
// format and rules as the release tool's verify (sdd/tools/kit.py verify_sshsig): only ssh-ed25519, the namespace must be
// sdd-release, the key inside the signature must be the pinned key, sha512 or sha256. Node's crypto checks the Ed25519
// equation; the signer is pinned here rather than supplied by the operator, so no key of the attacker's choosing is used.
import { createHash, createPublicKey, verify } from "node:crypto";
import { readFileSync } from "node:fs";

export const NAMESPACE = "sdd-release";
export const PINNED_SIGNER_FILE = new URL("./signer.pub", import.meta.url);

export class SignatureError extends Error {
  constructor(message) { super(`signature: ${message}`); this.name = "SignatureError"; }
}

class Wire {
  constructor(data) { this.data = data; this.pos = 0; }
  take(n) {
    if (this.pos + n > this.data.length) throw new SignatureError("truncated SSH data");
    this.pos += n;
    return this.data.subarray(this.pos - n, this.pos);
  }
  u32() { return this.take(4).readUInt32BE(0); }
  string() { return this.take(this.u32()); }
  end() { if (this.pos !== this.data.length) throw new SignatureError("trailing bytes in SSH data"); }
}

const sshstr = (b) => { const n = Buffer.alloc(4); n.writeUInt32BE(b.length); return Buffer.concat([n, b]); };
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** The key blob of an `ssh-ed25519 AAAA... comment` line; any other key type is refused. */
export function parseSigner(line) {
  const parts = String(line).trim().split(/\s+/);
  if (parts.length < 2 || parts[0] !== "ssh-ed25519") throw new SignatureError("the signer must be an ssh-ed25519 public key line");
  if (!B64.test(parts[1])) throw new SignatureError("the signer key is not valid base64");
  const blob = Buffer.from(parts[1], "base64");
  const w = new Wire(blob);
  if (w.string().toString("latin1") !== "ssh-ed25519" || w.string().length !== 32) throw new SignatureError("the signer key blob is not an ssh-ed25519 key");
  w.end();
  return blob;
}

/**
 * The pinned signer's key line from installer/signer.pub (comment lines skipped): DEC-185's candidate-only key until
 * the release key of T-DIST01-12 replaces it. A file with no key line refuses every release here.
 */
export function pinnedSigner(file = PINNED_SIGNER_FILE) {
  let text;
  try { text = readFileSync(file, "utf8"); } catch { throw new SignatureError("the pinned signer file installer/signer.pub is missing"); }
  const lines = text.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length === 0) throw new SignatureError("no release signer is pinned in installer/signer.pub yet; this installer refuses every release");
  if (lines.length > 1) throw new SignatureError("installer/signer.pub must hold exactly one key line");
  parseSigner(lines[0]);
  return lines[0];
}

/** Throw SignatureError unless `armored` is an SSHSIG by `signer` over `message` in `namespace`. */
export function verifySshsig(message, armored, signer, namespace = NAMESPACE) {
  const key = parseSigner(signer);
  const lines = Buffer.from(armored).toString("latin1").trim().split(/\r?\n/);
  if (lines.length < 3 || lines[0].trim() !== "-----BEGIN SSH SIGNATURE-----" || lines[lines.length - 1].trim() !== "-----END SSH SIGNATURE-----")
    throw new SignatureError("not an armored SSH signature");
  const body = lines.slice(1, -1).map((l) => l.trim()).join("");
  if (!B64.test(body)) throw new SignatureError("the signature armor is not valid base64");
  const w = new Wire(Buffer.from(body, "base64"));
  if (w.take(6).toString("latin1") !== "SSHSIG" || w.u32() !== 1) throw new SignatureError("not an SSHSIG version 1 blob");
  const [publicKey, ns, reserved, hashAlg, sig] = [w.string(), w.string(), w.string(), w.string(), w.string()];
  w.end();
  if (new Wire(publicKey).string().toString("latin1") !== "ssh-ed25519") throw new SignatureError("the signature key type is not ssh-ed25519");
  if (!publicKey.equals(key)) throw new SignatureError("the signature was made with a different key than the pinned signer");
  if (ns.toString("latin1") !== namespace) throw new SignatureError(`the signature namespace is not ${namespace}`);
  const alg = hashAlg.toString("latin1");
  if (alg !== "sha512" && alg !== "sha256") throw new SignatureError("the signature hash algorithm must be sha512 or sha256");
  const s = new Wire(sig);
  const [sigType, raw] = [s.string(), s.string()];
  s.end();
  if (sigType.toString("latin1") !== "ssh-ed25519" || raw.length !== 64) throw new SignatureError("the signature type is not ssh-ed25519");
  const signed = Buffer.concat([Buffer.from("SSHSIG"), sshstr(ns), sshstr(reserved), sshstr(hashAlg), sshstr(createHash(alg).update(message).digest())]);
  const pub = createPublicKey({ format: "jwk", key: { kty: "OKP", crv: "Ed25519", x: key.subarray(-32).toString("base64url") } });
  let ok;
  try { ok = verify(null, signed, pub, raw); } catch { ok = false; }
  if (!ok) throw new SignatureError("the signature does not verify with the pinned signer");
}
