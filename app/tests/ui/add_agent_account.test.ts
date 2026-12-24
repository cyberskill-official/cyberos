// T-AGT01-04 (REQ-AGT-02; DEC-248 clause 5; REQ-UI-03 (7)): the control that adds an agent account to a project, against the real route
// on PGlite. It states the change before it is sent, it is off while the request is in flight, it announces the result, and it reads the
// page again. When the account ended after the page was read, it shows the refusal's text and reads the page again.
// The suite has no DOM: a small hook runner stands in for React, as in tests/ui/identical_second_press.test.ts, and fetch calls the route.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { ReactElement, ReactNode } from "react";
import { boot, as, ctx, state, serverMock } from "../api/_harness";
import { U } from "../db";
import { credentialDigest, newCredential } from "@/domain/identities";
import type { AgentAccountChoice, ProjectMember } from "@/domain/agents";

const h = { slots: [] as unknown[], i: 0, contexts: new Map<unknown, unknown>(), reads: 0 };
const slot = (init: () => unknown) => { const k = h.i++; if (!(k in h.slots)) h.slots[k] = init(); return k; };
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useState: (init: unknown) => {
    const k = slot(() => (typeof init === "function" ? (init as () => unknown)() : init));
    return [h.slots[k], (v: unknown) => { h.slots[k] = typeof v === "function" ? (v as (x: unknown) => unknown)(h.slots[k]) : v; }];
  },
  useRef: (v: unknown) => h.slots[slot(() => ({ current: v }))],
  useEffect: () => undefined,
  useCallback: (f: unknown) => f,
  useMemo: (f: () => unknown) => f(),
  useContext: (c: unknown) => h.contexts.get(c) ?? null,
  useTransition: () => [false, (f: () => void) => f()],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => { h.reads += 1; }, push: () => undefined }) }));
vi.mock("@/db/server", () => serverMock());
const { PageRead } = await import("@/ui/announce");
const { AddAgentAccount, ProjectAdminPanel } = await import("@/app/admin/AdminActions");
const { AGENT_CODES } = await import("@/domain/agents");
const { POST: membersRoute } = await import("@/app/api/v1/projects/[projectId]/members/route");
const { DELETE: memberRoute } = await import("@/app/api/v1/projects/[projectId]/members/[userId]/route");
const { POST: pauseRoute } = await import("@/app/api/v1/projects/[projectId]/ai-pause/route");

type El = ReactElement<Record<string, unknown>>;
const elements = (n: ReactNode): El[] => Array.isArray(n) ? n.flatMap(elements) : !n || typeof n !== "object" || !("props" in n) ? []
  : [n as El, ...elements((n as El).props.children as ReactNode)];
const text = (n: ReactNode): string => Array.isArray(n) ? n.map(text).join("") : typeof n === "string" || typeof n === "number" ? String(n)
  : n && typeof n === "object" && "props" in n ? text((n as El).props.children as ReactNode) : "";
const message = (els: El[]) => els.filter((e) => e.props["data-action-message"] !== undefined).map((e) => text(e.props.children as ReactNode)).join("");
const button = (els: El[], label: string) => els.find((e) => e.type === "button" && text(e.props.children as ReactNode) === label);
const TRIGGER = "Add an agent account"; const SEND = "Add this agent account";

let accounts: AgentAccountChoice[] = []; let lose = false; const sent: string[] = [];
const view = () => { h.i = 0; return elements(AddAgentAccount({ projectId: state.project, name: "Alpha", accounts })); };
/** The approver's panel; the control inside it has its own state, and this view does not open it. */
const panel = (candidates: Array<{ user_id: string; email: string }>, members: ProjectMember[] = [], paused = false) => () => { h.i = 0;
  return elements(ProjectAdminPanel({ projectId: state.project, name: "Alpha", members, candidates, ai: { paused, reason: null, updated_by: null } })); };
