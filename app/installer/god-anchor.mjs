// The GOD record's checks outside the database (T-GOD02-06; spec SPEC v0.22 section 26 REQ-GOD-07; ADR-016 point 5 (a) to (f); plan
// section 6 row GOD-03 and section 24's mechanism paragraph and state rule clause 2; R-56; revision v0.26.4, DEC-376; migration 0149).
// The one reader of the backup store for every check: the core's nightly job (app/src/ops/godRecord.ts), the installer's diagnostics,
// the 30-minute export's own check (app/src/domain/export.ts), the GOD record export and the complete project archive, and the
// restore tool's confirm and carry runs (installer/restore-export.mjs). Plain JavaScript, so the installer runs it without the
// application's build.
//
// In application code (G3, reading 3): the record's rows come from a plain read of every entry ordered by seq, each column as its text
// form (GOD_RECORD_SQL for a database connection, GOD_RECORD_SELECT for PostgREST); each entry's digest is computed here from the same
// canonical form as append_god_entry (godEntryCanonical, tested equal to the database's on the same fixtures), the chain is verified
// against the anchor (verifyChain, verify_god_chain's rules), and every backup, copy, restore and receipt rule below is computed here.
// The nightly job and the diagnostics call no database function for their answer (checkRecord); the two exports pass this answer's
// input to the database's god_record_check, which runs verify_god_chain and records it (DEC-248 clause 2: two derivations, on purpose).
//
// The store: exports/<identity>/<export id>/manifest.json and its table files (the backups); god-restores/<identity>/ holds the restore
// receipts `<seq>-<entry_sha256>.json`, the manifest copies `<seq>-<entry_sha256>.manifest.json` and the carry markers
// `carried-from-<identity>.json`. Only files named `<seq>-<entry_sha256>.json` are read as receipts. Every manifest records
// `god_record.head` (the snapshot's newest entry), `god_record.restores` (the restore entries it holds), `god_record.held` (the
// 30-minute export's own check) and `source_identity` (the installation it was made from).
// The rules (each a break, critical, unless named a warning):
//   (a) restores: a restore entry is confirmed only when the manifest it cites, under exports/ or as the copy under this installation's
//       identity, has the SHA-256 the entry records and the head the entry directly follows, and a receipt under this identity records
//       the entry's own seq and digest; else `restore_unconfirmed`. A receipt under this identity whose entry the record does not hold
//       is `restore_receipt_not_contained`, or the warning `restore_receipt_superseded` when a confirmed restore whose receipt here is
//       later cites a head below that entry or a manifest whose restores list does not hold it. Receipts under other identities are not
//       checked; a carried receipt's first upload time is read under the identity its bytes name. Whether a restore is from another
//       installation's backup is decided by its cited manifest's `source_identity`.
//   (b) backups: every backup of this identity is held against the record: its head in the record at that seq with that digest, else
//       `backup_not_contained`, unless a confirmed restore R explains it (then the warning `restore_below_backup`): its manifest records
//       `held: true` and a restores list, its head seq is at least R's, it was made after the backup R cites (any backup, for a restore
//       from another installation's backup) and before R's receipt (the export id against the receipt's first upload time; a carried
//       receipt whose first receipt is absent explains no backup), its own copy is a verified chain, and it does not hold R. A manifest
//       recording `held: false` is `backup_not_held` while it is kept, never explained. A manifest that cannot be read or records no
//       head warns `newest_backup_unusable` (the newest, passed over) or `backup_unusable`; one made before migration 0149 is passed over.
//   (c) backups never go back: each later backup's own copy holds every earlier backup's head, else `backup_regressed`, unless the later
//       copy holds a confirmed restore that explains the earlier backup; a copy that is not a verified chain, or cannot be read, warns `backup_not_chain`.
//       Each break names the first entry at which the copies differ, or "at or before" an entry when a copy cannot be read.
//   (e) the anchor, by entry number: the newest usable backup's head when the record holds it and it is above the newest confirmed
//       restore's cited head, else that cited head; with no confirmed restore, the newest usable backup's head. A record holding entries
//       with no usable backup and no confirmed restore warns `anchor_missing`.
//   (f) retention: `retention_pinned` when more than 4 backups are kept only because a restore entry lacking its receipt or manifest
//       copy cites them.
// A check that cannot read the store (none configured, this installation's identity not derivable, or a read that fails) says so (`store_unreadable`) and reports no rule of (a) to
// (c) as passed or broken; the nightly job then raises the critical alert. A break is detected, not prevented (R-56).
import { createHash } from "node:crypto";
import { TextDecoder, TextEncoder } from "node:util";

export const ZERO_SHA256 = "0".repeat(64);
const SHA = /^[0-9a-f]{64}$/;
const EXPORT_ID = /^\d{8}T\d{9}Z$/;
/** An installation's identity in the store: 16 hex characters. */
export const IDENTITY = /^[0-9a-f]{16}$/;
/** A backup as a restore entry cites it: the name it was made under and its export id. */
export const BACKUP_NAME = /^[a-z0-9-]{1,64}\/\d{8}T\d{9}Z$/;
/** The restore entry's statement, as record_god_restore (migration 0149) writes it. */
export const RESTORE_STATEMENT = /^Restored from the backup ([a-z0-9-]{1,64}\/\d{8}T\d{9}Z) \(manifest SHA-256 ([0-9a-f]{64})\), whose newest GOD record entry is (\d+) \(([0-9a-f]{64})\)\.$/;

const sha256 = (b) => createHash("sha256").update(b).digest("hex");
const decode = (b) => new TextDecoder("utf-8", { fatal: true }).decode(b);
const encode = (s) => new TextEncoder().encode(s);
const sameBytes = (a, b) => a.byteLength === b.byteLength && a.every((x, i) => x === b[i]);

/** The installation's identity in the store, from its Supabase project URL (as the application's headIdentity, src/ops/journal.ts,
 *  names its backups' directory exports/<identity>/; tested equal). */
export const supabaseIdentity = (url) => sha256(`supabase:${new URL(url).host.toLowerCase()}`).slice(0, 16);

/** The Supabase project reference a project URL or a database URL names (https://<ref>.supabase.co, db.<ref>.supabase.co, or the
 *  pooler's user postgres.<ref>), or null; as the installer's configuration reads it (config.mjs). */
export function projectRef(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const host = (u.searchParams.get("host") ?? u.hostname).toLowerCase();
  let m = /^([a-z0-9]{20})\.supabase\.co$/.exec(host) || /^db\.([a-z0-9]{20})\.supabase\.co$/.exec(host);
  if (m) return m[1];
  let user;
  try { user = decodeURIComponent(u.username); } catch { user = ""; }
  m = /\.pooler\.supabase\.com$/.test(host) ? /^[a-z_]+\.([a-z0-9]{20})$/.exec(user) : null;
  return m ? m[1] : null;
}
/** The identity of the installation a URL names, derived from its project reference (reading 2): the identity of
 *  https://<ref>.supabase.co, as the application names its backups; null when no reference can be derived. */
export function targetIdentity(url) {
  const ref = typeof url === "string" ? projectRef(url) : null;
  return ref ? supabaseIdentity(`https://${ref}.supabase.co`) : null;
}
/** This installation's identity (reading 2; ADR-016 point 5), the one function every reader of it calls: the core's routes (the
 *  nightly check, the 30-minute export's source_identity, the GOD record export, the complete archive), the installer's CLI
 *  (diagnostics), its upgrade (the backup's source_identity) and its restore, all from the configured Supabase project URL
 *  (NEXT_PUBLIC_SUPABASE_URL, the only place the application knows its project from), as the restore tool derives a target's from
 *  its connection. null when that URL names no project reference (not https://<ref>.supabase.co: a custom domain, a local or test
 *  host): then no check reads the store as this installation's and each says the identity cannot be derived (NO_IDENTITY), and no
 *  manifest records a source_identity. */
