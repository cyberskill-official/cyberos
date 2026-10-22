// Nightly decision-journal hash check (T-PLAN02-08; plan section 3.2; DEC-011; architecture section 2; migration 0090).
// Each decision row (Gate 1 and Gate 2 verdicts) is hashed over a canonical form; the journal chains those hashes in decision
// order (decided_at, id) from the genesis hash. The check recomputes, for every journal entry: its position (seq 1, 2, ...), its
// link to the previous entry, its own chain hash, and the decision row's current hash. Any difference is a break: the operators
// are alerted and the chain is not extended past it, so the break stays visible until an incident record settles it (runbook
// section 3). Without a break, the decisions not yet journaled are appended; while recovery is in progress (maintenance
// window, DEC-126) nothing is appended. Every clean run then sends an info heartbeat through the same notifier carrying the
// chain head (seq, chain hash): the head is recorded outside the database (function log, alert channel), where the operator
// compares it night to night (runbook section 1). The hashes live in the same database as the decisions, so whoever can bypass
// both immutability triggers can truncate or recompute the chain consistently; the anchor against that is outside it: each
// clean run stores its head in the Blob store (journal/heads/<time>.json, never overwritten; HeadStore) and the next run checks
// that the chain still passes through the newest stored head. A rewrite then needs the Blob token as well. Without the Blob
// token configured there is no stored head and the heartbeat says so (the operator compares heartbeats by hand).
// Each entry records its hash format (FORMATS): it is verified under that format's columns, so a column added to decisions
// later never turns existing entries into breaks; a column no format knows blocks appending only, with one critical alert. A
// column a format names that the table no longer has (dropped or renamed) makes that format's entries unverifiable: they are
// reported once per run (one critical alert per format), every other check still runs, and appending continues only while
// the current format matches the table. Heads are stored per database (headIdentity) and the reference is the highest seq.
import { createHash } from "node:crypto";
import type { MirrorStore } from "@/domain/mirror";
import type { Alert, Notifier } from "./alerts";

/** The hash formats: each names the columns of `decisions` its row hash covers. Entries keep the format they were written under
 *  (journal.format, 0090) and are verified under it; new entries use CURRENT_FORMAT. A migration changing the columns of
 *  `decisions` adds a format here and makes it current (tests/journal.test.ts compares CURRENT_FORMAT's columns with the table's,
 *  from information_schema); existing formats are never edited. */
export const FORMATS: Readonly<Record<string, readonly string[]>> = {
  "cyberos/decision/v2": ["actor_id", "decided_at", "gate", "generated_scope", "id", "override_id", "package_id", "project_id",
    "rationale", "request_id", "revision_id", "subject_sha256", "submission_id", "verdict"],   // 0039 to 0077: all 14 columns
};
export const CURRENT_FORMAT = "cyberos/decision/v2";
export const DECISION_COLUMNS = FORMATS[CURRENT_FORMAT];
/** The whole decision row, as `select *` returns it (generated_scope is jsonb, parsed). */
export type DecisionRow = { id: string; project_id: string; package_id: string; revision_id: string; gate: number; verdict: string;
  subject_sha256: string; actor_id: string; decided_at: string; request_id: string; override_id: string | null; submission_id: string | null;
  generated_scope: unknown; rationale: string | null };
export type JournalEntry = { seq: number; decision_id: string; format: string; row_sha256: string; prev_sha256: string; chain_sha256: string };
/** head_truncated: the journal ends before the newest stored head's seq; head_changed: the entry at that seq has another chain
 *  hash (decision_id null when there is no entry at the seq). */
export type JournalBreak = { kind: "seq_gap" | "prev_mismatch" | "chain_mismatch" | "row_missing" | "row_changed" | "format_unknown" | "head_truncated" | "head_changed";
  seq: number; decision_id: string | null };
