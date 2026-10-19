// Zip downloads (T-PILOT01-04; REQ-HND-04; AC-53): a handoff, task bundle, project archive or projection downloads as a zip of its
// ordinary files plus manifest.json, built from the same JSON form the API returns, so the files and digests match it.
// A store-only (uncompressed) zip writer: no dependency, runs in the browser, deterministic bytes (fixed 1980-01-01 timestamps).
// ponytail: store-only, no compression; these are small text files. Use CompressionStream("deflate-raw") if sizes ever matter.
export type ZipEntry = { path: string; data: string | Uint8Array };

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = CRC[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
/** A relative path of plain segments: no backslash or NUL, no empty, "." or ".." segment (so no leading "/"), no drive letter. */
const unsafe = (p: string) => /[\\\0]/.test(p) || p.split("/").some((s) => s === "" || s === "." || s === ".." || /^[a-z]:/i.test(s));

export function zip(entries: ZipEntry[]): Uint8Array<ArrayBuffer> {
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
  const cdSize = central.reduce((n, c) => n + c.length, 0); const end = new Uint8Array(22); const v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, entries.length, true); v.setUint16(10, entries.length, true); v.setUint32(12, cdSize, true); v.setUint32(16, offset, true);
  const out = new Uint8Array(offset + cdSize + 22); let p = 0;
  for (const part of [...local, ...central, end]) { out.set(part, p); p += part.length; }
  return out;
}

const json = (v: unknown) => JSON.stringify(v, null, 2) + "\n";
/** The JSON form → zip entries: handoff and projection `files` [{path, content}] verbatim; task-bundle `files` {path: value} as JSON;
 *  a project archive's `history` as history.ndjson (the name its manifest gives); always manifest.json. */
export function zipEntries(form: { manifest: unknown; files?: unknown; history?: unknown[] }): ZipEntry[] {
  const out: ZipEntry[] = [];
  if (Array.isArray(form.files)) for (const f of form.files as Array<{ path: string; content: string }>) out.push({ path: f.path, data: f.content });
  else if (form.files && typeof form.files === "object") for (const [path, v] of Object.entries(form.files)) out.push({ path, data: json(v) });
  if (Array.isArray(form.history)) out.push({ path: "history.ndjson", data: form.history.map((h) => JSON.stringify(h) + "\n").join("") });
  out.push({ path: "manifest.json", data: json(form.manifest) });
  return out;
}

/** Browser only: save the JSON form as `<name>.zip`. */
export function downloadZip(name: string, form: Parameters<typeof zipEntries>[0]) {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([zip(zipEntries(form))], { type: "application/zip" }));
  a.download = `${name}.zip`; a.click();
  const url = a.href; setTimeout(() => URL.revokeObjectURL(url), 10_000);   // revoking at once can cancel the download (Firefox)
}
