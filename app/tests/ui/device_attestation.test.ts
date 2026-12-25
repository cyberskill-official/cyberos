// pairing-attestation-gui (T-PLAN03-07; EVAL-ATTEST-T2; 0010, 0029): a member pairs and attests their workstation in the GUI, no
// browser console. The form lists every statement the server requires for the runtime, as checkboxes, and its submit stays
// disabled until all are ticked and a configuration digest is given; the statement keys equal the server's attestation_statements.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID, createHash } from "node:crypto";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { AttestForm, DeviceControls, PairingCode } from "@/app/devices/DeviceActions";
import DevicesPage from "@/app/devices/page";
import { attestationEnds, attestationStatements, noAttestationText, revokedDeviceText } from "@/ui/attestation";
import { AttestationList } from "@/app/admin/AdminActions";
import { open, U } from "../db";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

describe("workstation pairing and attestation in the GUI", () => {
  it("the statement keys are exactly the server's, per runtime", async () => {
    const db = await open();
    for (const rt of ["lmstudio", "ollama"] as const) {
      const server = (await db.query<{ k: string[] }>(`select attestation_statements($1) as k`, [rt])).rows[0].k;
      expect(attestationStatements(rt).map(([k]) => k)).toEqual(server);
    }
  });
  it("the attest form shows each LM Studio statement as a checkbox, the digest field, and a disabled submit", () => {
    const html = renderToStaticMarkup(createElement(AttestForm, { deviceId: "d1", name: "mac-lmstudio" }));
    expect(html).toMatch(/<form aria-label="Attest mac-lmstudio">/);
    expect(html.match(/<input type="checkbox"/g)).toHaveLength(attestationStatements("lmstudio").length);
    expect(html).toContain("LM Link is off");
    expect(html).toMatch(/<input[^>]*pattern="\[0-9a-f\]\{64\}"/);
    expect(html).toMatch(/<button type="submit" disabled="">Record the attestation of mac-lmstudio<\/button>/);
  });
  it("the form names its device, ties that note to the runtime choice, and starts on the current runtime", () => {
    const same = renderToStaticMarkup(createElement(AttestForm, { deviceId: "d1", name: "mac-lmstudio", current: "lmstudio" }));
    expect(same).toContain('This records the attestation of device <strong>mac-lmstudio</strong> only, <details class="app-inline-block"><summary>device record</summary><code>d1</code></details>.'); expect(same).not.toContain("replaces");
    expect(same).toMatch(/<option value="lmstudio" selected="">/); expect(same).toMatch(/<select aria-describedby="attest-for-d1"/); expect(same).toContain('<div id="attest-for-d1">');
    const other = renderToStaticMarkup(createElement(AttestForm, { deviceId: "d1", name: "mac-lmstudio", current: "ollama" }));
    expect(other).toMatch(/<option value="ollama" selected="">/);   // starts on the current runtime, so no replacement by default
  });
  it("pairing offers a code button; device controls offer revocation, and attestation revocation only when one is current", () => {
    expect(renderToStaticMarkup(createElement(PairingCode))).toContain("<button>Get a pairing code</button>");
    const none = renderToStaticMarkup(createElement(DeviceControls, { deviceId: "d1", name: "mac", attestationId: null }));
    expect(none).toContain("Revoke device mac"); expect(none).not.toContain("Revoke the attestation");
    expect(renderToStaticMarkup(createElement(DeviceControls, { deviceId: "d1", name: "mac", attestationId: "a1" }))).toContain("Revoke the attestation of mac");
  });
  it("the administration list offers Revoke on a current attestation only, named by device and owner, with one result region (REQ-AI-14)", () => {
    const row = (id: string, state: string) => ({ id, device: "mac", owner: "o@example.test", text: `mac — ${state}`, current: state === "current" });
    const html = renderToStaticMarkup(createElement(AttestationList, { rows: [row("a1", "current"), row("a2", "expired"), row("a3", "revoked")] }));
    expect(html.match(/<button/g)).toHaveLength(1);
    expect(html).toMatch(/<button aria-label="Revoke attestation of mac, owned by o@example\.test">Revoke attestation<\/button>/);
    expect(html.match(/role="status"/g)).toHaveLength(1);
  });
});

