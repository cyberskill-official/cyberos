// Review of 7977ca3a9 (M-2, M-3). My account's primary action (spec section 13, REQ-UI-03 (3)): the revoke control of the person's
// first valid direction token, and none when no token is valid; the Organization screen's token lists mark none. A register or
// rotate answer with no credential (a retry after a lost answer gets the stored answer, which keeps no credential) says so and
// sends the person to the rotate control, which stays on the identity's row.
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { DirectionTokenList } from "@/ui/DirectionTokens";
import { CREDENTIAL_LOST, IdentityControls, ShownOnce, credentialShown } from "@/app/admin/AdminActions";
import { primaryAction } from "@/ui/steps";
import type { DirectionTokenView } from "@/domain/godActs";
import { GOD_STANDING_RISKS, GOD_STANDING_WORDS_MAX } from "@/domain/god";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const token = (id: string, state: DirectionTokenView["state"]): DirectionTokenView => ({ token_id: id, identity_id: "i", identity_name: "Agent", person_id: "p",
  person: "p@example.test", session_id: "s-1", created_at: "2026-12-01T00:00:00Z", expires_at: "2026-12-30T00:00:00Z", revoked_at: state === "revoked" ? "2026-12-02T00:00:00Z" : null, state });
const primaries = (html: string) => [...html.matchAll(/<li data-token-state="(\w+)">(?:(?!<\/li>)[^])*?data-primary-action="true"/g)].map((m) => m[1]);

describe("My account: the revoke control of the first valid token is the primary action (M-2)", () => {
  it("the first valid token's revoke is marked, once; an expired token before it is not", () => {
    const html = renderToStaticMarkup(createElement(DirectionTokenList, { tokens: [token("a", "expired"), token("b", "valid"), token("c", "valid")], who: "identity" }));
    expect(primaries(html)).toEqual(["valid"]);
    expect(html.match(/data-primary-action="true"/g)).toHaveLength(1);
    expect(html.indexOf('data-primary-action="true"')).toBeGreaterThan(html.indexOf('data-token-state="valid"'));
    expect(primaryAction("my-account", "member", "one of your direction tokens is valid")).toBe("Revoke the first valid token");
  });
  it("no valid token: no primary action; the Organization screen's list marks none", () => {
    expect(renderToStaticMarkup(createElement(DirectionTokenList, { tokens: [token("a", "expired"), token("b", "revoked")], who: "identity" }))).not.toContain("data-primary-action");
    expect(renderToStaticMarkup(createElement(DirectionTokenList, { tokens: [token("b", "valid")], who: "person", cancel: true }))).not.toContain("data-primary-action");
    expect(primaryAction("my-account", "member", "none of your direction tokens is valid")).toBeNull();
  });
});

describe("a register or rotate answer with no credential (M-3)", () => {
  it("the credential when the answer has one; false otherwise", () => {
    expect(credentialShown({ data: { credential: "abc" } })).toBe("abc");
    for (const r of [{ data: {} }, { data: null }, {}, { data: { credential: "" } }]) expect(credentialShown(r)).toBe(false);
  });
  it("says the credential did not arrive and points to the rotate control, which the identity's row keeps", () => {
    const lost = renderToStaticMarkup(createElement(ShownOnce, { credential: false }));
    expect(lost).toContain(CREDENTIAL_LOST.replace(/'/g, "&#x27;"));
    expect(renderToStaticMarkup(createElement(ShownOnce, { credential: null }))).toBe("");
    const row = renderToStaticMarkup(createElement(IdentityControls, { identity: { user_id: "i", name: "Agent", retired_at: null, is_god: false } as never }));
    expect(row).toContain("Rotate the credential of Agent");
  });
  it("the grant to an agent shows the two risks that the application adds, between the box for the owner's words and the approval (T-GOD03-06, REQ-GOD-03)", () => {
    const html = (more = {}) => renderToStaticMarkup(createElement(IdentityControls, { identity: { user_id: "i", name: "Agent", retired_at: null, is_god: false, ...more } as never })).replace(/&#x27;/g, "'");
    const at = [`maxLength="${GOD_STANDING_WORDS_MAX}"`, ...Object.values(GOD_STANDING_RISKS), "Approve the statement and grant the override right to Agent"].map((t) => html().indexOf(t));
    expect(at.every((x) => x > 0)).toBe(true); expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(html({ is_god: true })).not.toContain("data-standing-risks");   // nothing to approve for a holder
  });
});
