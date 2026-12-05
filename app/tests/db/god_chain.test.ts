// T-GOD02-01 deciding evidence, the chain check (spec SPEC v0.18 §26 REQ-GOD-07, AC-GOD-03 "a row altered by direct database
// access in a fixture breaks the chain at that entry, and the check names it"; ADR-016 point 5; plan §6 row GOD-03; R-56;
// migration 0146). verify_god_chain(anchor seq, anchor digest) answers null for an intact record, and otherwise the first entry
// that does not match: a row altered by direct SQL (the triggers disabled, as only the table's owner can), the same with its
// own digest recomputed (the next entry then names it), a row removed from the middle (the gap), the newest entries removed (found
// only against an anchor written outside the database), and an anchor whose digest is not the entry's at its number. Each
// tampering runs in a transaction rolled back, so the record stays whole for the rest of the suite. Where the check runs (the
// nightly job, the diagnostics, the exports) and the restore anchor come with T-GOD02-06.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { open, seed, U, withRollback, type Db } from "../db";

const ZERO = "0".repeat(64);
let db: Db; let base = 0;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
const one = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await q<T>(sql, p))[0];
const head = async () => one<{ seq: number; sha: string }>(`select seq::int as seq, entry_sha256 as sha from god_record_head()`);
const verify = async (anchor: { seq: number; sha: string } | null = null) =>
  (await one<{ v: number | null }>(`select verify_god_chain($1, $2)::int as v`, [anchor?.seq ?? null, anchor?.sha ?? null])).v;
/** Direct database access with the record's triggers disabled (the table owner's power; they fire ALWAYS, also in replica mode),
 *  inside a transaction rolled back, so the triggers and the rows are as before afterwards. */
const tampered = (fn: () => Promise<void>) => withRollback(db, async () => {
  await db.exec(`alter table god_record disable trigger god_record_no_change; alter table god_record disable trigger god_record_no_truncate`);
  await fn();
});

beforeAll(async () => {
  db = await open(); await seed(db);
  base = (await head()).seq;   // remote mode keeps the record from run to run (tests/db.ts); this file reads it from its head
  for (const holder of [U.demo, U.outsider, U.demo, U.outsider, U.demo])
    await q(`select append_god_entry('grant', jsonb_build_object('operation', 'grant', 'holder_id', $1::text, 'holder_kind', 'person', 'approver_id', $2::text))`, [holder, U.stephen]);
});
afterAll(async () => { await db.close?.(); });

describe("an intact record verifies (REQ-GOD-07)", () => {
  it("with no anchor, and against its own head", async () => {
    const h = await head();
    expect(h.seq).toBe(base + 5);
    expect(await verify()).toBeNull();
    expect(await verify(h)).toBeNull();
  });
  it("against an older anchor (a backup taken before the newest entries)", async () => {
    const a = await one<{ seq: number; sha: string }>(`select seq::int as seq, entry_sha256 as sha from god_record where seq = $1`, [base + 3]);
    expect(await verify(a)).toBeNull();
  });
  it("an empty record's head is seq 0 with the zero digest, and it verifies against that anchor and finds a later one missing", async () => {
    await tampered(async () => {
      await q(`delete from god_record`);
      expect(await head()).toEqual({ seq: 0, sha: ZERO });
      expect(await verify({ seq: 0, sha: ZERO })).toBeNull();
      expect(await verify()).toBeNull();
      expect(await verify({ seq: 2, sha: "a".repeat(64) })).toBe(1);
    });
  });
  it("an anchor at seq 0 names the empty record: any digest but the zero digest there is reported as 1 (review round 1, L5)", async () => {
    expect(await verify({ seq: 0, sha: ZERO })).toBeNull();
    expect(await verify({ seq: 0, sha: "a".repeat(64) })).toBe(1);
    await tampered(async () => { await q(`delete from god_record`); expect(await verify({ seq: 0, sha: "a".repeat(64) })).toBe(1); });
  });
  it("the triggers fire also in replica mode (ENABLE ALWAYS): the restore's load mode does not open the record", async () => {
    await withRollback(db, async () => {
      await db.exec(`set local session_replication_role = replica`);
      await expect(q(`delete from god_record where seq = $1`, [base + 1])).rejects.toThrow(/\[god:god_record_append_only\]/);
    });
  });
  it("an anchor is a seq of 0 or more with its 64-hex digest, or neither", async () => {
    for (const [s, h] of [[3, null], [null, ZERO], [-1, ZERO], [1, "XYZ"]] as const)
      await expect(q(`select verify_god_chain($1, $2)`, [s, h]), `${s} ${h}`).rejects.toThrow(/ERR_UNPROCESSABLE: \[core:input_shape\] An input is not of the shape the operation takes: an anchor is a seq of 0 or more/);
  });
});

describe("a break is found and the first bad entry named (AC-GOD-03; R-56)", () => {
  it("a field of an entry altered by direct SQL: the check names that entry", async () => {
    await tampered(async () => {
      await q(`update god_record set holder_id = $2 where seq = $1`, [base + 2, U.stephen]);
      expect(await verify()).toBe(base + 2);
      expect(await verify(await head())).toBe(base + 2);
    });
    expect(await verify()).toBeNull();   // rolled back: whole again
  });
  it("an entry altered with its own digest recomputed: the next entry's link names it", async () => {
    await tampered(async () => {
      await q(`update god_record set holder_id = $2 where seq = $1`, [base + 2, U.stephen]);
      await q(`update god_record g set entry_sha256 = god_entry_sha256(g) where seq = $1`, [base + 2]);
      expect(await verify()).toBe(base + 3);
    });
  });
  it("the whole tail rewritten consistently: only the anchor written outside the database finds it, at the anchor's number", async () => {
    const anchor = await head();
    await tampered(async () => {
      await q(`update god_record set holder_id = $2 where seq = $1`, [base + 4, U.stephen]);
      for (const s of [base + 4, base + 5]) {
        await q(`update god_record g set prev_sha256 = (select p.entry_sha256 from god_record p where p.seq = g.seq - 1) where seq = $1 and seq > 1`, [s]);
        await q(`update god_record g set entry_sha256 = god_entry_sha256(g) where seq = $1`, [s]);
      }
      expect(await verify()).toBeNull();
      expect(await verify(anchor)).toBe(base + 5);
    });
  });
  it("an entry removed from the middle: the gap is named", async () => {
    await tampered(async () => {
      await q(`delete from god_record where seq = $1`, [base + 3]);
      expect(await verify()).toBe(base + 3);
    });
  });
  it("the newest two removed: found against the anchor, which names the first missing number; not without one", async () => {
    const anchor = await head();
    await tampered(async () => {
      await q(`delete from god_record where seq > $1`, [base + 3]);
      expect(await verify()).toBeNull();          // the chain itself still holds: entries after the last anchor are undetected (R-56)
      expect(await verify(anchor)).toBe(base + 4);
    });
  });
  it("an anchor whose digest is not the entry's at its number is named", async () => {
    const h = await head();
    expect(await verify({ seq: h.seq, sha: "b".repeat(64) })).toBe(h.seq);
  });
  it("the first entry's link must be the zero digest", async () => {
    await tampered(async () => {
      await q(`update god_record set prev_sha256 = $1 where seq = 1`, ["c".repeat(64)]);
      expect(await verify()).toBe(1);
    });
  });
});
