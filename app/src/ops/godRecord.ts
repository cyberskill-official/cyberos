// The GOD record read and checked on the server (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-07, REQ-GOD-08; ADR-016 points 5 and 6;
// plan §6 rows GOD-02 and GOD-03; R-56; migration 0150).
//
// The check: its argument is read outside the database by app/installer/god-anchor.mjs (godCheckInput: every restore entry confirmed
// in the store, every backup of the installation held against the record, the anchor and the warnings; one reading for every check)
// and the database's god_record_check verifies the chain against it and echoes the warnings (DEC-248 clause 2). The core's nightly
// job (GET /api/v1/ops/god-check, runGodCheck) raises the operators' critical alert on a break, naming the first entry that does not
// match, or when the check could not run; a warning when there are warnings; and otherwise a heartbeat with the head, as the journal
// check does. The GOD record export and the complete project archive pass the same argument to the database, which records the
// check, its warnings included, in their manifests (review round 2, M-A).
// The readers: the organization owner and every current holder read the whole record; a project's members read its entries.
import type { SupabaseClient } from "@supabase/supabase-js";
import { DomainError, fromPostgres } from "@/domain/errors";
import { godCheckInput, listBackups, warningText, type AnchorStore, type ChainBreak, type CheckInput, type CheckResult, type GodHead, type RestoreEntry,
  type PreparedBackup, type RetainOptions, type Uncontained } from "../../installer/god-anchor.mjs";
import type { Alert, Notifier } from "./alerts";

export type { CheckInput, CheckResult, GodWarning, RestoreWarning } from "../../installer/god-anchor.mjs";

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}

/** One entry as the readers get it (god_entry_json, migration 0150). */
export type GodEntry = {
  seq: number; id: string; entry_kind: string; act_id: string | null; operation: string | null; rule_codes: string[];
  approver_id: string | null; approver: string | null; holder_id: string | null; holder: string | null; holder_kind: "person" | "service" | null;
  granter_id: string | null; granter: string | null; occurred_at: string; subject_kind: string | null; subject_id: string | null;
  subject_sha256: string | null; statement: string | null; statement_sha256: string | null; before_sha256: string | null; content_gone: boolean;
  cites_seq: number | null; carried: unknown; project_id: string | null; prev_sha256: string; entry_sha256: string;
};
export type GodRecordView = { head: { seq: number; entry_sha256: string }; entries: GodEntry[] };
export type GodProjectEntries = { project_id: string; entries: GodEntry[] };

/** The whole record, for the owner and the holders; anyone else 403 `[god:not_god_holder]`. */
export const godRecordView = (db: SupabaseClient, actorId: string) => call<GodRecordView>(db, "god_record_view", { p_actor: actorId });
/** The entries whose subject is in the project, for its members, the owner and the holders; anyone else 404. */
export const godEntriesForProject = (db: SupabaseClient, a: { projectId: string; actorId: string }) =>
  call<GodProjectEntries>(db, "god_entries_for_project", { p_project: a.projectId, p_actor: a.actorId });

/** The backups per identity, kept in memory for a short time for the complete project archive (security review S2): an archive is
 *  not a reading of the whole store each time; its manifest names the backup it used. The GOD record export and the nightly check
 *  read the store afresh. */
const BACKUPS_TTL_MS = 60_000;
const backupsCache = new Map<string, { at: number; value: PreparedBackup[] }>();
/** Forgets the cached backups (tests). */
export const resetNewestBackupCache = () => backupsCache.clear();
/** The backups with their copies verified and kept only as maps (listBackups with chainBreak; review round 5, L-5; round 6, F5), as
 *  the cache keeps them. */
async function cachedBackups(store: AnchorStore, identity: string, chainBreak: ChainBreak, now = Date.now()) {
  const hit = backupsCache.get(identity);
  if (hit && now - hit.at >= 0 && now - hit.at < BACKUPS_TTL_MS) return hit.value;
  const value = await listBackups(store, identity, chainBreak);
  backupsCache.set(identity, { at: now, value });
  return value;
}

/** god_record_check's argument read outside the database (god-anchor.mjs godCheckInput): the restore entries from the database,
 *  every backup from the store held against the record (god_record_uncontained) and against the later backups' copies, a break named
 *  from the backup's own copy of the record (god_record_first_difference), the anchor and the warnings, retention_pinned included,
 *  as every checker raises them (with `cached`, the backups and their copies as read within the last 60 s: the complete archive
 *  only; `retain`, the retention's settings when not its defaults). Without a store there is no anchor. */
