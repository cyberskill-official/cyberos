// AC-CH-04 deciding evidence (plan section 6 row CH-04; spec section 27 REQ-CH-03, REQ-CH-08; ADR-017 point 2; T-CH01-01, widened by
// T-CH01-06, audit CH-5): no log line, job log, export, error answer, notice, GOD record entry or stored row holds a raw credential
// or code. The kinds: a paired credential of the CLI and one of remote MCP, the credential of an agent account, the one-time codes
// and the PKCE verifiers of the two flows, and the code that pairs a workstation. Each kind goes, with good and with bad values,
// to every method of every route file but the sign-in flow under /auth, through the two MCP forms and through the CLI. Then each
// output is searched for each value in plain, base64, hex and URL-encoded forms and for a part of it (tests/keys_seed.ts).
//
// The sweep gives each id in a path a value of no record, so it reads the refusals. Then each GET with an id in its path gets the id
// of a real record and answers 200 to a person, and to each credential that has the right; the
// revocation of a credential answers 200 too. The success answers of the other writes with an id in the path are not read here.
//
// There are three answers that give a value on purpose: the approval gives the code, the token endpoint gives the credential once,
// and the registration of an agent account gives its credential once. The test keeps these apart and checks that they give it.
// The events of the stream are rows of the database, so the scan of the tables holds them. /auth reads no bearer:
// tests/api/connect_return.test.ts checks its log. The grant token for the release feed is T-UPD01's. The platform's own request
// log is outside the application. Security-sensitive (key handling): reviewed at high effort.
import { testDir } from "../support/test_dir";
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { PassThrough } from "node:stream";
import { inspect } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";
import { boot, as, ctx, state, serverMock } from "../api/_harness";
import { U, withRollback } from "../db";
import { MemoryExportStore } from "../mirror-fakes";
import { forms, scan, type Output } from "../keys_seed";
import { teamFixtures } from "../team-fixtures";
import { newPairedCredential, newPairingCode, secretDigest, CLI_CLIENT_ID } from "@/domain/pairing";
import { newCredential } from "@/domain/identities";
import { mailDigest, runNotices, type NoticeMessage } from "@/domain/notices";
import { runExport, SCHEMA_MIGRATION } from "@/domain/export";
import { runJournalCheck, KEY_COLUMNS, type DecisionRow, type JournalEntry } from "@/ops/journal";
import type { Alert } from "@/ops/alerts";
import { MODULES } from "@/domain/modules";
import { takeBackup } from "../../installer/backup.mjs";
import { writeSettings, type Api } from "../../cli/lib.mjs";
import { serveStdio } from "../../cli/mcp.mjs";
import { main } from "../../cli/cyberos.mjs";

// every console line of the file, taken before any module under test runs: the application's log and the jobs' log
const lines: string[] = [];
for (const level of ["log", "info", "warn", "error", "debug"] as const)
  vi.spyOn(console, level).mockImplementation((...a: unknown[]) => { lines.push(a.map((x) => (typeof x === "string" ? x : inspect(x, { depth: 10 }))).join(" ")); });
vi.mock("@/db/server", () => serverMock());
const { transitionClient } = await import("@/db/server");
const { installationFetch, memoryKeychain, ORIGIN } = await import("../cli/_installation");

const APP = join(__dirname, "../..");
const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
const CALLBACK = "http://127.0.0.1:5000/callback", CRON = ["job", "bearer", "of", "the", "scan"].join("-");
type Handler = (r: Request, c?: unknown) => Promise<Response>;
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const ROUTES = walk(join(APP, "src/app")).filter((f) => f.endsWith(`${sep}route.ts`) && !f.startsWith(join(APP, "src/app/auth") + sep)).map((file) => {
  const params: Record<string, string> = {};
  const path = relative(join(APP, "src/app"), file).split(sep).slice(0, -1).map((s) => { const m = /^\[(\w+)\]$/.exec(s); if (!m) return s; params[m[1]] = randomUUID(); return params[m[1]]; });
  return { file, pattern: `/${relative(join(APP, "src/app"), file).split(sep).slice(0, -1).join("/")}`, path: `/${path.join("/")}`, params };
});
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const rid = () => randomUUID();
const db = () => transitionClient() as unknown as SupabaseClient;

