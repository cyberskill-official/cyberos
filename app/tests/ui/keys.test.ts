// T-KEYS01-03 deciding evidence, screen part (spec REQ-KEY-03, REQ-KEY-07, REQ-UI-03 to REQ-UI-05; AC-KEY-01 member part, AC-73
// screen states, AC-68, AC-70; plan §6 rows KEY-01, 73, 68 and 70): My AI keys shows each of the person's slots in the state the
// server holds (none, saved, invalid, removed with its cause in the history), read again after each change; the key field is a
// password field with autocomplete off; the frame links My AI keys only while an enabled profile allows member keys; the screen
// has the frame, one title, a sentence of purpose, at most one primary action (exactly one, on the first allowed profile without a
// key, where PRIMARY_ACTIONS gives one), at most five sections and no wording finding. Render tests of the server page on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import KeysPage from "@/app/keys/page";
import Home from "@/app/page";
import { KeyControl } from "@/app/keys/KeyActions";
import { Frame } from "@/ui/Shell";
import { primaryAction } from "@/ui/steps";
import type { MyKeysView } from "@/domain/keys";
import { wordingProblems } from "../../e2e/support/wording";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const cloud = async (name: string, enabled = true) => (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), $2) returning id`, [name, enabled]))[0].id;
const setAllowed = (p: string, on: boolean) => q(`select set_member_keys($1, $2, case when $2 then encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') end, $3, gen_random_uuid())`, [p, on, U.stephen]);
const page = async () => renderToStaticMarkup(await (KeysPage as unknown as () => Promise<ReactElement>)());
const item = (html: string, name: string) => { const i = html.indexOf(`data-profile="${name}"`); return i < 0 ? "" : html.slice(i, html.indexOf("</li>", i)); };
const keyState = (html: string, name: string) => /data-key-state="([^"]+)"/.exec(item(html, name))?.[1];
const section = (html: string, title: string) => { const i = html.indexOf(`<h2>${title}</h2>`); return html.slice(i, html.indexOf("</section>", i)); };
const primaries = (html: string) => [...html.matchAll(/<button[^>]*data-primary-action="true"[^>]*>([^<]*)</g)];

/** Plan §6 row 68 on the rendered screen (the markers of e2e/support/structure): the frame with My work, My workstation and
 *  sign-out; one title; a sentence of purpose; at most one primary action with the primary look, exactly one where `act`; at most
 *  five top-level sections outside expandable detail. */
function structure(html: string, act: boolean): string[] {
  const out: string[] = [];
  const frame = /<header data-app-frame[\s\S]*?<\/header>/.exec(html)?.[0] ?? "";
  if (!frame.includes('href="/"') || !frame.includes('href="/devices"') || !frame.includes('data-sign-out')) out.push("no frame");
  if ((html.match(/<h1[ >]/g) ?? []).length !== 1) out.push("not one title");
  if (!/<p data-purpose="true">[^<]+<\/p>/.test(html)) out.push("no sentence of purpose");
  const p = primaries(html);
  if (p.length > 1) out.push("more than one primary action");
  if (act && p.length === 0) out.push("no primary action where the viewer may act");
  for (const m of p) if (!/class="cs-button"/.test(m[0]) || !/data-variant="primary"/.test(m[0])) out.push("primary without the primary look");
  if ((html.replace(/<details[\s\S]*?<\/details>/g, "").match(/<h2>/g) ?? []).length > 5) out.push("more than five sections");
  return out;
}
/** Plan §6 row 70 on the rendered screen (the rules of e2e/support/wording): headings, button names and the visible text outside a
 *  closed <details> body. */
function wording(html: string): string[] {
  const strip = (s: string) => s.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  const headings = [...html.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => strip(m[2]));
  const buttons = [...html.matchAll(/<button[^>]*>([\s\S]*?)<\/button>/g)].map((m) => strip(m[1]));
  const text = strip(html.replace(/<details[^>]*>\s*(?:<summary[^>]*>([\s\S]*?)<\/summary>)?[\s\S]*?<\/details>/g, " $1 "));
  return wordingProblems({ headings, buttons, text });
}

beforeAll(boot);