/** What the job reads and writes, as the service role (journalStore.ts over supabase-js; PGlite in the tests). */
export interface JournalStore {
  decisions(): Promise<DecisionRow[]>;
  entries(): Promise<JournalEntry[]>;
  maintenanceOpen(): Promise<boolean>;
  append(entries: JournalEntry[]): Promise<void>;
}
/** The chain head after the run: the last entry's position and chain hash (null: nothing journaled). */
export type JournalHead = { seq: number; chain_sha256: string };
/** A head as stored outside the database, with the time of the run that stored it. */
export type StoredHead = JournalHead & { at: string };
/** Where the heads are kept outside the database: the Blob store (blobHeadStore); an in-memory store in the tests. */
export interface HeadStore { latest(): Promise<StoredHead | null>; record(head: StoredHead): Promise<void> }
/** Entries that cannot be verified because their format names columns the table no longer has (dropped or renamed). */
export type Unverifiable = { format: string; missing_columns: string[]; entries: number; first_seq: number };
/** previous_head: the newest stored head the chain was checked against (null: none stored, or no head store). unknown_columns:
 *  columns of decisions that CURRENT_FORMAT does not name (appending is blocked until a format covers them). */
export type JournalResult = { ok: boolean; checked: number; appended: number; pending: number; breaks: JournalBreak[]; head: JournalHead | null;
  previous_head: StoredHead | null; unknown_columns?: string[]; unverifiable?: Unverifiable[]; skipped?: "maintenance" };

export const GENESIS = "0".repeat(64);
const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

/** A timestamptz as Postgres (`2026-10-22 01:02:03.1234+00`) or PostgREST (`2026-10-22T08:02:03.123456+07:00`) writes it, as
 *  one UTC text with microseconds, so the hash does not depend on the client or the session time zone. */
export function canonicalTime(t: string): string {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})(?:\.(\d{1,6}))?(Z|[+-]\d{2}(?::?\d{2})?)$/.exec(t);
  if (!m) throw new Error(`journal: unreadable timestamp ${JSON.stringify(t)}`);
  const off = m[4] === "Z" ? "+00:00" : m[4].length === 3 ? `${m[4]}:00` : m[4].includes(":") ? m[4] : `${m[4].slice(0, 3)}:${m[4].slice(3)}`;
  const ms = Date.parse(`${m[1]}T${m[2]}${off}`);
  if (Number.isNaN(ms)) throw new Error(`journal: unreadable timestamp ${JSON.stringify(t)}`);
  return `${new Date(ms).toISOString().slice(0, 19)}.${(m[3] ?? "").padEnd(6, "0")}Z`;
}

/** A JSON value with every object's keys in code-point order, at any depth (jsonb included), so key order never matters. */
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v !== null && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonical((v as Record<string, unknown>)[k])]));
  return v;
}

/** SHA-256 of the decision row's canonical form under `format`: the row's projection on the format's columns as canonical JSON
 *  (keys sorted, decided_at in canonicalTime's form, gate as a number), tagged with the format. Columns the format does not name
 *  are not part of it (unknownColumns reports them); a column it names that the row lacks, or an unknown format, is refused. */
export function decisionHash(d: DecisionRow, format: string = CURRENT_FORMAT, formats: Readonly<Record<string, readonly string[]>> = FORMATS): string {
  const cols = Object.hasOwn(formats, format) ? formats[format] : undefined;
  if (!cols) throw new Error(`journal: unknown hash format ${JSON.stringify(format)}`);
  const row = d as Record<string, unknown>;
  const missing = cols.filter((c) => row[c] === undefined);
  if (missing.length) throw new Error(`journal: the decision row lacks the columns [${missing.join(", ")}] of format ${format}`);
  const p: Record<string, unknown> = Object.fromEntries(cols.map((c) => [c, row[c]]));
  if ("gate" in p) p.gate = Number(p.gate);
  if ("decided_at" in p) p.decided_at = canonicalTime(String(p.decided_at));
  return sha256(JSON.stringify(canonical([format, p])));
}
/** The columns of the decision rows that the current format does not name, sorted. */
export function unknownColumns(decisions: DecisionRow[]): string[] {
  const known = new Set(FORMATS[CURRENT_FORMAT]); const out = new Set<string>();
  for (const d of decisions) for (const k of Object.keys(d)) if (!known.has(k)) out.add(k);
  return [...out].sort();
}
export const chainHash = (prev: string, row: string) => sha256(prev + row);

