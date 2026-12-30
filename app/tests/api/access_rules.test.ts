// Who reads an approval request and a draft, and which columns of an AI request a member reads (migration 0276). A person who left the
// project, or whose admission ended, reads no approval request of it, also not one that the person raised or decided (C-07; REQ-INB-04;
// REQ-ACC-02). A paired credential and an agent account that save a draft also read it, with the membership rule of the browser
// (REQ-CH-03, REQ-AGT-02; ADR-017 point 1). The data interface gives no member the AI key that a request used, or its reported usage
// (REQ-KEY-10).
// Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { boot, as, ctx, req, res, state, serverMock } from "./_harness";
import { asUser, U } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { newPairedCredential, newPairingCode } from "@/domain/pairing";
vi.mock("@/db/server", () => serverMock());
import { GET as list } from "@/app/api/v1/requests/route";
import { GET as one } from "@/app/api/v1/requests/[requestId]/route";
import { POST as withdraw } from "@/app/api/v1/requests/[requestId]/withdrawal/route";
import { GET as readDraft, PUT as saveDraft } from "@/app/api/v1/projects/[projectId]/drafts/[draftId]/route";

const f = teamFixtures(() => state.db!);
const { q, rpc } = f;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const challengeOf = (verifier: string) => createHash("sha256").update(verifier, "utf8").digest("base64url");
const later = () => new Date(Date.now() + 30 * 864e5).toISOString();
let agent: { id: string; credential: string };
const asPerson = async (who: string, call: () => Promise<Response>) => { as(who); try { return await res(call()); } finally { as(U.stephen); } };
const asBearer = async (call: () => Promise<Response>) => { as(null); try { return await res(call()); } finally { as(U.stephen); } };

beforeAll(async () => {
  await boot();
  const credential = newCredential();
  const r = await rpc("register_service_identity", ["Draft agent", U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, rid(), "session"]);
  agent = { id: r.identity_id, credential };
}, 120_000);

