// The GOD record read and checked on the server (T-GOD02-06; spec SPEC v0.22 section 26 REQ-GOD-07, REQ-GOD-08; ADR-016 points 5 and 6;
// plan section 6 rows GOD-02 and GOD-03, section 24's mechanism paragraph and state rule clause 2; R-56; revision v0.26.4; migration 0149).
//
// The check in application code (G3, reading 3): the record's rows come from a plain read (readGodRecordRows: every column's text
// form, ordered by seq, through the service role's select on god_record), and app/installer/god-anchor.mjs computes every finding from
// them and the store: each entry's digest, the chain against the anchor, every restore, receipt, backup and copy rule, the anchor and
// the warnings (godCheckInput, checkRecord). The core's nightly job (GET /api/v1/ops/god-check, runGodCheck) calls no database
// function for its answer; it raises the operators' critical alert on a break, naming the first entry that does not match, or when
// the check could not run or could not read the store; a warning when there are warnings; and otherwise a heartbeat with the head.
// The GOD record export and the complete project archive pass the same input to the database's god_record_check, which verifies the
// chain with verify_god_chain and records the check, its warnings included, in their manifests (DEC-248 clause 2: two derivations of
// the record's integrity, on purpose, tested equal).
// The readers: the organization owner and every current holder read the whole record; a project's members read its entries.
import type { SupabaseClient } from "@supabase/supabase-js";
import { finalExportRefusal } from "@/domain/channels";
import { DomainError, fromPostgres } from "@/domain/errors";
import { GOD_RECORD_SELECT, NO_IDENTITY, breakText, checkRecord, databaseInput, godCheckInput, listBackups, recordRows, warningText, type AnchorStore, type CheckInput,
  type CheckResult, type RecordRow, type RetainOptions, type StoredBackup } from "../../installer/god-anchor.mjs";
import type { WaitingAct } from "@/domain/godActs";
import type { Alert, Notifier } from "./alerts";

export type { CheckInput, CheckResult, GodWarning, RestoreWarning } from "../../installer/god-anchor.mjs";
export { breakText } from "../../installer/god-anchor.mjs";

/** This installation's identity in the backup store, from the project reference its configured Supabase URL names: the one function
 *  (god-anchor.mjs) the installer's CLI, upgrade and restore call too (review round 1 of v0.26.4, M2). Every route that reads or writes
 *  the store as this installation's passes it; null when the URL names no project reference: the checks then say so (NO_IDENTITY) and
 *  report no backup, restore or receipt rule, and the 30-minute export records no source_identity. */
export { installationIdentity } from "../../installer/god-anchor.mjs";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

/** One entry as the readers get it (god_entry_json, migration 0149). */
export type GodEntry = {
  seq: number; id: string; entry_kind: string; act_id: string | null; operation: string | null; rule_codes: string[];
  approver_id: string | null; approver: string | null; holder_id: string | null; holder: string | null; holder_kind: "person" | "service" | null;
  granter_id: string | null; granter: string | null; occurred_at: string; subject_kind: string | null; subject_id: string | null;
  subject_sha256: string | null; statement: string | null; statement_sha256: string | null; before_sha256: string | null; content_gone: boolean;
  cites_seq: number | null; carried: unknown; project_id: string | null; prev_sha256: string; entry_sha256: string;
  /** From the server's one chain (god_entry_chain; state audit of T-GOD02-08, L-2): the entry its group starts at, and the subject
   *  this entry names after the corrections before it in the group. */
  root_seq: number; chain_subject_kind: string | null; chain_subject_id: string | null;
};
/** `can_correct`: the reader is the organization owner, who alone records a correction (revision v0.26.8, T-GOD02-09).
 *  `changed_acts`: the proposed acts whose holding changed, for the organization owner, who cancels them; empty for each other
 *  reader (revision v0.44, T-GOD02-10). */