/** The columns a format names that the table no longer has, judged from the rows read with select * (none when no row is read). */
function goneColumns(format: string, decisions: DecisionRow[], formats: Readonly<Record<string, readonly string[]>>): string[] {
  if (!decisions.length || !Object.hasOwn(formats, format)) return [];
  const present = new Set(Object.keys(decisions[0]));
  return formats[format].filter((c) => !present.has(c));
}

/** Recompute the journal against the decision rows. `pending`: the decisions not journaled yet, in decision order. `unverifiable`:
 *  per format whose columns are not all in the table, the entries whose row hash cannot be recomputed (their chain still is). */
export function checkJournal(entries: JournalEntry[], decisions: DecisionRow[], formats: Readonly<Record<string, readonly string[]>> = FORMATS):
  { breaks: JournalBreak[]; pending: DecisionRow[]; unverifiable: Unverifiable[] } {
  const byId = new Map(decisions.map((d) => [d.id, d]));
  const breaks: JournalBreak[] = [];
  const unverifiable = new Map<string, Unverifiable>();
  let prev = GENESIS;
  [...entries].sort((a, b) => a.seq - b.seq).forEach((e, i) => {
    const at = { seq: Number(e.seq), decision_id: e.decision_id };
    if (Number(e.seq) !== i + 1) breaks.push({ kind: "seq_gap", ...at });
    if (e.prev_sha256 !== prev) breaks.push({ kind: "prev_mismatch", ...at });
    if (e.chain_sha256 !== chainHash(e.prev_sha256, e.row_sha256)) breaks.push({ kind: "chain_mismatch", ...at });
    const d = byId.get(e.decision_id);
    const gone = goneColumns(e.format, decisions, formats);
    if (!Object.hasOwn(formats, e.format)) breaks.push({ kind: "format_unknown", ...at });
    else if (!d) breaks.push({ kind: "row_missing", ...at });
    else if (gone.length) {
      const u = unverifiable.get(e.format) ?? { format: e.format, missing_columns: gone, entries: 0, first_seq: Number(e.seq) };
      u.entries++; unverifiable.set(e.format, u);
    } else if (decisionHash(d, e.format, formats) !== e.row_sha256) breaks.push({ kind: "row_changed", ...at });
    prev = e.chain_sha256;
  });
  const journaled = new Set(entries.map((e) => e.decision_id));
  const pending = decisions.filter((d) => !journaled.has(d.id))
    .sort((a, b) => canonicalTime(a.decided_at).localeCompare(canonicalTime(b.decided_at)) || a.id.localeCompare(b.id));
  return { breaks, pending, unverifiable: [...unverifiable.values()] };
}

/** The new entries continuing the chain after `last` (null: from the genesis hash). */
export function extendJournal(last: JournalEntry | null, pending: DecisionRow[]): JournalEntry[] {
  let seq = last ? Number(last.seq) : 0; let prev = last?.chain_sha256 ?? GENESIS;
  return pending.map((d) => {
    const row = decisionHash(d, CURRENT_FORMAT); const chain = chainHash(prev, row);
    const e = { seq: ++seq, decision_id: d.id, format: CURRENT_FORMAT, row_sha256: row, prev_sha256: prev, chain_sha256: chain };
    prev = chain; return e;
  });
}

/** The breaks against the newest stored head: the chain must still reach its seq with the same chain hash there. */
export function anchorBreaks(entries: JournalEntry[], stored: StoredHead | null): JournalBreak[] {
  if (!stored || stored.seq === 0) return [];
  const e = entries.find((x) => Number(x.seq) === stored.seq);
  if (!e) return [{ kind: "head_truncated", seq: stored.seq, decision_id: null }];
  return e.chain_sha256 === stored.chain_sha256 ? [] : [{ kind: "head_changed", seq: stored.seq, decision_id: e.decision_id }];
}

