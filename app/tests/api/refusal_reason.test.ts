// T-STATE02-01 deciding evidence, plan §6 row 92 (spec REQ-UI-02, AC-92; revision v0.26.8, R1; REC-AUDIT-006 C-1): every refusal
// of the API that carries a declared code answers it in `reason`, qualified by its declaration. A refused route of each
// declaration (core, SDD, team, module, the module-off refusal, GOD and a job route) answers `<declaration>:<code>`. A not-found
// answer carries no code. Each screen still shows the refusal's declared sentence. Real routes on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { DELETE as endAdmissionRoute } from "@/app/api/v1/admin/users/[userId]/admission/route";
import { POST as discardRoute } from "@/app/api/v1/proposals/[proposalId]/discard/route";
import { POST as applyRoute } from "@/app/api/v1/proposals/[proposalId]/apply/route";
import { POST as proposeRoute } from "@/app/api/v1/conversations/[conversationId]/proposals/route";
import { PUT as separationRoute } from "@/app/api/v1/admin/separation/route";
import { PUT as moduleRoute } from "@/app/api/v1/admin/modules/[module]/route";
import { POST as grantRoute } from "@/app/api/v1/admin/god/grants/route";
import { POST as registerRoute } from "@/app/api/v1/admin/identities/route";
import { GET as healthCheckRoute } from "@/app/api/v1/ops/health-check/route";
import { DomainError } from "@/domain/errors";
import { MODULES, MODULE_CODE_TEXT, moduleOffStatement } from "@/domain/modules";
import { TEAM_CODES } from "@/domain/team";
import { codeOf, refusalSentence } from "@/ui/refusal";

const rid = () => randomUUID();
const q = async (fn: string, args: unknown[]) =>
  (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const sentence = (r: { status: number; body: unknown }) => refusalSentence({ ok: false, status: r.status, data: r.body });
let conv: string; let credential: string;

beforeAll(async () => {
  await boot();
  const draft = (await q("create_draft", [state.project, "Reasons", U.demo, rid()])).draft_id;
  await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "v1" }), U.demo, rid()]);
  conv = (await q("start_conversation", [state.project, draft, "reasons", U.demo, rid()])).conversation_id;
  as(U.stephen);
  const r = await res(registerRoute(post("/api/v1/admin/identities", { name: "reason agent", answerableUserId: U.stephen, unattended: true,
    expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: rid() })));
  credential = r.body.credential;
});

