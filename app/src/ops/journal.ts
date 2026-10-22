// Nightly decision-journal hash check (T-PLAN02-08; plan section 3.2; DEC-011; architecture section 2; migration 0090).
// Each decision row (Gate 1 and Gate 2 verdicts) is hashed over a canonical form; the journal chains those hashes in decision
// order (decided_at, id) from the genesis hash. The check recomputes, for every journal entry: its position (seq 1, 2, ...), its
// link to the previous entry, its own chain hash, and the decision row's current hash. Any difference is a break: the operators
// are alerted and the chain is not extended past it, so the break stays visible until an incident record settles it (runbook
// section 3). Without a break, the decisions not yet journaled are appended; while recovery is in progress (maintenance
// window, DEC-126) nothing is appended. Every clean run then sends an info heartbeat through the same notifier carrying the
// chain head (seq, chain hash): the head is recorded outside the database (function log, alert channel), where the operator
// compares it night to night (runbook section 1). That comparison is what detects a truncated or recomputed chain: the hashes
// live in the same database as the decisions, so whoever can bypass both immutability triggers can rewrite the tail
// consistently, and a decision not journaled yet is indistinguishable here from one whose entry was removed.
import { createHash } from "node:crypto";
import type { Alert, Notifier } from "./alerts";

/** Every column of `decisions` (0039 and later), all hashed. tests/journal.test.ts compares this list with the table's columns
 *  (information_schema), so a migration adding a column fails the suite until the hash covers it. */
export const DECISION_COLUMNS = ["actor_id", "decided_at", "gate", "generated_scope", "id", "override_id", "package_id", "project_id",
  "rationale", "request_id", "revision_id", "subject_sha256", "submission_id", "verdict"] as const;
/** The whole decision row, as `select *` returns it (generated_scope is jsonb, parsed). */
export type DecisionRow = { id: string; project_id: string; package_id: string; revision_id: string; gate: number; verdict: string;
  subject_sha256: string; actor_id: string; decided_at: string; request_id: string; override_id: string | null; submission_id: string | null;
  generated_scope: unknown; rationale: string | null };
export type JournalEntry = { seq: number; decision_id: string; row_sha256: string; prev_sha256: string; chain_sha256: string };
export type JournalBreak = { kind: "seq_gap" | "prev_mismatch" | "chain_mismatch" | "row_missing" | "row_changed"; seq: number; decision_id: string };
/** What the job reads and writes, as the service role (journalStore.ts over supabase-js; PGlite in the tests). */
export interface JournalStore {
  decisions(): Promise<DecisionRow[]>;
  entries(): Promise<JournalEntry[]>;
  maintenanceOpen(): Promise<boolean>;
  append(entries: JournalEntry[]): Promise<void>;
}
/** The chain head after the run: the last entry's position and chain hash (null: nothing journaled). */
export type JournalHead = { seq: number; chain_sha256: string };
export type JournalResult = { ok: boolean; checked: number; appended: number; pending: number; breaks: JournalBreak[]; head: JournalHead | null; skipped?: "maintenance" };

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

/** SHA-256 of the decision row's canonical form: the whole row as canonical JSON (keys sorted, decided_at in canonicalTime's
 *  form, gate as a number) under the format tag cyberos/decision/v2, the only format (v1 hashed 10 of the 14 columns and
 *  journaled nothing deployed). A row carrying any other set of columns than DECISION_COLUMNS is refused, never hashed in part:
 *  the run then fails and alerts. */
export function decisionHash(d: DecisionRow): string {
  const keys = Object.keys(d).filter((k) => (d as Record<string, unknown>)[k] !== undefined).sort();
  if (keys.join() !== DECISION_COLUMNS.join()) throw new Error(`journal: the decision row's columns [${keys.join(", ")}] are not the hashed columns [${DECISION_COLUMNS.join(", ")}]`);
  return sha256(JSON.stringify(canonical(["cyberos/decision/v2", { ...d, gate: Number(d.gate), decided_at: canonicalTime(d.decided_at) }])));
}
export const chainHash = (prev: string, row: string) => sha256(prev + row);