export const installationIdentity = (supabaseUrl) => targetIdentity(supabaseUrl);

/** The time an export id names, in ms; NaN for anything else. */
export function exportIdTime(id) {
  if (!EXPORT_ID.test(id)) return NaN;
  return Date.UTC(+id.slice(0, 4), +id.slice(4, 6) - 1, +id.slice(6, 8), +id.slice(9, 11), +id.slice(11, 13), +id.slice(13, 15), +id.slice(15, 18));
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The canonical form in application code (G3; plan state rule clause 2): god_entry_canonical (migration 0146) is
// jsonb_build_object(...)::text under TimeZone UTC, its digest canonical_sha256 (the SHA-256 of that text). Computed here from each
// column's text form, as a plain read and export_snapshot() give them.

/** Every column of the GOD record that its entry's digest covers, and the digest itself. */
export const GOD_RECORD_COLUMNS = ["seq", "id", "entry_kind", "act_id", "operation", "rule_codes", "approver_id", "holder_id", "holder_kind",
  "granter_id", "occurred_at", "subject_kind", "subject_id", "subject_sha256", "statement_sha256", "statement", "before_sha256", "content_gone",
  "cites_seq", "carried", "subject_project", "prev_sha256", "entry_sha256"];
/** The columns that a later migration added (subject_project: 0246, T-GOD02-13). A database or a backup copy from before that migration
 *  does not have them, and then each value is null. The canonical form holds such a key only when its value is not null, so the digest of
 *  each earlier entry stays the same, and a value that somebody adds or removes breaks the chain. */
const LATER_COLUMNS = new Set(["subject_project"]);
/** The plain read of the record for a database connection: every column's text form, ordered by seq (the installer's diagnostics). A later
 *  column is read from the row's JSON form, so the read also runs on a database that does not have the column yet. */
export const GOD_RECORD_SQL = `select ${GOD_RECORD_COLUMNS.map((c) => (LATER_COLUMNS.has(c) ? `(to_jsonb(god_record) ->> '${c}') as ${c}` : `${c}::text as ${c}`)).join(", ")} from public.god_record order by seq`;
/** The same read through PostgREST (supabase-js `from("god_record").select(GOD_RECORD_SELECT).order("seq")`). */
export const GOD_RECORD_SELECT = GOD_RECORD_COLUMNS.map((c) => `${c}::text`).join(",");

const NUMBER_COLUMNS = new Set(["seq", "cites_seq"]);
/** jsonb's key order: shorter keys first, then by their bytes (every key here is ASCII). */
const CANONICAL_KEYS = GOD_RECORD_COLUMNS.filter((c) => c !== "entry_sha256").sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0));

/** A text[] value's text form ({a,b}, quoted elements, NULL) as its elements; throws on anything else. */
export function parseTextArray(s) {
  if (typeof s !== "string" || s.length < 2 || s[0] !== "{" || s[s.length - 1] !== "}") throw new Error(`not an array: ${s}`);
  const out = [];
  if (s === "{}") return out;
  let i = 1;
  for (;;) {
    if (s[i] === '"') {
      let v = ""; i++;
      for (; s[i] !== '"'; i++) { if (s[i] === "\\") i++; if (i >= s.length - 1) throw new Error(`unterminated element: ${s}`); v += s[i]; }
      i++; out.push(v);
    } else {
      let j = i;
      while (j < s.length - 1 && s[j] !== ",") j++;
      const raw = s.slice(i, j);
      if (raw === "" || /[{}"\\]/.test(raw)) throw new Error(`malformed element: ${s}`);
      out.push(raw === "NULL" ? null : raw); i = j;
    }
    if (i === s.length - 1) return out;
    if (s[i] !== ",") throw new Error(`malformed array: ${s}`);
    i++;
  }
}

const TS = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,6}))?([+-])(\d{2})(?::?(\d{2}))?(?::?(\d{2}))?$/;
const pad = (n, w = 2) => String(n).padStart(w, "0");
/** A timestamptz's text form, in any ISO-style time zone, as to_jsonb writes it under TimeZone UTC: YYYY-MM-DDTHH:MM:SS[.f]+00:00,
 *  the fraction without trailing zeros. Throws on anything else (an infinite time, a non-ISO DateStyle). */
export function timestamptzJson(text) {
  const m = TS.exec(text ?? "");
  if (!m) throw new Error(`not an ISO time: ${text}`);
  const [, y, mo, d, h, mi, s, frac, sign, oh, om, os] = m;
  const t = new Date(0);
  t.setUTCFullYear(+y, +mo - 1, +d); t.setUTCHours(+h, +mi, +s, 0);
  const at = new Date(t.getTime() - (sign === "-" ? -1 : 1) * ((+oh * 60 + +(om ?? 0)) * 60 + +(os ?? 0)) * 1000);
  const f = (frac ?? "").replace(/0+$/, "");
  return `${pad(at.getUTCFullYear(), 4)}-${pad(at.getUTCMonth() + 1)}-${pad(at.getUTCDate())}T${pad(at.getUTCHours())}:${pad(at.getUTCMinutes())}:${pad(at.getUTCSeconds())}${f ? `.${f}` : ""}+00:00`;
}

function canonicalValue(c, v) {
  if (v === null || v === undefined) return "null";
  if (typeof v !== "string") throw new Error(`${c} is not a text form`);
  if (NUMBER_COLUMNS.has(c)) { if (!/^(0|[1-9][0-9]*)$/.test(v)) throw new Error(`${c} is not a whole number`); return v; }
  if (c === "rule_codes") return `[${parseTextArray(v).map((e) => (e === null ? "null" : JSON.stringify(e))).join(", ")}]`;
  if (c === "occurred_at") return JSON.stringify(timestamptzJson(v));
  if (c === "content_gone") { if (v !== "true" && v !== "false") throw new Error("content_gone is not a boolean"); return v; }
  if (c === "carried") return v;   // jsonb's own text form, as jsonb_build_object nests it
  return JSON.stringify(v);
}
/** An entry's canonical form (god_entry_canonical's text) from its columns' text forms; throws when a form cannot be read. */
export const godEntryCanonical = (row) => `{${CANONICAL_KEYS.filter((k) => !LATER_COLUMNS.has(k) || (row[k] ?? null) !== null).map((k) => `${JSON.stringify(k)}: ${canonicalValue(k, row[k])}`).join(", ")}}`;
/** An entry's digest (god_entry_sha256) from its columns' text forms; null when a form cannot be read. */
export function godEntrySha256(row) {
  try { return sha256(godEntryCanonical(row)); } catch { return null; }
}

/** The record's rows as the checks hold them, from a plain read (objects of text forms): [{seq, entry_sha256, prev_sha256, text}] by
 *  seq. Throws when a row does not read (the check then did not run). */
export function recordRows(objects) {
  const out = objects.map((o) => {
    const text = Object.fromEntries(GOD_RECORD_COLUMNS.map((c) => [c, o[c] === undefined || o[c] === null ? null : String(o[c])]));
    const seq = Number(text.seq);
    if (!Number.isSafeInteger(seq) || seq < 1 || !SHA.test(text.entry_sha256 ?? "") || !SHA.test(text.prev_sha256 ?? ""))
      throw new Error(`a GOD record row does not read (seq ${text.seq})`);
    return { seq, entry_sha256: text.entry_sha256, prev_sha256: text.prev_sha256, text };
  });
  return out.sort((a, b) => a.seq - b.seq);
}

/** The first seq at which the record (recordRows) does not verify against the anchor ({seq, entry_sha256} or null), else null:
 *  verify_god_chain's rules, the digests computed here. */
export function verifyChain(rows, anchor) {
  if (anchor && anchor.seq === 0 && anchor.entry_sha256 !== ZERO_SHA256) return 1;
  let expect = 1; let prev = ZERO_SHA256;
  for (const r of rows) {
    if (r.seq !== expect) return expect;
    if (r.prev_sha256 !== prev || r.entry_sha256 !== godEntrySha256(r.text)) return r.seq;
    if (anchor && r.seq === anchor.seq && r.entry_sha256 !== anchor.entry_sha256) return r.seq;
    prev = r.entry_sha256; expect++;
  }
  if (anchor && anchor.seq >= expect) return expect;
  return null;
}

