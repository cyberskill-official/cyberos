// T-V048-01 item J (DEC-618; REQ-ENT-05, REQ-CH-06, REQ-CH-03): after the end of the entitlement, the owner's export of a project that the
// owner is not a member of runs only in the signed-in browser. The export has three routes: the POST, the GET of the pages, and the
// address of each attached file. Each way in is tested: the browser session, a paired device, a workstation token, an agent account's
// credential and a GOD act. A member keeps the access of a paired device. Security-sensitive (access rules).
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { as, ctx, req, res, rpcCalls, state, serverMock, whole } from "./_harness";
import { entitleModules, openLocal, seed, U, withRollback } from "../db";
import { rid, teamFixtures } from "../team-fixtures";
import { finalExportRefusal } from "@/domain/channels";
import { newPairedCredential, newPairingCode, secretDigest } from "@/domain/pairing";
vi.mock("@/db/server", () => serverMock());
import * as Exports from "@/app/api/v1/exports/route";
import { POST as accessPost } from "@/app/api/v1/objects/[sha]/access/route";

const f = teamFixtures(() => state.db!);
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const URL_ = "http://test.local/api/v1/exports", BYTES = new TextEncoder().encode("an attached file");
const sha = (b: string | Uint8Array) => createHash("sha256").update(b).digest("hex");

/** One request: `token` is the bearer of a device or an account; without it, the request has the owner's browser session. */
const send = (handler: (r: Request) => Promise<Response>, r: Request, token?: string, who: string = U.stephen) => {
  as(token ? null : who); if (token) r.headers.set("authorization", `Bearer ${token}`); return res(handler(r));
};
const make = (projectId: string, token?: string, who?: string) => send(Exports.POST, req("POST", { kind: "project-archive", scope: { projectId }, requestId: randomUUID() }, URL_), token, who);
const page = (id: string, token?: string, who?: string) => send(Exports.GET, new Request(`${URL_}?exportId=${id}&from=0`), token, who);
const saved = (id: string, token?: string, requestId: string = randomUUID()) => send(Exports.POST, req("POST", { kind: "project-archive", saved: id, requestId }, URL_), token);
const file = (projectId: string, s: string, token?: string, who?: string) => send((r) => accessPost(r, ctx({ sha: s })), req("POST", { projectId }), token, who);

/** A paired device of a person: the approval in the browser, then the redemption with the PKCE verifier (ADR-017 point 2). */
async function pair(person: string) {
  const code = newPairingCode(), verifier = randomBytes(32).toString("base64url"), credential = newPairedCredential();
  await q(`select approve_pairing($1, 'cyberos cli', 'laptop', 'cli', $2, 'http://127.0.0.1:5000/callback', $3, $4)`,
    [secretDigest(code), createHash("sha256").update(verifier).digest("base64url"), person, randomUUID()]);
  await q(`select redeem_pairing_code($1, $2, 'cyberos cli', 'http://127.0.0.1:5000/callback', $3)`, [secretDigest(code), verifier, secretDigest(credential)]);
  return credential;
}
const REFUSED = [403, "channel:approval_needs_session"];
const outcome = (r: { status: number; body: { reason?: string } }) => [r.status, r.body.reason];