describe("the frame links My AI keys only while an enabled profile allows member keys (REQ-UI-03 (1), REQ-KEY-03)", () => {
  it("the frame component shows the link only when told", () => {
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], account: "m@example.test", owner: false }))).not.toContain('href="/keys"');
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], account: "m@example.test", owner: false, keys: true }))).toContain('href="/keys">My AI keys</a>');
  });
  it("read from the server: absent, present once allowed, absent when the profile is disabled or member keys are withdrawn", async () => {
    as(U.demo);
    // the frame of My AI keys (frameData) and of My work, which builds its own frame: the same answer on both
    const linked = (html: string) => /<header data-app-frame[\s\S]*?<\/header>/.exec(html)![0].includes('href="/keys">My AI keys</a>');
    const link = async () => {
      // My work rendered for the person waiting (the harness reads one row of a set-returning view; the link is everyone's)
      as(U.pending); const home = renderToStaticMarkup(await Home({})); as(U.demo);
      const both = [linked(await page()), linked(home)];
      expect(both[0]).toBe(both[1]);
      return both[0];
    };
    expect(await link()).toBe(false);
    const p = await cloud("frame-profile");
    expect(await link()).toBe(false);
    await setAllowed(p, true);
    expect(await link()).toBe(true);
    const enable = (on: boolean) => q(`select set_profile_enabled($1, $2, case when $2 then encode(sha256(convert_to(profile_conditions(), 'UTF8')), 'hex') end, $3, gen_random_uuid())`, [p, on, U.stephen]);
    await enable(false);
    expect(await link()).toBe(false);
    await enable(true);
    expect(await link()).toBe(true);
    await setAllowed(p, false);
    expect(await link()).toBe(false);
  });
});

describe("each slot state is loaded from the server (REQ-KEY-07, AC-73)", () => {
  it("none, saved, invalid and removed (with its cause, in the history), each read again after the change; never a key", async () => {
    as(U.demo);
    const p = await cloud("state-profile"); await setAllowed(p, true);
    expect(keyState(await page(), "state-profile")).toBe("none");
    expect(item(await page(), "state-profile")).toContain("Your key: none saved");
    expect(section(await page(), "Key history")).toContain("No key of yours has been saved yet.");
    const id = randomUUID();
    await q(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by) values ($1, $2, 'member', $3, 'anthropic', 'saved', repeat('Q', 40), repeat('R', 16), 1, $3)`, [id, p, U.demo]);
    await q(`insert into provider_key_events (profile_id, owner_kind, owner_user, actor_id, event) values ($1, 'member', $2, $2, 'saved')`, [p, U.demo]);
    let html = await page();
    expect(keyState(html, "state-profile")).toBe("saved");
    expect(item(html, "state-profile")).toMatch(/Your key: saved \d/);
    expect(item(html, "state-profile")).toContain("anthropic");
    expect(section(html, "Key history")).toMatch(/state-profile, key saved/);
    await q(`update provider_keys set state = 'invalid' where id = $1`, [id]);
    html = await page();
    expect(keyState(html, "state-profile")).toBe("invalid");
    expect(item(html, "state-profile")).toContain("not accepted by the provider (invalid): replace or remove it");
    await q(`delete from provider_keys where id = $1`, [id]);
    await q(`insert into provider_key_events (profile_id, owner_kind, owner_user, actor_id, event, cause, at) values ($1, 'member', $2, $2, 'removed', 'removed_by_owner', now() + interval '1 second')`, [p, U.demo]);
    html = await page();
    expect(keyState(html, "state-profile")).toBe("removed");
    expect(item(html, "state-profile")).toMatch(/Your key: removed .*, removed by its owner/);
    expect(section(html, "Key history")).toMatch(/state-profile, key removed, removed by its owner/);
    expect(html).not.toMatch(/QQQQ|RRRR|ciphertext|nonce/);
  });
  it("another person's slot and history are not shown; a profile that no longer allows member keys keeps the history only", async () => {
    const p = await cloud("others-profile"); await setAllowed(p, true);
    await q(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by) values ($1, $2, 'member', $3, 'anthropic', 'saved', repeat('Q', 40), repeat('R', 16), 1, $3)`, [randomUUID(), p, U.stephen]);
    await q(`insert into provider_key_events (profile_id, owner_kind, owner_user, actor_id, event) values ($1, 'member', $2, $2, 'saved')`, [p, U.stephen]);
    as(U.demo);
    expect(keyState(await page(), "others-profile")).toBe("none");
    expect(section(await page(), "Key history")).not.toContain("others-profile");
    as(U.stephen);
    expect(keyState(await page(), "others-profile")).toBe("saved");
    await setAllowed(p, false);   // withdrawal removes it, cause withdrawn (REQ-KEY-02)
    const html = await page();
    expect(keyState(html, "others-profile")).toBe("removed");
    expect(item(html, "others-profile")).toContain("Members&#x27; own keys are not allowed for this profile now.");
    expect(item(html, "others-profile")).not.toContain('type="password"');
    expect(section(html, "Key history")).toContain("others-profile, key removed, removed when the organization owner withdrew member keys for this profile");
  });
  it("an unadmitted person is told why, with the frame, and sees no key", async () => {
    as(U.pending);
    const html = await page();
    expect(html).toContain("data-app-frame");
    expect(html).toContain("Your account is not admitted now, so you cannot save a key. Ask your organization owner to admit it.");
    expect(html).not.toContain('type="password"');
  });
});

