// T-CH01-01 deciding evidence (plan §6 rows CH-01, the approval-route part, and 90; spec §27 REQ-CH-03, REQ-CH-06; ADR-017 points
// 1, 2 and 4): a paired credential made in two steps signs its person in on the application's routes; pairing the same device
// again revokes the earlier credential; a revoked one, one past its expiry and one of a person no longer admitted are refused 401
// `channel:credential_invalid` at their next request; the person and S revoke a credential during a maintenance window too
// (DEC-452, migration 0170); revoke_paired_credential refuses a missing credential, then an actor not admitted, then one who is
// not a party (DEC-468 C1, migration 0173); a remote MCP one while S's switch is off is refused 403
// `channel:remote_mcp_off`; one function gives the reason of each refusal; every approval route refuses any
// bearer 403 `channel:approval_needs_session`, and every approval function refuses every channel but session, at the function too,
// grant_god, revoke_god, correct_god_entry and set_answerable_person with `god:session_only`; a paired credential is never a GOD
// holding. Security-sensitive (key handling, sign-in and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { boot, as, ctx, res, state, serverMock, rpcCalls } from "./_harness";
import { U, withSessions } from "../db";
import { APPROVAL_FUNCTIONS, CHANNEL_CODES, SESSION_ONLY_GOD_FUNCTIONS } from "@/domain/channels";
import { approvalMark, isApprovalRoute, MODULES } from "@/domain/modules";
import { newPairedCredential, newPairingCode, secretDigest } from "@/domain/pairing";
import { DomainError, fromPostgres } from "@/domain/errors";
vi.mock("@/db/server", () => serverMock());
import { GET as turn } from "@/app/api/v1/me/turn/route";
import { GET as godRecord } from "@/app/api/v1/god/record/route";
import { GET as godRecordExport } from "@/app/api/v1/god/record/export/route";
import { POST as proposeAct } from "@/app/api/v1/god/acts/route";
import { POST as claim } from "@/app/api/v1/connector/claim/route";
import { GET as readDraft } from "@/app/api/v1/projects/[projectId]/drafts/[draftId]/route";
import { GET as listProjects, POST as createProject } from "@/app/api/v1/projects/route";
import { GET as readReviewer } from "@/app/api/v1/projects/[projectId]/evidence-reviewer/route";

const APP = join(__dirname, "../..");
const sha = (s: string) => secretDigest(s);
const challengeOf = (verifier: string) => createHash("sha256").update(verifier, "utf8").digest("base64url");
const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => state.db!.query<T>(sql, p).then((r) => r.rows);

/** Pairs a device for a person in the two steps of ADR-017 point 2, as the routes of T-CH01-02 will: the approval in the person's
 *  session, then the redemption with the PKCE verifier. Returns the credential, shown once. */
async function pair(person: string, device = "laptop", source: "cli" | "remote_mcp" = "cli") {
  const code = newPairingCode(), verifier = randomBytes(32).toString("base64url"), credential = newPairedCredential();
  // a remote MCP client is registered, and the label of its credential is its short id (T-CH01-05); "device" is then its name
  const client = source === "cli" ? { client_id: "cyberos cli", id: "cyberos cli" } : (await q<{ c: { client_id: string; id: string } }>(`select mcp_client(mcp_client_issue($1, array['http://127.0.0.1:5000/callback'])) as c`, [device]))[0].c;
  await q(`select approve_pairing($1, $2, $3, $4, $5, 'http://127.0.0.1:5000/callback', $6, $7)`,
    [sha(code), client.client_id, source === "cli" ? device : client.id, source, challengeOf(verifier), person, randomUUID()]);
  const [r] = await q<{ r: { status: string; credential_id: string } }>(
    `select redeem_pairing_code($1, $2, $4, 'http://127.0.0.1:5000/callback', $3) as r`, [sha(code), verifier, sha(credential), client.id]);
  expect(r.r.status).toBe("paired");
  return { credential, id: r.r.credential_id, code, verifier };
}
const withBearer = (credential: string, url = "http://test.local/api/v1/me/turn", method = "GET") =>
  new Request(url, { method, headers: { authorization: `Bearer ${credential}`, "content-type": "application/json" }, body: method === "GET" ? undefined : "{}" });
async function asBearer(credential: string, call: () => Promise<Response>) {
  as(null);
  try { return await res(call()); } finally { as(U.stephen); }
}

beforeAll(async () => { await boot(); });

