// T-KEYS01-02 deciding evidence, screen part (spec REQ-KEY-02, REQ-KEY-04, REQ-KEY-07; AC-KEY-01, AC-73 screen states; plan §6 rows
// KEY-01 and 73): on the Organization screen's AI tab S sees, per cloud profile, the organization key's state as the server holds
// it (none, saved, invalid, removed with its cause, never a key) and whether member keys are allowed; the key field is a password
// field with autocomplete off; allowing shows the statement about members' own provider accounts before its confirmation, and the
// Allow control stays disabled until S confirms; withdrawing says it removes every member key. Render tests of the server page on
// PGlite (the harness), and of the controls.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import { MemberKeysControl, OrganizationKeyControl } from "@/app/admin/AdminActions";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const cloud = async (name: string) => (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64)) returning id`, [name]))[0].id;
const aiTab = async () => {
  const html = renderToStaticMarkup(await (AdminPage as unknown as (p: unknown) => Promise<ReactElement>)({ searchParams: Promise.resolve({ tab: "ai" }) }));
  return html.slice(html.indexOf('id="ai-keys"'), html.indexOf('id="attestations"'));
};
const STATEMENT = "The organization does not check the training and retention settings of members' own provider accounts.";

beforeAll(boot);

describe("the AI tab shows each cloud profile's key state from the server (REQ-KEY-07, AC-73)", () => {
  it("none, saved, invalid and removed (with its cause), never a key or a ciphertext; a local profile is not listed", async () => {
    as(U.stephen);
    const none = await cloud("k-none"), saved = await cloud("k-saved"), invalid = await cloud("k-invalid"), removed = await cloud("k-removed");
    await q(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ('k-local', 'lmstudio', 'local', 'm', repeat('a', 64))`);
    for (const [p, st] of [[saved, "saved"], [invalid, "invalid"]])
      await q(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by) values ($1, $2, 'organization', 'anthropic', $3, repeat('Q', 40), repeat('R', 16), 1, $4)`,
        [randomUUID(), p, st, U.stephen]);
    await q(`insert into provider_key_events (profile_id, owner_kind, actor_id, event, cause) values ($1, 'organization', $2, 'removed', 'removed_by_owner')`, [removed, U.stephen]);
    const html = await aiTab();
    const item = (name: string) => { const i = html.indexOf(`<strong>${name}</strong>`); return html.slice(i, html.indexOf("</li>", i)); };
    expect(item("k-none")).toMatch(/href="\/help#term-organization">Organization<\/a> key: none saved/);   // the term's first use links to help (T-DAY01-07)
    expect(item("k-saved")).toMatch(/Organization<\/a> key: saved, anthropic, saved /);
    expect(item("k-invalid")).toMatch(/Organization<\/a> key: not accepted by the provider \(invalid\): replace or remove it/);
    expect(item("k-removed")).toMatch(/Organization<\/a> key: removed .*, removed by its owner/);
    expect(html).not.toContain("k-local");
    expect(html).not.toMatch(/QQQQ|RRRR|ciphertext/);
    void none;
  });
  it("a member is refused the AI tab's key view (the page reads it for S only)", async () => {
    expect((await q(`select has_function_privilege('authenticated', 'public.provider_keys_admin_view(uuid)', 'EXECUTE') as ok`))[0]).toEqual({ ok: false });
    await expect(q(`select provider_keys_admin_view($1)`, [U.demo])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
});

describe("S's list of member keys per profile (T-KEYS01-06; REQ-KEY-10)", () => {
  it("names each member with a saved or invalid key and since when, never a key, each with its Remove control", async () => {
    as(U.stephen); const p = await cloud("k-members");
    await q(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by) values ($1, $2, 'member', $3, 'anthropic', 'invalid', repeat('S', 40), repeat('T', 16), 1, $3)`,
      [randomUUID(), p, U.demo]);
    const html = await aiTab();
    const list = html.slice(html.indexOf('aria-label="Member keys for k-members"'));
    expect(list).toMatch(/reviewer\.synthetic@example\.test: not accepted by the provider \(invalid\) /);
    expect(list).toMatch(/<button>Remove the key of reviewer\.synthetic@example\.test<\/button>/);
    expect(html).not.toMatch(/SSSS|TTTT/);
  });
});

describe("the controls (REQ-KEY-02, REQ-KEY-04, REQ-KEY-08; AC-KEY-01)", () => {
  it("the organization key is typed into a password field with autocomplete off; Remove is offered only for a saved or invalid key", () => {
    const none = renderToStaticMarkup(createElement(OrganizationKeyControl, { profileId: "p1", name: "cloud-x", state: "none" }));
    expect(none).toMatch(/<input type="password" autoComplete="off" spellCheck="false" value=""\/>/);
    expect(none).toMatch(/<button type="submit" disabled="">Save key<\/button>/);
    expect(none).not.toContain("Remove key");
    const saved = renderToStaticMarkup(createElement(OrganizationKeyControl, { profileId: "p1", name: "cloud-x", state: "saved" }));
    expect(saved).toContain("Replace key");
    expect(saved).toMatch(/<button type="button">Remove key<\/button>/);
  });
  it("allowing shows the statement first, then the confirmation that refers to it, then a disabled Allow button", () => {
    const html = renderToStaticMarkup(createElement(MemberKeysControl, { profileId: "p1", name: "cloud-x", allowed: false, statement: STATEMENT, statementSha256: "a".repeat(64) }));
    const at = (s: string | RegExp) => html.search(typeof s === "string" ? s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : s);
    expect(at(STATEMENT.replace("'", "&#x27;"))).toBeGreaterThan(-1);
    expect(at(/<input type="checkbox"[^>]*aria-describedby="member-keys-p1"/)).toBeGreaterThan(at(STATEMENT.replace("'", "&#x27;")));
    expect(at(/<button disabled="">Allow member keys for cloud-x<\/button>/)).toBeGreaterThan(at(/<input type="checkbox"/));
  });
  it("withdrawing says it removes every member key, and waits for that confirmation", () => {
    const html = renderToStaticMarkup(createElement(MemberKeysControl, { profileId: "p1", name: "cloud-x", allowed: true, statement: STATEMENT, statementSha256: "a".repeat(64) }));
    expect(html).toContain("withdrawing removes every member key saved for cloud-x");
    expect(html).toMatch(/<button disabled="">Withdraw member keys for cloud-x<\/button>/);
    expect(html).not.toContain("training and retention");
  });
  it("the AI tab shows S the server's statement before the Allow control", async () => {
    as(U.stephen); await cloud("k-statement");
    const html = await aiTab();
    const s = (await q<{ s: string }>(`select member_keys_statement() as s`))[0].s;
    expect(html.indexOf(s.replace(/'/g, "&#x27;"))).toBeGreaterThan(-1);
    expect(html.indexOf("Allow member keys for k-statement")).toBeGreaterThan(html.indexOf(s.replace(/'/g, "&#x27;")));
  });
});