/** Every value that must be in no output, by its kind. */
const secrets: Record<string, string> = {};
const outputs: Output[] = [];
/** The answers that give a value on purpose. */
const given: Output[] = [];
const secret = (kind: string, value: string) => { secrets[kind] = value; return value; };

/** The route file of `pattern` (/api/v1/packages/[packageId]) with real ids in place of the ids of the sweep. */
function realRoute(pattern: string, ids: Record<string, string>) {
  const r = ROUTES.find((x) => x.pattern === pattern.split("?")[0]);
  return r && { file: r.file, path: pattern.split("?")[0].replace(/\[(\w+)\]/g, (_, n: string) => ids[n]), params: Object.fromEntries(Object.keys(r.params).map((n) => [n, ids[n]])) };
}
/** One request to a route as another machine sends it: no browser session, unless `session` names a person. */
async function send(method: string, path: string, o: { bearer?: string; session?: string; body?: unknown; form?: Record<string, string>; keep?: Output[]; ids?: Record<string, string> } = {}) {
  const at = new URL(path, ORIGIN), r = o.ids ? realRoute(path, o.ids) : ROUTES.find((x) => x.path === at.pathname) ?? ROUTES.find((x) => { const p = Object.values(x.params); return p.length === 1 && x.path.replace(p[0], at.pathname.split("/").at(-1)!) === at.pathname; });
  if (!r) throw new Error(`no route file for ${path}`);
  const mod = await import(/* @vite-ignore */ r.file) as Partial<Record<string, Handler>>;
  as(o.session ?? null);
  try {
    const res = await mod[method]!(new Request(at, { method, headers: { "content-type": o.form ? "application/x-www-form-urlencoded" : "application/json", ...(o.bearer ? { authorization: `Bearer ${o.bearer}` } : {}) },
      ...(o.form ? { body: new URLSearchParams(o.form).toString() } : o.body !== undefined ? { body: JSON.stringify(o.body) } : {}) }), ctx(r.params));
    const text = await res.text();
    (o.keep ?? outputs).push([`answer: ${method} ${r.path}`, `${res.status} ${JSON.stringify([...res.headers])} ${text}`]);
    let data: Record<string, any> | null = null; try { data = JSON.parse(text); } catch { /* not JSON */ }   // eslint-disable-line @typescript-eslint/no-explicit-any -- a route's answer
    return { status: res.status, body: data };
  } finally { as(U.stephen); }
}

/** One pairing by the real routes: the approval gives the code, the token endpoint takes it with its verifier. An earlier approval
 *  gives a code for the bad exchanges, because the first of them uses the code up. */
async function pair(kind: "CLI" | "MCP", person: string, name: string) {
  const client = kind === "CLI" ? CLI_CLIENT_ID : (await send("POST", "/connect/mcp/register", { body: { client_name: name, redirect_uris: [CALLBACK] } })).body!.client_id as string;
  const approval = async (as: string) => {
    const verifier = secret(`${as} verifier`, randomBytes(32).toString("base64url"));
    const a = await send("POST", "/connect/authorize", { session: person, keep: given, body: { clientId: client, redirectUri: CALLBACK, codeChallenge: createHash("sha256").update(verifier).digest("base64url"),
      codeChallengeMethod: "S256", state: "s", person, ...(kind === "CLI" ? { deviceLabel: name } : {}), requestId: rid() } });
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    return { grant_type: "authorization_code", code: secret(`${as} code`, new URL(a.body!.redirect).searchParams.get("code")!), code_verifier: verifier, client_id: client, redirect_uri: CALLBACK };
  };
  // the bad ways: a verifier that does not match, the code at another address, an empty code, and the values in the wrong fields
  const spoiled = await approval(`${name} spoiled`), wrong = secret(`${name} wrong verifier`, randomBytes(32).toString("base64url"));
  const ways: Record<string, string>[] = [{ code_verifier: wrong }, { redirect_uri: "http://127.0.0.1:5001/callback" }, { client_id: "another-client" }, { client_id: spoiled.code }, { redirect_uri: spoiled.code }, { grant_type: spoiled.code }, { resource: spoiled.code }, { code: "" }];
  for (const over of ways) expect((await send("POST", "/connect/token", { form: { ...spoiled, ...over } })).status, JSON.stringify(Object.keys(over))).toBe(400);
  const fields = await approval(name);
  const t = await send("POST", "/connect/token", { form: fields, keep: given });
  expect(t.status, JSON.stringify(t.body)).toBe(200);
  expect((await send("POST", "/connect/token", { form: fields })).status).toBe(400);   // the code a second time
  return secret(`${name} credential`, t.body!.access_token);
}

