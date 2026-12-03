// The GOD record read and checked on the server (T-GOD02-06; spec SPEC v0.18 §26 REQ-GOD-07, REQ-GOD-08; ADR-016 points 5 and 6;
// plan §6 rows GOD-02 and GOD-03; R-56; migration 0150).
//
// The check: the anchor is read outside the database by app/installer/god-anchor.mjs (the newest backup manifest's head, or the head
// a confirmed restore entry cites; one reading for every check) and the database's god_record_check verifies the chain against it
// (DEC-248 clause 2). The core's nightly job (GET /api/v1/ops/god-check, runGodCheck) raises the operators' critical alert on a break,
// naming the first entry that does not match, and otherwise sends a heartbeat with the head, as the journal check does. The GOD
// record export and the complete project archive pass the same anchor to the database, which records the check in their manifests.
// The readers: the organization owner and every current holder read the whole record; a project's members read its entries.
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromPostgres } from "@/domain/errors";
import { chooseAnchor, newestBackup, type AnchorStore, type CheckInput, type CheckResult, type RestoreEntry } from "../../installer/god-anchor.mjs";
import type { Alert, Notifier } from "./alerts";

export type { CheckInput, CheckResult } from "../../installer/god-anchor.mjs";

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

/** The anchor read outside the database (god-anchor.mjs): the restore entries from the database, the newest backup from the store.
 *  Without a store there is no anchor. */
export async function godAnchor(db: SupabaseClient, store: AnchorStore | null, identity: string | null): Promise<CheckInput> {
  const restores = await call<RestoreEntry[]>(db, "god_restore_entries");
  const backup = store && identity ? await newestBackup(store, identity) : null;
  return chooseAnchor({ store, backup, restores });
}
/** The database's one check against that anchor. */
export const godRecordCheck = (db: SupabaseClient, input: CheckInput) => call<CheckResult>(db, "god_record_check", { p: input });

/** The GOD record export (`god-record`, the core's): its manifest records the check against the anchor. */
export const exportGodRecord = (db: SupabaseClient, a: { actorId: string; anchor: CheckInput }) =>
  call<{ status: "exported"; export_id: string; manifest: Record<string, unknown>; manifest_sha256: string; files: Record<string, unknown> }>(
    db, "export_god_record", { p_actor: a.actorId, p_god_anchor: a.anchor });

/** The operators' alert for a break (critical), else the heartbeat with the head and the anchor (info). */
export function godCheckAlert(r: CheckResult, at: string, storeConfigured: boolean): Alert {
  if (!r.ok) return { source: "god-check", severity: "critical", at,
    summary: `the GOD record's chain is broken at entry ${r.first_bad_seq} (${r.reason === "restore_unconfirmed"
      ? "a restore entry whose backup manifest is missing or records another head" : "an entry changed, removed or missing against the anchor"})`,
    details: { first_bad_seq: r.first_bad_seq, reason: r.reason, head: r.head, anchor: r.anchor, anchor_source: r.anchor_source, backup: r.backup } };
  return { source: "god-check", severity: "info", at,
    summary: `heartbeat: GOD record verified, head seq ${r.head.seq}; ${r.anchor ? `anchor ${r.anchor_source} ${r.backup} seq ${r.anchor.seq}`
      : storeConfigured ? "no backup records a head yet, so the removal of the newest entries is not checked" : "no backup store, so the removal of the newest entries is not checked"}`,
    details: { head: r.head, anchor: r.anchor, anchor_source: r.anchor_source, backup: r.backup } };
}

/** The nightly check: the anchor, the database's check, the alert. A break answers not ok whatever the notifier does; a notifier's
 *  failure is reported in the answer (and logged by the route's handler through the answer), never hiding the check's result. */
export async function runGodCheck(db: SupabaseClient, notifier: Notifier, o: { store: AnchorStore | null; identity: string | null; now?: () => Date }):
  Promise<CheckResult & { alerted: boolean; notify_error?: string }> {
  const input = await godAnchor(db, o.store, o.identity);
  const r = await godRecordCheck(db, input);
  const alert = godCheckAlert(r, (o.now ?? (() => new Date()))().toISOString(), o.store !== null);
  try { await notifier.notify(alert); }
  catch (e) {
    console.error(e);
    return { ...r, alerted: false, notify_error: (e instanceof Error ? e.message : String(e)).slice(0, 1000) };
  }
  return { ...r, alerted: !r.ok };
}
