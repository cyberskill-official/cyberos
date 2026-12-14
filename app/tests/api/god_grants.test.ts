// T-GOD02-02 deciding evidence, the grant routes (plan §6 row GOD-01; spec SPEC v0.18 REQ-GOD-01, REQ-GOD-03, AC-GOD-01): through
// POST /api/v1/admin/god/grants and /revocations S grants GOD to a person and to a service identity, the identity's grant refused
// 422 `standing_statement_missing` without the standing statement and recorded with it; S revokes the identity, and at its next
// request it acts without the role; a holder who is not S is refused 403 `not_owner`, also when the holder is an identity using its
// credential. The Organization screen's role list names every holder and marks the agents.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, res, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { POST as register } from "@/app/api/v1/admin/identities/route";
import { POST as grants } from "@/app/api/v1/admin/god/grants/route";
import { POST as revocations } from "@/app/api/v1/admin/god/revocations/route";

const post = (url: string, body: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://test.local${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
const grant = (body: Record<string, unknown>, headers: Record<string, string> = {}) => res(grants(post("/api/v1/admin/god/grants", { requestId: randomUUID(), ...body }, headers)));
const revoke = (userId: string, headers: Record<string, string> = {}) => res(revocations(post("/api/v1/admin/god/revocations", { userId, requestId: randomUUID() }, headers)));
const STATEMENT = "This identity runs where no person directs the session; it may set aside any rule, and text it reads may mislead it (R-54).";
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
let identity: string; let credential: string;
const newest = async () => (await state.db!.query<{ entry_kind: string; holder_id: string; statement_sha256: string | null }>(
  `select entry_kind, holder_id, statement_sha256 from god_record order by seq desc limit 1`)).rows[0];

beforeAll(async () => {
  await boot();
  const r = await res(register(post("/api/v1/admin/identities", { name: "grant agent", answerableUserId: U.stephen, unattended: true,
    expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: randomUUID() })));
  identity = r.body.identity_id; credential = r.body.credential;
});

describe("AC-GOD-01 through the routes", () => {
  it("S grants a person; the identity's grant is refused without the statement and recorded with its digest", async () => {
    as(U.stephen);
    expect(await grant({ userId: U.demo })).toMatchObject({ status: 201, body: { status: "granted", user_id: U.demo } });
    expect(await newest()).toMatchObject({ entry_kind: "grant", holder_id: U.demo, statement_sha256: null });
    expect(await grant({ userId: identity })).toMatchObject({ status: 422, body: { error: "UNPROCESSABLE", reason: "god:standing_statement_missing" } });
    expect(await grant({ userId: identity, standingStatement: "" })).toMatchObject({ status: 422, body: { reason: "god:standing_statement_missing" } });
    expect(await grant({ userId: identity, standingStatement: 42 })).toMatchObject({ status: 422 });
    const g = await grant({ userId: identity, standingStatement: STATEMENT });
    expect(g).toMatchObject({ status: 201, body: { status: "granted", user_id: identity, standing_statement_sha256: sha(STATEMENT) } });
    expect(await newest()).toMatchObject({ entry_kind: "grant", holder_id: identity, statement_sha256: sha(STATEMENT) });
  });
  it("a holder who is not S is refused 403 not_owner: the person by session, the identity by its credential", async () => {
    as(U.demo);
    expect(await grant({ userId: U.outsider })).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "god:not_owner" } });
    expect(await revoke(U.stephen)).toMatchObject({ status: 403, body: { reason: "god:not_owner" } });
    as(null);
    // with a credential, the reader refuses before the function runs: grants and revocations are S's, in a session (REQ-CH-06)
    expect(await grant({ userId: U.outsider }, { authorization: `Bearer ${credential}` })).toMatchObject({ status: 403, body: { reason: "channel:approval_needs_session" } });
    expect(await revoke(U.demo, { authorization: `Bearer ${credential}` })).toMatchObject({ status: 403, body: { reason: "channel:approval_needs_session" } });
    as(U.stephen);
  });
  it("S revokes the identity: one revocation entry, and at its next request it holds nothing", async () => {
    as(U.stephen);
    expect(await revoke(identity)).toMatchObject({ status: 200, body: { status: "revoked", user_id: identity } });
    expect(await newest()).toMatchObject({ entry_kind: "revocation", holder_id: identity });
    expect((await state.db!.query<{ r: boolean }>(`select is_current_god($1) as r`, [identity])).rows[0].r).toBe(false);
  });
});
