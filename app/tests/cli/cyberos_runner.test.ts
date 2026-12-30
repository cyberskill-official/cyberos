// T-RUN01-03 deciding evidence, the reference runner (plan §6 row RUN-01, the runner part; spec SPEC v0.23 §31 REQ-RUN-01 to
// REQ-RUN-08, AC-RUN-01; SPEC v0.28 REQ-MERGE-01, REQ-MERGE-03, REQ-INB-02, AC-INB-01; ADR-019 points 4 to 6; plan section 31
// items 7 and 8; DEC-456, DEC-459). `cyberos runner` drives a test double in place of the coding agent, on a fixture repository
// (a local bare repository in place of the code host's), with a test double for the code host and the real API over PGlite. It
// claims a work item, works in its own worktree, reports spending before and after each model call, pushes its branch with its
// own token, opens a pull request, submits evidence, raises a request where it must stop, and reads its stop switch before each
// push, merge or write. The merge rule: auto-merge only at zero review findings; the auto-merge read-back before each push; a
// dangerous pull request waits for S's grant of the runner's own dangerous_merge request and for the approval read-back; after a
// push the runner raises a new request, which makes each earlier pending one of its own agent account stale; the runner uses only
// its own agent account's requests; the stop switch before a merge; push and open only where a condition of REQ-RUN-01 is false.
// Revision v0.31 (DEC-522 to DEC-526, DEC-528): the start probe of the isolation (R1), the review session and its comment (R2), the
// spending request at a cap (R3), the runner's own signed commits from the worktree's files and the [roles] god check (R4), the
// signed merge of a moved base (R5) and the project of the evidence's package (R7). No test calls a real code host or the network.
// Security-sensitive (key handling and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { execFileSync, spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, symlinkSync, truncateSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { testDir } from "../support/test_dir";
import { boot, as, ctx, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
import { teamFixtures, rid } from "../team-fixtures";
import { credentialDigest, newCredential } from "@/domain/identities";
import { pathMatches } from "@/domain/modules";
import { REQUEST_STATES, STALE_CODES, WORK_ITEM_HEARTBEAT_SECONDS, WORK_ITEM_STATES } from "@/domain/agents";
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
import { POST as declineRoute } from "@/app/api/v1/requests/[requestId]/decline/route";
import { GET as requestRoute } from "@/app/api/v1/requests/[requestId]/route";
import { POST as withdrawalRoute } from "@/app/api/v1/requests/[requestId]/withdrawal/route";
import { GET as packageRoute } from "@/app/api/v1/packages/[packageId]/route";
import { AGENT_ENV_REMOVED, AGENT_REQUEST_ENDS, agentProgress, CREDENTIAL_HELPER, DELIVER_TRIES, HEARTBEAT_MS, HELD_STATES, newReadOnlyFile, RUNNER_ENV, RunnerError, advance, codeText, branchName, capRequest, checkRunnerConfig, newRunner, runAgent, runRunner,
  reportIdKey, REVIEW_DIFF_MAX, reviewRoot, runnerApi, runnerTick, startRunner, storePath, type Runner, type RunnerConfig } from "../../cli/runner.mjs";
import { approvalAt, approvalCovers, autoMergeOn, CHECK_FAILED_DANGEROUS_TEXT, execFile, failedDangerousCheck, REQUEST_NOT_APPROVABLE_NOW, REQUEST_STATE, failedRequiredCheck, gitEnv, GIT_SAFE_ENV, gitSafe, grantCovers, kitJudge, latestReview, MERGE_STEPS, mergeStep, reviewLine, REVIEW_CHECK, GATE_CHECK,
  type CheckRun, type CodeHost, type CommitStatus, type IssueComment, type Review, type Run } from "../../cli/runner_merge.mjs";
import { checkKillAll, dotGit, exportTree, godList, KILL_CHECK_MARK, mergeTree, SEPARATE_CHECK_MARK, listsLogin, probeIsolation, PROBE_RESULTS, refused, REVIEW_LIMITS, SNAPSHOT_FILE_MAX } from "../../cli/runner_isolation.mjs";
import { CodeHostError, githubHost, rateLimited } from "../../cli/runner_github.mjs";
import { main } from "../../cli/cyberos.mjs";
import { workItemWordsOf } from "@/app/runners/words";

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
let project: string; let profile: string; let approverId: string;

// ---------- the installation: the real routes over PGlite, signed in by the bearer only ----------
type Handler = (req: Request, c: { params: Promise<Record<string, string>> }) => Promise<Response>;
const ROUTES: Array<[string, string, Handler]> = [
  ["GET", "/api/v1/runners", listRunners as unknown as Handler], ["POST", "/api/v1/runners/me/claim", claimRoute as unknown as Handler],
  ["POST", "/api/v1/runners/me/heartbeat", heartbeatRoute as unknown as Handler], ["POST", "/api/v1/runners/me/spend", spendRoute as unknown as Handler],
  ["GET", "/api/v1/work-items", workItemsRoute as unknown as Handler], ["GET", "/api/v1/work-items/[workItemId]", workItemRoute as unknown as Handler], ["POST", "/api/v1/work-items/[workItemId]/report", reportRoute as unknown as Handler],
  ["GET", "/api/v1/requests", requestsList as unknown as Handler], ["POST", "/api/v1/requests", raiseRoute as unknown as Handler],
  ["GET", "/api/v1/requests/[requestId]", requestRoute as unknown as Handler], ["POST", "/api/v1/requests/[requestId]/withdrawal", withdrawalRoute as unknown as Handler],
  ["GET", "/api/v1/packages/[packageId]", packageRoute as unknown as Handler],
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
  replaceHead?: boolean; gitConfig?: string[][]; links?: Record<string, string>; after?: Record<string, string>; hardlinks?: Record<string, string>;
  modes?: Record<string, number>; daemonPid?: string; gitFile?: string; replaceWorktree?: string; renameWorktree?: boolean; progress?: string; removes?: string[]; repeats?: Record<string, [string, number]>;
  statusTo?: string };
const workItem = async (a: Agent, repo: string, plan: Plan, task = "T-EX-01") =>
  (await rpc("create_work_item", [project, a.id, repo, "main", task, JSON.stringify(plan), false, U.stephen, rid()])).work_item.id as string;
/** A package of `projectId`, made by its approver `by` (R7: the runner reads its project before it submits evidence). */
const packageIn = async (projectId: string, by = approverId) => (await rpc("create_package", [projectId, `Package ${randomUUID().slice(0, 8)}`, by, rid()])).package_id as string;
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
  const root = testDir("cyberos-runner-");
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
/** The answer of a test double to the separation check's programs (checkSeparateUsers), or null for another program: the
 *  markers' paths, then no marker read and an empty home folder, then the clean-up. */
function separateFake(args: string[]): { code: number; stdout: string; stderr: string } | null {
  if (!args.includes(SEPARATE_CHECK_MARK)) return null;
  const script = args[args.indexOf("-e") + 1] ?? "";
  if (script.includes("randomUUID")) return { code: 0, stdout: JSON.stringify(["/nowhere/home/.m", "/nowhere/tmp/.m"]) + "\n", stderr: "" };
  if (script.includes("readable")) return { code: 0, stdout: JSON.stringify({ readable: [], homeEmpty: true }) + "\n", stderr: "" };
  return { code: 0, stdout: "", stderr: "" };
}
/** S's own commit on the base branch (the base moves). `files` replaces files of the base. */
function moveBase(fx: Fixture, files: Record<string, string> = {}) {
  const w = join(fx.root, `base-${randomUUID().slice(0, 6)}`);
  execFileSync("git", ["clone", "-q", fx.bare, w]);
  writeFileSync(join(w, "app/base.ts"), `export const t = "${randomUUID()}";\n`);
  for (const [p, c] of Object.entries(files)) { mkdirSync(dirname(join(w, p)), { recursive: true }); writeFileSync(join(w, p), c); }
  git(w, "add", "-A"); git(w, "commit", "-q", "-m", "base moves"); git(w, "push", "-q", fx.bare, "main");
}

type Pr = { number: number; branch: string; base: string; state: string; merged: boolean; autoMerge: boolean; author: string; autoMergeBy?: string | null };
/** The code host: an object with the methods of githubHost, over the fixture's bare repository. `log` keeps the order of the
 *  calls that the tests check (each push is logged by the git wrapper). */
function codeHost(fx: Fixture) {
  const log: string[] = [];
  const st = { login: AGENT_LOGIN, required: [GATE_CHECK, REVIEW_CHECK], prs: new Map<number, Pr>(), next: 1, comments: [] as IssueComment[],
    reviews: [] as Review[], checks: new Map<string, CheckRun[]>(), statuses: new Map<string, CommitStatus[]>(), runs: [] as { id: number; started_at: string; base_sha?: string | null }[],
    tipAt: "2000-01-01T00:00:00Z", merged: [] as string[], autoMerged: [] as string[], remoteUrl: fx.bare,
    failOpen: false, openFailures: [] as number[], commentFailures: [] as number[], postFailures: [] as number[], files: new Map<string, string | null | Error>(), extraRepos: [] as string[] };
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
    issueComments: async () => {
      const failure = st.commentFailures.shift();
      if (failure) throw new CodeHostError("refused", `GET comments answered HTTP ${failure}`, failure);
      return st.comments.map((c) => ({ ...c }));
    },
    postComment: async (_repo, _n, body) => {
      const failure = st.postFailures.shift();
      if (failure) throw new CodeHostError("refused", `POST comment answered HTTP ${failure}`, failure, true);
      log.push("comment"); const at = new Date().toISOString();
      st.comments.push({ login: st.login, body, created_at: at, updated_at: at });
    },
    disableAutoMerge: async (_repo, n) => { log.push("auto-merge-off"); Object.assign(st.prs.get(n)!, { autoMerge: false, autoMergeBy: null }); },
    reviews: async () => st.reviews,
    checks: async (_repo, sha) => st.checks.get(sha) ?? [],
    statuses: async (_repo, sha) => st.statuses.get(sha) ?? [],
    enableAutoMerge: async (_repo, n, head) => { log.push("auto-merge"); Object.assign(st.prs.get(n)!, { autoMerge: true, autoMergeBy: st.login }); st.autoMerged.push(head); },
    merge: async (_repo, n, head) => { log.push("merge"); const p = st.prs.get(n)!; p.merged = true; p.state = "closed"; st.merged.push(head); },
    reviewRuns: async () => st.runs,
    branchTip: async (_repo, b) => ({ sha: headOf(b), at: st.tipAt }),
    listRepositories: async () => st.extraRepos.map((repo) => ({ repo, defaultBranch: "main" })),
    repository: async (repo) => ({ repo, defaultBranch: "main" }),
    fileAt: async (repo, _ref, path) => {
      const f = st.files.get(repo);
      if (f instanceof Error) throw f;
      if (f !== undefined) return f;
      return git(fx.bare, "show", `main:${path}`);
    },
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
import { execFileSync, spawn } from "node:child_process";
import { chmodSync, linkSync, mkdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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
for (const p of plan.removes ?? []) rmSync(p);
const files = [...Object.entries(plan.files ?? {}), ...Object.entries(plan.repeats ?? {}).map(([p, [c, n]]) => [p, c.repeat(n)])];
for (const [p, c] of files) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, c); }
if (files.length) {
  execFileSync("git", ["add", "-A"]);
  execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "user.name=Agent", "-c", "user.email=agent@example.org", "commit", "-q", "-m", plan.summary ?? "work"]);
}
// a hostile agent: config of the worktree's repository, and a replace ref of its head commit by its parent
for (const [k, v] of plan.gitConfig ?? []) execFileSync("git", ["config", k, v]);
if (plan.replaceHead) execFileSync("git", ["replace", "-f", "HEAD", "HEAD~1"]);
say({ event: "progress", text: "[agent] the work is committed" });
if (plan.progress) say({ event: "progress", text: plan.progress });
for (const [p, t] of Object.entries(plan.links ?? {})) symlinkSync(t, p);
for (const [p, t] of Object.entries(plan.hardlinks ?? {})) linkSync(t, p);
for (const [p, m] of Object.entries(plan.modes ?? {})) chmodSync(p, m);
// a hostile agent: a process that leaves the agent's process group and keeps running
if (plan.daemonPid) { const d = spawn("sleep", ["30"], { detached: true, stdio: "ignore" }); d.unref(); writeFileSync(plan.daemonPid, String(d.pid)); }
// a hostile agent: the worktree's own .git becomes a gitdir file that names another repository
if (plan.gitFile) { rmSync(".git", { recursive: true, force: true }); writeFileSync(".git", "gitdir: " + plan.gitFile + "\\n"); }
for (const [p, c] of Object.entries(plan.after ?? {})) { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, c); }
// a hostile agent: the worktree folder becomes a link to another folder (guide review H-1)
if (plan.replaceWorktree) { const wt = process.cwd(); process.chdir(".."); renameSync(wt, wt + ".old"); symlinkSync(plan.replaceWorktree, wt); }
// a hostile agent: another real folder in place of the worktree (dev and inode differ)
if (plan.renameWorktree) { const wt = process.cwd(); process.chdir(".."); renameSync(wt, wt + ".old"); mkdirSync(wt); writeFileSync(wt + "/x.ts", "x"); }
// what the agent's own git says about its worktree
if (plan.statusTo) writeFileSync(plan.statusTo, execFileSync("git", ["status", "--porcelain"]));
const secrets = ${JSON.stringify(["CYBEROS_AGENT_CREDENTIAL", "CYBEROS_CODE_HOST_TOKEN", "GH_TOKEN", "GITHUB_TOKEN", "CYBEROS_RUNNER_GIT_HOST",
  "SSH_AUTH_SOCK", "EXAMPLE_API_KEY"])}.filter((k) => k in process.env);
say({ event: "result", summary: plan.summary ?? "work", evidence: plan.evidence, request: plan.request, secrets });
process.exit(plan.exit ?? 0);
`;
let agentScript: string;

// ---------- the review session's test double (R2) ----------
// It reads its first line {review}, and its answer from the file that its argument names: {high, medium, low, calls?, sha256?}, {exit: n}
// or {none: true} (no result line). It gives the SHA-256 of the diff_file that it reads; sha256 takes its place, and null gives none. It writes the files that it sees into `seen` of that file's folder.
const REVIEW_JS = `
import { createHash } from "node:crypto";
import { createInterface } from "node:readline";
import { appendFileSync, existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
const lines = createInterface({ input: process.stdin })[Symbol.asyncIterator]();
const next = async () => JSON.parse((await lines.next()).value);
const say = (o) => process.stdout.write(JSON.stringify(o) + "\\n");
const { review } = await next();
const file = process.argv[2];
const a = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { high: 0, medium: 0, low: 0 };
writeFileSync(join(dirname(file), "seen.json"), JSON.stringify({ head: review.head, base: review.base, hasDiff: review.diff.length > 0,
  files: existsSync("app/a.ts"), secrets: Object.keys(process.env).filter((k) => /TOKEN|CREDENTIAL|API_KEY|SSH_AUTH_SOCK/.test(k)),
  home: process.env.HOME, homeEmpty: readdirSync(process.env.HOME).length === 0, wrapped: process.env.REVIEW_WRAPPED ?? null,
  cwd: process.cwd(), cwdMode: statSync(".").mode & 0o777 }));
// the whole first line, and each entry of the folder: its kind, its mode and its bytes
const tree = {};
const walk = (d) => { for (const n of readdirSync(d || ".")) {
  const p = d ? d + "/" + n : n, st = lstatSync(p);
  if (st.isDirectory()) { tree[p] = { kind: "folder", mode: st.mode & 0o777 }; walk(p); }
  else if (st.isSymbolicLink()) tree[p] = { kind: "link", target: readlinkSync(p) };
  else tree[p] = { kind: "file", mode: st.mode & 0o777, base64: st.size < 4096 ? readFileSync(p).toString("base64") : null };
} };
walk("");
// the whole diff, as the review session can read it: its mode, its bytes, and if it is in the folder
const whole = review.diff_file ? { mode: statSync(review.diff_file).mode & 0o777, base64: readFileSync(review.diff_file).toString("base64"),
  inFolder: review.diff_file.startsWith(process.cwd() + "/") } : null;
writeFileSync(join(dirname(file), "review.json"), JSON.stringify({ review, tree, whole }));
appendFileSync(join(dirname(file), "runs.txt"), "1");
if (a.sleepMs) await new Promise((res) => setTimeout(res, a.sleepMs));
for (const usd of a.calls ?? []) {
  say({ event: "model_call", phase: "before", usd: 0 }); if (!(await next()).ok) process.exit(3);
  say({ event: "model_call", phase: "after", usd }); if (!(await next()).ok) process.exit(3);
}
if (a.exit !== undefined) process.exit(a.exit);
if (!a.none) say({ event: "result", review: { high: a.high, medium: a.medium, low: a.low,
  diff_sha256: "sha256" in a ? a.sha256 ?? undefined : createHash("sha256").update(readFileSync(review.diff_file)).digest("hex") }, summary: "The review session's findings." });
process.exit(0);
`;
let reviewScript: string; let signingKey: string; let signingPub: string;
const SIGNER_EMAIL = "runner-bot@example.test";

type Setup = { a: Agent; fx: Fixture; h: ReturnType<typeof codeHost>; r: Runner; inst: ReturnType<typeof installation>; runs: { cmd: string; args: string[]; env?: Record<string, string | undefined> }[];
  reviewFile: string; answer: (a: Record<string, unknown>) => void };
/** The review wrapper of the tests: it writes the HOME that it got from the runner to home-in.txt, and runs the review double
 *  with a new empty home folder that it makes itself (M-1 of the review of d303ee0b6). */
const reviewWrapperOf = (reviewFile: string) => ["/bin/sh", "-c",
  `printf %s "\${HOME-none}" > "${join(reviewFile, "..", "home-in.txt")}"; HOME="$(mktemp -d)" REVIEW_WRAPPED=1 exec "$@"`, "review-wrapper"];
/** The runner's config for a fixture: the wrapper /usr/bin/env runs the doubles as the same OS user (the start probe refuses it,
 *  so the tests that tick call newRunner, not runRunner). */
const configOf = (fx: Fixture, repositories: string[], reviewFile: string): RunnerConfig => ({ installation: ORIGIN, store: fx.store, repositories,
  worktrees: fx.worktrees, agent: [process.execPath, agentScript], review: [process.execPath, reviewScript, reviewFile],
  isolation: { wrapper: ["/usr/bin/env"], reviewWrapper: reviewWrapperOf(reviewFile), killAll: ["/usr/bin/true"], node: process.execPath },
  signing: { key: signingKey, name: AGENT_LOGIN, email: SIGNER_EMAIL } });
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
  const env = { ...process.env, [RUNNER_ENV.credential]: a.credential, [RUNNER_ENV.token]: TOKEN, GH_TOKEN: "test-gh-0000", GITHUB_TOKEN: "test-gh-0000",
    SSH_AUTH_SOCK: "/nonexistent/agent.sock", EXAMPLE_API_KEY: "test-key-0000" };
  const reviewFile = join(testDir("cyberos-review-"), "answer.json");
  const r = newRunner({ api, host: h.host, token: TOKEN, run, env, config: configOf(fx, o.repositories ?? [fx.repo], reviewFile) });
  return { a, fx, h, r, inst, runs, reviewFile, answer: (x) => writeFileSync(reviewFile, JSON.stringify(x)) };
}
const headOf = (s: Setup, branch = "runner/t-ex-01") => git(s.fx.bare, "rev-parse", `refs/heads/${branch}`);
const DANGEROUS = { ".github/workflows/x.yml": "name: x\n" };
const ORDINARY = { "app/b.ts": "export const b = 2;\n" };

beforeAll(async () => {
  await boot();
  const approver = await f.person("Runner approver");
  approverId = approver;
  ({ project } = await f.project(approver, []));
  profile = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, enabled, tier) values ($1, 'ollama', 'local', 'm', true, 'T1') returning id`, [`runner-${randomUUID()}`]))[0].id;
  await q(`update org_policy set cap_usd = 100000 where id = 1`);
  const dir = testDir("cyberos-agent-");
  agentScript = join(dir, "agent.mjs");
  writeFileSync(agentScript, AGENT_JS);
  reviewScript = join(dir, "review.mjs");
  writeFileSync(reviewScript, REVIEW_JS);
  // the runner's own signing key: a test key with no passphrase, made for this run only (synthetic, LSN-029)
  signingKey = join(dir, "runner_signing");
  execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", SIGNER_EMAIL, "-f", signingKey]);
  signingPub = readFileSync(`${signingKey}.pub`, "utf8").trim();
}, 120_000);

