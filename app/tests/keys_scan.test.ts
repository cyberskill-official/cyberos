// T-KEYS01-07 deciding evidence, the scan of ADR-010 point 6 (spec REQ-KEY-08; AC-KEY-03 scan part; plan §6 row KEY-03): two
// distinctive synthetic keys, the organization's and a member's, are saved through the real routes and driven down every path a key
// takes: a successful cloud send and a provider's 401 through the stub provider on 127.0.0.1, the key routes' refusals (a bad shape
// with the key in the body, the key in the address, a body that is not JSON, not_owner, a malformed key-encryption key holding the
// key, no key-encryption key at all), the inference route's answers (an extra key field ignored, refused key_invalid), S's removal
// of a member's key and the end of a member's admission. Then every output that runs in-process is produced: both export kinds,
// the trace, a handoff, a projection, the recovery export, the installer's backup and report, the diagnostics output and the
// journal check with its alerts; every table but provider_keys is read (request_log and provider_key_events among them), and the
// server's log output (console) is captured for the whole file. The scan searches all of it for each key in plain, base64 (standard and
// URL-safe), hex and URL-encoded forms and a part of it, and for the stored ciphertexts and the key-encryption key: any hit fails.
// The scan also searches for the stored nonces, and for the bytes of each ciphertext and nonce in hex, as a bytea copy or a logged
// Buffer shows them.
// The exception (revision v0.28, DEC-426; ADR-010 points 3 and 6): a GOD read of a key row (god_read inside a GOD act, ADR-016
// point 4) returns its stored form, the ciphertext, nonce and key-encryption-key version, and never the plain key. The scan accepts
// that row's stored form only in four answers, and the test makes sure that each of them returns it. The first is a holder's
// approval of a GOD read. The second is the approval of a directed agent's GOD read, to the person who directs the agent. The
// third is the agent's request to POST /api/v1/god/acts/:actId/read (use_god_read_act). The scan searches each of these answers
// for each key in every form, for the key-encryption key and for every other row's ciphertext and nonce. The acts' other answers,
// their entries and the request log are outputs like every other.
// T-GOD03-07: the fourth answer is the proposal of an unattended agent, whose GOD read applies at once. The other ways to the same row
// are outputs too: each request sent again, a second /read, the digest, the act's view, the GOD record and its export, a GOD change
// of the row (applied, refused by a constraint, malformed) and the GOD delete of the row.
// The release build (sdd/tools/sdd_release.py, Python) runs here over a small application output, with the configured key-encryption
// key in its environment: every file of the archive is scanned, and an output that carries a seeded key is refused without a word
// of it (keys01-review-lows L8). sdd/tools/test_sdd_release.py tests its deny-list form by form.
// Not covered here: the scheduled routes' own wrappers (cron/export needs the Blob store: runExport is run
// directly; cron/inference sends to the profile's real endpoint: the sender is run with the stub as its endpoint).
import { withSessionCode } from "./_session_code";
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { inspect } from "node:util";
import { testDir } from "./support/test_dir";
import type { SupabaseClient } from "@supabase/supabase-js";
import { as, boot, ctx, req, res, serverMock, state } from "./api/_harness";
import { U } from "./db";
import { MemoryExportStore } from "./mirror-fakes";
import { PRIVILEGE_CATALOG } from "../supabase/privilege-catalog";
import { forms, KEK_ENV, KEY_MEMBER, KEY_ORG, scan, type Output } from "./keys_seed";
import { startStubProvider, type StubProvider } from "@/domain/providers/stub";
import { runExport, SCHEMA_MIGRATION } from "@/domain/export";
import { runJournalCheck, KEY_COLUMNS, type DecisionRow, type JournalEntry, type JournalStore } from "@/ops/journal";
import type { Alert } from "@/ops/alerts";
import { takeBackup } from "../installer/backup.mjs";
import { buildReport, writeReport } from "../installer/report.mjs";
import { diagnose, diagnosticsText } from "../installer/diagnostics.mjs";

// the server's log output for the whole file, captured before any module under test runs
const logs: string[] = [];
for (const m of ["log", "info", "warn", "error", "debug"] as const)
  vi.spyOn(console, m).mockImplementation((...a: unknown[]) => { logs.push(a.map((x) => (typeof x === "string" ? x : inspect(x, { depth: 10 }))).join(" ")); });

const deferred: Array<() => Promise<unknown>> = [];
vi.mock("@/db/server", () => serverMock());
// the route's send after its answer would go to the profile's real endpoint: it is kept, never run; the sender runs with the stub
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), after: (fn: () => Promise<unknown>) => { deferred.push(fn); } }));
const OrgKey = await import("@/app/api/v1/admin/profiles/[profileId]/organization-key/route");
const MemberKeys = await import("@/app/api/v1/admin/profiles/[profileId]/member-keys/route");
const MemberKey = await import("@/app/api/v1/admin/profiles/[profileId]/member-keys/[userId]/route");
const OwnKey = await import("@/app/api/v1/keys/route");
const Admission = await import("@/app/api/v1/admin/users/[userId]/admission/route");
const Requests = await import("@/app/api/v1/inference/requests/route");
const Exports = await import("@/app/api/v1/exports/route");
const Trace = await import("@/app/api/v1/revisions/[revisionId]/trace/route");
const Handoffs = await import("@/app/api/v1/revisions/[revisionId]/handoffs/route");
const Handoff = await import("@/app/api/v1/handoffs/[handoffId]/route");
const Adapters = await import("@/app/api/v1/projects/[projectId]/adapters/route");
const Projections = await import("@/app/api/v1/revisions/[revisionId]/projections/route");
const Projection = await import("@/app/api/v1/projections/[projectionId]/route");
const GodActs = await import("@/app/api/v1/god/acts/route");
const GodApproval = await import("@/app/api/v1/god/acts/[actId]/approval/route");
const GodRead = await import("@/app/api/v1/god/acts/[actId]/read/route");
const GodActView = await import("@/app/api/v1/god/acts/[actId]/route");
const GodSubject = await import("@/app/api/v1/god/subjects/[kind]/[id]/route");
const GodRecord = await import("@/app/api/v1/god/record/route");
const GodRecordExport = await import("@/app/api/v1/god/record/export/route");
const Identities = await import("@/app/api/v1/admin/identities/route");
const GodGrants = await import("@/app/api/v1/admin/god/grants/route");
const { transitionClient } = await import("@/db/server");
const { chosenKey, sendCloudJob } = await import("@/domain/providers");

