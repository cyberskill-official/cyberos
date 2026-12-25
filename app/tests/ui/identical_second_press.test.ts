// T-STATE02-09 (revision v0.39, DEC-556; spec REQ-UI-03 (7), AC-93): the two screens against the real routes on PGlite. The server records
// the first press, its answer is lost, the page is read again, and the person presses again: a new request id, and no second record.
// The adapter screen says that nothing changed. The context screen lists the selection that the server returns one time.
// The suite has no DOM: a small hook runner stands in for React, as in tests/ui/action_lost_answer.test.ts, and fetch calls the route.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import type { ReactElement, ReactNode } from "react";
import { boot, as, ctx, state, serverMock } from "../api/_harness";
import { U } from "../db";

const h = { slots: [] as unknown[], i: 0, contexts: new Map<unknown, unknown>() };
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
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
vi.mock("@/db/server", () => serverMock());
const { PageRead } = await import("@/ui/announce");
const { AdapterSettings } = await import("@/app/projects/[projectId]/AdapterSettings");
const { ContextAndRequest, withSelection } = await import("@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest");
const { POST: adaptersRoute } = await import("@/app/api/v1/projects/[projectId]/adapters/route");
const { POST: contextRoute } = await import("@/app/api/v1/conversations/[conversationId]/context/route");

type El = ReactElement<Record<string, unknown>>;
/** Every element of the tree, depth first; a function component named in `open` is replaced by what it renders. */
function elements(n: ReactNode, open: string[]): El[] {
  if (Array.isArray(n)) return n.flatMap((x) => elements(x, open));
  if (!n || typeof n !== "object" || !("props" in n)) return [];
  const el = n as El;
  if (typeof el.type === "function" && open.includes(el.type.name)) return elements((el.type as (p: unknown) => ReactNode)(el.props), open);
  return [el, ...elements(el.props.children as ReactNode, open)];
}
const text = (n: ReactNode): string => Array.isArray(n) ? n.map(text).join("") : typeof n === "string" || typeof n === "number" ? String(n)
  : n && typeof n === "object" && "props" in n ? text((n as El).props.children as ReactNode) : "";
/** A new read of the page: the Shell gives a new read id, and the state of each area stays. */
const readAgain = () => { h.contexts.set((PageRead({ id: randomUUID(), children: null }) as El).type, randomUUID()); };
/** Renders with `make`, then presses the button with the text `label` and waits until its handler is done. */
async function press(make: () => El[], label: string) {
  h.i = 0; const b = make().find((e) => e.type === "button" && text(e.props.children as ReactNode) === label);
  expect(b, label).toBeDefined(); expect(b!.props.disabled).toBe(false);
  (b!.props.onClick as () => void)();
  for (let n = 0; n < 2_000 && h.slots.includes(true); n++) await new Promise((r) => setTimeout(r, 5));   // the area's busy flag
  h.i = 0; return make();
}
/** The words on the screen: the body of a <details> is closed, so it is left out (REQ-UI-05 (4)). */
const shown = (n: ReactNode): string => Array.isArray(n) ? n.map(shown).join("") : typeof n === "string" || typeof n === "number" ? String(n)
  : n && typeof n === "object" && "props" in n ? ((n as El).type === "details" ? shown((elements(n, []).find((e) => e.type === "summary")?.props.children) as ReactNode) : shown((n as El).props.children as ReactNode)) : "";
const announced = (els: El[]) => els.filter((e) => e.props["data-action-message"] !== undefined).map((e) => shown(e.props.children as ReactNode)).join("");
const message = (els: El[]) => els.filter((e) => e.props["data-action-message"] !== undefined).map((e) => text(e.props.children as ReactNode)).join("");

let lose = false; const sent: string[] = [];
async function fetcher(url: string, init: RequestInit): Promise<Response> {
  sent.push(JSON.parse(init.body as string).requestId);
  const req = new Request(`http://test.local${url}`, { method: init.method, headers: { "content-type": "application/json" }, body: init.body as string });
  const id = url.split("/")[4];
  const r = url.endsWith("/adapters") ? await adaptersRoute(req, ctx({ projectId: id })) : await contextRoute(req, ctx({ conversationId: id }));
  if (lose) { lose = false; throw new TypeError("network error"); }   // the server recorded it
  return r;
}
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const count = async (from: string, args: unknown[]) => (await state.db!.query<{ n: number }>(`select count(*)::int as n from ${from}`, args)).rows[0].n;