export type GodRecordView = { head: { seq: number; entry_sha256: string }; entries: GodEntry[]; can_correct?: boolean; changed_acts?: WaitingAct[] };
export type GodProjectEntries = { project_id: string; entries: GodEntry[] };

/** The whole record, for the owner and the holders; anyone else 403 `[god:not_god_holder]`. */
export const godRecordView = (db: SupabaseClient, actorId: string) => call<GodRecordView>(db, "god_record_view", { p_actor: actorId });
/** The entries whose subject is in the project, for its members, the owner and the holders; anyone else 404. */
export const godEntriesForProject = (db: SupabaseClient, a: { projectId: string; actorId: string }) =>
  call<GodProjectEntries>(db, "god_entries_for_project", { p_project: a.projectId, p_actor: a.actorId });

/** The record's rows by a plain read (reading 3): every column's text form, ordered by seq, a page at a time by seq (each page the
 *  entries above the last one read, at most READ_PAGE), until a page comes back empty, so a server that caps a page below READ_PAGE
 *  still yields every entry (review round 1 of v0.26.4, L5). A page whose entries do not come in rising seq above the last one read
 *  is a read that did not hold: the check could not run (thrown). The service role's select on god_record (migration 0149). */
export const READ_PAGE = 1000;
export async function readGodRecordRows(db: SupabaseClient): Promise<RecordRow[]> {
  const out: Record<string, unknown>[] = [];
  for (let last: number | null = null; ;) {
    let q = db.from("god_record").select(GOD_RECORD_SELECT).order("seq");
    if (last !== null) q = q.gt("seq", last);
    const { data, error } = await q.limit(READ_PAGE);
    if (error) throw fromPostgres(error);
    const page = (data ?? []) as unknown as Record<string, unknown>[];
    if (!page.length) break;
    for (const row of page) {
      const seq = Number(row.seq);
      if (!Number.isSafeInteger(seq) || (last !== null && seq <= last))
        throw new Error(`the plain read of the GOD record did not hold: entry ${String(row.seq)} came after entry ${last ?? "none"}; the check could not run`);
      last = seq; out.push(row);
    }
  }
  return recordRows(out);
}

/** The backups per identity, kept in memory for a short time for the complete project archive (security review S2): an archive is
 *  not a reading of the whole store each time; its manifest names the backup it used. The GOD record export and the nightly check
 *  read the store afresh. */
const BACKUPS_TTL_MS = 60_000;
const backupsCache = new Map<string, { at: number; value: StoredBackup[] }>();
/** Forgets the cached backups (tests). */
export const resetNewestBackupCache = () => backupsCache.clear();
async function cachedBackups(store: AnchorStore, identity: string, now = Date.now()) {
  const hit = backupsCache.get(identity);
  if (hit && now - hit.at >= 0 && now - hit.at < BACKUPS_TTL_MS) return hit.value;
  const value = await listBackups(store, identity);
  backupsCache.set(identity, { at: now, value });
  return value;
}

/** The check's input computed in application code (god-anchor.mjs godCheckInput) from a plain read of the record and the store:
 *  every restore entry confirmed by its cited manifest and its receipt, every receipt held against the record, every backup of the
 *  installation held against the record and the later backups' copies, the anchor and the warnings (with `cached`, the backups as
 *  read within the last 60 s: the complete archive only; `retain`, the retention's settings when not its defaults). Without a store,
 *  or with one that cannot be read, no backup, restore or receipt rule is reported and the input says so (`store_unreadable`). */
export async function godAnchor(db: SupabaseClient, store: AnchorStore | null, identity: string | null,
  o: { cached?: boolean; nowMs?: number; retain?: RetainOptions; rows?: RecordRow[] } = {}): Promise<CheckInput> {
  const rows = o.rows ?? await readGodRecordRows(db);
  let backups: StoredBackup[] | undefined;
  if (o.cached && store && identity) { try { backups = await cachedBackups(store, identity); } catch { backups = undefined; } }
  return databaseInput(await godCheckInput({ rows, store, identity, nowMs: o.nowMs, retain: o.retain, ...(backups ? { backups } : {}) }));
}