describe("a refused route of each declaration answers its code qualified (AC-92)", () => {
  it("core: the end of an admission by anyone but S answers core:not_owner", async () => {
    as(U.demo);
    const r = await res(endAdmissionRoute(req("DELETE", { reason: "x", requestId: rid() }), ctx({ userId: U.outsider })));
    expect(r).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "core:not_owner" } });
    expect(codeOf(r.body, "core")).toBe("not_owner");
  });
  it("SDD: the discard of an applied proposal answers sdd:proposal_decided", async () => {
    as(U.demo);
    const p = (await res(proposeRoute(req("POST", { baseVersion: 1, content: { intent: "on v1" }, source: "manual", requestId: rid() }), ctx({ conversationId: conv })))).body.proposal_id as string;
    expect((await res(applyRoute(req("POST", { requestId: rid() }), ctx({ proposalId: p })))).status).toBe(200);
    const r = await res(discardRoute(req("POST", { requestId: rid() }), ctx({ proposalId: p })));
    expect(r).toMatchObject({ status: 422, body: { error: "UNPROCESSABLE", reason: "sdd:proposal_decided" } });
  });
  it("team: a member's change of full separation answers team:not_owner; the screen shows the declared sentence", async () => {
    as(U.demo);
    const r = await res(separationRoute(req("PUT", { required: true, requestId: rid() })));
    expect(r).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "team:not_owner" } });
    expect(codeOf(r.body, "team")).toBe("not_owner");
    expect(sentence(r)).toBe(`${TEAM_CODES.not_owner.sentence} ${TEAM_CODES.not_owner.clears}`);
  });
  it("module: a member's switch of a module answers module:not_owner; the screen shows the declared sentence", async () => {
    as(U.demo);
    const r = await res(moduleRoute(req("PUT", { state: "off", requestId: rid() }), ctx({ module: "sdd" })));
    expect(r).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "module:not_owner" } });
    expect(sentence(r)).toBe(`${MODULE_CODE_TEXT.not_owner.sentence} ${MODULE_CODE_TEXT.not_owner.clears}`);
  });
  it("module off: a route of an off module answers module:module_off with the module and its state", async () => {
    as(U.demo);
    const p = (await res(proposeRoute(req("POST", { baseVersion: 1, content: { intent: "while off" }, source: "manual", requestId: rid() }), ctx({ conversationId: conv })))).body.proposal_id as string;
    await state.db!.query(`select set_module_state('sdd', 'off', $1, $2)`, [U.stephen, rid()]);
    try {
      const r = await res(discardRoute(req("POST", { requestId: rid() }), ctx({ proposalId: p })));
      expect(r).toMatchObject({ status: 422, body: { error: "UNPROCESSABLE", reason: "module:module_off", module: "sdd", state: "off" } });
      expect(sentence(r)).toBe(moduleOffStatement(MODULES.find((m) => m.id === "sdd")!));
    } finally { await state.db!.query(`select set_module_state('sdd', 'on', $1, $2)`, [U.stephen, rid()]); }
  });
  it("GOD: a grant by anyone but S answers god:not_owner", async () => {
    as(U.demo);
    const r = await res(grantRoute(post("/api/v1/admin/god/grants", { userId: U.outsider, requestId: rid() })));
    expect(r).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "god:not_owner" } });
    expect(codeOf(r.body, "god")).toBe("not_owner");
    expect(codeOf(r.body, "team")).toBeNull();   // a code of one declaration is never read as the code of another
  });
  it("a job route: a service identity's call that names no act answers job:scheduler_only", async () => {
    as(null);
    try {
      const r = await res(healthCheckRoute(new Request("http://test.local/api/v1/ops/health-check", { headers: { authorization: `Bearer ${credential}` } })));
      expect(r).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "job:scheduler_only" } });
    } finally { as(U.stephen); }
  });
  // An override rule's qualified form is its bare rule id: the override list was declared before v0.26.5, so its codes keep their
  // form (spec REQ-GOD-11; ADR-016; the C- ids are rule identifiers). No god: is added (T-STATE02-01 review round 2, M-5).
  it("an override rule: a FORBIDDEN [C-06-membership] refusal answers the reason C-06-membership", () => {
    const e = new DomainError("FORBIDDEN", "[C-06-membership] This needs an admitted member of the project.");
    expect(e.reason).toBe("C-06-membership");
  });
});

describe("a not-found answer carries no code (AC-92, DEC-160)", () => {
  it("the route answers 404 with no reason", async () => {
    as(U.outsider);
    const r = await res(discardRoute(req("POST", { requestId: rid() }), ctx({ proposalId: rid() })));
    expect(r.status).toBe(404);
    expect(r.body).not.toHaveProperty("reason");
  });
  it("a NOT_FOUND error sets no reason, also when its message carries a declared code", () => {
    for (const m of ["[god:not_owner] x", "[team:not_owner] x", "[module:sdd:off] x", "[core:not_owner] x", "[job:scheduler_only] x",
      "[entitlement:entitlement_missing] x Detail: module sdd, reason missing"])
      expect(new DomainError("NOT_FOUND", m).reason, m).toBeUndefined();
    // the entitlement refusal names no module and no reason in a not-found answer (T-ENT01-01)
    const nf = new DomainError("NOT_FOUND", "[entitlement:entitlement_missing] x Detail: module sdd, reason missing");
    expect([nf.module, nf.entitlement]).toEqual([undefined, undefined]);
    expect(new DomainError("FORBIDDEN", "[god:not_owner] x").reason).toBe("god:not_owner");
    expect(new DomainError("FORBIDDEN", "[team:not_owner] x").reason).toBe("team:not_owner");
    expect(new DomainError("FORBIDDEN", "[module:not_owner] x").reason).toBe("module:not_owner");
    expect(new DomainError("UNPROCESSABLE", "[module:sdd:off] x").reason).toBe("module:module_off");
    expect(new DomainError("FORBIDDEN", "[team:no_such_code] x").reason).toBeUndefined();   // an undeclared code sets none
  });
});