describe("the runner contract (AC-RUN-01): claim, worktree, spending, push, pull request, evidence", () => {
  it("claims a work item, works in its own worktree, reports spending before and after each model call, pushes with its own token and opens a pull request", async () => {
    const s = await setup();
    const pkg = await packageIn(project);
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, calls: [0.25, 0.5], summary: "Add b", evidence: { packageId: pkg, delivery: { note: "the evidence" } } });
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
    expect(s.inst.deliveries).toEqual([{ packageId: pkg, body: { note: "the evidence", requestId: expect.any(String) } }]);
    // the runner read the package's project before it pushed (R7)
    const read = s.inst.seen.findIndex((x) => x.method === "GET" && x.path === `/api/v1/packages/${pkg}`);
    expect(read).toBeGreaterThanOrEqual(0);
    // the review session reviewed the head, and the runner posted its comment; the records check has not run yet
    expect(s.h.st.comments.map((c) => c.body.split("\n")[0])).toEqual([reviewLine(headOf(s), { high: 0, medium: 0, low: 0 })]);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\] /);
  });

  it("holds its two credentials apart: the coding agent never gets them, and the token is never on a command line", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    const t = await runnerTick(s.r);
    expect(t.outcome?.step).toBe("waiting_checks");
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
    expect(t.outcome).toMatchObject({ step: "may_not_write", refusal: "agent:runner_stopped" });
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
    expect(t.outcome).toMatchObject({ step: "may_not_write", refusal: "agent:runner_stopped" });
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
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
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
    // a review of the head with one low finding: the item ends, and auto-merge stays off
    const f1 = await setup();
    f1.answer({ high: 0, medium: 0, low: 1 });
    const low = await workItem(f1.a, f1.fx.repo, { files: ORDINARY });
    expect((await runnerTick(f1.r)).outcome?.step).toBe("review_findings");
    expect(f1.h.st.comments.map((c) => c.body.split("\n")[0])).toEqual([reviewLine(headOf(f1), { high: 0, medium: 0, low: 1 })]);
    expect(f1.h.log).not.toContain("auto-merge");
    expect(await itemOf(low)).toMatchObject({ state: "done" });
    expect((await itemOf(low)).progress).toMatch(/^\[runner:review_findings\] /);
    // a clean review: the runner waits for the records check, and turns on auto-merge when it passes
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    const head = headOf(s);
    expect(s.h.log).not.toContain("auto-merge");
    s.h.st.checks.set(head, [{ name: "records", conclusion: "failure" }]);
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:records_failed\] /);
    s.h.st.checks.set(head, [{ name: "records", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.autoMerged).toEqual([head]);
    // the item stays held while auto-merge is on (review M-4 of 968eaa480); it ends when the pull request is merged
    expect(await itemOf(id)).toMatchObject({ state: "working" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:auto_merge_on\] /);
    expect(s.r.held.has(id)).toBe(true);
    Object.assign(s.h.st.prs.get(1)!, { merged: true, state: "closed" });
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:merged\] /);
    expect(s.r.held.has(id)).toBe(false);
    expect(s.h.st.comments.length).toBe(1);   // one review session for the head
    expect(await requestsOf(s.a)).toEqual([]);   // no dangerous_merge request for an ordinary pull request
  });

  it("reads the auto-merge state back before each push, and pushes only when auto-merge is off", async () => {
    const s = await setup();
    const first = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    await rpc("stop_work_item", [first, U.stephen, rid()]);   // S stops the first item, so the runner takes the next one
    // the runner lets the first item go at the next tick (auto-merge is off, so it writes nothing: revision v0.33, DEC-533);
    // then a person turns auto-merge on by hand
    await runnerTick(s.r);
    expect(s.r.held.size).toBe(0);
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

  it("R5: when the base moved after the last review evidence run, it merges the base tip by a signed merge commit and reruns nothing", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    await runnerTick(s.r);
    const head = headOf(s);
    await sGrants((await requestsOf(s.a))[0].id);
    green(s.h, head, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    const oldBase = git(s.fx.bare, "rev-parse", "refs/heads/main");
    s.h.st.runs = [{ id: 81, started_at: "2030-01-01T00:00:00Z", base_sha: oldBase }];
    moveBase(s.fx);   // the run used the old base commit, though it started after the new tip's commit time
    const newBase = git(s.fx.bare, "rev-parse", "refs/heads/main");
    expect((await runnerTick(s.r)).claimed).toBeNull();
    const merged = headOf(s);
    expect(merged).not.toBe(head);
    expect(git(s.fx.bare, "log", "-1", "--format=%P", merged)).toBe(`${head} ${newBase}`);
    expect(git(s.fx.bare, "log", "-1", "--format=%cn", merged)).toBe(AGENT_LOGIN);
    expect(s.h.st.merged).toEqual([]);
    const held = [...s.r.held.values()][0];
    expect(held.last).toMatchObject({ step: "base_updated" });
    // the new head needs all again: a new review session, and a new dangerous_merge request that makes the earlier one stale
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).map((x) => [x.subject.head_sha, x.state])).toEqual([[head, "granted"], [merged, "pending"]]);
    expect(s.h.st.comments.map((c) => c.body.split("\n")[0])).toEqual([reviewLine(head, { high: 0, medium: 0, low: 0 }), reviewLine(merged, { high: 0, medium: 0, low: 0 })]);
    expect(s.h.log).not.toContain("merge");
    await sGrants((await requestsOf(s.a))[1].id);
    green(s.h, merged, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: merged }];
    await runnerTick(s.r);
    expect(s.h.st.merged).toEqual([merged]);
  });

  it("R5: a moved base that does not merge without a conflict ends the item with base_conflict, and nothing is pushed", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: { ...DANGEROUS, "app/a.ts": "export const a = 2;\n" } });
    await runnerTick(s.r);
    const head = headOf(s);
    await sGrants((await requestsOf(s.a))[0].id);
    green(s.h, head, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    moveBase(s.fx, { "app/a.ts": "export const a = 3;\n" });
    s.h.log.length = 0;
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("push");
    expect(headOf(s)).toBe(head);
    expect(await itemOf(id)).toMatchObject({ state: "stopped" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:base_conflict\] /);
  });

  it("judges again when the base moved: a pull request that became dangerous gets its dangerous_merge request and waits for S", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    const head = headOf(s);
    // the base tip makes app/b.ts an approved text, so the same change is dangerous now
    moveBase(s.fx, { "sdd/sdd.toml": `[roles]\nagent_account = "${AGENT_LOGIN}"\n\n[review]\napprovers = ["${APPROVER_LOGIN}"]\n\n[approved]\npaths = ["app/b.ts"]\n` });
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
      mayWrite: s.r.api.mayWrite, raised: s.r.api.raised, review: async () => ({}), update: async () => ({ step: "base_updated" }) });
    expect(step).toMatchObject({ step: "may_not_write", refusal: "agent:runner_stopped" });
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
    s.h.st.login = "someone-else";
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

  it("githubHost calls only the API's origin with the token, reads the required checks, merges with the head's sha, and reads and posts issue comments", async () => {
    const calls: { method: string; url: string; auth: string | null; body: unknown }[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const req = new Request(input as string, init);
      calls.push({ method: req.method, url: req.url, auth: req.headers.get("authorization"), body: req.method === "GET" ? null : await req.clone().json().catch(() => null) });
      expect(init?.redirect).toBe("error");
      if (req.url.includes("/rules/branches/")) return Response.json([{ type: "required_status_checks", parameters: { required_status_checks: [{ context: "gate" }, { context: "review-evidence" }] } }, { type: "pull_request" }]);
      if (req.url.endsWith("/merge")) return Response.json({ merged: true });
      if (req.url.includes("/issues/7/comments") && req.method === "GET") return Response.json([{ id: 1, user: { login: AGENT_LOGIN }, body: "b", created_at: "t", updated_at: "t" }]);
      if (req.url.includes("/contents/")) return req.url.includes("missing") ? new Response("{}", { status: 404 }) : Response.json({ type: "file", encoding: "base64", content: Buffer.from("[roles]\n").toString("base64") });
      return Response.json({});
    };
    const g = githubHost({ token: TOKEN, api: "https://api.example.test", web: "https://code.example.test", fetchImpl });
    expect(await g.requiredChecks("example-org/repo", "impl/first-wave")).toEqual(["gate", "review-evidence"]);
    await g.merge("example-org/repo", 7, "b".repeat(40));
    expect(await g.issueComments("example-org/repo", 7)).toEqual([{ id: 1, login: AGENT_LOGIN, body: "b", created_at: "t", updated_at: "t" }]);
    await g.postComment("example-org/repo", 7, "Independent agent review");
    expect(await g.fileAt("example-org/repo", "main", "sdd/sdd.toml")).toBe("[roles]\n");
    expect(await g.fileAt("example-org/repo", "main", "missing/sdd.toml")).toBeNull();
    await expect(g.listRepositories()).rejects.toThrow(/not a list/);   // an answer that is not a list fails closed
    expect(g.remote("example-org/repo")).toEqual({ url: "https://code.example.test/example-org/repo.git", host: "code.example.test" });
    expect(calls.map((c) => [c.method, new URL(c.url).origin + new URL(c.url).pathname])).toEqual([
      ["GET", "https://api.example.test/repos/example-org/repo/rules/branches/impl/first-wave"],
      ["PUT", "https://api.example.test/repos/example-org/repo/pulls/7/merge"],
      ["GET", "https://api.example.test/repos/example-org/repo/issues/7/comments"],
      ["POST", "https://api.example.test/repos/example-org/repo/issues/7/comments"],
      ["GET", "https://api.example.test/repos/example-org/repo/contents/sdd/sdd.toml"],
      ["GET", "https://api.example.test/repos/example-org/repo/contents/missing/sdd.toml"],
      ["GET", "https://api.example.test/user/repos"]]);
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
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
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
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");   // not dangerous: no waiting_grant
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
      agentAccount: s.a.id, mayWrite: s.r.api.mayWrite, raised: s.r.api.raised, review: async () => ({}), update: async () => ({ step: "base_updated" }) });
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
    expect(t.outcome).toMatchObject({ step: "may_not_write", refusal: "runner:spend_unreadable" });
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
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    // a new process of the same runner: it reports the held item done before it claims
    const again = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, config: s.r.config, env: process.env });
    const next = await workItem(s.a, s.fx.repo, { files: ORDINARY }, "T-EX-03");
    const t = await runnerTick(again);
    expect(await itemOf(held)).toMatchObject({ state: "done" });
    expect((await itemOf(held)).progress).toMatch(/^\[runner:restarted\] /);
    expect(t.claimed?.id).toBe(next);
  });

  it("R2: a review session that fails, or gives no result, ends the item with review_failed; no comment is posted and auto-merge stays off", async () => {
    for (const answer of [{ exit: 1 }, { none: true }]) {
      const s = await setup();
      s.answer(answer);
      const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
      expect((await runnerTick(s.r)).outcome?.step).toBe("review_failed");
      expect(s.h.st.comments).toEqual([]);
      expect(s.h.log).not.toContain("auto-merge");
      expect(await itemOf(id)).toMatchObject({ state: "done" });
    }
  });

  it("R2: the review session gets the head's files and its diff, no credential, and its spending is reported", async () => {
    const s = await setup();
    s.answer({ high: 0, medium: 0, low: 0, calls: [0.125] });
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    const seen = JSON.parse(readFileSync(join(s.reviewFile, "..", "seen.json"), "utf8"));
    expect(seen).toMatchObject({ head: headOf(s), base: git(s.fx.bare, "rev-parse", "refs/heads/main"), hasDiff: true, files: true, secrets: [],
      wrapped: "1", homeEmpty: true, cwdMode: 0o755 });   // the review wrapper, a new empty home folder, files that no other user can write
    expect(seen.home).not.toBe(process.env.HOME);
    expect(readFileSync(join(s.reviewFile, "..", "home-in.txt"), "utf8")).toBe("none");   // the runner gave the session no HOME
    // the session's folder is in the runner's review folder (mode 0711), outside the worktrees
    expect(realpathSync(dirname(seen.cwd))).toBe(realpathSync(reviewRoot(s.r.config)));
    expect(statSync(reviewRoot(s.r.config)).mode & 0o777).toBe(0o711);
    expect(existsSync(seen.cwd)).toBe(false);   // the runner deleted it after the session
    const spent = await q<{ usd: string }>(`select usd from runner_spend where runner_id = $1 order by at`, [s.a.runner]);
    expect(spent.map((x) => Number(x.usd))).toEqual([0, 0.125]);
  });

  it("R2: only the latest comment of the form by the runner's own login, unedited, on the full head SHA, with 0/0/0 counts", () => {
    const head = "a".repeat(40), at = "2030-01-01T00:00:00Z";
    const c = (body: string, login = AGENT_LOGIN, updated = at): IssueComment => ({ login, body, created_at: at, updated_at: updated });
    const clean = reviewLine(head, { high: 0, medium: 0, low: 0 });
    expect(latestReview([c(clean)], AGENT_LOGIN)).toEqual({ head, high: 0, medium: 0, low: 0 });
    expect(latestReview([c(clean)], "RUNNER-BOT")).toEqual({ head, high: 0, medium: 0, low: 0 });   // the login casefolded
    expect(latestReview([c(clean, "someone-else")], AGENT_LOGIN)).toBeNull();   // another account
    expect(latestReview([c(`Independent agent review (not human) - head ${head.slice(0, 12)}: 0 high, 0 medium, 0 low`)], AGENT_LOGIN)).toBeNull();   // a short SHA
    expect(latestReview([c(`Agent review - head ${head}: 0 high, 0 medium, 0 low`)], AGENT_LOGIN)).toBeNull();   // another form
    expect(latestReview([c(`${clean} and more`)], AGENT_LOGIN)).toBeNull();
    expect(latestReview([c(clean), c(reviewLine(head, { high: 0, medium: 1, low: 0 }))], AGENT_LOGIN)).toMatchObject({ medium: 1 });   // a later comment with findings
    expect(latestReview([c(clean, AGENT_LOGIN, "2030-01-02T00:00:00Z")], AGENT_LOGIN)).toBeNull();   // edited
    expect(latestReview([c(clean), c("a note", AGENT_LOGIN, "2030-01-02T00:00:00Z")], AGENT_LOGIN)).toBeNull();   // a later edited comment
    expect(latestReview([c(clean), c("a note")], AGENT_LOGIN)).toEqual({ head, high: 0, medium: 0, low: 0 });
  });

  it("L-1: a repository that the config does not name ends the item; the config keeps the store and the worktrees apart", async () => {
    const s = await setup({ repositories: ["example-org/other"] });
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("no_repository");
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect(s.h.log).not.toContain("push");
    const ok = { installation: ORIGIN, store: "/srv/runner/store", repositories: ["a/b"], worktrees: "/srv/runner/wt", agent: ["x"], review: ["y"],
      isolation: { wrapper: ["sudo", "-u", "agent", "--"], reviewWrapper: ["sudo", "-u", "review", "--"], killAll: ["/srv/runner/kill-all"] }, signing: { key: "/srv/runner/key", name: AGENT_LOGIN, email: SIGNER_EMAIL } };
    expect(checkRunnerConfig(ok)).toEqual(ok);
    // R1, R2, R4: no wrapper, no review program, no signing key: the config is refused (fail closed)
    for (const bad of [{ isolation: undefined }, { isolation: { ...ok.isolation, wrapper: [] } }, { isolation: { ...ok.isolation, reviewWrapper: undefined } },
      { isolation: { ...ok.isolation, killAll: [] } }, { review: [] }, { signing: undefined }, { signing: { ...ok.signing, key: "key" } },
      { signing: { ...ok.signing, email: "no address" } }]) expect(() => checkRunnerConfig({ ...ok, ...bad })).toThrow(/bad_config/);
    expect(() => checkRunnerConfig({ ...ok, worktrees: "/srv/runner/store/wt" })).toThrow(/bad_config/);
    expect(() => checkRunnerConfig({ ...ok, store: "relative" })).toThrow(/bad_config/);
    expect(() => checkRunnerConfig({ ...ok, repositories: ["../x"] })).toThrow(/bad_config/);
  });

  it("H-1: runRunner keeps the two credentials and removes them from the environment that it reads; R1: as the same OS user it does not start", async () => {
    const a = await newAgent(`Runner agent ${randomUUID().slice(0, 8)}`);
    const dir = testDir("cyberos-runner-config-");
    const configPath = join(dir, "runner.json");
    writeFileSync(configPath, JSON.stringify({ installation: ORIGIN, store: join(dir, "store"), repositories: ["example-org/x"], worktrees: join(dir, "wt"), agent: ["true"],
      review: ["true"], isolation: { wrapper: ["/usr/bin/env"], reviewWrapper: ["/usr/bin/env"], killAll: ["true"], node: process.execPath }, signing: { key: signingKey, name: AGENT_LOGIN, email: SIGNER_EMAIL } }));
    const env: Record<string, string | undefined> = { PATH: process.env.PATH, [RUNNER_ENV.credential]: a.credential, [RUNNER_ENV.token]: TOKEN };
    const inst = installation();
    // the wrapper /usr/bin/env runs the probe as the runner's own OS user: it reads the runner's file, so the runner refuses to start
    await expect(runRunner({ configPath, once: true, env, fetchImpl: inst.fetchImpl, say: () => {} })).rejects.toThrow(/\[runner:runner_not_isolated\] .*read_file/);
    expect(inst.seen.some((x) => x.path === "/api/v1/runners/me/claim")).toBe(false);   // no item claimed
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
    const dir = testDir("cyberos-agent-group-");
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

  it("L-4 of fd579988a: the id of a report follows its text: the same text gets the same id, another text of the same step a new one", () => {
    const a = reportIdKey("not_pushed", 3, "[runner:not_pushed] Auto-merge is still on for a failed required check.");
    expect(reportIdKey("not_pushed", 3, "[runner:not_pushed] Auto-merge is still on for a failed required check.")).toBe(a);
    expect(reportIdKey("not_pushed", 3, "[runner:not_pushed] Auto-merge is still on for a head with no clean review.")).not.toBe(a);
    expect(reportIdKey("open_only", 3, "[runner:open_only] False: no_kit_function.")).not.toBe(reportIdKey("open_only", 3, "[runner:open_only] False: login_not_agent_account."));
    expect(reportIdKey("not_pushed", 4, "[runner:not_pushed] Auto-merge is still on for a failed required check.")).not.toBe(a);
    expect(readFileSync(join(__dirname, "..", "..", "cli", "runner.mjs"), "utf8")).toMatch(/idFor\(h, reportIdKey\(step, h\.reportSeq, progress\)\)/);
  });

  it("M-2: a step reported again after another step is a new write (A, B, A gives three reports)", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\] /);
    const head = headOf(s);
    s.h.st.checks.set(head, [{ name: "records", conclusion: "failure" }]);
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:records_failed\] /);
    s.h.st.checks.set(head, [{ name: "records", status: "in_progress", conclusion: null }]);
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\] /);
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

  it("L-1: an agent program that does not start ends the item, and nothing is pushed", async () => {
    const s = await setup();
    s.r.config.agent = [join(s.fx.root, "no-such-agent")];
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    // the wrapper starts, and it cannot start the agent program: it exits with an error code
    expect((await runnerTick(s.r)).outcome?.step).toBe("agent_failed");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:agent_failed\] .*Code 127\./);
    expect(s.h.log).not.toContain("push");
  });

  it("L-2: a folder whose name starts with two dots is inside; L-3: git gets no variable whose name starts with GIT_", () => {
    const ok = { installation: ORIGIN, store: "/srv/w", repositories: ["a/b"], worktrees: "/srv/wt", agent: ["x"], review: ["y"], isolation: { wrapper: ["w"], reviewWrapper: ["v"], killAll: ["k"] },
      signing: { key: "/srv/key", name: AGENT_LOGIN, email: SIGNER_EMAIL } };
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
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\] /);
  });

  it("M-1: an answer 429 is tried again; a 403 of a rate limit is transient; a 422 is not", async () => {
    const s = await setup();
    s.h.st.openFailures = [429];
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\] /);
    expect(rateLimited(403, "0", "")).toBe(true);
    expect(rateLimited(403, "12", "API rate limit exceeded for installation")).toBe(true);
    expect(rateLimited(403, "12", "Resource not accessible by integration")).toBe(false);
    expect(rateLimited(422, "0", "")).toBe(false);
  });

  it("L-1: an answer 4xx of the merge step after the pull request exists is not a delivery failure", async () => {
    const s = await setup();
    s.h.st.commentFailures = [404];
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect((await itemOf(id)).state).not.toBe("done");
    expect((await itemOf(id)).progress ?? "").not.toMatch(/deliver_failed/);
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\] /);
  });
});

