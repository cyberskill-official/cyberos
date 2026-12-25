// T-PLAN02-08 and DEC-179: every scheduled job runs on Vercel Cron in the app's production deployment, declared in app/vercel.json —
// the 30-minute logical export (T-PLAN02-06), the hourly mirror sweeper (T-PLAN02-05), the cloud send sweep every minute (T-KEYS01-04), the health check every 15 minutes and the
// nightly journal check at 19:00 UTC (02:00 Saigon), and the nightly GOD record check at 19:30 UTC (02:30 Saigon; T-GOD02-06). Vercel Cron calls each path with GET and `Authorization: Bearer <CRON_SECRET>`;
// every route answers GET and refuses a caller without the bearer (the jobs themselves: export_route, mirror_routes, ops tests).
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { serverMock } from "./_harness";

vi.mock("@/db/server", () => serverMock());
const crons = () => (JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: Array<{ path: string; schedule: string }> }).crons;

describe("app/vercel.json: every scheduled job on Vercel Cron (DEC-179)", () => {
  it("the export every 30 minutes, the mirror sweeper hourly, the cloud send sweep every minute, the health check every 15 minutes, the journal check nightly at 19:00 UTC, the GOD record check nightly at 19:30 UTC", () => {
    expect(crons()).toEqual([
      { path: "/api/v1/cron/export", schedule: "*/30 * * * *" },
      { path: "/api/v1/cron/mirror", schedule: expect.stringMatching(/^\d{1,2} \* \* \* \*$/) },
      { path: "/api/v1/cron/inference", schedule: "* * * * *" },   // queued cloud jobs left unsent, every minute (T-KEYS01-04; ADR-010 point 5)
      { path: "/api/v1/cron/notices", schedule: "*/15 * * * *" },   // the notice job (T-DAY01-05; ADR-012 point 3)
      { path: "/api/v1/cron/entitlement", schedule: expect.stringMatching(/^\d{1,2} \d{1,2} \* \* \*$/) },   // the entitlement fetch, daily at a fixed time (T-ENT01-03; REQ-UPD-02)
      { path: "/api/v1/cron/update-check", schedule: expect.stringMatching(/^\d{1,2} \d{1,2} \* \* \*$/) },   // the update check, daily at a fixed time (T-ENT01-04; REQ-UPD-01)
      { path: "/api/v1/ops/health-check", schedule: "*/15 * * * *" },
      { path: "/api/v1/ops/journal-check", schedule: "0 19 * * *" },   // 02:00 Saigon (UTC+7)
      { path: "/api/v1/ops/god-check", schedule: "30 19 * * *" },   // the GOD record check, nightly at 19:30 UTC, 02:30 Saigon (T-GOD02-06; ADR-016 point 5; questions batch 7 A7, DEC-376)
    ]);
  });

  it("every scheduled path answers GET and refuses a caller without the scheduler's bearer", async () => {
    const SECRET = ["schedule", "route", "bearer", "value"].join("-");   // built at runtime: no key-like literal in the source
    process.env.CRON_SECRET = SECRET;
    const routes: Record<string, () => Promise<{ GET?: (r: Request) => Promise<Response> }>> = {
      "/api/v1/cron/export": () => import("@/app/api/v1/cron/export/route"),
      "/api/v1/cron/mirror": () => import("@/app/api/v1/cron/mirror/route"),
      "/api/v1/cron/inference": () => import("@/app/api/v1/cron/inference/route"),
      "/api/v1/cron/notices": () => import("@/app/api/v1/cron/notices/route"),
      "/api/v1/cron/entitlement": () => import("@/app/api/v1/cron/entitlement/route"),
      "/api/v1/cron/update-check": () => import("@/app/api/v1/cron/update-check/route"),
      "/api/v1/ops/health-check": () => import("@/app/api/v1/ops/health-check/route"),
      "/api/v1/ops/journal-check": () => import("@/app/api/v1/ops/journal-check/route"),
      "/api/v1/ops/god-check": () => import("@/app/api/v1/ops/god-check/route"),
    };
    expect(crons().map((c) => c.path).sort()).toEqual(Object.keys(routes).sort());
    for (const { path } of crons()) {
      const { GET } = await routes[path]();
      expect(typeof GET, path).toBe("function");
      expect((await GET!(new Request(`http://test.local${path}`))).status, path).toBe(401);
      expect((await GET!(new Request(`http://test.local${path}`, { headers: { authorization: "Bearer wrong" } }))).status, path).toBe(401);
    }
    delete process.env.CRON_SECRET;
  });
});