let other: string, mine: string, approver: string, ownerDevice: string, approverDevice: string, before: string; const FILE = sha(BYTES), OWN_FILE = sha("mine");
beforeAll(async () => {
  state.db = await openLocal(); ({ project: state.project } = await seed(state.db)); mine = state.project;
  approver = await f.person("Approver"); ({ project: other } = await f.project(approver));
  for (const [s, p] of [[FILE, other], [OWN_FILE, mine]]) {
    await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, $2, 'text/plain', $3, $4)`, [s, BYTES.length, `p/${s}`, approver]);
    await q(`insert into object_bindings (sha256, project_id, created_by) values ($1, $2, $3)`, [s, p, approver]); state.blobs.set(`evidence/p/${s}`, BYTES);
  }
  ownerDevice = await pair(U.stephen); approverDevice = await pair(approver);
}, 120_000);
beforeEach(() => as(U.stephen));

describe("while SDD is entitled: a paired device works as today", () => {
  it("the approver exports, reads the pages, opens a file and records the saved file from a paired device", async () => {
    const r = await make(other, approverDevice); expect(r.status).toBe(201); before = r.body.export_id;
    expect((await page(before, approverDevice)).status).toBe(200);
    expect((await file(other, FILE, approverDevice)).status).toBe(200);
    expect((await saved(before, approverDevice)).status).toBe(200);
  });
  it("a project that the owner is not a member of stays not found, in the browser and on a device", async () => {
    for (const t of [undefined, ownerDevice]) { expect((await make(other, t)).status).toBe(404); expect((await file(other, FILE, t)).status).toBe(404); }
  });
  it("the holder of the GOD act that made an export reads its pages with the browser and with an agent account, and not from a paired device", async () => {
    await withRollback(state.db!, async () => {
      await q(`insert into org_admins (user_id, created_by) select $1, $1 where not exists (select 1 from org_admins where user_id = $1 and effective_to is null)`, [U.stephen]);
      await q(`set local session_replication_role = 'replica'`); await q(`alter table god_acts disable trigger user`);
      await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, applying_txid, approved_by, args, request_id, run_request_id, decided_at)
        select gen_random_uuid(), $1, 'owner:fixture', 'export_project_archive', '{sdd:not_approver}', 'projects', $2, $3, 's', encode(sha256('s'::bytea), 'hex'), 'applied', 1, $1, '{}', gen_random_uuid(), request_id, now() from exports where id = $4`,
        [U.stephen, other, "0".repeat(64), before]);
      await q(`set local session_replication_role = 'origin'`);
      expect((await page(before)).status).toBe(200);
      const [agent] = await q<{ r: { parts: unknown[] } }>(`select export_archive_page($1, $2, 0, 'agent') as r`, [before, U.stephen]); expect(agent.r.parts.length).toBeGreaterThan(0);
      expect((await page(before, ownerDevice)).status).toBe(403);
    });
  });
});

describe("while SDD is not entitled: the owner's export of a project they are not a member of", () => {
  let made: string;
  beforeAll(async () => { await entitleModules(state.db!, ["evolve"]); as(U.stephen); made = (await whole(make(other))).body.export_id; });

  it("the browser session gets the export, its pages and its attached file, and records the saved file", async () => {
    expect(made).toMatch(/^[0-9a-f-]{36}$/);
    expect((await page(made)).status).toBe(200);
    expect((await file(other, FILE)).status).toBe(200);
    expect(outcome(await saved(made))[0]).toBe(200);
  });
  it("a paired device of the owner gets the declared refusal on each route, also for an archive that the browser made, and nothing is stored", async () => {
    const n = await q(`select 1 from exports`); rpcCalls.length = 0;
    const r = await make(other, ownerDevice);
    expect(outcome(r)).toEqual(REFUSED); expect(r.body.message).toContain("runs only in the browser");
    expect(rpcCalls.map((c) => c.fn)).not.toContain("export_project_archive");   // refused before the GOD record and the file store are read
    expect(outcome(await page(made, ownerDevice))).toEqual(REFUSED);
    const x = await file(other, FILE, ownerDevice); expect(outcome(x)).toEqual(REFUSED); expect(x.body.url).toBeUndefined();
    expect(outcome(await saved(made, ownerDevice))).toEqual(REFUSED);
    expect(await q(`select 1 from exports`)).toHaveLength(n.length);
    expect(await q(`select allowed, reason from object_access_log where actor_id = $1 order by created_at desc, id desc limit 1`, [U.stephen]))
      .toEqual([{ allowed: false, reason: "the export after the end of the entitlement, not in the browser" }]);
  });
  it("the database refuses each channel that is not the session, a missing one too, with the declared sentence", async () => {
    for (const c of ["paired", "agent", null]) {
      const text = (p: Promise<unknown>) => p.then(() => "not refused", (e: Error) => e.message);
      expect(await text(q(`select export_project_archive($1, $2, $3, null, null, true, $4)`, [other, U.stephen, rid(), c])), String(c)).toContain(finalExportRefusal());
      expect(await text(q(`select export_archive_page($1, $2, 0, $3)`, [made, U.stephen, c])), String(c)).toContain(finalExportRefusal());
      expect(await text(q(`select record_archive_saved($1, $2, $3, $4)`, [made, U.stephen, rid(), c])), String(c)).toContain(finalExportRefusal());
      expect((await q<{ r: unknown }>(`select authorize_object_access($1, $2, $3, $4) as r`, [FILE, other, U.stephen, c]))[0].r, String(c)).toEqual({ allowed: false, reason: "channel:approval_needs_session" });
    }
  });
  it("a workstation token is no person on these routes: 401 on each", async () => {
    const token = randomBytes(32).toString("hex");
    const [c] = await q<{ r: { code: string } }>(`select create_pairing_code($1, $2) as r`, [U.stephen, rid()]);
    await q(`select pair_device($1, 'desk', $2)`, [c.r.code, sha(token)]);
    for (const r of [make(other, token), page(made, token), file(other, FILE, token), saved(made, token)]) expect((await r).status).toBe(401);
  });
  it("a project that the owner is a member of works from a paired device as before", async () => {
    const r = await make(mine, ownerDevice); expect(r.status).toBe(201);
    expect((await page(r.body.export_id, ownerDevice)).status).toBe(200);
    expect((await file(mine, OWN_FILE, ownerDevice)).status).toBe(200);
    expect((await saved(r.body.export_id, ownerDevice)).status).toBe(200);
  });
  it("a GOD act on such a project gives the channel of the act: without the code the run is refused, with it the export is made", async () => {
    for (const [codes, answer] of [["{C-06-membership,sdd:not_approver}", /\[channel:approval_needs_session\]/], ["{C-06-membership,channel:approval_needs_session,sdd:not_approver}", null]] as const)
      await withRollback(state.db!, async () => {
        const act = randomUUID();
        await q(`select set_config('cyberos.core_write', 'restore', true)`);
        await q(`insert into god_acts (id, holder, holder_ref, operation, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, state, applying_txid, approved_by, args, request_id)
          values ($1, $2, 'owner:fixture', 'export_project_archive', $6, 'projects', $3, $4, 's', encode(sha256('s'::bytea), 'hex'), 'applying', txid_current(), $2, '{"p_god_anchor": null}', $5)`, [act, U.stephen, other, "0".repeat(64), rid(), codes]);
        await q(`select set_config('cyberos.core_write', '', true)`); await q(`select set_config('cyberos.god_act', $1, true)`, [act]);
        const run = q<{ r: { status: string } }>(`select god_run_operation(a) as r from god_acts a where a.id = $1`, [act]);
        if (answer) await expect(run).rejects.toThrow(answer); else expect((await run)[0].r.status).toBe("exported");
      });
  });
  it("another person reads nothing of it after the end: the approver of the project neither, in the browser or in the database", async () => {
    expect((await page(made, undefined, approver)).status).toBe(422);
    await expect(q(`select export_archive_page($1, $2, 0)`, [made, approver])).rejects.toThrow(/entitlement/);
  });
});

