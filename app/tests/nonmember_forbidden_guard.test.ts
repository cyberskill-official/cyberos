// DEC-160/DEC-163 standing guard (#324 review L-1): no function in schema public may answer ERR_FORBIDDEN from a failed
// "not is_current_member(...)" condition, because a non-member must get the same ERR_NOT_FOUND (404) for an existing id as
// for a missing one. 0086's own guard could never fire (it searched for what it had just replaced), so a later migration
// could bring the 403 back unnoticed; this reads the migrated schema instead, every function's final definition.
// A condition counts when the member check is anywhere in the if-condition (alone, or in an and/or chain) whose "then" raises
// ERR_FORBIDDEN, in either raise form ('ERR_FORBIDDEN...' or using message = 'ERR_FORBIDDEN...').
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { open, type Db } from "./db";

// Legitimate exceptions, checked by name (the review of #324 lists them): these test the membership of someone other than
// the caller, so the caller learns nothing about the existence of an id they could not see.
// The target-user checks of designate_evidence_reviewer and submit_delivery raise ERR_UNPROCESSABLE, so they need no entry.
// Add a function here only for such a check, never for one on p_actor.
const ALLOWED = new Set<string>([
  "connector_held_job",   // device owner (p_user), checked only after the job is shown to be held by this device and claim
  "connector_renew",      // device owner (v_dev.user_id): the connector's lease renewal, left as is by 0086 (review of #324)
]);

const PAT = /not\s+is_current_member\s*\([^;]*?\bthen\s+raise\s+exception\s+(?:using\s+message\s*=\s*)?'ERR_FORBIDDEN/i;

async function offenders(db: Db): Promise<string[]> {
  const r = await db.query<{ fn: string; def: string }>(
    `select p.oid::regprocedure::text as fn, pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind = 'f' order by 1`);
  return r.rows.filter((x) => PAT.test(x.def) && !ALLOWED.has(x.fn.replace(/\(.*$/, ""))).map((x) => x.fn);
}

let db: Db;
beforeAll(async () => { db = await open(); });
afterAll(async () => { await db.close?.(); });

describe("no function answers a non-member ERR_FORBIDDEN (DEC-160, #324 review L-1)", () => {
  it("the migrated schema has none", async () => {
    expect(await offenders(db)).toEqual([]);
  });

  it("positive control: each shape of the check is caught", async () => {
    const shapes = [
      `if not is_current_member(p, a) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;`,
      `if not found or not is_current_member(f(p), a) then\n    raise exception 'ERR_FORBIDDEN: x' using errcode = 'P0001';\n  end if;`,
      `if not is_current_member(p, a) or not is_current_approver(p, a) then raise exception using message = 'ERR_FORBIDDEN'; end if;`,
    ];
    try {
      for (const [i, s] of shapes.entries())
        await db.exec(`create function public.zz_guard_probe_${i}(p uuid, a uuid) returns void language plpgsql as $f$ begin ${s} end $f$;`);
      expect(await offenders(db)).toEqual(shapes.map((_, i) => `zz_guard_probe_${i}(uuid,uuid)`));
    } finally {
      for (const i of shapes.keys()) await db.exec(`drop function if exists public.zz_guard_probe_${i}(uuid, uuid);`);
    }
  });
});