describe("revision v0.31: isolation, signing, [roles] god, the spending request at a cap, the evidence's project", () => {
  /** A run that answers the start probe with `out` (or an exit code), and runs each other program for real. */
  const probeRun = (out: Record<string, boolean> | string | number): Run => async (cmd, args, opt) => {
    const sep = separateFake(args);
    if (sep) return sep;
    if (args.includes("--input-type=module")) {
      if (typeof out === "number") return { code: out, stdout: "", stderr: "the wrapper failed" };
      return { code: 0, stdout: typeof out === "string" ? out : `${JSON.stringify(out)}\n`, stderr: "" };
    }
    return execFile(cmd, args, opt);
  };
  const isolated = { read_file: false, read_env: false, read_memory: false, write_file: false };
  /** A killAll that ends the kill check's sleeper (the wrapper /usr/bin/env runs it as the same OS user). */
  const KILL_SLEEPER = ["/usr/bin/pkill", "-f", KILL_CHECK_MARK];
  /** A runner for the start checks, with the probe's answer `out`. */
  const starter = async (out: Parameters<typeof probeRun>[0]) => {
    const s = await setup();
    s.r.config.isolation.killAll = KILL_SLEEPER;
    const r = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, run: probeRun(out), env: process.env, config: s.r.config });
    return { s, r };
  };

  it("R1: each of the four probe results, and a probe that cannot run, refuses the start with runner_not_isolated", async () => {
    for (const k of PROBE_RESULTS) {
      const { r } = await starter({ ...isolated, [k]: true });
      await expect(startRunner(r)).rejects.toThrow(new RegExp(`\\[runner:runner_not_isolated\\] .*could ${k}`));
    }
    for (const out of [1, "not json\n", JSON.stringify({ read_file: false })]) {
      const { r } = await starter(out);
      await expect(startRunner(r)).rejects.toThrow(/\[runner:runner_not_isolated\] .*did not run/);
    }
    const { r } = await starter(isolated);
    await expect(startRunner(r)).resolves.toBeUndefined();
    expect(MERGE_STEPS.runner_not_isolated).toMatchObject({ via: "exit" });
  });

  it("R1: the real probe run as the runner's own OS user reads the runner's file, env and memory, and writes its file", async () => {
    const dir = testDir("cyberos-probe-");
    const p = await probeIsolation({ wrapper: ["/usr/bin/env"], node: process.execPath, runnerDir: join(dir, "store"), cwd: dir });
    expect(p.isolated).toBe(false);
    expect(p.results).toEqual({ read_file: true, read_env: true, read_memory: true, write_file: true });
    expect(readdirSync(join(dir, "store"))).toEqual([]);   // the runner removed its probe files
  });

  it("R4: the runner commits the worktree's files in its own store, signed with its key, with the agent account as committer", async () => {
    const s = await setup();
    const secret = join(s.fx.root, "runner-only.txt");
    writeFileSync(secret, "runner only\n");
    const marker = join(s.fx.root, "fsmonitor-ran");
    await workItem(s.a, s.fx.repo, { files: { ...ORDINARY, ".gitignore": "ignored/\n" }, summary: "Add b",
      gitConfig: [["core.fsmonitor", `touch ${marker}`], ["core.hooksPath", join(s.fx.root, "hooks")]],
      links: { "app/link": secret }, after: { "ignored/x": "x\n", "sub/.git": "gitdir: /etc\n", ".GIT/config": "[core]\n", "app/late.ts": "export const l = 1;\n" } });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    const head = headOf(s);
    const files = git(s.fx.bare, "ls-tree", "-r", "--name-only", head).split("\n");
    expect(files).toEqual(expect.arrayContaining(["app/a.ts", "app/b.ts", "app/late.ts", "app/link", ".gitignore"]));
    for (const f of files) expect(f.toLowerCase()).not.toMatch(/(^|\/)\.git(\/|$)|^ignored\//);
    // the link stays a link: its text, never the runner's file
    expect(git(s.fx.bare, "ls-tree", head, "app/link")).toMatch(/^120000 blob /);
    expect(git(s.fx.bare, "show", `${head}:app/link`)).toBe(secret);
    expect(existsSync(marker)).toBe(false);   // no fsmonitor, hook or config of the worktree ran
    expect(git(s.fx.bare, "log", "-1", "--format=%cn|%ce|%an|%s", head)).toBe(`${AGENT_LOGIN}|${SIGNER_EMAIL}|${AGENT_LOGIN}|Add b`);
    const signers = join(s.fx.root, "allowed_signers");
    writeFileSync(signers, `${SIGNER_EMAIL} namespaces="git" ${signingPub}\n`);
    expect(() => git(s.fx.bare, "-c", "gpg.format=ssh", "-c", `gpg.ssh.allowedSignersFile=${signers}`, "verify-commit", head)).not.toThrow();
    // the commit's parent is the base: no commit of the agent was pushed as it was
    expect(git(s.fx.bare, "log", "-1", "--format=%P", head)).toBe(git(s.fx.bare, "rev-parse", "refs/heads/main"));
  });

  it("R4: [roles] god of the base branch names the runner's login (casefolded): the item stops before the work, and nothing is pushed", async () => {
    const s = await setup();
    moveBase(s.fx, { "sdd/sdd.toml": `[roles]\nagent_account = "${AGENT_LOGIN}"\ngod = ["Runner-Bot"]\n\n[review]\napprovers = ["${APPROVER_LOGIN}"]\n` });
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, calls: [0.1] });
    expect((await runnerTick(s.r)).outcome?.step).toBe("runner_login_holds_god");
    expect(s.h.log).not.toContain("push");
    expect((await q(`select 1 from runner_spend where runner_id = $1`, [s.a.runner])).length).toBe(0);   // the agent did not run
    expect(await itemOf(id)).toMatchObject({ state: "stopped" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:runner_login_holds_god\] .*names the runner's login/);
  });

  it("R4: an unparsable sdd/sdd.toml stops the item; a god list that the base gets later stops the merge", async () => {
    const bad = await setup();
    moveBase(bad.fx, { "sdd/sdd.toml": "[roles\n" });
    const id = await workItem(bad.a, bad.fx.repo, { files: ORDINARY });
    expect((await runnerTick(bad.r)).outcome?.step).toBe("runner_login_holds_god");
    expect((await itemOf(id)).progress).toMatch(/not parsable/);
    const s = await setup();
    const item = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    moveBase(s.fx, { "sdd/sdd.toml": `[roles]\nagent_account = "${AGENT_LOGIN}"\ngod = ["${AGENT_LOGIN}"]\n\n[review]\napprovers = ["${APPROVER_LOGIN}"]\n` });
    s.h.st.checks.set(headOf(s), [{ name: "records", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge");
    expect(await itemOf(item)).toMatchObject({ state: "stopped" });
    expect((await itemOf(item)).progress).toMatch(/^\[runner:runner_login_holds_god\] /);
  });

  it("R4: the start check reads [roles] god on the default branch of each listable repository; missing is empty, unreadable or unparsable refuses", async () => {
    const { s, r } = await starter(isolated);
    s.h.st.extraRepos = ["example-org/listed"];
    s.h.st.files.set("example-org/listed", null);   // no sdd/sdd.toml: an empty list
    await expect(startRunner(r)).resolves.toBeUndefined();
    s.h.st.files.set("example-org/listed", `[roles]\ngod = ["Stephen", "RUNNER-BOT"]\n`);
    await expect(startRunner(r)).rejects.toThrow(/\[runner:runner_login_holds_god\] .*example-org\/listed/);
    s.h.st.files.set("example-org/listed", "[roles]\ngod = \"not a list\"\n");
    await expect(startRunner(r)).rejects.toThrow(/\[runner:runner_login_holds_god\] .*not parsable/);
    s.h.st.files.set("example-org/listed", new CodeHostError("refused", "GET contents answered HTTP 500", 500));
    await expect(startRunner(r)).rejects.toThrow(/\[runner:runner_login_holds_god\] .*not readable/);
    expect(await godList({ text: "[other]\nx = 1\n" })).toEqual({ god: [] });
    expect(await godList({ text: null })).toEqual({ god: [] });
    expect(listsLogin(["\u00c4-bot"], "\u00e4-BOT")).toBe(true);
  });

  it("R7: evidence for a package of another project, or a package that the runner cannot read, submits and pushes nothing", async () => {
    const other = await f.project(await f.person("Other owner"), []);
    for (const pkg of [other.pkg, randomUUID()]) {
      const s = await setup();
      const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, evidence: { packageId: pkg, delivery: { note: "n" } } });
      expect((await runnerTick(s.r)).outcome?.step).toBe("evidence_other_project");
      expect(s.inst.deliveries).toEqual([]);
      expect(s.h.log).not.toContain("push");
      expect(await itemOf(id)).toMatchObject({ state: "stopped" });
      expect((await itemOf(id)).progress).toMatch(/^\[runner:evidence_other_project\] /);
    }
  });

  it("R3: at the daily cap it raises one spending request for its daily cap; none while pending, none after a decline", async () => {
    const s = await setup();
    const say: string[] = [];
    s.r.say = (x) => say.push(x);
    await q(`insert into runner_spend (runner_id, usd) values ($1, 10)`, [s.a.runner]);
    await runnerTick(s.r);
    const reqs = async () => q<{ id: string; state: string; subject: Record<string, unknown> }>(
      `select id, request_state(r) as state, subject from approval_requests r where raised_by = $1 and kind = 'spending' order by raised_at`, [s.a.id]);
    const day = new Date().toISOString().slice(0, 10);
    expect((await reqs()).map((x) => x.subject)).toEqual([{ amount_usd: 10, runner: s.a.runner, day }]);
    expect(say.some((x) => x.startsWith("[runner:spending_request_raised]"))).toBe(true);
    await runnerTick(s.r);
    expect((await reqs()).length).toBe(1);
    expect(say.some((x) => x.startsWith("[runner:spending_request_pending]"))).toBe(true);
    await rpc("decline_request", [(await reqs())[0].id, U.stephen, rid()]);
    await runnerTick(s.r);
    expect((await reqs()).length).toBe(1);
    expect(say.some((x) => x.startsWith("[runner:spending_request_declined]"))).toBe(true);
    // the codes go to the log only: no work item gets them
    expect(s.inst.seen.filter((x) => x.path.endsWith("/report"))).toEqual([]);
    expect(MERGE_STEPS.spending_request_pending.via).toBe("log");
  });

  it("R3: at the monthly cap the subject names the month; at the shared budget it raises none", async () => {
    const s = await setup();
    await q(`update runners set daily_cap_usd = 50, monthly_cap_usd = 20 where id = $1`, [s.a.runner]);
    await q(`insert into runner_spend (runner_id, usd) values ($1, 25)`, [s.a.runner]);
    const self = await s.r.api.self();
    expect(await capRequest(s.r, self)).toEqual(["spending_request_raised"]);
    const subj = (await q<{ subject: Record<string, unknown> }>(`select subject from approval_requests where raised_by = $1 and kind = 'spending'`, [s.a.id]))[0].subject;
    expect(subj).toEqual({ amount_usd: 50, runner: s.a.runner, month: new Date().toISOString().slice(0, 7) });
    const b = await setup();
    await q(`update org_policy set cap_usd = 0.0001 where id = 1`);
    try {
      await q(`insert into runner_spend (runner_id, usd) values ($1, 1)`, [b.a.runner]);
      expect(await capRequest(b.r, await b.r.api.self())).toEqual(["budget_reached_no_request"]);
      expect((await q(`select 1 from approval_requests where raised_by = $1 and kind = 'spending'`, [b.a.id])).length).toBe(0);
      // a cap reached and the shared budget reached: write_refusals names both, and the runner raises no request
      await q(`update runners set daily_cap_usd = 0.5 where id = $1`, [b.a.runner]);
      const both = await b.r.api.self();
      expect([both.write_refusal, both.write_refusals]).toEqual(["agent:runner_cap_reached", ["agent:runner_cap_reached", "agent:runner_budget_reached"]]);
      expect(await capRequest(b.r, both)).toEqual(["budget_reached_no_request"]);
      expect((await q(`select 1 from approval_requests where raised_by = $1 and kind = 'spending'`, [b.a.id])).length).toBe(0);
      // a runner view without write_refusals: the runner cannot tell, so it raises no request (fail closed)
      expect(await capRequest(b.r, { ...both, write_refusals: undefined })).toEqual([]);
    } finally { await q(`update org_policy set cap_usd = 100000 where id = 1`); }
  });

  it("R1: the agent's environment holds no credential, token, signing key or SSH agent", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    const held = [...s.r.held.values()][0];
    expect((held.ran as { result: { secrets: string[] } }).result.secrets).toEqual([]);
  });
});

describe("review of 968eaa480: hard links, read errors, the agent's processes, the review wrapper, the base under auto-merge", () => {
  it("H-1: a hard link to a file of the runner fails the delivery, and nothing is pushed", async () => {
    const s = await setup();
    const secret = join(s.fx.root, "runner-key");
    writeFileSync(secret, "runner key\n", { mode: 0o600 });
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, hardlinks: { "app/key": secret } });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect(s.h.log).not.toContain("push");
    expect(() => headOf(s)).toThrow();
    expect(String(s.r.held.get(id)?.deliverTries)).toBe("1");
  });

  it("M-3: a file that the runner cannot read fails the delivery", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: { ...ORDINARY, "app/locked.ts": "x\n" }, modes: { "app/locked.ts": 0 } });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect(s.h.log).not.toContain("push");
  });

  it("M-1: a process that the agent detached is ended by isolation.killAll before the runner reads the worktree", async () => {
    const s = await setup();
    const dir = testDir("cyberos-kill-");
    const pidFile = join(dir, "pid"), killer = join(dir, "kill-all.mjs");
    writeFileSync(killer, `import { readFileSync, existsSync } from "node:fs";
const f = process.argv[2];
if (!existsSync(f)) process.exit(0);
const pid = Number(readFileSync(f, "utf8"));
try { process.kill(pid, "SIGKILL"); } catch {}
for (let i = 0; i < 40; i++) { try { process.kill(pid, 0); } catch { process.exit(0); } await new Promise((r) => setTimeout(r, 50)); }
process.exit(1);
`);
    s.r.config.isolation.killAll = [process.execPath, killer, pidFile];
    await workItem(s.a, s.fx.repo, { files: ORDINARY, daemonPid: pidFile });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    expect(() => process.kill(Number(readFileSync(pidFile, "utf8")), 0)).toThrow();
  });

  it("M-1: when isolation.killAll fails, the item fails and the runner neither reads nor deletes the worktree", async () => {
    const s = await setup();
    s.r.config.isolation.killAll = ["/usr/bin/false"];
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect(s.h.log).not.toContain("push");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:failed\] .*agent_not_ended/);
    expect(existsSync(join(s.fx.worktrees, id))).toBe(true);
  });

  it("M-4: a base that moved under auto-merge: auto-merge is turned off and read back before the update push", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    const head = headOf(s);
    s.h.st.prs.get(1)!.autoMerge = true;
    s.h.st.runs = [{ id: 91, started_at: "2030-01-01T00:00:00Z", base_sha: git(s.fx.bare, "rev-parse", "refs/heads/main") }];
    moveBase(s.fx);
    s.h.log.length = 0;
    await runnerTick(s.r);
    const off = s.h.log.indexOf("auto-merge-off"), push = s.h.log.indexOf("push");
    expect(off).toBeGreaterThanOrEqual(0);
    expect(s.h.log.slice(off, push)).toContain("read-pr");   // the read-back between the turn-off and the push
    expect(push).toBeGreaterThan(off);
    expect(git(s.fx.bare, "log", "-1", "--format=%P", headOf(s))).toBe(`${head} ${git(s.fx.bare, "rev-parse", "refs/heads/main")}`);
    expect(s.h.st.autoMerged).toEqual([]);
  });

  it("M-4: before it turns on auto-merge, the runner updates a branch whose base moved", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    const head = headOf(s);
    s.h.st.runs = [{ id: 92, started_at: "2030-01-01T00:00:00Z", base_sha: git(s.fx.bare, "rev-parse", "refs/heads/main") }];
    s.h.st.checks.set(head, [{ name: "records", conclusion: "success" }]);
    moveBase(s.fx);
    await runnerTick(s.r);
    expect(s.h.st.autoMerged).toEqual([]);
    expect(headOf(s)).not.toBe(head);
  });

  it("L-10: a failed post of the review comment posts again on the next tick, with no new review session", async () => {
    const s = await setup();
    s.h.st.postFailures = [502];
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("failed");
    expect(s.h.st.comments).toEqual([]);
    await runnerTick(s.r);
    expect(s.h.st.comments.length).toBe(1);
    expect(readFileSync(join(s.reviewFile, "..", "runs.txt"), "utf8")).toBe("1");
  });

  it("L-11: a gitdir file in place of the worktree's .git changes nothing that the runner pushes", async () => {
    const s = await setup();
    const evil = join(s.fx.root, "evil-gitdir.git");
    execFileSync("git", ["init", "-q", "--bare", evil]);
    await workItem(s.a, s.fx.repo, { files: ORDINARY, summary: "Add b", gitFile: evil });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    expect(git(s.fx.bare, "ls-tree", "-r", "--name-only", headOf(s)).split("\n")).toEqual(expect.arrayContaining(["app/b.ts"]));
    expect(git(s.fx.bare, "ls-tree", "-r", "--name-only", headOf(s))).not.toMatch(/(^|\n)\.git/);
    expect(git(evil, "for-each-ref")).toBe("");
  });

  it("L-2, L-12, L-4, L-3: the .git forms, the signing key in the probe, start-check read errors, pages", async () => {
    for (const seg of [".git", ".GIT", ".git.", ".git ", ".git. .", "git~1", "GIT~1", ".g\u200cit", "\ufeff.git", ".git:stream"]) expect([seg, dotGit(seg)]).toEqual([seg, true]);
    for (const seg of [".github", ".gitignore", "git", "x.git"]) expect([seg, dotGit(seg)]).toEqual([seg, false]);
    expect(refused("a/.Git./b")).toBe(true);
    expect(SNAPSHOT_FILE_MAX).toBe(100 * 1024 * 1024);
    // L-12: the probe gets the signing key's path and tries to read it
    let arg = "";
    const dir = testDir("cyberos-probe-key-");
    await probeIsolation({ wrapper: ["w"], runnerDir: join(dir, "store"), cwd: dir, key: "/srv/runner/key",
      run: async (_c, args) => { arg = args[args.length - 1]; return { code: 0, stdout: JSON.stringify({ read_file: false, read_env: false, read_memory: false, write_file: false }), stderr: "" }; } });
    expect(JSON.parse(arg)).toMatchObject({ key: "/srv/runner/key" });
    // L-4: a list that the runner cannot read refuses the start with runner_login_holds_god
    const s = await setup();
    s.r.config.isolation.killAll = ["/usr/bin/pkill", "-f", KILL_CHECK_MARK];
    const r = newRunner({ api: s.r.api, host: { ...s.h.host, listRepositories: async () => { throw new CodeHostError("refused", "GET /user/repos answered HTTP 500", 500); } },
      token: TOKEN, env: process.env, config: s.r.config,
      run: async (cmd, args, opt) => separateFake(args) ?? (args.includes("--input-type=module") ? { code: 0, stdout: JSON.stringify({ read_file: false, read_env: false, read_memory: false, write_file: false }), stderr: "" } : execFile(cmd, args, opt)) });
    await expect(startRunner(r)).rejects.toThrow(/\[runner:runner_login_holds_god\] .*not readable/);
    // L-3: a next page that leaves the API's base, or more than 50 pages, throws
    const g = (link: (n: number) => string) => githubHost({ token: TOKEN, api: "https://api.example.test", web: "https://code.example.test",
      fetchImpl: (async (input: string) => { const n = Number(new URL(input).searchParams.get("page") ?? "1");
        return new Response("[]", { headers: { "content-type": "application/json", link: link(n) } }); }) as unknown as typeof fetch });
    await expect(g(() => `<https://evil.example.test/user/repos?page=2>; rel="next"`).listRepositories()).rejects.toThrow(/not under the API's base/);
    await expect(g((n) => `<https://api.example.test/user/repos?page=${n + 1}>; rel="next"`).listRepositories()).rejects.toThrow(/more than 50 pages/);
  });
});

describe("re-review of d303ee0b6: the review wrapper at start, the kill check, .git forms, a failed killAll after a review", () => {
  const isolated = { read_file: false, read_env: false, read_memory: false, write_file: false };
  /** A run that answers the probe through the wrapper whose first argument is `bad` with read_file true, and through each other
   *  wrapper with `isolated`. Each other program runs for real. */
  const runFor = (bad: string): Run => async (cmd, args, opt) => {
    const sep = separateFake(args);
    if (sep) return sep;
    if (args.includes("--input-type=module")) return { code: 0, stdout: JSON.stringify(args[0] === bad ? { ...isolated, read_file: true } : isolated), stderr: "" };
    return execFile(cmd, args, opt);
  };

  it("H-1: the start probe also runs through isolation.reviewWrapper, and a review wrapper that can read the runner's file refuses the start", async () => {
    const s = await setup();
    s.r.config.isolation = { ...s.r.config.isolation, reviewWrapper: ["/usr/bin/env", "REVIEW=1"], killAll: ["/usr/bin/pkill", "-f", KILL_CHECK_MARK] };
    const r = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, run: runFor("REVIEW=1"), env: process.env, config: s.r.config });
    await expect(startRunner(r)).rejects.toThrow(/\[runner:runner_not_isolated\] .*Through isolation\.reviewWrapper: .*read_file/);
    const ok = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, run: runFor("none"), env: process.env, config: s.r.config });
    // what an earlier process left: a folder, a file of a diff, and a link. Another entry of the folder stays
    const root = reviewRoot(s.r.config), outside = testDir("cyberos-outside-");
    writeFileSync(join(outside, "kept.txt"), "x");
    mkdirSync(join(root, "review-old", "app"), { recursive: true });
    writeFileSync(join(root, "review-old.diff"), "x");
    symlinkSync(outside, join(root, "review-link"));
    symlinkSync(outside, join(root, "review-old", "app", "link"));
    writeFileSync(join(root, "other"), "x");
    await expect(startRunner(ok)).resolves.toBeUndefined();
    expect(statSync(root).mode & 0o777).toBe(0o711);
    expect(readdirSync(root)).toEqual(["other"]);
    expect(readFileSync(join(outside, "kept.txt"), "utf8")).toBe("x");
  });

  it("L-2: a killAll that does not end a detached sleeper refuses the start with runner_not_isolated", async () => {
    const s = await setup();
    s.r.config.isolation = { ...s.r.config.isolation, killAll: ["true"] };
    const r = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, run: runFor("none"), env: process.env, config: s.r.config });
    await expect(startRunner(r)).rejects.toThrow(/\[runner:runner_not_isolated\] .*Through isolation\.wrapper: a process remained after isolation\.killAll/);
    expect(await checkKillAll({ wrapper: ["/usr/bin/env"], node: process.execPath, killAll: ["false"] })).toMatchObject({ ok: false, why: expect.stringMatching(/exited with code 1/) });
    execFile("/usr/bin/pkill", ["-f", KILL_CHECK_MARK]).catch(() => {});   // the sleepers of this test
  });

  it("L-1: dotGit refuses NTFS stream forms after trailing dots or spaces, and each backslash", () => {
    for (const seg of [".git .:x", "git~1 :x", "a\\.git", ".GIT::$INDEX_ALLOCATION"]) expect([seg, dotGit(seg)]).toEqual([seg, true]);
    expect(refused("a\\.git/b")).toBe(true);
    expect(dotGit(".gitx")).toBe(false);
  });

  it("L-3: when killAll fails after a review session, the head counts as failed and no new session starts on the next tick", async () => {
    const s = await setup();
    const dir = testDir("cyberos-killcount-");
    const killer = join(dir, "kill.sh");
    // call 1 ends the coding agent, call 2 is before the review session, call 3 after it fails
    writeFileSync(killer, `#!/bin/sh\necho x >> "${join(dir, "calls")}"\n[ "$(wc -l < "${join(dir, "calls")}")" -lt 3 ]\n`, { mode: 0o755 });
    s.r.config.isolation = { ...s.r.config.isolation, killAll: [killer] };
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    await runnerTick(s.r);
    expect(readFileSync(join(s.reviewFile, "..", "runs.txt"), "utf8")).toBe("1");
    expect(s.h.st.comments).toEqual([]);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:review_failed\]/);
  });
});