beforeAll(async () => { await boot(); });
beforeEach(() => {
  h.slots = []; h.contexts.clear(); sent.length = 0; as(U.stephen); readAgain();
  vi.stubGlobal("document", { activeElement: null, body: {}, documentElement: { dataset: {} } });
  vi.stubGlobal("HTMLElement", class {}); vi.stubGlobal("fetch", vi.fn(fetcher));
});
afterEach(() => { vi.unstubAllGlobals(); });

describe("AC-93 a lost answer, a new read of the page and the same press", () => {
  it("the adapter save: a new id, one settings version, and the screen says that nothing changed; other settings are saved", async () => {
    const view = (enabled: boolean) => () => elements(AdapterSettings({ projectId: state.project, view: { is_approver: true, migrations: [], history: [], shipped: [],
      adapters: [{ adapter: "speckit", enabled, generation: enabled ? 1 : 0, declared: {}, probe: null, adapter_version: null }] } }), ["Row", "Panel"]);
    const versions = () => count("adapter_configs where project_id = $1", [state.project]);
    lose = true;
    expect(message(await press(view(false), "Enable Spec Kit"))).toMatch(/^Not saved: /);
    expect(await versions()).toBe(1);
    readAgain();
    expect(message(await press(view(true), "Save declaration"))).toMatch(/^Nothing changed: these settings are already settings version 1/);
    expect(new Set(sent).size).toBe(2); expect(await versions()).toBe(1);
    expect(message(await press(view(true), "Disable Spec Kit"))).toMatch(/^Saved as settings version 2/);
    expect(await versions()).toBe(2);
  });
  it("the context selection: a new id, one row, listed one time, also after a third press", async () => {
    const draft = (await q("create_draft", [state.project, "Context", U.stephen, randomUUID()])).draft_id;
    await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "x" }), U.stephen, randomUUID()]);
    const conversation = (await q("start_conversation", [state.project, draft, "c", U.stephen, randomUUID()])).conversation_id;
    const view = () => elements(ContextAndRequest({ conversationId: conversation, draftId: draft }), []);
    const listed = (els: El[]) => els.filter((e) => e.type === "button" && e.props["aria-label"] === `Remove draft:${draft}`).length;
    const kept = () => count("context_selections where conversation_id = $1 and removed_at is null", [conversation]);
    lose = true;
    expect(listed(await press(view, "Add to the context"))).toBe(0); expect(await kept()).toBe(1);   // the answer is lost: the list does not show the row
    for (const n of [2, 3]) {
      readAgain(); const els = await press(view, "Add to the context");
      expect(listed(els)).toBe(1); expect(announced(els)).toBe("The draft is already in the context. reference");
      expect(new Set(sent).size).toBe(n); expect(await kept()).toBe(1);
    }
  });
  it("a first selection says that it is selected, a second identical one that it is in the context already", async () => {
    const draft = (await q("create_draft", [state.project, "Words", U.stephen, randomUUID()])).draft_id;
    await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "x" }), U.stephen, randomUUID()]);
    const conversation = (await q("start_conversation", [state.project, draft, "c", U.stephen, randomUUID()])).conversation_id;
    const view = () => elements(ContextAndRequest({ conversationId: conversation, draftId: draft }), []);
    // ux01-evidence-nb2 NB-5: the record identifier is in the detail of the message, not in its words
    let els = await press(view, "Add to the context");
    expect(announced(els)).toBe("Selected the draft as context. reference"); expect(message(els)).toContain(`draft:${draft}`);
    els = await press(view, "Add to the context");
    expect(announced(els)).toBe("The draft is already in the context. reference"); expect(message(els)).toContain(`draft:${draft}`);
  });
  it("a selection that the list has is not added; another one goes last", () => {
    const [a, b] = ["a", "b"].map((id) => ({ id, refType: "draft", refId: "r", sha: "s" }));
    const one = [a]; expect(withSelection(one, { ...a })).toBe(one); expect(withSelection(one, b)).toEqual([a, b]);
  });
});