describe("the record of a saved file (T-ENT01-07; REQ-EXP-03)", () => {
  const row = async () => (await q<{ r: { projects: Array<{ project_id: string; last_saved_at: string | null; started_at: string | null }> } }>(`select projects_for_final_export($1) as r`, [U.stephen]))[0].r.projects.find((p) => p.project_id === other)!;
  it("an export that only started is not a saved one; the list gives both times apart, and the time of the record is the time of the end of the download", async () => {
    await withRollback(state.db!, async () => {
      await q(`alter table request_log disable trigger user`); await q(`delete from request_log where operation = 'record_archive_saved'`);
      expect(await row()).toMatchObject({ last_saved_at: null, started_at: expect.any(String) });
      const [e] = await q<{ id: string }>(`select id from exports where project_id = $1 and created_by = $2 order by created_at desc limit 1`, [other, U.stephen]);
      await q(`select record_archive_saved($1, $2, $3)`, [e.id, U.stephen, rid()]);
      const [{ at }] = await q<{ at: string }>(`select to_jsonb(created_at) #>> '{}' as at from request_log where operation = 'record_archive_saved'`);
      expect(await row()).toMatchObject({ last_saved_at: at, started_at: null });
      await q(`update request_log set created_at = now() - interval '1 day' where operation = 'record_archive_saved'`);
      await q(`select export_project_archive($1, $2, $3, null, null, true)`, [other, U.stephen, rid()]);
      const later = await row(); expect(later.started_at).not.toBeNull(); expect(later.last_saved_at).not.toBeNull();
    });
  });
  it("the same request again gets the first answer; another person's export and an unknown one are not found", async () => {
    as(U.stephen); const id = (await make(other)).body.export_id, r = randomUUID();
    const one = await saved(id, undefined, r), two = await saved(id, undefined, r);
    expect(one.body).toEqual({ status: "recorded", export_id: id, project_id: other }); expect(two.body).toEqual(one.body);
    expect(await q(`select 1 from request_log where request_id = $1`, [r])).toHaveLength(1);
    expect((await saved(before)).status).toBe(404); expect((await saved(randomUUID())).status).toBe(404);
  });
});