// REC-AUDIT-005 db-discovery-ai-3#7 (spec section 13: an unavailable state with its reason): a device without a current attestation
// showed "not attested, or the attestation expired" whatever happened, so a revocation by an organization owner looked like an
// expiry. The owner's page now says never attested, revoked (when, by whom) or expired (when).
describe("why a device has no current attestation", () => {
  const at = (iso: string) => `at ${iso}`;
  const row = (o: Partial<{ attested_at: string; expires_at: string | null; revoked_at: string | null; revoked_by: string | null }>) =>
    ({ attested_at: "2026-10-01T00:00:00.000Z", expires_at: null, revoked_at: null, revoked_by: null, ...o });
  it("the sentence for each state; the end is the expiry, at most 30 days after attesting", () => {
    expect(noAttestationText(null, "me", at)).toBe("never attested");
    expect(noAttestationText(row({ revoked_at: "2026-10-05T00:00:00.000Z", revoked_by: "me" }), "me", at)).toBe("attestation revoked at 2026-10-05T00:00:00.000Z by you");
    expect(noAttestationText(row({ revoked_at: "2026-10-05T00:00:00.000Z", revoked_by: "s" }), "me", at)).toBe("attestation revoked at 2026-10-05T00:00:00.000Z by an organization owner");
    expect(noAttestationText(row({ expires_at: "2026-10-10T00:00:00.000Z" }), "me", at)).toBe("attestation expired at 2026-10-10T00:00:00.000Z");
    expect(noAttestationText(row({}), "me", at)).toBe("attestation expired at 2026-10-31T00:00:00.000Z");
    expect(attestationEnds(row({ expires_at: "2027-01-01T00:00:00.000Z" }))).toBe("2026-10-31T00:00:00.000Z");
  });
  it("a revoked device names who revoked it, or says that it is not recorded (state audit L-9)", () => {
    const text = (by: string | null) => revokedDeviceText({ revoked_at: "2026-10-05T00:00:00.000Z", revoked_by: by }, "me", at);
    expect(text("me")).toBe("revoked at 2026-10-05T00:00:00.000Z by you");
    expect(text("s")).toBe("revoked at 2026-10-05T00:00:00.000Z by an organization owner or a holder of the override right");
    expect(text(null)).toBe("revoked at 2026-10-05T00:00:00.000Z; who did it is not recorded");
  });
  it("the owner's page says it per device", async () => {
    await boot();
    const h = (x: string) => createHash("sha256").update(x).digest("hex");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
    const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
    const statements = Object.fromEntries((await state.db!.query<{ k: string[] }>(`select attestation_statements('ollama') as k`)).rows[0].k.map((k) => [k, true]));
    const pair = async (name: string) => (await q("pair_device", [(await q("create_pairing_code", [U.demo, randomUUID()])).code, name, h(`token-${name}`)])).device_id;
    const attest = async (device: string) => (await q("record_attestation", [device, "ollama", h(`cfg-${device}`), JSON.stringify(statements), null, U.demo, randomUUID()])).attestation_id;
    await pair("never-mac");
    await q("revoke_attestation", [await attest(await pair("own-revoked")), U.demo, randomUUID()]);
    await q("revoke_attestation", [await attest(await pair("admin-revoked")), U.stephen, randomUUID()]);
    const expired = await attest(await pair("expired-mac"));
    // past its expiry: the row guard (0074) allows no such UPDATE, so it is lifted for this one backdate only (as attestation_listing.test.ts)
    await state.db!.exec("begin; alter table device_attestations disable trigger device_attestations_guard");
    await state.db!.query(`update device_attestations set attested_at = now() - interval '31 days', expires_at = now() - interval '1 day' where id = $1`, [expired]);
    await state.db!.exec("alter table device_attestations enable trigger device_attestations_guard; commit");
    await q("revoke_device", [await pair("gone-mac"), U.demo, randomUUID()]);
    as(U.demo);
    const html = renderToStaticMarkup(await DevicesPage());
    const line = (name: string) => html.slice(html.indexOf(`<strong>${name}</strong>`)).split("<button")[0];
    expect(line("never-mac")).toContain("never attested: protected content cannot use it");   // T-UX01-09: no tier code on screen
    expect(line("own-revoked")).toMatch(/attestation revoked [^<]+ by you: protected content cannot use it/);
    expect(line("admin-revoked")).toMatch(/attestation revoked [^<]+ by an organization owner: protected content/);
    expect(line("expired-mac")).toMatch(/attestation expired [^<]+: protected content cannot use it/);
    expect(html).not.toContain("not attested, or the attestation expired");
    expect(html.slice(html.indexOf("<strong>gone-mac</strong>")).split("</li>")[0]).toMatch(/revoked [^<]+ by you$/);
  });
});