export const HEADS_PREFIX = "journal/heads/";
/** The database the heads belong to: SHA-256 of the Supabase project's host (its project ref; a branch or another project is
 *  another host), first 16 hex characters. Heads of another database, written with the same Blob token (a preview, a local run),
 *  live under another prefix and are never the reference. */
export function headIdentity(supabaseUrl: string | undefined): string {
  if (!supabaseUrl) throw new Error("journal: NEXT_PUBLIC_SUPABASE_URL is not set; the stored heads cannot be tied to a database");
  return sha256(`supabase:${new URL(supabaseUrl).host.toLowerCase()}`).slice(0, 16);
}
type HeadFile = StoredHead & { identity: string };
const isHead = (h: unknown, identity: string): h is HeadFile => {
  const x = h as HeadFile | null;
  return !!x && x.identity === identity && Number.isInteger(x.seq) && x.seq >= 0 && /^[0-9a-f]{64}$/.test(x.chain_sha256) && typeof x.at === "string";
};
/** The better reference: the higher seq; at the same seq, the later run. */
const better = (a: StoredHead, b: StoredHead | null) => !b || a.seq > b.seq || (a.seq === b.seq && a.at > b.at);

/** The heads in the Blob store (the mirror's private store and token) under journal/heads/<identity>/: one file per clean run,
 *  <run time>.json, never overwritten, carrying the identity; and latest.json, a pointer to the best head (rewritten only when a
 *  head at least as good is recorded). The reference is the head with the highest seq (ties: the latest), never the newest name:
 *  latest() reads the pointer and the head file it names, and lists every head only when the pointer is missing or disagrees. */
export function blobHeadStore(blob: MirrorStore, identity: string): HeadStore {
  const dir = `${HEADS_PREFIX}${identity}/`; const pointer = `${dir}latest.json`;
  const fileOf = (at: string) => `${dir}${at.replace(/[:.]/g, "-")}.json`;
  const readJson = async (path: string): Promise<unknown> => {
    const bytes = await blob.read(path);
    if (!bytes) return null;
    try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { return null; }
  };
  const bare = (h: HeadFile): StoredHead => ({ seq: h.seq, chain_sha256: h.chain_sha256, at: h.at });
  const listed = async (): Promise<StoredHead | null> => {
    let best: StoredHead | null = null;
    for await (const e of blob.list(dir)) {
      if (e.path === pointer) continue;
      const h = await readJson(e.path);
      if (isHead(h, identity) && e.path === fileOf(h.at) && better(h, best)) best = bare(h);
    }
    return best;
  };
  const latest = async (): Promise<StoredHead | null> => {
    const p = await readJson(pointer);
    if (isHead(p, identity)) {
      const f = await readJson(fileOf(p.at));
      if (isHead(f, identity) && f.seq === p.seq && f.chain_sha256 === p.chain_sha256) return bare(f);
    }
    return listed();
  };
  const encode = (h: HeadFile) => new TextEncoder().encode(JSON.stringify(h) + "\n");
  return {
    latest,
    record: async (h) => {
      const file: HeadFile = { identity, seq: h.seq, chain_sha256: h.chain_sha256, at: h.at };
      await blob.write(fileOf(h.at), encode(file), "application/json", false);
      const current = await latest();
      if (better(h, current) || (current && current.seq === h.seq && current.at === h.at)) await blob.write(pointer, encode(file), "application/json", true);
    },
  };
}

/** The nightly job: check (against the newest stored head too, when a head store is configured), alert on any break, on a column
 *  no format covers, or on a run that cannot complete; otherwise append, store the new head and send the heartbeat. */
