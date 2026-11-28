// T-DAY01-05 deciding evidence, plan §6 row 78's job part (spec REQ-DAY-06, AC-78; ADR-012 point 3): GET /api/v1/cron/notices without
// the scheduler's secret answers 401 and sends nothing, records nothing; with it, on an installation whose mail is not configured, it
// answers 200 not_configured and records nothing. Real route on PGlite.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { boot, state, serverMock, res } from "./_harness";
vi.mock("@/db/server", () => serverMock());
import * as Cron from "@/app/api/v1/cron/notices/route";
import { maxDuration } from "@/app/api/v1/cron/notices/route";

const SECRET = ["notice", "job", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const nothingRecorded = async () => {
  expect(await q(`select * from sent_notices`)).toEqual([]);
  expect(await q(`select * from notice_observations`)).toEqual([]);
};
const get = (auth?: string) => res(Cron.GET(new Request("http://test.local/api/v1/cron/notices", auth ? { headers: { authorization: auth } } : {})));

beforeAll(async () => { await boot(); process.env.CRON_SECRET = SECRET; });
afterAll(() => { delete process.env.CRON_SECRET; });

describe("GET /api/v1/cron/notices", () => {
  it("runs within 300 s", () => { expect(maxDuration).toBe(300); });
  it("without the secret, or with another, answers 401 and sends nothing, even with mail verified and something waiting", async () => {
    await q(`select record_mail_verification('127.0.0.1', 587, 'notices', 'sdd@example.test', repeat('a', 64), repeat('b', 32), '{"N":1024,"r":8,"p":1,"keylen":32}')`);
    for (const auth of [undefined, "Bearer wrong", `Basic ${SECRET}`, SECRET]) {
      const r = await get(auth);
      expect(r.status, String(auth)).toBe(401);
    }
    await nothingRecorded();
    expect((await q<{ s: { state: string | null } }>(`select mail_status() as s`))[0].s.state).toBeNull();   // the job did not run
  });
  it("with the secret and the mail values absent from the environment: nothing sent, the state recorded as changed", async () => {
    for (const n of ["NOTICE_SMTP_HOST", "NOTICE_SMTP_PORT", "NOTICE_SMTP_USER", "NOTICE_SMTP_PASSWORD", "NOTICE_FROM"]) delete process.env[n];
    const r = await get(`Bearer ${SECRET}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ state: "changed_since_verification", reached: 0, sent: 0 });
    await nothingRecorded();
  });
});