/** The record's head: the newest entry's seq and digest, (0, the zero digest) when it is empty (god_record_head). */
export const recordHead = (rows) => (rows.length ? { seq: rows[rows.length - 1].seq, entry_sha256: rows[rows.length - 1].entry_sha256 } : { seq: 0, entry_sha256: ZERO_SHA256 });
/** The record as a map seq -> entry_sha256. */
export const recordMap = (rows) => new Map(rows.map((r) => [r.seq, r.entry_sha256]));
/** The record's restore entries with what the checks need of each. */
export const recordRestores = (rows) => rows.filter((r) => r.text.entry_kind === "restore").map((r) => ({ seq: r.seq, entry_sha256: r.entry_sha256,
  statement: r.text.statement, subject_sha256: r.text.subject_sha256, cites_seq: r.text.cites_seq === null ? 0 : Number(r.text.cites_seq), prev_sha256: r.prev_sha256 }));

/** The first entry at which the record (a map) differs from a copy (a map seq -> digest), from entry 1 up to the copy's last; null
 *  when the record holds the whole copy. */
export function firstDifference(record, copy) {
  const last = Math.max(0, ...copy.keys());
  for (let s = 1; s <= last; s++) if (!copy.has(s) || record.get(s) !== copy.get(s)) return s;
  return null;
}
/** Where the record is known to differ from a head it does not hold: the head's seq, or the entry after the record's newest when the
 *  record ends before it; 1 for a head of 0 with another digest. */
export const uncontainedAt = (record, head) => (head.seq === 0 ? 1 : Math.min(head.seq, Math.max(0, ...record.keys()) + 1));

// ---------------------------------------------------------------------------------------------------------------------------------
// The snapshot and the manifest

/** The newest entry in an export_snapshot() value: {seq, entry_sha256}, (0, the zero digest) when the record is empty, null when the
 *  snapshot has no god_record table (a database from before migration 0146). */
export function snapshotGodHead(snap) {
  const t = godTable(snap);
  if (!t) return null;
  let head = { seq: 0, entry_sha256: ZERO_SHA256 };
  for (const r of t.rows) { const n = Number(r[t.s]); if (n > head.seq) head = { seq: n, entry_sha256: r[t.d] }; }
  return head;
}
/** Every restore entry in an export_snapshot() value, from the same snapshot as the head: [{seq, entry_sha256}] by seq, null when the
 *  snapshot has no god_record table. */
export function snapshotGodRestores(snap) {
  const t = godTable(snap);
  if (!t) return null;
  const k = t.columns.findIndex((c) => c.name === "entry_kind");
  if (k < 0) throw new Error("the snapshot's god_record has no entry_kind column");
  return t.rows.filter((r) => r[k] === "restore").map((r) => ({ seq: Number(r[t.s]), entry_sha256: r[t.d] })).sort((a, b) => a.seq - b.seq);
}
/** Every entry in an export_snapshot() value as a map seq -> entry_sha256, null when the snapshot has no god_record table. */
export function snapshotGodEntries(snap) {
  const t = godTable(snap);
  return t ? new Map(t.rows.map((r) => [Number(r[t.s]), r[t.d]])) : null;
}
/** Whether a copy of the record (a map seq -> entry_sha256) holds the head: an empty record's head (0, the zero digest) always. */
export const copyHoldsHead = (map, h) => (h.seq === 0 && h.entry_sha256 === ZERO_SHA256) || map.get(h.seq) === h.entry_sha256;
/** The manifest's god_record block from an export_snapshot() value: {head, restores}, or {head: null} when the snapshot has no
 *  god_record table. The 30-minute export and the installer's backup write it alike. */
export function snapshotGodRecord(snap) {
  const head = snapshotGodHead(snap);
  return head ? { head, restores: snapshotGodRestores(snap) } : { head: null };
}
function godTable(snap) {
  const t = (snap?.tables ?? []).find((x) => x.name === "god_record");
  if (!t) return null;
  const s = t.columns.findIndex((c) => c.name === "seq"); const d = t.columns.findIndex((c) => c.name === "entry_sha256");
  if (s < 0 || d < 0) throw new Error("the snapshot's god_record has no seq or entry_sha256 column");
  return { ...t, s, d };
}

const isHead = (h) => h && Number.isSafeInteger(h.seq) && h.seq >= 0 && typeof h.entry_sha256 === "string" && SHA.test(h.entry_sha256);

/** The head a manifest records (`god_record.head`), or null when it records none or a malformed one. */
export function manifestHead(manifest) {
  const h = manifest?.god_record?.head;
  return isHead(h) ? { seq: h.seq, entry_sha256: h.entry_sha256 } : null;
}
/** Whether the record held the manifest's head when its export checked it (`god_record.held`): true or false, null when the manifest
 *  records neither (the installer's backups, or an export whose check failed). */
export function manifestHeld(manifest) {
  const h = manifest?.god_record?.held;
  return h === true || h === false ? h : null;
}
/** Where a manifest that records `held: false` says the record differed from its snapshot: {seq, bound?} from
 *  `god_record.first_bad_seq` when it is a whole number from 1 to the head's seq, exact only when the manifest has no
 *  `first_bad_seq_bound` at all (the export writes it only for a bound); else a bound at the head's seq. null for any other manifest. */
export function manifestHeldBreak(manifest) {
  const head = manifestHead(manifest);
  if (manifestHeld(manifest) !== false || !head) return null;
  const g = manifest.god_record; const s = g.first_bad_seq;
  if (Number.isSafeInteger(s) && s >= 1 && s <= head.seq) return "first_bad_seq_bound" in g ? { seq: s, bound: true } : { seq: s };
  return { seq: Math.max(1, head.seq), bound: true };
}
/** The restore entries a manifest records it holds (`god_record.restores`), or null when it records no such list or a malformed one. */
export function manifestRestores(manifest) {
  const l = manifest?.god_record?.restores;
  return Array.isArray(l) && l.every((x) => isHead(x) && x.seq >= 1) ? l.map((x) => ({ seq: x.seq, entry_sha256: x.entry_sha256 })) : null;
}
/** The installation a manifest was made from (`source_identity`); a manifest that records none names its store identity when that is
 *  one; null otherwise (then it is another installation's backup for every check). */
export function manifestSourceIdentity(manifest) {
  if (IDENTITY.test(manifest?.source_identity ?? "")) return manifest.source_identity;
  return IDENTITY.test(manifest?.identity ?? "") ? manifest.identity : null;
}

const manifestPath = (name) => { const [identity, id] = name.split("/"); return `exports/${identity}/${id}/manifest.json`; };

/** Reads and parses one manifest from the store: {bytes, manifest} or null when missing or not JSON; a failing store throws. */
async function readManifest(store, path) {
  const bytes = await store.read(path);
  if (!bytes) return null;
  try { return { bytes, manifest: JSON.parse(decode(bytes)) }; } catch { return null; }
}

/** The manifests are read this many at a time. */
export const READ_CONCURRENCY = 8;
/** `fn` over `items`, at most `limit` at a time, the answers in the items' order. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => { for (let i = next++; i < items.length; i = next++) out[i] = await fn(items[i], i); };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Receipts, manifest copies and carry markers (ADR-016 point 5 (a); readings 1, 2 and 8)

export const RESTORES_PREFIX = "god-restores/";
export const PENDING_FORMAT = "cyberos/god-restore-pending/v1";
export const RECEIPT_FORMAT = "cyberos/god-restore-receipt/v1";
export const MARKER_FORMAT = "cyberos/god-restore-carry/v1";
/** The only files read as receipts: `<seq>-<entry_sha256>.json`. */
export const RECEIPT_NAME = /^([1-9][0-9]{0,17})-([0-9a-f]{64})\.json$/;
const COPY_NAME = /^([1-9][0-9]{0,17})-([0-9a-f]{64})\.manifest\.json$/;
export const receiptPath = (identity, seq, sha) => `${RESTORES_PREFIX}${identity}/${seq}-${sha}.json`;
export const copyPath = (identity, seq, sha) => `${RESTORES_PREFIX}${identity}/${seq}-${sha}.manifest.json`;
export const markerPath = (target, from) => `${RESTORES_PREFIX}${target}/carried-from-${from}.json`;
/** The pending receipt file's name. */
export const pendingName = (seq, sha) => `god-restore-pending-${seq}-${sha}.json`;