describe("the controls (REQ-KEY-03, REQ-KEY-08)", () => {
  it("the key is typed into a password field with autocomplete off; Remove is offered only for a saved or invalid key", () => {
    const none = renderToStaticMarkup(createElement(KeyControl, { profileId: "p1", name: "cloud-x", state: "none", allowed: true }));
    expect(none).toMatch(/<input type="password" autoComplete="off" spellCheck="false" value=""\/>/);
    expect(none).toMatch(/<button type="submit" disabled="">Save key<\/button>/);
    expect(none).not.toContain("Remove key");
    const saved = renderToStaticMarkup(createElement(KeyControl, { profileId: "p1", name: "cloud-x", state: "saved", allowed: true }));
    expect(saved).toContain("Replace key");
    expect(saved).toMatch(/<button type="button">Remove key<\/button>/);
    const notAllowed = renderToStaticMarkup(createElement(KeyControl, { profileId: "p1", name: "cloud-x", state: "invalid", allowed: false }));
    expect(notAllowed).not.toContain('type="password"');
    expect(notAllowed).toContain("Remove key");
  });
});

describe("structure and wording (plan §6 rows 68 and 70; AC-68, AC-70)", () => {
  it("the declared primary action: the first allowed profile without a key; none once each has one", async () => {
    expect(primaryAction("my-ai-keys", "member", "an allowed profile has no key")).toBe("Save a key for the first allowed profile without one");
    expect(primaryAction("my-ai-keys", "member", "every allowed profile has a key")).toBeNull();
    as(U.demo);
    const a = await cloud("struct-a"), b = await cloud("struct-b");
    for (const p of [a, b]) await setAllowed(p, true);
    const view = async () => (await q<{ r: MyKeysView }>(`select my_provider_keys_view($1) as r`, [U.demo]))[0].r;
    const firstWithout = async () => (await view()).profiles.find((p) => p.member_keys_allowed && ["none", "removed"].includes(p.slot.state))?.name;
    let html = await page();
    expect(structure(html, true)).toEqual([]);
    expect(wording(html)).toEqual([]);
    const name = (await firstWithout())!;
    expect(primaries(item(html, name))).toHaveLength(1);
    expect(primaries(html)[0][1]).toBe("Save key");
    // every allowed profile gets a key: no primary action
    for (const p of (await view()).profiles.filter((x) => x.member_keys_allowed && x.slot.state !== "saved" && x.slot.state !== "invalid"))
      await q(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by) values ($1, $2, 'member', $3, 'anthropic', 'saved', repeat('Q', 40), repeat('R', 16), 1, $3)`, [randomUUID(), p.profile_id, U.demo]);
    expect(await firstWithout()).toBeUndefined();
    html = await page();
    expect(primaries(html)).toHaveLength(0);
    expect(structure(html, false)).toEqual([]);
    expect(wording(html)).toEqual([]);
  });
  it("the empty and not-admitted screens pass too", async () => {
    as(U.pending);
    const waiting = await page();
    expect(structure(waiting, false)).toEqual([]);
    expect(wording(waiting)).toEqual([]);
    // nothing allowed and no history: the empty state says nothing is needed
    await q(`insert into users (id, email, admitted_at) values ('00000000-0000-4000-8000-0000000000b1', 'fresh@example.test', now())`);
    for (const r of await q<{ id: string }>(`select id from profiles where member_keys_allowed(id)`)) await setAllowed(r.id, false);
    as("00000000-0000-4000-8000-0000000000b1");
    const empty = await page();
    expect(empty).toContain("No AI profile allows members&#x27; own keys now, so nothing is needed from you here.");
    expect(structure(empty, false)).toEqual([]);
    expect(wording(empty)).toEqual([]);
  });
  it("self-test: a seeded second primary, a sixth section and a one-word button are found", () => {
    const seeded = `<header data-app-frame><a href="/"></a><a href="/devices"></a><div data-sign-out=""></div></header><main><h1>T</h1><p data-purpose="true">x</p>`
      + `<button class="cs-button" data-variant="primary" data-primary-action="true">Save key</button><button class="cs-button" data-variant="primary" data-primary-action="true">Save key</button>`
      + "<h2>a</h2>".repeat(6) + "<button>Declare</button></main>";
    expect(structure(seeded, true)).toEqual(["more than one primary action", "more than five sections"]);
    expect(wording(seeded)).toEqual(['button named by one word: "Declare"']);
  });
});