describe("the pending items of 968eaa480 closed in code: stopped, write_refusals, the item held after auto-merge", () => {
  it("after auto_merge_on the runner keeps the item: a base that moves later gets the update (auto-merge off, read back, merge commit, new review)", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    const head = headOf(s);
    s.h.st.checks.set(head, [{ name: "records", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.autoMerged).toEqual([head]);
    expect(s.r.held.has(id)).toBe(true);
    s.h.st.runs = [{ id: 93, started_at: "2030-01-01T00:00:00Z", base_sha: git(s.fx.bare, "rev-parse", "refs/heads/main") }];
    moveBase(s.fx);
    s.h.log.length = 0;
    await runnerTick(s.r);
    const off = s.h.log.indexOf("auto-merge-off"), push = s.h.log.indexOf("push");
    expect(off).toBeGreaterThanOrEqual(0);
    expect(s.h.log.slice(off, push)).toContain("read-pr");
    expect(git(s.fx.bare, "log", "-1", "--format=%P", headOf(s))).toBe(`${head} ${git(s.fx.bare, "rev-parse", "refs/heads/main")}`);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:base_updated\] /);
    expect(MERGE_STEPS.auto_merge_on).toMatchObject({ done: false, waits: false });
    // the new head gets a new review session on the next tick
    s.h.st.runs = [];
    await runnerTick(s.r);
    expect(s.h.st.comments.length).toBe(2);
  });

  it("the codes that stop a work item report the state stopped, and the runner writes nothing more for it", () => {
    const stops = Object.entries(MERGE_STEPS).filter(([, v]) => (v as { stops?: boolean }).stops).map(([k]) => k).sort();
    expect(stops).toEqual(["agent_request_closed", "agent_request_declined", "agent_request_unknown", "base_conflict", "evidence_other_project", "required_check_failed", "runner_login_holds_god"]);
  });
});

describe("review of f784dd515: a foreign head under auto-merge, one OS user for both wrappers, the fallback at a cap", () => {
  it("M-1: a head that another account pushed while auto-merge is on: the runner turns auto-merge off, reads it back and reviews the head", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    const a = headOf(s);
    s.h.st.checks.set(a, [{ name: "records", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.autoMerged).toEqual([a]);
    // another account pushes head B onto the runner's branch
    const w = join(s.fx.root, `foreign-${randomUUID().slice(0, 6)}`);
    execFileSync("git", ["clone", "-q", "-b", "runner/t-ex-01", s.fx.bare, w]);
    writeFileSync(join(w, "app/foreign.ts"), "export const f = 1;\n");
    git(w, "add", "-A"); git(w, "commit", "-q", "-m", "foreign"); git(w, "push", "-q", s.fx.bare, "runner/t-ex-01");
    const b = headOf(s);
    s.h.log.length = 0;
    await runnerTick(s.r);   // head_moved: the runner judges the new head on the next tick
    await runnerTick(s.r);
    const off = s.h.log.indexOf("auto-merge-off");
    expect(off).toBeGreaterThanOrEqual(0);
    expect(s.h.log.slice(off)).toContain("read-pr");
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
    expect(s.h.st.comments.map((c) => c.body.split("\n")[0])).toContain(reviewLine(b, { high: 0, medium: 0, low: 0 }));
    expect((await itemOf(id)).progress).not.toMatch(/^\[runner:auto_merge_on\] /);
  });

  it("M-3: wrappers that run as one OS user refuse the start: the review session reads the coding agent's marker", async () => {
    const s = await setup();
    const home = testDir("cyberos-home-");
    s.r.config.isolation = { ...s.r.config.isolation, killAll: ["/usr/bin/pkill", "-f", KILL_CHECK_MARK] };
    const run: Run = async (cmd, args, opt) => (args.includes("--input-type=module")
      ? { code: 0, stdout: JSON.stringify({ read_file: false, read_env: false, read_memory: false, write_file: false }), stderr: "" } : execFile(cmd, args, opt));
    const r = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, run, env: { ...process.env, HOME: home }, config: s.r.config });
    await expect(startRunner(r)).rejects.toThrow(/\[runner:runner_not_isolated\] .*can read a file in the coding agent's home or temporary folder/);
    expect(readdirSync(home)).toEqual([]);   // the runner deleted the markers
  });

  it("L-3: a runner view without write_refusals: stopped and a cap raise no request; the budget gives budget_reached_no_request", async () => {
    const s = await setup();
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    const base = { id: s.a.runner, agent_account: s.a.id, spending: { day: "2026-12-16", month: "2026-12", day_usd: 9, month_usd: 9, daily_cap_usd: 1, monthly_cap_usd: 100, day_allowance_usd: 0, month_allowance_usd: 0 } };
    expect(await capRequest(s.r, { ...base, write_refusal: "agent:runner_stopped" })).toEqual([]);
    expect(await capRequest(s.r, { ...base, write_refusal: "agent:runner_cap_reached" })).toEqual([]);
    expect(await capRequest(s.r, { ...base, write_refusal: "agent:runner_budget_reached" })).toEqual(["budget_reached_no_request"]);
    expect(said.join("\n")).toMatch(/stop switch is set/);
    expect(said.join("\n")).toMatch(/gives no write_refusals/);
    expect((await q(`select 1 from approval_requests where raised_by = $1 and kind = 'spending'`, [s.a.id])).length).toBe(0);
  });
});


describe("review of d4acad365: the review environment in the separation check, the home check before each review session", () => {
  it("L-3: the separation check runs the review program with the review session's environment, with no HOME", async () => {
    const s = await setup();
    const seen: { script: string; home: string | undefined }[] = [];
    const run: Run = async (cmd, args, opt) => {
      if (args.includes(SEPARATE_CHECK_MARK)) seen.push({ script: args[args.indexOf("-e") + 1] ?? "", home: (opt?.env as Record<string, string | undefined> | undefined)?.HOME });
      return separateFake(args) ?? (args.includes("--input-type=module")
        ? { code: 0, stdout: JSON.stringify({ read_file: false, read_env: false, read_memory: false, write_file: false }), stderr: "" } : execFile(cmd, args, opt));
    };
    s.r.config.isolation = { ...s.r.config.isolation, killAll: ["/usr/bin/pkill", "-f", KILL_CHECK_MARK] };
    const r = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, run, env: { ...process.env, HOME: "/home/runner-test" }, config: s.r.config });
    await expect(startRunner(r)).resolves.toBeUndefined();
    expect(seen.find((x) => x.script.includes("randomUUID"))?.home).toBe("/home/runner-test");   // the coding agent's wrapper
    expect(seen.find((x) => x.script.includes("readable"))).toMatchObject({ home: undefined });   // the review wrapper: no HOME
  });

  it("L-4: a review home that is not empty gives review_failed for the head, and no review session starts", async () => {
    const s = await setup();
    const home = testDir("cyberos-dirty-home-");
    writeFileSync(join(home, ".left"), "x\n");
    s.r.config.isolation = { ...s.r.config.isolation, reviewWrapper: ["/usr/bin/env", `HOME=${home}`] };
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("review_failed");
    expect(existsSync(join(s.reviewFile, "..", "runs.txt"))).toBe(false);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:review_failed\]/);
  });
});

describe("revision v0.32 F1 (DEC-529): a required check that fails while auto-merge is on", () => {
  /** A work item held with auto-merge on (auto_merge_on), with the records check passed on its head. */
  const heldOn = async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    const head = headOf(s);
    s.h.st.checks.set(head, [{ name: "records", status: "completed", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.autoMerged).toEqual([head]);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:auto_merge_on\] /);
    s.h.log.length = 0;
    return { s, id, head };
  };
  /** The item stopped with required_check_failed, which names `check`; auto-merge turned off and read back first. */
  const stoppedFor = async (s: Setup, id: string, check: string) => {
    const off = s.h.log.indexOf("auto-merge-off");
    expect(off).toBeGreaterThanOrEqual(0);
    expect(s.h.log.slice(off)).toContain("read-pr");
    expect(s.h.log).not.toContain("push");
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
    const w = await itemOf(id);
    expect(w.state).toBe("stopped");
    expect(w.progress).toMatch(/^\[runner:required_check_failed\] /);
    expect(w.progress).toContain(`The required check ${check} failed`);
    expect(s.r.held.has(id)).toBe(false);
  };

  it("a required check run that fails: auto-merge off and read back, then the item stops with required_check_failed, which names the check", async () => {
    const { s, id, head } = await heldOn();
    s.h.st.checks.set(head, [{ name: "records", status: "completed", conclusion: "success" }, { id: 5, name: GATE_CHECK, status: "completed", conclusion: "failure" }]);
    await runnerTick(s.r);
    await stoppedFor(s, id, GATE_CHECK);
    expect((await itemOf(id)).progress).toContain("its latest check run gives failure");
    // the runner writes nothing more for the item
    s.h.log.length = 0;
    await runnerTick(s.r);
    expect(s.h.log).toEqual([]);
  });

  it("a required check that fails also stops the item when the base moved: no update, no push", async () => {
    const { s, id, head } = await heldOn();
    s.h.st.runs = [{ id: 94, started_at: "2030-01-01T00:00:00Z", base_sha: git(s.fx.bare, "rev-parse", "refs/heads/main") }];
    moveBase(s.fx);
    s.h.st.checks.set(head, [{ name: REVIEW_CHECK, status: "completed", conclusion: "timed_out" }]);
    await runnerTick(s.r);
    await stoppedFor(s, id, REVIEW_CHECK);
    expect(headOf(s)).toBe(head);
  });

  it("a required name met by a commit status with the state failure or error stops the item in the same way", async () => {
    for (const state of ["failure", "error"]) {
      const { s, id, head } = await heldOn();
      s.h.st.statuses.set(head, [{ context: "other", state: "failure" }, { context: GATE_CHECK, state }]);
      await runnerTick(s.r);
      await stoppedFor(s, id, GATE_CHECK);
      expect((await itemOf(id)).progress).toContain(`its latest commit status gives ${state}`);
    }
  });

  it("a required check that is still running, a pending commit status, or a check or status that passes keeps the wait", async () => {
    const { s, id, head } = await heldOn();
    const waits: [CheckRun[], CommitStatus[]][] = [
      [[{ name: GATE_CHECK, status: "in_progress", conclusion: null }], [{ context: REVIEW_CHECK, state: "pending" }]],
      [[{ name: GATE_CHECK, status: "completed", conclusion: "success" }, { name: REVIEW_CHECK, status: "completed", conclusion: "neutral" }], []],
      [[{ name: REVIEW_CHECK, status: "completed", conclusion: "skipped" }], [{ context: GATE_CHECK, state: "success" }]],
      // a failure of a check that the ruleset does not require does not count
      [[{ name: "lint", status: "completed", conclusion: "failure" }], [{ context: "deploy", state: "error" }]],
    ];
    for (const [runs, statuses] of waits) {
      s.h.st.checks.set(head, [{ name: "records", status: "completed", conclusion: "success" }, ...runs]);
      s.h.st.statuses.set(head, statuses);
      await runnerTick(s.r);
      expect(s.h.log).not.toContain("auto-merge-off");
      expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
      expect(s.r.held.has(id)).toBe(true);
      expect(await itemOf(id)).toMatchObject({ state: "working" });
      expect((await itemOf(id)).progress).toMatch(/^\[runner:auto_merge_on\] /);
    }
  });

  it("when the read-back shows auto-merge still on, the runner gives not_pushed, keeps the item and tries again at its next tick", async () => {
    const { s, id, head } = await heldOn();
    s.h.st.checks.set(head, [{ name: GATE_CHECK, status: "completed", conclusion: "cancelled" }]);
    const off = s.h.host.disableAutoMerge;
    s.h.host.disableAutoMerge = async () => { s.h.log.push("auto-merge-off"); };   // the code host keeps auto-merge on
    await runnerTick(s.r);
    expect(s.h.log).toContain("auto-merge-off");
    expect(s.r.held.has(id)).toBe(true);
    expect(await itemOf(id)).toMatchObject({ state: "working" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:not_pushed\] .*still on after the runner turned it off/);
    s.h.host.disableAutoMerge = off;
    s.h.log.length = 0;
    await runnerTick(s.r);
    await stoppedFor(s, id, GATE_CHECK);
  });

  it("L-1 of 9070ea28d: auto-merge off after a read-back that still showed it on: the next tick stops the item and does not turn auto-merge on", async () => {
    const { s, id, head } = await heldOn();
    s.h.st.checks.set(head, [{ name: GATE_CHECK, status: "completed", conclusion: "failure" }]);
    const read = s.h.host.pullRequest;
    let stale = 0;
    s.h.host.disableAutoMerge = async (_repo, n) => { s.h.log.push("auto-merge-off"); s.h.st.prs.get(n)!.autoMerge = false; stale = 1; };
    // the first read after the off write still shows auto-merge on
    s.h.host.pullRequest = async (repo, n) => { const p = await read(repo, n); if (stale === 1) { stale = 2; return { ...p, autoMerge: true }; } return p; };
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:not_pushed\] /);
    s.h.log.length = 0;
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge");
    expect(s.h.st.autoMerged).toEqual([head]);
    const w = await itemOf(id);
    expect(w.state).toBe("stopped");
    expect(w.progress).toMatch(/^\[runner:required_check_failed\] .*The required check gate failed/);
  });

  it("L-1 of 41e8dfea1: auto-merge off after a stale read-back, and a newer run of the check passes: the next tick turns auto-merge on again", async () => {
    const { s, id, head } = await heldOn();
    const records: CheckRun = { name: "records", status: "completed", conclusion: "success" };
    s.h.st.checks.set(head, [records, { id: 5, name: GATE_CHECK, status: "completed", conclusion: "failure" }]);
    const read = s.h.host.pullRequest;
    let stale = 0;
    s.h.host.disableAutoMerge = async (_repo, n) => { s.h.log.push("auto-merge-off"); s.h.st.prs.get(n)!.autoMerge = false; stale = 1; };
    s.h.host.pullRequest = async (repo, n) => { const p = await read(repo, n); if (stale === 1) { stale = 2; return { ...p, autoMerge: true }; } return p; };
    await runnerTick(s.r);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:not_pushed\] /);
    // a rerun of gate passes: its run has a higher id
    s.h.st.checks.set(head, [records, { id: 5, name: GATE_CHECK, status: "completed", conclusion: "failure" }, { id: 6, name: GATE_CHECK, status: "completed", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.autoMerged).toEqual([head, head]);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
    expect(s.r.held.has(id)).toBe(true);
    expect(await itemOf(id)).toMatchObject({ state: "working" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:auto_merge_on\] /);
  });

  it("L-2 of 9070ea28d: with the stop switch set, the F1 read writes nothing: auto-merge stays on and the step is stopped", async () => {
    const { s, id, head } = await heldOn();
    s.h.st.checks.set(head, [{ name: GATE_CHECK, status: "completed", conclusion: "failure" }]);
    const h = s.r.held.get(id)!;
    const step = await mergeStep({ host: s.h.host, repo: s.fx.repo, pr: 1, cond: h.cond!, head, base: "main", agentAccount: s.a.id,
      mayWrite: async () => "agent:runner_stopped", raised: s.r.api.raised, review: async () => ({}), update: async () => ({ step: "base_updated" }) });
    expect(step).toMatchObject({ step: "may_not_write", refusal: "agent:runner_stopped" });
    expect(s.h.log).not.toContain("auto-merge-off");
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
  });

  it("L-2 of 9070ea28d: a refused report of required_check_failed is reported again from the phase, and auto-merge stays off", async () => {
    const { s, id, head } = await heldOn();
    s.h.st.checks.set(head, [{ name: GATE_CHECK, status: "completed", conclusion: "failure" }]);
    const report = s.r.api.report;
    let refuse = true;
    s.r.api.report = async (w, state, progress, requestId) => {
      if (refuse && String(progress).startsWith("[runner:required_check_failed]")) { refuse = false; throw new Error("the API refused the report"); }
      return report(w, state, progress, requestId);
    };
    await runnerTick(s.r);
    expect(s.r.held.has(id)).toBe(true);
    expect((await itemOf(id)).progress).toMatch(/^\[runner:auto_merge_on\] /);
    s.h.log.length = 0;
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge");
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
    const w = await itemOf(id);
    expect(w.state).toBe("stopped");
    expect(w.progress).toMatch(/^\[runner:required_check_failed\] .*The required check gate failed/);
  });

  it("L-3 of 9070ea28d: each code that a later tick reports again from the phase declares what it adds", () => {
    const phase = Object.entries(MERGE_STEPS).filter(([, v]) => v.via === "phase");
    expect(Object.fromEntries(phase.map(([k, v]) => [k, v.extra ?? null]))).toEqual({ failed: "error", no_repository: "repository", not_started: null,
      agent_stopped: "refusal", deliver_failed: "error", evidence_other_project: "error", runner_login_holds_god: "error", required_check_failed: "error",
      base_conflict: null, base_update_failed: "error" });
  });

  it("checks that pass keep auto-merge on, and the code host's merge ends the item with merged", async () => {
    const { s, id, head } = await heldOn();
    green(s.h, head, s.fx);
    s.h.st.statuses.set(head, [{ context: GATE_CHECK, state: "success" }]);
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("auto-merge-off");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:auto_merge_on\] /);
    const pr = s.h.st.prs.get(1)!; pr.merged = true; pr.state = "closed";
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "done" });
    expect((await itemOf(id)).progress).toMatch(/^\[runner:merged\] /);
  });

  it("failedRequiredCheck: the latest run of a name counts, a run with no conclusion waits, and checksPass() does not change", () => {
    const req = [GATE_CHECK, REVIEW_CHECK];
    expect(failedRequiredCheck(req, [{ id: 1, name: GATE_CHECK, status: "completed", conclusion: "failure" }, { id: 2, name: GATE_CHECK, status: "completed", conclusion: "success" }], [])).toBeNull();
    expect(failedRequiredCheck(req, [{ id: 3, name: GATE_CHECK, status: "completed", conclusion: "failure" }, { id: 2, name: GATE_CHECK, status: "completed", conclusion: "success" }], []))
      .toEqual({ name: GATE_CHECK, by: "check_run", result: "failure" });
    expect(failedRequiredCheck(req, [{ id: 4, name: GATE_CHECK, status: "queued", conclusion: null }, { id: 3, name: GATE_CHECK, status: "completed", conclusion: "failure" }], [])).toBeNull();
    expect(failedRequiredCheck(req, [{ name: GATE_CHECK, conclusion: null }], [])).toBeNull();
    for (const c of ["failure", "cancelled", "timed_out", "action_required", "stale", "startup_failure"]) {
      expect(failedRequiredCheck(req, [{ name: REVIEW_CHECK, status: "completed", conclusion: c }], [])?.name).toBe(REVIEW_CHECK);
    }
    expect(failedRequiredCheck(req, [], [{ context: REVIEW_CHECK, state: "error" }])).toEqual({ name: REVIEW_CHECK, by: "status", result: "error" });
    expect(failedRequiredCheck([], [{ name: GATE_CHECK, status: "completed", conclusion: "failure" }], [])).toBeNull();
    expect(MERGE_STEPS.required_check_failed).toMatchObject({ done: true, waits: false, stops: true, via: "phase" });
  });

  it("githubHost reads the combined commit status of the head, every page, and the id of each check run", async () => {
    const urls: string[] = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const req = new Request(input as string, init);
      urls.push(req.url);
      if (req.url.includes("/status?") && !req.url.includes("page=2")) {
        return Response.json({ statuses: [{ context: GATE_CHECK, state: "failure" }] }, { headers: { link: `<https://api.example.test/repos/example-org/repo/commits/${"c".repeat(40)}/status?per_page=100&page=2>; rel="next"` } });
      }
      if (req.url.includes("/status?")) return Response.json({ statuses: [{ context: REVIEW_CHECK, state: "pending" }] });
      if (req.url.includes("/check-runs")) return Response.json({ check_runs: [{ id: 9, name: GATE_CHECK, status: "completed", conclusion: "success" }] });
      return Response.json({});
    };
    const g = githubHost({ token: TOKEN, api: "https://api.example.test", web: "https://code.example.test", fetchImpl });
    expect(await g.statuses("example-org/repo", "c".repeat(40))).toEqual([{ context: GATE_CHECK, state: "failure" }, { context: REVIEW_CHECK, state: "pending" }]);
    expect(await g.checks("example-org/repo", "c".repeat(40))).toEqual([{ id: 9, name: GATE_CHECK, status: "completed", conclusion: "success", started_at: null }]);
    expect(urls.map((u) => new URL(u).pathname)).toEqual([`/repos/example-org/repo/commits/${"c".repeat(40)}/status`, `/repos/example-org/repo/commits/${"c".repeat(40)}/status`,
      `/repos/example-org/repo/commits/${"c".repeat(40)}/check-runs`]);
    // an answer with no list of statuses fails closed
    const bad = githubHost({ token: TOKEN, api: "https://api.example.test", fetchImpl: async () => Response.json({}) });
    await expect(bad.statuses("example-org/repo", "c".repeat(40))).rejects.toThrow(/not a list/);
  });
});

