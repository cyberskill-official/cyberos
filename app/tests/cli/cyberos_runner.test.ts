// T-RUN01-03 deciding evidence, the reference runner (plan §6 row RUN-01, the runner part; spec SPEC v0.23 §31 REQ-RUN-01 to
// REQ-RUN-08, AC-RUN-01; SPEC v0.28 REQ-MERGE-01, REQ-MERGE-03, REQ-INB-02, AC-INB-01; ADR-019 points 4 to 6; plan section 31
// items 7 and 8; DEC-456, DEC-459). `cyberos runner` drives a test double in place of the coding agent, on a fixture repository
// (a local bare repository in place of the code host's), with a test double for the code host and the real API over PGlite. It
// claims a work item, works in its own worktree, reports spending before and after each model call, pushes its branch with its
// own token, opens a pull request, submits evidence, raises a request where it must stop, and reads its stop switch before each
// push, merge or write. The merge rule: auto-merge only at zero review findings; the auto-merge read-back before each push; a
// dangerous pull request waits for S's grant of the runner's own dangerous_merge request and for the approval read-back; after a
// push the runner raises a new request, which makes each earlier pending one of its own agent account stale; the runner uses only
// its own agent account's requests; the rerun when the base moved; the stop switch before a merge; push and open only where a
// condition of REQ-RUN-01 is false. No test calls a real code host or the network. Security-sensitive (key handling and access
// rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { boot, as, ctx, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { pathMatches } from "@/domain/modules";
import { WORK_ITEM_STATES } from "@/domain/agents";
vi.mock("@/db/server", () => serverMock());
import { GET as listRunners, POST as setRunner } from "@/app/api/v1/runners/route";
import { POST as claimRoute } from "@/app/api/v1/runners/me/claim/route";
import { POST as heartbeatRoute } from "@/app/api/v1/runners/me/heartbeat/route";
import { POST as spendRoute } from "@/app/api/v1/runners/me/spend/route";
import { GET as workItemRoute } from "@/app/api/v1/work-items/[workItemId]/route";
import { GET as workItemsRoute } from "@/app/api/v1/work-items/route";
import { POST as reportRoute } from "@/app/api/v1/work-items/[workItemId]/report/route";
import { GET as requestsList, POST as raiseRoute } from "@/app/api/v1/requests/route";
import { POST as grantRoute } from "@/app/api/v1/requests/[requestId]/grant/route";
import { AGENT_ENV_REMOVED, CREDENTIAL_HELPER, HELD_STATES, RUNNER_ENV, advance, branchName, checkRunnerConfig, newRunner, runAgent, runRunner, runnerApi, runnerTick,
  storePath, type Runner } from "../../cli/runner.mjs";
import { approvalCovers, execFile, gitEnv, GIT_SAFE_ENV, grantCovers, MERGE_STEPS, mergeStep, REVIEW_CHECK, GATE_CHECK, type CheckRun, type CodeHost, type Findings,
  type Review, type Run } from "../../cli/runner_merge.mjs";
import { CodeHostError, githubHost, rateLimited } from "../../cli/runner_github.mjs";
import { main } from "../../cli/cyberos.mjs";

const ORIGIN = "https://cyberos.example.test";
const TOKEN = `test-token-${"0".repeat(24)}`;   // synthetic, low entropy (LSN-029)
const SDD_TOOLS = fileURLToPath(new URL("../../../sdd/tools/", import.meta.url));
const AGENT_LOGIN = "runner-bot", APPROVER_LOGIN = "s-approver";
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb answer of a transition function
const rpc = async (fn: string, args: unknown[]): Promise<any> => (await q<{ r: unknown }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args))[0].r;
const send = (method: string, url: string, body: unknown) =>
  new Request(`http://test.local${url}`, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const later = (days = 30) => new Date(Date.now() + days * 864e5).toISOString();
const f = teamFixtures(() => state.db!);
let project: string; let profile: string;

// ---------- the installation: the real routes over PGlite, signed in by the bearer only ----------
type Handler = (req: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ROUTES: Array<[string, string, Handler]> = [
  ["GET", "/api/v1/runners", listRunners as unknown as Handler], ["POST", "/api/v1/runners/me/claim", claimRoute as unknown as Handler],
  ["POST", "/api/v1/runners/me/heartbeat", heartbeatRoute as unknown as Handler], ["POST", "/api/v1/runners/me/spend", spendRoute as unknown as Handler],
  ["GET", "/api/v1/work-items", workItemsRoute as unknown as Handler], ["GET", "/api/v1/work-items/[workItemId]", workItemRoute as unknown as Handler], ["POST", "/api/v1/work-items/[workItemId]/report", reportRoute as unknown as Handler],
  ["GET", "/api/v1/requests", requestsList as unknown as Handler], ["POST", "/api/v1/requests", raiseRoute as unknown as Handler],
];
type Seen = { method: string; path: string; body: unknown };
/** The fetch of the runner: each call to ORIGIN goes to its route handler with no session. `deliveries` records the evidence
 *  (the delivery route needs a package; its own tests cover it). `after` runs after a route, before its answer goes back. */
function installation(o: { after?: (s: Seen) => Promise<void>; failSpend?: boolean } = {}) {
  const seen: Seen[] = [], deliveries: { packageId: string; body: unknown }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const req = new Request(input as string, init);
    const u = new URL(req.url);
    if (u.origin !== ORIGIN) throw new Error(`the runner asked another host: ${u.origin}`);
    const body = req.method === "GET" ? null : await req.clone().json().catch(() => null);
    const s = { method: req.method, path: u.pathname, body };
    seen.push(s);
    if (o.failSpend && u.pathname === "/api/v1/runners/me/spend") throw new Error("the installation is not reachable");
    const d = /^\/api\/v1\/packages\/([^/]+)\/deliveries$/.exec(u.pathname);
    if (d && req.method === "POST") { deliveries.push({ packageId: decodeURIComponent(d[1]), body }); return new Response(JSON.stringify({ status: "submitted" }), { status: 201 }); }
    const r = ROUTES.find(([m, p]) => m === req.method && pathMatches(p, u.pathname));
    if (!r) return new Response(JSON.stringify({ error: "NOT_FOUND" }), { status: 404 });
    const names = r[1].split("/"), parts = u.pathname.split("/");
    const params = Object.fromEntries(names.flatMap((n, i) => (n.startsWith("[") ? [[n.slice(1, -1), decodeURIComponent(parts[i])]] : [])));
    as(null);
    let out: Response;
    try { out = await r[2](req, { params: Promise.resolve(params) }); } finally { as(U.stephen); }
    await o.after?.(s);
    return out;
  };
  return { fetchImpl, seen, deliveries };
}

// ---------- the agent account, its runner and its work items ----------
type Agent = { id: string; credential: string; runner: string };
async function newAgent(name: string): Promise<Agent> {
  const credential = newCredential();
  const r = await rpc("register_service_identity", [name, U.stephen, false, "agent", later(), credentialDigest(credential), U.stephen, randomUUID(), "session"]);
  await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [project, r.identity_id, U.stephen]);
  const set = await res(setRunner(send("POST", "/api/v1/runners", { agentAccount: r.identity_id, name: `Runner ${name}`, profileId: profile,
    dailyCapUsd: 10, monthlyCapUsd: 100, providerLimitConfirmed: true, requestId: randomUUID() })));
  expect(set.status).toBe(200);
  return { id: r.identity_id, credential, runner: set.body.runner.id };
}
/** S (or the project's approver) makes a work item; `plan` is what the coding agent double does. */
type Plan = { files?: Record<string, string>; calls?: number[]; summary?: string; exit?: number; evidence?: unknown; request?: unknown;
  replaceHead?: boolean; gitConfig?: string[][] };
