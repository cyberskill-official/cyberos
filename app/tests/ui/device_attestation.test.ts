// pairing-attestation-gui (T-PLAN03-07; EVAL-ATTEST-T2; 0010, 0029): a member pairs and attests their workstation in the GUI, no
// browser console. The form lists every statement the server requires for the runtime, as checkboxes, and its submit stays
// disabled until all are ticked and a configuration digest is given; the statement keys equal the server's attestation_statements.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { AttestForm, DeviceControls, PairingCode } from "@/app/devices/DeviceActions";
import { attestationStatements } from "@/ui/attestation";
import { AttestationList } from "@/app/admin/AdminActions";
import { open } from "../db";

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
    expect(same).toContain("This records the attestation of device <strong>mac-lmstudio</strong> only, <code>d1</code>."); expect(same).not.toContain("replaces");
    expect(same).toMatch(/<option value="lmstudio" selected="">/); expect(same).toMatch(/<select aria-describedby="attest-for-d1"/); expect(same).toContain('<p id="attest-for-d1">');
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