describe("a person who left the project, or whose admission ended, reads no request of it", () => {
  const read = (who: string, id: string) => asPerson(who, () => one(req("GET"), ctx({ requestId: id }))).then((r) => r.status);
  const lists = async (who: string) => {
    const r = await asPerson(who, () => list(req("GET")));
    expect(r.status).toBe(200);
    return JSON.stringify([r.body.inbox, r.body.raised]);
  };
  const remove = (project: string, person: string) => rpc("remove_member_by_owner", [project, person, U.stephen, rid()]);
  const end = (person: string) => rpc("end_admission", [person, "left the organization", U.stephen, rid()]);
  const raise = async (raiser: string, project: string | null, word: string) =>
    (await rpc("raise_request", ["open_choice", project, JSON.stringify({ question: `Which one, ${word}?` }), `Reason ${word}.`, "It goes on.", "It stops.", raiser, rid()])).request.id as string;
  /** A project where `first` declined a request that `raiser` raised, and where `second` is now the approver. */
  const decided = async () => {
    const [first, second, raiser] = [await f.person("First approver"), await f.person("Second approver"), await f.person("Raiser")];
    const { project } = await f.project(first, [second, raiser]);
    const id = await raise(raiser, project, "decided");
    expect((await rpc("decline_request", [id, first, rid()])).status).toBe("declined");
    await rpc("appoint_approver", [project, second, U.stephen, rid()]);
    return { project, first, second, raiser, id };
  };

  it("the person who decided the request reads it while a member, and not after leaving the project", async () => {
    const { project, first, second, id } = await decided();
    expect(await read(first, id)).toBe(200);
    expect(await lists(first)).toContain(id);
    await remove(project, first);
    expect(await read(first, id)).toBe(404);
    expect(await lists(first)).not.toContain(id);
    expect(await read(second, id)).toBe(200);   // the person whom the rule names now
  });
  it("the person who decided the request does not read it after the end of the admission", async () => {
    const { first, id } = await decided();
    expect((await end(first)).status).toBe("ended");
    expect(await read(first, id)).toBe(404);
    expect(await lists(first)).not.toContain(id);
  });
  it("the raiser does not read a closed or a pending request after leaving the project", async () => {
    const { project, second, raiser, id } = await decided();
    const open = await raise(raiser, project, "open");
    for (const x of [id, open]) expect(await read(raiser, x)).toBe(200);
    await remove(project, raiser);
    for (const x of [id, open]) {
      expect(await read(raiser, x)).toBe(404);
      expect(await lists(raiser)).not.toContain(x);
    }
    // the withdrawal gives the text of the request back, so it refuses as it refuses each other person
    expect((await asPerson(raiser, () => withdraw(req("POST", { requestId: rid() }), ctx({ requestId: open })))).status).toBe(404);
    expect(await read(second, open)).toBe(200);
  });
  it("a request that names no project: its raiser reads it until the admission ends", async () => {
    const raiser = await f.person("Raiser of the organization");
    const id = await raise(raiser, null, "no project");
    expect(await read(raiser, id)).toBe(200);
    expect((await end(raiser)).status).toBe("ended");
    expect(await read(raiser, id)).toBe(404);
    expect(await lists(raiser)).not.toContain(id);
    expect(await read(U.stephen, id)).toBe(200);
  });
  it("an agent account that left the project does not read the request that it raised there", async () => {
    const approver = await f.person("Approver");
    const { project } = await f.project(approver, [agent.id]);
    const id = await raise(agent.id, project, "agent");
    const get = () => new Request("http://test.local/api/v1/requests", { headers: { authorization: `Bearer ${agent.credential}` } });
    expect((await asBearer(() => one(get(), ctx({ requestId: id })))).status).toBe(200);
    await remove(project, agent.id);
    expect((await asBearer(() => one(get(), ctx({ requestId: id })))).status).toBe(404);
    expect(JSON.stringify((await asBearer(() => list(get()))).body)).not.toContain(id);
  });
  it("S reads the request that the rule names S for, in a project where S is not a member", async () => {
    const raiser = await f.person("Release raiser");
    const { project } = await f.project(raiser);
    const id = (await rpc("raise_request", ["tag_release", project, JSON.stringify({ tag: "v1" }), "Why.", "It runs.", "It does not run.", raiser, rid()])).request.id as string;
    expect(await read(U.stephen, id)).toBe(200);
    expect(await lists(U.stephen)).toContain(id);
  });
});