export async function godAnchor(db: SupabaseClient, store: AnchorStore | null, identity: string | null,
  o: { cached?: boolean; nowMs?: number; retain?: RetainOptions } = {}): Promise<CheckInput> {
  const restores = await call<RestoreEntry[]>(db, "god_restore_entries");
  const usable = store && identity ? store : null;
  const chainBreak: ChainBreak = (rows) => call<number | null>(db, "god_record_copy_break", { p_rows: rows });
  // each backup prepared in the worker that reads it, so full rows are held for at most READ_CONCURRENCY copies (review round 6, F5)
  const backups = usable && identity ? await (o.cached ? cachedBackups(usable, identity, chainBreak) : listBackups(usable, identity, chainBreak)) : [];
  return godCheckInput({ store: usable, identity, backups, restores, nowMs: o.nowMs, retain: o.retain, chainBreak,
    uncontained: (heads: GodHead[]) => call<Uncontained[]>(db, "god_record_uncontained", { p_heads: heads }),
    firstDifference: (entries: GodHead[]) => call<number | null>(db, "god_record_first_difference", { p_entries: entries }) });
}

/** The caller's right to the complete project archive, checked before any anchor is read (S2): a non-member, or no such project,
 *  not found (DEC-160); a member who is not the project's current approver forbidden (U-04), as export_project_archive answers. */
export async function requireArchiveRight(db: SupabaseClient, a: { projectId: string; actorId: string }): Promise<void> {
  if (!(await call<boolean>(db, "is_current_member", { p_project: a.projectId, p_user: a.actorId }))) throw new DomainError("NOT_FOUND");
  if (!(await call<boolean>(db, "is_current_approver", { p_project: a.projectId, p_user: a.actorId })))
    throw new DomainError("FORBIDDEN", "complete archive is exported only by the current approver (U-04)");
}
/** The caller's right to the GOD record export, checked before any anchor is read (S2): the owner and the current holders
 *  (is_current_god), else `[god:not_god_holder]` as export_god_record answers. */
export async function requireGodRecordExportRight(db: SupabaseClient, actorId: string): Promise<void> {
  if (!(await call<boolean>(db, "is_current_god", { p_user: actorId })))
    throw new DomainError("FORBIDDEN", "[god:not_god_holder] Only the organization owner and a current GOD holder export the GOD record.");
}
/** The database's one check against that anchor. */
export const godRecordCheck = (db: SupabaseClient, input: CheckInput) => call<CheckResult>(db, "god_record_check", { p: input });

/** The GOD record export (`god-record`, the core's): its manifest records the check against the anchor. */
export const exportGodRecord = (db: SupabaseClient, a: { actorId: string; anchor: CheckInput }) =>
  call<{ status: "exported"; export_id: string; manifest: Record<string, unknown>; manifest_sha256: string; files: Record<string, unknown> }>(
    db, "export_god_record", { p_actor: a.actorId, p_god_anchor: a.anchor });

/** Where the chain is broken, in words: "at entry N", or "at or before entry N" when the backup's own copy of the record could not
 *  be read, so N is only a bound (review round 3, M2). */
export const breakAt = (r: Pick<CheckResult, "first_bad_seq" | "first_bad_seq_bound">) =>
  r.first_bad_seq_bound !== undefined && r.first_bad_seq_bound !== null ? `at or before entry ${r.first_bad_seq}` : `at entry ${r.first_bad_seq}`;

/** Why the chain is broken, in words (the alert and the diagnostics); a backup_regressed break names both backups and the entry
 *  at which they differ (review round 5, L-3). */
export const breakText = (r: Pick<CheckResult, "reason" | "break_backup" | "break_earlier_backup" | "first_bad_seq" | "first_bad_seq_bound">) => r.reason === "restore_unconfirmed"
  ? "a restore entry whose backup manifest is missing or records another head"
  : r.reason === "backup_not_contained" ? `the backup ${r.break_backup} records entries the record no longer holds, and no confirmed restore explains it`
  : r.reason === "backup_regressed" ? `the backups ${r.break_earlier_backup} and ${r.break_backup} differ ${breakAt(r)}, and no confirmed restore explains it`
  : "an entry changed, removed or missing against the anchor";

/** The operators' alert for a break (critical); for warnings an operator must see (warning, never a heartbeat): backups that cannot
 *  be used, a restore below a later backup; else the heartbeat with the head and the anchor (info). The warnings are the check's. */
export function godCheckAlert(r: CheckResult, at: string, storeConfigured: boolean): Alert {
  const warnings = r.warnings ?? [];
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
/** The count of backups made before migration 0150, skipped by the check (review round 3, M3), when there are any. */
const pre = (r: CheckResult) => (r.pre_0150_backups ? { pre_0150_backups: r.pre_0150_backups } : {});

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
    const input = await godAnchor(db, o.store, o.identity, { nowMs: nowDate.getTime(), retain: o.retain });
    out = await godRecordCheck(db, input);
    if (input.pre_0150_backups) out = { ...out, pre_0150_backups: input.pre_0150_backups };
    alert = godCheckAlert(out, at, o.store !== null);
  } catch (e) {
    // the store or the database failed: the check did not run, which an operator must see (critical), never a heartbeat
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