const readAgain = () => { h.contexts.set((PageRead({ id: randomUUID(), children: null }) as El).type, randomUUID()); };
const press = (label: string, make = view) => { const b = button(make(), label); expect(b, label).toBeDefined(); expect(b!.props.disabled, label).toBe(false); (b!.props.onClick as () => void)(); };
const choose = (id: string) => { (view().find((e) => e.type === "select")!.props.onChange as (e: unknown) => void)({ target: { value: id } }); };
async function settled(make = view) { for (let n = 0; n < 2_000 && message(make()) === ""; n++) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => setTimeout(r, 20)); return make(); }
async function fetcher(url: string, init: RequestInit): Promise<Response> {
  const [, , , , projectId, part, userId] = url.split("?")[0].split("/");
  sent.push(new URLSearchParams(url.split("?")[1]).get("requestId") ?? JSON.parse(init.body as string).requestId);
  const request = new Request(`http://test.local${url}`, { method: init.method, headers: { "content-type": "application/json" }, body: init.body as string });
  const r = userId ? await memberRoute(request, ctx({ projectId, userId })) : await (part === "ai-pause" ? pauseRoute : membersRoute)(request, ctx({ projectId }));
  if (lose) { lose = false; throw new TypeError("network error"); }   // the server recorded it
  return r;
}
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: Record<string, string> & { agent_accounts: AgentAccountChoice[] } }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const register = async (name: string) => (await q("register_service_identity", [name, U.stephen, false, "agent", new Date(Date.now() + 864e5).toISOString(),
  credentialDigest(newCredential()), U.stephen, randomUUID(), "session"])).identity_id;