describe("a credential that saves a draft also reads it (REQ-CH-03, REQ-AGT-02; ADR-017 point 1)", () => {
  let project: string; let member: string; let draft: string; let paired: string;
  const url = () => `http://test.local/api/v1/projects/${project}/drafts/${draft}`;
  const params = () => ctx({ projectId: project, draftId: draft });
  const get = (credential: string) => asBearer(() => readDraft(new Request(url(), { headers: { authorization: `Bearer ${credential}` } }), params()));
  const put = (credential: string, expectedVersion: number, intent: string) => asBearer(() => saveDraft(new Request(url(), { method: "PUT",
    headers: { authorization: `Bearer ${credential}`, "content-type": "application/json" }, body: JSON.stringify({ expectedVersion, content: { intent }, requestId: randomUUID() }) }), params()));
  beforeAll(async () => {
    member = await f.person("Paired member");
    ({ project } = await f.project(await f.person("Draft approver"), [member, agent.id]));
    draft = (await rpc("create_draft", [project, "Shared draft", member, rid()])).draft_id;
    const code = newPairingCode(), verifier = randomBytes(32).toString("base64url"); paired = newPairedCredential();
    await q(`select approve_pairing($1, 'cyberos cli', 'draft laptop', 'cli', $2, 'http://127.0.0.1:5000/callback', $3, $4)`, [sha(code), challengeOf(verifier), member, rid()]);
    await q(`select redeem_pairing_code($1, $2, 'cyberos cli', 'http://127.0.0.1:5000/callback', $3)`, [sha(code), verifier, sha(paired)]);
  });

  it("the paired credential and the agent account save the draft and read what the browser reads", async () => {
    expect((await put(paired, 0, "from the CLI")).status).toBe(200);
    expect((await put(agent.credential, 1, "from the agent")).status).toBe(200);
    const browser = await asPerson(member, () => readDraft(req("GET"), params()));
    expect(browser).toMatchObject({ status: 200, body: { id: draft, project_id: project, title: "Shared draft", current_version: 2, conflict: null,
      current: { version: 2, content: { intent: "from the agent" }, created_by: agent.id } } });
    for (const credential of [paired, agent.credential]) expect(await get(credential)).toEqual(browser);
  });
  it("each reads its own save conflict, and not the conflict of another", async () => {
    expect((await put(agent.credential, 0, "too late")).status).toBe(409);
    expect((await get(agent.credential)).body.conflict).toMatchObject({ status: "conflict", current: { version: 2, content: { intent: "from the agent" } },
      yours: { base_version: 0, content: { intent: "too late" } } });
    expect((await get(paired)).body.conflict).toBeNull();
  });
  it("each gets 404 for a draft of another project, and after the end of its membership", async () => {
    const other = (await rpc("create_draft", [state.project, "Elsewhere", U.demo, rid()])).draft_id as string;
    for (const credential of [paired, agent.credential]) for (const p of [state.project, project])
      expect((await asBearer(() => readDraft(new Request(url(), { headers: { authorization: `Bearer ${credential}` } }), ctx({ projectId: p, draftId: other })))).status).toBe(404);
    await rpc("remove_member_by_owner", [project, agent.id, U.stephen, rid()]);
    await rpc("remove_member_by_owner", [project, member, U.stephen, rid()]);
    for (const credential of [paired, agent.credential]) expect((await get(credential)).status).toBe(404);
    expect((await asPerson(member, () => readDraft(req("GET"), params()))).status).toBe(404);
  });
});

describe("the data interface gives no member the AI key of a request (REQ-KEY-10)", () => {
  const KEY_COLUMNS = ["key_source", "key_owner", "key_id", "reported_usage", "result"];   // result holds the usage too (result->'usage')
  it("a member reads the request, but not whose key it used or its usage; the requester reads them there neither", async () => {
    const draft = (await rpc("create_draft", [state.project, "AI draft", U.demo, rid()])).draft_id;
    const conversation = (await rpc("start_conversation", [state.project, draft, "", U.demo, rid()])).conversation_id;
    const id = (await q<{ id: string }>(`insert into inference_jobs (project_id, conversation_id, status, request, request_sha256, request_id, created_by, expires_at, key_source, key_owner, key_id, reported_usage)
      values ($1, $2, 'queued', '{}', repeat('0', 64), $3, $4, now() + interval '1 hour', 'member', $4, $5, '{"input_tokens": 7}') returning id`, [state.project, conversation, rid(), U.demo, rid()]))[0].id;
    for (const who of [U.stephen, U.demo]) {
      await asUser(state.db!, who, async () => {
        expect(await q(`select id, created_by, status from inference_jobs where id = $1`, [id])).toEqual([{ id, created_by: U.demo, status: "queued" }]);
      });
      for (const c of [...KEY_COLUMNS, "*"]) await expect(asUser(state.db!, who, async () => { await q(`select ${c} from inference_jobs where id = $1`, [id]); }), c).rejects.toThrow(/permission denied/);
    }
  });
  it("a client role reads each other column of the table, and only those", async () => {
    const cols = await q<{ c: string; r: boolean }>(`select attname::text as c, has_column_privilege('authenticated', attrelid, attnum, 'select') as r from pg_attribute
      where attrelid = 'public.inference_jobs'::regclass and attnum > 0 and not attisdropped`);
    expect(cols.filter((x) => !x.r).map((x) => x.c).sort()).toEqual([...KEY_COLUMNS].sort());
  });
});
