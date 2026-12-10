// DEC-160/DEC-163 standing guard (#324 review L-1): no function in schema public may answer ERR_FORBIDDEN from a failed
// "not is_current_member(...)" condition, because a non-member must get the same ERR_NOT_FOUND (404) for an existing id as
// for a missing one. 0086's own guard could never fire (it searched for what it had just replaced), so a later migration
// could bring the 403 back unnoticed; this reads the migrated schema instead, every function's final definition.
// An if- or elsif-condition counts when it denies membership (not is_current_member(…), not [coalesce](… is_current_member(…) …),
// or is_current_member(…) is not true / is false / = false; with or without "public.") and its then-branch raises ERR_FORBIDDEN
// within its first two statements, in any raise form (raise [exception] '…', using [other options,] message = / := '…').
// Not covered (#327 re-review L-B; #331 review L-1): not exists (… is_current_member …), two levels of parentheses around the
// call, more than one statement before the raise; the raise in the else branch (if is_current_member(…) then … else raise …);
// an early return before the raise (if is_current_member(…) then return; end if; raise …); coalesce(is_current_member(…), false)
// = false or is not true; <> true, is distinct from true, false = is_current_member(…); the result held in a variable
// (v := is_current_member(…); if not v then raise …); case when not is_current_member(…) then raise …; raise exception '%',
// 'ERR_FORBIDDEN' and raise sqlstate '…' using message = 'ERR_FORBIDDEN'; a "-- then" comment before then, a ";" inside an
// earlier using option's string, the quoted name "is_current_member"(…). Not covered, by design: a function with no
// membership check before a role check (the shape 0087 fixed); those answer 403 for every id and
// stay 403 by DEC-175 (alike for every id, nothing confirmed) until a migration touches them.
// A false positive is possible: pg_get_functiondef keeps comments, so a matching shape inside a comment also fails the test
// (#331 review N-1). Then move the comment out of the function body.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { open, withRollback, type Db } from "./db";

// Exceptions, checked by name. connector_held_job and connector_renew (since 0088, DEC-173) test the device owner only after the
// job is shown to be held by this device, so nothing is learned; since 0114 that check is in their shared cores job_held and
// job_renew, which the server's cloud path calls too (the requester, after the job is shown to be held by the server).
// The target-user checks of designate_evidence_reviewer and submit_delivery raise ERR_UNPROCESSABLE, so they need no entry.
// Add a function here only for such a check, never for one on p_actor.
const ALLOWED = new Set<string>([
  "job_held",    // device owner or requester (p_user), checked only after the job is shown to be held by this holder and claim (0114)
  "job_renew",   // the same, checked only after the lease is shown to be held by this holder (0088, 0114)
]);

const IF_FORBIDDEN = /\b(?:els)?if\b((?:(?!\bthen\b)[\s\S])*?)\bthen\s+(?:[^;]*;\s*)?raise\s+(?:exception\s+)?(?:using\s+(?:[^;]*?,\s*)?message\s*:?=\s*)?'ERR_FORBIDDEN/gi;
const MEMBER = String.raw`(?:public\.)?is_current_member\s*\(`;
const DENIED = new RegExp(String.raw`\bnot\s+${MEMBER}|\bnot\s*(?:coalesce\s*)?\((?:[^()]|\([^()]*\))*${MEMBER}|${MEMBER}(?:[^()]|\([^()]*\))*\)\s*(?:is\s+not\s+true|is\s+false|=\s*false)`, "i");
const denies = (def: string) => [...def.matchAll(IF_FORBIDDEN)].some((m) => DENIED.test(m[1]));

async function offenders(db: Db): Promise<string[]> {
  const r = await db.query<{ fn: string; def: string }>(
    `select p.oid::regprocedure::text as fn, pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public' and p.prokind = 'f' order by 1`);
  return r.rows.filter((x) => denies(x.def) && !ALLOWED.has(x.fn.replace(/\(.*$/, ""))).map((x) => x.fn);
}

let db: Db;
beforeAll(async () => { db = await open(); });
afterAll(async () => { await db.close?.(); });

describe("no function answers a non-member ERR_FORBIDDEN (DEC-160, #324 review L-1)", () => {
  it("the migrated schema has none", async () => {
    expect(await offenders(db)).toEqual([]);
  });

  it("positive control: each shape of the check is caught, and a member's role check is not", async () => {
    const caught = [
      `if not is_current_member(p, a) then raise exception 'ERR_FORBIDDEN' using errcode = 'P0001'; end if;`,
      `if not found or not is_current_member(f(p), a) then\n    raise exception 'ERR_FORBIDDEN: x' using errcode = 'P0001';\n  end if;`,
      `if not is_current_member(p, a) or not is_current_approver(p, a) then raise exception using message = 'ERR_FORBIDDEN'; end if;`,
      `if not public.is_current_member(p, a) then raise 'ERR_FORBIDDEN'; end if;`,
      `if not (p is not null and is_current_member(p, a)) then raise exception using message := 'ERR_FORBIDDEN'; end if;`,
      `if is_current_member(p, a) is not true then perform 1; raise exception 'ERR_FORBIDDEN'; end if;`,
      `IF NOT IS_CURRENT_MEMBER(p, a) THEN RAISE EXCEPTION 'ERR_FORBIDDEN'; END IF;`,
      `if p is null then return; elsif not is_current_member(p, a) then raise exception 'ERR_FORBIDDEN'; end if;`,
      `if not is_current_member(p, a) then raise exception using errcode = 'P0001', message = 'ERR_FORBIDDEN'; end if;`,
      `if not coalesce(is_current_member(p, a), false) then raise exception 'ERR_FORBIDDEN'; end if;`,
      `if is_current_member(p, a) = false then raise exception 'ERR_FORBIDDEN'; end if;`,
      `if is_current_member(p, a) is false then raise exception 'ERR_FORBIDDEN'; end if;`,
    ];
    const allowed = [   // a member whose role does not allow the action keeps 403 (DEC-160)
      `if is_current_member(p, a) and not is_current_approver(p, a) then raise exception 'ERR_FORBIDDEN'; end if;`,
    ];
    const all = [...caught, ...allowed];
    await withRollback(db, async () => {   // in remote mode nothing is left behind on staging (#327 review L-3)
      for (const [i, s] of all.entries())
        await db.exec(`create function public.zz_guard_probe_${String(i).padStart(2, "0")}(p uuid, a uuid) returns void language plpgsql as $f$ begin ${s} end $f$;`);
      expect(await offenders(db)).toEqual(caught.map((_, i) => `zz_guard_probe_${String(i).padStart(2, "0")}(uuid,uuid)`));
    });
  });
});