export async function runJournalCheck(store: JournalStore, notifier: Notifier, now: () => Date = () => new Date(), heads: HeadStore | null = null): Promise<JournalResult> {
  const alert = (summary: string, details: Record<string, unknown>, severity: Alert["severity"] = "critical"): Alert => ({ source: "journal-check", severity, summary, details, at: now().toISOString() });
  let result: JournalResult;
  try {
    const previous = heads ? await heads.latest() : null;
    const entries = await store.entries(); const decisions = await store.decisions();   // journal first: a later decision is pending, never missing
    const checked = checkJournal(entries, decisions);
    const currentGone = goneColumns(CURRENT_FORMAT, decisions, FORMATS);
    const breaks = [...checked.breaks, ...anchorBreaks(entries, previous)];
    const pending = checked.pending;
    const unknown = unknownColumns(decisions);
    const last = entries.reduce<JournalEntry | null>((m, e) => (!m || Number(e.seq) > Number(m.seq) ? e : m), null);
    const headOf = (e: JournalEntry | null): JournalHead | null => (e ? { seq: Number(e.seq), chain_sha256: e.chain_sha256 } : null);
    const canAppend = breaks.length === 0 && unknown.length === 0 && currentGone.length === 0;   // the current format matches the table
    result = { ok: canAppend && checked.unverifiable.length === 0, checked: entries.length, appended: 0, pending: pending.length, breaks, head: headOf(last),
      previous_head: previous, ...(unknown.length ? { unknown_columns: unknown } : {}), ...(checked.unverifiable.length ? { unverifiable: checked.unverifiable } : {}) };
    if (canAppend && pending.length > 0) {
      if (await store.maintenanceOpen()) result.skipped = "maintenance";
      else {
        const added = extendJournal(last, pending);
        await store.append(added);
        result.appended = pending.length; result.pending = 0; result.head = headOf(added[added.length - 1]);
      }
    }
    if (breaks.length === 0 && heads) await heads.record({ ...(result.head ?? { seq: 0, chain_sha256: GENESIS }), at: now().toISOString() });
  } catch (e) {
    await notifier.notify(alert("the journal hash check could not run", { error: (e as Error)?.message ?? String(e) }));
    throw e;
  }
  if (result.breaks.length) await notifier.notify(alert(`${result.breaks.length} break${result.breaks.length === 1 ? "" : "s"} in the decision journal`, { breaks: result.breaks, checked: result.checked }));
  if (result.unknown_columns) {
    await notifier.notify(alert(`decisions has column${result.unknown_columns.length === 1 ? "" : "s"} ${result.unknown_columns.join(", ")} that no journal format covers: nothing is appended until src/ops/journal.ts adds a format (runbook section 3)`,
      { unknown_columns: result.unknown_columns, format: CURRENT_FORMAT, pending: result.pending, checked: result.checked }));
  }
  for (const u of result.unverifiable ?? []) {
    await notifier.notify(alert(`format ${u.format} needs column${u.missing_columns.length === 1 ? "" : "s"} ${u.missing_columns.join(", ")}, which ${u.missing_columns.length === 1 ? "is" : "are"} gone: ${u.entries} journal entr${u.entries === 1 ? "y" : "ies"} from seq ${u.first_seq} cannot be verified (runbook section 3)`,
      { ...u, appended: result.appended }));
  }
  if (result.ok) {
    // the heartbeat: the head, and what it was checked against. A notifier failure fails the run (500), as for an alert.
    const { seq, chain_sha256 } = result.head ?? { seq: 0, chain_sha256: GENESIS };
    const p = result.previous_head;
    const anchor = !heads ? "no external head store (BLOB_READ_WRITE_TOKEN unset): compare with the previous heartbeat by hand (runbook section 1)"
      : p ? `passes through the stored head seq ${p.seq} of ${p.at}` : "first stored head";
    await notifier.notify(alert(`heartbeat: journal verified, head seq ${seq}; ${anchor}`, { head_seq: seq, head_chain_sha256: chain_sha256, checked: result.checked,
      appended: result.appended, pending: result.pending, ...(result.skipped ? { skipped: result.skipped } : {}), anchor: heads ? "blob" : "none",
      ...(heads ? { previous_head: p } : {}) }, "info"));
  }
  return result;
}