/** Recompute the journal against the decision rows. `pending`: the decisions not journaled yet, in decision order. */
export function checkJournal(entries: JournalEntry[], decisions: DecisionRow[]): { breaks: JournalBreak[]; pending: DecisionRow[] } {
  const byId = new Map(decisions.map((d) => [d.id, d]));
  const breaks: JournalBreak[] = [];
  let prev = GENESIS;
  [...entries].sort((a, b) => a.seq - b.seq).forEach((e, i) => {
    const at = { seq: Number(e.seq), decision_id: e.decision_id };
    if (Number(e.seq) !== i + 1) breaks.push({ kind: "seq_gap", ...at });
    if (e.prev_sha256 !== prev) breaks.push({ kind: "prev_mismatch", ...at });
    if (e.chain_sha256 !== chainHash(e.prev_sha256, e.row_sha256)) breaks.push({ kind: "chain_mismatch", ...at });
    const d = byId.get(e.decision_id);
    if (!d) breaks.push({ kind: "row_missing", ...at });
    else if (decisionHash(d) !== e.row_sha256) breaks.push({ kind: "row_changed", ...at });
    prev = e.chain_sha256;
  });
  const journaled = new Set(entries.map((e) => e.decision_id));
  const pending = decisions.filter((d) => !journaled.has(d.id))
    .sort((a, b) => canonicalTime(a.decided_at).localeCompare(canonicalTime(b.decided_at)) || a.id.localeCompare(b.id));
  return { breaks, pending };
}

/** The new entries continuing the chain after `last` (null: from the genesis hash). */
export function extendJournal(last: JournalEntry | null, pending: DecisionRow[]): JournalEntry[] {
  let seq = last ? Number(last.seq) : 0; let prev = last?.chain_sha256 ?? GENESIS;
  return pending.map((d) => {
    const row = decisionHash(d); const chain = chainHash(prev, row);
    const e = { seq: ++seq, decision_id: d.id, row_sha256: row, prev_sha256: prev, chain_sha256: chain };
    prev = chain; return e;
  });
}

/** The nightly job: check, alert on any break (or on a run that cannot complete), then append; a clean run sends its heartbeat. */
export async function runJournalCheck(store: JournalStore, notifier: Notifier, now: () => Date = () => new Date()): Promise<JournalResult> {
  const alert = (summary: string, details: Record<string, unknown>, severity: Alert["severity"] = "critical"): Alert => ({ source: "journal-check", severity, summary, details, at: now().toISOString() });
  let result: JournalResult;
  try {
    const entries = await store.entries(); const decisions = await store.decisions();   // journal first: a later decision is pending, never missing
    const { breaks, pending } = checkJournal(entries, decisions);
    const last = entries.reduce<JournalEntry | null>((m, e) => (!m || Number(e.seq) > Number(m.seq) ? e : m), null);
    const headOf = (e: JournalEntry | null): JournalHead | null => (e ? { seq: Number(e.seq), chain_sha256: e.chain_sha256 } : null);
    result = { ok: breaks.length === 0, checked: entries.length, appended: 0, pending: pending.length, breaks, head: headOf(last) };
    if (breaks.length === 0 && pending.length > 0) {
      if (await store.maintenanceOpen()) result.skipped = "maintenance";
      else {
        const added = extendJournal(last, pending);
        await store.append(added);
        result.appended = pending.length; result.pending = 0; result.head = headOf(added[added.length - 1]);
      }
    }
  } catch (e) {
    await notifier.notify(alert("the journal hash check could not run", { error: (e as Error)?.message ?? String(e) }));
    throw e;
  }
  if (!result.ok) await notifier.notify(alert(`${result.breaks.length} break${result.breaks.length === 1 ? "" : "s"} in the decision journal`, { breaks: result.breaks, checked: result.checked }));
  else {
    // the heartbeat: the head as the operator compares it with the previous night's (a lower seq, or another hash at a seq
    // already announced, is a break; no heartbeat by morning is an alert). A notifier failure fails the run (500), as for an alert.
    const { seq, chain_sha256 } = result.head ?? { seq: 0, chain_sha256: GENESIS };
    await notifier.notify(alert(`heartbeat: journal verified, head seq ${seq}`, { head_seq: seq, head_chain_sha256: chain_sha256, checked: result.checked,
      appended: result.appended, pending: result.pending, ...(result.skipped ? { skipped: result.skipped } : {}) }, "info"));
  }
  return result;
}