/** The answer of each GET with an id in its path to a request with a real id: the route, who asks, and the status. */
const real: [string, string, number][] = [];
/** One record of each kind that a GET with an id reads, in a project with S as approver, U.demo and the agent account as members. */
async function records(agent: string): Promise<Record<string, string>> {
  const f = teamFixtures(() => state.db!), made = async (path: string, ids: Record<string, string>, body: object, status = 201) => {
    const r = await send("POST", path, { session: U.stephen, ids, body: { ...body, requestId: rid() } });
    expect(r.status, `${path} ${JSON.stringify(r.body)}`).toBe(status); return r.body!;
  };
  const { project, pkg } = await f.project(U.stephen, [U.demo, agent]), at = { projectId: project };
  const revision = await f.revision(pkg, U.demo); await f.approve(revision, U.stephen);
  const sub = await f.submit(pkg, revision, U.demo), rev = { revisionId: revision.id };
  const draftId = (await made("/api/v1/projects/[projectId]/drafts", at, { title: "Scan" })).draft_id as string;
  const conversationId = (await made("/api/v1/projects/[projectId]/conversations", at, { draftId, intent: "A scan." })).conversation_id as string;
  await made("/api/v1/projects/[projectId]/adapters", at, { adapter: "speckit", enabled: true, declared: { version: "1.0.14.dev0" } });
  const projection = await made("/api/v1/revisions/[revisionId]/projections", rev, { adapter: "speckit" });
  const handoff = await made("/api/v1/revisions/[revisionId]/handoffs", rev, { taskIds: ["T-1"], baseRef: "a".repeat(40) });
  const request = await f.rpc("raise_request", ["spending", project, JSON.stringify({ amount_usd: 1, what: "a model run" }), "why", "granted", "declined", U.demo, rid()]);
  const item = await f.rpc("create_work_item", [project, agent, "example-org/example-repo", "main", "T-EX-01", "Do the work.", false, U.stephen, rid()]);
  const note = await made("/api/v1/notes", {}, { projectId: project, module: "sdd", moduleVersion: "2026.12.1", place: "a screen", problem: "A problem.", proposal: "A proposal.", evidence: "None." }, 200);
  const profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`, [`scan-${rid()}`]))[0].id;
  const job = (await q<{ id: string }>(`insert into inference_jobs (project_id, conversation_id, profile_id, status, request, request_sha256, expires_at, request_id, created_by)
    values ($1, $2, $3, 'queued', '{}', repeat('0', 64), now() + interval '10 minutes', $4, $5) returning id`, [project, conversationId, profile, rid(), U.demo]))[0].id;
  return { projectId: project, packageId: pkg, revisionId: revision.id, deliveryId: sub.delivery, draftId, conversationId, projectionId: projection.projection_id, handoffId: handoff.handoff_id,
    requestId: request.request.id, workItemId: item.work_item.id, jobId: job, noteId: note.note.id as string, kind: "users", id: U.demo };
}

/** The limit of the one hook that makes every output. The hook went over 300 seconds in the staging suite of 2026-12-30. It makes
 *  about 11,000 trips to the database, and a trip to staging takes 45 to 150 ms (vitest.config.mts, staging run of 2026-12-26).
 *  From these numbers, the hook needs 8 to 28 minutes there. */
const HOOK_LIMIT = process.env.STAGING_DATABASE_URL ? 2_400_000 : 300_000;
let calls = 0, good: Record<string, string>, bad: Record<string, string>, cliSaid: string[] = [];
beforeAll(async () => {
  vi.stubEnv("APP_ORIGIN", ORIGIN); vi.stubEnv("CRON_SECRET", CRON);
  await boot();
  await q(`select set_remote_mcp('on', $1, $2)`, [U.stephen, rid()]);
  const agent = await send("POST", "/api/v1/admin/identities", { session: U.stephen, keep: given, body: { name: "scan agent", answerableUserId: U.stephen, unattended: false, purpose: "agent", expiresAt: new Date(Date.now() + 864e5).toISOString(), requestId: rid() } });
  expect(agent.status, JSON.stringify(agent.body)).toBe(201);
  good = { cli: await pair("CLI", U.demo, "scan laptop"), mcp: await pair("MCP", U.stephen, "scan client"), agent: secret("agent credential", agent.body!.credential) };
  const revoked = await pair("CLI", U.demo, "scan old laptop");
  await q(`update paired_credentials set revoked_at = now(), revoked_by = user_id where hash = $1`, [secretDigest(revoked)]);
  bad = { revoked, unknown: secret("unknown paired credential", newPairedCredential()), "wrong form": secret("paired credential of a wrong form", `${newPairedCredential()}x`),
    "unknown agent": secret("unknown agent credential", newCredential()), "wrong form of an agent": secret("agent credential of a wrong form", `${newCredential()}x`), "unknown code": secret("unknown code", newPairingCode()) };

  // every method of every route file, with each credential as the bearer and a code with its verifier in the address
  const flow = `?${new URLSearchParams({ requestId: rid(), code: secrets["scan laptop code"], code_verifier: secrets["scan laptop verifier"], state: bad["unknown code"], access_token: good.cli })}`;
  for (const r of ROUTES) {
    const mod = await import(/* @vite-ignore */ r.file) as Record<string, unknown>;
    for (const m of METHODS) if (typeof mod[m] === "function") {
      for (const bearer of [...Object.values(good), ...Object.values(bad)]) {
        calls++;
        await send(m, `${r.path}${flow}`, { bearer, ...(m === "GET" ? {} : { body: { requestId: rid() } }) });
      }
      await send(m, r.path, { bearer: good.cli, session: U.demo, ...(m === "GET" ? {} : { body: { requestId: rid() } }) });   // a browser session at the same time
    }
  }
  // the code that pairs a workstation: made in a session, wrong once, used once, used again
  const w = await send("POST", "/api/v1/devices/pairing-codes", { session: U.demo, keep: given, body: { requestId: rid() } });
  const code = secret("workstation code", w.body!.code);
  for (const c of [code.split("").reverse().join(""), code, code]) await send("POST", "/api/v1/connector/pair", { bearer: good.cli, body: { code: c, deviceName: "scan workstation" }, keep: c === code ? outputs : [] });

  // a fault of the database while a credential or a code is on the request: the answer is 500 and the log has a line
  for (const fn of ["resolve_paired_credential", "resolve_service_credential", "redeem_pairing_code", "remote_mcp_state"])
    await withRollback(state.db!, async () => {
      for (const { s } of await q<{ s: string }>(`select oid::regprocedure::text as s from pg_proc where proname = $1 and pronamespace = 'public'::regnamespace`, [fn])) await q(`alter function ${s} rename to scan_gone`);
      const before = lines.length;
      for (const bearer of Object.values(good)) for (const [m, p] of [["GET", "/api/v1/me/turn"], ["POST", "/api/v1/mcp"]] as const) await send(m, `${p}${flow}`, { bearer, ...(m === "GET" ? {} : { body: {} }) });
      await send("POST", "/connect/token", { form: { grant_type: "authorization_code", code: bad["unknown code"], code_verifier: secrets["scan laptop verifier"], client_id: CLI_CLIENT_ID, redirect_uri: CALLBACK } });
      expect(lines.length, fn).toBeGreaterThan(before);
    });

  // the two MCP forms and the CLI: every tool, with each credential
  const tools = MODULES.flatMap((x) => x.tools ?? []).map((t) => ({ name: t.name, arguments: Object.fromEntries(Object.keys(t.inputSchema.properties).map((k) => [k, rid()])) }));
  const messages = [{ method: "initialize", params: { protocolVersion: "2025-06-18" } }, { method: "tools/list" }, { method: "no/such" }, ...tools.map((params) => ({ method: "tools/call", params }))].map((m, id) => ({ jsonrpc: "2.0", id, ...m }));
  for (const [name, bearer] of Object.entries({ ...good, ...bad })) {
    for (const m of messages) await send("POST", "/api/v1/mcp", { bearer, body: m });
    const api = { installation: ORIGIN, call: async (method: string, path: string, body?: unknown) => {
      const r = await installationFetch(`${ORIGIN}${path}`, { method, headers: { authorization: `Bearer ${bearer}` }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
      return { status: r.status, ok: r.ok, data: await r.json() }; } } as Api;
    const input = new PassThrough(), said: string[] = [];
    input.end(messages.map((m) => `${JSON.stringify(m)}\n`).join("") + "no json\n");
    await serveStdio(api, input, { write: (s: string) => said.push(s) });
    outputs.push([`local MCP, ${name}`, said.join("")]);
    const file = join(testDir("cyberos-scan-"), "cli.json"), keychain = memoryKeychain(), out: string[] = [];
    keychain.items.set(ORIGIN, bearer); writeSettings({ installation: ORIGIN, credentialId: rid(), device: "d" }, file);
    for (const argv of [["tools"], ...tools.map((t) => ["call", t.name, JSON.stringify(t.arguments)]), ["call", "no_tool"], ["logout"]])
      await main(argv, { keychain, fetch: installationFetch, settingsFile: file, stdout: { write: (s) => out.push(s) }, stderr: { write: (s) => out.push(s) } });
    outputs.push([`CLI, ${name}`, out.join("")]); cliSaid = [...cliSaid, ...out];
    try { outputs.push([`CLI settings, ${name}`, readFileSync(file)]); } catch { /* the logout removed them */ }
  }

  // the scheduled jobs with their own secret, with a credential in the address
  for (const r of ROUTES.filter((x) => x.path.startsWith("/api/v1/cron/") || x.path.startsWith("/api/v1/ops/"))) await send("GET", `${r.path}${flow}`, { bearer: CRON }).catch((e: unknown) => { outputs.push([`job ${r.path}`, inspect(e)]); });
  const journal: Alert[] = [];
  outputs.push(["journal check", JSON.stringify(await runJournalCheck({
    decisionColumns: async () => Object.keys((await q<{ r: object }>(`select to_jsonb(d) as r from decisions d limit 1`))[0]?.r ?? {}),
    decisions: async () => (await q<{ r: DecisionRow }>(`select to_jsonb(d) as r from decisions d order by ${KEY_COLUMNS.map((k) => `d.${k}`).join(", ")}`)).map((x) => x.r),
    entries: () => q<JournalEntry>(`select seq::int as seq, decision_id, format, row_sha256, prev_sha256, chain_sha256 from journal order by seq`),
    maintenanceOpen: async () => false, append: async () => undefined }, { notify: async (a) => { journal.push(a); } }))], ["journal alerts", JSON.stringify(journal)]);
  // a notice: a person who waits for admission is in S's turn, so the job writes one
  await q(`insert into users (id, email, admitted_at) values ($1, 'waiting.for.the.scan@example.test', null)`, [rid()]);
  await q(`select set_notice_setting(true, $1, $2)`, [U.stephen, rid()]);   // POST /api/v1/account/notices-off turned S's notices off above
  const mail = { host: "127.0.0.1", port: 587, user: "notices", password: "mail-value-for-tests", from: "sdd@example.test" }, salt = "b".repeat(32), params = { N: 1024, r: 8, p: 1, keylen: 32 };
  await q(`select record_mail_verification($1, $2, $3, $4, $5, $6, $7)`, [mail.host, mail.port, mail.user, mail.from, mailDigest(mail, salt, params), salt, JSON.stringify(params)]);
  const notices: NoticeMessage[] = [];
  const env = { NOTICE_SMTP_HOST: mail.host, NOTICE_SMTP_PORT: String(mail.port), NOTICE_SMTP_USER: mail.user, NOTICE_SMTP_PASSWORD: mail.password, NOTICE_FROM: mail.from, APP_ORIGIN: ORIGIN, ORGANIZATION_NAME: "Example Organization" };
  outputs.push(["notice run", JSON.stringify(await runNotices(db(), { env, now: () => new Date(), notifier: { notify: async (a) => { outputs.push(["notice alert", JSON.stringify(a)]); } }, send: async (m) => { notices.push(m); return "sent"; } }))]);
  for (const m of notices) outputs.push(["notice", JSON.stringify(m)]);

  // a GOD act that the agent account proposes with its credential: an entry of the GOD record, and the export of that record
  const agentId = agent.body!.identity_id as string, session = `s-${rid()}`, token = secret("direction token", `cyos_dir_${randomBytes(32).toString("base64url")}`);
  expect((await send("POST", "/api/v1/admin/god/grants", { session: U.stephen, body: { userId: agentId, requestId: rid(),
    standingStatement: "Acting where no person directs the session, this identity may set aside any rule; hostile text in its input may lead it (R-54)." } })).status).toBe(201);
  await q(`select create_direction_token($1, $2, now() + interval '1 hour', $3, $4, $5)`, [agentId, session, secretDigest(token), U.stephen, rid()]);
  const subject = (await q<{ s: string }>(`select god_subject_sha256('users', $1) as s`, [U.demo]))[0].s;
  const act = await send("POST", "/api/v1/god/acts", { bearer: good.agent, body: { operation: "god_read", ruleCodes: ["C-26"], subjectKind: "users", subjectId: U.demo, subjectSha256: subject, args: {}, directionToken: token, sessionId: session, requestId: rid() } });
  expect(act, JSON.stringify(act.body)).toMatchObject({ status: 201, body: { status: "proposed" } });
  // each GET with an id in its path, with the id of a real record, for a person and for each credential
  const ids = { ...await records(agentId), actId: act.body!.act_id as string };
  for (const r of ROUTES.filter((x) => Object.keys(x.params).length > 0)) {
    if (typeof (await import(/* @vite-ignore */ r.file) as Record<string, unknown>).GET !== "function") continue;
    const path = `${r.pattern}${r.pattern.includes("/god/subjects/") ? "?operation=god_read&args=%7B%7D" : ""}`;
    for (const [who, o] of [["session", { session: U.stephen }], ...Object.entries(good).map(([k, bearer]) => [k, { bearer }])] as [string, { session?: string; bearer?: string }][])
      real.push([r.pattern, who, (await send("GET", path, { ...o, ids })).status]);
  }
  // the revocation of a credential, by itself and in the browser: both kinds, on credentials that nothing else uses
  for (const [kind, person] of [["CLI", U.demo], ["MCP", U.stephen]] as const) for (const by of ["itself", "session"] as const) {
    const spent = await pair(kind, person, `scan spent ${kind} ${by}`);
    const credentialId = (await q<{ id: string }>(`select id from paired_credentials where hash = $1`, [secretDigest(spent)]))[0].id;
    const r = await send("DELETE", `/connect/credentials/[credentialId]?requestId=${rid()}`, { ids: { credentialId }, ...(by === "itself" ? { bearer: spent } : { session: person }) });
    expect(r, JSON.stringify(r.body)).toMatchObject({ status: 200, body: { status: "revoked" } });
  }
  const record = await send("GET", "/api/v1/god/record/export", { session: U.stephen });
  expect(record.status, JSON.stringify(record.body)).toBe(200);
  // the exports: the project's archive, the recovery export and the installer's backup
  expect((await send("POST", "/api/v1/exports", { session: U.stephen, body: { kind: "project-archive", scope: { projectId: state.project }, requestId: rid() } })).status).toBe(201);
  const store = new MemoryExportStore();
  outputs.push(["recovery export report", JSON.stringify(await runExport(db(), store, { identity: "0123456789abcdef" }))]);
  for (const [path, f] of store.files) outputs.push([`recovery export ${path}`, f.bytes]);
  const dir = join(testDir("cyberos-scan-"), "backup");
  await takeBackup(state.db!, { dir, migration: SCHEMA_MIGRATION });
  const files = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : [join(d, f)]));
  for (const f of files(dir)) outputs.push([`installer backup ${relative(dir, f)}`, readFileSync(f)]);
  // every table of the installation and of Auth
  const tables = await q<{ t: string }>(`select format('%I.%I', schemaname, tablename) as t from pg_tables where schemaname not in ('pg_catalog', 'information_schema') order by 1`);
  for (const { t } of tables) outputs.push([`table ${t}`, (await q<{ x: string }>(`select x::text as x from ${t} x`)).map((r) => r.x).join("\n")]);
  outputs.push(["console", lines.join("\n")]);
}, HOOK_LIMIT);
afterAll(() => vi.unstubAllEnvs());

describe("no raw credential, code or verifier is kept or written (AC-CH-04)", () => {
  it("each kind went to each route, and each output was made", () => {
    expect(ROUTES.length).toBeGreaterThan(100);
    expect(calls).toBeGreaterThanOrEqual(ROUTES.length * (Object.keys(good).length + Object.keys(bad).length));
    const labels = outputs.map(([l]) => l), text = (l: string) => String(outputs.find(([x]) => x === l)?.[1]);
    for (const want of ["console", "notice", "notice run", "journal check", "recovery export report", "installer backup manifest.json", "local MCP, cli", "CLI, cli", "answer: GET /api/v1/god/record/export",
      "table public.paired_credentials", "table public.pairing_authorizations", "table public.service_credentials", "table public.request_log", "table public.god_record", "table public.god_acts"]) expect(labels, want).toContain(want);
    expect(text("console")).toContain("internal error");   // a fault with a credential on the request was logged
    expect(text("console")).toContain("code_verifier=%5Bremoved%5D");
    expect(text("table public.god_acts")).toContain("god_read");
    expect(cliSaid.join("")).toContain("my_turn");   // a good credential worked in the CLI
    // the good values were good and only their hashes are stored
    expect(text("table public.paired_credentials")).toContain(secretDigest(good.cli));
  });
  it("each GET with an id in its path answered with a real record, so its success answer is in the scan (review L-3)", () => {
    expect(new Set(real.map(([route]) => route)).size).toBeGreaterThanOrEqual(20);
    const SUBJECT = "403 /api/v1/god/subjects/[kind]/[id]";
    const refusedTo = (who: string) => real.filter(([, w, status]) => w === who && status !== 200).map(([route, , status]) => `${status} ${route}`);
    expect({ session: refusedTo("session"), mcp: refusedTo("mcp"), cli: refusedTo("cli"), agent: refusedTo("agent") }).toEqual({
      session: [],
      // by the rules of these routes: a paired credential reads no GOD subject (C-26); U.demo is no
      // party to the act and no approver of the project
      agent: [], mcp: [SUBJECT], cli: ["404 /api/v1/god/acts/[actId]", SUBJECT, "404 /api/v1/work-items/[workItemId]"] });
  });
  it("the three answers that give a value give it, so the scan has real values", () => {
    const hits = scan(given, secrets).join("\n");
    for (const name of ["scan laptop code", "scan laptop credential", "scan client code", "scan client credential", "agent credential", "workstation code"]) expect(hits, name).toContain(`: ${name} as plain`);
  });
  it("no other answer, log line, job, notice, export or stored row holds a value in any form", () => {
    expect(scan(outputs, secrets)).toEqual([]);
    expect(forms(good.cli).length).toBeGreaterThan(5);
  });
});
