// Zip downloads (T-PILOT01-04; REQ-HND-04; AC-53): a handoff, task bundle, project archive or projection downloads as a zip of its
// ordinary files plus manifest.json, built from the same JSON form the API returns, so the files and digests match it.
// A store-only (uncompressed) zip writer: no dependency, runs in the browser, deterministic bytes (fixed 1980-01-01 timestamps).
// shortcut: no compression, because these are small text files; upgrade when the size of a download matters (CompressionStream("deflate-raw"))
export type ZipEntry = { path: string; data: string | Uint8Array };

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A relative path of plain segments: no backslash or NUL, no empty, "." or ".." segment (so no leading "/"), no drive letter. */
const unsafe = (p: string) => /[\\\0]/.test(p) || p.split("/").some((s) => s === "" || s === "." || s === ".." || /^[a-z]:/i.test(s));

export function zip(entries: ZipEntry[]): Uint8Array<ArrayBuffer> {
  // the format counts its entries in 16 bits and its bytes in 32 bits: a larger archive would be a damaged file
  if (entries.length > 0xffff) throw new Error(`too many files for one zip: ${entries.length}`);
  const enc = new TextEncoder(); const seen = new Set<string>(); const local: Uint8Array[] = []; const central: Uint8Array[] = []; let offset = 0;
  for (const e of entries) {
    if (unsafe(e.path)) throw new Error(`unsafe zip path ${e.path}`);
    const key = e.path.toLowerCase();   // case-insensitive file systems would merge "A.md" and "a.md"
    if (seen.has(key)) throw new Error(`duplicate zip path ${e.path}`); seen.add(key);
    const name = enc.encode(e.path); const data = typeof e.data === "string" ? enc.encode(e.data) : e.data; const crc = crc32(data);
    const h = new Uint8Array(30 + name.length); const v = new DataView(h.buffer);
    v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x0800, true);   // version 2.0; UTF-8 names; stored
    v.setUint16(12, 0x21, true); v.setUint32(14, crc, true); v.setUint32(18, data.length, true); v.setUint32(22, data.length, true); v.setUint16(26, name.length, true);
    h.set(name, 30);
    const c = new Uint8Array(46 + name.length); const w = new DataView(c.buffer);
    w.setUint32(0, 0x02014b50, true); w.setUint16(4, 20, true); w.setUint16(6, 20, true); w.setUint16(8, 0x0800, true);
    w.setUint16(14, 0x21, true); w.setUint32(16, crc, true); w.setUint32(20, data.length, true); w.setUint32(24, data.length, true); w.setUint16(28, name.length, true);
    w.setUint32(42, offset, true); c.set(name, 46);
    local.push(h, data); central.push(c); offset += h.length + data.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0); if (offset + cdSize > 0xffffffff) throw new Error("too many bytes for one zip"); const end = new Uint8Array(22); const v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, entries.length, true); v.setUint16(10, entries.length, true); v.setUint32(12, cdSize, true); v.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22); let p = 0;
  for (const part of [...local, ...central, end]) { out.set(part, p); p += part.length; }
  return out;
}

/** Reads a zip this writer made back into its entries (the trusted recovery import, T-PORT01-03): stored entries only, each
 *  local header matching its central-directory entry, each CRC-32 checked, paths safe and unique as `zip` requires. Throws on
 *  anything else (a compressed entry, a changed byte, a truncated file), so a damaged archive is refused before it is read. */