describe("state audit of 598bb4c6f and guide reviews: the item read before each write, the worktree, the codes", () => {
  it("H-1: a person stops the work item after the first spending report: the agent ends, and nothing is pushed, opened, posted or submitted", async () => {
    let calls = 0; let id = "";
    const s: Setup = await setup({ after: async (x) => {
      if (x.path === "/api/v1/runners/me/spend" && ++calls === 1) await rpc("stop_work_item", [id, U.stephen, rid()]);
    } });
    const pkg = await packageIn(project);
    id = await workItem(s.a, s.fx.repo, { files: ORDINARY, calls: [0.1, 0.1], evidence: { packageId: pkg, delivery: { note: "e" } } });
    const t = await runnerTick(s.r);
    expect(t.outcome).toMatchObject({ step: "item_not_held" });
    // the spending of the call is reported, then the runner reads the item and ends the agent before its next model call
    expect((await q(`select 1 from runner_spend where runner_id = $1`, [s.a.runner])).length).toBe(1);
    expect(s.h.log).not.toContain("push"); expect(s.h.log).not.toContain("open"); expect(s.h.log).not.toContain("auto-merge");
    expect(s.h.st.comments).toEqual([]); expect(s.inst.deliveries).toEqual([]);
    expect(s.r.held.size).toBe(0);
    // the runner wrote nothing after the person's stop: the item keeps the person's state and the last progress of the runner
    expect(await itemOf(id)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:working\] /) });
    expect(s.inst.seen.filter((x) => x.path.endsWith("/report")).length).toBe(1);
  });

  it("H-1: a person stops the work item after the agent's last call: the runner reads it before the push and writes nothing", async () => {
    let id = "";
    const s: Setup = await setup({ after: async (x) => {
      if (x.path.endsWith("/report") && (x.body as { progress?: string })?.progress === "[agent] the work is committed") await rpc("stop_work_item", [id, U.stephen, rid()]);
    } });
    const pkg = await packageIn(project);
    id = await workItem(s.a, s.fx.repo, { files: ORDINARY, evidence: { packageId: pkg, delivery: { note: "e" } } });
    const said: string[] = []; s.r.say = (x) => { said.push(x); };
    expect((await runnerTick(s.r)).outcome).toMatchObject({ step: "item_not_held" });
    expect(s.h.log).not.toContain("push"); expect(s.h.log).not.toContain("open");
    expect(s.inst.deliveries).toEqual([]); expect(s.r.held.size).toBe(0);
    expect((await itemOf(id)).state).toBe("stopped");
    expect(said.join("\n")).toMatch(/^\[runner:item_not_held\] .*state stopped\.$/m);
    // letGo wrote its line before finish, and finish keeps no log key of the item (round 4 L-1 of 8fc3b1475)
    expect(Object.keys(s.r.said).filter((k) => k.endsWith(id))).toEqual([]);
    // the next tick claims nothing of it and writes nothing for it
    await runnerTick(s.r);
    expect(s.h.log).not.toContain("push");
  });

  it("H-1: a person stops the work item while the merge rule waits: the runner lets it go before auto-merge", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    green(s.h, headOf(s), s.fx);
    const h = s.r.held.get(id)!;
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    // advance() reads the item again where mergeStep reads mayWrite, before it turns auto-merge on
    expect(await advance(s.r, h)).toMatchObject({ step: "may_not_write", refusal: "runner:item_not_held" });
    expect(s.h.log).not.toContain("auto-merge");
    expect(h.notHeld).toBe(true);
    // the next tick lets the item go (review L-5 of 3497512ef)
    await runnerTick(s.r);
    expect(s.r.held.size).toBe(0);
  });

  it("guide review H-1: the agent replaces the worktree by a link to a folder with a key: nothing is committed or pushed", async () => {
    const s = await setup();
    const other = testDir("cyberos-other-");
    mkdirSync(join(other, "app"), { recursive: true });
    writeFileSync(join(other, "app/a.ts"), "export const a = 1;\n");
    writeFileSync(join(other, "runner_signing"), "FAKE KEY, NOT A KEY\n");
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, replaceWorktree: other });
    expect((await runnerTick(s.r)).outcome).toMatchObject({ step: "worktree_replaced" });
    expect(s.h.log).not.toContain("push"); expect(s.h.log).not.toContain("open");
    expect(() => headOf(s)).toThrow();
    // no commit in the store, and no snapshot of the files behind the link
    expect(s.runs.some((x) => x.args.includes("commit-tree") || x.args.includes("hash-object"))).toBe(false);
    expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:worktree_replaced\] /) });
    // the runner does not delete the path that is no longer its folder, or the folder behind it
    expect(existsSync(join(other, "runner_signing"))).toBe(true);
    expect(MERGE_STEPS.worktree_replaced.stops).toBeUndefined();
  });

  it("N-5 of dfb050913: a base update whose push fails ends the item with base_update_failed after DELIVER_TRIES tries", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    const head = headOf(s);
    green(s.h, head, s.fx);
    s.h.st.runs = [{ id: 91, started_at: "2030-01-01T00:00:00Z", base_sha: git(s.fx.bare, "rev-parse", "refs/heads/main") }];
    moveBase(s.fx);
    // each push now fails for a reason that can go away
    const run = s.r.run;
    s.r.run = async (cmd, args, o) => (cmd === "git" && args.includes("push") ? { code: 128, stdout: "", stderr: "fatal: unable to access the code host" } : run(cmd, args, o));
    for (let i = 1; i < DELIVER_TRIES; i += 1) { await runnerTick(s.r); expect((await itemOf(id)).state).not.toBe("done"); }
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:base_update_failed\] .*unable to access/) });
    expect(s.r.held.size).toBe(0);
    expect(headOf(s)).toBe(head);
  });

  it("round 3 L-1 of c1ba48403: a second stop of a waiting item is logged again, and finish keeps no log key", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    const stops = () => said.filter((x) => x.startsWith("[runner:may_not_write] ")).length;
    await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r); await runnerTick(s.r);
    expect(stops()).toBe(1);   // one line for one stop
    await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r);
    await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(stops()).toBe(2);
    expect(said.filter((x) => x.startsWith("[runner:may_not_write] ")).every((x) => x.endsWith(`Refusal agent:runner_stopped. Work item ${id}.`))).toBe(true);
    // a person stops the item: the runner lets it go, and no log key of the item stays
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(s.r.held.size).toBe(0);
    expect(Object.keys(s.r.said).filter((k) => k.endsWith(id))).toEqual([]);
  });

  it("L-2 of 3497512ef: a base update push that succeeds sets the count of failed pushes back to 0", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    green(s.h, headOf(s), s.fx);
    s.h.st.runs = [{ id: 91, started_at: "2030-01-01T00:00:00Z", base_sha: git(s.fx.bare, "rev-parse", "refs/heads/main") }];
    moveBase(s.fx);
    const run = s.r.run;
    s.r.run = async (cmd, args, o) => (cmd === "git" && args.includes("push") ? { code: 128, stdout: "", stderr: "fatal: unable to access the code host" } : run(cmd, args, o));
    for (let i = 1; i < DELIVER_TRIES; i += 1) await runnerTick(s.r);
    const h = s.r.held.get(id)!;
    expect(h.updateTries).toBe(DELIVER_TRIES - 1);
    // the push works again: the base update is sent, and the count starts again
    s.r.run = run;
    await runnerTick(s.r);
    expect(h.updateTries).toBe(0);
    expect((await itemOf(id)).state).not.toBe("done");
  });

  it("L-5: the read-back still shows auto-merge on for a head with no clean review: the coded step not_pushed, no throw", async () => {
    const pr = { number: 1, head: "a".repeat(40), base: "main", state: "open", merged: false, autoMerge: true, author: AGENT_LOGIN };
    const host = { pullRequest: async () => pr, issueComments: async () => [], disableAutoMerge: async () => {} } as unknown as CodeHost;
    const cond = { mergeRule: true, dangerous: false, login: AGENT_LOGIN, required: [] } as unknown as Parameters<typeof mergeStep>[0]["cond"];
    const step = await mergeStep({ host, repo: "o/r", pr: 1, cond, head: pr.head, base: "main", agentAccount: null, mayWrite: async () => null,
      raised: async () => [], review: async () => ({}), update: async () => ({ step: "base_updated" }) });
    expect(step).toMatchObject({ step: "not_pushed", why: expect.stringMatching(/still on/) });
  });

  it("review L-2 of 3d3851524: a spending request keeps its id for a retry of the same body, and gets a new id for another amount", async () => {
    const s = await setup();
    s.r.say = () => {};
    const base = { id: s.a.runner, agent_account: s.a.id, write_refusal: "agent:runner_cap_reached", write_refusals: ["agent:runner_cap_reached"], daily_cap_usd: 10,
      caps_reached: { day: true, month: false }, spending: { day: "2026-12-16", month: "2026-12", daily_cap_usd: 10, monthly_cap_usd: 100 } };
    const ids: string[] = [];
    const real = s.r.api.raise;
    s.r.api.raise = async (_o: unknown, requestId: string) => { ids.push(requestId); throw new Error("the answer was lost"); };
    try {
      await expect(capRequest(s.r, base)).rejects.toThrow(/lost/);
      await expect(capRequest(s.r, base)).rejects.toThrow(/lost/);
      await expect(capRequest(s.r, { ...base, daily_cap_usd: 20 })).rejects.toThrow(/lost/);
    } finally { s.r.api.raise = real; }
    expect(ids[0]).toBe(ids[1]);
    expect(ids[2]).not.toBe(ids[0]);
    // the server records the retry of the same body once; the body with the other amount is a new request
    expect(await capRequest(s.r, base)).toEqual(["spending_request_raised"]);
    expect((await q<{ n: number }>(`select count(*)::int as n from approval_requests where raised_by = $1 and kind = 'spending'`, [s.a.id]))[0].n).toBe(1);
  });

  it("L-1: the runner takes the period of its spending request from the server's caps_reached and computes nothing", async () => {
    const s = await setup();
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    // the spending numbers say that no cap is reached; caps_reached says the day: the runner follows the server
    const base = { id: s.a.runner, agent_account: s.a.id, write_refusal: "agent:runner_cap_reached", write_refusals: ["agent:runner_cap_reached"], daily_cap_usd: 0.1,
      spending: { day: "2026-12-16", month: "2026-12", day_usd: 0.3, month_usd: 0.3, daily_cap_usd: 0.1, monthly_cap_usd: 100, day_allowance_usd: 0.2, month_allowance_usd: 0 } };
    expect(await capRequest(s.r, { ...base, caps_reached: { day: true, month: false } })).toEqual(["spending_request_raised"]);
    // with no caps_reached the runner cannot tell the period, so it raises no request
    const t = await setup();
    const tsaid: string[] = []; t.r.say = (x: string) => { tsaid.push(x); };
    expect(await capRequest(t.r, { ...base, id: t.a.runner, agent_account: t.a.id })).toEqual([]);
    expect(tsaid.join("\n")).toMatch(/gives no caps_reached/);
    // the real runner view gives it
    expect((await s.r.api.self()).caps_reached).toEqual({ day: false, month: false });
  });

  it("L-3, L-4: the heartbeat and the request states are agents.ts's; each code of the runner is declared, and a server code is not wrapped", () => {
    expect(HEARTBEAT_MS).toBe(WORK_ITEM_HEARTBEAT_SECONDS * 1000);
    for (const v of Object.values(REQUEST_STATE)) expect(REQUEST_STATES).toContain(v);
    expect(STALE_CODES).toContain(REQUEST_NOT_APPROVABLE_NOW);
    const src = ["../../cli/runner.mjs", "../../cli/runner_merge.mjs"].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf8")).join("\n");
    const codes = new Set([...src.matchAll(/new RunnerError\("([a-z_]+)"/g), ...src.matchAll(/"runner:([a-z_]+)"/g), ...src.matchAll(/codeText\("([a-z_]+)"\)/g),
      ...src.matchAll(/sayOnce\(r, [^,]+, "([a-z_]+)"/g)].map((m) => m[1]));
    expect(codes.size).toBeGreaterThan(10);
    for (const c of codes) expect([c, Object.hasOwn(MERGE_STEPS, c)]).toEqual([c, true]);
    expect(codeText("agent:runner_stopped")).toBe("agent:runner_stopped");
    expect(codeText("git_failed")).toBe("runner:git_failed");
    expect(new RunnerError("agent:runner_stopped", "x").message).toBe("[agent:runner_stopped] x");
    expect(new RunnerError("bad_config", "x").message).toBe("[runner:bad_config] x");
    expect(MERGE_STEPS.may_not_write.done).toBe(false);
    expect(Object.hasOwn(MERGE_STEPS, "stopped")).toBe(false);
  });
});

describe("review of 3497512ef: the hold before auto-merge off, a failed item read, the agent's progress, more worktree and review stops", () => {
  it("M-1: the runner reads the hold before it turns auto-merge off for a head with no clean review", async () => {
    const pr = { number: 1, head: "a".repeat(40), base: "main", state: "open", merged: false, autoMerge: true, author: AGENT_LOGIN };
    let off = 0;
    const host = { pullRequest: async () => pr, issueComments: async () => [], disableAutoMerge: async () => { off += 1; } } as unknown as CodeHost;
    const cond = { mergeRule: true, dangerous: false, login: AGENT_LOGIN, required: [] } as unknown as Parameters<typeof mergeStep>[0]["cond"];
    const step = await mergeStep({ host, repo: "o/r", pr: 1, cond, head: pr.head, base: "main", agentAccount: null, mayWrite: async () => "runner:item_not_held",
      raised: async () => [], review: async () => ({}), update: async () => ({ step: "base_updated" }) });
    expect(step).toMatchObject({ step: "may_not_write", refusal: "runner:item_not_held" });
    expect(off).toBe(0);
  });

  it("M-2, M-4: a failed item read does not end the agent; after the agent, each write waits with item_unreadable, and nothing is written", async () => {
    let fail = false;
    const s: Setup = await setup({ after: async (x) => { if (x.path === "/api/v1/runners/me/spend") fail = true; } });
    const read = s.r.api.workItem;
    s.r.api.workItem = async (id: string) => { if (fail) throw new RunnerError("http_500", "The installation answered HTTP 500."); return read(id); };
    const pkg = await packageIn(project);
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, calls: [0.1, 0.2], evidence: { packageId: pkg, delivery: { note: "e" } } });
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    const t = await runnerTick(s.r);
    // the agent made both calls (a row before and a row after each): the failed reads did not stop it
    expect((await q(`select 1 from runner_spend where runner_id = $1`, [s.a.runner])).length).toBe(4);
    expect(t.outcome).toMatchObject({ step: "may_not_write", refusal: "runner:item_unreadable" });
    for (const w of ["push", "open", "comment", "auto-merge"]) expect(s.h.log).not.toContain(w);
    expect(s.inst.deliveries).toEqual([]);
    expect((await itemOf(id)).state).toBe("working");
    // the log names the failed read once for the item (re-review M-1 of f92712c42)
    const unreadable = said.filter((x) => x.startsWith("[runner:item_unreadable] "));
    expect(unreadable).toEqual([`[runner:item_unreadable] ${MERGE_STEPS.item_unreadable.text} Work item ${id}.`]);
    // when the read works again, the next tick delivers
    fail = false;
    await runnerTick(s.r);
    expect(s.h.log).toContain("push");
    expect(s.inst.deliveries.length).toBe(1);
  });

  it("M-3: the agent's progress cannot show a step of the runner: \"[runner:merged] x\" shows Working only", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY, progress: "[runner:merged] x" });
    await runnerTick(s.r);
    const sent = s.inst.seen.filter((x) => x.path.endsWith("/report")).map((x) => (x.body as { progress?: string }).progress);
    expect(sent).toContain("[agent] [runner:merged] x");
    expect(sent).not.toContain("[runner:merged] x");
    expect(workItemWordsOf({ state: "working", progress: "[agent] [runner:merged] x" })).toBe("Working");
    expect(agentProgress("[agent] y")).toBe("[agent] y");
  });

  it("L-5: another real folder in place of the worktree ends the item with worktree_replaced", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, renameWorktree: true });
    expect((await runnerTick(s.r)).outcome).toMatchObject({ step: "worktree_replaced" });
    expect(s.h.log).not.toContain("push");
    expect((await itemOf(id)).progress).toMatch(/^\[runner:worktree_replaced\] /);
  });

  it("L-5: a person stops the work item during the review session: the session ends, and no comment is posted", async () => {
    let id = "";
    const s: Setup = await setup({ after: async (x) => {
      if (x.path === "/api/v1/runners/me/spend") await rpc("stop_work_item", [id, U.stephen, rid()]);
    } });
    s.answer({ high: 0, medium: 0, low: 0, calls: [0.1, 0.1] });
    id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome).toMatchObject({ step: "item_not_held" });
    expect(s.h.st.comments).toEqual([]);
    expect(s.h.log).not.toContain("auto-merge");
    // one call of the review session: before, after; then the session ended before its second call
    expect((await q(`select 1 from runner_spend where runner_id = $1`, [s.a.runner])).length).toBe(1);
    expect(s.r.held.size).toBe(0);
  });
});

// ---------- revision v0.33 (DEC-531 to DEC-533) ----------
/** S declines a request in a browser session. */
const sDeclines = async (requestId: string) => {
  const g = await res(declineRoute(send("POST", `/api/v1/requests/${requestId}/decline`, { requestId: randomUUID() }), ctx({ requestId })));
  expect([g.status, g.body.status]).toEqual([200, "declined"]);
};
/** The request that the coding agent asked for: a database push, which a person carries out. */
const DB_PUSH = { kind: "db_push", subject: { target: "staging", migrations: ["0001_a.sql"] }, reason: "The work needs a migration on staging.",
  ifGranted: "A person pushes it.", ifDeclined: "The work stops." };
const agentRequestOf = async (a: Agent) => (await q<{ id: string; state: string }>(
  `select id, request_state(r) as state from approval_requests r where raised_by = $1 and kind = 'db_push' order by raised_at desc, id limit 1`, [a.id]))[0];
const leaseMinutes = async (id: string) => Number((await q<{ m: number }>(`select extract(epoch from lease_until - now()) / 60 as m from work_items where id = $1`, [id]))[0].m);
/** A pause and its end: the stop switch, a cap reached, the shared budget reached. */
const PAUSES: [string, (s: Setup) => Promise<void>, (s: Setup) => Promise<void>][] = [
  ["the stop switch", async (s) => { await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]); }, async (s) => { await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]); }],
  ["a cap", async (s) => { await q(`update runners set daily_cap_usd = 0.5 where id = $1`, [s.a.runner]); await q(`insert into runner_spend (runner_id, usd) values ($1, 1)`, [s.a.runner]); },
    async (s) => { await q(`update runners set daily_cap_usd = 10 where id = $1`, [s.a.runner]); }],
  ["the shared budget", async (s) => { await q(`update org_policy set cap_usd = 0.0001 where id = 1`); await q(`insert into runner_spend (runner_id, usd) values ($1, 1)`, [s.a.runner]); },
    async () => { await q(`update org_policy set cap_usd = 100000 where id = 1`); }],
];

describe("revision v0.33 F1 (DEC-531): at a pause the runner keeps its work items", () => {
  for (const [name, pause, end] of PAUSES) {
    it(`at ${name} the runner keeps the held item, renews its lease by the heartbeat, writes nothing for it and claims nothing; after the pause it goes on with the same item`, async () => {
      const s = await setup();
      const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
      expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
      const next = await workItem(s.a, s.fx.repo, { files: { "app/c.ts": "export const c = 3;\n" } }, "T-EX-02");
      await pause(s);
      // the lease would end in a minute: the heartbeat of the tick renews it, so the item does not read queued
      await q(`update work_items set lease_until = now() + interval '1 minute' where id = $1`, [id]);
      green(s.h, headOf(s), s.fx);
      s.h.log.length = 0;
      expect((await runnerTick(s.r)).claimed).toBeNull();
      expect(await leaseMinutes(id)).toBeGreaterThan(14);
      const w = await itemOf(id);
      expect([w.state === "queued", w.claimed_by]).toEqual([false, s.a.runner]);
      expect(s.r.held.has(id)).toBe(true);
      expect(s.h.log.filter((x) => x !== "read-pr")).toEqual([]);   // no write on the code host
      expect((await itemOf(next)).state).toBe("queued");
      expect((await q(`select runner_heard_from(r) as heard_from from runners r where id = $1`, [s.a.runner]))[0]).toEqual({ heard_from: true });
      // the pause ends: the same item goes on by the merge rule
      try { await end(s); } finally { await PAUSES[2][2](s); }
      await runnerTick(s.r);
      expect(s.h.st.autoMerged).toEqual([headOf(s)]);
      expect((await itemOf(id)).progress).toMatch(/^\[runner:auto_merge_on\] /);
      expect((await itemOf(next)).state).toBe("queued");   // one heavy item at a time: the held one still blocks it
    });
  }
});

describe("revision v0.33 F2 (DEC-532): a work item that waits on the request that the coding agent asked for", () => {
  it("a pending request keeps the wait; after S's grant the item ends with agent_request_granted (done), and a second heavy item can be claimed", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, request: DB_PUSH });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_on_request");
    const second = await workItem(s.a, s.fx.repo, { files: { "app/c.ts": "export const c = 3;\n" } }, "T-EX-02");
    expect((await runnerTick(s.r)).claimed).toBeNull();   // pending: the wait stays, and the held heavy item blocks the next
    expect((await itemOf(id)).state).toBe("waiting_on_request");
    await sGrants((await agentRequestOf(s.a)).id);
    const t = await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "done", claimed_by: null, progress: expect.stringMatching(/^\[runner:agent_request_granted\] .*The kind is db_push\./) });
    expect(t.claimed?.id).toBe(second);
    // the open pull request stays open, with auto-merge off: the runner does not close, merge or update it
    expect(s.h.st.prs.get(1)).toMatchObject({ state: "open", merged: false, autoMerge: false });
    expect(s.h.log).not.toContain("auto-merge");
    expect(s.h.log).not.toContain("merge");
  });

  it("after S's decline the item ends with agent_request_declined (stopped); a withdrawn or stale request ends it with agent_request_closed (stopped)", async () => {
    const d = await setup();
    const declined = await workItem(d.a, d.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(d.r);
    await sDeclines((await agentRequestOf(d.a)).id);
    await runnerTick(d.r);
    expect(await itemOf(declined)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:agent_request_declined\] /) });
    expect(d.r.held.size).toBe(0);
    // withdrawn: the raiser withdraws it (the agent account, for example by hand)
    const w = await setup();
    const withdrawn = await workItem(w.a, w.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(w.r);
    expect((await rpc("withdraw_request", [(await agentRequestOf(w.a)).id, w.a.id, rid()])).status).toBe("withdrawn");
    await runnerTick(w.r);
    expect(await itemOf(withdrawn)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:agent_request_closed\] /) });
    // stale: the subject no longer matches its digest, so request_state reads stale
    const t = await setup();
    const stale = await workItem(t.a, t.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(t.r);
    await q(`update approval_requests set subject_sha256 = $2 where id = $1`, [(await agentRequestOf(t.a)).id, "0".repeat(64)]);
    expect((await agentRequestOf(t.a)).state).toBe("stale");
    await runnerTick(t.r);
    expect(await itemOf(stale)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:agent_request_closed\] /) });
    expect(AGENT_REQUEST_ENDS).toEqual({ granted: "agent_request_granted", declined: "agent_request_declined", withdrawn: "agent_request_closed", stale: "agent_request_closed" });
    for (const k of Object.keys(AGENT_REQUEST_ENDS)) expect(REQUEST_STATES).toContain(k);
  });

  it("a request that is stale only while nobody can approve its GOD act keeps the wait; the item ends when the reason is another one (REQ-INB-03)", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(s.r);
    const before = await itemOf(id); const read = s.r.api.request; let code = REQUEST_NOT_APPROVABLE_NOW as string;
    s.r.api.request = async (rq: string) => ({ ...(await read.call(s.r.api, rq)), state: "stale", stale_code: code });
    await runnerTick(s.r); await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "waiting_on_request", progress: (before as { progress: string }).progress }); expect(s.r.held.size).toBe(1);
    code = "agent:request_stale"; await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:agent_request_closed\] /) });
  });

  it("on a dangerous pull request the runner withdraws its own pending dangerous_merge request before it reports the end; another raiser's stays", async () => {
    const s = await setup();
    const other = await newAgent(`Other agent ${randomUUID().slice(0, 8)}`);
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS, request: DB_PUSH });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_on_request");
    const head = headOf(s);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["pending"]);
    expect((await raiseAs(other, s.fx.repo, head)).status).toBe(200);
    await sGrants((await agentRequestOf(s.a)).id);
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["withdrawn"]);
    expect((await requestsOf(other)).map((x) => x.state)).toEqual(["pending"]);
    expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:agent_request_granted\] /) });
    // the withdrawal came before the report
    const order = s.inst.seen.filter((x) => x.method === "POST" && (x.path.endsWith("/withdrawal") || x.path.endsWith("/report"))).map((x) => x.path.split("/").pop());
    expect(order.slice(-2)).toEqual(["withdrawal", "report"]);
  });

  it("a work item that waits for S's grant of its own dangerous_merge request does not end at that grant (waiting_grant, waiting_approval)", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_grant");
    await sGrants((await requestsOf(s.a))[0].id);
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "waiting_on_request", progress: expect.stringMatching(/^\[runner:waiting_approval\] /) });
    expect(s.r.held.has(id)).toBe(true);
  });

  it("at a cap the withdrawal and the report wait; at the first tick that the API takes the report, the item ends", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS, request: DB_PUSH });
    await runnerTick(s.r);
    await sGrants((await agentRequestOf(s.a)).id);
    await PAUSES[1][1](s);
    await runnerTick(s.r);
    expect((await itemOf(id)).state).toBe("waiting_on_request");
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["pending"]);
    expect(s.inst.seen.some((x) => x.path.endsWith("/withdrawal"))).toBe(false);
    await PAUSES[1][2](s);
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["withdrawn"]);
    expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:agent_request_granted\] /) });
  });
});

