// REC-AUDIT-004 F-034: the pairing route answers a refused exchange (wrong code, or pairing locked after repeated failures) with
// 403, as before the exchange counted failures (migration 0048); the database side is in tests/audit4_pairing.test.ts.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as codes } from "@/app/api/v1/devices/pairing-codes/route";
import { POST as pair } from "@/app/api/v1/connector/pair/route";
beforeAll(boot);

describe("F-034 pairing route", () => {
  it("a wrong code is 403 and is counted; a right code is 201", async () => {
    as(U.demo);
    expect((await res(pair(req("POST", { code: "ABCD1234ABCD1234ABCD", deviceName: "mac" })))).status).toBe(403);
    const n = await state.db!.query<{ n: string }>(`select coalesce(sum(n), 0) as n from pairing_failures`);
    expect(Number(n.rows[0].n)).toBe(1);
    const code = (await res(codes(req("POST", { requestId: randomUUID() })))).body.code;
    expect((await res(pair(req("POST", { code, deviceName: "mac" })))).status).toBe(201);
  });
});
