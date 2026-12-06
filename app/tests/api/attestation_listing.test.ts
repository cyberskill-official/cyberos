// T-STATE01-07 deciding evidence: AC-63 (REQ-AI-14, REQ-ACC-03; migration 0108; plan §6 row 63). S lists every paired device's
// attestations with one derived state (current, superseded, expired, revoked with who and when) through GET /api/v1/admin/attestations
// and on the administration screen, and revokes a current one there; it is then shown revoked and current_attestation no longer
// returns it. A signed-in user who is not S is refused (403, the screen too) and a signed-out caller 401. The listing's keys are
// identifiers only: no project content, no statement text. A device's owner still revokes their own.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID, createHash } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { GET as listRoute } from "@/app/api/v1/admin/attestations/route";
import { DELETE as revokeRoute } from "@/app/api/v1/attestations/[attestationId]/route";
import { ATTESTATION_STATES, type AttestationRow } from "@/domain/connector";
import AdminPage from "@/app/admin/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const h = (s: string) => createHash("sha256").update(s).digest("hex");
const q = async (fn: string, args: unknown[]) =>
  (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const STATEMENTS = { loopback_only: true, no_cloud_models: true, no_tool_integrations: true, chat_storage_off: true, logs_within_7_days: true,
  no_synced_copies: true, loss_reported_as_incident: true, ollama_host_loopback: true, not_signed_in_cloud: true, no_api_key: true, context_set_explicitly: true };
const pair = async (owner: string, name: string) =>
  (await q("pair_device", [(await q("create_pairing_code", [owner, randomUUID()])).code, name, h(`token-${name}`)])).device_id;
const attest = async (device: string, owner: string) =>
  (await q("record_attestation", [device, "ollama", h(`cfg-${device}`), JSON.stringify(STATEMENTS), null, owner, randomUUID()])).attestation_id;
const list = () => res(listRoute(req("GET")));
const revoke = (id: string) => res(revokeRoute(req("DELETE", undefined, `http://test.local/api/v1/attestations/${id}?requestId=${randomUUID()}`), ctx({ attestationId: id })));
const byId = (rows: AttestationRow[]) => Object.fromEntries(rows.map((r) => [r.attestation_id, r]));
const KEYS = ["attestation_id", "device_id", "device_name", "owner_id", "owner_email", "runtime", "config_sha256", "attested_at", "expires_at",
  "state", "revoked_at", "revoked_by", "revoked_by_email"];
let devA: string; let devB: string; let devC: string; let superseded: string; let current: string; let expired: string; let revoked: string;

beforeAll(async () => {
  await boot();
  devA = await pair(U.demo, "demo-mac"); devB = await pair(U.demo, "demo-old"); devC = await pair(U.stephen, "s-mac");
  superseded = await attest(devA, U.demo); current = await attest(devA, U.demo);
  expired = await attest(devB, U.demo);
  // an attestation past its expiry: the row guard (0074) allows no such UPDATE, so it is lifted for this one backdate only
  await state.db!.exec("begin; alter table device_attestations disable trigger device_attestations_guard");
  await state.db!.query(`update device_attestations set attested_at = now() - interval '31 days', expires_at = now() - interval '1 day' where id = $1`, [expired]);
  await state.db!.exec("alter table device_attestations enable trigger device_attestations_guard; commit");
  revoked = await attest(devC, U.stephen); await q("revoke_attestation", [revoked, U.stephen, randomUUID()]);
});

describe("GET /api/v1/admin/attestations (AC-63)", () => {
  it("S lists every device's attestations, newest first, each with one of the four states", async () => {
    as(U.stephen);
    const r = await list(); expect(r.status).toBe(200);
    const rows = r.body.attestations as AttestationRow[];
    const m = byId(rows);
    expect(Object.fromEntries([superseded, current, expired, revoked].map((id) => [id, m[id]?.state])))
      .toEqual({ [superseded]: "superseded", [current]: "current", [expired]: "expired", [revoked]: "revoked" });
    expect(m[current]).toMatchObject({ device_id: devA, device_name: "demo-mac", owner_id: U.demo, owner_email: "reviewer.synthetic@example.test", runtime: "ollama", config_sha256: h(`cfg-${devA}`) });
    expect(m[revoked]).toMatchObject({ revoked_by: U.stephen, revoked_by_email: "approver.synthetic@example.test" }); expect(m[revoked].revoked_at).not.toBeNull();
    expect(Date.parse(m[expired].expires_at)).toBeLessThan(Date.now());
    const at = rows.map((x) => Date.parse(x.attested_at)); expect(at).toEqual([...at].sort((a, b) => b - a));
  });
  it("the response's keys are exactly the identifier fields: no project content, no statement text", async () => {
    as(U.stephen);
    const r = await list();
    expect(Object.keys(r.body)).toEqual(["attestations"]);
    for (const row of r.body.attestations) expect(Object.keys(row).sort()).toEqual([...KEYS].sort());
    expect(JSON.stringify(r.body)).not.toMatch(/loopback_only|statements/);
  });
  it("a signed-in user who is not S is refused 403, a signed-out caller 401", async () => {
    as(U.demo); expect((await list()).status).toBe(403);
    as(null); expect((await list()).status).toBe(401);
  });
  it("S revokes a current one: it is listed revoked with who and when, and current_attestation no longer returns it", async () => {
    as(U.stephen);
    expect((await q("current_attestation", [devA]) as unknown as { id: string }).id).toBe(current);
    expect((await revoke(current)).status).toBe(200);
    const row = byId((await list()).body.attestations)[current];
    expect(row).toMatchObject({ state: "revoked", revoked_by: U.stephen, revoked_by_email: "approver.synthetic@example.test" });
    expect(row.revoked_at).not.toBeNull();
    expect(await q("current_attestation", [devA])).toBeNull();
  });
  it("a device's owner still revokes their own device's current attestation", async () => {
    as(U.demo);
    const again = await attest(devA, U.demo);
    expect((await revoke(again)).status).toBe(200);
    as(U.stephen);
    expect(byId((await list()).body.attestations)[again]).toMatchObject({ state: "revoked", revoked_by: U.demo });
  });
  it("the four states are declared once: the function derives exactly ATTESTATION_STATES", async () => {
    const def = (await state.db!.query<{ d: string }>(`select pg_get_functiondef('attestation_listing(uuid)'::regprocedure) as d`)).rows[0].d;
    const derived = [...def.matchAll(/(?:then|else) '(\w+)'/g)].map((x) => x[1]);
    expect([...derived].sort()).toEqual([...ATTESTATION_STATES].sort());
  });
});

describe("the administration screen lists the attestations (AC-63, REQ-UI-01, REQ-UI-02)", () => {
  const admin = async () => renderToStaticMarkup(await AdminPage());
  it("S sees each attestation with its state in plain words and a Revoke control on a current one only", async () => {
    as(U.demo); const live = await attest(devA, U.demo);
    as(U.stephen);
    const html = await admin();
    const section = /<section id="attestations">[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
    expect(section).toContain("demo-mac"); expect(section).toContain("reviewer.synthetic@example.test");
    for (const words of ["current", "replaced by a newer attestation", "expired", "revoked"]) expect(section).toContain(words);
    expect(section.match(/<button[^>]*aria-label="Revoke attestation of [^"]*"/g)).toHaveLength(1);
    expect(section).toMatch(/aria-label="Revoke attestation of demo-mac, owned by reviewer\.synthetic@example\.test"/);
    expect(section).toMatch(/role="status"/);
    expect(section).not.toMatch(/\b(C|DEC|AC|REQ)-\d/);
    expect(live).toBeTruthy();
  });
  it("a failed read is stated, not shown as an empty list", async () => {
    as(U.stephen);
    await state.db!.exec("alter function attestation_listing(uuid) rename to attestation_listing_off");
    try { expect(await admin()).toContain("The attestation list is unavailable right now."); }
    finally { await state.db!.exec("alter function attestation_listing_off(uuid) rename to attestation_listing"); }
  });
  it("anyone else is refused the screen", async () => {
    as(U.demo);
    await expect(admin()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;403" });
  });
});

// REC-AUDIT-006 DB1-1 (migration 0160): an unpaired device is no longer a paired device. Its last attestation is not its current
// attestation, and the listing (REQ-AI-14: "every paired device") and the screen leave it out, so no revoke control is shown for it.
describe("an attestation of a revoked device (REC-AUDIT-006 DB1-1)", () => {
  it("revoke_device ends the current attestation for every reader: current_attestation, the listing and the screen", async () => {
    const dev = await pair(U.demo, "demo-gone"); const att = await attest(dev, U.demo);
    as(U.stephen);
    expect((await q("current_attestation", [dev]) as unknown as { id: string }).id).toBe(att);
    expect(byId((await list()).body.attestations)[att]?.state).toBe("current");
    await q("revoke_device", [dev, U.demo, randomUUID()]);
    expect(await q("current_attestation", [dev])).toBeNull();
    const rows = (await list()).body.attestations as AttestationRow[];
    expect(rows.filter((r) => r.device_id === dev)).toEqual([]);
    expect(renderToStaticMarkup(await AdminPage())).not.toContain("demo-gone");
  });
  it("end_admission revokes the person's devices, and their attestations leave the listing too", async () => {
    const before = (await list()).body.attestations as AttestationRow[];
    const devices = (await state.db!.query<{ id: string }>(`select id from devices where user_id = $1 and revoked_at is null`, [U.demo])).rows.map((r) => r.id);
    expect(before.some((r) => devices.includes(r.device_id))).toBe(true);
    // the same column end_admission sets (snapshot: update devices set revoked_at = now() where user_id = p_user)
    await state.db!.query(`update devices set revoked_at = now() where user_id = $1 and revoked_at is null`, [U.demo]);
    as(U.stephen);
    const after = (await list()).body.attestations as AttestationRow[];
    expect(after.filter((r) => devices.includes(r.device_id))).toEqual([]);
    for (const d of devices) expect(await q("current_attestation", [d])).toBeNull();
    expect(after.length).toBeGreaterThan(0);   // S's own device (s-mac) stays listed
  });
});