const workItem = async (a: Agent, repo: string, plan: Plan, task = "T-EX-01") =>
  (await rpc("create_work_item", [project, a.id, repo, "main", task, JSON.stringify(plan), false, U.stephen, rid()])).work_item.id as string;
const itemOf = async (id: string) => (await q<{ state: string; progress: string | null; claimed_by: string | null }>(
  `select work_item_state(w) as state, progress, claimed_by from work_items w where id = $1`, [id]))[0];
const requestsOf = async (a: Agent) => q<{ id: string; state: string; subject: { head_sha: string; pull_request: number } }>(
  `select id, request_state(r) as state, subject from approval_requests r where raised_by = $1 and kind = 'dangerous_merge' order by raised_at, id`, [a.id]);
/** Another agent account raises a dangerous_merge request for the pull request 1 of `repo`, signed in by its credential. */
async function raiseAs(a: Agent, repo: string, head: string) {
  as(null);
  try {
    return await res(raiseRoute(new Request("http://test.local/api/v1/requests", { method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${a.credential}` },
      body: JSON.stringify({ kind: "dangerous_merge", projectId: project, subject: { repository: repo, pull_request: 1, head_sha: head },
        reason: "Another raiser.", ifGranted: "It merges.", ifDeclined: "It does not merge.", requestId: randomUUID() }) })));
  } finally { as(U.stephen); }
}
/** S grants a request in a browser session (an approval route, REQ-CH-06). */
const sGrants = async (requestId: string) => {
  const g = await res(grantRoute(send("POST", `/api/v1/requests/${requestId}/grant`, { requestId: randomUUID() }), ctx({ requestId })));
  expect([g.status, g.body.status]).toEqual([200, "granted"]);
};

// ---------- the fixture repository and the code host's test double ----------
const git = (cwd: string, ...args: string[]) => execFileSync("git", ["-C", cwd, "-c", "commit.gpgsign=false", "-c", "user.name=Fixture",
  "-c", "user.email=fixture@example.org", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
type Fixture = { root: string; bare: string; store: string; worktrees: string; repo: string };
/** A bare repository with branch main: sdd/sdd.toml names the agent account and the approver; the kit's tools are there unless
 *  `tools` is false. `store` is where the runner keeps its own bare repositories. */
function fixture(o: { tools?: boolean } = {}): Fixture {
  const root = mkdtempSync(join(tmpdir(), "cyberos-runner-"));
  const bare = join(root, "origin.git"), seed = join(root, "seed");
  execFileSync("git", ["init", "-q", "--bare", "-b", "main", bare]);
  execFileSync("git", ["init", "-q", "-b", "main", seed]);
  mkdirSync(join(seed, "sdd/tools"), { recursive: true }); mkdirSync(join(seed, "app"), { recursive: true });
  writeFileSync(join(seed, "sdd/sdd.toml"), `[roles]\nagent_account = "${AGENT_LOGIN}"\n\n[review]\napprovers = ["${APPROVER_LOGIN}"]\n`);
  writeFileSync(join(seed, "app/a.ts"), "export const a = 1;\n");
  if (o.tools !== false) for (const n of ["governed_paths.py", "sdd_config.py", "records_grammar.py"]) cpSync(join(SDD_TOOLS, n), join(seed, "sdd/tools", n));
  else writeFileSync(join(seed, "sdd/tools/README"), "no kit\n");
  git(seed, "add", "-A"); git(seed, "commit", "-q", "-m", "base"); git(seed, "push", "-q", bare, "main");
  return { root, bare, store: join(root, "store"), worktrees: join(root, "wt"), repo: `example-org/repo-${randomUUID().slice(0, 8)}` };
}
/** S's own commit on the base branch (the base moves). `files` replaces files of the base. */
function moveBase(fx: Fixture, files: Record<string, string> = {}) {
  const w = join(fx.root, `base-${randomUUID().slice(0, 6)}`);
  execFileSync("git", ["clone", "-q", fx.bare, w]);
  writeFileSync(join(w, "app/base.ts"), `export const t = "${randomUUID()}";\n`);
  for (const [p, c] of Object.entries(files)) writeFileSync(join(w, p), c);
  git(w, "add", "-A"); git(w, "commit", "-q", "-m", "base moves"); git(w, "push", "-q", fx.bare, "main");
}

type Pr = { number: number; branch: string; base: string; state: string; merged: boolean; autoMerge: boolean; author: string };
/** The code host: an object with the methods of githubHost, over the fixture's bare repository. `log` keeps the order of the
 *  calls that the tests check (each push is logged by the git wrapper). */
function codeHost(fx: Fixture) {
  const log: string[] = [];
  const st = { login: AGENT_LOGIN, required: [GATE_CHECK, REVIEW_CHECK], prs: new Map<number, Pr>(), next: 1, findings: null as Findings,
    reviews: [] as Review[], checks: new Map<string, CheckRun[]>(), runs: [] as { id: number; started_at: string; base_sha?: string | null }[],
    tipAt: "2000-01-01T00:00:00Z", reran: [] as number[], merged: [] as string[], autoMerged: [] as string[], remoteUrl: fx.bare,
    failOpen: false, openFailures: [] as number[], findingsFailures: [] as number[] };
  const headOf = (branch: string) => git(fx.bare, "rev-parse", `refs/heads/${branch}`);
  const host: CodeHost = {
    login: async () => st.login,
    requiredChecks: async () => st.required,
    remote: () => ({ url: st.remoteUrl, host: "code.example.test" }),
    findPullRequest: async (_repo, branch) => [...st.prs.values()].find((p) => p.branch === branch && p.state === "open")?.number ?? null,
    openPullRequest: async (_repo, o) => {
      if (st.failOpen) throw new CodeHostError("refused", "POST /repos/x/pulls answered HTTP 422: Validation Failed", 422);
      const failure = st.openFailures.shift();
      if (failure) throw new CodeHostError("refused", `POST /repos/x/pulls answered HTTP ${failure}`, failure, rateLimited(failure, "0", ""));
      log.push("open"); const n = st.next++;
      st.prs.set(n, { number: n, branch: o.branch, base: o.base, state: "open", merged: false, autoMerge: false, author: st.login });
      return n;
    },
    pullRequest: async (repo, n) => {
      log.push("read-pr"); const p = st.prs.get(n)!;
      return { ...p, head: headOf(p.branch), url: `https://code.example.test/${repo}/pull/${n}` };
    },
    reviewFindings: async () => {
      const failure = st.findingsFailures.shift();
      if (failure) throw new CodeHostError("refused", `GET review answered HTTP ${failure}`, failure);
      return st.findings;
    },
    reviews: async () => st.reviews,
    checks: async (_repo, sha) => st.checks.get(sha) ?? [],
    enableAutoMerge: async (_repo, n, head) => { log.push("auto-merge"); st.prs.get(n)!.autoMerge = true; st.autoMerged.push(head); },
    merge: async (_repo, n, head) => { log.push("merge"); const p = st.prs.get(n)!; p.merged = true; p.state = "closed"; st.merged.push(head); },
    reviewRuns: async () => st.runs,
    rerun: async (_repo, id) => {
      log.push("rerun"); st.reran.push(id);
      Object.assign(st.runs.find((r) => r.id === id)!, { started_at: new Date().toISOString(), base_sha: headOf("main") });
    },
    branchTip: async (_repo, b) => ({ sha: headOf(b), at: st.tipAt }),
  };
  return { host, st, log };
}
/** The checks of a head commit all pass, and its review evidence run used the base's tip. */
const green = (h: ReturnType<typeof codeHost>, head: string, fx: Fixture) => {
  h.st.checks.set(head, [GATE_CHECK, REVIEW_CHECK, "records"].map((name) => ({ name, status: "completed", conclusion: "success" })));
  h.st.runs = [{ id: 71, started_at: "2030-01-01T00:00:00Z", base_sha: git(fx.bare, "rev-parse", "refs/heads/main") }];
};

// ---------- the coding agent's test double ----------
const AGENT_JS = `
import { createInterface } from "node:readline";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const next = async () => JSON.parse((await lines.next()).value);
const say = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
const { work_item } = await next();
const plan = JSON.parse(work_item.instructions);
for (const usd of plan.calls ?? []) {
  say({ event: "model_call", phase: "before", usd: 0 }); if (!(await next()).ok) process.exit(3);
  say({ event: "model_call", phase: "after", usd }); if (!(await next()).ok) process.exit(3);
}
const files = Object.entries(plan.files ?? {});
for (const [p, c] of files) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, c); }
if (files.length) {
  execFileSync("git", ["add", "-A"]);
  execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "user.name=Agent", "-c", "user.email=agent@example.org", "commit", "-q", "-m", plan.summary ?? "work"]);
}
// a hostile agent: config of the worktree's repository, and a replace ref of its head commit by its parent
for (const [k, v] of plan.gitConfig ?? []) execFileSync("git", ["config", k, v]);
if (plan.replaceHead) execFileSync("git", ["replace", "-f", "HEAD", "HEAD~1"]);
say({ event: "progress", text: "[agent] the work is committed" });
const secrets = ${JSON.stringify(["CYBEROS_AGENT_CREDENTIAL", "CYBEROS_CODE_HOST_TOKEN", "GH_TOKEN", "GITHUB_TOKEN", "CYBEROS_RUNNER_GIT_HOST"])}.filter((k) => k in process.env);
say({ event: "result", summary: plan.summary ?? "work", evidence: plan.evidence, request: plan.request, secrets });
process.exit(plan.exit ?? 0);
`;
let agentScript: string;

type Setup = { a: Agent; fx: Fixture; h: ReturnType<typeof codeHost>; r: Runner; inst: ReturnType<typeof installation>; runs: { cmd: string; args: string[]; env?: Record<string, string | undefined> }[] };
/** A new agent account with a ready runner, a fixture repository, the code host's double and the runner over the real API. */
async function setup(o: { tools?: boolean; after?: (s: Seen) => Promise<void>; failSpend?: boolean; repositories?: string[]; failPushes?: number } = {}): Promise<Setup> {
  const a = await newAgent(`Runner agent ${randomUUID().slice(0, 8)}`);
  const fx = fixture({ tools: o.tools });
  const h = codeHost(fx);
  const inst = installation({ after: o.after, failSpend: o.failSpend });
  const runs: Setup["runs"] = [];
  let failPushes = o.failPushes ?? 0;
  const run: Run = async (cmd, args, opt) => {
    runs.push({ cmd, args, env: opt?.env });
    if (cmd === "git" && args.includes("push")) {
      if (failPushes > 0) { failPushes -= 1; return { code: 128, stdout: "", stderr: "fatal: unable to access the code host: Could not resolve host" }; }
      h.log.push("push");
    }
    return execFile(cmd, args, opt);
  };
  const api = await runnerApi({ installation: ORIGIN, credential: a.credential, fetchImpl: inst.fetchImpl });
  const env = { ...process.env, [RUNNER_ENV.credential]: a.credential, [RUNNER_ENV.token]: TOKEN, GH_TOKEN: "test-gh-0000", GITHUB_TOKEN: "test-gh-0000" };
  const r = newRunner({ api, host: h.host, token: TOKEN, run, env,
    config: { installation: ORIGIN, store: fx.store, repositories: o.repositories ?? [fx.repo], worktrees: fx.worktrees, agent: [process.execPath, agentScript] } });
  return { a, fx, h, r, inst, runs };
}
const headOf = (s: Setup, branch = "runner/t-ex-01") => git(s.fx.bare, "rev-parse", `refs/heads/${branch}`);
const DANGEROUS = { ".github/workflows/x.yml": "name: x\n" };
const ORDINARY = { "app/b.ts": "export const b = 2;\n" };

beforeAll(async () => {
  await boot();
  const approver = await f.person("Runner approver");
  ({ project } = await f.project(approver, []));
  profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`, [`runner-${randomUUID()}`]))[0].id;
  await q(`update org_policy set cap_usd = 100000 where id = 1`);
  const dir = mkdtempSync(join(tmpdir(), "cyberos-agent-"));
  agentScript = join(dir, "agent.mjs");
  writeFileSync(agentScript, AGENT_JS);
}, 120_000);

describe("the runner contract (AC-RUN-01): claim, worktree, spending, push, pull request, evidence", () => {
  it("claims a work item, works in its own worktree, reports spending before and after each model call, pushes with its own token and opens a pull request", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, calls: [0.25, 0.5], summary: "Add b", evidence: { packageId: "00000000-0000-4000-8000-000000000001", delivery: { note: "the evidence" } } });
    const t = await runnerTick(s.r);
    expect(t.claimed?.id).toBe(id);
    // spending: a report before and after each model call, counted against the runner
    const spent = await q<{ usd: string }>(`select usd from runner_spend where runner_id = $1 order by at`, [s.a.runner]);
    expect(spent.map((x) => Number(x.usd))).toEqual([0, 0.25, 0, 0.5]);
    // its own worktree on its own branch; the branch is pushed to the code host
    const wt = s.runs.find((x) => x.args.includes("init") && x.args.includes(join(s.fx.worktrees, id)))!;
    expect(wt).toBeDefined();
    expect(git(s.fx.bare, "show", "--format=%s", "-s", headOf(s))).toBe("Add b");
    expect(s.h.log).toContain("open");
    // the evidence the agent gave is submitted as a delivery of its package
    expect(s.inst.deliveries).toEqual([{ packageId: "00000000-0000-4000-8000-000000000001", body: { note: "the evidence", requestId: expect.any(String) } }]);
    // the work item is reported: an ordinary pull request with no review yet waits for the review
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_review\] /);
  });

  it("holds its two credentials apart: the coding agent never gets them, and the token is never on a command line", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    const t = await runnerTick(s.r);
    expect(t.outcome?.step).toBe("waiting_review");
    const held = [...s.r.held.values()][0];
    expect((held.ran as { result: { secrets: string[] } }).result.secrets).toEqual([]);
    expect(AGENT_ENV_REMOVED).toEqual(expect.arrayContaining([RUNNER_ENV.credential, RUNNER_ENV.token, "GH_TOKEN", "GITHUB_TOKEN"]));
    for (const x of s.runs) {
      expect(x.args.join(" ")).not.toContain(TOKEN);
      expect(x.args.join(" ")).not.toContain(s.a.credential);
    }
    const push = s.runs.find((x) => x.args.includes("push"))!;
    expect(push.env?.[RUNNER_ENV.token]).toBe(TOKEN);
    // each call with the token runs in the runner's own store, with the safe environment, and never in the worktree
    const store = storePath(s.r.config, s.fx.repo);
    const withToken = s.runs.filter((x) => x.env?.[RUNNER_ENV.token]);
    expect(withToken.length).toBeGreaterThan(1);
    for (const x of withToken) {
      expect(x.args[x.args.indexOf("-C") + 1]).toBe(store);
      expect(x.env).toMatchObject({ GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_NO_REPLACE_OBJECTS: "1" });
      expect(x.args).toEqual(expect.arrayContaining(["--no-replace-objects", "core.hooksPath=/dev/null"]));
    }
    for (const x of s.runs.filter((y) => y.cmd !== "git" || !y.env?.[RUNNER_ENV.token])) expect(x.env?.[RUNNER_ENV.token]).toBeUndefined();
    expect(push.args).toEqual(expect.arrayContaining(["core.hooksPath=/dev/null", "credential.helper=", "--no-verify"]));
    // every request to the installation carried the agent account's credential as its bearer, to the installation only
    expect(s.inst.seen.length).toBeGreaterThan(0);
  });

  it("the credential helper gives the token only for https on the code host's own host", () => {
    const fill = (input: string) => spawnSync("git", ["-c", "credential.helper=", "-c", `credential.helper=${CREDENTIAL_HELPER}`, "credential", "fill"],
      { input, encoding: "utf8", env: { ...process.env, [RUNNER_ENV.token]: TOKEN, CYBEROS_RUNNER_GIT_HOST: "code.example.test", GIT_TERMINAL_PROMPT: "0",
        GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null" } });
    expect(fill("protocol=https\nhost=code.example.test\n\n").stdout).toContain(`password=${TOKEN}`);
    expect(fill("protocol=https\nhost=other.example.test\n\n").stdout).not.toContain(TOKEN);
    expect(fill("protocol=http\nhost=code.example.test\n\n").stdout).not.toContain(TOKEN);
  });

  it("a second heavy work item waits while the first is held", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY }, "T-EX-01");
    const second = await workItem(s.a, s.fx.repo, { files: { "app/c.ts": "export const c = 3;\n" } }, "T-EX-02");
    expect((await runnerTick(s.r)).claimed).not.toBeNull();
    expect((await runnerTick(s.r)).claimed).toBeNull();
    expect((await itemOf(second)).state).toBe("queued");
  });

  it("the stop switch set during the run stops the agent before its next model call, and nothing is pushed", async () => {
    let calls = 0;
    const s: Setup = await setup({ after: async (x) => {
      if (x.path === "/api/v1/runners/me/spend" && ++calls === 2) await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    } });
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, calls: [0.1, 0.1] });
    const t = await runnerTick(s.r);
    expect(t.outcome).toMatchObject({ step: "stopped", refusal: "agent:runner_stopped" });
    expect(s.h.log).not.toContain("push");
    expect(() => headOf(s)).toThrow();
    // only the first call ran: before, after, and the refused report before the second call
    expect((await q(`select 1 from runner_spend where runner_id = $1`, [s.a.runner])).length).toBe(2);
    // when S clears the switch, the runner reports the item done with its code; its work is not pushed
    await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:agent_stopped\] /);
  });

  it("the stop switch set after the agent's last call stops the push; the runner pushes when it is cleared", async () => {
    const s: Setup = await setup({ after: async (x) => {
      if (x.path.endsWith("/report") && (x.body as { progress?: string })?.progress === "[agent] the work is committed") await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    } });
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    const t = await runnerTick(s.r);
    expect(t.outcome).toMatchObject({ step: "stopped", refusal: "agent:runner_stopped" });
    expect(s.h.log).not.toContain("push");
    await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(s.h.log).toContain("push");
    expect(s.h.log).toContain("open");
  });

  it("does not raise a dangerous_merge request that the coding agent asks for; it raises its own for the head it pushed", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY, request: { kind: "dangerous_merge", subject: { repository: "x/y", pull_request: 9, head_sha: "c".repeat(40) },
      reason: "r", ifGranted: "g", ifDeclined: "d" } });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_review");
    expect(await requestsOf(s.a)).toEqual([]);
  });

  it("raises the request that the agent asks for where it must stop, and the work item waits on it", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, request: { kind: "db_push", subject: { target: "staging", migrations: ["0001_a.sql"] },
      reason: "The work needs a migration on staging.", ifGranted: "A person pushes it.", ifDeclined: "The work stops." } });
    const t = await runnerTick(s.r);
    expect(t.outcome?.step).toBe("waiting_on_request");
    expect((await itemOf(id)).state).toBe("waiting_on_request");
    expect((await q(`select kind from approval_requests where raised_by = $1`, [s.a.id])).map((x) => x.kind)).toEqual(["db_push"]);
  });
});

describe("the merge rule for a pull request that is not dangerous (REQ-MERGE-03; plan section 31 item 7)", () => {
  it("turns on auto-merge only at zero review findings, lows included", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_review");
    const head = headOf(s);
    s.h.st.findings = { head, high: 0, medium: 0, low: 1 };
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge");
    s.h.st.findings = { head: "f".repeat(40), high: 0, medium: 0, low: 0 };   // a review of another commit
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge");
    s.h.st.findings = { head, high: 0, medium: 0, low: 0 };
    await runnerTick(s.r);   // the records check has not run: no auto-merge
    expect(s.h.log).not.toContain("auto-merge");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\] /);
    s.h.st.checks.set(head, [{ name: "records", conclusion: "failure" }]);
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:records_failed\] /);
    s.h.st.checks.set(head, [{ name: "records", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.autoMerged).toEqual([head]);
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:auto_merge_on\] /);
    expect(await requestsOf(s.a)).toEqual([]);   // no dangerous_merge request for an ordinary pull request
  });

  it("reads the auto-merge state back before each push, and pushes only when auto-merge is off", async () => {
    const s = await setup();
    const first = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    await rpc("stop_work_item", [first, U.stephen, rid()]);   // S stops the first item, so the runner takes the next one
    const pr = [...s.h.st.prs.values()][0];
    pr.autoMerge = true;
    const before = headOf(s);
    const second = await workItem(s.a, s.fx.repo, { files: { "app/c.ts": "export const c = 3;\n" } });
    s.h.log.length = 0;
    const t = await runnerTick(s.r);
    expect(t.claimed?.id).toBe(second);
    expect(t.outcome?.step).toBe("not_pushed");
    expect(s.h.log).not.toContain("push");
    expect(headOf(s)).toBe(before);
    expect((await itemOf(second)).progress).toMatch(/^\[runner:not_pushed\] /);
    // auto-merge off: the read-back comes first, then the push
    pr.autoMerge = false;
    s.h.log.length = 0;
    await runnerTick(s.r);
    expect(s.h.log.indexOf("read-pr")).toBeGreaterThanOrEqual(0);
    expect(s.h.log.indexOf("read-pr")).toBeLessThan(s.h.log.indexOf("push"));
    expect(headOf(s)).not.toBe(before);
  });
});

describe("the merge rule for a dangerous pull request (REQ-RUN-01; plan section 31 item 8; DEC-456, DEC-459)", () => {
  it("raises a dangerous_merge request for the head commit and waits for S's grant and the approval read-back", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_grant");
    const head = headOf(s);
    const [req] = await requestsOf(s.a);
    expect(req).toMatchObject({ state: "pending", subject: { head_sha: head, pull_request: 1 } });
    expect((await itemOf(id)).state).toBe("waiting_on_request");
    green(s.h, head, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("merge");   // no grant yet
    await sGrants(req.id);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: "e".repeat(40) }];   // an approval of another commit
    expect((await runnerTick(s.r)) && s.h.log).not.toContain("merge");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_approval\] /);
    s.h.st.reviews = [{ login: "someone-else", state: "APPROVED", commit: head }];   // not an approver
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("merge");
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    s.h.st.checks.set(head, [{ name: GATE_CHECK, conclusion: "success" }]);   // the review check has not passed
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("merge");
    green(s.h, head, s.fx);
    await runnerTick(s.r);
    expect(s.h.st.merged).toEqual([head]);
    expect(await itemOf(id)).toMatchObject({ state: "done" });
  });

  it("after a push it raises a new request, which makes each earlier pending one of its own agent account stale; another raiser's stays pending", async () => {
    const s = await setup();
    const other = await newAgent(`Other agent ${randomUUID().slice(0, 8)}`);
    const first = await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    await runnerTick(s.r);
    const head1 = headOf(s);
    // another agent account raises a request for the same repository and pull request
    const otherRaise = await raiseAs(other, s.fx.repo, head1);
    expect(otherRaise.status).toBe(200);
    await rpc("stop_work_item", [first, U.stephen, rid()]);
    await workItem(s.a, s.fx.repo, { files: { ".github/workflows/y.yml": "name: y\n" } });
    await runnerTick(s.r);
    const head2 = headOf(s);
    expect(head2).not.toBe(head1);
    const mine = await requestsOf(s.a);
    expect(mine.map((x) => [x.subject.head_sha, x.state])).toEqual([[head1, "stale"], [head2, "pending"]]);
    expect((await requestsOf(other)).map((x) => x.state)).toEqual(["pending"]);
  });

  it("uses only the requests that its own agent account raised", async () => {
    const s = await setup();
    const other = await newAgent(`Other agent ${randomUUID().slice(0, 8)}`);
    await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    await runnerTick(s.r);
    const head = headOf(s);
    green(s.h, head, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    // another agent account's request for the same head, granted by S, does not count
    const o = await raiseAs(other, s.fx.repo, head);
    await sGrants(o.body.request.id);
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("merge");
    // the grant check reads the raiser even when a list names another raiser's granted request
    const own = { agentAccount: s.a.id, repo: s.fx.repo, pr: 1, head };
    expect(grantCovers([{ kind: "dangerous_merge", state: "granted", raised_by: other.id, subject: { repository: s.fx.repo.toLowerCase(), pull_request: 1, head_sha: head } }], own)).toBe(false);
    expect(grantCovers([{ kind: "dangerous_merge", state: "granted", raised_by: s.a.id, subject: { repository: s.fx.repo.toLowerCase(), pull_request: 1, head_sha: head } }], own)).toBe(true);
    // its own request, granted, does
    await sGrants((await requestsOf(s.a))[0].id);
    await runnerTick(s.r);
    expect(s.h.st.merged).toEqual([head]);
  });

  it("reruns each review evidence run when the base moved after the last run, and merges on a later tick", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    await runnerTick(s.r);
    const head = headOf(s);
    await sGrants((await requestsOf(s.a))[0].id);
    green(s.h, head, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    const oldBase = git(s.fx.bare, "rev-parse", "refs/heads/main");
    s.h.st.runs = [{ id: 81, started_at: "2030-01-01T00:00:00Z", base_sha: oldBase }, { id: 82, started_at: "2030-01-02T00:00:00Z", base_sha: oldBase }];
    moveBase(s.fx);   // the runs used the old base commit, though they started after the new tip's commit time
    await runnerTick(s.r);
    expect(s.h.st.reran).toEqual([81, 82]);
    expect(s.h.log).not.toContain("merge");
    await runnerTick(s.r);   // the runs used the base's tip now
    expect(s.h.st.merged).toEqual([head]);
  });

  it("judges again when the base moved: a pull request that became dangerous gets its dangerous_merge request and waits for S", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_review");
    const head = headOf(s);
    // the base tip makes app/b.ts an approved text, so the same change is dangerous now
    moveBase(s.fx, { "sdd/sdd.toml": `[roles]\nagent_account = "${AGENT_LOGIN}"\n\n[review]\napprovers = ["${APPROVER_LOGIN}"]\n\n[approved]\npaths = ["app/b.ts"]\n` });
    s.h.st.findings = { head, high: 0, medium: 0, low: 0 };
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge");
    expect((await requestsOf(s.a)).map((x) => [x.subject.head_sha, x.state])).toEqual([[head, "pending"]]);
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).length).toBe(1);   // judged once for this base and head
  });

  it("reads its stop switch before a merge, and merges only after S clears it", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    await runnerTick(s.r);
    const head = headOf(s);
    await sGrants((await requestsOf(s.a))[0].id);
    green(s.h, head, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("merge");
    expect((await itemOf(id)).state).toBe("waiting_on_request");
    // the merge step reads the switch itself right before the merge: a stop set after the tick's read stops it too
    const h = s.r.held.get(id)!;
    const step = await mergeStep({ host: s.h.host, repo: s.fx.repo, pr: 1, cond: h.cond!, head, base: "main", agentAccount: s.a.id,
      mayWrite: s.r.api.mayWrite, raised: s.r.api.raised });
    expect(step).toMatchObject({ step: "stopped", refusal: "agent:runner_stopped" });
    expect(s.h.log).not.toContain("merge");
    await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(s.h.st.merged).toEqual([head]);
  });
});

describe("push and open only where a condition of REQ-RUN-01 is false", () => {
  const openOnly = async (s: Setup, files: Record<string, string>, code: string) => {
    const id = await workItem(s.a, s.fx.repo, { files });
    const t = await runnerTick(s.r);
    expect(t.outcome?.step).toBe("open_only");
    expect(s.h.log).toEqual(expect.arrayContaining(["push", "open"]));
    expect(s.h.log).not.toContain("auto-merge"); expect(s.h.log).not.toContain("merge");
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(new RegExp(`^\\[runner:open_only\\] .* False: [^.]*${code}`));
    expect(await requestsOf(s.a)).toEqual([]);
  };
  it("its login on the code host is not the project's agent account", async () => {
    const s = await setup();
    s.h.st.login = "someone-else"; s.h.st.findings = { head: "", high: 0, medium: 0, low: 0 };
    await openOnly(s, DANGEROUS, "login_not_agent_account");
  });
  it("the base branch's ruleset does not require the review check", async () => {
    const s = await setup();
    s.h.st.required = [GATE_CHECK];
    await openOnly(s, ORDINARY, "ruleset_without_checks");
  });
  it("the base branch has no kit function to decide dangerous", async () => {
    const s = await setup({ tools: false });
    await openOnly(s, DANGEROUS, "no_kit_function");
  });
});

describe("the declarations and the code host on GitHub (DEC-248 clause 1; no network)", () => {
  it("the held states are agents.ts's work item states; each merge step has its text", () => {
    expect(HELD_STATES.every((x) => (WORK_ITEM_STATES as readonly string[]).includes(x))).toBe(true);
    expect(HELD_STATES).toEqual(["claimed", "working", "waiting_on_request"]);
    for (const [k, v] of Object.entries(MERGE_STEPS)) expect([k, v.text.length > 0, !(v.done && v.waits)]).toEqual([k, true, true]);
    expect(branchName({ task_ref: "T-RUN01-03 / Fix!" })).toBe("runner/t-run01-03-fix");
  });

  it("the approval read-back takes the latest review of each account, by an approver, of the head commit", () => {
    const head = "a".repeat(40);
    const o = { approvers: [APPROVER_LOGIN], author: AGENT_LOGIN, head };
    expect(approvalCovers([{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }], o)).toBe(true);
    expect(approvalCovers([{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }, { login: APPROVER_LOGIN, state: "CHANGES_REQUESTED", commit: head }], o)).toBe(false);
    expect(approvalCovers([{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }, { login: APPROVER_LOGIN, state: "COMMENTED", commit: head }], o)).toBe(true);
    expect(approvalCovers([{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }], { ...o, author: APPROVER_LOGIN })).toBe(false);   // never the author
    // an approver list that is missing, empty or not of strings approves nobody (fail closed, as review_evidence.py ConfigUnreadable)
    for (const approvers of [null, [], [""], [1], [APPROVER_LOGIN, 2]] as unknown as string[][]) {
      expect(approvalCovers([{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }], { ...o, approvers })).toBe(false);
    }
  });

  it("githubHost calls only the API's origin with the token, reads the required checks, merges with the head's sha, and reads no review form", async () => {
    const calls: { method: string; url: string; auth: string | null; body: unknown }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const req = new Request(input as string, init);
      calls.push({ method: req.method, url: req.url, auth: req.headers.get("authorization"), body: req.method === "GET" ? null : await req.clone().json().catch(() => null) });
      expect(init?.redirect).toBe("error");
      if (req.url.includes("/rules/branches/")) return Response.json([{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "gate" }, { context: "review-evidence" }] } }, { type: "pull_request" }]);
      if (req.url.endsWith("/merge")) return Response.json({ merged: true });
      return Response.json({});
    };
    const g = githubHost({ token: TOKEN, api: "https://api.example.test", web: "https://code.example.test", fetchImpl });
    expect(await g.requiredChecks("example-org/repo", "impl/first-wave")).toEqual(["gate", "review-evidence"]);
    await g.merge("example-org/repo", 7, "b".repeat(40));
    expect(await g.reviewFindings("example-org/repo", 7, "b".repeat(40))).toBe("form_open");
    expect(g.remote("example-org/repo")).toEqual({ url: "https://code.example.test/example-org/repo.git", host: "code.example.test" });
    expect(calls.map((c) => [c.method, new URL(c.url).origin + new URL(c.url).pathname])).toEqual([
      ["GET", "https://api.example.test/repos/example-org/repo/rules/branches/impl/first-wave"],
      ["PUT", "https://api.example.test/repos/example-org/repo/pulls/7/merge"]]);
    expect(calls.every((c) => c.auth === `Bearer ${TOKEN}`)).toBe(true);
    expect(calls[1].body).toEqual({ merge_method: "merge", sha: "b".repeat(40) });
    for (const bad of ["../etc", "example-org/..", "./x", "a/b/c", "a"]) expect(() => g.remote(bad)).toThrow(/bad_repository/);
  });

  it("cyberos runner needs --config; the runner refuses a credential that is not an agent account's", async () => {
    const err: string[] = [];
    expect(await main(["runner"], { stderr: { write: (x: string) => err.push(x) }, stdout: { write: () => true } })).toBe(2);
    await expect(runnerApi({ installation: ORIGIN, credential: "cyos_pat_" + "a".repeat(43) })).rejects.toThrow(/\[runner:no_credential\]/);
  });
});

describe("review round of 292477aa9: isolation from the worktree, the judged head, failures and restarts", () => {
  it("H-1: config and a replace ref that the agent writes in the worktree do not reach the push or the token", async () => {
    const s = await setup();
    const evil = join(s.fx.root, "evil.git");
    execFileSync("git", ["init", "-q", "--bare", evil]);
    await workItem(s.a, s.fx.repo, { files: ORDINARY, summary: "Add b", replaceHead: true, gitConfig: [
      [`url.${evil}.insteadOf`, s.fx.bare], ["http.proxy", "http://127.0.0.1:9"], ["http.sslVerify", "false"],
      ["http.curloptResolve", "code.example.test:443:127.0.0.1"], ["core.hooksPath", join(s.fx.root, "hooks")]] });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_review");
    // the push carried the agent's real commit, not the replacement, to the code host's repository, not the rewritten address
    expect(git(s.fx.bare, "show", "--format=%s", "-s", headOf(s))).toBe("Add b");
    expect(git(evil, "for-each-ref")).toBe("");
    const store = storePath(s.r.config, s.fx.repo);
    const config = git(store, "config", "--list", "--local");
    for (const k of ["insteadof", "proxy", "sslverify", "curloptresolve", "hookspath"]) expect(config.toLowerCase()).not.toContain(k);
    expect(git(store, "for-each-ref", "refs/replace")).toBe("");
  });

  it("H-2: a replace ref of the base in the store does not change the verdict", async () => {
    const s = await setup();
    const store = storePath(s.r.config, s.fx.repo);
    execFileSync("git", ["init", "-q", "--bare", store]);
    // a commit whose sdd/sdd.toml makes app/b.ts an approved text, put in the store as the replacement of the base commit
    const w = join(s.fx.root, "alt");
    execFileSync("git", ["clone", "-q", s.fx.bare, w]);
    writeFileSync(join(w, "sdd/sdd.toml"), `[roles]\nagent_account = "${AGENT_LOGIN}"\n\n[review]\napprovers = ["${APPROVER_LOGIN}"]\n\n[approved]\npaths = ["app/b.ts"]\n`);
    git(w, "commit", "-q", "-am", "alt"); git(w, "push", "-q", store, "HEAD:refs/heads/alt");
    git(store, "replace", git(s.fx.bare, "rev-parse", "refs/heads/main"), git(store, "rev-parse", "refs/heads/alt"));
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_review");   // not dangerous: no waiting_grant
    expect(await requestsOf(s.a)).toEqual([]);
  });

  it("M-2: the merge step writes nothing when the head is not the judged head; M-3: a changed base branch ends the item", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    await runnerTick(s.r);
    const head = headOf(s);
    await sGrants((await requestsOf(s.a))[0].id);
    green(s.h, head, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    const h = s.r.held.get(id)!;
    s.h.log.length = 0;
    const step = await mergeStep({ host: s.h.host, repo: s.fx.repo, pr: 1, cond: h.cond!, head: "0".repeat(40), base: "main",
      agentAccount: s.a.id, mayWrite: s.r.api.mayWrite, raised: s.r.api.raised });
    expect(step.step).toBe("head_moved");
    expect(s.h.log).toEqual(["read-pr"]);
    s.h.st.prs.get(1)!.base = "other";
    expect((await advance(s.r, h)).step).toBe("base_changed");
    expect(s.h.st.merged).toEqual([]);
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:base_changed\] /);
  });

  it("M-4: a spending report that fails ends the agent with runner:spend_unreadable, and nothing is pushed", async () => {
    const s = await setup({ failSpend: true });
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, calls: [0.1] });
    const t = await runnerTick(s.r);
    expect(t.outcome).toMatchObject({ step: "stopped", refusal: "runner:spend_unreadable" });
    expect(s.h.log).not.toContain("push");
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:agent_stopped\] .*runner:spend_unreadable/);
  });

  it("M-5: a failure before the agent ends the item with [runner:failed]; a restarted runner reports the items of the earlier process done", async () => {
    const s = await setup();
    s.h.st.remoteUrl = join(s.fx.root, "missing.git");
    const failed = await workItem(s.a, s.fx.repo, { files: ORDINARY }, "T-EX-01");
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect(await itemOf(failed)).toMatchObject({ state: "done" });
    expect((await itemOf(failed)).progress).toMatch(/^\[runner:failed\] /);
    expect(s.r.held.size).toBe(0);
    s.h.st.remoteUrl = s.fx.bare;
    const held = await workItem(s.a, s.fx.repo, { files: ORDINARY }, "T-EX-02");
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_review");
    // a new process of the same runner: it reports the held item done before it claims
    const again = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, config: s.r.config, env: process.env });
    const next = await workItem(s.a, s.fx.repo, { files: ORDINARY }, "T-EX-03");
    const t = await runnerTick(again);
    expect(await itemOf(held)).toMatchObject({ state: "done" });
    expect((await itemOf(held)).progress).toMatch(/^\[runner:restarted\] /);
    expect(t.claimed?.id).toBe(next);
  });

  it("M-6: while the review form is open, the item ends with review_form_open and auto-merge stays off", async () => {
    const s = await setup();
    s.h.st.findings = "form_open";
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("review_form_open");
    expect(s.h.log).not.toContain("auto-merge");
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:review_form_open\] .*run01-runner-review-form/);
  });

  it("L-1: a repository that the config does not name ends the item; the config keeps the store and the worktrees apart", async () => {
    const s = await setup({ repositories: ["example-org/other"] });
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("no_repository");
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect(s.h.log).not.toContain("push");
    const ok = { installation: ORIGIN, store: "/srv/runner/store", repositories: ["a/b"], worktrees: "/srv/runner/wt", agent: ["x"] };
    expect(checkRunnerConfig(ok)).toEqual(ok);
    expect(() => checkRunnerConfig({ ...ok, worktrees: "/srv/runner/store/wt" })).toThrow(/bad_config/);
    expect(() => checkRunnerConfig({ ...ok, store: "relative" })).toThrow(/bad_config/);
    expect(() => checkRunnerConfig({ ...ok, repositories: ["../x"] })).toThrow(/bad_config/);
  });

  it("H-1: runRunner keeps the two credentials and removes them from the environment that it reads", async () => {
    const a = await newAgent(`Runner agent ${randomUUID().slice(0, 8)}`);
    const dir = mkdtempSync(join(tmpdir(), "cyberos-runner-config-"));
    const configPath = join(dir, "runner.json");
    writeFileSync(configPath, JSON.stringify({ installation: ORIGIN, store: join(dir, "store"), repositories: ["example-org/x"], worktrees: join(dir, "wt"), agent: ["true"] }));
    const env: Record<string, string | undefined> = { PATH: process.env.PATH, [RUNNER_ENV.credential]: a.credential, [RUNNER_ENV.token]: TOKEN };
    await runRunner({ configPath, once: true, env, fetchImpl: installation().fetchImpl, say: () => {} });
    expect(env[RUNNER_ENV.credential]).toBeUndefined();
    expect(env[RUNNER_ENV.token]).toBeUndefined();
  });

  it("L-3: on GitHub Enterprise Server the calls keep the API's base path, and GraphQL is at /api/graphql", async () => {
    const urls: string[] = [];
    const fetchImpl: typeof fetch = async (input) => {
      const u = String(input); urls.push(u);
      if (u.includes("/pulls/7") && !u.endsWith("/merge")) return Response.json({ number: 7, node_id: "N", head: { sha: "c".repeat(40) }, base: { ref: "main" }, state: "open" });
      return Response.json({ data: {} });
    };
    const g = githubHost({ token: TOKEN, api: "https://ghe.example.test/api/v3", web: "https://ghe.example.test", fetchImpl });
    await g.merge("o/r", 7, "c".repeat(40));
    await g.enableAutoMerge("o/r", 7, "c".repeat(40));
    expect(urls).toEqual(["https://ghe.example.test/api/v3/repos/o/r/pulls/7/merge", "https://ghe.example.test/api/v3/repos/o/r/pulls/7",
      "https://ghe.example.test/api/graphql"]);
  });
});

describe("review round of bb06f8cb6: the agent's process group, report ids, delivery failures", () => {
  it("M-1: a child of the agent that keeps standard output open does not keep the runner waiting, and it is killed", async () => {
    const dir = mkdtempSync(join(tmpdir(), "cyberos-agent-group-"));
    const pidFile = join(dir, "pid");
    const line = JSON.stringify({ event: "result", summary: "s" });
    const started = Date.now();
    const ran = await runAgent({ argv: ["/bin/sh", "-c", `(sleep 30 & echo $! > ${pidFile}); echo '${line}'`], cwd: dir, item: {},
      onSpend: async () => null, graceMs: 300 });
    expect(Date.now() - started).toBeLessThan(5000);
    expect(ran).toMatchObject({ code: 0, refusal: null, result: { summary: "s" } });
    const pid = Number(readFileSync(pidFile, "utf8"));
    await new Promise((r) => setTimeout(r, 300));
    expect(() => process.kill(pid, 0)).toThrow();
  });

  it("M-2: a step reported again after another step is a new write (A, B, A gives three reports)", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_review\] /);
    const head = headOf(s);
    s.h.st.findings = { head, high: 0, medium: 0, low: 0 };
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\] /);
    s.h.st.findings = { head, high: 0, medium: 1, low: 0 };
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_review\] /);
  });

  it("M-3: a delivery that fails with an answer 4xx ends the item with deliver_failed; a bad branch name fails before the agent", async () => {
    const s = await setup();
    s.h.st.failOpen = true;
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("deliver_failed");
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:deliver_failed\] .*422/);
    expect(s.r.held.size).toBe(0);
    s.h.st.failOpen = false;
    const bad = await workItem(s.a, s.fx.repo, { files: ORDINARY }, "T..1");
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect(await itemOf(bad)).toMatchObject({ state: "done" });
    expect((await itemOf(bad)).progress).toMatch(/^\[runner:failed\] .*branch name/);
  });

  it("L-1: an agent program that does not start ends the item with the step failed", async () => {
    const s = await setup();
    s.r.config.agent = [join(s.fx.root, "no-such-agent")];
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:failed\] .*agent_not_started/);
  });

  it("L-2: a folder whose name starts with two dots is inside; L-3: git gets no variable whose name starts with GIT_", () => {
    const ok = { installation: ORIGIN, store: "/srv/w", repositories: ["a/b"], worktrees: "/srv/wt", agent: ["x"] };
    expect(() => checkRunnerConfig({ ...ok, worktrees: "/srv/w/..s" })).toThrow(/bad_config/);
    expect(checkRunnerConfig({ ...ok, worktrees: "/srv/w..s" })).toMatchObject({ worktrees: "/srv/w..s" });
    const env = gitEnv({ PATH: "/bin", GIT_DIR: "/x", GIT_CONFIG_PARAMETERS: "'a.b'='c'", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "k",
      GIT_SSH_COMMAND: "x", git_ssl_no_verify: "1", CYBEROS_CODE_HOST_TOKEN: TOKEN });
    expect(Object.keys(env).filter((k) => k.toUpperCase().startsWith("GIT_")).sort()).toEqual(Object.keys(GIT_SAFE_ENV).sort());
    expect(env).toMatchObject({ PATH: "/bin", CYBEROS_CODE_HOST_TOKEN: TOKEN, GIT_NO_REPLACE_OBJECTS: "1" });
  });
});

describe("review round of 9cdf79152: transient delivery failures, merge-step errors", () => {
  it("M-1: a push that fails once is tried again on the next tick, and the work is delivered", async () => {
    const s = await setup({ failPushes: 1 });
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, summary: "Add b" });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect(s.r.held.has(id)).toBe(true);
    expect(existsSync(join(s.fx.worktrees, id))).toBe(true);
    await runnerTick(s.r);
    expect(s.h.log).toEqual(expect.arrayContaining(["push", "open"]));
    expect(git(s.fx.bare, "show", "--format=%s", "-s", headOf(s))).toBe("Add b");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_review\] /);
  });

  it("M-1: an answer 429 is tried again; a 403 of a rate limit is transient; a 422 is not", async () => {
    const s = await setup();
    s.h.st.openFailures = [429];
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_review\] /);
    expect(rateLimited(403, "0", "")).toBe(true);
    expect(rateLimited(403, "12", "API rate limit exceeded for installation")).toBe(true);
    expect(rateLimited(403, "12", "Resource not accessible by integration")).toBe(false);
    expect(rateLimited(422, "0", "")).toBe(false);
  });

  it("L-1: an answer 4xx of the merge step after the pull request exists is not a delivery failure", async () => {
    const s = await setup();
    s.h.st.findingsFailures = [404];
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect((await itemOf(id)).state).not.toBe("done");
    expect((await itemOf(id)).progress ?? "").not.toMatch(/deliver_failed/);
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_review\] /);
  });
});
