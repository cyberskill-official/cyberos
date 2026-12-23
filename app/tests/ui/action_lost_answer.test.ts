// T-STATE02-08, review of 828bbf16a (H-1, H-2): the real shared action hook (useAction) against real routes on PGlite. After a
// send with no answer, the intent is in doubt: a later 4xx or 5xx (from a proxy, the session check or a length check before the
// database) says nothing about the first send, so the id stays, and the next press gets the first answer (the same form) or the
// conflict (an edited form). Each row of the table records the act once. A success whose body did not arrive in full is no answer
// either: the screen says that the result is not known. An answer that arrived ends the intent, so the next press is a new act.
// The suite has no DOM: the hook runner of tests/ui/action_leave_timer.test.ts stands in for React, and fetch calls the route.
import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { Fragment, createElement, type ReactElement, type ReactNode } from "react";
import { boot, as, ctx, req as harnessReq, state, serverMock } from "../api/_harness";
import { U } from "../db";

type Effect = { deps: unknown[] | undefined; cleanup: (() => void) | void };
const h = { slots: [] as unknown[], effects: [] as Effect[], due: [] as Array<() => void>, i: 0, e: 0 };
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useState: (init: unknown) => {
    const k = h.i++;
    if (!(k in h.slots)) h.slots[k] = typeof init === "function" ? (init as () => unknown)() : init;
    return [h.slots[k], (v: unknown) => { h.slots[k] = typeof v === "function" ? (v as (x: unknown) => unknown)(h.slots[k]) : v; }];
  },
  useEffect: (fn: () => (() => void) | void, deps?: unknown[]) => {
    const k = h.e++; const prev = h.effects[k];
    if (prev && deps && prev.deps && deps.every((d, j) => Object.is(d, prev.deps![j]))) return;
    h.due.push(() => { if (prev?.cleanup) prev.cleanup(); h.effects[k] = { deps, cleanup: fn() }; });
  },
  useCallback: (f: unknown) => f,
  useMemo: (f: () => unknown) => f(),
  useContext: () => null,
  useTransition: () => [false, (f: () => void) => f()],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
vi.mock("@/db/server", () => serverMock());
const { useAction } = await import("@/ui/announce");
const { ID_USED_AGAIN, RESULT_UNKNOWN, RESULT_UNKNOWN_RELOAD, refusalSentence } = await import("@/ui/refusal");
const { POST: packagesRoute } = await import("@/app/api/v1/projects/[projectId]/packages/route");
const { POST: revisionsRoute } = await import("@/app/api/v1/packages/[packageId]/revisions/route");
const { POST: contributionsRoute } = await import("@/app/api/v1/revisions/[revisionId]/contributions/route");
const { POST: readyRoute } = await import("@/app/api/v1/revisions/[revisionId]/ready/route");
const { POST: approveRoute } = await import("@/app/api/v1/revisions/[revisionId]/approve/route");

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

