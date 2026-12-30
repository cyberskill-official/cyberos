// Test helpers for the installer (T-DIST01-04): a throwaway ssh-ed25519 signer made at test time, SSHSIG signatures in the
// format of `ssh-keygen -Y sign`, and release archives in the format of sdd/tools/sdd_release.py (USTAR in gzip, a
// release.json listing every member). No real release key exists here: the pinned signer stays the placeholder.
import { createHash, generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { gzipSync } from "node:zlib";
import { PRIVILEGE_CATALOG, type CatalogEntry } from "../../supabase/privilege-catalog";

const sshstr = (b: Buffer) => { const n = Buffer.alloc(4); n.writeUInt32BE(b.length); return Buffer.concat([n, b]); };

export type Signer = { line: string; blob: Buffer; privateKey: KeyObject };
export function makeSigner(comment = "test-release-key"): Signer {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const raw = Buffer.from(publicKey.export({ format: "jwk" }).x as string, "base64url");
  const blob = Buffer.concat([sshstr(Buffer.from("ssh-ed25519")), sshstr(raw)]);
  return { line: `ssh-ed25519 ${blob.toString("base64")} ${comment}`, blob, privateKey };
}

/** An armored SSHSIG over `message` by `signer`, as ssh-keygen -Y sign -n <namespace> writes it. */
export function sshsig(message: Buffer, signer: Signer, { namespace = "sdd-release", hash = "sha512" } = {}): string {
  const ns = Buffer.from(namespace), alg = Buffer.from(hash), reserved = Buffer.alloc(0);
  const signed = Buffer.concat([Buffer.from("SSHSIG"), sshstr(ns), sshstr(reserved), sshstr(alg), sshstr(createHash(hash).update(message).digest())]);
  const raw = sign(null, signed, signer.privateKey);
  const version = Buffer.alloc(4); version.writeUInt32BE(1);
  const blob = Buffer.concat([Buffer.from("SSHSIG"), version, sshstr(signer.blob), sshstr(ns), sshstr(reserved), sshstr(alg),
    sshstr(Buffer.concat([sshstr(Buffer.from("ssh-ed25519")), sshstr(raw)]))]);
  const b64 = blob.toString("base64").match(/.{1,70}/g)!.join("\n");
  return `-----BEGIN SSH SIGNATURE-----\n${b64}\n-----END SSH SIGNATURE-----\n`;
}

/** The privilege catalog of the release with the migrations up to `upTo` (the present one when omitted): with no entry that a later
 *  migration brings (since), and with the SELECT on the table inference_jobs that migration 0276 replaced by a grant on columns. */
export function catalogAt(upTo?: string): CatalogEntry[] {
  const table: CatalogEntry = { grantee: "authenticated", kind: "table", object: "public.inference_jobs", privilege: "SELECT", reason: "granted from 0005 to 0275" };
  return [...PRIVILEGE_CATALOG.filter((e) => !upTo || !e.since || e.since <= upTo), ...(upTo && upTo < "0276" ? [table] : [])];
}

export type Entry = { name: string; data?: Buffer; link?: string; type?: string };
/** A gzip USTAR archive of the entries, in the given order (names longer than 100 bytes use the prefix field). */
export function tarGz(entries: Entry[]): Buffer {
  const blocks: Buffer[] = [];
  for (const e of entries) {
    const h = Buffer.alloc(512);
    let name = e.name, prefix = "";
    if (Buffer.byteLength(name) > 100) { const i = name.lastIndexOf("/", name.length - 1); prefix = name.slice(0, i); name = name.slice(i + 1); }
    const data = e.data ?? Buffer.alloc(0);
    const put = (s: string, at: number) => h.write(s, at, "utf8");
    put(name, 0); put("0000644\0", 100); put("0000000\0", 108); put("0000000\0", 116);
    put(`${data.length.toString(8).padStart(11, "0")}\0`, 124); put("00000000000\0", 136);
    h[156] = (e.type ?? (e.link !== undefined ? "2" : "0")).charCodeAt(0);
    if (e.link !== undefined) put(e.link, 157);
    put("ustar\0", 257); put("00", 263); put(prefix, 345);
    h.fill(32, 148, 156);
    const sum = h.reduce((a, b) => a + b, 0);
    put(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

export const MIGRATIONS = ["0001_init", "0002_members", "0003_first_owner"];

export type Release = { files: Map<string, Buffer>; links: Map<string, string>; manifest: Record<string, unknown> };
/** The members of a small, well-formed release; `edit` may change files, links or the manifest before it is written. */
export function release({ version = "1.0.0", migrations = MIGRATIONS, edit }: { version?: string; migrations?: string[]; edit?: (r: Release) => void } = {}): Release {
  const files = new Map<string, Buffer>([
    ["app/config.json", Buffer.from('{"version":3}\n')],
    ["app/static/index.html", Buffer.from("<!doctype html><title>SDD</title>\n")],
    ["app/functions/api.func/index.js", Buffer.from("export default () => new Response('ok');\n")],
    // vercel build names a function's traced project files by their project path (filePathMap); they travel in app-files/
    ["app/functions/api.func/.vc-config.json", Buffer.from(JSON.stringify({ handler: "index.js", filePathMap: { "node_modules/dep/index.js": "node_modules/dep/index.js" } }) + "\n")],
    ["app-files/node_modules/dep/index.js", Buffer.from("module.exports = 1;\n")],
    ["installer/cli.mjs", Buffer.from("// installer\n")],
    ["cli/cyberos.mjs", Buffer.from("// the CLI\n")],
    ["schema.snapshot.sql", Buffer.from("-- schema\n")],
    // a catalog of platform entries only: tolerated when held, never required, so the fake world's empty sweep passes
    ["privilege-catalog.json", Buffer.from(JSON.stringify([{ grantee: "anon", kind: "default", object: "default:supabase_admin:public:tables", privilege: "*", platform: true, reason: "test" }]) + "\n")],
    ["kit.json", Buffer.from('{"name":"sdd-kit","version":"0.2.0"}\n')],
    ["release-notes.md", Buffer.from("# Notes\n")],
    ["licence-notice.md", Buffer.from("# Licence notice\n")],
    ...migrations.map((m) => [`migrations/${m}.sql`, Buffer.from(`-- ${m}\n`)] as [string, Buffer]),
  ]);
  const links = new Map<string, string>([["app/functions/other.func", "api.func"]]);
  const r: Release = { files, links, manifest: {} };
  r.manifest = {
    format: "cyberos/sdd-release/v1", version, schema_version: migrations[migrations.length - 1].slice(0, 4), commit: "0".repeat(40), candidate: true, candidate_number: 1, licence: "placeholder",
    files: [...files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length })),
    links: [...links].sort().map(([path, target]) => ({ path, target })),
  };
  edit?.(r);
  return r;
}

/** The archive of a release (sorted by name, as the release tool writes it). `text` edits the text of release.json after
 *  JSON.stringify writes it, for a manifest that JSON.stringify cannot write (a number written as 1.0). */
export function archiveOf(r: Release, text: (json: string) => string = (t) => t): Buffer {
  const all = new Map<string, Entry>();
  for (const [name, data] of r.files) all.set(name, { name, data });
  for (const [name, link] of r.links) all.set(name, { name, link });
  all.set("release.json", { name: "release.json", data: Buffer.from(text(JSON.stringify(r.manifest, null, 2) + "\n")) });
  return tarGz([...all.keys()].sort().map((k) => all.get(k)!));
}
