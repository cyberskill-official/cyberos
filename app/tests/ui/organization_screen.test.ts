// T-UX01-08 (plan §6 row 68; REQ-UI-04, AC-68 on this screen): Organization in four tabs — People (admission, the rule-override
// right, the owner handover), Projects (create, approver and evidence reviewer), AI (profiles, attestations), Maintenance (recovery
// mode, updates, recovery import, remote MCP, owner recovery, and the seed load in expandable detail) — all in the markup, the others hidden; admitting the first person waiting is the
// one primary action, none when nobody waits; /admin#admission still lands on admission (the People tab is the default).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { randomUUID } from "node:crypto";
import { boot, as, req, serverMock, state } from "../api/_harness";
import { U, withRollback } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import Home from "@/app/page";
import { POST as grantRight } from "@/app/api/v1/admin/god/grants/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const page = async (tab?: string) => renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab }) }));
const shown = (html: string, t: string) => !new RegExp(`aria-label="${t} tab" hidden=""`).test(html);
const primaries = (html: string) => [...html.matchAll(/<button[^>]*data-primary-action="true"[^>]*>([^<]*)</g)].map((m) => m[1]);

describe("the Organization screen (PGlite)", () => {
  beforeAll(async () => { await boot(); as(U.stephen); });

  it("four tabs, People shown first with admission, the others in the markup hidden", async () => {
    const html = await page();
    expect(html).toContain("<h1>Organization</h1>");
    for (const t of ["People", "Projects", "AI", "Maintenance"]) expect(html).toContain(`>${t}</a>`);
    expect(["People", "Projects", "AI", "Maintenance"].map((t) => shown(html, t))).toEqual([true, false, false, false]);
    expect(html).toMatch(/aria-label="People tab">[\s\S]*<section id="admission">/);   // /admin#admission lands on it
    for (const h of ["Rule override right", "Owner handover"]) expect(html).toMatch(new RegExp(`aria-label="People tab">[\\s\\S]*<h2>${h}</h2>[\\s\\S]*aria-label="Projects tab"`));
  });

  it("the override right and the identities are described as the rules are since SPEC v0.38 (REQ-GOD-01, REQ-GOD-02, REQ-GOD-05; the audit of SDD-GOD-02, GO-3)", async () => {
    const text = (await page()).replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
    for (const s of ["A holder who is not the owner can also grant and revoke it by a GOD act, the owner's own holding included.",
      "It can also change who the organization owner is, also to an agent or service identity.",
      "No GOD act runs before the statement of its risks is approved.",
      "No GOD act changes or deletes an entry of the GOD record, changes the entitlement, or cancels a pending owner recovery.",
      "It is not admitted and is not the organization owner, unless an override act makes it so.",
      "each keeps it, you too, until it is revoked, and the new owner holds it as owner from the handover."]) expect(text).toContain(s);
    for (const wrong of ["except three", "only the organization owner grants", "never the organization owner", "never admitted", "until the new owner revokes it"]) expect(text).not.toContain(wrong);
  });

  it("admitting the first person waiting is the one primary action", async () => {
    const html = await page();
    expect(html).toContain("One person waits for admission.");
    expect(primaries(html)).toEqual(["Admit this person"]);   // T-DAY01-09 (DEC-314, Q5)
    expect(html).toMatch(/aria-label="Admit pending@example\.test" class="cs-button" data-variant="primary" data-primary-action="true"/);
  });

  it("Maintenance has five sections, and the closed line of the seed load names its state (REQ-UI-03 (4))", async () => {
    const tab = async () => (await page("maintenance")).split('aria-label="Maintenance tab"')[1].split('aria-label="Modules tab"')[0];
    const line = (html: string) => /<details id="seed-load"([^>]*)><summary>([^<]*)<\/summary>/.exec(html)?.slice(1);
    const html = await tab();
    expect([...html.matchAll(/<h2>([^<]*)<\/h2>/g)].map((m) => m[1])).toEqual(["Recovery mode", "Updates", "Recovery import", "Remote MCP", "Owner recovery"]);
    expect(line(html)).toEqual([' class="app-reveal"', "Seed load: not loaded"]);
    const q = (sql: string, p: unknown[] = []) => state.db!.query(sql, p);
    // a read that fails opens the detail
    await q(`alter function bootstrap_load_view(uuid) rename to bootstrap_load_view_away`);
    try {
      const failed = await tab();
      expect(line(failed)).toEqual([' class="app-reveal" open=""', "Seed load: state unavailable"]);
      expect(failed).toContain("The state of the seed load is unavailable right now; try again shortly.");
    } finally { await q(`alter function bootstrap_load_view_away(uuid) rename to bootstrap_load_view`); }
    await q("begin");
    try {
      await q(`insert into bootstrap_loads (bundle_sha256, source_commit, project_id, loaded_by, result, request_id)
        values (repeat('a', 64), repeat('b', 40), $1, $2, '{"rows": {"decisions": 3}}', $3)`, [state.project, U.stephen, randomUUID()]);
      const loaded = await tab();
      expect(line(loaded)).toEqual([' class="app-reveal"', "Seed load: loaded"]);
      expect(loaded).toContain("3 decisions");
    } finally { await q("rollback"); }
  });

  it("each other tab is the same address with its query value", async () => {
    for (const [tab, label, heading] of [["projects", "Projects", "Project roles"], ["ai", "AI", "AI profiles"], ["maintenance", "Maintenance", "Recovery mode"]]) {
      const html = await page(tab);
      expect(shown(html, label)).toBe(true);
      expect(shown(html, "People")).toBe(false);
      expect(html).toMatch(new RegExp(`aria-current="page" href="/admin\\?tab=${tab}">${label}</a>`));
      expect(html).toContain(`<h2>${heading}</h2>`);
    }
  });
});