/** The caller's right to the complete project archive, checked before any anchor is read (S2): a non-member, or no such project,
 *  not found (DEC-160); a member who is not the project's current approver forbidden (U-04), as export_project_archive answers. While
 *  the module is not entitled, the organization owner passes for each project (T-ENT01-06; REQ-ENT-05, DEC-593); the database decides. */
export async function requireArchiveRight(db: SupabaseClient, a: { projectId: string; actorId: string }): Promise<void> {
  if (await call<boolean>(db, "is_current_approver", { p_project: a.projectId, p_user: a.actorId })) return;   // a current member too
  if ((await call<boolean>(db, "owner_export_after_end", { p_user: a.actorId })) === true) {
    if (await call<boolean>(db, "final_export_needs_session", { p_project: a.projectId, p_actor: a.actorId })) throw new DomainError("FORBIDDEN", finalExportRefusal());
    return;
  }
  if (!(await call<boolean>(db, "is_current_member", { p_project: a.projectId, p_user: a.actorId }))) throw new DomainError("NOT_FOUND");
  throw new DomainError("FORBIDDEN", "complete archive is exported only by the current approver (U-04)");
}
/** The caller's right to the GOD record export, checked before any anchor is read (S2): the owner and the current holders
 *  (god_reads_record), else `[god:not_god_holder]` as export_god_record answers. */
export async function requireGodRecordExportRight(db: SupabaseClient, actorId: string): Promise<void> {
  if (!(await call<boolean>(db, "god_reads_record", { p_actor: actorId })))
    throw new DomainError("FORBIDDEN", "[god:not_god_holder] Only the organization owner and a current GOD holder export the GOD record.");
}
/** The database's check against that input (the exports' derivation, kept on purpose: DEC-248 clause 2). */
export const godRecordCheck = (db: SupabaseClient, input: CheckInput) => call<CheckResult>(db, "god_record_check", { p: databaseInput(input) });

/** The GOD record export (`god-record`, the core's): its manifest records the check against the anchor. */
export const exportGodRecord = (db: SupabaseClient, a: { actorId: string; anchor: CheckInput }) =>
  call<{ status: "exported"; export_id: string; manifest: Record<string, unknown>; manifest_sha256: string; files: Record<string, unknown> }>(
    db, "export_god_record", { p_actor: a.actorId, p_god_anchor: a.anchor });

/** Where the chain is broken, in words: "at entry N", or "at or before entry N" when the backup's own copy of the record could not
 *  be read, so N is only a bound (review round 3, M2). */
export const breakAt = (r: Pick<CheckResult, "first_bad_seq" | "first_bad_seq_bound">) =>
  r.first_bad_seq_bound !== undefined && r.first_bad_seq_bound !== null ? `at or before entry ${r.first_bad_seq}` : `at entry ${r.first_bad_seq}`;

/** The operators' alert for a break (critical); for warnings an operator must see (warning, never a heartbeat): backups that cannot
 *  be used, a restore below a later backup; else the heartbeat with the head and the anchor (info). The warnings are the check's. */