describe("pairing makes a credential that signs its person in (REQ-CH-03; ADR-017 points 1 and 2)", () => {
  it("a paired credential reads as its person on the application's routes; its use is recorded", async () => {
    const { credential, id } = await pair(U.demo);
    const r = await asBearer(credential, () => turn(withBearer(credential)));
    expect(r.status).toBe(200);
    expect(typeof r.body.count).toBe("number");
    const [row] = await q<{ last_used_at: string | null; hash: string }>(`select last_used_at, hash from paired_credentials where id = $1`, [id]);
    expect(row.last_used_at).not.toBeNull();
    expect(row.hash).toBe(sha(credential));
  });
  it("while a maintenance window is open, a credential still reads, and its use writes nothing (DEC-126; review of 23dbfb00c, M1)", async () => {
    const { credential, id } = await pair(U.demo, "window laptop");
    const used = async () => (await q<{ t: string | null }>(`select last_used_at::text as t from paired_credentials where id = $1`, [id]))[0].t;
    const before = await used();
    await q(`select set_maintenance(true, 'pairing drill', $1, $2)`, [U.stephen, randomUUID()]);
    try {
      expect(await q(`select user_id, source, refusal from resolve_paired_credential($1)`, [sha(credential)])).toEqual([{ user_id: U.demo, source: "cli", refusal: null }]);
      const r = await asBearer(credential, () => turn(withBearer(credential)));
      expect(r.status).toBe(200);
      expect(await used()).toBe(before);
    } finally {
      await q(`select set_maintenance(false, 'pairing drill over', $1, $2)`, [U.stephen, randomUUID()]);
    }
    await q(`select resolve_paired_credential($1)`, [sha(credential)]);
    expect(await used()).not.toBe(before);
  });
  it("an unknown credential, and a value of another shape after the prefix, are refused 401 channel:credential_invalid", async () => {
    for (const c of [newPairedCredential(), "cyos_pat_short"]) {
      const r = await asBearer(c, () => turn(withBearer(c)));
      expect([r.status, r.body.reason], c).toEqual([401, "channel:credential_invalid"]);
      expect(r.body.message).toBe(`[channel:credential_invalid] ${CHANNEL_CODES.credential_invalid.sentence}`);
    }
  });
  it("pairing the same device again revokes the earlier credential in the same transaction; another device keeps its own", async () => {
    const first = await pair(U.demo, "desk");
    const other = await pair(U.demo, "phone");
    const second = await pair(U.demo, "desk");
    expect((await asBearer(first.credential, () => turn(withBearer(first.credential)))).status).toBe(401);
    expect((await asBearer(second.credential, () => turn(withBearer(second.credential)))).status).toBe(200);
    expect((await asBearer(other.credential, () => turn(withBearer(other.credential)))).status).toBe(200);
    const [r] = await q<{ revoked_by: string }>(`select revoked_by from paired_credentials where id = $1`, [first.id]);
    expect(r.revoked_by).toBe(U.demo);
  });
  it("a revoked credential is refused at its next request; the person or S revokes it, anyone else is answered not found", async () => {
    const { credential, id } = await pair(U.demo, "tablet");
    await expect(q(`select revoke_paired_credential($1, $2, $3)`, [id, U.outsider, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(200);
    const [r] = await q<{ r: { status: string } }>(`select revoke_paired_credential($1, $2, $3) as r`, [id, U.stephen, randomUUID()]);
    expect(r.r.status).toBe("revoked");
    expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(401);
    const [again] = await q<{ r: { status: string } }>(`select revoke_paired_credential($1, $2, $3) as r`, [id, U.demo, randomUUID()]);
    expect(again.r.status).toBe("unchanged");
  });
  it("revoke_paired_credential refuses in the order of DEC-461: record_missing 404, then not_admitted 403, then not_credential_party 404 with no reason (DEC-468 C1, 0173)", async () => {
    const { credential, id } = await pair(U.demo, "phone");
    const revoke = (cred: string, actor: string | null) => q(`select revoke_paired_credential($1, $2, $3)`, [cred, actor, randomUUID()]);
    const MISSING = /^ERR_NOT_FOUND: \[core:record_missing\] The record named does not exist\.$/;
    // 1. the fact first: a credential that does not exist, for an admitted person and for one who is not admitted
    await expect(revoke(randomUUID(), U.outsider)).rejects.toThrow(MISSING);
    await expect(revoke(randomUUID(), U.pending)).rejects.toThrow(MISSING);
    // 2. an actor who is not admitted, or none
    for (const actor of [U.pending, null]) {
      await expect(revoke(id, actor)).rejects.toThrow(/^ERR_FORBIDDEN: \[core:not_admitted\] Only an admitted person does this\.$/);
    }
    // 3. an admitted person who is neither the credential's person nor S: the code's sentence, and no detail
    await expect(revoke(id, U.outsider)).rejects.toThrow(
      /^ERR_NOT_FOUND: \[channel:not_credential_party\] This is refused because only the credential's person and the organization owner see it\.$/);
    expect(CHANNEL_CODES.not_credential_party).toEqual({ sentence: "This is refused because only the credential's person and the organization owner see it.",
      clears: "The credential's person or the organization owner revokes it." });
    // the answer to the caller is the answer for a credential that does not exist: 404, no reason (DEC-160)
    const answer = async (cred: string, actor: string) => { try { await revoke(cred, actor); return null; } catch (e) { return fromPostgres(e as { message: string }) as DomainError; } };
    const [notParty, missing] = [await answer(id, U.outsider), await answer(randomUUID(), U.outsider)];
    expect([notParty?.status, notParty?.message, notParty?.reason]).toEqual([404, "NOT_FOUND", undefined]);
    expect([missing?.status, missing?.message, missing?.reason]).toEqual([404, "NOT_FOUND", undefined]);
    // none of the refusals revoked it; its person still revokes it
    expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(200);
    const [r] = await q<{ r: { status: string } }>(`select revoke_paired_credential($1, $2, $3) as r`, [id, U.demo, randomUUID()]);
    expect(r.r.status).toBe("revoked");
  });
  it("during an open maintenance window the person and S each revoke a credential, and it is refused at its next request (DEC-452, 0170)", async () => {
    const own = await pair(U.demo, "window phone"), byS = await pair(U.demo, "window desk");
    await q(`select set_maintenance(true, 'revocation drill', $1, $2)`, [U.stephen, randomUUID()]);
    try {
      expect((await asBearer(own.credential, () => turn(withBearer(own.credential)))).status).toBe(200);
      const request = randomUUID();
      const [a] = await q<{ r: { status: string } }>(`select revoke_paired_credential($1, $2, $3) as r`, [own.id, U.demo, request]);
      expect(a.r.status).toBe("revoked");
      const [b] = await q<{ r: { status: string } }>(`select revoke_paired_credential($1, $2, $3) as r`, [byS.id, U.stephen, randomUUID()]);
      expect(b.r.status).toBe("revoked");
      for (const c of [own, byS]) {
        const r = await asBearer(c.credential, () => turn(withBearer(c.credential)));
        expect([r.status, r.body.reason]).toEqual([401, "channel:credential_invalid"]);
      }
      // the request log keeps the revocation, and the same request id gives the same answer
      expect(await q(`select operation, actor_id from request_log where request_id = $1`, [request]))
        .toEqual([{ operation: "revoke_paired_credential", actor_id: U.demo }]);
      const [again] = await q<{ r: { status: string } }>(`select revoke_paired_credential($1, $2, $3) as r`, [own.id, U.demo, request]);
      expect(again.r.status).toBe("revoked");
      // the window does not change who can revoke: anyone else is still answered not found, not refused for maintenance
      await expect(q(`select revoke_paired_credential($1, $2, $3)`, [byS.id, U.outsider, randomUUID()])).rejects.toThrow(/ERR_NOT_FOUND/);
    } finally {
      await q(`select set_maintenance(false, 'revocation drill over', $1, $2)`, [U.stephen, randomUUID()]);
    }
    expect(await q(`select revoked_by from paired_credentials where id = any($1::uuid[]) order by device_label`, [[own.id, byS.id]]))
      .toEqual([{ revoked_by: U.stephen }, { revoked_by: U.demo }]);
  });
  it("a credential past its expiry is refused at its next request; none lasts more than 90 days", async () => {
    const { credential, id } = await pair(U.demo, "old");
    await q(`update paired_credentials set created_at = now() - interval '91 days', expires_at = now() - interval '1 day' where id = $1`, [id]);
    expect(await q(`select paired_credential_state(revoked_at, expires_at) as s from paired_credentials where id = $1`, [id])).toEqual([{ s: "expired" }]);
    expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(401);
    await expect(q(`update paired_credentials set expires_at = created_at + interval '91 days' where id = $1`, [id])).rejects.toThrow(/paired_credentials_life/);
  });
  it("a credential of a person no longer admitted is refused", async () => {
    const { credential } = await pair(U.outsider, "any");
    expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(200);
    const [before] = await q<{ admitted_at: string; admitted_by: string | null }>(`select admitted_at, admitted_by from users where id = $1`, [U.outsider]);
    await q(`update users set admitted_at = null, admitted_by = null where id = $1`, [U.outsider]);
    try { expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(401); }
    finally { await q(`update users set admitted_at = $2, admitted_by = $3 where id = $1`, [U.outsider, before.admitted_at, before.admitted_by]); }
  });
  it("a remote MCP credential is valid only while S's remote MCP switch is on (ADR-017 point 2)", async () => {
    const { credential } = await pair(U.demo, "mcp client", "remote_mcp");
    expect(await q(`select is_valid_credential($1) as v`, [sha(credential)])).toEqual([{ v: false }]);
    await q(`insert into installation_settings (id, remote_mcp_on) values (1, true) on conflict (id) do update set remote_mcp_on = true`);
    try { expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(200); }
    finally { await q(`update installation_settings set remote_mcp_on = false where id = 1`); }
    // switch off: valid in every other way, so the reader names the switch, 403 (REQ-CH-04; review M2)
    const off = await asBearer(credential, () => turn(withBearer(credential)));
    expect([off.status, off.body.reason]).toEqual([403, "channel:remote_mcp_off"]);
    expect(off.body.message).toBe(`[channel:remote_mcp_off] ${CHANNEL_CODES.remote_mcp_off.sentence}`);
    // a revoked remote MCP credential is not valid in another way: credential_invalid, whatever the switch
    const [row] = await q<{ id: string }>(`select id from paired_credentials where hash = $1`, [sha(credential)]);
    await q(`select revoke_paired_credential($1, $2, $3)`, [row.id, U.demo, randomUUID()]);
    const revoked = await asBearer(credential, () => turn(withBearer(credential)));
    expect([revoked.status, revoked.body.reason]).toEqual([401, "channel:credential_invalid"]);
  });
  it("one function gives the reason; is_valid_credential and resolve_paired_credential agree with it in each case (review M-c)", async () => {
    const reason = async (hash: string) => (await q<{ r: string | null; v: boolean }>(
      `select paired_credential_refusal($1) as r, is_valid_credential($1) as v`, [hash]))[0];
    const resolved = async (hash: string) => (await q<{ refusal: string | null }>(`select refusal from resolve_paired_credential($1)`, [hash]));
    const cases: { name: string; hash: string; expect: string | null; setUp?: () => Promise<void>; tearDown?: () => Promise<void> }[] = [];
    cases.push({ name: "unknown", hash: sha(newPairedCredential()), expect: "credential_invalid" });
    const cli = await pair(U.demo, "m-c cli");
    cases.push({ name: "valid cli", hash: sha(cli.credential), expect: null });
    const revoked = await pair(U.demo, "m-c revoked");
    await q(`select revoke_paired_credential($1, $2, $3)`, [revoked.id, U.demo, randomUUID()]);
    cases.push({ name: "revoked", hash: sha(revoked.credential), expect: "credential_invalid" });
    const old = await pair(U.demo, "m-c expired");
    await q(`update paired_credentials set created_at = now() - interval '91 days', expires_at = now() - interval '1 day' where id = $1`, [old.id]);
    cases.push({ name: "expired", hash: sha(old.credential), expect: "credential_invalid" });
    const mcp = await pair(U.demo, "m-c mcp", "remote_mcp");
    cases.push({ name: "remote MCP, switch off", hash: sha(mcp.credential), expect: "remote_mcp_off" });
    cases.push({ name: "remote MCP, switch on", hash: sha(mcp.credential), expect: null,
      setUp: async () => { await q(`insert into installation_settings (id, remote_mcp_on) values (1, true) on conflict (id) do update set remote_mcp_on = true`); },
      tearDown: async () => { await q(`update installation_settings set remote_mcp_on = false where id = 1`); } });
    const gone = await pair(U.outsider, "m-c not admitted", "remote_mcp");
    const [before] = await q<{ admitted_at: string; admitted_by: string | null }>(`select admitted_at, admitted_by from users where id = $1`, [U.outsider]);
    cases.push({ name: "not admitted, remote MCP, switch off", hash: sha(gone.credential), expect: "credential_invalid",
      setUp: async () => { await q(`update users set admitted_at = null, admitted_by = null where id = $1`, [U.outsider]); },
      tearDown: async () => { await q(`update users set admitted_at = $2, admitted_by = $3 where id = $1`, [U.outsider, before.admitted_at, before.admitted_by]); } });
    for (const c of cases) {
      await c.setUp?.();
      try {
        const r = await reason(c.hash);
        expect(r.r, c.name).toBe(c.expect);
        expect(r.v, c.name).toBe(c.expect === null);
        const rows = await resolved(c.hash);
        // resolve gives a row only for no reason and for remote_mcp_off, with that reason
        expect(rows.map((x) => x.refusal), c.name).toEqual(c.expect === "credential_invalid" ? [] : [c.expect]);
      } finally { await c.tearDown?.(); }
    }
  });
  it("a code is used once: a second redemption, a wrong verifier, another client or another redirect address is refused, the code used up", async () => {
    const code = newPairingCode(), verifier = randomBytes(32).toString("base64url");
    const approve = (c: string) => q(`select approve_pairing($1, 'cyberos cli', 'box', 'cli', $2, 'http://127.0.0.1:5000/callback', $3, $4)`,
      [sha(c), challengeOf(verifier), U.demo, randomUUID()]);
    const redeem = (c: string, v: string, client = "cyberos cli", uri = "http://127.0.0.1:5000/callback") =>
      q<{ r: { status: string; reason?: string } }>(`select redeem_pairing_code($1, $2, $3, $4, $5) as r`, [sha(c), v, client, uri, sha(newPairedCredential())]).then((x) => x[0].r);
    await approve(code);
    expect(await redeem(code, randomBytes(32).toString("base64url"))).toEqual({ status: "refused", reason: "channel:credential_invalid" });
    expect((await redeem(code, verifier)).status).toBe("refused");   // the wrong verifier used the code up
    for (const [client, uri] of [["other client", "http://127.0.0.1:5000/callback"], ["cyberos cli", "http://127.0.0.1:5001/callback"]]) {
      const c = newPairingCode(); await approve(c);
      expect((await redeem(c, verifier, client, uri)).status, `${client} ${uri}`).toBe("refused");
    }
    const late = newPairingCode(); await approve(late);
    await q(`update pairing_authorizations set created_at = now() - interval '11 minutes', expires_at = now() - interval '1 minute' where code_sha256 = $1`, [sha(late)]);
    expect((await redeem(late, verifier)).status).toBe("refused");
  });
});

describe("approvals are never given with a credential (REQ-CH-06; ADR-017 point 4)", () => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
  const files = walk(join(APP, "src/app")).filter((f) => f.endsWith(`${sep}route.ts`));   // the pairing approval is under /connect (T-CH01-02)
  /** Each marked approval (`<METHOD> <pattern>`) with its route file and a path that fills each parameter with a new id. */
  const routes = MODULES.flatMap((m) => m.approvals ?? []).map(approvalMark).map(({ method, pattern }) => {
    const file = files.find((f) => "/" + relative(join(APP, "src/app"), f).split(sep).slice(0, -1).join("/") === pattern);
    const params: Record<string, string> = {};
    const path = pattern.split("/").map((s) => { const m = /^\[(\w+)\]$/.exec(s); if (!m) return s; params[m[1]] = randomUUID(); return params[m[1]]; }).join("/");
    return { file, method, path, params };
  });

  it("the declaration marks each approval route of REQ-CH-06 and of revision v0.27.1 by its method, and each mark names a route file", () => {
    // 12, the ten session-only acts of revision v0.27.1 (DEC-448, DEC-449), the grant and decline of a request (T-AGT01-02), the
    // approval of a pairing (T-CH01-02), S's switches of the entitlement fetch (T-ENT01-03) and of the update check (T-ENT01-04), and a runner's caps and the clear of its
    // stop switch (T-RUN01-01), the send of improvement notes (revision v0.43, DEC-574; T-NOTE01-01), and S's switch of remote MCP (T-CH01-05):
    // 31. Then the ten of the rule of revision v0.46 (T-CH01-07). Less one: only a command on the server stops an owner recovery (REQ-DIST-15)
    expect(routes.length).toBe(40);
    for (const r of routes) expect(r.file, `${r.method} ${r.path}`).toBeDefined();
    for (const r of routes) expect(isApprovalRoute(r.method, r.path), `${r.method} ${r.path}`).toBe(true);
  });
  it("every approval route refuses any bearer 403 channel:approval_needs_session, a paired or service credential or another value, before anything runs", async () => {
    for (const r of routes) {
      const mod = (await import(r.file!)) as Record<string, (req: Request, c: unknown) => Promise<Response>>;
      for (const value of [newPairedCredential(), `cyos_svc_${"a".repeat(43)}`, "some-device-token"]) {
        const out = await asBearer(value, () => mod[r.method](withBearer(value, `http://test.local${r.path}`, r.method), ctx(r.params)));
        expect([out.status, out.body.reason], `${r.method} ${r.path} ${value.slice(0, 9)}`).toEqual([403, "channel:approval_needs_session"]);
      }
    }
  });
  it("a paired credential still reads the project list and a project's evidence reviewer: only the write of these paths is marked (AC-CH-01; DEC-449)", async () => {
    const { credential } = await pair(U.demo, "reader");
    const list = await asBearer(credential, () => listProjects(withBearer(credential, "http://test.local/api/v1/projects")));
    expect(list.status).toBe(200);
    const reviewer = await asBearer(credential, () =>
      readReviewer(withBearer(credential, `http://test.local/api/v1/projects/${state.project}/evidence-reviewer`), ctx({ projectId: state.project })));
    expect(reviewer.status).toBe(200);
    // the write of the same paths, with the same credential, is refused before anything runs
    const write = await asBearer(credential, () => createProject(withBearer(credential, "http://test.local/api/v1/projects", "POST")));
    expect([write.status, write.body.reason]).toEqual([403, "channel:approval_needs_session"]);
  });
  it("every approval function refuses each channel but session in the function too: approval_needs_session, or god:session_only for S's four", async () => {
    const fns = await q<{ sig: string; fn: string; types: string[] }>(`
      select p.oid::regprocedure::text as sig, p.proname::text as fn,
             array(select format_type(t, null) from unnest(p.proargtypes) t) as types
        from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = any($1::text[])`, [[...APPROVAL_FUNCTIONS]]);
    expect(new Set(fns.map((f) => f.fn))).toEqual(new Set(APPROVAL_FUNCTIONS));
    for (const f of fns) {
      const args = f.types.map((t, i) => (i === f.types.length - 1 ? "$1" : `null::${t}`)).join(", ");
      expect(f.types.at(-1), f.sig).toBe("text");
      const code = (SESSION_ONLY_GOD_FUNCTIONS as readonly string[]).includes(f.fn) ? "god:session_only" : "channel:approval_needs_session";
      for (const channel of ["paired", "agent", "browser", null]) {
        await expect(q(`select ${f.fn}(${args})`, [channel]), `${f.sig} ${channel}`).rejects.toThrow(`ERR_FORBIDDEN: [${code}]`);
      }
      // the channel session passes the check: what answers next is another refusal of the null inputs, raised or returned
      // (end_admission returns {status: refused, reason: core:not_owner})
      const out = await q(`select ${f.fn}(${args}) as r`, ["session"]).then((r) => JSON.stringify(r), (e: Error) => e.message);
      expect(out, f.sig).not.toMatch(/approval_needs_session|session_only/);
    }
  });
});

describe("a paired credential is never a GOD holding (ADR-017 point 2; channel:paired_not_god)", () => {
  it("the two-argument is_current_god is false for paired and for a channel not declared, as the one-argument form for session and agent", async () => {
    const rows = await q<{ c: string | null; v: boolean }>(`select c, is_current_god($1, c) as v from unnest(array['session', 'agent', 'paired', 'other', null]) c`, [U.stephen]);
    expect(rows.map((r) => [r.c, r.v]), JSON.stringify(rows)).toEqual([["session", true], ["agent", true], ["paired", false], ["other", false], [null, false]]);
  });
  it("a view the organization owner reads with a paired credential says no GOD holding; with the session it says yes", async () => {
    const view = (channel: string) => q<{ v: { is_god: boolean } }>(`select project_view($1, $2, $3) as v`, [state.project, U.stephen, channel]).then((r) => r[0].v.is_god);
    expect(await view("session")).toBe(true);
    expect(await view("paired")).toBe(false);
  });
  it("god_record_view refuses the organization owner's paired credential, as anyone who holds no GOD", async () => {
    await expect(q(`select god_record_view($1, 'paired')`, [U.stephen])).rejects.toThrow(/god:not_god_holder/);
    await expect(q(`select god_record_view($1, 'session')`, [U.stephen])).resolves.toBeDefined();
  });
});

describe("a paired credential reaches the channel functions with its channel (ADR-017 point 2; review M4, M5, L3)", () => {
  it("S's paired credential reads no GOD record and proposes no GOD act: god:not_god_holder; the database gets p_channel paired", async () => {
    const { credential } = await pair(U.stephen, "owner laptop");
    rpcCalls.length = 0;
    const read = await asBearer(credential, () => godRecord(withBearer(credential, "http://test.local/api/v1/god/record")));
    expect([read.status, read.body.reason]).toEqual([403, "god:not_god_holder"]);
    const view = rpcCalls.filter((c) => c.fn === "god_record_view");
    expect(view.length).toBeGreaterThan(0);
    for (const c of view) expect(c.args.p_channel, "god_record_view").toBe("paired");
    // the export asks the same question with the same channel (T-GOD02-10); before, the answer was the record
    const exported = await asBearer(credential, () => godRecordExport(withBearer(credential, "http://test.local/api/v1/god/record/export")));
    expect([exported.status, exported.body.reason]).toEqual([403, "god:not_god_holder"]);
    rpcCalls.length = 0;
    const body = { operation: "probe", subjectKind: "users", subjectId: U.demo, subjectSha256: "0".repeat(64), ruleCodes: ["C-26"], args: {}, requestId: randomUUID() };
    as(null);
    let proposed;
    try {
      proposed = await res(proposeAct(new Request("http://test.local/api/v1/god/acts", { method: "POST",
        headers: { authorization: `Bearer ${credential}`, "content-type": "application/json" }, body: JSON.stringify(body) })));
    } finally { as(U.stephen); }
    expect([proposed.status, proposed.body.reason]).toEqual([403, "god:not_god_holder"]);
    const propose = rpcCalls.filter((c) => c.fn === "propose_god_act");
    expect(propose.length).toBe(1);
    expect(propose[0].args.p_channel).toBe("paired");
  });
  it("the drafts read answers a paired credential as its person: 200 for a member, 404 for a person who is not (0276; tests/api/access_rules.test.ts)", async () => {
    const draftId = (await q<{ r: { draft_id: string } }>(`select create_draft($1, 'Paired read', $2, $3) as r`, [state.project, U.demo, randomUUID()]))[0].r.draft_id;
    const outsider = randomUUID();
    await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, 'paired.outsider@example.test', now(), $2)`, [outsider, U.stephen]);
    for (const [person, status] of [[U.demo, 200], [outsider, 404]] as const) {
      const { credential } = await pair(person, "drafts laptop");
      const r = await asBearer(credential, () => readDraft(withBearer(credential, `http://test.local/api/v1/projects/${state.project}/drafts/${draftId}`),
        ctx({ projectId: state.project, draftId })));
      expect([r.status, r.body.id]).toEqual([status, status === 200 ? draftId : undefined]);
    }
  });
  it("a paired credential on a connector route is refused 401 channel:credential_wrong_route (review L3)", async () => {
    const { credential } = await pair(U.demo, "connector laptop");
    const r = await asBearer(credential, () => claim(withBearer(credential, "http://test.local/api/v1/connector/claim", "POST")));
    expect([r.status, r.body.reason]).toEqual([401, "channel:credential_wrong_route"]);
    expect(r.body.message).toBe(`[channel:credential_wrong_route] ${CHANNEL_CODES.credential_wrong_route.sentence}`);
  });
});

