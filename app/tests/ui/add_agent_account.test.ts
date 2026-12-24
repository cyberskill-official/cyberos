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
import type { AgentAccountChoice } from "@/domain/agents";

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
const { AddAgentAccount } = await import("@/app/admin/AdminActions");
const { AGENT_CODES } = await import("@/domain/agents");
const { POST: membersRoute } = await import("@/app/api/v1/projects/[projectId]/members/route");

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
const readAgain = () => { h.contexts.set((PageRead({ id: randomUUID(), children: null }) as El).type, randomUUID()); };
const press = (label: string) => { const b = button(view(), label); expect(b, label).toBeDefined(); expect(b!.props.disabled, label).toBe(false); (b!.props.onClick as () => void)(); };
const choose = (id: string) => { (view().find((e) => e.type === "select")!.props.onChange as (e: unknown) => void)({ target: { value: id } }); };
async function settled() { for (let n = 0; n < 2_000 && message(view()) === ""; n++) await new Promise((r) => setTimeout(r, 5)); await new Promise((r) => setTimeout(r, 20)); return view(); }
async function fetcher(url: string, init: RequestInit): Promise<Response> {
  sent.push(JSON.parse(init.body as string).requestId);
  const r = await membersRoute(new Request(`http://test.local${url}`, { method: init.method, headers: { "content-type": "application/json" }, body: init.body as string }), ctx({ projectId: url.split("/")[4] }));
  if (lose) { lose = false; throw new TypeError("network error"); }   // the server recorded it
  return r;
}
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: Record<string, string> & { agent_accounts: AgentAccountChoice[] } }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const register = async (name: string) => (await q("register_service_identity", [name, U.stephen, false, "agent", new Date(Date.now() + 864e5).toISOString(),
  credentialDigest(newCredential()), U.stephen, randomUUID(), "session"])).identity_id;
const read = async () => { accounts = (await q("project_admin_view", [state.project, U.stephen])).agent_accounts; };
const rows = async (id: string) => (await state.db!.query<{ n: number }>(`select count(*)::int as n from memberships where project_id = $1 and user_id = $2 and effective_to is null`, [state.project, id])).rows[0].n;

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
  it("a lost answer and a second press after a new read: one membership, and the control says that the account was already in the project", async () => {
    const id = await register("Lost agent"); await read(); press(TRIGGER); choose(id); lose = true;
    press(SEND); expect(message(await settled())).toMatch(/^Not done: /); expect(await rows(id)).toBe(1);
    readAgain(); press(SEND); await vi.waitFor(() => expect(message(view())).toBe("Lost agent was already in Alpha."));
    expect(new Set(sent).size).toBe(2); expect(await rows(id)).toBe(1);
  });
});