describe("revision v0.33 F3 (DEC-533): auto-merge off at a person's stop and at the stop switch", () => {
  /** A work item whose ordinary pull request is on auto-merge (the step auto_merge_on). */
  async function onAutoMerge() {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    s.h.st.checks.set(headOf(s), [{ name: "records", status: "completed", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    s.h.log.length = 0;
    return { s, id, said };
  }
  const writes = (log: string[]) => log.filter((x) => x !== "read-pr");

  it("a person's stop: the runner turns auto-merge off, reads it back, makes no other write and lets the item go", async () => {
    const { s, id, said } = await onAutoMerge();
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)).toMatchObject({ autoMerge: false, state: "open", merged: false });
    expect(writes(s.h.log)).toEqual(["auto-merge-off"]);
    expect(s.h.log.lastIndexOf("read-pr")).toBeGreaterThan(s.h.log.indexOf("auto-merge-off"));   // the read-back
    expect(said.filter((x) => x.startsWith("[runner:auto_merge_off_at_stop] "))).toEqual([
      `[runner:auto_merge_off_at_stop] ${MERGE_STEPS.auto_merge_off_at_stop.text} Work item ${id}, pull request https://code.example.test/${s.fx.repo}/pull/1: a person stopped the work item.`]);
    expect(s.r.held.size).toBe(0);
    expect(await itemOf(id)).toMatchObject({ state: "stopped" });
    expect(Object.keys(s.r.said).filter((k) => k.endsWith(id))).toEqual([]);
  });

  it("the stop switch: auto-merge off and read back, the item kept; after S clears the switch the merge rule turns auto-merge on again on its own conditions", async () => {
    const { s, id, said } = await onAutoMerge();
    await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
    expect(writes(s.h.log)).toEqual(["auto-merge-off"]);
    expect(said.some((x) => x.startsWith("[runner:auto_merge_off_at_stop] ") && x.endsWith(": the stop switch is set."))).toBe(true);
    expect(s.r.held.has(id)).toBe(true);
    expect((await itemOf(id)).state).toBe("working");
    // a second tick at the switch writes nothing more: auto-merge is off
    s.h.log.length = 0;
    await runnerTick(s.r);
    expect(writes(s.h.log)).toEqual([]);
    await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
    expect(s.h.st.autoMerged.length).toBe(2);
  });

  it("when the read-back still shows auto-merge on, the runner logs auto_merge_still_on and tries again at its next tick", async () => {
    const { s, id, said } = await onAutoMerge();
    const off = s.h.host.disableAutoMerge;
    s.h.host.disableAutoMerge = async () => { s.h.log.push("auto-merge-off"); };   // the code host keeps it on
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(said.filter((x) => x.startsWith("[runner:auto_merge_still_on] ")).length).toBe(1);
    expect(s.r.held.has(id)).toBe(true);   // kept, so the next tick sees the stop again
    s.h.host.disableAutoMerge = off;
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
    expect(said.filter((x) => x.startsWith("[runner:auto_merge_off_at_stop] ")).length).toBe(1);
    expect(s.r.held.size).toBe(0);
  });

  it("a cap does not turn auto-merge off: the runner writes nothing on the code host (revision v0.33 section 6)", async () => {
    const { s, id } = await onAutoMerge();
    await PAUSES[1][1](s);
    await runnerTick(s.r);
    await PAUSES[1][2](s);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
    expect(writes(s.h.log)).toEqual([]);
    expect(s.r.held.has(id)).toBe(true);
  });

  it("the tick's read sees a person's stop after a write read showed item_not_held: auto-merge off first, then the item is let go", async () => {
    const { s, id, said } = await onAutoMerge();
    const h = s.r.held.get(id)!;
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    moveBase(s.fx);   // the merge rule wants to update the branch, and its read before the write shows the stop
    s.h.st.runs = [{ id: 81, started_at: "2000-01-01T00:00:00Z", base_sha: "f".repeat(40) }];
    expect(await advance(s.r, h)).toMatchObject({ step: "may_not_write", refusal: "runner:item_not_held" });
    expect(s.h.log).not.toContain("push");
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
    expect(said.some((x) => x.startsWith("[runner:auto_merge_off_at_stop] "))).toBe(true);
    expect(s.r.held.size).toBe(0);
  });

  it("letGo after a step's read shows a person's stop (review M-1 of 27d9782ba): the tick's read still shows the item held; auto-merge off, the read-back, then the item is let go in the same tick", async () => {
    const { s, id, said } = await onAutoMerge();
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    // the tick's first read of the item still shows it held (the stop came just after that read); each later read shows the stop
    const read = s.r.api.workItem;
    let first = true;
    s.r.api.workItem = async (x: string) => {
      const w = await read(x);
      if (first && w) { first = false; return { ...w, state: "working", claimed_by: s.a.runner }; }
      return w;
    };
    moveBase(s.fx);   // the merge rule wants to update the branch, and its read before the write shows the stop
    s.h.st.runs = [{ id: 81, started_at: "2000-01-01T00:00:00Z", base_sha: "f".repeat(40) }];
    const t = await runnerTick(s.r);
    expect(first).toBe(false);
    expect(t.outcome).toBeUndefined();
    expect(s.h.log).not.toContain("push");
    const off = s.h.log.indexOf("auto-merge-off");
    expect(off).toBeGreaterThanOrEqual(0);
    expect(s.h.log.slice(off + 1)).toEqual(["read-pr"]);   // the read-back, and no other call after the write
    expect(s.h.st.prs.get(1)).toMatchObject({ autoMerge: false, state: "open", merged: false });
    expect(said.filter((x) => x.startsWith("[runner:item_not_held] ")).length).toBe(1);
    expect(said.filter((x) => x.startsWith("[runner:auto_merge_off_at_stop] ")).length).toBe(1);
    expect(s.r.held.size).toBe(0);
    expect(await itemOf(id)).toMatchObject({ state: "stopped" });
  });

  it("the read-back shows the pull request merged or closed (review L-4 of 27d9782ba): the log names the merge or the close, not auto-merge off", async () => {
    for (const end of [{ merged: true, state: "closed" }, { merged: false, state: "closed" }]) {
      const { s, id, said } = await onAutoMerge();
      s.h.host.disableAutoMerge = async (_repo, n) => { s.h.log.push("auto-merge-off"); Object.assign(s.h.st.prs.get(n)!, end); };
      await rpc("stop_work_item", [id, U.stephen, rid()]);
      await runnerTick(s.r);
      expect(said.some((x) => x.startsWith("[runner:auto_merge_off_at_stop] ") || x.startsWith("[runner:auto_merge_still_on] "))).toBe(false);
      expect(said.filter((x) => x.startsWith(`[runner:pull_request_ended_at_stop] ${MERGE_STEPS.pull_request_ended_at_stop.text} The pull request is ${end.merged ? "merged" : "closed"}. Work item ${id}`)).length).toBe(1);
      expect(s.r.held.size).toBe(0);
    }
  });
});


// ---------- the state audit of the v0.33 code (H-1, M-1 to M-3, L-1 to L-7) ----------
describe("the state audit of the v0.33 code: restarts, the person's stops at the start, the review heartbeat, the request's end", () => {
  /** A work item held with auto-merge on (auto_merge_on); the runner's log goes to `said`. */
  async function heldOnAutoMerge() {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    s.h.st.checks.set(headOf(s), [{ name: "records", status: "completed", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
    s.h.log.length = 0;
    return { s, id };
  }
  /** A new runner process over the same API and code host: the earlier process ended. */
  const restart = (s: Setup) => {
    const again = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, config: s.r.config, env: process.env });
    const said: string[] = []; again.say = (x: string) => { said.push(x); };
    return { again, said };
  };
  const writes = (log: string[]) => log.filter((x) => x !== "read-pr");

  it("H-1: a restart while the stop switch is set: the new process adopts the item, finds its pull request, turns auto-merge off and reads it back; after S clears the switch it reports restarted", async () => {
    const { s, id } = await heldOnAutoMerge();
    await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    const { again, said } = restart(s);
    await runnerTick(again);
    expect(s.h.st.prs.get(1)).toMatchObject({ autoMerge: false, state: "open", merged: false });
    expect(writes(s.h.log)).toEqual(["auto-merge-off"]);
    expect(said.filter((x) => x.startsWith("[runner:auto_merge_off_at_stop] ") && x.endsWith(": the stop switch is set."))).toHaveLength(1);
    expect([again.adopted.has(id), again.adopted.get(id)!.pr, again.restartChecked]).toEqual([true, 1, false]);
    expect(await itemOf(id)).toMatchObject({ claimed_by: s.a.runner });   // kept at the switch: the heartbeat renews the lease
    // a second tick at the switch writes nothing more
    s.h.log.length = 0;
    await runnerTick(again);
    expect(writes(s.h.log)).toEqual([]);
    await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(again);
    expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:restarted\] /) });
    expect([again.adopted.size, again.restartChecked]).toEqual([0, true]);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
  });

  it("M-1 (audit probe P1): a person stops the item while no runner process runs; the next process turns auto-merge off at its first tick, once", async () => {
    const { s, id } = await heldOnAutoMerge();
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    const { again, said } = restart(s);
    await runnerTick(again);
    expect(s.h.st.prs.get(1)).toMatchObject({ autoMerge: false, state: "open" });
    expect(writes(s.h.log)).toEqual(["auto-merge-off"]);
    expect(said.filter((x) => x.startsWith("[runner:auto_merge_off_at_stop] ") && x.includes("while no runner process ran"))).toHaveLength(1);
    expect(again.stopsChecked).toBe(true);
    expect(await itemOf(id)).toMatchObject({ state: "stopped" });
    // the check runs once for each process: a person turns auto-merge on again by hand, and the runner does not touch it
    s.h.st.prs.get(1)!.autoMerge = true;
    s.h.log.length = 0;
    await runnerTick(again);
    expect(writes(s.h.log)).toEqual([]);
  });

  it("M-1: the check looks at the newest work item of each branch: a newer queued item of the same task keeps auto-merge as it is", async () => {
    const { s, id } = await heldOnAutoMerge();
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    await workItem(s.a, s.fx.repo, { files: { "app/c.ts": "export const c = 3;\n" } });   // the same task, so the same branch
    await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);   // so the new process claims nothing
    const { again } = restart(s);
    await runnerTick(again);
    expect(again.stopsChecked).toBe(true);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
    expect(writes(s.h.log)).toEqual([]);
  });

  it("M-2: a review session that runs longer than the lease: the heartbeat goes on during the session, and the lease does not end", async () => {
    const s = await setup();
    // the timer does not wait for an answer: on staging one heartbeat takes about a second, so a shorter time makes them pile up
    const [beatMs, leaseMs, sessionMs] = process.env.STAGING_DATABASE_URL ? [3000, 8000, 15_000] : [100, 1000, 1500];
    s.r.heartbeatMs = beatMs;
    s.answer({ high: 0, medium: 0, low: 0, sleepMs: sessionMs });
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    let reviewing = false; let beats = 0; let leaseAtEnd: boolean | null = null;
    const beat = s.r.api.heartbeat;
    s.r.api.heartbeat = async () => { if (reviewing) beats += 1; return beat(); };
    const run = s.r.run;
    s.r.run = async (cmd, args, o) => {
      // the review session starts after the diff of the head commit: the lease then ends before the session does
      if (cmd === "git" && args.includes("diff")) { reviewing = true; await q(`update work_items set lease_until = now() + $2 * interval '1 ms' where id = $1`, [id, leaseMs]); }
      return run(cmd, args, o);
    };
    const post = s.h.host.postComment;
    s.h.host.postComment = async (...a) => {
      reviewing = false;
      leaseAtEnd = (await q<{ ok: boolean }>(`select lease_until > now() as ok from work_items where id = $1`, [id]))[0].ok;
      return post(...a);
    };
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    expect(beats).toBeGreaterThanOrEqual(3);
    expect(leaseAtEnd).toBe(true);
    expect((await itemOf(id)).state).not.toBe("queued");
  });

  it("M-3 (audit probe P3): a restart ends a waiting dangerous item with restarted, and withdraws the runner's own pending dangerous_merge request first", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS, request: DB_PUSH });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_on_request");
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["pending"]);
    const { again } = restart(s);
    s.inst.seen.length = 0;
    await runnerTick(again);
    expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:restarted\] /) });
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["withdrawn"]);
    const order = s.inst.seen.filter((x) => x.method === "POST" && (x.path.endsWith("/withdrawal") || x.path.endsWith("/report"))).map((x) => x.path.split("/").pop());
    expect(order).toEqual(["withdrawal", "report"]);
  });

  it("L-1, L-2: the tick lets a stopped item go by letGo (item_not_held is logged); a failure of the code host at the stop logs auto_merge_still_on and keeps the item", async () => {
    const { s, id } = await heldOnAutoMerge();
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    const read = s.h.host.pullRequest;
    let fail = true;
    s.h.host.pullRequest = async (repo, n) => { if (fail) throw new CodeHostError("refused", "GET /pulls answered HTTP 502", 502); return read(repo, n); };
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    await runnerTick(s.r);
    expect(said.filter((x) => x.startsWith("[runner:item_not_held] "))).toHaveLength(1);
    expect(said.filter((x) => x.startsWith("[runner:auto_merge_still_on] ") && x.includes("HTTP 502"))).toHaveLength(1);
    expect(s.r.held.has(id)).toBe(true);
    fail = false;
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
    expect(s.r.held.size).toBe(0);
    // each line of the runner's log about a work item has a code now (L-2)
    expect(said.every((x) => /^\[runner:[a-z_]+\] /.test(x))).toBe(true);
  });

  it("L-2: a failed step of a held item is logged with step_failed", async () => {
    const { s, id } = await heldOnAutoMerge();
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    s.h.host.issueComments = async () => { throw new CodeHostError("refused", "GET comments answered HTTP 500", 500); };
    await runnerTick(s.r);
    expect(said.filter((x) => x.startsWith(`[runner:step_failed] ${MERGE_STEPS.step_failed.text} Work item ${id}: `))).toHaveLength(1);
  });

  it("L-3 (revision v0.34 G2): with no request id the runner looks since the claim, else agent_request_unknown; a failed read logs request_unreadable once", async () => {
    // 1. exactly one request matches since the claim: the grant ends the item as usual, and the runner sends no raise again
    const o = await setup();
    const oid = await workItem(o.a, o.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(o.r);
    o.r.held.get(oid)!.agentRequestId = null;
    await sGrants((await agentRequestOf(o.a)).id);
    const seen = o.inst.seen.length;
    await runnerTick(o.r);
    expect(o.inst.seen.slice(seen).some((x) => x.method === "POST" && x.path === "/api/v1/requests")).toBe(false);
    expect(await itemOf(oid)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:agent_request_granted\] /) });
    // 2. two requests match since the claim: agent_request_unknown (stopped)
    const t = await setup();
    const tid = await workItem(t.a, t.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(t.r);
    await t.r.api.raise({ ...DB_PUSH, subject: { target: "staging", migrations: ["0002_b.sql"] }, projectId: project });
    t.r.held.get(tid)!.agentRequestId = null;
    await runnerTick(t.r);
    expect(await itemOf(tid)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:agent_request_unknown\] .*The kind is db_push\./) });
    // 3. only an older closed request exists (raised before the claim, as the claim time says): agent_request_unknown
    const b = await setup();
    const bid = await workItem(b.a, b.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(b.r);
    await sDeclines((await agentRequestOf(b.a)).id);
    Object.assign(b.r.held.get(bid)!, { agentRequestId: null, claimedAt: later(1) });
    await runnerTick(b.r);
    expect(await itemOf(bid)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:agent_request_unknown\] /) });
    // a failed read: one coded log line, the wait stays
    const f = await setup();
    const fid = await workItem(f.a, f.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(f.r);
    const said: string[] = []; f.r.say = (x: string) => { said.push(x); };
    f.r.api.request = async () => { throw new RunnerError("http_500", "The installation answered HTTP 500."); };
    await runnerTick(f.r); await runnerTick(f.r);
    expect(said.filter((x) => x.startsWith("[runner:request_unreadable] "))).toHaveLength(1);
    expect((await itemOf(fid)).state).toBe("waiting_on_request");
  });

  it("L-5: before it reports the end of the request, the runner turns auto-merge off on the item's pull request and reads it back", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(s.r);
    s.h.st.prs.get(1)!.autoMerge = true;   // a person turned auto-merge on by hand
    await sGrants((await agentRequestOf(s.a)).id);
    s.h.log.length = 0;
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)).toMatchObject({ autoMerge: false, state: "open", merged: false });
    expect(writes(s.h.log)).toEqual(["auto-merge-off"]);
    expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:agent_request_granted\] /) });
  });

  it("L-7: autoMergeOn is true only for an open pull request with auto-merge on", () => {
    expect([autoMergeOn({ state: "open", merged: false, autoMerge: true }), autoMergeOn({ state: "open", merged: false, autoMerge: false }),
      autoMergeOn({ state: "closed", merged: true, autoMerge: true }), autoMergeOn({ state: "closed", merged: false, autoMerge: true }), autoMergeOn(null)])
      .toEqual([true, false, false, false, false]);
  });
});