describe("the end of an admission revokes the person's credentials and uses up their approved pairings (REQ-CH-03, REQ-KEY-09; security review of 08ac048bb)", () => {
  let seq = 0;
  /** An admitted person who holds no role that refuses the end of the admission. */
  async function admitted() {
    const id = randomUUID(), email = `revival${++seq}@example.test`;
    await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, now(), $3)`, [id, email, U.stephen]);
    return { id, email };
  }
  const endAdmission = async (person: string) =>
    (await q<{ r: Record<string, unknown> }>(`select end_admission($1, 'left the organization', $2, $3) as r`, [person, U.stephen, randomUUID()]))[0].r;
  const admitAgain = (p: { id: string; email: string }) => q(`select admit_user($1, $2, $3, $4)`, [p.id, p.email, U.stephen, randomUUID()]);

  it("a credential from before the end stays refused 401 channel:credential_invalid after S admits the person again", async () => {
    const p = await admitted();
    const { credential, id } = await pair(p.id, "revival laptop");
    const other = await pair(p.id, "revival phone", "remote_mcp");
    expect((await asBearer(credential, () => turn(withBearer(credential)))).status).toBe(200);
    expect(await endAdmission(p.id)).toMatchObject({ status: "ended", credentials_revoked: 2 });
    expect(await q(`select revoked_by from paired_credentials where id = any($1::uuid[]) and revoked_at is not null order by id`, [[id, other.id]]))
      .toEqual([{ revoked_by: U.stephen }, { revoked_by: U.stephen }]);
    await admitAgain(p);
    const r = await asBearer(credential, () => turn(withBearer(credential)));
    expect([r.status, r.body.reason]).toEqual([401, "channel:credential_invalid"]);
    expect(await q(`select paired_credential_refusal($1) as r`, [sha(credential)])).toEqual([{ r: "credential_invalid" }]);
    expect(await q(`select paired_credential_refusal($1) as r`, [sha(other.credential)])).toEqual([{ r: "credential_invalid" }]);
    // a new pairing after the new admission works: only the old credentials stay dead
    const fresh = await pair(p.id, "revival laptop");
    expect((await asBearer(fresh.credential, () => turn(withBearer(fresh.credential)))).status).toBe(200);
  });
  it("an approved pairing that is not redeemed is used up: after S admits the person again, its code is refused and makes no credential", async () => {
    const p = await admitted();
    const code = newPairingCode(), verifier = randomBytes(32).toString("base64url");
    await q(`select approve_pairing($1, 'cyberos cli', 'revival desk', 'cli', $2, 'http://127.0.0.1:5000/callback', $3, $4)`,
      [sha(code), challengeOf(verifier), p.id, randomUUID()]);
    expect(await endAdmission(p.id)).toMatchObject({ status: "ended", credentials_revoked: 0 });
    expect(await q(`select used_at is not null as used, credential_id from pairing_authorizations where code_sha256 = $1`, [sha(code)]))
      .toEqual([{ used: true, credential_id: null }]);
    await admitAgain(p);
    const [r] = await q<{ r: Record<string, unknown> }>(`select redeem_pairing_code($1, $2, 'cyberos cli', 'http://127.0.0.1:5000/callback', $3) as r`,
      [sha(code), verifier, sha(newPairedCredential())]);
    expect(r.r).toEqual({ status: "refused", reason: "channel:credential_invalid" });
    expect(await q(`select count(*)::int as n from paired_credentials where user_id = $1`, [p.id])).toEqual([{ n: 0 }]);
  });
  it("a credential that the person revoked before keeps its own revocation; the count names only the credentials that this end revokes", async () => {
    const p = await admitted();
    const { id } = await pair(p.id, "revival tablet");
    await q(`select revoke_paired_credential($1, $2, $3)`, [id, p.id, randomUUID()]);
    expect(await endAdmission(p.id)).toMatchObject({ status: "ended", credentials_revoked: 0 });
    expect(await q(`select revoked_by from paired_credentials where id = $1`, [id])).toEqual([{ revoked_by: p.id }]);
  });
});

describe("two redemptions for the same person and device (review L1)", () => {
  // two connections are needed; PGlite has one, so this runs only on staging
  it.skipIf(!process.env.STAGING_DATABASE_URL)("the second waits for the first's lock, then revokes the first: one credential stays valid", async () => {
    const make = async () => {
      const code = newPairingCode(), verifier = randomBytes(32).toString("base64url");
      await q(`select approve_pairing($1, 'cyberos cli', 'race laptop', 'cli', $2, 'http://127.0.0.1:5000/callback', $3, $4)`,
        [sha(code), challengeOf(verifier), U.demo, randomUUID()]);
      return { code, verifier, credential: newPairedCredential() };
    };
    const a = await make(), b = await make();
    const redeem = `select redeem_pairing_code($1, $2, 'cyberos cli', 'http://127.0.0.1:5000/callback', $3)`;
    await withSessions(state.db!, 2, async ([s1, s2]) => {
      await s1.query("begin"); await s2.query("begin");
      await s1.query(redeem, [sha(a.code), a.verifier, sha(a.credential)]);
      const second = s2.query(redeem, [sha(b.code), b.verifier, sha(b.credential)]);
      second.catch(() => {});   // a handler now; the await below still fails the test on a rejection
      for (let i = 0; i < 100; i++) {
        if ((await q<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [s2.pid]))[0]?.w === "advisory") break;
        await new Promise((r) => setTimeout(r, 50));
      }
      expect((await q<{ w: string | null }>(`select wait_event as w from pg_stat_activity where pid = $1`, [s2.pid]))[0].w).toBe("advisory");
      await s1.query("commit"); await second; await s2.query("commit");
    });
    const rows = await q<{ hash: string; revoked: boolean }>(`select hash, revoked_at is not null as revoked from paired_credentials where hash = any($1::text[]) order by created_at`,
      [[sha(a.credential), sha(b.credential)]]);
    expect(rows.map((r) => r.revoked)).toEqual([true, false]);
  });
});

describe("a redemption and the end of the admission at the same time (migration 0164; review of 08908d660, L1)", () => {
  // two connections are needed; PGlite has one, so this runs only on staging
  const redeem = `select redeem_pairing_code($1, $2, 'cyberos cli', 'http://127.0.0.1:5000/callback', $3) as r`;
  const end = `select end_admission($1, 'left the organization', $2, $3) as r`;
  /** An admitted person with an approved pairing that nobody redeemed. */
  async function approved(device: string) {
    const id = randomUUID();
    await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, now(), $3)`, [id, `race-${id.slice(0, 8)}@example.test`, U.stephen]);
    const code = newPairingCode(), verifier = randomBytes(32).toString("base64url"), credential = newPairedCredential();
    await q(`select approve_pairing($1, 'cyberos cli', $2, 'cli', $3, 'http://127.0.0.1:5000/callback', $4, $5)`,
      [sha(code), device, challengeOf(verifier), id, randomUUID()]);
    return { id, code, verifier, credential };
  }
  /** Waits until session `waiter` waits for session `holder`. */
  async function blockedOn(waiter: { pid: number }, holder: { pid: number }) {
    for (let i = 0; i < 300; i++) {
      if ((await q<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [holder.pid, waiter.pid]))[0].w) return;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error("the second session never waited for the first");
  }
  it.skipIf(!process.env.STAGING_DATABASE_URL)("the redemption first: the end waits for it, then revokes the new credential", async () => {
    const p = await approved("race first redeem");
    let ended: Record<string, unknown> = {};
    await withSessions(state.db!, 2, async ([s1, s2]) => {
      await s1.query("begin"); await s2.query("begin");
      expect((await s1.query<{ r: { status: string } }>(redeem, [sha(p.code), p.verifier, sha(p.credential)])).rows[0].r.status).toBe("paired");
      const second = s2.query<{ r: Record<string, unknown> }>(end, [p.id, U.stephen, randomUUID()]);
      second.catch(() => {});   // a handler now; the await below still fails the test on a rejection
      await blockedOn(s2, s1);
      await s1.query("commit");
      ended = (await second).rows[0].r; await s2.query("commit");
    });
    expect(ended).toMatchObject({ status: "ended", credentials_revoked: 1 });
    expect(await q(`select paired_credential_refusal($1) as r`, [sha(p.credential)])).toEqual([{ r: "credential_invalid" }]);
    expect(await q(`select revoked_by from paired_credentials where hash = $1`, [sha(p.credential)])).toEqual([{ revoked_by: U.stephen }]);
  });
  it.skipIf(!process.env.STAGING_DATABASE_URL)("the end first: the redemption waits for it, then is refused and makes no credential", async () => {
    const p = await approved("race first end");
    let redeemed: Record<string, unknown> = {};
    await withSessions(state.db!, 2, async ([s1, s2]) => {
      await s1.query("begin"); await s2.query("begin");
      expect((await s1.query<{ r: { status: string } }>(end, [p.id, U.stephen, randomUUID()])).rows[0].r.status).toBe("ended");
      const second = s2.query<{ r: Record<string, unknown> }>(redeem, [sha(p.code), p.verifier, sha(p.credential)]);
      second.catch(() => {});   // a handler now; the await below still fails the test on a rejection
      await blockedOn(s2, s1);
      await s1.query("commit");
      redeemed = (await second).rows[0].r; await s2.query("commit");
    });
    expect(redeemed).toEqual({ status: "refused", reason: "channel:credential_invalid" });
    expect(await q(`select count(*)::int as n from paired_credentials where user_id = $1`, [p.id])).toEqual([{ n: 0 }]);
  });
});