const RECEIPT_FIELDS = ["seq", "entry_sha256", "backup", "manifest_sha256", "source_identity", "identity"];
/** The fields a pending file and a receipt carry, checked: {seq, entry_sha256, backup, manifest_sha256, source_identity, identity};
 *  throws naming the first that is wrong. */
export function receiptFields(x) {
  if (!x || typeof x !== "object") throw new Error("not an object");
  if (!Number.isSafeInteger(x.seq) || x.seq < 1) throw new Error("seq is not a whole number of 1 or more");
  if (!SHA.test(x.entry_sha256 ?? "")) throw new Error("entry_sha256 is not 64 hex characters");
  if (!BACKUP_NAME.test(x.backup ?? "")) throw new Error("backup is not <identity>/<export id>");
  if (!SHA.test(x.manifest_sha256 ?? "")) throw new Error("manifest_sha256 is not 64 hex characters");
  if (x.source_identity !== null && !IDENTITY.test(x.source_identity ?? "")) throw new Error("source_identity is not an identity or null");
  if (!IDENTITY.test(x.identity ?? "")) throw new Error("identity is not 16 hex characters");
  return Object.fromEntries(RECEIPT_FIELDS.map((k) => [k, x[k]]));
}
/** A pending receipt file's bytes, fixed by its fields. */
export const pendingBytes = (f) => encode(`${JSON.stringify({ format: PENDING_FORMAT, ...receiptFields(f) }, null, 2)}\n`);
/** A receipt's bytes, fixed by the pending file's parsed fields alone, so a repeated confirm finds them identical. */
export const receiptBytes = (f) => encode(`${JSON.stringify({ format: RECEIPT_FORMAT, ...receiptFields(f) })}\n`);
/** A carry marker's bytes: only the two identities, so a second carry finds it identical. */
export const markerBytes = (target, from) => encode(`${JSON.stringify({ format: MARKER_FORMAT, identity: target, carried_from: from })}\n`);
/** A pending file's fields from its text (the file, or its printed contents saved as one); throws when it is not one. */
export function parsePending(text) {
  let x;
  try { x = JSON.parse(typeof text === "string" ? text : decode(text)); } catch { throw new Error("the pending receipt file is not JSON"); }
  if (x?.format !== PENDING_FORMAT) throw new Error(`the pending receipt file's format is not ${PENDING_FORMAT}`);
  try { return receiptFields(x); } catch (e) { throw new Error(`the pending receipt file: ${e.message}`, { cause: e }); }
}
/** A receipt's fields from its bytes, or null when they are not a receipt. */
export function parseReceipt(bytes) {
  try { const x = JSON.parse(decode(bytes)); return x?.format === RECEIPT_FORMAT ? receiptFields(x) : null; } catch { return null; }
}
const timeOf = (e) => {
  const v = e?.uploaded_at ?? e?.uploadedAt;
  const ms = v instanceof Date ? v.getTime() : typeof v === "number" ? v : typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(ms) ? ms : null;
};
/** What the store holds under god-restores/<identity>/: receipts (by `<seq>-<sha>`, with their upload time), copies and markers. A
 *  failing store throws. */