export function godCheckAlert(r: CheckResult, at: string, storeConfigured: boolean): Alert {
  const warnings = r.warnings ?? [];
  // a check that cannot read the store reports no backup, restore or receipt rule as passed or broken, and is critical (reading 11)
  if (r.store_unreadable) return { source: "god-check", severity: "critical", at,
    summary: `${r.store_unreadable === NO_IDENTITY ? `the GOD record check cannot read the backup store as this installation's (${r.store_unreadable})`
      : `the GOD record check could not read the backup store (${r.store_unreadable})`}, so no backup, restore or receipt rule was checked; `
      + (r.ok ? `the chain itself verifies (head seq ${r.head.seq}) with no anchor` : `the chain is broken ${breakAt(r)} (${breakText(r)})`),
    details: { store_unreadable: r.store_unreadable, head: r.head, ok: r.ok, first_bad_seq: r.first_bad_seq, reason: r.reason } };
  if (!r.ok) return { source: "god-check", severity: "critical", at,
    summary: `the GOD record's chain is broken ${breakAt(r)} (${breakText(r)})`,
    details: { first_bad_seq: r.first_bad_seq, reason: r.reason, head: r.head, anchor: r.anchor, anchor_source: r.anchor_source, backup: r.backup,
      ...(r.first_bad_seq_bound !== undefined ? { first_bad_seq_bound: r.first_bad_seq_bound } : {}),
      ...(r.break_backup ? { break_backup: r.break_backup } : {}), ...(r.break_earlier_backup ? { break_earlier_backup: r.break_earlier_backup } : {}), ...(warnings.length ? { warnings } : {}), ...pre(r) } };
  if (warnings.length) return { source: "god-check", severity: "warning", at,
    summary: `the GOD record's chain holds (head seq ${r.head.seq}), but an operator must check: ${warnings.map((w) => warningText(w, r.anchor)).join("; ")}`,
    details: { head: r.head, anchor: r.anchor, anchor_source: r.anchor_source, backup: r.backup, warnings, ...pre(r) } };
  return { source: "god-check", severity: "info", at,
    summary: `heartbeat: GOD record verified, head seq ${r.head.seq}; ${r.anchor ? `anchor ${r.anchor_source} ${r.backup} seq ${r.anchor.seq}`
      : storeConfigured ? "no backup in the store yet, so the removal of the newest entries is not checked" : "no backup store, so the removal of the newest entries is not checked"}`,
    details: { head: r.head, anchor: r.anchor, anchor_source: r.anchor_source, backup: r.backup, ...pre(r) } };
}
/** The count of backups made before migration 0149, skipped by the check (review round 3, M3), when there are any. */
const pre = (r: CheckResult) => (r.pre_0149_backups ? { pre_0149_backups: r.pre_0149_backups } : {});

/** The nightly check's answer: the check with its warnings, or that it could not run. */
export type GodCheckRun = (CheckResult | { ok: false; could_not_run: string }) & { alerted: boolean; notify_error?: string };

/** The nightly check: the anchor, the database's check, the warnings, the alert. A break, a warning or a check that could not run
 *  (the store or the database failing) answers not clean whatever the notifier does; a notifier's failure is reported in the answer
 *  (and logged by the route's handler through the answer), never hiding the check's result. */
export async function runGodCheck(db: SupabaseClient, notifier: Notifier, o: { store: AnchorStore | null; identity: string | null; now?: () => Date;
  retain?: RetainOptions }): Promise<GodCheckRun> {
  const nowDate = (o.now ?? (() => new Date()))();
  const at = nowDate.toISOString();
  let out: CheckResult | { ok: false; could_not_run: string };
  let alert: Alert;
  try {
    // in application code (G3): a plain read of the rows, every rule computed here, no database function called for the answer
    const rows = await readGodRecordRows(db);
    const input = await godCheckInput({ rows, store: o.store, identity: o.identity, nowMs: nowDate.getTime(), retain: o.retain });
    out = checkRecord(rows, input);
    if (input.pre_0149_backups) out = { ...out, pre_0149_backups: input.pre_0149_backups };
    alert = godCheckAlert(out, at, o.store !== null);
  } catch (e) {
    // the database read failed: the check did not run, which an operator must see (critical), never a heartbeat
    console.error(e);
    const message = (e instanceof Error ? e.message : String(e)).slice(0, 1000);
    out = { ok: false, could_not_run: message };
    alert = { source: "god-check", severity: "critical", at, summary: `the GOD record check could not run: ${message}`, details: { could_not_run: message } };
  }
  const alerted = alert.severity !== "info";
  try { await notifier.notify(alert); }
  catch (e) {
    console.error(e);
    return { ...out, alerted: false, notify_error: (e instanceof Error ? e.message : String(e)).slice(0, 1000) };
  }
  return { ...out, alerted };
}