/** One render of the hook, then the effects it scheduled. One area: the slots stay between renders. */
function render() { h.i = 0; h.e = 0; h.due = []; const out = useAction(); for (const f of h.due) f(); return out; }
function unmount() { for (const x of h.effects) if (x?.cleanup) x.cleanup(); h.effects = []; }
/** The text of the last message of the area (useActionStatus keeps it in its first state slot). */
const shown = (): string => {
  const x = h.slots.find((v) => !!v && typeof v === "object" && "seq" in v && "message" in v) as { message: ReactNode } | undefined;
  const html = x ? renderToStaticMarkup(createElement(Fragment, null, x.message)) : "";
  return html.replace(/&#x27;/g, "'").replace(/&quot;/g, "\"").replace(/&amp;/g, "&");
};

/** What happens to the next request on its way: "pass" gives the route's answer; "lose" lets the route record it and drops its
 *  answer (status 0); a number answers that status before the route (a proxy, the session check, a length check), so the route
 *  records nothing; "cut" lets the route record it and cuts the body of its success; "record502" lets the route record it and
 *  answers 502 (a gateway after the server). */
type Fault = "pass" | "lose" | "cut" | "record502" | number;
const faults: Fault[] = [];
const ROUTES: Array<[RegExp, (r: Request, m: RegExpExecArray) => Promise<Response>]> = [
  [/^\/api\/v1\/projects\/([^/]+)\/packages$/, (r, m) => packagesRoute(r, ctx({ projectId: m[1] }))],
  [/^\/api\/v1\/revisions\/([^/]+)\/approve$/, (r, m) => approveRoute(r, ctx({ revisionId: m[1] }))],
  [/^\/api\/v1\/revisions\/([^/]+)\/ready$/, (r, m) => readyRoute(r, ctx({ revisionId: m[1] }))],
];
async function route(url: string, init: RequestInit): Promise<Response> {
  const req = new Request(`http://test.local${url}`, { method: init.method, headers: { "content-type": "application/json" }, body: init.body as string });
  for (const [re, f] of ROUTES) { const m = re.exec(url); if (m) return f(req, m); }
  throw new Error(`no route for ${url}`);
}
const fetcher = async (url: string, init: RequestInit): Promise<Response> => {
  const f = faults.shift() ?? "pass";
  if (typeof f === "number") return new Response(JSON.stringify({ error: "REFUSED", message: `refused with ${f}` }), { status: f });
  const r = await route(url, init);
  if (f === "lose") throw new TypeError("network error");
  if (f === "cut") return new Response("{\"package_id\":", { status: r.status });
  if (f === "record502") return new Response(JSON.stringify({ error: "BAD_GATEWAY" }), { status: 502 });
  return r;
};

const packages = async (like: string) =>
  (await state.db!.query<{ n: number }>(`select count(*)::int as n from packages where project_id = $1 and title like $2`, [state.project, like])).rows[0].n;
const create = (title: string) => render().run({ url: `/api/v1/projects/${state.project}/packages`, key: "package-create", body: { title } }, "Package made.", { refresh: false });

beforeAll(async () => { await boot(); });
beforeEach(() => {
  h.slots = []; h.effects = []; faults.length = 0; as(U.stephen);
  vi.stubGlobal("document", { activeElement: null, body: {}, documentElement: { dataset: {} } });
  vi.stubGlobal("HTMLElement", class {});
  vi.stubGlobal("fetch", vi.fn(fetcher));
});
afterEach(() => { unmount(); vi.unstubAllGlobals(); });

describe("a lost answer, then another answer, then the next press: one record (H-1)", () => {
  for (const between of [401, 403, 404, 408, 413, 422, 429, 503] as const) {
    it(`no answer, then ${between}, then the same form: the first answer, one record`, async () => {
      const t = `Lost ${between} same ${randomUUID().slice(0, 8)}`;
      faults.push("lose", between);
      expect((await create(t))?.status).toBe(0);
      expect((await create(t))?.status).toBe(between);
      const third = await create(t);
      expect(third?.status).toBe(201);
      expect(await packages(t)).toBe(1);
      expect(await create(t)).toMatchObject({ status: 201 });   // the intent ended on that success: a new act
      expect(await packages(t)).toBe(2);
    });
    it(`no answer, then ${between}, then an edited form: the conflict and the reload words, one record`, async () => {
      const t = `Lost ${between} edited ${randomUUID().slice(0, 8)}`;
      faults.push("lose", between);
      await create(t); await create(t);
      const edited = await create(`${t} more`);
      expect(edited?.status).toBe(409);
      expect(shown()).toContain(ID_USED_AGAIN);
      expect([await packages(t), await packages(`${t} more`)]).toEqual([1, 0]);
    });
  }
  it("a success whose body was cut: the result is not known, and the next press gets the first answer (H-2)", async () => {
    const t = `Cut same ${randomUUID().slice(0, 8)}`;
    faults.push("cut");
    const first = await create(t);
    expect(first).toMatchObject({ ok: false, status: 201, data: null });   // intentSender: no success for the screen
    expect(shown()).toContain(RESULT_UNKNOWN);
    expect(shown()).not.toMatch(/could not be reached/);
    expect((await create(t))?.status).toBe(201);
    expect(await packages(t)).toBe(1);
  });
  it("a stateful call whose body was cut: send gives reloadOnly, so its refusal branch gives the reload words (review of a64cd8a33, L-1)", async () => {
    const t = `Cut stateful ${randomUUID().slice(0, 8)}`;
    faults.push("cut");
    const r = await render().send({ url: `/api/v1/projects/${state.project}/packages`, key: "package-create", stateful: true, body: { title: t } });
    expect(r).toMatchObject({ ok: false, status: 201, data: null, reloadOnly: true });
    expect(refusalSentence(r)).toBe(RESULT_UNKNOWN_RELOAD);
    faults.push("cut");
    const plain = await render().send({ url: `/api/v1/projects/${state.project}/packages`, key: "package-create-2", body: { title: `${t} plain` } });
    expect(plain).not.toHaveProperty("reloadOnly");
  });
  it("a success whose body was cut, then an edited form: the conflict and the reload words, one record (H-2)", async () => {
    const t = `Cut edited ${randomUUID().slice(0, 8)}`;
    faults.push("cut");
    await create(t);
    expect((await create(`${t} more`))?.status).toBe(409);
    expect(shown()).toContain(ID_USED_AGAIN);
    expect([await packages(t), await packages(`${t} more`)]).toEqual([1, 0]);
  });
  it("the server recorded it and a gateway answered 502, then 401, then the same form: the first answer, one record (L-4)", async () => {
    const t = `Recorded 502 ${randomUUID().slice(0, 8)}`;
    faults.push("record502", 401);
    expect((await create(t))?.status).toBe(502);
    expect((await create(t))?.status).toBe(401);
    expect((await create(t))?.status).toBe(201);
    expect(await packages(t)).toBe(1);
  });
  it("an answer that arrived ends the intent: a new act gets a new id and a new record", async () => {
    const t = `Arrived ${randomUUID().slice(0, 8)}`;
    expect((await create(t))?.status).toBe(201);
    expect((await create(`${t} next`))?.status).toBe(201);
    expect([await packages(t), await packages(`${t} next`)]).toEqual([1, 1]);
  });
  it("a refusal that arrived, with no send in doubt before it, ends the intent: the corrected form is recorded", async () => {
    const t = `Refused ${randomUUID().slice(0, 8)}`;
    faults.push(422);
    expect((await create(t))?.status).toBe(422);
    expect((await create(`${t} fixed`))?.status).toBe(201);
    expect(await packages(`${t}%`)).toBe(1);
  });
});

describe("a stored refusal of Gate 1 (already_decided) through the real hook", () => {
  async function decidedRevision(): Promise<{ id: string; sha: string }> {
    as(U.stephen);
    const post = (body: Record<string, unknown>) => harnessReq("POST", { ...body, requestId: randomUUID() });
    const p = await packagesRoute(post({ title: `Gate ${randomUUID().slice(0, 8)}` }), ctx({ projectId: state.project }));
    const packageId = (await p.json()).package_id as string;
    const content = { spec_set: { title: "t", text: "x" }, policy_version: "CONST-SDD-001 v0.3", criteria: [{ id: "AC-15", text: "v", check: "c" }], plan: { text: "p" }, tasks: [{ id: "T-GUI04-01" }], adr_refs: [] };
    as(U.demo);
    const rv = await (await revisionsRoute(post({ predecessorId: null, content }), ctx({ packageId }))).json();
    await contributionsRoute(post({ humanId: U.demo, kind: "authored" }), ctx({ revisionId: rv.revision_id }));
    await readyRoute(post({ subjectSha256: rv.content_sha256 }), ctx({ revisionId: rv.revision_id }));
    as(U.stephen);
    expect((await approveRoute(post({ subjectSha256: rv.content_sha256 }), ctx({ revisionId: rv.revision_id }))).status).toBe(200);   // another tab decided
    return { id: rv.revision_id, sha: rv.content_sha256 };
  }
  const decisions = async (revisionId: string) =>
    (await state.db!.query<{ n: number }>(`select count(*)::int as n from decisions where revision_id = $1 and gate = 1`, [revisionId])).rows[0]?.n;
  const approve = (rev: { id: string; sha: string }, rationale: string) =>
    render().run({ url: `/api/v1/revisions/${rev.id}/approve`, key: "approve", body: { subjectSha256: rev.sha, overrideId: null, rationale } }, "Approved.", { refresh: false });

  it("a lost answer, then the replayed already_decided: that stored refusal ends the intent, so an edited rationale is a new act with the same answer and no second decision (H-1)", async () => {
    const rev = await decidedRevision(); const before = await decisions(rev.id);
    faults.push("lose");
    expect((await approve(rev, "a"))?.status).toBe(0);
    const replayed = await approve(rev, "a");
    expect(replayed?.status).toBe(409);
    expect((replayed?.data as { status?: string })?.status).toBe("already_decided");
    const next = await approve(rev, "b");
    expect(next?.status).toBe(409);
    expect((next?.data as { status?: string })?.status).toBe("already_decided");
    expect(shown()).not.toContain(ID_USED_AGAIN);
    expect(await decisions(rev.id)).toBe(before);
  });
  it("an already_decided that arrived ends the intent: an edited rationale is a new act, and the screen does not give the reload words", async () => {
    const rev = await decidedRevision();
    expect((await approve(rev, "a"))?.status).toBe(409);
    const next = await approve(rev, "b");
    expect(next?.status).toBe(409);
    expect((next?.data as { status?: string })?.status).toBe("already_decided");
    expect(shown()).not.toContain(ID_USED_AGAIN);
  });
});

describe("Mark ready after a lost answer: the stored blocked refusal ends the intent (review of a64cd8a33, H-1)", () => {
  it("a lost answer, the replayed 422 blocked, the blocker fixed, then a press: a new id, and the revision is ready", async () => {
    as(U.stephen);
    const post = (body: Record<string, unknown>) => harnessReq("POST", { ...body, requestId: randomUUID() });
    const p = await packagesRoute(post({ title: `Ready ${randomUUID().slice(0, 8)}` }), ctx({ projectId: state.project }));
    const packageId = (await p.json()).package_id as string;
    const content = { spec_set: { title: "t", text: "x" }, policy_version: "CONST-SDD-001 v0.3", criteria: [{ id: "AC-15", text: "v", check: "c" }], plan: { text: "p" }, tasks: [{ id: "T-GUI04-01" }], adr_refs: [] };
    as(U.demo);
    const rv = await (await revisionsRoute(post({ predecessorId: null, content }), ctx({ packageId }))).json();
    const ready = () => render().run({ url: `/api/v1/revisions/${rv.revision_id}/ready`, key: "ready", body: { subjectSha256: rv.content_sha256 } }, "Marked ready.", { refresh: false });
    faults.push("lose");
    expect((await ready())?.status).toBe(0);
    const blocked = await ready();
    expect(blocked?.status).toBe(422);
    expect((blocked?.data as { status?: string })?.status).toBe("blocked");
    await contributionsRoute(post({ humanId: U.demo, kind: "authored" }), ctx({ revisionId: rv.revision_id }));   // the fix
    const after = await ready();
    expect(after?.status).toBe(200);
    expect((after?.data as { status?: string })?.status).toBe("ready");
  });
});