export function unzip(z: Uint8Array): Map<string, Uint8Array> {
  const v = new DataView(z.buffer, z.byteOffset, z.byteLength); const dec = new TextDecoder("utf-8", { fatal: true });
  let eocd = -1;
  for (let i = z.byteLength - 22; i >= Math.max(0, z.byteLength - 22 - 0xffff); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error("not a zip archive (no end of central directory)");
  const n = v.getUint16(eocd + 10, true); const cdSize = v.getUint32(eocd + 12, true); let p = v.getUint32(eocd + 16, true);
  if (p + cdSize > eocd) throw new Error("zip central directory out of bounds");
  const out = new Map<string, Uint8Array>(); const seen = new Set<string>();
  for (let i = 0; i < n; i++) {
    if (p + 46 > eocd || v.getUint32(p, true) !== 0x02014b50) throw new Error("zip central directory entry damaged");
    const method = v.getUint16(p + 10, true); const crc = v.getUint32(p + 16, true); const size = v.getUint32(p + 20, true);
    const raw = v.getUint32(p + 24, true); const nameLen = v.getUint16(p + 28, true); const off = v.getUint32(p + 42, true);
    const name = dec.decode(z.subarray(p + 46, p + 46 + nameLen));
    if (method !== 0 || size !== raw) throw new Error(`zip entry ${name} is compressed; only the archive as downloaded (stored entries) is read`);
    if (unsafe(name)) throw new Error(`unsafe zip path ${name}`);
    if (seen.has(name.toLowerCase())) throw new Error(`duplicate zip path ${name}`); seen.add(name.toLowerCase());
    if (off + 30 > z.byteLength || v.getUint32(off, true) !== 0x04034b50) throw new Error(`zip local header of ${name} damaged`);
    if (dec.decode(z.subarray(off + 30, off + 30 + v.getUint16(off + 26, true))) !== name) throw new Error(`zip local header of ${name} names another file`);
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
    if (start + size > z.byteLength) throw new Error(`zip entry ${name} truncated`);
    const data = z.subarray(start, start + size);
    if (crc32(data) !== crc) throw new Error(`zip entry ${name} fails its CRC-32 (changed or damaged bytes)`);
    out.set(name, data); p += 46 + nameLen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
/** The count of one- and two-person verdicts first (REQ-TEAM-06, REQ-EXP-03), when present: a jsonb object keeps no key order. Key
 *  order changes no digest (manifest_sha256 is canonical); exports made before migration 0127 carry no count and pass unchanged. */
export function countFirst<T>(v: T): T {
  if (!v || typeof v !== "object" || Array.isArray(v) || !("team_size_verdicts" in v)) return v;
  const { team_size_verdicts, ...rest } = v as Record<string, unknown>;
  return { team_size_verdicts, ...rest } as T;
}
/** The JSON form → zip entries: handoff and projection `files` [{path, content}] verbatim; task-bundle, review-bundle and project-archive `files` {path: value} as JSON;
 *  a project archive's `history` as history.ndjson (the name its manifest gives); always manifest.json. */
export function zipEntries(form: { manifest: unknown; files?: unknown; history?: unknown[] }): ZipEntry[] {
  const out: ZipEntry[] = [];
  if (Array.isArray(form.files)) for (const f of form.files as Array<{ path: string; content: string }>) out.push({ path: f.path, data: f.content });
  else if (form.files && typeof form.files === "object") for (const [path, v] of Object.entries(form.files)) out.push({ path, data: json(path === "trace.json" ? countFirst(v) : v) });
  if (Array.isArray(form.history)) out.push({ path: "history.ndjson", data: form.history.map((h) => JSON.stringify(h) + "\n").join("") });
  out.push({ path: "manifest.json", data: json(countFirst(form.manifest)) });
  return out;
}

/** Browser only: save the JSON form as `<name>.zip`. */
export const downloadZip = (name: string, form: Parameters<typeof zipEntries>[0]) => saveZip(name, zip(zipEntries(form)));
/** Browser only: save the bytes of a zip as `<name>.zip`. */
export function saveZip(name: string, bytes: Uint8Array<ArrayBuffer>) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
  a.download = `${name}.zip`; a.click();
  const url = a.href; setTimeout(() => URL.revokeObjectURL(url), 10_000);   // revoking at once can cancel the download (Firefox)
}