// god03-owner-regrant (REQ-GOD-01: S grants with no act to whomever S chooses; S's holding ends when a GOD act revokes it)
describe("the owner whose own right or admission an override act ended finds the way back on the screen", () => {
  beforeAll(async () => { await boot(); });
  const rpc = async (fn: string, a: unknown[]) => (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${a.map((_, i) => `$${i + 1}`).join(", ")}) as r`, a)).rows[0].r;
  /** The owner's row in the list of the override right. */
  const row = async () => {
    as(U.stephen); const li = (await page()).split("<li>").map((l) => l.split("</li>")[0]).filter((l) => l.includes("(organization owner)"));
    expect(li).toHaveLength(1); return li[0];
  };
  /** An act of another holder ends the owner's holding as owner. */
  const endedByAnAct = async () => {
    await rpc("grant_god", [U.demo, U.stephen, randomUUID()]);
    const [{ d }] = (await state.db!.query<{ d: string }>(`select god_act_subject_sha256('revoke_god', 'users', $1, god_operation_input('revoke_god', '{}'::jsonb, $1)) as d`, [U.stephen])).rows;
    const p = await rpc("propose_god_act", ["revoke_god", JSON.stringify(["god:not_owner", "god:session_only"]), "users", U.stephen, d, "{}", null, null, U.demo, randomUUID()]);
    expect(await rpc("approve_god_act", [p.act_id, p.statement_sha256, U.demo, randomUUID()])).toMatchObject({ status: "applied" });
  };
  const holds = async () => (await state.db!.query<{ h: boolean }>(`select is_current_god($1) as h`, [U.stephen])).rows[0].h;
  it("the owner who holds the right has no control on their own row, and the row says what they may do", async () => {
    const own = await row(); expect(own).toContain("may record overrides"); expect(own).not.toContain("<button");
  });
  it("after an act ended it, the row says so and has the grant; the owner grants it to themselves, and the control goes", async () => {
    await withRollback(state.db!, async () => {
      await endedByAnAct(); expect(await holds()).toBe(false);
      const own = await row();
      expect(own).toContain("no override right: an override act ended it"); expect(own).toMatch(/<button[^>]*>Grant override right<\/button>/); expect(own).not.toContain("Revoke override right");
      expect((await grantRight(req("POST", { userId: U.stephen, requestId: randomUUID() }))).status).toBe(201);
      expect(await holds()).toBe(true); const after = await row();
      expect(after).toContain("may record overrides"); expect(after).not.toContain("<button");
    });
  });
  it("only the owner grants it to themselves: the same request of another person is refused", async () => {
    await withRollback(state.db!, async () => {
      as(U.demo); const r = await grantRight(req("POST", { userId: U.demo, requestId: randomUUID() }));
      expect(r.status).toBe(403); expect(JSON.stringify(await r.json())).toContain("not_owner"); as(U.stephen);
    });
  });
  it("the owner whose admission ended is sent to the Organization screen, where their own row admits them; another person waits as before", async () => {
    // committed and put back: a read that is refused for this person would end a surrounding transaction
    const [{ at }] = (await state.db!.query<{ at: string }>(`select admitted_at::text as at from users where id = $1`, [U.stephen])).rows;
    try {
      await state.db!.query(`update users set admitted_at = null where id = $1`, [U.stephen]);
      as(U.stephen); const home = renderToStaticMarkup(await Home({}));
      expect(home).toContain('and you are the organization owner. Admit yourself again on the <a href="/admin#admission">Organization</a> screen.');
      expect(await page()).toContain('aria-label="Admit approver.synthetic@example.test');
      as(U.pending); const other = renderToStaticMarkup(await Home({}));
      expect(other).toContain("Your account waits for admission by the organization owner. Nothing else is needed from you"); expect(other).not.toContain("you are the organization owner");
    } finally { await state.db!.query(`update users set admitted_at = $2::timestamptz where id = $1`, [U.stephen, at]); as(U.stephen); }
  });
});
