// State audit L-7, L-8 and L-9 (migrations 0269 and 0274; DEC-248 clause 3): a state and the columns that belong to it agree, and the database refuses
// each row where they do not. Each constraint is read from the migrated database and put on an empty copy of its table, so a case names
// only the columns that the constraint reads.
import { describe, it, expect, beforeAll } from "vitest";
import { open, withRollback, type Db } from "./db";

let db: Db;
beforeAll(async () => { db = await open(); });
const NOW = "2026-12-26T00:00:00Z", ID = "00000000-0000-4000-8000-000000000001";
type Row = Record<string, unknown>;
const held = { lease_until: NOW, claim_id: ID }, end = { completed_at: NOW };

const CASES: Array<{ table: string; name: string; good: Row[]; bad: Row[] }> = [
  { table: "inference_jobs", name: "inference_jobs_state_columns",
    good: [{ status: "queued" }, { status: "claimed", ...held }, { status: "completed", claim_id: ID, ...end }, { status: "completed", ...end }, { status: "failed", failure: "{}", ...end },
      { status: "expired", ...end }, { status: "refused", refusal_reason: "cap" }, { status: "refused", refusal_reason: "cap", ...end }, { status: "cancelled", cancelled_at: NOW }],
    bad: [{ status: "queued", ...held }, { status: "queued", claim_id: ID }, { status: "queued", ...end }, { status: "claimed" }, { status: "claimed", lease_until: NOW }, { status: "claimed", ...held, ...end },
      { status: "completed" }, { status: "completed", ...end, ...held }, { status: "completed", ...end, failure: "{}" }, { status: "failed", ...end }, { status: "failed", failure: "{}" },
      { status: "expired" }, { status: "expired", ...end, claim_id: ID }, { status: "refused" }, { status: "queued", refusal_reason: "cap" }, { status: "cancelled" }, { status: "queued", cancelled_at: NOW },
      { status: "cancelled", cancelled_at: NOW, claim_id: ID }] },
  { table: "assumptions", name: "assumptions_retracted",   // an empty time is a retraction of before 0085, "not recorded"
    good: [{ status: "visible" }, { status: "confirmed" }, { status: "retracted", retracted_at: NOW }, { status: "retracted" }], bad: [{ status: "confirmed", retracted_at: NOW }] },
  { table: "object_uploads", name: "object_uploads_bound", good: [{ status: "staged" }, { status: "bound", bound_at: NOW }], bad: [{ status: "bound" }, { status: "staged", bound_at: NOW }] },
  { table: "proposals", name: "proposals_applied", good: [{ status: "proposed" }, { status: "conflicted" }, { status: "applied", applied_version: 2 }],
    bad: [{ status: "applied" }, { status: "proposed", applied_version: 2 }] },
  { table: "lessons", name: "lessons_adopted", good: [{ status: "proposed" }, { status: "declined" }, { status: "adopted-in-revision", adopted_in: ID }],
    bad: [{ status: "adopted-in-revision" }, { status: "proposed", adopted_in: ID }] },
  { table: "work_items", name: "work_items_closed", good: [{ state: "queued" }, { state: "working" }, { state: "done", closed_by: ID }, { state: "stopped", closed_by: ID }],
    bad: [{ state: "done" }, { state: "stopped" }, { state: "working", closed_by: ID }] },
  { table: "device_attestations", name: "device_attestations_revoked", good: [{ revoked_at: null }, { revoked_at: NOW, revoked_by: ID }], bad: [{ revoked_at: NOW }, { revoked_by: ID }] },
  { table: "devices", name: "devices_revoked", good: [{ revoked_at: null }, { revoked_at: NOW, revoked_by: ID }, { revoked_at: NOW }], bad: [{ revoked_by: ID }] },
  { table: "pairing_authorizations", name: "pairing_authorizations_ended", good: [{ used_at: null }, { used_at: NOW }, { used_at: NOW, end_cause: "refused" }], bad: [{ end_cause: "refused" }] },   // 0274: an old end has no cause
  { table: "pairing_authorizations", name: "pairing_authorizations_redeemed", good: [{ credential_id: null }, { end_cause: "redeemed", credential_id: ID }, { end_cause: "refused" }],
    bad: [{ end_cause: "redeemed" }, { credential_id: ID }, { end_cause: "refused", credential_id: ID }] },
  { table: "pairing_codes", name: "pairing_codes_ended", good: [{ used_at: null }, { used_at: NOW }, { used_at: NOW, end_cause: "redeemed" }], bad: [{ end_cause: "redeemed" }] },
];

describe("a state and its columns agree in the database (state audit L-7, L-8, L-9)", () => {
  it.each(CASES)("$name", async ({ table, name, good, bad }) => {
    const c = (await db.query<{ d: string; v: boolean }>(`select pg_get_constraintdef(oid) as d, convalidated as v from pg_constraint where conrelid = $1::regclass and conname = $2`, [table, name])).rows;
    expect(c).toHaveLength(1);
    expect(c[0].v, "checked for the rows that exist").toBe(true);
    await withRollback(db, async () => {
      await db.exec(`create temp table probe as select * from public.${table} with no data; alter table probe add constraint probe_check ${c[0].d}`);
      const put = (r: Row) => db.query(`insert into probe (${Object.keys(r)}) values (${Object.keys(r).map((_, i) => `$${i + 1}`)})`, Object.values(r));
      for (const r of good) await expect(put(r), JSON.stringify(r)).resolves.toBeDefined();
      for (const r of bad) {
        await db.exec("savepoint r");
        await expect(put(r), JSON.stringify(r)).rejects.toThrow(/probe_check/);
        await db.exec("rollback to savepoint r");
      }
    });
  });
});
