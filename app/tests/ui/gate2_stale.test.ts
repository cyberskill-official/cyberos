// REC-AUDIT-004 F-057: at Gate 2 a stale client saw only "Refused (412): ..." and a 409 printed "Refused (409): undefined".
// Spec section 13 row 3 ("decision refused with the current subject shown"), AC-18: like Gate 1, a 412 shows the cited and the
// current digest with a reload, a 409 shows the existing decision; GET /deliveries/:id gives the current subject.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, req, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { gate2Refusal } from "@/ui/outcomes";
import { refusal } from "@/ui/refusal";
import { GET as deliveryGet } from "@/app/api/v1/deliveries/[deliveryId]/route";

describe("Gate 2 refusals show the current subject or the existing decision (audit4-F057)", () => {
  it("412: the cited and the current digest, nothing substituted", () => {
    expect(gate2Refusal({ ok: false, status: 412, data: { error: "STALE", message: "version 2 of this delivery exists" } }, "a".repeat(64), "b".repeat(64)))
      .toEqual({ kind: "stale", message: "version 2 of this delivery exists", cited: "a".repeat(64), current: "b".repeat(64) });
  });
  it("409: the existing decision, never 'undefined'", () => {
    const r = gate2Refusal({ ok: false, status: 409, data: { status: "already_decided", verdict: "accept", actor_id: U.stephen, decided_at: "2026-10-12T09:00:00Z", decision_id: "d" } }, "a".repeat(64), null);
    expect(r).toEqual({ kind: "decided", message: `Already decided: accept by the project approver at 2026-10-12T09:00:00Z. Retries manufacture nothing.` });
  });
  it("other refusals keep the domain message", () => {
    const other = { ok: false, status: 422, data: { error: "UNPROCESSABLE", message: "not acceptable: x" } };   // the domain message stays, in the detail (AC-55)
    expect(gate2Refusal(other, "a".repeat(64), null)).toEqual({ kind: "message", message: refusal(other, "Not accepted: ") });
  });

  describe("GET /deliveries/:id — the current subject for a stale client", () => {
    let deliveryId: string; let latest: string;
    beforeAll(async () => {
      await boot(); const db = state.db!;
      const q = async (fn: string, args: unknown[]) => (await db.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
      const pkg = (await q("create_package", [state.project, "P", U.stephen, randomUUID()])).package_id;
      const r = await q("create_revision", [pkg, null, JSON.stringify({ spec_set: {}, policy_version: "CONST-SDD-001 v0.3", adr_refs: [], plan: {}, tasks: [{ id: "T" }], criteria: [{ id: "AC-16", text: "t", check: "c" }] }), U.demo, randomUUID()]);
      await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, randomUUID()]);
      await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, randomUUID()]);
      await q("gate1_approve", [r.revision_id, r.content_sha256, U.stephen, randomUUID(), null]);
      const sub = (d: string | null) => q("submit_delivery", [pkg, d, d ? null : "D", r.revision_id, r.content_sha256, "commit", null, null, "[]", "[]", null, U.demo, randomUUID()]);
      const v1 = await sub(null); deliveryId = v1.delivery_id; latest = (await sub(deliveryId)).content_sha256;
    });
    it("200 latest version and digest for a member · 404 non-member · 401 signed out", async () => {
      as(U.stephen);
      const r = await res(deliveryGet(req("GET"), ctx({ deliveryId })));
      expect(r.status).toBe(200); expect(r.body).toMatchObject({ delivery_id: deliveryId, latest_version: 2, latest_content_sha256: latest });
      as(U.outsider); expect((await res(deliveryGet(req("GET"), ctx({ deliveryId })))).status).toBe(404);
      as(null); expect((await res(deliveryGet(req("GET"), ctx({ deliveryId })))).status).toBe(401);
    });
  });
});
