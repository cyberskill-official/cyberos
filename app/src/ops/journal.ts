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
// clean run stores its head in the Blob store (journal/heads/<identity>/<seq>-<time>.json, never overwritten; HeadStore) and
// the next run checks that the chain still passes through the stored head with the highest seq. A rewrite then needs the Blob
// token as well. No stored head while the journal is not empty (a new identity, an emptied directory) is a critical "anchor
// restarted" alert. Without the Blob token configured there is no stored head and the heartbeat says so (the operator compares
// heartbeats by hand).
// Each entry records its hash format (FORMATS): it is verified under that format's columns, so a column added to decisions
// later never turns existing entries into breaks; a column no format knows blocks appending only, with one critical alert. A
// column a format names that the table no longer has (dropped or renamed) makes that format's entries unverifiable: they are
// reported once per run (one critical alert per format), every other check still runs, and appending continues only while
// the current format matches the table. id and decided_at are the journal's key columns (rows are matched by id and ordered by
// decided_at, id): if either is gone the run checks only the chain's own links and the stored head (PR #351 review L-12), stores
// no head and sends one critical alert asking to restore it (and the break alert for any break found).
// Heads are stored per database (headIdentity) and the reference is the highest seq.
// A break is settled by a new anchor (revision v0.35, DEC-540 Q1; migration 0221; runbook section 3): one journal entry of the
// format cyberos/anchor/v1 that names the incident record and the entry from which the chain starts again. Only
// settle_journal_break writes it, and only the database owner can run that function; a trigger refuses an anchor that another role
// writes (revision v0.37, DEC-548; T-PLAN02-10). The check verifies each part of the chain: from the genesis hash up to the entry
// from_seq of the oldest anchor, from each anchor up to the entry from_seq of the next anchor, and from the newest anchor to the
// last entry. An entry between from_seq and its anchor is settled: its chain is not verified, and it is not counted as checked.
// Each entry before the newest anchor is still compared with its decision. A difference is a warning on each run, not a break.
// Every anchor is listed in the result. A stored head written before the newest anchor is not the reference. (A restore from a
// logical export leaves the stored heads ahead of the journal. The anchor settles that too.) When entries follow the newest
// anchor and no head is stored since it, the alert "anchor restarted" is sent, as when there is no anchor.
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
  "cyberos/decision/v3": ["actor_id", "decided_at", "gate", "generated_scope", "id", "override_id", "package_id", "project_id",
    "rationale", "request_id", "revision_id", "subject_sha256", "submission_id", "team_label", "verdict"],   // 0125: v2 plus team_label
  "cyberos/decision/v4": ["actor_id", "decided_at", "gate", "generated_scope", "holder_id", "id", "override_id", "package_id", "project_id",
    "rationale", "request_id", "revision_id", "subject_sha256", "submission_id", "team_label", "verdict"],   // 0185: v3 plus holder_id (D-083)
};
export const CURRENT_FORMAT = "cyberos/decision/v4";
export const DECISION_COLUMNS = FORMATS[CURRENT_FORMAT];
/** The whole decision row, as `select *` returns it (generated_scope is jsonb, parsed). */
export type DecisionRow = { id: string; project_id: string; package_id: string; revision_id: string; gate: number; verdict: string;
  subject_sha256: string; actor_id: string; decided_at: string; request_id: string; override_id: string | null; submission_id: string | null;
  generated_scope: unknown; rationale: string | null; team_label?: unknown; holder_id?: string | null };
/** An entry of the journal: a decision entry (decision_id, under a decision format), or an anchor (ANCHOR_FORMAT, no decision,
 *  incident_ref and from_seq; 0221). recorded_at is read for the anchors only. */
export type JournalEntry = { seq: number; decision_id: string | null; format: string; row_sha256: string; prev_sha256: string; chain_sha256: string;
  incident_ref?: string | null; from_seq?: number | null; recorded_at?: string };
/** An anchor as the check lists it: its seq, the incident record it names, the entry from which the chain starts again, and when it was written. */
export type JournalAnchor = { seq: number; incident_ref: string; from_seq: number; recorded_at: string | null };
/** head_truncated: the journal ends before the seq of the stored head with the highest seq; head_changed: the entry at that seq has another chain
 *  hash (decision_id null when there is no entry at the seq). */
/** The columns the journal itself relies on: rows are matched by id and ordered by (decided_at, id). They may never be renamed
 *  or dropped (0090; runbook section 3); without them the run stops with one alert. */