export async function listRestoreFiles(store, identity) {
  const root = `${RESTORES_PREFIX}${identity}/`;
  const receipts = new Map(); const copies = new Set(); const markers = new Set();
  for await (const e of store.list(root)) {
    const name = e.path.slice(root.length);
    let m;
    if ((m = RECEIPT_NAME.exec(name))) receipts.set(`${m[1]}-${m[2]}`, { seq: Number(m[1]), entry_sha256: m[2], path: e.path, at: timeOf(e) });
    else if ((m = COPY_NAME.exec(name))) copies.add(`${m[1]}-${m[2]}`);
    else if ((m = /^carried-from-([0-9a-f]{16})\.json$/.exec(name))) markers.add(m[1]);
  }
  return { receipts, copies, markers };
}
/** The upload time of one file in the store, or null when it is absent; a failing store throws. */
export async function uploadTime(store, path) {
  for await (const e of store.list(path)) if (e.path === path) return timeOf(e);
  return null;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Restores

/** The restore entry's citation as its statement names it: {restore_seq, entry_sha256, backup, identity, export_id, manifest_sha256,
 *  head}, or null when the statement does not parse. On the database's word only. */
export function restoreCitation(r) {
  const m = RESTORE_STATEMENT.exec(r?.statement ?? "");
  if (!m) return null;
  const [, name, digest, seqText, headSha] = m;
  const [identity, export_id] = name.split("/");
  return { restore_seq: Number(r.seq), entry_sha256: r.entry_sha256 ?? null, backup: name, identity, export_id, manifest_sha256: digest,
    head: { seq: Number(seqText), entry_sha256: headSha } };
}
/** Whether the entry's own fields agree with its statement and it directly follows the head it cites. */
const citationAgrees = (c, r) => c.manifest_sha256 === r.subject_sha256 && c.head.seq === Number(r.cites_seq) && c.head.entry_sha256 === r.prev_sha256 && c.restore_seq === c.head.seq + 1;

/** The manifest a restore entry cites, read under exports/ by name or else as the copy under `identity`, with the digest the entry
 *  records: {bytes, manifest} or null. A failing store throws. */
export async function citedManifest(store, identity, c) {
  const a = await readManifest(store, manifestPath(c.backup));
  if (a && sha256(a.bytes) === c.manifest_sha256) return a;
  const b = await readManifest(store, copyPath(identity, c.restore_seq, c.entry_sha256));
  return b && sha256(b.bytes) === c.manifest_sha256 ? b : null;
}

/** A restore entry confirmed outside the database under `identity` (rule (a)): {restore_seq, entry_sha256, backup, head,
 *  source_identity, restores, receipt_at (this identity's receipt's upload time), first_at (its first receipt's, read under the
 *  identity its bytes name; null when that first receipt is absent)}, or null when it is not confirmed. `files` is
 *  listRestoreFiles(store, identity). A failing store throws. */
export async function confirmRestore(store, identity, r, files) {
  const c = restoreCitation(r);
  if (!c || !citationAgrees(c, r)) return null;
  const read = await citedManifest(store, identity, c);
  if (!read) return null;
  const head = manifestHead(read.manifest);
  if (!head || head.seq !== c.head.seq || head.entry_sha256 !== c.head.entry_sha256) return null;
  const listed = files.receipts.get(`${c.restore_seq}-${c.entry_sha256}`);
  if (!listed) return null;
  const bytes = await store.read(listed.path);
  const rec = bytes ? parseReceipt(bytes) : null;
  if (!rec || rec.seq !== c.restore_seq || rec.entry_sha256 !== c.entry_sha256) return null;
  const first_at = rec.identity === identity ? listed.at : await uploadTime(store, receiptPath(rec.identity, rec.seq, rec.entry_sha256));
  return { restore_seq: c.restore_seq, entry_sha256: c.entry_sha256, backup: c.backup, head, source_identity: manifestSourceIdentity(read.manifest),
    restores: manifestRestores(read.manifest), receipt_at: listed.at, first_at };
}

/** Whether the confirmed restore `c` explains the backup `b` (prepared by listBackups) of `identity` (rule (b)). */
export function restoreExplains(c, identity, b) {
  if (b.held !== true || !b.head || !Array.isArray(b.restores) || b.chain !== true || !(b.copy instanceof Map)) return false;
  if (c.first_at === null || c.first_at === undefined || !(exportIdTime(b.id) < c.first_at)) return false;
  // whether the cited backup is another installation's: its manifest's source_identity (manifestSourceIdentity: the store identity
  // its manifest records when it records no source_identity); when neither can be read, the backup is taken as this installation's
  // own, the stricter reading (review round 1 of v0.26.4, L3): only own backups made after it are explained
  const fromElsewhere = typeof c.source_identity === "string" && c.source_identity !== identity;
  if (!fromElsewhere && !(c.backup.split("/")[1] < b.id)) return false;
  const holds = (x) => x.seq === c.restore_seq && x.entry_sha256 === c.entry_sha256;
  return b.head.seq >= c.restore_seq && !b.restores.some(holds) && b.copy.get(c.restore_seq) !== c.entry_sha256;
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Backups and their copies of the record

/** The rows of a copy of the record (the god_record file's or the snapshot's rows: arrays of text forms in `columns`' order) as
 *  [{seq, entry_sha256, prev_sha256, text}] by seq: `text` every column of GOD_RECORD_COLUMNS as its text form, null when a column is
 *  missing (then the copy is never a verified chain); null when a row cannot be read. A copy without a later column (LATER_COLUMNS) is from
 *  before its migration: the value is null in each row. */
export function copyRows(columns, rows) {
  const s = columns.indexOf("seq"); const d = columns.indexOf("entry_sha256");
  if (s < 0 || d < 0) return null;
  const p = columns.indexOf("prev_sha256");
  const at = GOD_RECORD_COLUMNS.map((c) => columns.indexOf(c));
  const whole = at.every((i, n) => i >= 0 || LATER_COLUMNS.has(GOD_RECORD_COLUMNS[n]));
  if (!rows.every((r) => Array.isArray(r) && r.every((v) => v === null || typeof v === "string"))) return null;
  const out = rows.map((r) => ({ seq: Number(r[s]), entry_sha256: r[d], prev_sha256: p < 0 ? null : r[p],
    text: whole ? Object.fromEntries(GOD_RECORD_COLUMNS.map((c, i) => [c, at[i] < 0 ? null : r[at[i]]])) : null }));
  return out.every((x) => Number.isSafeInteger(x.seq) && x.seq >= 1 && typeof x.entry_sha256 === "string" && SHA.test(x.entry_sha256)
    && (x.prev_sha256 === null || (typeof x.prev_sha256 === "string" && SHA.test(x.prev_sha256)))) ? out.sort((a, b) => a.seq - b.seq) : null;
}

/** The first entry at which a copy of the record (copyRows' rows) is not a verified chain ending at `head`, or null when it is one:
 *  every column present (a later column can be missing), seqs 1..head contiguous, each prev_sha256 the digest before it, each entry_sha256 its row's digest computed
 *  here, the last row the head. A head of 0 with the zero digest is the empty record's. */
export function copyChainBreak(copy, head) {
  if (!Array.isArray(copy) || !head) return 1;
  if (head.seq === 0) return copy.length === 0 && head.entry_sha256 === ZERO_SHA256 ? null : 1;
  for (let i = 0; i < copy.length; i++) {
    const x = copy[i];
    if (x.seq !== i + 1 || x.prev_sha256 !== (i === 0 ? ZERO_SHA256 : copy[i - 1].entry_sha256) || !x.text) return i + 1;
    if (godEntrySha256(x.text) !== x.entry_sha256) return x.seq;
    if (i + 1 === head.seq && x.entry_sha256 !== head.entry_sha256) return head.seq;
  }
  if (copy.length !== head.seq) return Math.min(copy.length, head.seq) + 1;
  return null;
}

/** The bytes of the god_record file a backup's manifest names, or null when it cannot be read or its digest is not the manifest's. */
async function recordBytes(store, name, records) {
  const [identity, id] = name.split("/");
  const bytes = await store.read(`exports/${identity}/${id}/${records.file}`);
  return bytes && sha256(bytes) === records.sha256 ? bytes : null;
}
function parseCopy(bytes, columns) {
  try { return copyRows(columns, decode(bytes).split("\n").filter((l) => l !== "").map((l) => JSON.parse(l))); }
  catch { return null; }
}
const pair = (h) => `${h.seq}:${h.entry_sha256}`;
/** The key a copy is verified once under: its file digest, the columns its manifest names in their order, and the head it must end at. */
const copyKey = (records, head) => `${records.sha256}:${JSON.stringify(records.columns)}:${head ? pair(head) : "none"}`;

/** One backup prepared from its manifest already read and parsed: {name, id, head, restores, records, has_god_record, held,
 *  held_break, copy (a map seq -> entry_sha256, or null), chain, chain_break, copy_unparsed?}, or with head null and `unusable` "no_head".
 *  `shared` keeps a copy with the same file digest, columns and head verified once. A failing store throws. */
export async function backupFromManifest(store, identity, id, manifest, shared = new Map()) {
  const name = `${identity}/${id}`;
  const head = manifestHead(manifest);
  const t = (Array.isArray(manifest?.tables) ? manifest.tables : []).find((x) => x?.name === "god_record");
  const records = t && typeof t.file === "string" && typeof t.sha256 === "string" && Array.isArray(t.columns) ? { file: t.file, sha256: t.sha256, columns: t.columns.map((c) => c?.name) } : null;
  const has_god_record = manifest !== null && typeof manifest === "object" && "god_record" in manifest;
  if (!head) return { name, id, head: null, restores: null, records, copy: null, has_god_record, unusable: "no_head", chain: false, chain_break: null };
  const b = { name, id, head, restores: manifestRestores(manifest), records, has_god_record, held: manifestHeld(manifest), held_break: manifestHeldBreak(manifest) };
  const none = { copy: null, chain: false, chain_break: null };
  const bytes = records ? await recordBytes(store, name, records) : null;
  // a copy that cannot be read (no god_record file named, the file missing, or another digest than the manifest's) is not a verified
  // chain either: backup_not_chain names it as one that cannot be read (REQ-GOD-07, ADR-016 (c); review round 2 of v0.26.4, M-1)
  if (!bytes) return { ...b, ...none, copy_unreadable: true };
  const key = copyKey(records, head);
  if (!shared.has(key)) {
    const rows = parseCopy(bytes, records.columns);
    const bad = rows ? copyChainBreak(rows, head) : null;
    shared.set(key, rows ? { copy: new Map(rows.map((x) => [x.seq, x.entry_sha256])), chain: bad === null, chain_break: bad } : { ...none, copy_unparsed: true });
  }
  return { ...b, ...shared.get(key) };
}

/** Every complete backup of `identity` in the store (a manifest under exports/<identity>/<export id>/), oldest first, each prepared
 *  by backupFromManifest; head null with `unusable` "unreadable" when its manifest cannot be read. At most READ_CONCURRENCY read at a
 *  time. A failing store throws. */
export async function listBackups(store, identity) {
  const root = `exports/${identity}/`;
  const ids = [];
  for await (const e of store.list(root)) {
    const m = e.path.slice(root.length).match(/^(\d{8}T\d{9}Z)\/manifest\.json$/);
    if (m) ids.push(m[1]);
  }
  const shared = new Map();
  return mapLimit([...new Set(ids)].sort(), READ_CONCURRENCY, async (id) => {
    const read = await readManifest(store, `${root}${id}/manifest.json`);
    if (!read) return { name: `${identity}/${id}`, id, head: null, restores: null, records: null, copy: null, has_god_record: false, unusable: "unreadable", chain: false, chain_break: null };
    return backupFromManifest(store, identity, id, read.manifest, shared);
  });
}

/** The lowest of the breaks `xs` ({seq, bound?}), an exact one before a bound at the same seq; reported as a bound when a bound at or
 *  below it took part. null when none. */
export function lowestBreak(xs) {
  let m = null;
  for (const x of xs) if (!m || x.seq < m.seq || (x.seq === m.seq && m.bound && !x.bound)) m = x;
  if (!m || m.bound || !xs.some((x) => x.bound && x.seq <= m.seq)) return m;
  return { ...m, bound: true };
}

/** Rule (c): every `backup_regressed` break among the headed backups (oldest first): each later copy held against every earlier head,
 *  excused only through a confirmed restore the later copy holds, itself a verified chain, that explains the earlier backup. */
export function backupRegressions(headed, confirmed, identity) {
  const found = [];
  for (let j = 1; j < headed.length; j++) {
    const later = headed[j]; const lm = later.copy instanceof Map ? later.copy : null;
    for (let i = 0; i < j; i++) {
      const earlier = headed[i];
      const at = { backup: later.name, earlier_backup: earlier.name, reason: "backup_regressed" };
      if (!lm) { if (later.head.seq < earlier.head.seq) found.push({ ...at, seq: later.head.seq + 1, bound: true }); continue; }
      if (copyHoldsHead(lm, earlier.head)) continue;
      if (later.chain === true && confirmed.some((c) => lm.get(c.restore_seq) === c.entry_sha256 && restoreExplains(c, identity, earlier))) continue;
      const em = earlier.copy instanceof Map ? earlier.copy : null;
      let s = 1;
      if (em) { while (s < earlier.head.seq && lm.get(s) === em.get(s)) s++; found.push({ ...at, seq: s }); }
      else { while (s < earlier.head.seq && lm.has(s)) s++; found.push({ ...at, seq: s, bound: true }); }
    }
  }
  return found;
}
/** The lowest backup_regressed break, or null. */
export const backupRegression = (headed, confirmed, identity) => lowestBreak(backupRegressions(headed, confirmed, identity));

// ---------------------------------------------------------------------------------------------------------------------------------
// The check

/** Why a check could not read the store, when none is configured. */
export const NO_STORE = "no backup store is configured (BLOB_READ_WRITE_TOKEN)";
/** Why a check could not read the store as this installation's, when its identity cannot be derived (installationIdentity). */
export const NO_IDENTITY = "this installation's identity cannot be derived: NEXT_PUBLIC_SUPABASE_URL names no Supabase project reference (https://<ref>.supabase.co)";

/** The check's input computed from the store and the record's rows (recordRows), as god_record_check reads it: {anchor, source,
 *  backup, restore_break, backup_break?, warnings?, pre_0149_backups?, store_unreadable?}, and `breaks` (every break of rules (a) to
 *  (c), which the carry run's refusal reads; stripped before the database sees the input). Without a store, without this installation's identity (NO_IDENTITY), or with a
 *  store that fails, no
 *  rule of (a) to (c) is reported: `store_unreadable` says why. `nowMs` and `retain` are the retention's, for retention_pinned;
 *  `backups`, listBackups(store, identity) already read (the complete archive's cache). */
export async function godCheckInput({ rows, store, identity, nowMs, retain, backups }) {
  const none = { anchor: null, source: "none", backup: null, restore_break: null, breaks: [] };
  if (!store) return { ...none, store_unreadable: NO_STORE };
  if (!IDENTITY.test(identity ?? "")) return { ...none, store_unreadable: NO_IDENTITY };
  try { return await storeRules({ rows, store, identity, nowMs: nowMs ?? Date.now(), retain, backups }); }
  catch (e) { return { ...none, store_unreadable: `the backup store could not be read: ${(e instanceof Error ? e.message : String(e)).slice(0, 500)}` }; }
}

async function storeRules({ rows, store, identity, nowMs, retain, backups }) {
  const record = recordMap(rows);
  const head = recordHead(rows);
  const restores = recordRestores(rows);
  const files = await listRestoreFiles(store, identity);
  const breaks = [];
  // (a) every restore entry, whatever its time
  const confirmed = [];
  for (const r of restores) {
    const c = await confirmRestore(store, identity, r, files);
    if (c) confirmed.push(c); else breaks.push({ seq: r.seq, reason: "restore_unconfirmed" });
  }
  const newestFirst = [...confirmed].sort((a, b) => b.restore_seq - a.restore_seq);
  // (a) every receipt under this identity: its entry in the record, else a break unless a later confirmed restore supersedes it
  const superseded = [];
  for (const [key, rec] of [...files.receipts].sort((a, b) => a[1].seq - b[1].seq)) {
    if (record.get(rec.seq) === rec.entry_sha256) continue;
    const by = newestFirst.find((c) => c.receipt_at !== null && rec.at !== null && c.receipt_at > rec.at
      && (c.head.seq < rec.seq || (Array.isArray(c.restores) && !c.restores.some((x) => x.seq === rec.seq && x.entry_sha256 === rec.entry_sha256))));
    if (by) superseded.push({ receipt: key, seq: rec.seq, by_restore_seq: by.restore_seq });
    else breaks.push({ seq: rec.seq, reason: "restore_receipt_not_contained", receipt: key });
  }
  // (b) every backup of this identity held against the record
  const raw = backups ?? await listBackups(store, identity);
  const oldestHeaded = raw.find((b) => b.head)?.id;
  const pre = raw.filter((b) => !b.head && !b.has_god_record && b.unusable === "no_head" && oldestHeaded !== undefined && b.id < oldestHeaded);
  const all = raw.filter((b) => !pre.includes(b));
  const headed = all.filter((b) => b.head);
  const explained = new Map();   // restore seq -> the backups it explains
  for (const b of headed) {
    const held = copyHoldsHead(record, b.head);
    if (b.held === false) {
      // held: false is a break while it is kept, never explained: at the entry its manifest records, or where the record differs now
      const hb = b.held_break ?? { seq: Math.max(1, b.head.seq), bound: true };
      const now = held ? null : (b.copy instanceof Map && b.copy.size ? firstDifference(record, b.copy) : null);
      breaks.push(now !== null && now < hb.seq ? { seq: now, backup: b.name, reason: "backup_not_held" } : { seq: hb.seq, backup: b.name, reason: "backup_not_held", ...(hb.bound ? { bound: true } : {}) });
      continue;
    }
    if (held) continue;
    const c = newestFirst.find((x) => restoreExplains(x, identity, b));
    if (c) {
      const l = explained.get(c.restore_seq) ?? [];
      l.push({ backup: b.name, head: b.head, first_bad_seq: Math.min(uncontainedAt(record, b.head), c.restore_seq) });
      explained.set(c.restore_seq, l);
      continue;
    }
    const exact = b.copy instanceof Map && b.copy.size ? firstDifference(record, b.copy) : null;
    breaks.push(exact !== null ? { seq: exact, backup: b.name, reason: "backup_not_contained" } : { seq: uncontainedAt(record, b.head), backup: b.name, reason: "backup_not_contained", bound: true });
  }
  // (c) backups never go back
  breaks.push(...backupRegressions(headed, confirmed, identity));
  // (e) the anchor, by entry number
  const newest = newestOf(all);
  const nb = newest?.head ? newest : null;
  const cr = newestFirst[0];
  const base = nb && copyHoldsHead(record, nb.head) && (!cr || nb.head.seq > cr.head.seq) ? { anchor: nb.head, source: "backup", backup: nb.name }
    : cr ? { anchor: cr.head, source: "restore", backup: cr.backup }
    : nb ? { anchor: nb.head, source: "backup", backup: nb.name }
    : { anchor: null, source: "none", backup: null };
  // the warnings an operator must see
  const warnings = [];
  if (newest?.passed_over.length)
    warnings.push({ source: "backup", reason: "newest_backup_unusable", newest_backup: newest.passed_over[0].name, anchor_backup: base.source === "backup" ? base.backup : null, passed_over: newest.passed_over });
  const older = nb ? all.filter((b) => !b.head && b.id < nb.name.split("/")[1]).reverse().map((b) => ({ name: b.name, reason: b.unusable })) : [];
  if (older.length) warnings.push({ source: "backup", reason: "backup_unusable", backups: older });
  if (explained.size)
    warnings.push({ source: "restore", reason: "restore_below_backup", restores: confirmed.filter((c) => explained.has(c.restore_seq))
      .map((c) => ({ restore_seq: c.restore_seq, backup: c.backup, differences: explained.get(c.restore_seq) })) });
  if (superseded.length) warnings.push({ source: "restore", reason: "restore_receipt_superseded", receipts: superseded });
  const pinned = retentionPinnedWarning(raw, restores, identity, nowMs, retain, files, record);
  if (pinned) warnings.push(pinned);
  const notChain = headed.filter((b) => (b.copy instanceof Map && !b.chain) || b.copy_unparsed === true || b.copy_unreadable === true)
    .map((b) => ({ name: b.name, first_bad_seq: b.copy instanceof Map ? b.chain_break : null, ...(b.copy_unreadable === true ? { unreadable: true } : {}) }));
  if (notChain.length) warnings.push({ source: "backup", reason: "backup_not_chain", backups: notChain });
  if (head.seq > 0 && !nb && !confirmed.length) warnings.push({ source: "backup", reason: "anchor_missing", head_seq: head.seq });
  const isRestore = (b) => b.reason === "restore_unconfirmed" || b.reason === "restore_receipt_not_contained";
  const rb = lowestBreak(breaks.filter(isRestore));
  const bb = lowestBreak(breaks.filter((b) => !isRestore(b)));
  return { ...base, restore_break: rb ? { seq: rb.seq, reason: rb.reason } : null,
    ...(bb ? { backup_break: { seq: bb.seq, backup: bb.backup, reason: bb.reason, ...(bb.bound ? { bound: true } : {}), ...(bb.earlier_backup ? { earlier_backup: bb.earlier_backup } : {}) } } : {}),
    ...(warnings.length ? { warnings } : {}), ...(pre.length ? { pre_0149_backups: pre.length } : {}), breaks };
}

/** The newest backup of `backups` whose manifest records a head: {name, at, head, passed_over}, or null when there is none. */
function newestOf(backups) {
  if (!backups.length) return null;
  const passed_over = [];
  for (const b of [...backups].reverse()) {
    if (b.head) return { name: b.name, at: exportIdTime(b.id), head: b.head, passed_over };
    passed_over.push({ name: b.name, reason: b.unusable });
  }
  const last = backups[backups.length - 1];
  return { name: last.name, at: exportIdTime(last.id), head: null, passed_over };
}

/** The input as the database's god_record_check reads it: without `breaks`. */
export const databaseInput = (input) => { const { breaks: _b, ...rest } = input; return rest; };

/** The check computed in application code (G3): god_record_check's answer from the record's rows and the input, with verifyChain in
 *  place of verify_god_chain: {head, anchor, anchor_source, backup, ok, first_bad_seq, reason, break_backup?, break_earlier_backup?,
 *  first_bad_seq_bound?, warnings?, store_unreadable?}. Tested equal to the database's on the same fixtures. */
export function checkRecord(rows, input) {
  const anchor = input.anchor ?? null;
  const bad = verifyChain(rows, anchor);
  const rb = input.restore_break?.seq ?? null; const bb = input.backup_break?.seq ?? null;
  const present = [bad, rb, bb].filter((x) => x !== null);
  const first = present.length ? Math.min(...present) : null;
  const reason = first === null ? null : first === bad ? "chain" : first === rb ? input.restore_break.reason : input.backup_break.reason ?? "backup_not_contained";
  const isBackup = reason === "backup_not_contained" || reason === "backup_regressed" || reason === "backup_not_held";
  return { head: recordHead(rows), anchor: anchor ? { seq: anchor.seq, entry_sha256: anchor.entry_sha256 } : null, anchor_source: input.source ?? "none",
    backup: input.backup ?? null, ok: first === null, first_bad_seq: first, reason,
    ...(isBackup ? { break_backup: input.backup_break.backup } : {}),
    ...(reason === "backup_regressed" ? { break_earlier_backup: input.backup_break.earlier_backup } : {}),
    ...(isBackup && input.backup_break.bound && first === bb ? { first_bad_seq_bound: first } : {}),
    ...(input.warnings?.length ? { warnings: input.warnings } : {}),
    ...(input.store_unreadable ? { store_unreadable: input.store_unreadable } : {}) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Retention (ADR-004; rule (f))

/** The retention of the 30-minute export (src/domain/export.ts runExport), here so every checker raises retention_pinned alike: 48
 *  half-hourly and 30 daily exports; an incomplete export older than PARTIAL_GRACE_MS, and older than the newest complete one, is
 *  removed. */
export const RETAIN_HALF_HOURLY = 48;
export const RETAIN_DAILY = 30;
export const PARTIAL_GRACE_MS = 2 * 60 * 60 * 1000;

/** Which exports to keep: the 48 newest complete ones, the newest complete one of each of the 30 newest UTC days, and every complete
 *  one in `pinned` (the GOD record's evidence, decided by the caller). An incomplete export (no manifest) is removed once it is older
 *  than the newest complete one and older than the grace period. Ids that are not export ids are never listed here, so never removed. */
export function planRetention(dirs, nowMs, o = {}, pinned = []) {
  const half = o.halfHourly ?? RETAIN_HALF_HOURLY; const daily = o.daily ?? RETAIN_DAILY; const grace = o.partialGraceMs ?? PARTIAL_GRACE_MS;
  const valid = dirs.filter((d) => !Number.isNaN(exportIdTime(d.id)));
  const complete = valid.filter((d) => d.complete).map((d) => d.id).sort().reverse();
  const keep = new Set(complete.slice(0, half));
  const days = new Map();
  for (const id of complete) if (!days.has(id.slice(0, 8))) days.set(id.slice(0, 8), id);
  for (const day of [...days.keys()].sort().reverse().slice(0, daily)) keep.add(days.get(day));
  const pins = new Set(pinned);
  for (const id of complete) if (pins.has(id)) keep.add(id);
  const newest = complete[0];
  const partial = valid.filter((d) => !d.complete && newest !== undefined && d.id < newest && nowMs - exportIdTime(d.id) > grace).map((d) => d.id).sort();
  return { keep: [...keep].sort(), remove: complete.filter((id) => !keep.has(id)).sort(), partial };
}

/** The export ids of `identity` that a restore entry cites while that entry's receipt or manifest copy is missing under `identity`
 *  (reading 7: retention keeps them until both exist). */
export function citedLackingReceipt(restores, identity, files) {
  const out = new Map();   // export id -> the restore entries citing it
  for (const r of restores) {
    const c = restoreCitation(r);
    if (!c || c.identity !== identity) continue;
    const key = `${c.restore_seq}-${c.entry_sha256}`;
    if (files.receipts.has(key) && files.copies.has(key)) continue;
    out.set(c.export_id, [...(out.get(c.export_id) ?? []), { restore_seq: c.restore_seq, backup: c.backup }]);
  }
  return out;
}

/** More backups than this kept only because a restore entry lacking its receipt or manifest copy cites them raise retention_pinned. */
export const RETENTION_PINNED_LIMIT = 4;

/** The exports of `backups` (listBackups) the retention keeps for another reason than a restore entry citing them (ADR-016 point 5 (f);
 *  src/domain/export.ts runExport): a manifest recording `held: false`; a head the record (a map seq -> digest) does not hold; a head
 *  the newest backup's own copy does not hold; a manifest that cannot be read (kept for the run). */
export function pinnedOtherwise(backups, record) {
  const headed = backups.filter((b) => b.head);
  const newestCopy = headed.length && headed[headed.length - 1].copy instanceof Map ? headed[headed.length - 1].copy : null;
  return new Set(backups.filter((b) => b.unusable === "unreadable" || (b.head && (b.held === false || !copyHoldsHead(record, b.head)
    || (newestCopy && !copyHoldsHead(newestCopy, b.head))))).map((b) => b.id));
}

/** The warning `retention_pinned` (reading 11): when more than RETENTION_PINNED_LIMIT backups of the installation are kept only because a
 *  restore entry lacking its receipt or manifest copy cites them (planRetention would remove them without the pin, and no other pin,
 *  pinnedOtherwise, keeps them: ADR-016 (f) "kept only because"), the count and those restore entries; else null. `record`, the
 *  record as a map seq -> digest (none: no other pin is read). */
export function retentionPinnedWarning(backups, restores, identity, nowMs, retain, files, record = null) {
  const plan = planRetention(backups.map((b) => ({ id: b.id, complete: true })), nowMs, retain);
  const removed = new Set(plan.remove);
  const lacking = citedLackingReceipt(restores, identity, files);
  const other = record ? pinnedOtherwise(backups, record) : new Set();
  const ids = [...lacking.keys()].filter((id) => removed.has(id) && !other.has(id));
  if (ids.length <= RETENTION_PINNED_LIMIT) return null;
  return { source: "backup", reason: "retention_pinned", count: ids.length,
    restores: ids.flatMap((id) => lacking.get(id)).sort((a, b) => a.restore_seq - b.restore_seq) };
}

// ---------------------------------------------------------------------------------------------------------------------------------
// Words

const unusableText = (list) => {
  const by = (reason) => list.filter((x) => x.reason === reason).map((x) => x.name);
  const unreadable = by("unreadable"); const headless = by("no_head");
  return [unreadable.length ? `${unreadable.length} whose manifest cannot be read (${unreadable.join(", ")})` : null,
    headless.length ? `${headless.length} whose manifest records no GOD record head (${headless.join(", ")})` : null].filter(Boolean).join(" and ");
};

/** The warnings in one sentence each, for the operators' alert and the installer's diagnostics. */
export function warningText(w, anchor) {
  if (w.reason === "newest_backup_unusable")
    return `newest_backup_unusable: the newest backups passed over: ${unusableText(w.passed_over)}; the check is anchored at `
      + `${w.anchor_backup ? `the older backup ${w.anchor_backup}${anchor ? ` (entry ${anchor.seq})` : ""}` : anchor ? `a restore entry's backup (entry ${anchor.seq})` : "no backup, so the removal of the newest entries is not checked"}`;
  if (w.reason === "backup_unusable")
    return `backup_unusable: older backups that cannot be held against the record: ${unusableText(w.backups)}`;
  if (w.reason === "backup_not_chain")
    return `backup_not_chain: backups whose own copy of the record is not a whole verified chain: ${w.backups.map((b) => `${b.name} (${b.unreadable ? "cannot be read: missing, or not the digest its manifest records" : b.first_bad_seq === null ? "does not read as the record's columns" : `from entry ${b.first_bad_seq}`})`).join(", ")}. Check how each was made`;
  if (w.reason === "retention_pinned")
    return `retention_pinned: ${w.count} backups are kept only because a restore entry lacking its receipt or manifest copy cites them (more than ${RETENTION_PINNED_LIMIT}): ${w.restores.map((x) => `entry ${x.restore_seq} (${x.backup})`).join(", ")}. Confirm each restore from its pending receipt file, or check that it was made by an operator`;
  if (w.reason === "restore_receipt_superseded")
    return `restore_receipt_superseded: receipts whose entry the record no longer holds, replaced by a later confirmed restore: ${w.receipts.map((x) => `${x.receipt} (by the restore entry ${x.by_restore_seq})`).join(", ")}. An operator removes them after review`;
  if (w.reason === "anchor_missing")
    return `anchor_missing: the record holds ${w.head_seq} entries but no usable backup of this installation and no confirmed restore anchors the check; after a restore by other means into a new project, run the restore tool's --carry-from`;
  return `restore_below_backup: ${w.restores.map((x) => `the restore entry ${x.restore_seq} (from the backup ${x.backup}): ${x.differences.length} backup${x.differences.length === 1 ? "" : "s"} made after that backup and before its receipt record${x.differences.length === 1 ? "s" : ""} entries the record no longer holds (${x.differences.map((d) => d.backup).join(", ")})`).join("; ")}. Check that each restore was made by an operator`;
}

/** Why the chain is broken, in words (the alert and the diagnostics): every reason names its cause, and the two that have two causes
 *  name both. */
export function breakText(r) {
  const at = r.first_bad_seq_bound !== undefined && r.first_bad_seq_bound !== null ? `at or before entry ${r.first_bad_seq}` : `at entry ${r.first_bad_seq}`;
  switch (r.reason) {
    case "restore_unconfirmed": return "a restore entry with no receipt under this installation's identity, or whose cited manifest is missing, has another digest or records another head";
    case "restore_receipt_not_contained": return "a restore receipt under this installation's identity names an entry the record no longer holds, and no later confirmed restore replaced it";
    case "backup_not_contained": return `the backup ${r.break_backup} records entries the record no longer holds, and no confirmed restore explains it`;
    case "backup_regressed": return `the backups ${r.break_earlier_backup} and ${r.break_backup} differ ${at}, and no confirmed restore explains it`;
    case "backup_not_held": return `the backup ${r.break_backup} records that the record did not hold its own snapshot when it was made (the snapshot was shaped, or entries were removed from the record after it)`;
    default: return "an entry changed, removed or missing against the anchor";
  }
}

// ---------------------------------------------------------------------------------------------------------------------------------
// The installer's side

/** The Blob store (@vercel/blob) as the installer and the restore tool read and write it; the application passes its own export store.
 *  write(path, bytes) never overwrites. */
export async function blobStore(token) {
  const { get, list, put } = await import("@vercel/blob");
  return {
    async *list(prefix) {
      for (let cursor; ;) {
        const page = await list({ prefix, cursor, limit: 1000, token });
        for (const b of page.blobs) yield { path: b.pathname, size: b.size, uploaded_at: b.uploadedAt instanceof Date ? b.uploadedAt.toISOString() : b.uploadedAt };
        if (!page.hasMore || !page.cursor) return;
        cursor = page.cursor;
      }
    },
    async read(path) {
      const r = await get(path, { access: "private", useCache: false, token });
      if (!r || r.statusCode !== 200 || !r.stream) return null;
      const chunks = [];
      for await (const c of r.stream) chunks.push(c);
      return new Uint8Array(Buffer.concat(chunks));
    },
    async write(path, bytes, contentType = "application/json") {
      await put(path, Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength), { access: "private", addRandomSuffix: false, allowOverwrite: false, contentType, token });
    },
  };
}

/** The record's rows by a plain read over a query client (`db.query(sql)` -> {rows}): the installer's diagnostics and the restore tool. */
export const readRecordRows = async (db) => recordRows((await db.query(GOD_RECORD_SQL)).rows);

/** The whole check over a query client, as the nightly job computes it, calling no database function for its answer: the plain read,
 *  the store's rules and the chain. `nowMs` and `retain` as godCheckInput's. */
export async function checkGodRecord(db, { store, identity, nowMs, retain }) {
  const rows = await readRecordRows(db);
  const input = await godCheckInput({ rows, store, identity, nowMs, retain });
  const r = checkRecord(rows, input);
  return input.pre_0149_backups ? { ...r, pre_0149_backups: input.pre_0149_backups } : r;
}

/** Writes `bytes` at `path` unless the same bytes are there; refuses (throws) when other bytes are. Returns "written" or "skipped". */
export async function writeSame(store, path, bytes) {
  const there = await store.read(path);
  if (there) { if (sameBytes(there, bytes)) return "skipped"; throw new Error(`${path} already holds other bytes; refused`); }
  try { await store.write(path, bytes, "application/json", false); }
  catch (e) {
    const again = await store.read(path).catch(() => null);
    if (again && sameBytes(again, bytes)) return "skipped";
    throw e;
  }
  return "written";
}
export { sameBytes };