const read = async () => { accounts = (await q("project_admin_view", [state.project, U.stephen])).agent_accounts; };
const rows = async (id: string) => (await state.db!.query<{ n: number }>(`select count(*)::int as n from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [state.project, id])).rows[0].n;

const pause = (on: boolean) => state.db!.query(`select set_ai_pause($1, $2, $3, $4, $5)`, [state.project, on, on ? "Synthetic reason" : null, U.stephen, randomUUID()]);
const paused = async () => (await state.db!.query<{ p: boolean }>(`select coalesce((select ai_paused from project_settings where project_id = $1), false) as p`, [state.project])).rows[0].p;

beforeAll(async () => { await boot(); });
beforeEach(() => {
  h.slots = []; h.contexts.clear(); h.reads = 0; sent.length = 0; as(U.stephen); readAgain();
  vi.stubGlobal("document", { activeElement: null, body: {}, documentElement: { dataset: {} } });
  vi.stubGlobal("HTMLElement", class {}); vi.stubGlobal("fetch", vi.fn(fetcher));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("the control that adds an agent account", () => {
  it("with no account to add, it is off and says what to do", async () => {
    accounts = []; const els = view();
    expect(button(els, TRIGGER)!.props.disabled).toBe(true);
    expect(els.map((e) => text(e.props.children as ReactNode)).join(" ")).toContain("No other agent account can be added now.");
  });
  it("states the change, is off while it sends, adds the account that it shows, announces it and reads the page again", async () => {
    const id = await register("Synthetic agent"); await read();
    press(TRIGGER);
    expect(text(view().find((e) => e.type === "select")!.props.children as ReactNode)).toMatch(/Synthetic agent \(an agent account; \S+@\S+ answers for it\)/);
    expect(button(view(), SEND)!.props.disabled).toBe(true);   // nothing is chosen
    choose(id);
    expect(view().map((e) => (e.type === "p" ? text(e.props.children as ReactNode) : "")).join("")).toContain("Synthetic agent gets the rights of a member of Alpha.");
    press(SEND);
    expect([button(view(), TRIGGER)!.props.disabled, button(view(), SEND)!.props.disabled]).toEqual([true, true]);
    const els = await settled();
    expect(message(els)).toBe("Synthetic agent added to Alpha."); expect(h.reads).toBe(1); expect(await rows(id)).toBe(1); expect(sent).toHaveLength(1);
    expect(button(els, SEND)).toBeUndefined();   // the form closes
  });
  it("an account that ended after the page was read: the refusal's text, nothing written, and the page is read again", async () => {
    const id = await register("Ending agent"); await read(); press(TRIGGER); choose(id);
    await q("retire_service_identity", [id, U.stephen, randomUUID(), "session"]);
    press(SEND); const els = await settled();
    expect(message(els)).toContain("Not done: "); expect(message(els)).toContain(AGENT_CODES.account_not_current); expect(message(els)).toContain("the agent account is retired");
    expect(h.reads).toBe(1); expect(await rows(id)).toBe(0);
    await register("Next agent"); await read();   // the page as it is read again
    expect(view().find((e) => e.type === "select")!.props.value).toBe(""); expect(button(view(), SEND)!.props.disabled).toBe(true);
  });
  // the project's approver changed, or the person's membership ended, after the page was read (review of 5cfdc1e81, L-3)
  for (const [state_, actor, says] of [["another person is the approver", U.demo, "only the project's designated approver"], ["the project is no longer theirs", U.outsider, "Not done: "]] as const) {
    it(`the new control reads the page again when ${state_}`, async () => {
      const id = await register(`Refused ${actor}`); await read(); press(TRIGGER); choose(id); as(actor);
      press(SEND); expect(message(await settled())).toContain(says); expect(h.reads).toBe(1); expect(await rows(id)).toBe(0);
    });
    it(`"Add member" reads the page again when ${state_}`, async () => {
      const make = panel([{ user_id: U.outsider, email: "outsider@example.test" }]); as(actor);
      press("Add member", make); expect(message(await settled(make))).toContain(says); expect(h.reads).toBe(1); expect(await rows(U.outsider)).toBe(0);
    });
    // the other controls of the approver on this screen (review of 663380408): the real routes refuse, and nothing is changed
    it(`"Remove" reads the page again when ${state_}`, async () => {
      const make = panel([], [{ user_id: U.demo, email: "demo@example.test", is_approver: false } as ProjectMember]); as(actor);
      press("Remove", make); expect(message(await settled(make))).toContain(says); expect(h.reads).toBe(1); expect(await rows(U.demo)).toBe(1);
    });
    for (const [label, was] of [["Pause AI", false], ["Resume AI", true]] as const) it(`"${label}" reads the page again when ${state_}`, async () => {
      await pause(was); const make = panel([], [], was); as(actor);
      if (!was) (make().find((e) => e.props["aria-label"] === "Pause reason")!.props.onChange as (e: unknown) => void)({ target: { value: "Synthetic reason" } });
      press(label, make); expect(message(await settled(make))).toContain(says); expect(h.reads).toBe(1); expect(await paused()).toBe(was);
    });
  }
  it("a person whose admission ended after the page was read: the page is read again, so the person leaves the list", async () => {
    const make = panel([{ user_id: U.pending, email: "pending@example.test" }]);
    press("Add member", make); expect(message(await settled(make))).toContain("must be an admitted person"); expect(h.reads).toBe(1);
  });
  it("the session ended: the page is not read again, and the refusal says to sign in again in another tab", async () => {
    const make = panel([{ user_id: U.outsider, email: "outsider@example.test" }]); as(null);
    press("Add member", make); expect(message(await settled(make))).toContain("sign in again in another tab, then press the button again. What you typed stays here."); expect(h.reads).toBe(0);
  });
  it("Cancel closes the form and gives the focus back to the button that opened it", async () => {
    await register("Cancelled agent"); await read(); press(TRIGGER);
    const focus = vi.fn(); (button(view(), TRIGGER)!.props.ref as { current: unknown }).current = { focus };
    press("Cancel"); expect(focus).toHaveBeenCalledTimes(1); expect(button(view(), "Cancel")).toBeUndefined();
  });
  it("a lost answer and a second press after a new read: one membership, and the control says that the account was already in the project", async () => {
    const id = await register("Lost agent"); await read(); press(TRIGGER); choose(id); lose = true;
    press(SEND); expect(message(await settled())).toMatch(/^Not done: /); expect(await rows(id)).toBe(1);
    readAgain(); press(SEND); await vi.waitFor(() => expect(message(view())).toBe("Lost agent was already in Alpha."));
    expect(new Set(sent).size).toBe(2); expect(await rows(id)).toBe(1);
  });
});