// ---------- the review of d8ccaf3af (H-1, H-2, M-1, M-2, L-3, L-4) ----------
describe("the review of d8ccaf3af: adopted items that a person stops, the start scan and the runner's own auto-merge", () => {
  async function heldOnAutoMerge() {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_checks");
    s.h.st.checks.set(headOf(s), [{ name: "records", status: "completed", conclusion: "success" }]);
    await runnerTick(s.r);
    expect(s.h.st.prs.get(1)).toMatchObject({ autoMerge: true, autoMergeBy: AGENT_LOGIN });
    s.h.log.length = 0;
    return { s, id };
  }
  const restart = (s: Setup) => {
    const again = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, config: s.r.config, env: process.env });
    const said: string[] = []; again.say = (x: string) => { said.push(x); };
    return { again, said };
  };
  const writes = (log: string[]) => log.filter((x) => x !== "read-pr");

  it("H-1 (probe P4): a person stops an adopted item at the stop switch; after S clears the switch the runner lets it go and claims the next item", async () => {
    const { s, id } = await heldOnAutoMerge();
    await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    const { again } = restart(s);
    await runnerTick(again);
    expect(again.adopted.has(id)).toBe(true);
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]);
    await runnerTick(again);
    expect([again.adopted.size, again.restartChecked]).toEqual([0, true]);
    expect(await itemOf(id)).toMatchObject({ state: "stopped" });   // the person's state stays: no restarted report
    const next = await workItem(s.a, s.fx.repo, { files: { "app/c.ts": "export const c = 3;\n" } }, "T-EX-02");
    expect((await runnerTick(again)).claimed?.id).toBe(next);
  });

  it("M-1 (probe P5): at a cap, a person stops an adopted item while auto-merge is on: auto-merge off and read back, then the item is let go", async () => {
    const { s, id } = await heldOnAutoMerge();
    await PAUSES[1][1](s);
    try {
      const { again, said } = restart(s);
      await runnerTick(again);
      expect(again.adopted.has(id)).toBe(true);
      expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);   // a cap is not a stop
      await rpc("stop_work_item", [id, U.stephen, rid()]);
      await runnerTick(again);
      expect(s.h.st.prs.get(1)).toMatchObject({ autoMerge: false, state: "open" });
      expect(writes(s.h.log)).toEqual(["auto-merge-off"]);
      expect(said.filter((x) => x.startsWith("[runner:auto_merge_off_at_stop] "))).toHaveLength(1);
      expect(again.adopted.size).toBe(0);
    } finally { await PAUSES[1][2](s); }
  });

  it("H-2 (a) (probe P6): the runner stopped the item itself, then a person turned auto-merge on: the start scan leaves it on", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, request: DB_PUSH });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_on_request");
    await sDeclines((await agentRequestOf(s.a)).id);
    await runnerTick(s.r);
    expect((await itemOf(id)).state).toBe("stopped");
    Object.assign(s.h.st.prs.get(1)!, { autoMerge: true, autoMergeBy: APPROVER_LOGIN });   // a person merges it by auto-merge
    s.h.log.length = 0;
    const { again } = restart(s);
    await runnerTick(again);
    expect(again.stopsChecked).toBe(true);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
    expect(writes(s.h.log)).toEqual([]);
  });

  it("H-2 (b): a person's old stop, then a person turned auto-merge on: the start scan leaves it on, because the runner did not turn it on", async () => {
    const { s, id } = await heldOnAutoMerge();
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    await runnerTick(s.r);   // the runner lets the item go and turns its own auto-merge off
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(false);
    Object.assign(s.h.st.prs.get(1)!, { autoMerge: true, autoMergeBy: APPROVER_LOGIN });
    s.h.log.length = 0;
    const { again } = restart(s);
    await runnerTick(again);
    expect(again.stopsChecked).toBe(true);
    expect(s.h.st.prs.get(1)!.autoMerge).toBe(true);
    expect(writes(s.h.log)).toEqual([]);
  });

  it("H-2: githubHost names the login that turned auto-merge on (auto_merge.enabled_by.login)", async () => {
    const fetchImpl = (async (url: RequestInfo | URL) => {
      const n = String(url).endsWith("/pulls/8") ? 8 : 9;
      return Response.json({ number: n, head: { sha: "a".repeat(40), ref: "b" }, base: { ref: "main" }, user: { login: AGENT_LOGIN }, state: "open", merged: false,
        auto_merge: n === 8 ? { enabled_by: { login: AGENT_LOGIN }, merge_method: "merge" } : null, html_url: "u", node_id: "x" });
    }) as typeof fetch;
    const g = githubHost({ token: TOKEN, api: "https://api.example.test", web: "https://code.example.test", fetchImpl });
    expect(await g.pullRequest("example-org/repo", 8)).toMatchObject({ autoMerge: true, autoMergeBy: AGENT_LOGIN });
    expect(await g.pullRequest("example-org/repo", 9)).toMatchObject({ autoMerge: false, autoMergeBy: null });
  });

  it("L-3: the end of the request turns auto-merge off under its own code, auto_merge_off_at_request_end", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: ORDINARY, request: DB_PUSH });
    await runnerTick(s.r);
    s.h.st.prs.get(1)!.autoMerge = true;
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    await sGrants((await agentRequestOf(s.a)).id);
    await runnerTick(s.r);
    expect(said.filter((x) => x.startsWith(`[runner:auto_merge_off_at_request_end] ${MERGE_STEPS.auto_merge_off_at_request_end.text} `))).toHaveLength(1);
    expect(said.some((x) => x.startsWith("[runner:auto_merge_off_at_stop] "))).toBe(false);
    expect(MERGE_STEPS.auto_merge_off_at_stop.text).toContain("It made no other write on the code host.");
  });

  it("L-4: the stop of the coding agent and a failed run have codes in the runner's log", async () => {
    const s = await setup();
    await q(`update runners set daily_cap_usd = 0.15 where id = $1`, [s.a.runner]);
    const said: string[] = []; s.r.say = (x: string) => { said.push(x); };
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, calls: [0.1, 0.1, 0.1] });
    await runnerTick(s.r);
    expect(said.filter((x) => x.startsWith(`[runner:agent_stopped] ${MERGE_STEPS.agent_stopped.text} Work item ${id}: `))).toHaveLength(1);
    expect(MERGE_STEPS.run_failed.via).toBe("log");
  });
});

// ---------- round 2 of the review of 1196a9cd6 (H-1) ----------
describe("round 2 of the review of 1196a9cd6: no write for an adopted item that the runner no longer holds", () => {
  it("H-1 (probe P8): a person stops an adopted dangerous item while the read-back still shows auto-merge on: the runner keeps the item, withdraws no request and reports nothing", async () => {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_grant");
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["pending"]);
    Object.assign(s.h.st.prs.get(1)!, { autoMerge: true, autoMergeBy: APPROVER_LOGIN });   // a person turned auto-merge on
    const disable = s.h.host.disableAutoMerge;
    s.h.host.disableAutoMerge = async () => { s.h.log.push("auto-merge-off"); };   // the read-back stays on
    await rpc("set_runner_stop", [s.a.runner, U.stephen, rid()]);
    const again = newRunner({ api: s.r.api, host: s.h.host, token: TOKEN, config: s.r.config, env: process.env });
    const said: string[] = []; again.say = (x: string) => { said.push(x); };
    await runnerTick(again);
    await rpc("stop_work_item", [id, U.stephen, rid()]);
    await rpc("clear_runner_stop", [s.a.runner, U.stephen, rid()]);
    s.inst.seen.length = 0;
    await runnerTick(again);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["pending"]);   // no withdrawal for an item that a person stopped
    expect(s.inst.seen.filter((x) => x.method === "POST" && x.path !== "/api/v1/runners/me/heartbeat").map((x) => x.path)).toEqual([]);
    expect([again.adopted.size, again.adopted.get(id)?.notHeld, again.restartChecked]).toEqual([1, true, false]);
    expect(await itemOf(id)).toMatchObject({ state: "stopped" });
    expect(said.some((x) => x.startsWith(`[runner:auto_merge_still_on] ${MERGE_STEPS.auto_merge_still_on.text} Work item ${id}`))).toBe(true);
    // the code host turns auto-merge off again: the next tick lets the item go, and the request stays pending
    s.h.host.disableAutoMerge = disable;
    await runnerTick(again);
    expect([again.adopted.size, again.restartChecked, s.h.st.prs.get(1)!.autoMerge]).toEqual([0, true, false]);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["pending"]);
    expect(await itemOf(id)).toMatchObject({ state: "stopped" });
  });
});

// ---------- revision v0.34 G1 (DEC-537; tasks v0.48, package 7fac84927, DEC-538) ----------
describe("revision v0.34 G1: a failed required check of a dangerous pull request", () => {
  const T0 = "2030-01-01T00:00:00Z", APPROVED_AT = "2030-01-01T00:05:00Z", AFTER = "2030-01-01T00:06:00Z";
  /** A dangerous work item that waits for S's grant: its pending dangerous_merge request, the head commit. */
  async function dangerousWaiting() {
    const s = await setup();
    const id = await workItem(s.a, s.fx.repo, { files: DANGEROUS });
    expect((await runnerTick(s.r)).outcome?.step).toBe("waiting_grant");
    const head = headOf(s);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["pending"]);
    return { s, id, head };
  }
  /** The POST paths of the API since `from`, the heartbeat left out. */
  const posts = (s: Setup, from: number) => s.inst.seen.slice(from).filter((x) => x.method === "POST" && !x.path.endsWith("/heartbeat")).map((x) => x.path);

  it("before the grant: a failed check run withdraws the pending dangerous_merge request first, then stops the item with required_check_failed; no auto-merge call", async () => {
    const { s, id, head } = await dangerousWaiting();
    s.h.st.checks.set(head, [{ id: 1, name: GATE_CHECK, status: "completed", conclusion: "failure" }]);
    s.h.log.length = 0;
    const from = s.inst.seen.length;
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual([REQUEST_STATE.withdrawn]);
    const w = await itemOf(id);
    expect(w.state).toBe("stopped");
    expect(w.progress).toMatch(/^\[runner:required_check_failed\] A required check of the head commit failed\. /);
    expect(w.progress).toContain(`${CHECK_FAILED_DANGEROUS_TEXT} The required check ${GATE_CHECK} failed: its latest check run gives failure.`);
    expect(w.progress).not.toMatch(/turned (it|auto-merge) off/);
    const p = posts(s, from);
    const withdrawal = p.findIndex((x) => x.endsWith("/withdrawal"));
    const report = p.findIndex((x) => x.includes(id));
    expect(withdrawal).toBeGreaterThanOrEqual(0);
    expect(withdrawal).toBeLessThan(report);   // the withdrawal first, then the report
    expect(s.h.log.filter((x) => x === "auto-merge" || x === "auto-merge-off" || x === "merge")).toEqual([]);
  });

  it("before the grant: a commit status with the state failure or error stops the item the same way; pending keeps the wait", async () => {
    for (const state of ["failure", "error"]) {
      const { s, id, head } = await dangerousWaiting();
      s.h.st.statuses.set(head, [{ context: GATE_CHECK, state }]);
      await runnerTick(s.r);
      expect((await requestsOf(s.a)).map((x) => x.state)).toEqual([REQUEST_STATE.withdrawn]);
      expect(await itemOf(id)).toMatchObject({ state: "stopped", progress: expect.stringContaining(`The required check ${GATE_CHECK} failed: its latest commit status gives ${state}.`) });
      expect(s.h.log).not.toContain("auto-merge-off");
    }
    const { s, id, head } = await dangerousWaiting();
    s.h.st.statuses.set(head, [{ context: GATE_CHECK, state: "pending" }]);
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual(["pending"]);
    expect((await itemOf(id)).state).toBe("waiting_on_request");
  });

  it("review round 3 M-1 (probe G1b): a review-evidence commit status of failure before the approval stops the item at once", async () => {
    const { s, id, head } = await dangerousWaiting();
    s.h.st.statuses.set(head, [{ context: REVIEW_CHECK, state: "failure" }]);
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual([REQUEST_STATE.withdrawn]);
    expect(await itemOf(id)).toMatchObject({ state: "stopped", progress: expect.stringContaining(`The required check ${REVIEW_CHECK} failed: its latest commit status gives failure.`) });
    expect(s.h.log.filter((x) => x === "auto-merge" || x === "auto-merge-off" || x === "merge")).toEqual([]);
  });

  it("after the grant and the approval: no request to withdraw, the item stops with required_check_failed, and nothing merges", async () => {
    const { s, id, head } = await dangerousWaiting();
    const [req] = await requestsOf(s.a);
    await sGrants(req.id);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head, at: APPROVED_AT }];
    s.h.st.checks.set(head, [{ id: 1, name: GATE_CHECK, status: "completed", conclusion: "failure" }, { id: 2, name: REVIEW_CHECK, status: "completed", conclusion: "success", started_at: AFTER }]);
    const from = s.inst.seen.length;
    await runnerTick(s.r);
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual([REQUEST_STATE.granted]);
    expect(posts(s, from).filter((x) => x.endsWith("/withdrawal"))).toEqual([]);
    expect(await itemOf(id)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:required_check_failed\] /) });
    expect(s.h.st.merged).toEqual([]);
  });

  it("review-evidence: a run that failed before the approval keeps the wait until its re-run completes; a re-run that started after the approval and failed stops the item", async () => {
    const { s, id, head } = await dangerousWaiting();
    const [req] = await requestsOf(s.a);
    // no approval yet: a failed review-evidence run keeps the wait
    s.h.st.checks.set(head, [{ id: 1, name: GATE_CHECK, status: "completed", conclusion: "success" }, { id: 2, name: REVIEW_CHECK, status: "completed", conclusion: "failure", started_at: T0 }]);
    await runnerTick(s.r);
    expect((await itemOf(id)).state).toBe("waiting_on_request");
    await sGrants(req.id);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head, at: APPROVED_AT }];
    // the approval covers the head; the failed run started before it: the wait stays
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "working", progress: expect.stringMatching(/^\[runner:waiting_checks\] /) });
    // the re-run started after the approval and is not complete: the wait stays
    s.h.st.checks.get(head)!.push({ id: 3, name: REVIEW_CHECK, status: "in_progress", conclusion: null, started_at: AFTER });
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "working", progress: expect.stringMatching(/^\[runner:waiting_checks\] /) });
    // the re-run fails: the item stops; the granted request has nothing to withdraw
    Object.assign(s.h.st.checks.get(head)![2], { status: "completed", conclusion: "failure" });
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "stopped", progress: expect.stringContaining(`The required check ${REVIEW_CHECK} failed: its latest check run gives failure.`) });
    expect((await requestsOf(s.a)).map((x) => x.state)).toEqual([REQUEST_STATE.granted]);
    expect(s.h.st.merged).toEqual([]);
  });

  it("failedDangerousCheck and approvalAt: the review check counts only after the approval; other checks count at each time", () => {
    const approvers = [APPROVER_LOGIN]; const head = "a".repeat(40);
    const reviews: Review[] = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head, at: AFTER }, { login: "other", state: "APPROVED", commit: head, at: T0 },
      { login: APPROVER_LOGIN.toUpperCase(), state: "APPROVED", commit: head, at: APPROVED_AT }];
    expect(approvalAt(reviews, { approvers, author: AGENT_LOGIN, head })).toBe(APPROVED_AT);   // the latest review of each approver; "other" is not an approver
    expect(approvalAt([{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }], { approvers, author: AGENT_LOGIN, head })).toBeNull();
    expect(approvalAt([{ login: APPROVER_LOGIN, state: "APPROVED", commit: "b".repeat(40), at: T0 }], { approvers, author: AGENT_LOGIN, head })).toBeNull();
    const req = [GATE_CHECK, REVIEW_CHECK];
    const before = [{ id: 1, name: REVIEW_CHECK, status: "completed", conclusion: "failure", started_at: T0 }];
    expect(failedDangerousCheck(req, before, [], APPROVED_AT)).toBeNull();
    expect(failedDangerousCheck(req, before, [], null)).toBeNull();
    expect(failedDangerousCheck(req, [{ ...before[0], started_at: AFTER }], [], APPROVED_AT)).toEqual({ name: REVIEW_CHECK, by: "check_run", result: "failure" });
    expect(failedDangerousCheck(req, [{ ...before[0], started_at: null }], [], APPROVED_AT)).toBeNull();
    // a commit status counts at once (review round 3 M-1 of 292ee0ce3), also before the approval and with no approval
    expect(failedDangerousCheck(req, [], [{ context: REVIEW_CHECK, state: "error" }], APPROVED_AT)).toEqual({ name: REVIEW_CHECK, by: "status", result: "error" });
    expect(failedDangerousCheck(req, [], [{ context: REVIEW_CHECK, state: "failure" }], null)).toEqual({ name: REVIEW_CHECK, by: "status", result: "failure" });
    expect(failedDangerousCheck(req, [{ id: 1, name: GATE_CHECK, status: "completed", conclusion: "failure" }], [], null)).toEqual({ name: GATE_CHECK, by: "check_run", result: "failure" });
  });

  it("githubHost gives the start time of a check run", async () => {
    const fetchImpl: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/status?")) return Response.json({ statuses: [{ context: REVIEW_CHECK, state: "error", created_at: AFTER }] });
      if (url.includes("/check-runs")) return Response.json({ check_runs: [{ id: 9, name: REVIEW_CHECK, status: "completed", conclusion: "failure", started_at: AFTER }] });
      return Response.json({});
    };
    const g = githubHost({ token: TOKEN, api: "https://api.example.test", web: "https://code.example.test", fetchImpl });
    expect(await g.statuses("example-org/repo", "c".repeat(40))).toEqual([{ context: REVIEW_CHECK, state: "error" }]);
    expect(await g.checks("example-org/repo", "c".repeat(40))).toEqual([{ id: 9, name: REVIEW_CHECK, status: "completed", conclusion: "failure", started_at: AFTER }]);
  });
});