const MEMBER2 = "00000000-0000-4000-8000-0000000000b2", MEMBER3 = "00000000-0000-4000-8000-0000000000b3";
const GOD_HOLDER = "00000000-0000-4000-8000-0000000000c2";
const q = async <T = Record<string, unknown>>(sql: string, args: unknown[] = []) => (await state.db!.query<T>(sql, args)).rows;
const rpc = async (fn: string, args: unknown[]) =>   // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a transition function's jsonb answer
  (await q<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const db = () => transitionClient() as unknown as SupabaseClient;
const rid = () => randomUUID();

const outputs: Output[] = []; const ciphertexts = new Set<string>();
/** A route's answer, kept as an output: its status and body. */
async function answer(label: string, r: Response | Promise<Response>) {
  const a = await res(r); outputs.push([`answer: ${label}`, JSON.stringify(a)]); return a;
}
const nonces = new Set<string>();
/** The hex of the bytes of a base64 value: the form of a bytea copy (the scan matches hex in either case). */
const bytesHex = (b64: string) => Buffer.from(b64, "base64").toString("hex");
/** The first 16 bytes of a base64 value as Node logs a Buffer: hex with a space between the bytes (inspect gives <Buffer 0a 1b ...>). */
const loggedBytes = (b64: string) => Buffer.from(b64, "base64").subarray(0, 16).toString("hex").match(/../g)!.join(" ");
const keepCiphertexts = async () => {
  for (const r of await q<{ ciphertext: string; nonce: string }>(`select ciphertext, nonce from provider_keys`)) { ciphertexts.add(r.ciphertext); nonces.add(r.nonce); }
};
const actIds: string[] = []; const refusedActs: string[] = [];   // the acts applied, and the acts whose approval was refused
let stub: StubProvider; let profile: string; let project: string; let draft: string;
/** The answers that return the stored form of the organization's key row (DEC-426), kept out of `outputs`: a holder's GOD read
 *  (the approval's answer) and a directed agent's (the approval's answer to the directing person and the /read route's answer). */
const godReads: Output[] = []; let orgRow: { id: string; ciphertext: string; nonce: string; kek_version: number };
/** Calls a route with an identity's bearer credential, with no session, at the route's own address. */
async function bearer(token: string, handler: (r: Request, c: never) => Promise<Response>, path: string, body: unknown, params: Record<string, string> = {}) {
  as(null);
  try {
    return await res(handler(new Request(`http://test.local${path}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body) }), ctx(params) as never));
  } finally { as(U.stephen); }
}
const sentKeys: string[] = [];

async function ask(label: string, who: string, extra: Record<string, unknown> = {}) {
  as(who);
  const conv = (await rpc("start_conversation", [project, draft, "c", who, rid()])).conversation_id;
  return answer(label, Requests.POST(req("POST", { conversationId: conv, profileId: profile, requestId: rid(), ...extra })));
}
async function send(label: string, jobId: string, scenario: StubProvider["scenario"]) {
  stub.scenario = scenario; stub.requests.length = 0;
  const outcome = await sendCloudJob(db(), jobId, { resolveKey: chosenKey(db()), testEndpoint: stub.url });
  outputs.push([`sender outcome: ${label}`, JSON.stringify(outcome)]);
  sentKeys.push(...stub.requests.map((r) => String(r.headers["x-api-key"])));
  return outcome;
}
const orgKey = (body: unknown, url?: string) => OrgKey.POST(new Request(url ?? "http://test.local/api/v1/admin/profiles/p/organization-key", { method: "POST", headers: { "content-type": "application/json" },
  body: typeof body === "string" ? body : JSON.stringify(body) }), ctx({ profileId: profile }));

beforeAll(async () => {
  await boot(); project = state.project; Object.assign(process.env, KEK_ENV); stub = await startStubProvider();
  stub.text = JSON.stringify({ proposal: { title: "Draft", intent: "AI intent", answered_questions: [], open_questions: [] } });
  for (const [id, email] of [[MEMBER2, "member2@example.test"], [MEMBER3, "member3@example.test"]]) {
    await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, email]);
    await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, id, U.stephen]);
  }
  draft = (await rpc("create_draft", [project, "D", U.demo, rid()])).draft_id;
  await rpc("save_draft", [project, draft, 0, JSON.stringify({ title: "Draft", intent: "v1", answered_questions: [] }), U.demo, rid()]);
  profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier, adapter, endpoint, paid, est_cost_usd, evaluation_sha256)
    values ('cloud-scan', 'cloud:anthropic', 'cloud', 'claude-model-for-tests', true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05, repeat('a', 64)) returning id`))[0].id;
  await q(`update org_policy set cap_usd = 1000 where id = 1`);   // room under the shared cap for the organization-key jobs below (DEC-318: a cloud profile is paid)
  await q(`insert into project_profiles (project_id, profile_id, selected_by) values ($1, $2, $3)`, [project, profile, U.stephen]);

  // the keys saved through the real routes: S's organization key, member keys allowed, three members' own keys
  as(U.stephen);
  expect((await answer("organization key saved", orgKey({ key: KEY_ORG, requestId: rid() }))).body).toMatchObject({ status: "saved" });
  const statement = (await q<{ s: string }>(`select encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex') as s`))[0].s;
  expect((await answer("member keys allowed", MemberKeys.POST(req("POST", { allowed: true, statementSha256: statement, requestId: rid() }), ctx({ profileId: profile })))).body).toMatchObject({ status: "allowed" });
  for (const who of [U.demo, MEMBER3]) {
    as(who);
    expect((await answer("member key saved", OwnKey.POST(req("POST", { profileId: profile, key: KEY_MEMBER, requestId: rid() }, "http://test.local/api/v1/keys")))).body).toMatchObject({ status: "saved" });
  }
  await keepCiphertexts();

  // the key routes' refusals, each carrying a key
  as(U.stephen);
  expect((await answer("bad shape", orgKey({ key: `${KEY_ORG} ${KEY_MEMBER}`, requestId: rid() }))).status).toBe(422);
  expect((await answer("bad shape, newline", orgKey({ key: `${KEY_ORG}\n`, requestId: rid() }))).status).toBe(422);
  expect((await answer("key in the address", orgKey({ key: KEY_ORG, requestId: rid() }, `http://test.local/api/v1/admin/profiles/p/organization-key?key=${encodeURIComponent(KEY_ORG)}`))).status).toBe(422);
  expect((await answer("body not JSON", orgKey(`key=${encodeURIComponent(KEY_ORG)}&raw=${KEY_ORG}`))).status).toBe(422);
  expect((await answer("request id not a UUID", orgKey({ key: KEY_ORG, requestId: KEY_ORG }))).status).toBe(422);
  as(U.demo);
  expect((await answer("not_owner", orgKey({ key: KEY_ORG, requestId: rid() }))).body).toMatchObject({ status: "refused", reason: "core:not_owner" });
  expect((await answer("own key in the address", OwnKey.POST(req("POST", { profileId: profile, key: KEY_MEMBER, requestId: rid() }, `http://test.local/api/v1/keys?key=${KEY_MEMBER}`)))).status).toBe(422);
  expect((await answer("own key, bad shape", OwnKey.POST(req("POST", { profileId: profile, key: ` ${KEY_MEMBER}`, requestId: rid() }, "http://test.local/api/v1/keys")))).status).toBe(422);
  expect((await answer("removal of another's key, not S", MemberKey.DELETE(req("DELETE", { requestId: rid() }), ctx({ profileId: profile, userId: MEMBER3 })))).status).toBe(403);
  as(null);
  expect((await answer("signed out", orgKey({ key: KEY_ORG, requestId: rid() }))).status).toBe(401);
  as(U.stephen);
  process.env.PROVIDER_KEY_ENCRYPTION_KEY_V1 = KEY_ORG;   // an operator pastes the provider key where the key-encryption key goes
  expect((await answer("malformed key-encryption key", orgKey({ key: KEY_ORG, requestId: rid() }))).body).toMatchObject({ status: "refused", reason: "core:key_unavailable" });
  for (const k of Object.keys(KEK_ENV)) delete process.env[k];
  expect((await answer("no key-encryption key", orgKey({ key: KEY_ORG, requestId: rid() }))).body).toMatchObject({ status: "refused", reason: "core:key_unavailable" });
  Object.assign(process.env, KEK_ENV);

  // the cloud sends: a member's key and the organization's key out through the stub, then a 401 on the member's key
  const mine = await ask("request on the member's key", U.demo, { key: KEY_ORG, apiKey: KEY_MEMBER, headers: { "x-api-key": KEY_ORG } });
  expect(mine.body).toMatchObject({ status: "queued", key_source: "member" });
  expect(await send("success, member key", mine.body.job_id, "success")).toMatchObject({ status: "stored" });
  const org = await ask("request on the organization's key", MEMBER2);
  expect(org.body).toMatchObject({ status: "queued", key_source: "organization" });
  expect(await send("success, organization key", org.body.job_id, "success")).toMatchObject({ status: "stored" });
  const bad = await ask("request before the 401", U.demo);
  expect(await send("401", bad.body.job_id, "unauthorized")).toMatchObject({ status: "failed", reason: "key_invalid", http_status: 401 });
  expect((await ask("refused key_invalid", U.demo)).body).toMatchObject({ status: "refused", reason: "sdd:key_invalid" });
  const forbidden = await ask("request before the 403", MEMBER2);
  expect(await send("403", forbidden.body.job_id, "forbidden")).toMatchObject({ status: "failed", reason: "provider_forbidden" });
  expect(sentKeys).toEqual([KEY_MEMBER, KEY_ORG, KEY_MEMBER, KEY_ORG]);   // the keys really travelled: the scan below is not empty-handed
  await keepCiphertexts();

  // S removes the member's invalid key; S ends MEMBER3's admission, which removes their key; refusals of both
  as(U.stephen);
  expect((await answer("S removes a member's key", MemberKey.DELETE(req("DELETE", { requestId: rid() }), ctx({ profileId: profile, userId: U.demo })))).body).toMatchObject({ status: "removed" });
  expect((await answer("admission end refused, owner", Admission.DELETE(req("DELETE", { reason: KEY_ORG, requestId: rid() }), ctx({ userId: U.stephen })))).status).toBe(403);   // god:not_owner since 0150 (DEC-370 B1); its answer is scanned below like every other
  expect((await answer("admission ended", Admission.DELETE(req("DELETE", { reason: "Left on 2026-11-27", requestId: rid() }), ctx({ userId: MEMBER3 })))).body).toMatchObject({ status: "ended" });
  expect(await q(`select owner_kind from provider_keys`)).toEqual([{ owner_kind: "organization" }]);   // the organization's key stays for the copies below

  // a GOD holder reads the organization's key row inside a GOD read act (DEC-426): the proposal's answer is an output; the read's is not
  await q(`insert into users (id, email, admitted_at) values ($1, 'god.holder@example.test', now())`, [GOD_HOLDER]);
  await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [GOD_HOLDER, U.stephen]);
  orgRow = (await q<typeof orgRow>(`select id, ciphertext, nonce, kek_version from provider_keys where owner_kind = 'organization'`))[0];
  const subjectSha256 = (await q<{ s: string }>(`select god_subject_sha256('provider_keys', $1) as s`, [orgRow.id]))[0].s;
  as(GOD_HOLDER);
  const act = await answer("GOD read act proposed", GodActs.POST(req("POST", { operation: "god_read", ruleCodes: ["C-26"], subjectKind: "provider_keys",
    subjectId: orgRow.id, subjectSha256, requestId: rid() })));
  expect(act).toMatchObject({ status: 201, body: { status: "proposed" } });
  const approval = { statementSha256: act.body.statement_sha256, requestId: rid() };
  const read = await res(GodApproval.POST(req("POST", approval), ctx({ actId: act.body.act_id })));
  expect(read).toMatchObject({ status: 200, body: { status: "applied", result: { kind: "provider_keys", id: orgRow.id } } });
  godReads.push(["answer: holder's GOD read of a key row", JSON.stringify(read)]);

  // a directed agent reads the same row: S directs its session and approves; the agent takes the record through the /read route
  as(U.stephen);
  const reg = await answer("identity registered", Identities.POST(req("POST", { name: "key reader", answerableUserId: U.stephen, unattended: false,
    expiresAt: new Date(Date.now() + 30 * 864e5).toISOString(), requestId: rid() })));
  const agent = { id: reg.body.identity_id as string, credential: reg.body.credential as string };
  expect((await answer("GOD granted to the identity", GodGrants.POST(req("POST", { userId: agent.id,
    standingStatement: "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54).", requestId: rid() })))).status).toBe(201);
  const session = `s-${rid()}`, token = `cyos_dir_${rid()}`;
  await rpc("create_direction_token", [agent.id, session, new Date(Date.now() + 3_600_000).toISOString(), createHash("sha256").update(token, "utf8").digest("hex"), U.stephen, rid()]);
  const agentAct = await bearer(agent.credential, GodActs.POST as never, "/api/v1/god/acts", { operation: "god_read", ruleCodes: ["C-26"], subjectKind: "provider_keys",
    subjectId: orgRow.id, subjectSha256, args: {}, directionToken: token, sessionId: session, requestId: rid() });
  outputs.push(["answer: agent's GOD read act proposed", JSON.stringify(agentAct)]);
  expect(agentAct).toMatchObject({ status: 201, body: { status: "proposed" } });
  as(U.stephen);
  const approved = await res(GodApproval.POST(req("POST", { statementSha256: agentAct.body.statement_sha256, requestId: rid() }), ctx({ actId: agentAct.body.act_id })));
  expect(approved).toMatchObject({ status: 200, body: { status: "applied", result: { kind: "provider_keys", id: orgRow.id } } });
  godReads.push(["answer: approval of the agent's GOD read", JSON.stringify(approved)]);
  const taken = await bearer(agent.credential, GodRead.POST as never, `/api/v1/god/acts/${agentAct.body.act_id}/read`, {}, { actId: agentAct.body.act_id });
  expect(taken).toMatchObject({ status: 200, body: { status: "read", kind: "provider_keys", id: orgRow.id } });
  godReads.push(["answer: agent's /read of a key row", JSON.stringify(taken)]);
  actIds.push(act.body.act_id, agentAct.body.act_id);
  await otherWays({ act: act.body.act_id, approval, credential: agent.credential, agentAct: agentAct.body.act_id, subjectSha256 });

  // every output that runs in-process
  const pkg = (await rpc("create_package", [project, "P", U.stephen, rid()])).package_id;
  const rev = await rpc("create_revision", [pkg, null, JSON.stringify({ spec_set: { title: "P", text: "t" }, policy_version: "CONST-SDD-001 v0.3", adr_refs: [],
    plan: { text: "p" }, tasks: [{ id: "T-1", criteria: ["AC-KEY-03"] }], criteria: [{ id: "AC-KEY-03", text: "t", check: "c" }] }), U.demo, rid()]);
  await rpc("declare_contribution", [rev.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await rpc("mark_ready", [rev.revision_id, rev.content_sha256, U.demo, rid()]);
  await rpc("gate1_approve", [rev.revision_id, rev.content_sha256, U.stephen, rid(), null]);
  as(U.demo);
  expect((await answer("task bundle", Exports.POST(req("POST", { kind: "task-bundle", scope: { revisionId: rev.revision_id }, requestId: rid() })))).status).toBe(201);
  expect((await answer("trace", Trace.GET(req("GET"), ctx({ revisionId: rev.revision_id })))).status).toBe(200);
  const h = await answer("handoff", Handoffs.POST(req("POST", { taskIds: ["T-1"], baseRef: "main@abc", requestId: rid() }), ctx({ revisionId: rev.revision_id })));
  expect(h.status).toBe(201);
  expect((await answer("handoff files", Handoff.GET(req("GET"), ctx({ handoffId: h.body.handoff_id })))).status).toBe(200);
  as(U.stephen);
  expect((await answer("project archive", Exports.POST(req("POST", { kind: "project-archive", scope: { projectId: project }, requestId: rid() })))).status).toBe(201);
  expect((await answer("adapter configured", Adapters.POST(req("POST", { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" }, requestId: rid() }), ctx({ projectId: project })))).status).toBe(201);
  as(U.demo);
  const p = await answer("projection", Projections.POST(req("POST", { adapter: "speckit", requestId: rid() }), ctx({ revisionId: rev.revision_id })));
  expect(p.status).toBe(201);
  expect((await answer("projection files", Projection.GET(req("GET"), ctx({ projectionId: p.body.projection_id })))).status).toBe(200);

  const store = new MemoryExportStore();
  outputs.push(["recovery export report", JSON.stringify(await runExport(db(), store, { identity: "0123456789abcdef" }))]);
  for (const [path, f] of store.files) outputs.push([`recovery export ${path}`, f.bytes]);
  const dir = join(testDir("keys-scan-"), "backup");
  outputs.push(["installer backup result", JSON.stringify(await takeBackup(state.db!, { dir, migration: SCHEMA_MIGRATION }))]);
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
  for (const f of files(dir)) outputs.push([`installer backup ${relative(dir, f)}`, readFileSync(f)]);
  const values = { APP_ORIGIN: "https://sdd.example.org", GOOGLE_WORKSPACE_DOMAIN: "example.org", ORGANIZATION_NAME: "Example Organization", FIRST_OWNER_EMAIL: "owner@example.org", ...KEK_ENV };
  const reportPath = join(testDir("keys-scan-"), "install-report.json");
  writeReport(reportPath, buildReport({ mode: "upgrade", outcome: "upgraded", operator: "Test Operator", startedAt: "2026-11-27T00:00:00.000Z", finishedAt: "2026-11-27T00:01:00.000Z",
    manifest: { version: "1.0.0", schema_version: SCHEMA_MIGRATION, files: [] } as never, archiveSha256: "a".repeat(64), schemaVersion: SCHEMA_MIGRATION, values,
    steps: [], checks: [] }), KEK_ENV);
  outputs.push(["installer report", readFileSync(reportPath)]);
  const diag = await diagnose(state.db!, { manifest: { version: "1.0.0", schema_version: SCHEMA_MIGRATION, files: [] } as never, migrations: [], catalog: PRIVILEGE_CATALOG, values,
    signIn: { name: "sign-in", ok: true, detail: "Google sign-in enabled" } });
  outputs.push(["diagnostics", diagnosticsText(diag, KEK_ENV)]);
  releaseBuild();
  const alerts: Alert[] = [];
  const journal = await runJournalCheck(journalStore, { notify: async (a) => { alerts.push(a); } });
  outputs.push(["journal check", JSON.stringify(journal)], ["journal alerts", JSON.stringify(alerts)]);

  // last, a holder deletes the key row by a GOD act: its statement and answers name the row by its digest
  as(GOD_HOLDER);
  expect(await godAct("GOD delete of the key row", "god_delete", {})).toMatchObject({ status: 200, body: { status: "applied" } });
  expect(await q(`select 1 from provider_keys`)).toEqual([]);

  // every table but provider_keys, read after everything ran (request_log, provider_key_events, inference_jobs, journal...)
  for (const { t } of await q<{ t: string }>(`select tablename as t from pg_tables where schemaname = 'public' and tablename <> 'provider_keys' order by 1`))
    outputs.push([`table ${t}`, JSON.stringify((await q(`select coalesce(jsonb_agg(to_jsonb(x)), '[]') as r from public."${t}" x`))[0].r)]);
}, 120_000);
afterAll(async () => { for (const k of Object.keys(KEK_ENV)) delete process.env[k]; await stub?.close(); });

/** A GOD act of the signed-in holder on the organization's key row, proposed and approved: both answers are outputs. */
async function godAct(label: string, operation: string, args: Record<string, unknown>) {
  const [{ s: subjectSha256 }] = await q<{ s: string }>(`select god_subject_sha256('provider_keys', $1) as s`, [orgRow.id]);
  const p = await answer(`${label}, proposed`, GodActs.POST(req("POST", { operation, ruleCodes: await withSessionCode(q, operation, ["C-26"], "provider_keys", orgRow.id, args, GOD_HOLDER),
    subjectKind: "provider_keys", subjectId: orgRow.id, subjectSha256, args, requestId: rid() })));
  expect(p, label).toMatchObject({ status: 201, body: { status: "proposed" } });
  const a = await answer(label, GodApproval.POST(req("POST", { statementSha256: p.body.statement_sha256, requestId: rid() }), ctx({ actId: p.body.act_id })));
  (a.status === 200 ? actIds : refusedActs).push(p.body.act_id);
  return a;
}

/** The other ways in which a GOD holder or an agent reaches the key row (T-GOD03-07). Only the unattended agent's proposal is a GOD
 *  read's own answer; every other answer is an output that the scan searches. */
async function otherWays(o: { act: string; approval: { statementSha256: string; requestId: string }; credential: string; agentAct: string; subjectSha256: string }) {
  // the same approval sent again answers from the request log, without the record; a second /read of a used act gets nothing
  as(GOD_HOLDER);
  const again = await answer("the approval sent again", GodApproval.POST(req("POST", o.approval), ctx({ actId: o.act })));
  expect(again).toMatchObject({ status: 200, body: { status: "applied" } }); expect(again.body).not.toHaveProperty("result");
  for (const [label, actId] of [["a second /read", o.agentAct], ["a /read of another holder's act", o.act]] as const) {
    const r = await bearer(o.credential, GodRead.POST as never, `/api/v1/god/acts/${actId}/read`, {}, { actId });
    outputs.push([`answer: ${label}`, JSON.stringify(r)]);
    expect(r, label).toMatchObject({ status: 403, body: { reason: "god:act_not_usable" } });
  }
  // the reads that name the act or the row: the digest, the act's view, the GOD record and its export
  as(GOD_HOLDER);
  expect((await answer("the row's digest", GodSubject.GET(req("GET"), ctx({ kind: "provider_keys", id: orgRow.id })))).body).toMatchObject({ subject_sha256: o.subjectSha256 });
  expect((await answer("the act's view", GodActView.GET(req("GET"), ctx({ actId: o.act })))).body).toMatchObject({ act_id: o.act, state: "applied" });
  expect((await answer("the GOD record", GodRecord.GET(req("GET")))).status).toBe(200);
  as(U.stephen);
  expect((await answer("the GOD record's export", GodRecordExport.GET(req("GET")))).status).toBe(200);
  // a GOD change of the row: its answer gives the digest. A refused change names the rule, never the row, which Postgres puts in
  // the detail of its error
  as(GOD_HOLDER);
  const changed = await godAct("GOD change of the key row", "god_change", { p_fields: { saved_at: "2026-12-01T00:00:00Z" } });
  expect(changed).toMatchObject({ status: 200, body: { status: "applied" } });
  expect(Object.keys(changed.body.result).sort()).toEqual(["id", "kind", "sha256", "status"]);
  for (const [label, fields, status] of [["not null", { kek_version: null }, 409], ["check", { state: "bogus" }, 409], ["foreign key", { profile_id: rid() }, 409],
    ["malformed", { kek_version: "x" }, 422]] as const) {
    const r = await godAct(`GOD change refused, ${label}`, "god_change", { p_fields: fields });
    expect(r.status, label).toBe(status);
    expect(Object.keys(r.body).sort(), label).toEqual(["error", "message", "reason"]);
  }
  // an unattended agent's GOD read applies at the proposal, so that answer returns the record; the same request sent again does not
  as(U.stephen);
  const reg = await answer("unattended identity registered", Identities.POST(req("POST", { name: "unattended key reader", answerableUserId: U.stephen, unattended: true,
    expiresAt: new Date(Date.now() + 30 * 864e5).toISOString(), requestId: rid() })));
  expect((await answer("GOD granted to the unattended identity", GodGrants.POST(req("POST", { userId: reg.body.identity_id,
    standingStatement: "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54).", requestId: rid() })))).status).toBe(201);
  const [{ s: now }] = await q<{ s: string }>(`select god_subject_sha256('provider_keys', $1) as s`, [orgRow.id]);
  const proposal = { operation: "god_read", ruleCodes: ["C-26"], subjectKind: "provider_keys", subjectId: orgRow.id, subjectSha256: now, args: {}, requestId: rid() };
  const once = await bearer(reg.body.credential, GodActs.POST as never, "/api/v1/god/acts", proposal);
  expect(once).toMatchObject({ status: 200, body: { status: "applied", result: { kind: "provider_keys", id: orgRow.id } } });
  godReads.push(["answer: unattended agent's GOD read", JSON.stringify(once)]);
  actIds.push(once.body.act_id);
  const twice = await bearer(reg.body.credential, GodActs.POST as never, "/api/v1/god/acts", proposal);
  outputs.push(["answer: the unattended proposal sent again", JSON.stringify(twice)]);
  expect(twice).toMatchObject({ status: 200, body: { status: "applied" } }); expect(twice.body).not.toHaveProperty("result");
}

/** The release builder's exit codes and messages, and its members, from the committed tree and one application output: once clean and
 *  once with a seeded key or the key-encryption key in a file of the output. The builder's own entry point also needs a clean
 *  checkout and a tag, so its two functions are called (members, then archive_bytes) as sdd/tools/test_sdd_release.py calls them. */
const release: { clean?: { status: number | null; members: string[] }; seeded: Array<{ name: string; status: number | null }> } = { seeded: [] };
function releaseBuild() {
  const dir = mkdtempSync(join(tmpdir(), "keys-scan-release-")); const output = join(dir, "output"), page = join(output, "static", "page.js");
  try {
    mkdirSync(join(output, "static"), { recursive: true });
    writeFileSync(join(output, "config.json"), '{"version": 3}\n');
    writeFileSync(join(dir, "catalog.json"), JSON.stringify(PRIVILEGE_CATALOG));
    const script = `import sys, pathlib
sys.path.insert(0, sys.argv[1]); d = pathlib.Path(sys.argv[2])
import sdd_release
try: files, links = sdd_release.members("1.0.0", "HEAD", d / "output", (d / "catalog.json").read_bytes(), b"# Release notes\\n", candidate=1)
except sdd_release.ReleaseError as e: print(e, file=sys.stderr); sys.exit(1)
(d / "release.tar.gz").write_bytes(sdd_release.archive_bytes(files, links))
`;
    const build = (name: string, text: string) => {
      writeFileSync(page, text);
      const r = spawnSync("python3", ["-c", script, join(__dirname, "../../sdd/tools"), dir], { encoding: "utf8", env: { ...process.env, ...KEK_ENV, PYTHONDONTWRITEBYTECODE: "1" } });
      outputs.push([`release build, ${name}`, r.stdout + r.stderr]);
      return r.status;
    };
    const status = build("clean", "console.log('a fictitious organization on example.org')\n");
    const members: string[] = [];
    if (status === 0) {
      mkdirSync(join(dir, "out")); execFileSync("tar", ["-xzf", join(dir, "release.tar.gz"), "-C", join(dir, "out")]);
      for (const f of readdirSync(join(dir, "out"), { recursive: true }).map(String)) if (statSync(join(dir, "out", f)).isFile()) {
        members.push(f); outputs.push([`release file ${f}`, readFileSync(join(dir, "out", f))]);
      }
    }
    release.clean = { status, members };
    for (const [name, text] of [["organization key", KEY_ORG], ["member key", KEY_MEMBER], ["organization key in base64", Buffer.from(KEY_ORG).toString("base64")],
      ["key-encryption key", `PROVIDER_KEY_ENCRYPTION_KEY_V1=${KEK_ENV.PROVIDER_KEY_ENCRYPTION_KEY_V1}`]])
      release.seeded.push({ name, status: build(`seeded with the ${name}`, `const v = "${text}";\n`) });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** The journal job's store over the test database (as tests/journal.test.ts, without the role switch: the owner reads everything). */
const journalStore: JournalStore = {
  decisionColumns: async () => Object.keys((await q<{ r: object }>(`select to_jsonb(d) as r from decisions d limit 1`))[0]?.r ?? {}),
  decisions: async () => (await q<{ r: DecisionRow }>(`select to_jsonb(d) as r from decisions d order by ${KEY_COLUMNS.map((k) => `d.${k}`).join(", ")}`)).map((x) => x.r),
  entries: () => q<JournalEntry>(`select seq::int as seq, decision_id, format, row_sha256, prev_sha256, chain_sha256 from journal order by seq`),
  maintenanceOpen: async () => (await q(`select 1 from maintenance_windows where ended_at is null`)).length > 0,
  append: async (es) => { for (const e of es) await q(`insert into journal (seq, decision_id, format, row_sha256, prev_sha256, chain_sha256) values ($1, $2, $3, $4, $5, $6)`,
    [e.seq, e.decision_id, e.format, e.row_sha256, e.prev_sha256, e.chain_sha256]); },
};

describe("the search finds a key in every form (self-test)", () => {
  const pad = (s: string) => `{"before":"x${s}y","after":1}`;
  it.each(forms(KEY_ORG).map((f, i) => [f.form, i] as const))("%s (form %i)", (form, i) => {   // the needle stays out of the test's name
    expect(scan([["seeded", pad(forms(KEY_ORG)[i].needle)]], { key: KEY_ORG })).toContain(`seeded: key as ${form}`);
  });
  it("finds base64 and base64url at every alignment inside a larger value, hex and URL encoding in either case, and in bytes", () => {
    for (const lead of ["", "a", "ab", "abc"]) {
      const v = Buffer.from(`${lead}${KEY_ORG}tail`);
      expect(scan([["b64", v.toString("base64")]], { key: KEY_ORG }), lead).toContain("b64: key as base64");
      expect(scan([["b64url", v.toString("base64url")]], { key: KEY_ORG }), lead).toContain("b64url: key as base64url");
    }
    expect(scan([["hex", Buffer.from(KEY_ORG).toString("hex").toUpperCase()]], { key: KEY_ORG })).toContain("hex: key as hex");
    expect(scan([["url", encodeURIComponent(KEY_ORG).toLowerCase()]], { key: KEY_ORG })).toContain("url: key as url-encoded");
    expect(scan([["bytes", new TextEncoder().encode(pad(KEY_ORG))]], { key: KEY_ORG })).toContain("bytes: key as plain");
    expect(scan([["truncated", KEY_ORG.slice(0, 40)]], { key: KEY_ORG })).toContain("truncated: key as part");
  });
  it("finds nothing in a clean output, nor the other key's forms", () => {
    expect(scan([["clean", pad("sk-ant-scan-other") + Buffer.from("sk-ant-scan-other").toString("base64")]], { key: KEY_ORG })).toEqual([]);
    expect(scan([["other", KEY_MEMBER + Buffer.from(KEY_MEMBER).toString("base64")]], { key: KEY_ORG })).toEqual([]);
  });
});

describe("no output holds a key (REQ-KEY-08, AC-KEY-03; ADR-010 points 3 and 6; DEC-426)", () => {
  it("every output was produced and the server's log was captured", () => {
    const labels = outputs.map(([l]) => l);
    for (const want of ["answer: GOD read act proposed", "answer: task bundle", "answer: project archive", "answer: trace", "answer: handoff files", "answer: projection files", "recovery export report",
      "installer backup manifest.json", "installer report", "diagnostics", "journal check", "table request_log", "table provider_key_events", "table inference_jobs", "table journal", "table god_acts", "table god_record"])
      expect(labels, want).toContain(want);
    // the test reads the act tables after both GOD reads, so their rows are in the scanned outputs
    for (const t of ["table god_acts", "table god_record"]) for (const id of actIds) expect(outputs.find(([l]) => l === t)?.[1], `${t} ${id}`).toContain(id);
    for (const id of refusedActs) expect(outputs.find(([l]) => l === "table god_acts")?.[1], id).toContain(id);
    expect(actIds).toHaveLength(5);   // three reads, one change, one delete
    expect(refusedActs).toHaveLength(4);
    expect(labels.some((l) => /^recovery export exports\/.*\/manifest\.json$/.test(l))).toBe(true);
    expect(logs.some((l) => l.includes("PROVIDER_KEY_ENCRYPTION_KEY_V1"))).toBe(true);   // the malformed configuration was logged, by name
    expect(deferred.length).toBeGreaterThan(0);   // the route scheduled its own sends; they were never run against the real endpoint
  });
  it("the release build ran: its archive's files are in the scan, and an output that carries a key is refused (ADR-010 point 6)", () => {
    expect(release.clean?.status, outputs.find(([l]) => l === "release build, clean")?.[1] as string).toBe(0);
    for (const f of ["release.json", "installer/cli.mjs", "guide/operator.md", "schema.snapshot.sql", "app/static/page.js"]) expect(release.clean?.members, f).toContain(f);
    expect(release.seeded.map((s) => [s.name, s.status])).toEqual([["organization key", 1], ["member key", 1], ["organization key in base64", 1], ["key-encryption key", 1]]);
    for (const s of release.seeded) expect(outputs.find(([l]) => l === `release build, seeded with the ${s.name}`)?.[1], s.name).toMatch(/page\.js/);
  });
  it("no answer, copy, report, diagnostics, journal, table or log line holds either key in any form", () => {
    expect(scan([...outputs, ["server log", logs.join("\n")]], { "organization key": KEY_ORG, "member key": KEY_MEMBER })).toEqual([]);
  });
  it("none holds a stored ciphertext, a stored nonce or the key-encryption key", () => {
    expect(ciphertexts.size).toBeGreaterThanOrEqual(3);
    expect(nonces.size).toBe(ciphertexts.size);
    const secrets: Record<string, string> = { "key-encryption key": KEK_ENV.PROVIDER_KEY_ENCRYPTION_KEY_V1 };
    [...ciphertexts].forEach((c, i) => { secrets[`ciphertext ${i}`] = c; secrets[`ciphertext ${i} bytes`] = bytesHex(c); secrets[`ciphertext ${i} logged`] = loggedBytes(c); });
    [...nonces].forEach((n, i) => { secrets[`nonce ${i}`] = n; secrets[`nonce ${i} bytes`] = bytesHex(n); secrets[`nonce ${i} logged`] = loggedBytes(n); });
    expect(scan([...outputs, ["server log", logs.join("\n")]], secrets)).toEqual([]);
  });
  it("a GOD read of a key row returns the row's stored form and no other secret (DEC-426)", () => {
    // the scan searches each answer that returns the stored form for each key, the key-encryption key and every other row's stored form
    const record = (o: Output) => { const a = JSON.parse(String(o[1])); return a.body.record ?? a.body.result?.record; };
    expect(godReads.map(([l]) => l)).toEqual(["answer: holder's GOD read of a key row", "answer: approval of the agent's GOD read", "answer: agent's /read of a key row",
      "answer: unattended agent's GOD read"]);
    for (const o of godReads)
      expect(record(o), o[0]).toMatchObject({ id: orgRow.id, ciphertext: orgRow.ciphertext, nonce: orgRow.nonce, kek_version: orgRow.kek_version });
    // so the scan above, which leaves these answers out, searches every other output for this row's stored form
    expect(ciphertexts.has(orgRow.ciphertext) && nonces.has(orgRow.nonce)).toBe(true);
    const secrets: Record<string, string> = { "organization key": KEY_ORG, "member key": KEY_MEMBER, "key-encryption key": KEK_ENV.PROVIDER_KEY_ENCRYPTION_KEY_V1 };
    [...ciphertexts].filter((c) => c !== orgRow.ciphertext).forEach((c, i) => { secrets[`other ciphertext ${i}`] = c; secrets[`other ciphertext ${i} bytes`] = bytesHex(c); secrets[`other ciphertext ${i} logged`] = loggedBytes(c); });
    [...nonces].filter((n) => n !== orgRow.nonce).forEach((n, i) => { secrets[`other nonce ${i}`] = n; secrets[`other nonce ${i} bytes`] = bytesHex(n); secrets[`other nonce ${i} logged`] = loggedBytes(n); });
    expect(Object.keys(secrets).length).toBeGreaterThanOrEqual(15);
    expect(scan(godReads, secrets)).toEqual([]);
  });
  it("the key routes' request_log responses hold only the slot's state and time", async () => {
    const rows = await q<{ response: Record<string, unknown> }>(`select response from request_log where operation in ('save_provider_key', 'remove_provider_key')`);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    for (const { response } of rows) expect(Object.keys(response).every((k) => ["status", "state", "saved_at", "removed_at", "reason"].includes(k)), JSON.stringify(response)).toBe(true);
  });
});
