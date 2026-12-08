// T-AGT01-02 deciding evidence, the grant records (plan §6 row INB-01; spec SPEC v0.23 §31 REQ-INB-02; ADR-019 point 3): the rows
// of request_grants are append-only. An update, a delete and a truncate are refused `[core:record_immutable]`, also for the table's
// owner, so a grant or a decline is never changed or removed. A correction is a new row that cites the row it corrects. A request has
// one first grant or decline. No client role and not the service role writes either table: only the inbox's functions do.
// Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { asRole, open, seed, U, type Db } from "../db";

let db: Db; let project: string;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const refusal = async (sql: string, p: unknown[] = []) => {
  try { await q(sql, p); return "no refusal"; } catch (e) { return /\[([a-z_]+:[a-z_]+)\]/.exec((e as Error).message)?.[1] ?? (e as Error).message; }
};

let request: string; let grant: string;

beforeAll(async () => {
  db = await open(); ({ project } = await seed(db));
  // S grants a spending request of a member: one grant record
  const r = await rpc("raise_request", ["spending", project, JSON.stringify({ amount_usd: 3 }), "a model run", "it runs", "it stops", U.demo, randomUUID()]);
  request = r.request.id;
  const g = await rpc("grant_request", [request, U.stephen, randomUUID(), "session"]);
  expect(g.status).toBe("granted");
  grant = g.grant_id;
}, 120_000);

describe("request_grants is append-only (ADR-019 point 3)", () => {
  it("an update, a delete and a truncate are refused record_immutable, also for the owner; the row stays as written", async () => {
    expect(await refusal(`update request_grants set decision = 'declined' where id = $1`, [grant])).toBe("core:record_immutable");
    expect(await refusal(`update request_grants set person = $2 where id = $1`, [grant, U.demo])).toBe("core:record_immutable");
    expect(await refusal(`delete from request_grants where id = $1`, [grant])).toBe("core:record_immutable");
    expect(await refusal(`truncate request_grants`)).toBe("core:record_immutable");
    expect(await q(`select decision, person from request_grants where id = $1`, [grant])).toEqual([{ decision: "granted", person: U.stephen }]);
  });
  it("a correction is a new row that cites the row it corrects; the request has one first grant or decline", async () => {
    const [c] = await q<{ id: string }>(`insert into request_grants (request_id, decision, person, corrects) values ($1, 'declined', $2, $3) returning id`,
      [request, U.stephen, grant]);
    expect(c.id).toBeTruthy();
    expect(await refusal(`insert into request_grants (request_id, decision, person) values ($1, 'declined', $2)`, [request, U.stephen]))
      .toMatch(/request_grants_one_first|duplicate key/);
    expect(await q(`select count(*)::int as n from request_grants where request_id = $1`, [request])).toEqual([{ n: 2 }]);
  });
  it("a decision other than granted or declined is refused by the table", async () => {
    expect(await refusal(`insert into request_grants (request_id, decision, person, corrects) values ($1, 'maybe', $2, $3)`, [request, U.stephen, grant]))
      .toMatch(/request_grants_decision_check|violates check constraint/);
  });
  it("no client role and not the service role reads or writes either table", async () => {
    for (const role of ["anon", "authenticated", "service_role"] as const) {
      for (const sql of [`select * from request_grants`, `select * from approval_requests`,
        `insert into request_grants (request_id, decision, person) values ('${request}', 'granted', '${U.stephen}')`,
        `update approval_requests set state = 'granted', closed_at = now() where id = '${request}'`]) {
        const out = await asRole(db, role, async () => { try { await q(sql); return "allowed"; } catch (e) { return (e as Error).message; } });
        expect([role, sql.slice(0, 30), out]).toEqual([role, sql.slice(0, 30), expect.stringMatching(/permission denied/)]);
      }
    }
  });
  it("a request's state and its closing time move together: a closed request has a closing time, a pending one none", async () => {
    expect(await refusal(`insert into approval_requests (kind, subject, subject_sha256, reason, if_granted, if_declined, raised_by, state)
      values ('open_choice', '{"q": 1}', $1, 'r', 'g', 'd', $2, 'granted')`, ["a".repeat(64), U.demo])).toMatch(/approval_requests_closed|check constraint/);
  });
});