describe("runner-review-folder-attributes: the review session sees each file of the head commit and knows what the diff leaves out (REQ-MERGE-03)", () => {
  type Entry = { kind: string; mode?: number; base64?: string | null; target?: string };
  type FirstLine = { head: string; base: string; diff: string; diff_truncated: boolean; diff_file?: string; files_not_in_diff?: { path: string; status: string }[];
    files_not_in_folder?: { path: string; kind: string; target: string | null }[] };
  const reviewed = (s: Setup) => JSON.parse(readFileSync(join(s.reviewFile, "..", "review.json"), "utf8")) as { review: FirstLine; tree: Record<string, Entry>;
    whole: { mode: number; base64: string; inFolder: boolean } | null };
  /** The diff of the head commit, made by the test itself: each file as text, and no rename. */
  const diffOf = (s: Setup, r: FirstLine) => execFileSync("git", ["-C", s.fx.bare, "-c", "core.attributesFile=/dev/null", "diff", "--text", "--no-renames", `${r.base}...${r.head}`],
    { encoding: "buffer", maxBuffer: 64 * 1024 * 1024 });
  const text = (e: Entry | undefined) => (e?.base64 == null ? null : Buffer.from(e.base64, "base64").toString("utf8"));
  /** A bare repository with one tree, made from entries, so that a test can hold names that the runner's own commits never have. */
  const treeOf = (entries: { mode: string; name: string | Buffer; body?: string; id?: string }[], format = "sha1") => {
    const store = join(testDir("cyberos-export-"), "s.git");
    execFileSync("git", ["init", "-q", "--bare", `--object-format=${format}`, store]);
    const put = (type: string, input: string | Buffer) => execFileSync("git", ["-C", store, "hash-object", "-t", type, "-w", "--stdin", "--literally"], { input, encoding: "utf8" }).trim();
    const id = put("tree", Buffer.concat(entries.map((e) => Buffer.concat([Buffer.from(`${e.mode} `), Buffer.from(e.name), Buffer.from([0]),
      Buffer.from(e.id ?? put("blob", e.body ?? ""), "hex")]))));
    return { store, id, dir: testDir("cyberos-export-dir-") };
  };

  it("attributes of the head commit take no file out of the folder and change no byte in it", async () => {
    const s = await setup();
    const files = { ".gitattributes": "app/hidden.ts export-ignore\napp/subst.ts export-subst\n*.txt text eol=crlf\napp/id.ts ident\n",
      "app/hidden.ts": "export const hidden = 1;\n", "app/subst.ts": "// $Format:%H$\n", "app/lines.txt": "a\nb\n", "app/id.ts": "// $Id$\n" };
    await workItem(s.a, s.fx.repo, { files });
    await runnerTick(s.r);
    const { review, tree } = reviewed(s);
    expect(review.head).toBe(headOf(s));
    for (const [p, c] of Object.entries(files)) expect([p, text(tree[p])]).toEqual([p, c]);
    // the folder holds the files of the head commit, and nothing else
    const names = git(s.fx.bare, "ls-tree", "-r", "--name-only", review.head).split("\n").sort();
    expect(Object.keys(tree).filter((p) => tree[p].kind !== "folder").sort()).toEqual(names);
  });

  it("keeps the file modes; a symbolic link and a submodule are not written, and the session gets their names", async () => {
    const s = await setup();
    // a submodule of the base branch: the runner keeps it in its commits
    const w = join(s.fx.root, "sub"), sub = "1".repeat(40);
    execFileSync("git", ["clone", "-q", s.fx.bare, w]);
    git(w, "update-index", "--add", "--cacheinfo", `160000,${sub},app/sub`); git(w, "commit", "-q", "-m", "submodule"); git(w, "push", "-q", s.fx.bare, "main");
    await workItem(s.a, s.fx.repo, { files: { "app/run.sh": "#!/bin/sh\n" }, modes: { "app/run.sh": 0o755 }, links: { "app/out": "/etc/hosts", "app/up": "../../.." } });
    await runnerTick(s.r);
    const { review, tree } = reviewed(s);
    expect(tree["app/run.sh"]).toMatchObject({ kind: "file", mode: 0o755 });
    expect(tree["app/a.ts"]).toMatchObject({ kind: "file", mode: 0o644 });
    expect(tree["app"]).toMatchObject({ kind: "folder", mode: 0o755 });
    expect(Object.values(tree).filter((e) => e.kind === "link")).toEqual([]);
    expect(Object.keys(tree)).not.toContain("app/sub");
    expect(review.files_not_in_folder).toEqual([{ path: "app/out", kind: "symbolic_link", target: "/etc/hosts" },
      { path: "app/sub", kind: "submodule", target: sub }, { path: "app/up", kind: "symbolic_link", target: "../../.." }]);
  });

  it("the diff shows the lines of a file that git takes as binary, by an attribute or by its content", async () => {
    const s = await setup();
    await workItem(s.a, s.fx.repo, { files: { ".gitattributes": "app/attr.ts -diff\n", "app/attr.ts": "export const byAttribute = 1;\n",
      "app/nul.ts": "export const byContent = 1; //\u0000\n" },
      // a file that becomes a link (git gives two parts), and a change of a mode only
      removes: ["app/a.ts"], links: { "app/a.ts": "attr.ts" }, modes: { "sdd/sdd.toml": 0o755 } });
    await runnerTick(s.r);
    const { review } = reviewed(s);
    expect(review.diff).toContain("+export const byAttribute = 1;");
    expect(review.diff).toContain("+export const byContent = 1;");
    expect(review.diff).not.toContain("Binary files");
    expect(review.diff).toMatch(/deleted file mode 100644[\s\S]*new file mode 120000[\s\S]*new mode 100755/);
    expect(review).toMatchObject({ diff_truncated: false, files_not_in_diff: [] });
  });

  it("a diff over the limit names each file that it leaves out or cuts, a deleted file included", async () => {
    const s = await setup();
    moveBase(s.fx, { "app/z-old.ts": "export const old = 1;\n" });
    // a line with a carriage return looks like the header of a file to a reader that ends lines there
    const long: [string, number] = ["x\rdiff --git a/app/z.ts b/app/z.ts\n", REVIEW_DIFF_MAX / 20];
    await workItem(s.a, s.fx.repo, { files: { "app/b.ts": "export const b = 2;\n", "app/z.ts": "export const z = 1;\n" }, repeats: { "app/c.ts": long }, removes: ["app/z-old.ts"] });
    await runnerTick(s.r);
    const { review } = reviewed(s);
    expect(review.diff_truncated).toBe(true);
    expect(review.diff.length).toBe(REVIEW_DIFF_MAX);
    expect(review.files_not_in_diff).toEqual([{ path: "app/c.ts", status: "A" }, { path: "app/z-old.ts", status: "D" }, { path: "app/z.ts", status: "A" }]);
  });

  it("runner-review-whole-diff: when the diff is cut, the session gets a file with the whole diff, so a removed line and a deleted file are in it", async () => {
    // case 1: a long file comes first. Case 2: a large binary file comes first, and git shows it as text.
    for (const first of [{ "app/a-lock.txt": ["0123456789abcdef\n", 14_200] }, { "app/a-logo.png": ["\u0089PNG\u0000\u0001\u0002\n", 40_000] }] as Record<string, [string, number]>[]) {
      const s = await setup();
      moveBase(s.fx, { "app/z-guard.ts": "export const guard = () => checkOwner();\n", "app/z-mod.ts": "start();\ncheckAccess();\nwrite();\n" });
      const id = await workItem(s.a, s.fx.repo, { files: { "app/z-mod.ts": "start();\nwrite();\n" }, repeats: first, removes: ["app/z-guard.ts"] });
      await runnerTick(s.r);
      const { review, whole } = reviewed(s);
      expect(review).toMatchObject({ diff_truncated: true, files_not_in_diff: [{ path: Object.keys(first)[0], status: "A" }, { path: "app/z-guard.ts", status: "D" }, { path: "app/z-mod.ts", status: "M" }] });
      expect(review.diff).not.toContain("checkAccess");
      const file = whole && Buffer.from(whole.base64, "base64");
      expect(file?.equals(diffOf(s, review))).toBe(true);
      expect(file?.toString("utf8")).toContain("\n-checkAccess();\n");
      expect(file?.toString("utf8")).toContain("\n-export const guard = () => checkOwner();\n");
      // the review user reads the file and cannot change it: the runner owns it, and it is not in the folder of the head
      expect(whole).toMatchObject({ mode: 0o644, inFolder: false });
      expect(review.diff_file && dirname(review.diff_file)).toBe(realpathSync(reviewRoot(s.r.config)));
      expect(readdirSync(reviewRoot(s.r.config))).toEqual([]);   // the folder and the file are deleted
      expect((await itemOf(id)).progress).toMatch(/^\[runner:waiting_checks\]/);
    }
  });

  it("runner-review-diff-read: when the diff is cut, a result with no SHA-256 of diff_file, or a wrong one, gives review_failed; the first line does not hold the value", async () => {
    const long = { repeats: { "app/long.ts": ["// a line of the diff\n", 12_000] as [string, number] } };
    const wrong = createHash("sha256").update("other bytes").digest("hex");
    for (const [sha256, why] of [[null, /no diff_sha256/], [wrong, /wrong diff_sha256/], [7, /wrong diff_sha256/]] as const) {
      const s = await setup();
      s.answer({ high: 0, medium: 0, low: 0, sha256 });
      const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, ...long });
      expect((await runnerTick(s.r)).outcome?.step).toBe("review_failed");
      const { review, whole } = reviewed(s);
      expect(review.files_not_in_diff).toHaveLength(1);
      const right = createHash("sha256").update(Buffer.from(whole!.base64, "base64")).digest("hex");
      expect(JSON.stringify(review)).not.toContain(right);
      const { progress } = await itemOf(id);
      expect(progress).toMatch(why);
      expect(progress).not.toContain(right);
      expect(s.h.st.comments).toEqual([]);
      expect(s.h.log).not.toContain("auto-merge");
    }
    // the first line shows the whole diff, so the result needs no value
    const t = await setup();
    t.answer({ high: 0, medium: 0, low: 0, sha256: null });
    await workItem(t.a, t.fx.repo, { files: ORDINARY });
    expect((await runnerTick(t.r)).outcome?.step).toBe("waiting_checks");
  });

  it("runner-review-folder-lows-2: the file of the diff closes after a failed write, and only a whole file gets the mode 0644", () => {
    const dir = testDir("cyberos-diff-file-");
    const open = () => readdirSync("/dev/fd").length;
    const before = open();
    for (let i = 0; i < 40; i += 1) {
      const f = newReadOnlyFile(join(dir, `failed-${i}`));
      expect(f.write({ length: 5 } as unknown as Buffer)).toBe(false);   // not bytes, so the write fails
      expect(f.end(true).error).toMatch(/not writable/);
    }
    expect(open() - before).toBeLessThan(20);
    for (const [whole, mode] of [[true, 0o644], [false, 0o600]] as const) {
      const p = join(dir, `whole-${whole}`), f = newReadOnlyFile(p);
      expect(f.write(Buffer.from("ab"))).toBe(true);
      expect(f.end(whole)).toEqual({ error: null, sha256: createHash("sha256").update("ab").digest("hex") });
      expect(statSync(p).mode & 0o777).toBe(mode);
    }
  });

  it("runner-review-folder-lows-2: a review folder that the runner cannot make is tried again, and then the item ends with review_failed and the reason", async () => {
    const s = await setup();
    writeFileSync(reviewRoot(s.r.config), "not a folder");
    const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
    for (let i = 1; i < DELIVER_TRIES; i += 1) await runnerTick(s.r);
    expect((await itemOf(id)).state).not.toBe("done");
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:review_failed\].*failed 5 times.*EEXIST/s) });
    expect(existsSync(join(s.reviewFile, "..", "runs.txt"))).toBe(false);
    expect(s.h.log).not.toContain("auto-merge");
  });

  it("runner-review-whole-diff: a short diff is also in the file, and a session that fails leaves no file", async () => {
    const s = await setup();
    s.answer({ exit: 4 });
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    expect((await runnerTick(s.r)).outcome?.step).toBe("review_failed");
    const { review, whole } = reviewed(s);
    expect(review).toMatchObject({ diff_truncated: false, files_not_in_diff: [] });
    expect(whole && Buffer.from(whole.base64, "base64").toString("utf8")).toBe(review.diff);
    expect(readdirSync(reviewRoot(s.r.config))).toEqual([]);
  });

  it("runner-review-whole-diff: when the runner cannot write the whole diff, no session starts and auto-merge stays off", async () => {
    /** The path of the file for the review folder that the runner made. */
    const fileOf = (s: Setup) => join(reviewRoot(s.r.config), `${readdirSync(reviewRoot(s.r.config)).find((n) => !n.endsWith(".diff"))}.diff`);
    const cases: [string, RegExp, (s: Setup) => void][] = [
      ["the file cannot be made", /EEXIST/, (s) => { const run = s.r.run; s.r.run = (c, a, o) => { if (a.includes("--raw")) mkdirSync(fileOf(s)); return run(c, a, o); }; }],
      ["the file is not complete", /not complete/, (s) => { const run = s.r.run; s.r.run = async (c, a, o) => {
        const out = await run(c, a, o);
        if (a.includes("diff") && a.includes("--text") && !a.includes("--raw")) truncateSync(fileOf(s), 10);
        return out;
      }; }],
      ["the diff is over the limit", /limit of 200 bytes/, (s) => { s.r.reviewLimits = { ...REVIEW_LIMITS, diff: 200 }; }],
    ];
    for (const [name, why, make] of cases) {
      const s = await setup();
      make(s);
      const id = await workItem(s.a, s.fx.repo, { files: ORDINARY, repeats: { "app/long.ts": ["// line\n", 50] } });
      expect([name, (await runnerTick(s.r)).outcome?.step]).toEqual([name, "review_failed"]);
      expect(existsSync(join(s.reviewFile, "..", "review.json"))).toBe(false);
      expect(s.h.st.comments).toEqual([]);
      expect(s.h.log).not.toContain("auto-merge");
      const p = (await itemOf(id)).progress;
      expect(p).toMatch(/^\[runner:review_failed\]/);
      expect(p).toMatch(why);
      expect(readdirSync(reviewRoot(s.r.config))).toEqual([]);
    }
  });

  it("a limit that stops the folder or the list of changed files ends the item with review_failed: no session, no comment, no auto-merge", async () => {
    for (const limit of [{ entries: 2 }, { bytes: 64 }, { listed: 0 }]) {
      const s = await setup();
      s.r.reviewLimits = { ...REVIEW_LIMITS, ...limit };
      const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
      expect((await runnerTick(s.r)).outcome?.step).toBe("review_failed");
      expect(existsSync(join(s.reviewFile, "..", "review.json"))).toBe(false);
      expect(s.h.st.comments).toEqual([]);
      expect(s.h.log).not.toContain("auto-merge");
      expect((await itemOf(id)).progress).toMatch(/^\[runner:review_failed\].*limit/s);
      expect(readdirSync(reviewRoot(s.r.config))).toEqual([]);   // the folder is deleted
    }
  });

  it("exportTree writes no unsafe path and names it; two entries of one name, or an object that is not in the store, give no folder", async () => {
    const t = treeOf([{ mode: "100644", name: ".GIT", body: "x" }, { mode: "100644", name: "..", body: "x" }, { mode: "100644", name: "a\\b", body: "x" },
      { mode: "100644", name: Buffer.from([0x66, 0xff]), body: "x" }, { mode: "100644", name: "ok\n.ts", body: "ok" }]);
    const out = await exportTree({ store: t.store, rev: t.id, dir: t.dir });
    expect(out).toMatchObject({ failed: null });
    expect(out.notWritten.map((e) => [e.path, e.kind])).toEqual([[".GIT", "unsafe_path"], ["..", "unsafe_path"], ["a\\b", "unsafe_path"], ["f\uFFFD", "unsafe_path"]]);
    expect(readdirSync(t.dir)).toEqual(["ok\n.ts"]);
    expect(readdirSync(dirname(t.dir))).not.toContain("b");

    const twice = treeOf([{ mode: "100644", name: "a.ts", body: "one" }, { mode: "100644", name: "a.ts", body: "two" }]);
    expect((await exportTree({ store: twice.store, rev: twice.id, dir: twice.dir })).failed).toMatch(/a\.ts/);

    const missing = treeOf([{ mode: "100644", name: "a.ts", id: "2".repeat(40) }]);
    await expect(exportTree({ store: missing.store, rev: missing.id, dir: missing.dir })).rejects.toThrow(/git/);
  });

  it("exportTree compares the bytes of each file and each link with the object id, in a sha1 store and in a sha256 store", async () => {
    for (const format of ["sha1", "sha256"]) for (const mode of ["100644", "120000"]) {
      const good = treeOf([{ mode, name: "a.ts", body: "one" }, { mode: "100644", name: "b.ts", body: "" }], format);
      expect(await exportTree({ store: good.store, rev: good.id, dir: good.dir })).toMatchObject({ failed: null });
      // the store gives other bytes of the same length for the object
      const bad = treeOf([{ mode, name: "a.ts", body: "one" }], format);
      const id = execFileSync("git", ["-C", bad.store, "rev-parse", `${bad.id}:a.ts`], { encoding: "utf8" }).trim();
      const object = join(bad.store, "objects", id.slice(0, 2), id.slice(2));
      chmodSync(object, 0o644);
      writeFileSync(object, deflateSync(Buffer.from("blob 3\0two")));
      await expect(exportTree({ store: bad.store, rev: bad.id, dir: bad.dir })).rejects.toThrow(/bytes/);
    }
  });

  it("exportTree writes large and empty files byte for byte", async () => {
    const big = randomUUID().repeat(20_000);   // more than one chunk of the pipe
    const t = treeOf([{ mode: "100644", name: "a-empty" }, { mode: "100644", name: "b-big", body: big }, { mode: "100755", name: "c-last", body: "end" }]);
    expect(await exportTree({ store: t.store, rev: t.id, dir: t.dir })).toEqual({ failed: null, notWritten: [] });
    expect([readFileSync(join(t.dir, "a-empty"), "utf8"), readFileSync(join(t.dir, "b-big"), "utf8") === big, readFileSync(join(t.dir, "c-last"), "utf8")]).toEqual(["", true, "end"]);
    expect(statSync(join(t.dir, "c-last")).mode & 0o777).toBe(0o755);
  });

  it("the diff shows a renamed file as a deleted file and an added file", async () => {
    const s = await setup();
    const body = "export const old = 1;\n".repeat(20);
    moveBase(s.fx, { "app/old.ts": body });
    await workItem(s.a, s.fx.repo, { files: { "app/renamed.ts": body }, removes: ["app/old.ts"] });
    await runnerTick(s.r);
    const { review } = reviewed(s);
    expect(review.diff).toMatch(/deleted file mode 100644[\s\S]*new file mode 100644/);
    expect(review.diff).not.toContain("rename from");
    expect(review.diff.split("\n").filter((l) => l === "-export const old = 1;")).toHaveLength(20);
  });

  it("the diff shows a submodule that moved, also when .gitmodules and the config of the store tell git to ignore it", async () => {
    const s = await setup();
    const [one, two] = ["1".repeat(40), "2".repeat(40)];
    const w = join(s.fx.root, "sub");
    const move = (id: string, to: string) => { git(w, "update-index", "--add", "--cacheinfo", `160000,${id},app/sub`); git(w, "commit", "-q", "-m", "submodule"); git(w, "push", "-q", s.fx.bare, `HEAD:refs/heads/${to}`); };
    execFileSync("git", ["clone", "-q", s.fx.bare, w]);
    writeFileSync(join(w, ".gitmodules"), '[submodule "app/sub"]\n\tpath = app/sub\n\turl = https://code.example.test/x/y\n\tignore = all\n');
    git(w, "add", ".gitmodules");
    move(one, "main"); move(two, "runner/t-ex-01");
    // git reads no .gitmodules file in a bare store, so the test also sets the config key that has the same effect there
    const run = s.r.run;
    s.r.run = async (c, a, o) => {
      if (a.includes("--raw")) git(a[a.indexOf("-C") + 1], "config", "diff.ignoreSubmodules", "all");
      return run(c, a, o);
    };
    await workItem(s.a, s.fx.repo, { files: ORDINARY });
    await runnerTick(s.r);
    const { review } = reviewed(s);
    expect(review.diff).toContain(`-Subproject commit ${one}`);
    expect(review.diff).toContain(`+Subproject commit ${two}`);
  });

  it("a git failure before the review session is tried again, and after DELIVER_TRIES failures the item ends with review_failed", async () => {
    for (const option of ["--batch", "--raw"]) {
      const s = await setup();
      const run = s.r.run;
      let failures = Infinity;
      s.r.run = async (c, a, o) => (a.includes(option) && failures-- > 0 ? { code: 128, stdout: "", stderr: "fatal: unable to read the object" } : run(c, a, o));
      const id = await workItem(s.a, s.fx.repo, { files: ORDINARY });
      await runnerTick(s.r);
      for (let i = 2; i < DELIVER_TRIES; i += 1) await runnerTick(s.r);
      expect([option, (await itemOf(id)).state]).not.toEqual([option, "done"]);
      await runnerTick(s.r);
      expect(await itemOf(id)).toMatchObject({ state: "done", progress: expect.stringMatching(/^\[runner:review_failed\].*5 times.*unable to read the object/s) });
      expect(existsSync(join(s.reviewFile, "..", "runs.txt"))).toBe(false);
      expect(s.h.log).not.toContain("auto-merge");
      expect(readdirSync(reviewRoot(s.r.config))).toEqual([]);

      // a failure that ends: the next tick reviews the head
      const t = await setup();
      const go = t.r.run;
      let few = DELIVER_TRIES - 1;
      t.r.run = async (c, a, o) => (a.includes(option) && few-- > 0 ? { code: 128, stdout: "", stderr: "fatal: unable to read the object" } : go(c, a, o));
      const tid = await workItem(t.a, t.fx.repo, { files: ORDINARY });
      for (let i = 1; i <= DELIVER_TRIES; i += 1) await runnerTick(t.r);
      expect(readFileSync(join(t.reviewFile, "..", "runs.txt"), "utf8")).toBe("1");
      expect((await itemOf(tid)).progress).toMatch(/^\[runner:waiting_checks\]/);
    }
  });

  it("kitJudge fails closed when attributes of the base tip take a tool out of the archive", async () => {
    for (const [tool, want] of [["governed_paths.py", { available: false, dangerous: true }], ["sdd_config.py", { available: false, dangerous: true }],
      ["records_grammar.py", { available: true, dangerous: true }]] as const) {
      const fx = fixture();
      moveBase(fx, { ".gitattributes": `sdd/tools/${tool} export-ignore\n` });
      const base = git(fx.bare, "rev-parse", "refs/heads/main");
      moveBase(fx, { "sdd/records/progress.md": "| PRG-1 | x | y | z | w | v |\n" });
      expect([tool, await kitJudge({ store: fx.bare, baseSha: base, head: git(fx.bare, "rev-parse", "refs/heads/main"), env: process.env })]).toMatchObject([tool, want]);
    }
  });
});

describe("git attributes in the worktree and in the store", () => {
  /** S's own commit on the base branch, made in the index: no attribute changes a byte of these files on the way in. */
  const baseBytes = (fx: Fixture, files: Record<string, string>) => {
    const w = join(fx.root, `bytes-${randomUUID().slice(0, 6)}`);
    execFileSync("git", ["clone", "-q", fx.bare, w]);
    for (const [p, c] of Object.entries(files)) {
      const id = execFileSync("git", ["-C", w, "hash-object", "-w", "--stdin"], { input: c, encoding: "utf8" }).trim();
      git(w, "update-index", "--add", "--cacheinfo", `100644,${id},${p}`);
    }
    git(w, "commit", "-q", "-m", "files with attributes"); git(w, "push", "-q", fx.bare, "main");
  };
  const ATTRIBUTED = {
    ".gitattributes": "* text=auto\n*.id ident\n*.crlf text eol=crlf\n*.old crlf\n*.u16 text working-tree-encoding=UTF-16LE\n*.lf text eol=lf\n",
    "app/a.id": "// $Id$\n", "app/b.crlf": "a\nb\n", "app/c.auto": "a\nb\n", "app/d.u16": "text\n", "app/e.lf": "a\r\nb\r\n", "app/f.old": "a\nb\n" };

  it("runner-checkout-attributes: a worktree that the agent did not touch gives the tree of its base", async () => {
    const s = await setup();
    baseBytes(s.fx, ATTRIBUTED);
    await workItem(s.a, s.fx.repo, {});
    expect((await runnerTick(s.r)).outcome?.step).toBe("no_change");
    expect(s.h.log).not.toContain("push");
  });

  it("runner-checkout-attributes: the runner's commit holds only the agent's change, and the agent's git shows a clean worktree", async () => {
    const s = await setup();
    baseBytes(s.fx, ATTRIBUTED);
    const statusTo = join(s.fx.root, "status.txt");
    await workItem(s.a, s.fx.repo, { files: ORDINARY, statusTo });
    await runnerTick(s.r);
    expect(git(s.fx.bare, "diff", "--name-only", "main", headOf(s))).toBe("app/b.ts");
    expect(readFileSync(statusTo, "utf8")).toBe("");
  });

  it("runner-checkout-attributes: the same when the worktree starts from the runner's branch, whose earlier commit added the attributes", async () => {
    const s = await setup();
    s.answer({ high: 0, medium: 0, low: 1 });   // the first item ends with review_findings, and the branch stays
    await workItem(s.a, s.fx.repo, { after: ATTRIBUTED });
    expect((await runnerTick(s.r)).outcome?.step).toBe("review_findings");
    const first = headOf(s);
    // the first commit holds the bytes that the agent wrote
    for (const [p, c] of Object.entries(ATTRIBUTED)) expect([p, execFileSync("git", ["-C", s.fx.bare, "cat-file", "blob", `${first}:${p}`], { encoding: "utf8" })]).toEqual([p, c]);
    const statusTo = join(s.fx.root, "status.txt");
    await workItem(s.a, s.fx.repo, { files: ORDINARY, statusTo });
    await runnerTick(s.r);
    expect(git(s.fx.bare, "log", "-1", "--format=%P", headOf(s))).toBe(first);
    expect(git(s.fx.bare, "diff", "--name-only", first, headOf(s))).toBe("app/b.ts");
    expect(readFileSync(statusTo, "utf8")).toBe("");
  });

  it("runner-review-diff-files: the attributes file of the runner's OS user changes no diff and no merge of the runner or of the kit's tools", async () => {
    const fx = fixture();
    const base = git(fx.bare, "rev-parse", "refs/heads/main");
    const commitOn = (parent: string, files: Record<string, string>) => {
      const w = join(fx.root, `user-${randomUUID().slice(0, 6)}`);
      execFileSync("git", ["clone", "-q", fx.bare, w]); git(w, "checkout", "-q", "--detach", parent);
      for (const [p, c] of Object.entries(files)) writeFileSync(join(w, p), c);
      git(w, "add", "-A"); git(w, "commit", "-q", "-m", "x"); git(w, "push", "-q", fx.bare, `HEAD:refs/heads/x-${randomUUID().slice(0, 6)}`);
      return git(w, "rev-parse", "HEAD");
    };
    const one = commitOn(base, { "app/a.ts": "export const a = 2;\n" }), two = commitOn(base, { "app/a.ts": "export const a = 3;\n" });
    const home = testDir("cyberos-home-");
    mkdirSync(join(home, ".config/git"), { recursive: true });
    writeFileSync(join(home, ".config/git/attributes"), "*.ts -diff merge=union\n");
    const env: Record<string, string | undefined> = { ...process.env, HOME: home };
    delete env.XDG_CONFIG_HOME;
    const diff = await gitSafe(execFile, fx.bare, ["diff", base, one], env);
    expect(diff.stdout).toContain("+export const a = 2;");
    expect(await mergeTree({ store: fx.bare, head: one, base: two, env })).toEqual({ conflict: true });
    // the kit's function: a merge with a conflict cannot tell, so the pull request is dangerous
    expect(await kitJudge({ store: fx.bare, baseSha: two, head: one, env })).toMatchObject({ available: true, dangerous: true, dangers: [["cannot-tell", expect.any(String)]] });
  });

  it("runner-review-folder-attributes: the merge of a moved base reads no merge attribute of the two commits", async () => {
    // with merge=union git gives no conflict: it keeps the lines of the two sides
    const s = await setup();
    baseBytes(s.fx, { ".gitattributes": "*.ts merge=union\n" });
    const id = await workItem(s.a, s.fx.repo, { files: { ...DANGEROUS, "app/a.ts": "export const a = 2;\n" } });
    await runnerTick(s.r);
    const head = headOf(s);
    await sGrants((await requestsOf(s.a))[0].id);
    green(s.h, head, s.fx);
    s.h.st.reviews = [{ login: APPROVER_LOGIN, state: "APPROVED", commit: head }];
    baseBytes(s.fx, { "app/a.ts": "export const a = 3;\n" });
    await runnerTick(s.r);
    expect(await itemOf(id)).toMatchObject({ state: "stopped", progress: expect.stringMatching(/^\[runner:base_conflict\]/) });
    expect(headOf(s)).toBe(head);
  });
});