export const KEY_COLUMNS = ["decided_at", "id"] as const;   // in ORDER BY order
export type JournalBreak = { kind: "seq_gap" | "prev_mismatch" | "chain_mismatch" | "row_missing" | "row_changed" | "format_unknown" | "head_truncated" | "head_changed";
  seq: number; decision_id: string | null };
/** What the job reads and writes, as the service role (journalStore.ts over supabase-js; PGlite in the tests). */
export interface JournalStore {
  /** The columns of decisions as one row shows them (none when the table is empty); read before decisions(). */
  decisionColumns(): Promise<string[]>;
  /** Every decision row, whole, ordered by the key columns present. */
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
/** latest(since): with since, only the heads stored at or after that time (an ISO time) count. */
export interface HeadStore { latest(since?: string): Promise<StoredHead | null>; record(head: StoredHead): Promise<void>; where?: string }
/** Entries that cannot be verified because their format names columns the table no longer has (dropped or renamed). */
export type Unverifiable = { format: string; missing_columns: string[]; entries: number; first_seq: number };
/** previous_head: the stored head with the highest seq, which the chain was checked against (null: none stored, or no head
 *  store). unknown_columns: columns of decisions that CURRENT_FORMAT does not name (appending is blocked until a format covers
 *  them). key_columns_gone: KEY_COLUMNS missing from decisions (only the chain and the stored head were checked).
 *  anchor_restarted: no stored head while the journal was not empty, or no head stored since the newest anchor while entries follow it.
 *  checked: the entries whose chain was verified. settled: the entries between from_seq and its anchor, whose chain is not verified
 *  (0221). warnings: the entries before the newest anchor that differ from their decision (T-PLAN02-10). */
export type JournalResult = { ok: boolean; checked: number; appended: number; pending: number; breaks: JournalBreak[]; head: JournalHead | null;
  previous_head: StoredHead | null; unknown_columns?: string[]; unverifiable?: Unverifiable[]; key_columns_gone?: string[]; anchor_restarted?: boolean;
  skipped?: "maintenance"; anchors?: JournalAnchor[]; settled?: number; warnings?: JournalBreak[] };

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
/** The format of an anchor entry, and its row hash: the format, the incident reference and from_seq, one per line, as
 *  settle_journal_break computes it (0221). */
export const ANCHOR_FORMAT = "cyberos/anchor/v1";
export const anchorHash = (incidentRef: string, fromSeq: number) => sha256(`${ANCHOR_FORMAT}\n${incidentRef}\n${fromSeq}`);
const isAnchor = (e: JournalEntry) => e.format === ANCHOR_FORMAT;
/** Every anchor of the journal, oldest first. */
export function journalAnchors(entries: JournalEntry[]): JournalAnchor[] {
  return [...entries].filter(isAnchor).sort((a, b) => Number(a.seq) - Number(b.seq))
    .map((e) => ({ seq: Number(e.seq), incident_ref: String(e.incident_ref), from_seq: Number(e.from_seq), recorded_at: e.recorded_at ?? null }));
}

/** The columns a format names that the table no longer has, judged from the rows read with select * (none when no row is read). */
function goneColumns(format: string, decisions: DecisionRow[], formats: Readonly<Record<string, readonly string[]>>): string[] {
  if (!decisions.length || !Object.hasOwn(formats, format)) return [];
  const present = new Set(Object.keys(decisions[0]));
  return formats[format].filter((c) => !present.has(c));
}

/** Recompute the journal against the decision rows. `pending`: the decisions not journaled yet, in decision order. `unverifiable`:
 *  per format whose columns are not all in the table, the entries whose row hash cannot be recomputed (their chain still is).
 *  `warnings`: the entries before the newest anchor that differ from their decision. `verified`: the entries whose chain was verified. */
export function checkJournal(entries: JournalEntry[], decisions: DecisionRow[], formats: Readonly<Record<string, readonly string[]>> = FORMATS):
  { breaks: JournalBreak[]; warnings: JournalBreak[]; pending: DecisionRow[]; unverifiable: Unverifiable[]; verified: number } {
  const byId = new Map(decisions.map((d) => [d.id, d]));
  const breaks: JournalBreak[] = [];
  const warnings: JournalBreak[] = [];
  const unverifiable = new Map<string, Unverifiable>();
  const sorted = [...entries].sort((a, b) => a.seq - b.seq);
  const anchors = sorted.filter(isAnchor);
  const newest = anchors.length ? Number(anchors.at(-1)!.seq) : 0;
  const compare = (e: JournalEntry) => {
    const at = { seq: Number(e.seq), decision_id: e.decision_id };
    const settled = at.seq < newest;
    const out = settled ? warnings : breaks;   // a settled entry that differs from its decision stays visible, and stops nothing
    if (isAnchor(e) || e.decision_id === null) { out.push({ kind: "format_unknown", ...at }); return; }
    const d = byId.get(e.decision_id);
    const gone = goneColumns(e.format, decisions, formats);
    if (!Object.hasOwn(formats, e.format)) out.push({ kind: "format_unknown", ...at });
    else if (!d) out.push({ kind: "row_missing", ...at });
    else if (gone.length) {
      if (settled) return;   // the anchor ends the alert for a column that is gone (runbook section 3, "Journal formats")
      const u = unverifiable.get(e.format) ?? { format: e.format, missing_columns: gone, entries: 0, first_seq: at.seq };
      u.entries++; unverifiable.set(e.format, u);
    } else if (decisionHash(d, e.format, formats) !== e.row_sha256) out.push({ kind: "row_changed", ...at });
  };
  // each part of the chain: from the genesis hash, or from an anchor, up to the entry from which the next anchor starts it again
  // (T-PLAN02-10; plan row "Detection and operators"). The newest part ends at the last entry.
  let verified = 0;
  [null, ...anchors].forEach((start, p) => {
    const first = start ? Number(start.seq) : 0;
    const end = p < anchors.length ? Number(anchors[p].from_seq) : Infinity;
    if (first > end) return;   // the next anchor starts the chain again before this one: this part is empty
    let prev = GENESIS;
    if (start) {
      // the anchor: its link is the stored chain hash of the entry from which the chain starts again, and its row hash is anchorHash
      const at = { seq: first, decision_id: start.decision_id };
      const base = Number(start.from_seq) === 0 ? GENESIS : sorted.find((x) => Number(x.seq) === Number(start.from_seq))?.chain_sha256;
      if (start.prev_sha256 !== base) breaks.push({ kind: "prev_mismatch", ...at });
      if (start.chain_sha256 !== chainHash(start.prev_sha256, start.row_sha256)) breaks.push({ kind: "chain_mismatch", ...at });
      if (start.row_sha256 !== anchorHash(String(start.incident_ref), Number(start.from_seq))) breaks.push({ kind: "row_changed", ...at });
      prev = start.chain_sha256; verified++;
    }
    sorted.filter((e) => Number(e.seq) > first && Number(e.seq) <= end).forEach((e, i) => {
      const at = { seq: Number(e.seq), decision_id: e.decision_id };
      if (at.seq !== first + i + 1) breaks.push({ kind: "seq_gap", ...at });
      if (e.prev_sha256 !== prev) breaks.push({ kind: "prev_mismatch", ...at });
      if (e.chain_sha256 !== chainHash(e.prev_sha256, e.row_sha256)) breaks.push({ kind: "chain_mismatch", ...at });
      if (at.seq > newest) compare(e);
      prev = e.chain_sha256; verified++;
    });
  });
  for (const e of sorted) if (Number(e.seq) < newest && !isAnchor(e)) compare(e);
  const journaled = new Set(entries.flatMap((e) => (e.decision_id === null ? [] : [e.decision_id])));
  const pending = decisions.filter((d) => !journaled.has(d.id))
    .sort((a, b) => canonicalTime(a.decided_at).localeCompare(canonicalTime(b.decided_at)) || a.id.localeCompare(b.id));
  return { breaks, warnings, pending, unverifiable: [...unverifiable.values()], verified };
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

/** The breaks against the stored head with the highest seq: the chain must still reach its seq with the same chain hash there. */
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

/** The heads in the Blob store (the mirror's private store and token) under journal/heads/<identity>/: one file per clean run,
 *  <seq, 12 digits>-<run time>.json, never overwritten, carrying the identity. The reference is the head with the highest seq
 *  (ties: the latest run), taken from a name-only listing: the names sort by seq, then time, so only the chosen head's body is
 *  read (and checked: identity, seq and time must match its name; a file that does not is skipped). No pointer file is trusted:
 *  a head whose companion write was lost still counts. */
export function blobHeadStore(blob: MirrorStore, identity: string): HeadStore {
  const dir = `${HEADS_PREFIX}${identity}/`;
  const fileOf = (seq: number, at: string) => `${dir}${String(seq).padStart(12, "0")}-${at.replace(/[:.]/g, "-")}.json`;
  const NAME = /^\d{12}-[0-9TZ-]+\.json$/;
  const readJson = async (path: string): Promise<unknown> => {
    const bytes = await blob.read(path);
    if (!bytes) return null;
    try { return JSON.parse(new TextDecoder().decode(bytes)); } catch { return null; }
  };
  return {
    where: dir,
    latest: async (since?: string) => {
      const names: string[] = [];
      // a name carries its run time in the form fileOf writes it, which sorts as the time does
      const after = since === undefined ? null : new Date(Date.parse(since)).toISOString().replace(/[:.]/g, "-");
      for await (const e of blob.list(dir)) {
        const name = e.path.slice(dir.length);
        if (NAME.test(name) && (after === null || name.slice(13, -5) >= after)) names.push(e.path);
      }
      for (const path of names.sort().reverse()) {
        const h = await readJson(path);
        if (isHead(h, identity) && fileOf(h.seq, h.at) === path && (since === undefined || Date.parse(h.at) >= Date.parse(since))) return { seq: h.seq, chain_sha256: h.chain_sha256, at: h.at };
      }
      return null;
    },
    record: async (h) => {
      // a 13-digit name would never match NAME and never be the reference (PR #351 review 6345669940 N-12)
      if (!(h.seq < 1e12)) throw new Error(`journal: head seq ${h.seq} does not fit the 12-digit head file name`);
      await blob.write(fileOf(h.seq, h.at), new TextEncoder().encode(JSON.stringify({ identity, seq: h.seq, chain_sha256: h.chain_sha256, at: h.at }) + "\n"),
        "application/json", false);
    },
  };
}

/** The nightly job: check (against the stored head with the highest seq too, when a head store is configured), alert on any
 *  break, on a key column gone, on a column no format covers or a format's column gone, on an anchor restarted, or on a run that
 *  cannot complete; otherwise append, store the new head and send the heartbeat. */
export async function runJournalCheck(store: JournalStore, notifier: Notifier, now: () => Date = () => new Date(), heads: HeadStore | null = null): Promise<JournalResult> {
  const alert = (summary: string, details: Record<string, unknown>, severity: Alert["severity"] = "critical"): Alert => ({ source: "journal-check", severity, summary, details, at: now().toISOString() });
  const headDetails = (h: JournalHead | null) => ({ head_seq: h?.seq ?? 0, head_chain_sha256: h?.chain_sha256 ?? GENESIS });
  const notifyBreaks = async (r: JournalResult) => {
    if (r.breaks.length) await notifier.notify(alert(`${r.breaks.length} break${r.breaks.length === 1 ? "" : "s"} in the decision journal`, { breaks: r.breaks, checked: r.checked }));
  };
  const keyColumnsGone = async (gone: string[], r: JournalResult): Promise<JournalResult> => {
    const many = gone.length > 1;
    await notifier.notify(alert(`key column${many ? "s" : ""} ${gone.join(", ")} of decisions ${many ? "are" : "is"} gone; the decision rows cannot be checked; restore it (runbook section 3)`,
      { key_columns_gone: gone, ...headDetails(r.head), previous_head: r.previous_head, checked: r.checked }));
    await notifyBreaks(r);
    return r;
  };
  let result: JournalResult; let restartedAt: number;
  try {
    const entries = await store.entries();   // journal first: a later decision is pending, never missing
    // the newest anchor settles what came before it (0221): a head stored before it is not the reference. No head stored since
    // it is no "anchor restarted" only while the anchor is the last entry. When entries follow it, the heads are lost or the
    // identity is new, as with no anchor (review 1b M-3).
    const anchors = journalAnchors(entries);
    const newest = anchors.at(-1);
    const since = newest?.recorded_at ? canonicalTime(newest.recorded_at) : undefined;
    const previous = heads ? await heads.latest(since) : null;
    const last = entries.reduce<JournalEntry | null>((m, e) => (!m || Number(e.seq) > Number(m.seq) ? e : m), null);
    const headOf = (e: JournalEntry | null): JournalHead | null => (e ? { seq: Number(e.seq), chain_sha256: e.chain_sha256 } : null);
    const columns = await store.decisionColumns();
    const keyGone = columns.length ? KEY_COLUMNS.filter((k) => !columns.includes(k)) : [];
    // checked 0: no entry was verified on this path (PR #351 review 6345669940 N-10)
    // the checks that read only the journal and the stored head still run (review 6345669940 L-12)
    if (keyGone.length) return await keyColumnsGone(keyGone, { ok: false, checked: 0, appended: 0, pending: 0, head: headOf(last),
      breaks: [...checkJournal(entries, []).breaks.filter((b) => ["seq_gap", "prev_mismatch", "chain_mismatch"].includes(b.kind)), ...anchorBreaks(entries, previous)],
      previous_head: previous, key_columns_gone: keyGone });
    const decisions = await store.decisions();
    const checked = checkJournal(entries, decisions);
    const currentGone = goneColumns(CURRENT_FORMAT, decisions, FORMATS);
    const breaks = [...checked.breaks, ...anchorBreaks(entries, previous)];
    const pending = checked.pending;
    const unknown = unknownColumns(decisions);
    const canAppend = breaks.length === 0 && unknown.length === 0 && currentGone.length === 0;   // the current format matches the table
    // a settled entry is not counted as checked (review 1b L-3)
    const settled = newest ? entries.length - checked.verified : 0;
    result = { ok: canAppend && checked.unverifiable.length === 0, checked: entries.length - settled, appended: 0, pending: pending.length, breaks, head: headOf(last),
      previous_head: previous, ...(unknown.length ? { unknown_columns: unknown } : {}), ...(checked.unverifiable.length ? { unverifiable: checked.unverifiable } : {}),
      ...(heads && !previous && last && (!newest || Number(last.seq) > newest.seq) ? { anchor_restarted: true } : {}),
      ...(anchors.length ? { anchors, settled } : {}), ...(checked.warnings.length ? { warnings: checked.warnings } : {}) };
    restartedAt = last ? Number(last.seq) : 0;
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
  await notifyBreaks(result);
  if (result.warnings) {
    const one = result.warnings.length === 1;
    await notifier.notify(alert(`${result.warnings.length} settled journal entr${one ? "y differs" : "ies differ"} from ${one ? "its" : "their"} decision: seq ${result.warnings.map((w) => w.seq).join(", ")} (runbook section 3)`,
      { warnings: result.warnings, anchors: result.anchors }, "warning"));
  }
  if (result.unknown_columns) {
    await notifier.notify(alert(`decisions has column${result.unknown_columns.length === 1 ? "" : "s"} ${result.unknown_columns.join(", ")} that no journal format covers: nothing is appended until src/ops/journal.ts adds a format (runbook section 3)`,
      { unknown_columns: result.unknown_columns, format: CURRENT_FORMAT, pending: result.pending, checked: result.checked, ...headDetails(result.head) }));
  }
  for (const u of result.unverifiable ?? []) {
    await notifier.notify(alert(`format ${u.format} needs column${u.missing_columns.length === 1 ? "" : "s"} ${u.missing_columns.join(", ")}, which ${u.missing_columns.length === 1 ? "is" : "are"} gone: ${u.entries} journal entr${u.entries === 1 ? "y" : "ies"} from seq ${u.first_seq} cannot be verified (runbook section 3)`,
      { ...u, appended: result.appended, ...headDetails(result.head) }));
  }
  if (result.anchor_restarted) {
    await notifier.notify(alert(`anchor restarted: no stored head for this database while the journal is at seq ${restartedAt}; a truncation before this run cannot be seen (runbook section 1)`,
      { ...headDetails(result.head), checked: result.checked, identity_dir: heads?.where ?? null }));
  }
  if (result.ok) {
    // the heartbeat: the head, and what it was checked against. A notifier failure fails the run (500), as for an alert.
    const { seq, chain_sha256 } = result.head ?? { seq: 0, chain_sha256: GENESIS };
    const p = result.previous_head;
    const anchor = !heads ? "no external head store (BLOB_READ_WRITE_TOKEN unset): compare with the previous heartbeat by hand (runbook section 1)"
      : p ? `passes through the stored head seq ${p.seq} of ${p.at}`
      : result.anchors?.length ? "first stored head since the anchor" : "first stored head";   // review 2 L-1 of batch D2
    const from = result.anchors?.length ? ` with ${result.anchors.length} anchor${result.anchors.length === 1 ? "" : "s"} (${result.settled} settled entr${result.settled === 1 ? "y" : "ies"}, compared with the decisions only)` : "";
    await notifier.notify(alert(`heartbeat: journal verified${from}, head seq ${seq}; ${anchor}`, { head_seq: seq, head_chain_sha256: chain_sha256, checked: result.checked,
      appended: result.appended, pending: result.pending, ...(result.skipped ? { skipped: result.skipped } : {}), anchor: heads ? "blob" : "none",
      ...(result.anchors ? { anchors: result.anchors, settled: result.settled } : {}),
      ...(heads ? { previous_head: p } : {}) }, "info"));
  }
  return result;
}
