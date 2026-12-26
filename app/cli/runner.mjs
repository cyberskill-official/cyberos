// The reference runner, `cyberos runner` (T-RUN01-03; spec SPEC v0.23 §31 REQ-RUN-01 to REQ-RUN-08, AC-RUN-01; SPEC v0.40 revision
// v0.31; SPEC v0.41 revision v0.32; ADR-019 points 4 and 5; plan section 29 and section 31 item 8; DEC-456, DEC-459, DEC-522 to
// DEC-526, DEC-529). This file is in the dangerous set (sdd/tools/governed_paths.py RUNNER_GRANT_FILES): it gives the grant check
// its inputs. The runner contract on a host that the organization runs:
//
// - It acts under an agent account's credential (`cyos_svc_`, from CYBEROS_AGENT_CREDENTIAL).
//   It pushes with its own code-host token (CYBEROS_CODE_HOST_TOKEN).
//   REQ-RUN-02 gives that token Contents write and Pull requests write, and no administration right.
//   It holds no database credential.
//   It reads the two credentials from its environment. Then it removes them from process.env.
//   No program that the runner starts gets the two credentials, and the coding agent gets no SSH agent of the runner.
//   The runner never prints them.
// - The isolation (R1, DEC-522): the coding agent and the review session run through the operator's wrapper command
//   (`isolation.wrapper`): a separate OS user or a container. The review session runs through `isolation.reviewWrapper`. After each
//   program, the runner ends each of its processes with `isolation.killAll`. At start the runner probes the isolation in the
//   agent's place (runner_isolation.mjs) and refuses to start with `runner_not_isolated` when the probe passes a limit or cannot
//   run.
// - The [roles] god check (R4): at start the runner reads sdd/sdd.toml on the default branch of each repository that its token can
//   list, and of each repository of its config. It refuses to start with `runner_login_holds_god` when [roles] god names its
//   code-host login, or when it cannot read or parse the file. It reads [roles] god of the base tip before the work on a work
//   item, at each new base tip and before each merge. When the list names its login, or the runner cannot read it, the runner
//   stops the item.
// - Git: each call that carries the token runs in a bare repository that the runner owns (the store, one for each repository,
//   under `store` of the config). The worktree of a work item is a repository of its own, made from the store, with no remote.
//   After the agent started, the runner reads the worktree as files only (R4). It never runs git there and does not follow its
//   `.git` file. It makes each commit in the store, signed with its own key (`signing` of the config), with the agent account as
//   author and committer. It pushes only these commits. Each git command of the runner gets gitEnv() and GIT_SAFE_ARGS.
// - Each tick: a heartbeat, the spending request at a cap, a step of each work item that it holds, then a claim (POST
//   /api/v1/runners/me/claim). At its first tick it reports done each work item that it holds from an earlier process.
// - A work item: a worktree of its own, from the base branch or from the runner's branch of the same task when that exists; the
//   coding agent runs in it; the runner checks the project of the evidence's package, makes its commit, pushes the branch, opens
//   a pull request, submits the evidence that the agent gives, raises the request that the agent asks for, and merges by the
//   merge rule of runner_merge.mjs where REQ-RUN-01 allows. For each head commit a fresh review session reviews the change (R2).
// - Spending: the coding agent and the review session tell the runner before and after each model call (the protocol below). The
//   runner reports each one (POST /api/v1/runners/me/spend). When the answer refuses, the runner stops the program before its
//   next call. At a cap it raises one spending request for its daily cap for the period of the cap (R3, DEC-524).
// - The stop switch: before each push, merge or write, the runner reads its own runner (GET /api/v1/runners) and goes on only
//   when it may write. The API refuses the writes in any case (REQ-RUN-07); the read stops the code-host writes too.
// - The auto-merge read-back: before each push to the branch of an open pull request, the runner reads the auto-merge state, and
//   it pushes only when auto-merge is off.
// - After each push to a dangerous pull request, it raises a new dangerous_merge request for the new head commit. The API makes
//   each earlier pending one of the same agent account for that pull request stale (DEC-456, DEC-459).
//
// The coding agent's protocol: the runner starts the wrapper with the program of `agent` in the config, in the worktree, with no
// shell. It writes one JSON line on the agent's standard input: {"work_item": {...}}. The agent writes JSON lines on its standard
// output:
//   {"event": "model_call", "phase": "before", "usd": n}   before each model call; usd is spending not reported yet (often 0)
//   {"event": "model_call", "phase": "after", "usd": n}    after each model call, with what the call cost
//   {"event": "progress", "text": "..."}                    a progress line for the work item
//   {"event": "result", "summary": "...", "evidence": {"packageId": "...", "delivery": {...}},
//    "request": {"kind": "...", "subject": {...}, "reason": "...", "ifGranted": "...", "ifDeclined": "..."}}
// The runner answers each model_call line with one JSON line: {"ok": true} or {"ok": false, "refusal": "<code>"}. After a
// refusal the agent makes no model call; the runner also ends it (SIGTERM to its process group, then SIGKILL after a grace
// period). The agent changes files in the worktree; the runner commits the files. The runner ignores other lines.
// The review session's protocol (R2): the same, with the program of `review` in the config, in a folder with the files of the head
// commit. Its first line is {"review": {"work_item": {...}, "head": "<sha>", "base": "<sha>", "diff": "...", "diff_truncated": b,
// "diff_file": "<absolute path>", "files_not_in_diff": [{"path": "...", "status": "A" | "M" | "D" | "T"}],
// "files_not_in_folder": [{"path": "...", "kind": "symbolic_link" | "submodule" | "unsafe_path", "target": "..." | null}]}}.
// - diff is the start of the diff, cut at REVIEW_DIFF_MAX characters. diff_file is a file with the whole diff: the runner cuts
//   nothing in it. The file is beside the folder, the review session can read it and cannot change it, and the runner deletes it
//   together with the folder.
// - files_not_in_diff names each changed file that `diff` does not show in full. When this list is not empty, the program must read
//   diff_file: only that file shows the removed lines and the deleted files. Its result must then give diff_sha256: the SHA-256, in
//   lower-case hexadecimal digits, of the bytes of diff_file. Calculate it in the program, inside the wrapper, from the bytes of the
//   file as the program reads them, before it changes them to text. The runner compares it with its own value. When
//   diff_sha256 is missing or different, or when the program exits with a code other than 0, the review fails and the runner does
//   not merge. The first line never holds this value.
// - files_not_in_folder names each entry of the head commit that the runner did not write as a file (exportTree).
// Its result line is {"event": "result", "review": {"high": n, "medium": n, "low": n, "diff_sha256": "<hex>"}, "summary": "..."}.
// Standard library only, Node 22 or later. Security-sensitive (key handling and access rules): reviewed at high effort.
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { chmodSync, closeSync, constants, existsSync, fchmodSync, fstatSync, lstatSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { clearInterval, clearTimeout, setInterval, setTimeout } from "node:timers";
import { TextDecoder } from "node:util";
import { apiClient, CliError, refusalText } from "./lib.mjs";
import { autoMergeOn, execFile, gitEnv, gitSafe, MERGE_STEPS, mergeConditions, mergeStep, REQUEST_NOT_APPROVABLE_NOW, REQUEST_STATE, reviewLine, sameLogin } from "./runner_merge.mjs";
import { CodeHostError, githubHost } from "./runner_github.mjs";
import { checkKillAll, checkSeparateUsers, exportTree, godList, listsLogin, mergeTree, probeIsolation, REVIEW_LIMITS, reviewHomeEmpty, signedCommit, snapshotTree, tomlAt } from "./runner_isolation.mjs";

/** The environment variables that hold the runner's two credentials. No program that the runner starts gets them. */
export const RUNNER_ENV = { credential: "CYBEROS_AGENT_CREDENTIAL", token: "CYBEROS_CODE_HOST_TOKEN" };
/** Variables that no program of the runner gets, except the token in a call to the code host: the runner's credentials,
 *  code-host tokens that a CI host may set, and the SSH agent of the runner's user (so no program signs with a key of that user;
 *  the runner signs with its key file, R4). */
export const AGENT_ENV_REMOVED = [RUNNER_ENV.credential, RUNNER_ENV.token, "GH_TOKEN", "GITHUB_TOKEN", "CYBEROS_RUNNER_GIT_HOST", "SSH_AUTH_SOCK"];
export const AGENT_CREDENTIAL_RE = /^cyos_svc_[A-Za-z0-9_-]{43}$/;
/** The heartbeat (agents.ts WORK_ITEM_HEARTBEAT_SECONDS): every minute. Each tick sends one. While the coding agent or a review
 *  session runs, a timer sends one each minute too (withHeartbeat; state audit M-2 of the v0.33 code). Thus a lease of 15 minutes
 *  does not end while the runner process lives and reaches CyberOS. */
export const HEARTBEAT_MS = 60 * 1000;
/** The time from SIGTERM to SIGKILL when the runner ends the coding agent. */
export const AGENT_KILL_GRACE_MS = 10 * 1000;
/** The work item states in which the runner still holds an item (report_work_item takes only these; agents.ts WORK_ITEM_STATES). */
export const HELD_STATES = ["claimed", "working", "waiting_on_request"];
/** The progress of a work item is at most 4000 characters (report_work_item). */
const PROGRESS_MAX = 4000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
/** A repository name of the form owner/name, with no dot segment (the runner makes a store's path from it). */
const validRepo = (x) => typeof x === "string" && REPO_RE.test(x) && !x.split("/").some((p) => p === "." || p === "..");

/** A code as the runner gives it: a server code (qualified, for example agent:runner_stopped) as it is, a code of the runner
 *  (MERGE_STEPS) as runner:<code> (state audit L-4 of 598bb4c6f). */
export const codeText = (code) => (String(code).includes(":") ? String(code) : `runner:${code}`);
/** A refusal of the runner: its first line names a code. */
export class RunnerError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) { super(`[${codeText(code)}] ${message}`); this.code = code; }
}

// ---------- the installation's API ----------
/** The runner's calls of the API under its agent account's credential. Each write has a request id. A caller that can repeat a
 *  write gives the same id each time, so the API does the write once. */
export async function runnerApi({ installation, credential, fetchImpl = globalThis.fetch, timeoutMs }) {
  if (!AGENT_CREDENTIAL_RE.test(credential ?? "")) throw new RunnerError("no_credential", `${RUNNER_ENV.credential} does not hold an agent account's credential.`);
  // lib.mjs's client, with the credential from the environment in place of the keychain
  const api = await apiClient({ keychain: { get: async () => credential, set: async () => {}, remove: async () => {} }, settings: { installation }, fetchImpl, timeoutMs });
  const write = async (path, body, requestId = randomUUID()) => {
    const r = await api.call("POST", path, { ...body, requestId });
    if (!r.ok) throw new RunnerError(r.data?.reason ?? `http_${r.status}`, refusalText(r));
    return r.data;
  };
  const self = async () => {
    const r = await api.call("GET", "/api/v1/runners");
    const own = r.ok && Array.isArray(r.data?.runners) ? r.data.runners[0] : null;
    if (!own) throw new RunnerError(r.ok ? "no_runner" : (r.data?.reason ?? `http_${r.status}`), r.ok ? "This agent account has no runner." : refusalText(r));
    return own;
  };
  return {
    installation: api.installation,
    self,
    /** The stop switch and the caps, read from the server (REQ-RUN-07): null when the runner may write, else the refusal code. A
     *  read that fails answers with a code too, so the runner does not write when it cannot tell. */
    async mayWrite() {
      try { return (await self()).write_refusal ?? null; } catch (e) { return codeText(e instanceof RunnerError ? e.code : "unreadable"); }
    },
    claim: () => write("/api/v1/runners/me/claim", {}),
    heartbeat: () => write("/api/v1/runners/me/heartbeat", {}),
    /** Gives {counted, refusal}: refusal is the write refusal after the report, or the reason the report does not count. */
    async spend(usd, workItemId) {
      const r = await api.call("POST", "/api/v1/runners/me/spend", { usd, workItemId, requestId: randomUUID() });
      if (r.ok) return { counted: true, refusal: r.data?.refusal ?? null };
      return { counted: false, refusal: r.data?.refusal ?? r.data?.reason ?? `http_${r.status}` };
    },
    report: (workItemId, state, progress, requestId) => write(`/api/v1/work-items/${encodeURIComponent(workItemId)}/report`,
      { state, progress: progress == null ? null : String(progress).slice(0, PROGRESS_MAX) }, requestId),
    raise: (o, requestId) => write("/api/v1/requests", { kind: o.kind, projectId: o.projectId ?? null, subject: o.subject, reason: o.reason,
      ifGranted: o.ifGranted, ifDeclined: o.ifDeclined }, requestId),
    /** One request that this agent account raised, with its derived state (GET /api/v1/requests/:requestId). Throws when the
     *  read fails. */
    async request(id) {
      const r = await api.call("GET", `/api/v1/requests/${encodeURIComponent(id)}`);
      if (!r.ok || typeof r.data?.state !== "string") throw new RunnerError(r.data?.reason ?? `http_${r.status}`, refusalText(r));
      return r.data;
    },
    /** The raiser withdraws its own pending request (POST /api/v1/requests/:requestId/withdrawal; REQ-INB-03). */
    withdraw: (id, requestId) => write(`/api/v1/requests/${encodeURIComponent(id)}/withdrawal`, {}, requestId),
    /** The requests that this agent account raised (GET /api/v1/requests, the list `raised`). */
    async raised() {
      const r = await api.call("GET", "/api/v1/requests");
      if (!r.ok) throw new RunnerError(r.data?.reason ?? `http_${r.status}`, refusalText(r));
      return Array.isArray(r.data?.raised) ? r.data.raised : [];
    },
    /** One work item as the server gives it, with its derived state; null when the agent account no longer reads it. */
    async workItem(id) {
      const r = await api.call("GET", `/api/v1/work-items/${encodeURIComponent(id)}`);
      if (r.status === 404) return null;
      if (!r.ok) throw new RunnerError(r.data?.reason ?? `http_${r.status}`, refusalText(r));
      return r.data;
    },
    /** The work items that this agent account reads (GET /api/v1/work-items), each with its derived state. */
    async workItems() {
      const r = await api.call("GET", "/api/v1/work-items");
      if (!r.ok) throw new RunnerError(r.data?.reason ?? `http_${r.status}`, refusalText(r));
      return Array.isArray(r.data?.work_items) ? r.data.work_items : [];
    },
    submitEvidence: (packageId, delivery, requestId) => write(`/api/v1/packages/${encodeURIComponent(packageId)}/deliveries`, delivery, requestId),
    /** The project of a package (GET /api/v1/packages/:id, R7). Throws when the read fails. */
    async packageProject(packageId) {
      const r = await api.call("GET", `/api/v1/packages/${encodeURIComponent(packageId)}`);
      if (!r.ok || typeof r.data?.project_id !== "string") throw new RunnerError(r.data?.reason ?? `http_${r.status}`, refusalText(r));
      return r.data.project_id;
    },
  };
}

// ---------- git ----------
/** The credential helper of a call with the token: it answers only for https on the code host's own host, with the token from
 *  the environment of that call. So the token is never on a command line, and a call to another address does not get it. The
 *  call runs in the store, so the config that it reads is the store's, not one that the coding agent wrote. */
export const CREDENTIAL_HELPER = "!f() { test \"$1\" = get || exit 0; p=; h=; while IFS= read -r l; do case \"$l\" in protocol=*) p=\"${l#protocol=}\";; host=*) h=\"${l#host=}\";; esac; done; "
  + "test \"$p\" = https && test -n \"$CYBEROS_RUNNER_GIT_HOST\" && test \"$h\" = \"$CYBEROS_RUNNER_GIT_HOST\" || exit 0; "
  + "echo username=x-access-token; echo \"password=$CYBEROS_CODE_HOST_TOKEN\"; }; f";

/** A git call with the runner's token for the code host, in the store `store` only: no hook, no other credential helper, no
 *  prompt, no system or global config, no replace object. */
export async function gitRemote({ run, store, args, token, host, env = process.env }) {
  return gitSafe(run, store, ["-c", "credential.helper=", "-c", `credential.helper=${CREDENTIAL_HELPER}`, ...args],
    { ...agentEnv(env), [RUNNER_ENV.token]: token, CYBEROS_RUNNER_GIT_HOST: host });
}
/** A git call with no token, in `cwd`. */
const gitLocal = (r, cwd, args) => gitSafe(r.run, cwd, args, agentEnv(r.env));
const must = async (p, what) => {
  const r = await p;
  if (r.code !== 0) throw new RunnerError("git_failed", `${what} failed: ${r.stderr.trim().split("\n").pop() ?? ""}`);
  return r.stdout.trim();
};

/** The runner's branch for a work item: one branch for each task, so that a later work item of the same task continues it. */
export const branchName = (item) => `runner/${String(item.task_ref).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "work"}`;
/** The store of a repository: a bare repository under the config's `store`, which the runner owns. */
export const storePath = (config, repo) => join(resolve(config.store), `${repo.replace("/", "__")}.git`);
/** The store's refs of a work item. */
const refsOf = (id) => ({ base: `refs/cyberos-runner/${id}/base`, branch: `refs/cyberos-runner/${id}/branch`, head: `refs/cyberos-runner/${id}/head` });

/** Makes the store of a repository when it does not exist. Gives its path. */
async function ensureStore(r, repo) {
  const store = storePath(r.config, repo);
  if (!existsSync(join(store, "HEAD"))) {
    mkdirSync(store, { recursive: true, mode: 0o700 });
    await must(r.run("git", ["init", "-q", "--bare", store], { env: gitEnv(agentEnv(r.env)) }), "git init of the store");
  }
  return store;
}

/** Fetches the base branch, and the runner's branch when `branch` is true, from the code host into the store. Gives whether the
 *  runner's branch exists on the code host. */
async function fetchRemote(r, h, { branch }) {
  const remote = r.host.remote(h.item.repository);
  const refs = refsOf(h.item.id);
  const one = (from, to) => gitRemote({ run: r.run, store: h.store, token: r.token, host: remote.host, env: r.env,
    args: ["fetch", "-q", "--no-tags", "--no-write-fetch-head", remote.url, `+refs/heads/${from}:${to}`] });
  await must(one(h.item.base_branch, refs.base), "git fetch of the base branch");
  return branch ? (await one(h.branch, refs.branch)).code === 0 : false;
}

/** The attributes of each path in the worktree of a work item. git reads the file .git/info/attributes before each .gitattributes
 *  file of the tree. So the attributes of the start commit (the base tip, or the runner's branch with the agent's earlier commits)
 *  change no byte: no line-end conversion, no $Id$, no filter and no other encoding. The checkout writes the bytes of the commit,
 *  and the runner commits the bytes of the worktree (snapshotTree). The coding agent's own git reads the same file, so it shows a
 *  file as changed only when its bytes changed. */
export const WORKTREE_ATTRIBUTES = "* -text !eol -ident !filter !working-tree-encoding\n";

// ---------- the coding agent ----------
/** The names of other variables that no program of the runner gets (R1: the coding agent's environment holds no credential,
 *  token or signing key). The operator's wrapper gives the coding agent what it needs, for example its model key. */
export const AGENT_ENV_REMOVED_RE = /TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|PRIVATE_KEY|API_KEY|ACCESS_KEY|SIGNING_KEY|SSH_AUTH_SOCK|GPG_AGENT|(^|_)AUTH($|_)/i;
/** The environment of each program of the runner: the runner's own, without its credentials (AGENT_ENV_REMOVED) and without each
 *  variable whose name matches AGENT_ENV_REMOVED_RE. */
export function agentEnv(env = process.env) {
  const out = {};
  for (const [k, v] of Object.entries(env)) if (!AGENT_ENV_REMOVED.includes(k) && !AGENT_ENV_REMOVED_RE.test(k)) out[k] = v;
  return out;
}

/** Runs the coding agent in the worktree with the protocol of the file header, in a process group of its own.
 *  `onSpend(phase, usd)` gives null when the call may go on, else a refusal code.
 *  When onSpend fails, the answer is the refusal runner:spend_unreadable.
 *  When the agent's own process exits, the runner ends the rest of its group (SIGTERM, then SIGKILL after `graceMs`). A child
 *  that keeps standard output open does not keep the runner waiting: after the grace period the runner closes the pipe.
 *  `first` is the first line that the program reads: {work_item} for the coding agent, {review} for the review session.
 *  Gives {code, result, refusal}. */
export function runAgent({ argv, cwd, item, first = { work_item: item }, env = agentEnv(), onSpend, onProgress, graceMs = AGENT_KILL_GRACE_MS }) {
  return new Promise((resolveRun) => {
    let result = null, refusal = null, chain = Promise.resolve(), exitCode = null, settled = false;
    const p = spawn(argv[0], argv.slice(1), { cwd, env, stdio: ["pipe", "pipe", "inherit"], detached: true });
    const group = (sig) => { try { process.kill(-p.pid, sig); } catch { /* the group has ended */ } };
    /** True while a process of the group lives. ESRCH means that the group has ended. EPERM means that a process of another OS
     *  user lives (the wrapper's user), so it is true. */
    const alive = () => { try { process.kill(-p.pid, 0); return true; } catch (e) { return e?.code === "EPERM"; } };
    let killTimer = null, pipeTimer = null;
    const end = () => {
      group("SIGTERM");
      if (!killTimer) killTimer = setTimeout(() => { if (alive()) group("SIGKILL"); }, graceMs).unref();
    };
    const settle = (code) => {
      if (settled) return;
      settled = true;
      void chain.then(() => resolveRun({ code: code ?? 1, result, refusal }));
    };
    const answer = (o) => { if (!p.stdin.destroyed) p.stdin.write(`${JSON.stringify(o)}\n`); };
    p.stdin.on("error", () => {});
    answer(first);
    createInterface({ input: p.stdout }).on("line", (line) => {
      let ev;
      try { ev = JSON.parse(line); } catch { return; }
      if (!ev || typeof ev !== "object") return;
      // one line at a time, in order: a spending report finishes before the runner reads the next line
      chain = chain.then(async () => {
        if (ev.event === "model_call" && (ev.phase === "before" || ev.phase === "after")) {
          const usd = typeof ev.usd === "number" && Number.isFinite(ev.usd) && ev.usd >= 0 ? ev.usd : 0;
          let code = refusal;
          if (!code) { try { code = await onSpend(ev.phase, usd); } catch { code = "runner:spend_unreadable"; } }
          if (code) { refusal = code; answer({ ok: false, refusal: code }); end(); } else answer({ ok: true });
        } else if (ev.event === "progress" && typeof ev.text === "string") {
          await onProgress?.(ev.text);
        } else if (ev.event === "result") {
          result = ev;
        }
      }).catch(() => {});
    });
    p.on("error", () => { refusal = refusal ?? "runner:agent_not_started"; });
    p.on("exit", (code) => {
      exitCode = code;
      end();
      // the pipe closes when the group ends; when a process keeps it open past the grace period, the runner closes it
      pipeTimer = setTimeout(() => { p.stdout.destroy(); settle(exitCode); }, graceMs + 1000).unref();
    });
    p.on("close", (code) => {
      // a process of the group that still lives gets SIGKILL now; when the group has ended, the runner sends nothing
      if (alive()) group("SIGKILL");
      clearTimeout(killTimer); clearTimeout(pipeTimer);
      settle(exitCode ?? code);
    });
  });
}

// ---------- the runner ----------
/** The runner's state in this process: the work items it holds, each with its branch, pull request and worktree. */
export function newRunner({ api, host, config, token, run = execFile, python = "python3", say = () => {}, env = process.env }) {
  // each program that the runner starts gets an environment without the two credentials, unless the call gives its own (the
  // calls of gitRemote): git and Python get the safe environment of gitSafe on top
  const safeRun = (cmd, args, o = {}) => run(cmd, args, { ...o, env: o.env ?? agentEnv(env) });
  return { api, host, config, token, run: safeRun, python, say, env: agentEnv(env), held: new Map(), restartChecked: false, stopsChecked: false,
    adopted: new Map(), heartbeatMs: HEARTBEAT_MS, reviewLimits: REVIEW_LIMITS, ids: {}, said: {} };
}

/** Runs `fn` while a timer sends the heartbeat every r.heartbeatMs (state audit M-2 of the v0.33 code): the coding agent and the
 *  review session can run longer than the lease. */
async function withHeartbeat(r, fn) {
  const beat = setInterval(() => { r.api.heartbeat().catch(() => {}); }, r.heartbeatMs ?? HEARTBEAT_MS);
  try { return await fn(); } finally { clearInterval(beat); }
}

/** The request id of one intent of a work item: the same id each time the runner tries that write again. A report's key holds
 *  its sequence number, so a later report of the same step is a new write. */
const idFor = (h, key) => (h.ids[key] ??= randomUUID());

/** The progress of a work item for a step: the step's code first, so that a screen or a person reads the state. */
const progressOf = (step, h, extra = "") => {
  const falseOnes = step === "open_only" ? ` False: ${falseConditions(h.cond).join(", ")}.` : "";
  return `[runner:${step}] ${MERGE_STEPS[step].text}${falseOnes}${extra ? ` ${extra}` : ""}${h.prUrl ? ` ${h.prUrl}` : ""}`;
};
/** The codes of the conditions of REQ-RUN-01 that are false, in their order. */
export const falseConditions = (c) => [c && !c.loginIsAgent && "login_not_agent_account", c && !c.rulesetRequires && "ruleset_without_checks",
  c && !c.kitFunction && "no_kit_function"].filter(Boolean);
/** The work item state of a step. */
const stateOf = (step) => (MERGE_STEPS[step].stops ? "stopped" : MERGE_STEPS[step].done ? "done" : MERGE_STEPS[step].waits ? "waiting_on_request" : "working");

/** The key of the request id of a report: the step, the count of the earlier reports and the text. A retry after a lost answer
 *  sends the same text, so it gets the same id and the first answer. The same step with another text (not_pushed or open_only
 *  for another cause) gets a new id, because the server refuses an id used again with other inputs (migration 0230; review of
 *  fd579988a, L-4). */
export const reportIdKey = (step, seq, progress) => JSON.stringify(["report", step, seq, progress]);

/** Reports a step of a work item after reading the stop switch, once for each step. Gives the refusal when the runner may not
 *  write, else null. A step that ends the work item finishes it only after the API writes its report. */
async function reportStep(r, h, step, extra = "") {
  if (h.reported === step) return null;
  const refusal = await mayWriteItem(r, h);
  if (refusal) return refusal;
  const progress = progressOf(step, h, extra);
  h.reportSeq = h.reportSeq ?? 0;
  await r.api.report(h.item.id, stateOf(step), progress, idFor(h, reportIdKey(step, h.reportSeq, progress)));
  h.reportSeq += 1;
  h.reported = step;
  if (MERGE_STEPS[step].done || MERGE_STEPS[step].stops) await finish(r, h);
  return null;
}

/** The runner's own id, read once for each process. */
const runnerIdOf = async (r) => (r.runnerId ??= (await r.api.self()).id);

/** Whether the runner still holds the work item (DEC-248 clause 3; state audit H-1 of 598bb4c6f). The runner reads it again with
 *  GET /api/v1/work-items/:id. Gives true when its runner holds the item in a held state. Gives false when it does not: a person
 *  stopped it, its lease ended, it is done, or the agent account no longer reads it. Gives null when the read fails. */
export async function holdsItem(r, h) {
  let w;
  try { w = await r.api.workItem(h.item.id); r.runnerId = await runnerIdOf(r); } catch { return null; }
  const held = !!w && w.claimed_by === r.runnerId && HELD_STATES.includes(w.state);
  if (!held) h.notHeldState = w ? w.state : "not readable by the agent account";
  return held;
}

/** The log line of a write that the runner did not do (re-review M-1 of f92712c42): may_not_write with its refusal, or
 *  item_unreadable. The runner writes each line once for each work item (sayText), until a write read succeeds again. */
function noteNoWrite(r, h, refusal) {
  const id = h.item.id;
  if (refusal === codeText("item_unreadable")) sayText(r, `unreadable:${id}`, `[${refusal}] ${MERGE_STEPS.item_unreadable.text} Work item ${id}.`);
  else sayText(r, `no_write:${id}`, `[${codeText("may_not_write")}] ${MERGE_STEPS.may_not_write.text} Refusal ${refusal}. Work item ${id}.`);
}

/** The read before each write of a work item: the stop switch and the caps (mayWrite), then the work item again (holdsItem).
 *  Gives null when the runner may write. Else it gives the refusal code, logs it (noteNoWrite), and the runner writes nothing.
 *  When the runner no longer holds the item, it marks the item, and letGo() lets it go after the step. */
async function mayWriteItem(r, h) {
  const refusal = await r.api.mayWrite();
  if (refusal) { noteNoWrite(r, h, refusal); return refusal; }
  const held = await holdsItem(r, h);
  if (held === null) { noteNoWrite(r, h, codeText("item_unreadable")); return codeText("item_unreadable"); }
  if (!held) { h.notHeld = true; return codeText("item_not_held"); }
  // the read succeeds again: a later refusal is logged again
  forgetNoWrite(r, h, true);
  return null;
}

/** Forgets the log line of a write that the runner did not do, so that the next refusal is logged again: the may_not_write line.
 *  When `read` is true (the work item read succeeded, or finish), it also forgets the item_unreadable and item_not_held lines,
 *  and the request_unreadable line. */
function forgetNoWrite(r, h, read) {
  delete r.said[`no_write:${h.item.id}`];
  if (read) { for (const k of ["unreadable", "not_held", "request_unreadable"]) delete r.said[`${k}:${h.item.id}`]; }
}

/** Lets a work item go that the runner no longer holds (h.notHeld): it logs the code and the state that it read, and removes the
 *  worktree and the refs (finish). After a person's stop (the state stopped) while auto-merge is on, it first turns auto-merge off
 *  and reads it back (autoMergeOffAtStop; revision v0.33, DEC-533). Else it writes nothing for the item. Gives true when it let
 *  the item go. Gives false when it keeps the item: the read-back still showed auto-merge on, or the code host failed. The next
 *  tick reads the item again and tries again. */
async function letGo(r, h) {
  if (!h.notHeld || !r.held.has(h.item.id)) return false;
  sayText(r, `not_held:${h.item.id}`, `[${codeText("item_not_held")}] ${MERGE_STEPS.item_not_held.text} Work item ${h.item.id}, state ${h.notHeldState ?? "unknown"}.`);
  if (h.notHeldState === "stopped" && !(await offAtStop(r, h, "a person stopped the work item"))) return false;
  await finish(r, h);
  return true;
}

/** autoMergeOffAtStop, with a failure of the code host logged as auto_merge_still_on (state audit L-2 of the v0.33 code), at a stop
 *  or at the end of a request. Gives true when auto-merge is off. Gives false when it is still on or the code host failed: the
 *  caller keeps the item, and the next tick tries again. */
async function offAtStop(r, h, cause, code) {
  try { return await autoMergeOffAtStop(r, h, cause, code); }
  catch (e) {
    // a failure of the code host at a stop or at the end of a request: the same log code as a read-back that still shows auto-merge on
    r.say(`[${codeText("auto_merge_still_on")}] ${MERGE_STEPS.auto_merge_still_on.text} Work item ${h.item.id}: ${cause}. ${e instanceof Error ? e.message : String(e)}`);
    return false;
  }
}

/** Auto-merge at a stop or at the end of a request (revision v0.33, DEC-532, DEC-533; spec REQ-MERGE-03; plan section 31 item 8).
 *  The callers are these:
 *  - A person stopped the work item, or the stop switch is set (code auto_merge_off_at_stop).
 *  - The request that the coding agent asked for ended (code auto_merge_off_at_request_end; endAgentRequest).
 *  When the item's pull request is open with auto-merge on, the runner turns auto-merge off and reads it back. It makes no other
 *  write. It logs `code`, or auto_merge_still_on when the read-back still shows auto-merge on. Gives true when auto-merge is off
 *  (or the item has no open pull request), false when the read-back still shows it on. A failure of the code host throws: the
 *  caller keeps the item, and the next tick tries again. */
async function autoMergeOffAtStop(r, h, cause, code = "auto_merge_off_at_stop") {
  if (!h.pr) return true;
  const repo = h.item.repository;
  if (!autoMergeOn(await r.host.pullRequest(repo, h.pr))) return true;
  await r.host.disableAutoMerge(repo, h.pr);
  const back = await r.host.pullRequest(repo, h.pr);
  const where = `Work item ${h.item.id}, pull request ${h.prUrl ?? `#${h.pr}`}: ${cause}.`;
  // the pull request merged or closed before the read-back (review L-4 of 27d9782ba): auto-merge has no effect now
  if (back.merged || back.state !== "open") {
    r.say(`[${codeText("pull_request_ended_at_stop")}] ${MERGE_STEPS.pull_request_ended_at_stop.text} The pull request is ${back.merged ? "merged" : "closed"}. ${where}`);
    return true;
  }
  if (autoMergeOn(back)) { r.say(`[${codeText("auto_merge_still_on")}] ${MERGE_STEPS.auto_merge_still_on.text} ${where}`); return false; }
  r.say(`[${codeText(code)}] ${MERGE_STEPS[code].text} ${where}`);
  return true;
}

/** The step that ends a work item at each closed state of the request that the coding agent asked for (revision v0.33, DEC-532).
 *  A pending request keeps the wait, and so does a stale one with the reason REQUEST_NOT_APPROVABLE_NOW. */
export const AGENT_REQUEST_ENDS = { [REQUEST_STATE.granted]: "agent_request_granted", [REQUEST_STATE.declined]: "agent_request_declined",
  [REQUEST_STATE.withdrawn]: "agent_request_closed", [REQUEST_STATE.stale]: "agent_request_closed" };

/** A work item waits on the request that the coding agent asked for (revision v0.33, DEC-532; spec REQ-RUN-07). That request is
 *  of a kind other than dangerous_merge. The runner reads the request. While the request is pending, the item keeps the wait.
 *  It also keeps the wait while nobody can approve the request's GOD act, because that request can wait again (REQ-INB-03).
 *  The request can close: S grants it, S declines it, or it becomes withdrawn or stale. Then the runner withdraws its own pending
 *  dangerous_merge requests of the item's pull request. After that, it reports agent_request_granted, agent_request_declined or
 *  agent_request_closed. The runner does not close, merge or update the pull request. At a cap the runner may not write. Then
 *  the withdrawal and the report wait, and a later tick tries again. The function gives the refusal, or null. */
async function endAgentRequest(r, h) {
  // The raise gave no request id (state audit L-3 of the v0.33 code; revision v0.34 G2). The runner looks at its own raised requests
  // of the same kind and project, raised at or after its claim of the item. It takes the request only when exactly one matches.
  // Else it stops the item with agent_request_unknown. A replay of the raise cannot name the request: the API gives the first
  // answer again unchanged, and the ids of the item do not stay after a restart.
  if (!h.agentRequestId) {
    const since = Date.parse(h.claimedAt ?? "");
    const own = Number.isNaN(since) ? [] : (await r.api.raised()).filter((x) => x.kind === h.agentRequestKind && x.project_id === h.item.project_id
      && Date.parse(x.raised_at) >= since);
    h.agentRequestId = own.length === 1 ? own[0].id : null;
  }
  let step = "agent_request_unknown"; let kind = h.agentRequestKind ?? "unknown";
  if (h.agentRequestId) {
    let q;
    try { q = await r.api.request(h.agentRequestId); }
    catch (e) {
      sayText(r, `request_unreadable:${h.item.id}`, `[${codeText("request_unreadable")}] ${MERGE_STEPS.request_unreadable.text} Work item ${h.item.id}, request ${h.agentRequestId}: ${e instanceof Error ? e.message : String(e)}`);
      return null;
    }
    delete r.said[`request_unreadable:${h.item.id}`];   // the read succeeded
    step = q.stale_code !== REQUEST_NOT_APPROVABLE_NOW && Object.hasOwn(AGENT_REQUEST_ENDS, q.state) ? AGENT_REQUEST_ENDS[q.state] : null;
    kind = q.kind;
    if (!step) return null;
  }
  const refusal = await mayWriteItem(r, h);
  if (refusal) return refusal;
  // the pull request stays open with auto-merge off (state audit L-5 of the v0.33 code): when auto-merge is on, the runner turns it
  // off and reads it back first. When the read-back still shows it on, the report waits for the next tick.
  if (!(await offAtStop(r, h, "the request that the coding agent asked for ended", "auto_merge_off_at_request_end"))) return null;
  await withdrawOwnDangerous(r, h);
  return reportStep(r, h, step, `The kind is ${kind}.`);
}

/** Withdraws the runner's own pending dangerous_merge requests of the item's pull request (POST /api/v1/requests/:id/withdrawal).
 *  endAgentRequest and reportRestarted call it before the report that ends the item (revision v0.33, DEC-532; state audit M-3 of
 *  the v0.33 code). The request id of each withdrawal stays the same when the runner tries again. */
async function withdrawOwnDangerous(r, h) {
  if (!h.pr) return;
  const fold = (x) => String(x ?? "").toLowerCase();
  const pending = (await r.api.raised()).filter((x) => x.kind === "dangerous_merge" && x.state === REQUEST_STATE.pending
    && fold(x.subject?.repository) === fold(h.item.repository) && Number(x.subject?.pull_request) === Number(h.pr));
  for (const x of pending) await r.api.withdraw(x.id, idFor(h, `withdraw:${x.id}`));
}

/** The three conditions of REQ-RUN-01 for the head commit, judged against the base tip `baseSha` in the store. */
async function judge(r, h, baseSha, head) {
  h.cond = await mergeConditions({ host: r.host, repo: h.item.repository, baseBranch: h.item.base_branch, store: h.store, baseSha, head,
    run: r.run, python: r.python, env: agentEnv(r.env) });
  h.condFor = { base: baseSha, head };
}

/** The head commit of the runner's branch on the code host, fetched into the store. */
const storeHead = (r, h) => must(gitLocal(r, h.store, ["rev-parse", "--verify", `${refsOf(h.item.id).branch}^{commit}`]), "git rev-parse");
const storeBase = (r, h) => must(gitLocal(r, h.store, ["rev-parse", "--verify", `${refsOf(h.item.id).base}^{commit}`]), "git rev-parse");

/** The conditions again when the base tip or the head moved after the last judgement, so that the runner decides "dangerous"
 *  for what lands now. A pull request that became dangerous gets its dangerous_merge request for the head commit. Gives a refusal when
 *  the runner may not write that request. */
async function rejudge(r, h) {
  const [tip, pr] = await Promise.all([r.host.branchTip(h.item.repository, h.item.base_branch), r.host.pullRequest(h.item.repository, h.pr)]);
  if (h.condFor && tip.sha === h.condFor.base && pr.head === h.condFor.head) return null;
  await fetchRemote(r, h, { branch: true });
  const [baseSha, head] = [await storeBase(r, h), await storeHead(r, h)];
  const was = h.cond?.mergeRule && h.cond?.dangerous && h.condFor?.head === head;
  await judge(r, h, baseSha, head);
  // the runner reads [roles] god of the new base tip before it raises the request (R4); when it names the login, advance() stops the item
  h.godBlock = await godRefusal(r, h, baseSha);
  if (h.godBlock) return null;
  if (h.cond.mergeRule && h.cond.dangerous && !was) {
    const refusal = await mayWriteItem(r, h);
    if (refusal) { h.condFor = null; return refusal; }   // judged again on the next tick, so the request is not lost
    await raiseDangerous(r, h, head);
  }
  return null;
}

/** The dangerous_merge request for the head commit (REQ-INB-02): the API makes the earlier pending ones of this agent account for
 *  this pull request stale (DEC-456 Q2, DEC-459 (1)). */
async function raiseDangerous(r, h, head) {
  await r.api.raise({ kind: "dangerous_merge", projectId: h.item.project_id,
    subject: { repository: h.item.repository, pull_request: h.pr, head_sha: head },
    reason: `The runner's pull request ${h.prUrl ?? `#${h.pr}`} changes a dangerous path: ${[...new Set(h.cond.dangers.map((d) => d[0]))].join(", ")}.`.slice(0, 2000),
    ifGranted: "The runner merges the pull request when an approver's approval and the required checks also cover this head commit.",
    ifDeclined: "The runner does not merge the pull request." }, idFor(h, `raise:dangerous_merge:${head}`));
}

/** The runner's code-host login, read once for each process. */
const loginOf = async (r) => (r.login ??= await r.host.login());

/** Why [roles] god of sdd/sdd.toml at the commit `rev` of the store keeps the runner from the item (R4): its login is in the list
 *  (compared casefolded), or the file cannot be read or parsed. A missing file or list is an empty list. Gives null when the
 *  runner may go on. */
async function godRefusal(r, h, rev) {
  let text;
  try { text = await tomlAt({ store: h.store, rev, run: r.run, env: agentEnv(r.env) }); }
  catch (e) { return `sdd/sdd.toml at ${rev.slice(0, 12)} is not readable: ${e instanceof Error ? e.message : String(e)}`; }
  const g = await godList({ text, run: r.run, python: r.python, env: agentEnv(r.env) });
  if (g.error) return `sdd/sdd.toml at ${rev.slice(0, 12)} is not parsable: ${g.error}`;
  const login = await loginOf(r);
  if (!login) return "the runner cannot read its code-host login";
  return listsLogin(g.god, login) ? `[roles] god at ${rev.slice(0, 12)} names the runner's login ${login}` : null;
}

/** The time that the command isolation.killAll may run. */
export const KILL_ALL_TIMEOUT_MS = 60 * 1000;
/** Ends each process of the coding agent and of the review session (M-1 of the review of 968eaa480). The runner runs the
 *  operator's command isolation.killAll. The command must end each process of the agent's OS user or container, and it must exit
 *  with code 0 only when no process remains. Another exit code throws: the runner then does not read or delete the worktree. A
 *  process that the agent detached from its process group does not escape this command. */
async function endAgentProcesses(r) {
  const k = r.config.isolation.killAll;
  const out = await r.run(k[0], k.slice(1), { env: agentEnv(r.env), timeoutMs: KILL_ALL_TIMEOUT_MS });
  if (out.code !== 0) {
    throw new RunnerError("agent_not_ended", `The command isolation.killAll exited with code ${out.code}, so a process of the agent can remain. ${String(out.stderr ?? "").trim().split("\n").pop() ?? ""}`.trim());
  }
}

/** The environment without HOME (the review session's, M-1 of the review of d303ee0b6). */
const withoutHome = (env) => { const out = { ...env }; delete out.HOME; return out; };
/** The longest diff that a review session gets on its first line. The runner cuts a longer diff, and diff_truncated says so. The
 *  file diff_file has the whole diff. */
export const REVIEW_DIFF_MAX = 200_000;
/** The options of each diff that the review session gets. The commit under review cannot change what the diff shows:
 *  - `--text`: git shows the lines of each file, also when an attribute or a NUL byte in the content makes the file binary for git.
 *  - `--no-ext-diff`, `--no-textconv`: git runs no other program for the text of a file.
 *  - `--no-renames`: each changed file has its own part, and no limit of the rename search applies.
 *  - `--ignore-submodules=none`: no .gitmodules file and no config key hides a submodule that moved. */
const REVIEW_DIFF_ARGS = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--text", "--no-renames", "--ignore-submodules=none", "--submodule=short"];
/** The first line of the part of one file in the diff. Each line of a file's content starts with another character. */
const DIFF_PART = "diff --git ";

/** Writes a new file `path` in parts. The runner owns the file. Another OS user can read the complete file and cannot change it.
 *  - `write` gives false after an error.
 *  - `end` always closes the file. `whole` says that each byte came. Only then `end` compares the size of the file with the bytes
 *    that came, and gives the file its mode 0644. In each other case the mode stays 0600.
 *  - `end` gives {error, sha256}: why the runner cannot write the file (else null), and the SHA-256 of the bytes that came. */
export function newReadOnlyFile(path) {
  let fd = null, size = 0, error = null;
  const hash = createHash("sha256");
  const at = (f) => { if (error === null) try { f(); } catch (e) { error = `${path} is not writable: ${e?.code ?? e}`; } return error === null; };
  at(() => { fd = openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600); });
  return {
    write: (b) => at(() => {
      for (let n = 0; n < b.length;) { const w = writeSync(fd, b, n); if (w <= 0) throw new Error("no byte was written"); n += w; }
      size += b.length;
      hash.update(b);
    }),
    end(whole) {
      if (whole) {
        at(() => { if (fstatSync(fd).size !== size) error = `${path} is not complete`; });
        at(() => fchmodSync(fd, 0o644));
      }
      // not in at(): the file closes after an error too, else a deleted file keeps its disk space until the runner stops
      if (fd !== null) try { closeSync(fd); } catch (e) { error ??= `${path} is not writable: ${e?.code ?? e}`; }
      fd = null;
      return { error, sha256: hash.digest("hex") };
    },
  };
}

/** Counts the lines that start with `mark` in bytes that come in parts. Only "\n" ends a line here: a file can hold other
 *  characters that end a line. */
function lineCounter(mark) {
  const wanted = Buffer.from(`\n${mark}`);
  let count = 0, rest = Buffer.from("\n");   // the end of the earlier parts, shorter than `wanted`
  return { count: () => count, push(b) {
    const all = Buffer.concat([rest, b]);
    for (let i = all.indexOf(wanted); i >= 0; i = all.indexOf(wanted, i + 1)) count += 1;
    rest = all.subarray(Math.max(0, all.length - wanted.length + 1));
  } };
}

/** The diff `base...head` for the review session, and the changed files that its short form does not show in full.
 *  - The whole diff goes to the new file `file` as it comes from git, so a large diff does not stay in memory. The runner cuts
 *    nothing in the file.
 *  - `diff` is the first REVIEW_DIFF_MAX characters.
 *  - `missing` names each changed file with no part in `diff`, and the file whose part the limit cuts: {path, status}, with the
 *    status letter of git (A, M, D or T).
 *  - `sha256` is the SHA-256 of the file. Only the runner knows it: the session gets the path of the file and not this value.
 *  Gives {failed, diff, truncated, missing, sha256}. `failed` says why the session cannot get the whole change, else it is null: a limit
 *  of REVIEW_LIMITS, or a file that the runner cannot write in full. A git command that fails throws. */
async function reviewDiff(r, h, base, head, file) {
  const git = (args, onStdout) => gitSafe(r.run, h.store, [...REVIEW_DIFF_ARGS, ...args, `${base}...${head}`, "--"], agentEnv(r.env), { onStdout });
  const bad = (g) => new RunnerError("git_failed", `git diff of the head commit failed: ${String(g.stderr).trim().split("\n").pop() || "its output is not correct"}`);
  // the changed files, in the order of the diff
  const { listed, diff: bytesMax } = r.reviewLimits;
  const decoder = new TextDecoder();
  let list = "", fields = 0, over = false;
  const l = await git(["--raw", "-z", "--abbrev=40"], (d) => {
    list += decoder.decode(d, { stream: true });
    for (const b of d) if (b === 0) fields += 1;
    over = fields > 2 * listed || list.length > (listed + 1) * 5000;   // a path has at most 4096 bytes on the hosts of the runner
    return !over;
  });
  if (over) return { failed: `the change is over the limit of ${listed} changed files` };
  if (l.code !== 0) throw bad(l);
  const parts = list.split("\0"), changed = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const m = /^:\d{6} \d{6} [0-9a-f]+ [0-9a-f]+ ([A-Z])\d*$/.exec(parts[i]);
    if (!m) throw bad(l);
    changed.push({ path: parts[i + 1], status: m[1] });
  }
  const out = newReadOnlyFile(file), parted = lineCounter(DIFF_PART), kept = lineCounter(DIFF_PART);
  const text = new TextDecoder("utf-8", { ignoreBOM: true });
  let diff = "", size = 0;
  let d;
  try {
    d = await git([], (b) => {
      size += b.length;
      if (size > bytesMax || !out.write(b)) return false;
      parted.push(b);
      if (diff.length <= REVIEW_DIFF_MAX) diff += text.decode(b, { stream: true });
      return true;
    });
  } catch (e) { out.end(false); throw e; }   // git did not run: the file closes here too
  const { error: failed, sha256 } = out.end(d.code === 0 && size <= bytesMax);
  if (size > bytesMax) return { failed: `the diff is over the limit of ${bytesMax} bytes` };
  if (failed) return { failed };
  // git gives a file whose type changed (T) in two parts: the old file deleted, then the new file added
  const partsOf = (c) => (c.status === "T" ? 2 : 1);
  if (d.code !== 0 || parted.count() !== changed.reduce((n, c) => n + partsOf(c), 0)) throw bad(d);
  const truncated = diff.length > REVIEW_DIFF_MAX;
  if (!truncated) return { failed: null, diff, truncated, missing: [], sha256 };
  diff = diff.slice(0, REVIEW_DIFF_MAX);
  kept.push(Buffer.from(diff));
  let whole = kept.count() - 1;   // the limit cuts the last part
  let first = 0;
  while (first < changed.length && whole >= partsOf(changed[first])) { whole -= partsOf(changed[first]); first += 1; }
  return { failed: null, diff, truncated, missing: changed.slice(first), sha256 };
}

/** The review session of a head commit (R2).
 *  - The runner ends each process of the agent first. Then it starts a fresh program through the review wrapper
 *    (isolation.reviewWrapper), in a new folder with the files of the head commit (reviewRoot()).
 *  - The runner gives the session no HOME. The review wrapper must make a new empty home folder as the review user (for example
 *    with mktemp -d), and it must not use the runner's home folder.
 *  - The runner reports the session's spending like the coding agent's.
 *  - The runner posts the result as an issue comment. Its first line has the form of reviewLine().
 *  - One session for each head. The runner keeps the result before it posts it, so a failed post tries the post again, not a new
 *    session. The runner does not review again a head whose session failed, or whose processes isolation.killAll did not end.
 *  Gives {} when the comment is posted, {refusal} when the runner may not write or when the runner stopped the session before a
 *  model call, and {failed} for a session that gave no result. */
async function reviewHead(r, h, head) {
  h.reviews = h.reviews ?? {};
  const was = h.reviews[head];
  if (was?.failed) return { failed: was.failed };
  if (was?.posted) return {};
  if (!was) {
    const refusal = await mayWriteItem(r, h);
    if (refusal) return { refusal };
    let out;
    try { out = await runReview(r, h, head); } catch (e) {
      // isolation.killAll failed: the runner keeps the folders and starts no new session for this head
      if (!(e instanceof RunnerError) || e.code !== "agent_not_ended") throw e;
      h.keepWorktree = true;
      out = { failed: e.message };
    }
    if (out.refusal) return { refusal: out.refusal };
    h.reviews[head] = out;
    if (out.failed) return { failed: out.failed };
  }
  const kept = h.reviews[head];
  const again = await mayWriteItem(r, h);
  if (again) return { refusal: again };
  await r.host.postComment(h.item.repository, h.pr, `${reviewLine(head, kept.counts)}\n\n${kept.summary}`.trim());
  kept.posted = true;
  return {};
}

/** The runner's own folder for the review sessions, beside the store and outside the worktrees: mode 0711, so that another user
 *  can go through it but cannot list it or write in it. */
export const reviewRoot = (config) => `${resolve(config.store)}-review`;
/** Makes reviewRoot() and checks it: a real folder of the runner's OS user with mode 0711. Else it throws. */
function makeReviewRoot(r) {
  const root = reviewRoot(r.config);
  mkdirSync(root, { recursive: true, mode: 0o711 });
  const bad = () => new RunnerError("bad_config", `The review folder ${root} is not a folder of the runner with mode 0711.`);
  // lstat first: the runner changes the mode only of a real folder that its own OS user owns
  const st = lstatSync(root);
  if (st.isSymbolicLink() || !st.isDirectory() || (typeof process.getuid === "function" && st.uid !== process.getuid())) throw bad();
  chmodSync(root, 0o711);
  if ((lstatSync(root).mode & 0o777) !== 0o711) throw bad();
  return root;
}

/** Deletes each review folder and each file of a diff that an earlier process of the runner left in reviewRoot(). startRunner calls
 *  it after isolation.killAll ended each process of an earlier review session. rmSync deletes a link and does not follow it. */
function clearReviewRoot(root) {
  for (const n of readdirSync(root)) if (n.startsWith("review-")) {
    try { rmSync(join(root, n), { recursive: true, force: true }); } catch (e) {
      throw new RunnerError("bad_config", `The runner cannot delete ${join(root, n)}, which an earlier review session left (${e?.code ?? e}).`);
    }
  }
}

/** Runs `f`, a step before the review session of `head`: a git command, or work on the review folder. A failure throws, and the
 *  runner tries again at the next tick. After DELIVER_TRIES failures for this head, it gives {failed}, so the item ends with
 *  review_failed. */
async function beforeReview(h, head, f) {
  try { return await f(); } catch (e) {
    h.reviewTries = h.reviewTries ?? {};
    h.reviewTries[head] = (h.reviewTries[head] ?? 0) + 1;
    if (h.reviewTries[head] < DELIVER_TRIES) throw e;
    return { failed: `the steps before the review session failed ${DELIVER_TRIES} times, the last time with: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/** Runs the review session of `head` (reviewHead). Gives {counts, summary}, {failed} or {refusal}. */
async function runReview(r, h, head) {
  await endAgentProcesses(r);
  // the review session's home folder must be empty before each session (review L-4 of d4acad365)
  if (!(await reviewHomeEmpty({ reviewWrapper: r.config.isolation.reviewWrapper, node: r.config.isolation.node ?? "node", run: r.run,
    env: withoutHome(agentEnv(r.env)) }))) {
    return { failed: "the review session's home folder is not empty, or the runner could not read it, so no session started" };
  }
  // mkdtemp gives a name that another user cannot guess, and mode 0700. With the real path, diff_file is also the wrapper's "$PWD.diff".
  const start = await beforeReview(h, head, async () => ({ base: await storeBase(r, h),
    dir: mkdtempSync(join(realpathSync(makeReviewRoot(r)), `review-${h.item.id}-`)) }));
  if (start.failed) return { failed: `no session started: ${start.failed}` };
  const { base, dir } = start;
  const diffFile = `${dir}.diff`;   // beside the folder, so it is not one of the files of the head commit
  let ended = true;   // no process of the session runs yet, so a failure before the session also deletes the folder
  try {
    // the files come from the tree and the blobs, so no attribute of the head commit changes the folder (exportTree)
    const files = await beforeReview(h, head, async () => {
      const out = await exportTree({ store: h.store, rev: head, dir, limits: r.reviewLimits, run: r.run, env: agentEnv(r.env) });
      // the review wrapper's user reads the files; no other user can write in the folder
      if (!out.failed) chmodSync(dir, 0o755);
      return out;
    });
    if (files.failed) return { failed: `the review folder is not complete, so no session started: ${files.failed}` };
    const d = await beforeReview(h, head, () => reviewDiff(r, h, base, head, diffFile));
    if (d.failed) return { failed: `the review session cannot get the whole diff, so no session started: ${d.failed}` };
    ended = false;
    const ran = await withHeartbeat(r, () => runAgent({ argv: [...r.config.isolation.reviewWrapper, ...r.config.review], cwd: dir, item: h.item,
      env: withoutHome(agentEnv(r.env)), first: { review: { work_item: h.item, head, base, diff: d.diff, diff_truncated: d.truncated,
        diff_file: diffFile, files_not_in_diff: d.missing, files_not_in_folder: files.notWritten } },
      onSpend: (_phase, usd) => spendFor(r, h, usd) }));
    await endAgentProcesses(r);
    ended = true;
    if (ran.refusal && ran.refusal !== "runner:agent_not_started") return { refusal: ran.refusal };
    const c = ran.result?.review;
    const count = (n) => Number.isSafeInteger(n) && n >= 0;
    if (ran.refusal || ran.code !== 0 || !c || !count(c.high) || !count(c.medium) || !count(c.low)) {
      return { failed: ran.refusal ?? (ran.code !== 0 ? `the review session exited with code ${ran.code}` : "the review session gave no result") };
    }
    // the counts are for the whole change only when the program read the whole diff (REQ-MERGE-03)
    if (d.missing.length && c.diff_sha256 !== d.sha256) {
      return { failed: `the review session's result ${c.diff_sha256 === undefined ? "has no diff_sha256" : "has a wrong diff_sha256"}, so nothing shows that it read the whole diff in diff_file` };
    }
    const summary = typeof ran.result.summary === "string" ? ran.result.summary.slice(0, 60_000) : "";
    return { counts: { high: c.high, medium: c.medium, low: c.low }, summary };
  } finally {
    // the runner deletes the folder and the file of the diff only when no process of the session remains
    if (ended) for (const p of [diffFile, dir]) rmSync(p, { recursive: true, force: true });
  }
}

/** The spending report of a model call of the coding agent or the review session (REQ-RUN-04). The API takes it in every state.
 *  Then the runner reads the work item again (state audit H-1 of 598bb4c6f). When it no longer holds the item, the answer is
 *  item_not_held, and the runner ends the program before its next model call. A read that fails does not end the program (review
 *  M-2 of 3497512ef): each later write reads the item again and writes nothing while the read fails (mayWriteItem). Gives null
 *  when the call may go on. */
async function spendFor(r, h, usd) {
  const s = await r.api.spend(usd, h.item.id);
  if (s.refusal) return s.refusal;
  if ((await holdsItem(r, h)) === false) { h.notHeld = true; return codeText("item_not_held"); }
  return null;
}

/** The base branch moved after the last review evidence run (R5): the runner merges the base tip into its branch by a signed merge
 *  commit made in its own store, turns auto-merge off and reads it back, and pushes. It reruns no check. Gives the step. */
async function updateBranch(r, h) {
  const [head, base] = [await storeHead(r, h), await storeBase(r, h)];
  const m = await mergeTree({ store: h.store, head, base, run: r.run, env: agentEnv(r.env) });
  if (m.conflict) { h.phase = "base_conflict"; return { step: "base_conflict" }; }
  const commit = await signedCommit({ store: h.store, tree: m.tree, parents: [head, base], signing: r.config.signing, run: r.run, env: agentEnv(r.env),
    message: `Merge the base branch ${h.item.base_branch} into ${h.branch}\n\nThe runner updates its branch because the base moved (work item ${h.item.id}).` });
  const pr = await r.host.pullRequest(h.item.repository, h.pr);
  if (autoMergeOn(pr)) await r.host.disableAutoMerge(h.item.repository, h.pr);
  let why;
  try { why = await pushBranch(r, h, commit); }   // it reads the auto-merge state back first
  catch (e) {
    // a push that fails ends the item after DELIVER_TRIES tries, as deliverFailed does (guide review N-5 of dfb050913)
    h.updateTries = (h.updateTries ?? 0) + 1;
    if (h.updateTries < DELIVER_TRIES) throw e;
    h.phase = "base_update_failed"; h.error = e instanceof Error ? e.message : String(e);
    return { step: "base_update_failed", why: h.error.slice(0, 500) };
  }
  if (why === "pr_closed") return { step: "pr_closed" };
  if (why === "auto_merge_on") return { step: "not_pushed" };
  if (why) return { step: "may_not_write", refusal: why };
  h.pushed = commit;
  h.updateTries = 0;   // the count starts again after a push that succeeds (review L-2 of 3497512ef)
  return { step: "base_updated" };
}

/** One step of the merge rule for a held work item, and its report. Ends the work item when the step is final and its report is
 *  written. Before the step, the runner reads [roles] god of the base tip (R4). */
export async function advance(r, h) {
  const refused = await rejudge(r, h);
  if (refused) { h.last = { step: "may_not_write", refusal: refused }; return h.last; }
  const god = h.godBlock ?? await godRefusal(r, h, await storeBase(r, h));
  if (god) {
    h.phase = "runner_login_holds_god"; h.error = god;
    h.last = { step: "runner_login_holds_god", why: god };
    await reportStep(r, h, "runner_login_holds_god", god);
    return h.last;
  }
  const s = await mergeStep({ host: r.host, repo: h.item.repository, pr: h.pr, cond: h.cond, head: h.condFor.head, base: h.item.base_branch,
    agentAccount: h.agentAccount, mayWrite: () => mayWriteItem(r, h), raised: r.api.raised, review: (head) => reviewHead(r, h, head),
    update: () => updateBranch(r, h), checkOffFor: h.checkOffFor ?? null });
  h.last = s;
  if (s.step === "may_not_write") return s;   // no write while the runner may not write; the next tick reads the switch again
  // A dangerous pull request (revision v0.34 G1, DEC-537): first the runner withdraws its own pending dangerous_merge request of the
  // pull request, after the read of the stop switch, the caps and the work item. When it may not write, it writes nothing now, and
  // the next tick reads the checks again.
  if (s.step === "required_check_failed" && s.dangerous) {
    const refusal = await mayWriteItem(r, h);
    if (refusal) { h.last = { step: "may_not_write", refusal }; return h.last; }
    await withdrawOwnDangerous(r, h);
  }
  // Auto-merge is off now, or the withdrawal is done. When the API refuses this report, a later tick reports the stop again from the
  // phase (revision v0.32 F1).
  if (s.step === "required_check_failed") { h.phase = s.step; h.error = s.why ?? ""; }
  // The read-back still showed auto-merge on. The next tick reads the checks of this head again before it can turn auto-merge on.
  if (s.step === "not_pushed" && s.check) h.checkOffFor = s.head;
  if (s.step === "head_moved" || s.step === "base_updated") h.condFor = null;   // the next tick judges the new head
  await reportStep(r, h, s.step, s.why ?? "");
  return s;
}

/** Lets a work item go: it removes the item's worktree and its refs in the store. */
async function finish(r, h) {
  r.held.delete(h.item.id);
  forgetNoWrite(r, h, true);   // no log key stays for an item that the runner no longer holds (round 3 L-1 of c1ba48403)
  if (h.worktree && !h.keepWorktree) rmSync(h.worktree, { recursive: true, force: true });
  if (h.store) for (const ref of Object.values(refsOf(h.item.id))) await gitLocal(r, h.store, ["update-ref", "-d", ref]);
}

/** Pushes the agent's head commit from the store: the auto-merge read-back first (the push goes only when auto-merge is off),
 *  then the stop switch. Gives null when pushed, else why not. */
export async function pushBranch(r, h, head) {
  if (h.pr) {
    const p = await r.host.pullRequest(h.item.repository, h.pr);
    if (p.merged || p.state !== "open") return "pr_closed";
    if (autoMergeOn(p)) return "auto_merge_on";
  }
  const refusal = await mayWriteItem(r, h);
  if (refusal) return refusal;
  const remote = r.host.remote(h.item.repository);
  await must(gitRemote({ run: r.run, store: h.store, token: r.token, host: remote.host, env: r.env,
    args: ["push", "-q", "--no-verify", remote.url, `${head}:refs/heads/${h.branch}`] }), "git push");
  return null;
}

/** The progress text of the coding agent, as the runner reports it: "[agent] " first, unless the text already starts so. So
 *  the text never starts with a step of the runner ("[runner:<step>]"), which the screen words (review M-3 of 3497512ef). */
export const agentProgress = (text) => (String(text).startsWith("[agent] ") ? String(text) : `[agent] ${text}`);

/** Runs one claimed work item: its worktree and the coding agent, then deliver(). When the runner no longer holds the item, it
 *  lets the item go (letGo) and gives the step item_not_held. */
export async function runWorkItem(r, item, agentAccount) {
  const h = { item, store: null, branch: branchName(item), pr: null, prUrl: null, worktree: null, cond: null, condFor: null, agentAccount,
    reported: null, ran: null, startSha: null, pushed: null, evidenceDone: false, requestDone: false, delivered: false, phase: null, ids: {},
    claimedAt: typeof item.updated_at === "string" ? item.updated_at : null };   // the claim sets updated_at (claim_work_item)
  r.held.set(item.id, h);
  const out = await workOn(r, h);
  return (await letGo(r, h)) ? { step: "item_not_held" } : out;
}

/** The steps of runWorkItem for the held item `h`. */
async function workOn(r, h) {
  const { item } = h;
  try {
    if (!UUID_RE.test(String(item.id))) throw new RunnerError("bad_work_item", "The work item's id is not a UUID.");
    if (!validRepo(item.repository) || !Array.isArray(r.config.repositories) || !r.config.repositories.includes(item.repository)) {
      h.phase = "no_repository";
      return (await reportStep(r, h, "no_repository", item.repository)) ? { step: "may_not_write" } : { step: "no_repository" };
    }
    h.store = await ensureStore(r, item.repository);
    await must(gitLocal(r, h.store, ["check-ref-format", "--branch", h.branch]), `the branch name ${h.branch}`);
    const hasBranch = await fetchRemote(r, h, { branch: true });
    const refs = refsOf(item.id);
    h.startSha = await must(gitLocal(r, h.store, ["rev-parse", "--verify", `${hasBranch ? refs.branch : refs.base}^{commit}`]), "git rev-parse");
    h.pushed = hasBranch ? h.startSha : null;
    // [roles] god of the base branch, before the work (R4)
    const god = await godRefusal(r, h, await storeBase(r, h));
    if (god) {
      h.phase = "runner_login_holds_god"; h.error = god;
      return (await reportStep(r, h, "runner_login_holds_god", god)) ? { step: "may_not_write" } : { step: "runner_login_holds_god" };
    }
    // the worktree: a repository of its own, with no remote. The store is not one of its remotes. So the agent's git does not
    // write there.
    h.worktree = join(resolve(r.config.worktrees), item.id);
    rmSync(h.worktree, { recursive: true, force: true });
    mkdirSync(h.worktree, { recursive: true });
    // the real folder that the runner made (guide review H-1): deliver() compares it before it reads the worktree
    const made = lstatSync(h.worktree);
    h.worktreeId = { dev: made.dev, ino: made.ino };
    await must(r.run("git", ["init", "-q", h.worktree], { env: gitEnv(agentEnv(r.env)) }), "git init of the worktree");
    mkdirSync(join(h.worktree, ".git", "info"), { recursive: true });
    writeFileSync(join(h.worktree, ".git", "info", "attributes"), WORKTREE_ATTRIBUTES);
    await must(gitLocal(r, h.worktree, ["fetch", "-q", "--no-tags", "--no-write-fetch-head", h.store, `+${hasBranch ? refs.branch : refs.base}:refs/heads/${h.branch}`]), "git fetch into the worktree");
    await must(gitLocal(r, h.worktree, ["checkout", "-q", h.branch]), "git checkout");
    if (await reportStep(r, h, "working")) { h.phase = "not_started"; return { step: "may_not_write" }; }

    const ran = await withHeartbeat(r, () => runAgent({ argv: [...r.config.isolation.wrapper, ...r.config.agent], cwd: h.worktree, item, env: agentEnv(r.env),
        // At agent:runner_cap_reached or agent:runner_budget_reached the runner stops the agent. The spending request at a cap is
        // capRequest()'s, at the next tick (R3).
        onSpend: (_phase, usd) => spendFor(r, h, usd),
        // the agent's text starts with "[agent] ", so it cannot show a step of the runner on the screen (review M-3 of 3497512ef)
        onProgress: async (text) => { if (!(await mayWriteItem(r, h))) await r.api.report(item.id, "working", agentProgress(text)); } }));
    // each process of the agent ends before the runner reads or deletes the worktree (M-1 of the review of 968eaa480)
    try { await endAgentProcesses(r); } catch (e) { h.keepWorktree = true; throw e; }
    if (h.notHeld) return { step: "item_not_held" };   // the agent is ended; runWorkItem lets the item go and writes nothing
    if (ran.refusal === "runner:agent_not_started") throw new RunnerError("agent_not_started", "The coding agent did not start.");
    if (ran.refusal) {
      // The agent stopped before a model call. Its work is not complete, so the runner pushes nothing of it.
      // When the runner may write, it reports the item done with this code. A person makes a new work item for the rest.
      r.say(`[${codeText("agent_stopped")}] ${MERGE_STEPS.agent_stopped.text} Work item ${item.id}: ${ran.refusal}`);
      h.phase = "agent_stopped"; h.refusal = ran.refusal;
      await reportStep(r, h, "agent_stopped", `(${ran.refusal})`);
      return { step: "may_not_write", refusal: ran.refusal };
    }
    h.ran = ran;
    return await deliver(r, h);
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    r.say(`[${codeText("run_failed")}] ${MERGE_STEPS.run_failed.text} Work item ${item.id}: ${why}`);
    if (!h.ran) {
      // Before the coding agent finished, the item ends with the step `failed` when the runner may write.
      // Else a later tick reports it.
      h.phase = "failed"; h.error = why;
      await reportStep(r, h, "failed", why.slice(0, 500)).catch(() => {});
      return { step: "failed", error: e };
    }
    // an error of the merge rule after the delivery is not a delivery failure: a later tick tries the step again
    return h.delivered ? { step: "failed", error: e } : deliverFailed(r, h, e);
  }
}

/** The most tries of a delivery that fails for a reason that can go away: a git or network error, an answer 5xx of the code
 *  host, or a rate limit. */
export const DELIVER_TRIES = 5;

/** A delivery that failed after the coding agent finished.
 *  An answer 4xx of the code host that is not a rate limit (422, 404, 401 and the others) does not go away when the runner
 *  tries again. So the runner ends the item with the step deliver_failed at once.
 *  Another failure, a git failure included, ends it so after DELIVER_TRIES tries. Until then the worktree and the agent's work
 *  stay, and a later tick tries the delivery again.
 *  reportStep reads the stop switch first. */
async function deliverFailed(r, h, e) {
  h.deliverTries = (h.deliverTries ?? 0) + 1;
  const lasting = e instanceof CodeHostError && !e.transient && e.status >= 400 && e.status < 500;
  if (!lasting && h.deliverTries < DELIVER_TRIES) return { step: "failed", error: e };
  h.phase = "deliver_failed"; h.error = e instanceof Error ? e.message : String(e);
  await reportStep(r, h, "deliver_failed", h.error.slice(0, 500)).catch(() => {});
  return { step: "deliver_failed", error: e };
}

/** After the coding agent: the push, the pull request, the dangerous_merge request, the evidence, the agent's request and the
 *  first step of the merge rule.
 *  The runner does each part once.
 *  When the runner may not write, it returns. A later tick calls it again. */
export async function deliver(r, h) {
  const { item, ran } = h;
  const summary = typeof ran.result?.summary === "string" ? ran.result.summary : "";
  if (ran.code !== 0) return (await reportStep(r, h, "agent_failed", `Code ${ran.code}. ${summary}`)) ? { step: "may_not_write" } : { step: "agent_failed" };
  // the project of the evidence's package, before any write (R7): a package of another project, or a read that fails, stops the
  // item, and the runner submits and pushes nothing
  const ev = ran.result?.evidence;
  const hasEvidence = ev && typeof ev.packageId === "string" && UUID_RE.test(ev.packageId) && ev.delivery && typeof ev.delivery === "object";
  if (hasEvidence && !h.evidenceDone && !h.evidenceChecked) {
    let project = null;
    try { project = await r.api.packageProject(ev.packageId); } catch (e) { h.error = e instanceof Error ? e.message : String(e); }
    if (project !== item.project_id) {
      h.phase = "evidence_other_project";
      const why = project ? `The package ${ev.packageId} is of the project ${project}.` : `The read of the package ${ev.packageId} failed: ${String(h.error ?? "").slice(0, 300)}`;
      return (await reportStep(r, h, "evidence_other_project", why)) ? { step: "may_not_write" } : { step: "evidence_other_project" };
    }
    h.evidenceChecked = true;
  }
  // the runner takes the agent's work into the store as files only, and makes and signs the commit itself (R4); it does not push a
  // commit of the agent as it is
  const refs = refsOf(item.id);
  if (!h.made) {
    // the worktree must be the real folder that the runner made, not a link or another folder that the agent put in its place
    // (guide review H-1). Each process of the agent has ended, so the folder does not change after this check.
    let now;
    try { now = lstatSync(h.worktree); } catch { now = null; }
    if (!h.worktreeId || !now || now.isSymbolicLink() || !now.isDirectory() || now.dev !== h.worktreeId.dev || now.ino !== h.worktreeId.ino) {
      h.keepWorktree = true;   // the runner does not delete a path that is not its own folder
      return (await reportStep(r, h, "worktree_replaced", h.worktree)) ? { step: "may_not_write" } : { step: "worktree_replaced" };
    }
    const tree = await snapshotTree({ store: h.store, worktree: h.worktree, start: h.startSha, run: r.run, env: agentEnv(r.env) });
    const startTree = await must(gitLocal(r, h.store, ["rev-parse", "--verify", `${h.startSha}^{tree}`]), "git rev-parse");
    h.made = tree === startTree ? h.startSha : await signedCommit({ store: h.store, tree, parents: [h.startSha], signing: r.config.signing,
      run: r.run, env: agentEnv(r.env), message: `${summary.trim() || "Work of the runner"}\n\nWork item ${item.id} (${item.task_ref}).` });
    await must(gitLocal(r, h.store, ["update-ref", refs.head, h.made]), "git update-ref");
  }
  const head = h.made;
  h.pr = h.pr ?? await r.host.findPullRequest(item.repository, h.branch);
  if (head === h.startSha && !h.pr) return (await reportStep(r, h, "no_change", summary)) ? { step: "may_not_write" } : { step: "no_change" };
  let pushedNow = false;
  if (head !== h.pushed) {
    const why = await pushBranch(r, h, head);
    if (why === "pr_closed") return (await reportStep(r, h, "pr_closed")) ? { step: "may_not_write" } : { step: "pr_closed" };
    if (why === "auto_merge_on") {
      // the auto-merge read-back (REQ-MERGE-03): a new commit would merge with no review, so the runner does not push
      await reportStep(r, h, "not_pushed");
      return { step: "not_pushed", why };
    }
    if (why) return { step: "may_not_write", refusal: why };
    h.pushed = head; pushedNow = true;
  }
  if (!h.pr) {
    const refusal = await mayWriteItem(r, h);
    if (refusal) return { step: "may_not_write", refusal };
    h.pr = await r.host.openPullRequest(item.repository, { branch: h.branch, base: item.base_branch,
      title: `${item.task_ref}: ${summary.split("\n")[0] || "work of the runner"}`.slice(0, 72),
      body: `Work item ${item.id} (${item.task_ref}), made by the runner of this agent account.\n\n${summary}` });
  }
  const pr = await r.host.pullRequest(item.repository, h.pr);
  h.prUrl = pr.url ?? null;
  if (pushedNow || !h.cond) {
    await fetchRemote(r, h, { branch: false });
    await judge(r, h, await storeBase(r, h), head);
    h.raiseFor = pushedNow && h.cond.mergeRule && h.cond.dangerous ? head : null;
  }
  // after each push to a dangerous pull request: a new request for the new head (DEC-456 Q2); the API makes the earlier pending
  // ones of this agent account for this pull request stale (DEC-459 (1))
  if (h.raiseFor) {
    const refusal = await mayWriteItem(r, h);
    if (refusal) return { step: "may_not_write", refusal };
    await raiseDangerous(r, h, h.raiseFor);
    h.raiseFor = null;
  }
  if (!h.evidenceDone && hasEvidence) {
    // the read again right before the write (DEC-248 clause 3): the package may have moved since the check above
    const project = await r.api.packageProject(ev.packageId).catch(() => null);
    if (project !== item.project_id) {
      h.phase = "evidence_other_project"; h.delivered = true;
      return (await reportStep(r, h, "evidence_other_project", `The package ${ev.packageId} is not of the work item's project now.`)) ? { step: "may_not_write" } : { step: "evidence_other_project" };
    }
    const refusal = await mayWriteItem(r, h);
    if (refusal) return { step: "may_not_write", refusal };
    await r.api.submitEvidence(ev.packageId, ev.delivery, idFor(h, "evidence"));
    h.evidenceDone = true;
  }
  const q = ran.result?.request;
  // the runner alone raises a dangerous_merge request, for the head that it pushed and judged
  if (q && typeof q.kind === "string" && q.kind !== "dangerous_merge") {
    if (!h.requestDone) {
      const refusal = await mayWriteItem(r, h);
      if (refusal) return { step: "may_not_write", refusal };
      const raised = await r.api.raise({ ...q, projectId: item.project_id }, idFor(h, "raise:agent"));
      // the tick reads this request at each tick and ends the item when it is decided or closed (revision v0.33, DEC-532)
      h.agentRequestId = typeof raised?.request?.id === "string" ? raised.request.id : null;
      h.agentRequestKind = q.kind;
      h.requestDone = true;
    }
    if (await reportStep(r, h, "waiting_on_request", `The kind is ${q.kind}.`)) return { step: "may_not_write" };
    h.delivered = true;
    return { step: "waiting_on_request" };
  }
  h.delivered = true;
  return await advance(r, h);
}

/** At the first ticks: each work item that the runner's own runner holds and that this process does not hold is from an earlier
 *  process. The runner adopts it (r.adopted) and finds its open pull request (state audit H-1 of the v0.33 code). While the stop
 *  switch is set, it turns auto-merge off on that pull request (offAtStop, DEC-533). When the runner may write, it withdraws its
 *  own pending dangerous_merge requests of that pull request (M-3), and then it reports the item done with the step `restarted`.
 *  Once for each process, it also checks the person's stops (stoppedAtStart, M-1). Gives true when the API writes each report. */
async function reportRestarted(r, self) {
  const items = await r.api.workItems();
  for (const w of items) {
    if (w.claimed_by !== self.id || !HELD_STATES.includes(w.state) || r.held.has(w.id) || r.adopted.has(w.id)) continue;
    r.adopted.set(w.id, { item: w, store: null, worktree: null, reported: null, branch: branchName(w), pr: undefined, prUrl: null, cond: null, ids: {} });
  }
  for (const h of r.adopted.values()) {
    if (h.pr === undefined) h.pr = (await r.host.findPullRequest(h.item.repository, h.branch)) ?? null;
  }
  // an adopted item that the runner no longer holds (review H-1 and M-1 of d8ccaf3af): the runner marks it (notHeld), so that the
  // report loop below writes nothing for it (round 2 H-1 of 1196a9cd6). After a person's stop the runner turns auto-merge off and
  // reads it back, also at a cap. Then it lets the item go. When the read-back still shows auto-merge on, it keeps the item and
  // tries again at the next tick.
  for (const [id, h] of [...r.adopted]) {
    const w = items.find((x) => x.id === id);
    if (w && w.claimed_by === self.id && HELD_STATES.includes(w.state)) continue;
    h.notHeld = true;
    h.notHeldState = w ? w.state : "not readable by the agent account";
    if (w?.state === "stopped" && !(await offAtStop(r, h, "a person stopped the work item"))) continue;
    r.adopted.delete(id);
  }
  const refusal = await r.api.mayWrite();
  if (refusal === "agent:runner_stopped") { for (const h of r.adopted.values()) await offAtStop(r, h, "the stop switch is set"); }
  if (!r.stopsChecked) r.stopsChecked = await stoppedAtStart(r, self, items);
  if (refusal) return false;
  let ok = true;
  for (const h of [...r.adopted.values()]) {
    // no write for an item that the runner no longer holds: the loop above lets it go at a later tick
    if (h.notHeld) { ok = false; continue; }
    try {
      // the read of the work item before the withdrawal (round 2 H-1 of 1196a9cd6): a person can stop it after the list was read
      const held = await holdsItem(r, h);
      if (held !== true) { if (held === false) h.notHeld = true; ok = false; continue; }
      await withdrawOwnDangerous(r, h);
      if (await reportStep(r, h, "restarted")) ok = false; else r.adopted.delete(h.item.id);
    } catch (e) { ok = false; r.say(`[${codeText("step_failed")}] ${MERGE_STEPS.step_failed.text} Work item ${h.item.id}: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return ok;
}

/** The person's stops at the start of a process (state audit M-1 of the v0.33 code; REQ-MERGE-03). A person can stop a work item
 *  while no runner process runs. The runner looks at the newest work item of each branch of its agent account. It acts only when
 *  all of these are true:
 *  - That item is stopped.
 *  - The runner did not stop it itself (closed_by is not the agent account; review H-2 of d8ccaf3af).
 *  - The branch has an open pull request with auto-merge on.
 *  - The code host shows that the runner's login turned auto-merge on. A person may turn it on after a stop.
 *  Then the runner turns auto-merge off and reads it back (offAtStop). It skips a branch that a held or adopted item uses. It skips
 *  a repository that is not in its config. The function gives true when each check completed. */
async function stoppedAtStart(r, self, items) {
  const fold = (x) => String(x ?? "").toLowerCase();
  const keyOf = (repo, branch) => `${fold(repo)}#${branch}`;
  const skip = new Set([...r.held.values(), ...r.adopted.values()].map((h) => keyOf(h.item.repository, h.branch)));
  const repos = new Set(r.config.repositories.map(fold));
  const seen = new Set();
  let ok = true;
  for (const w of items) {   // newest first (GET /api/v1/work-items)
    const key = keyOf(w.repository, branchName(w));
    if (seen.has(key)) continue;
    seen.add(key);
    if (w.state !== "stopped" || w.agent_account !== self.agent_account || w.closed_by === self.agent_account) continue;
    if (skip.has(key) || !repos.has(fold(w.repository))) continue;
    const h = { item: w, branch: branchName(w), pr: null, prUrl: null, ids: {} };
    try {
      h.pr = await r.host.findPullRequest(w.repository, h.branch);
      if (!h.pr) continue;
      const p = await r.host.pullRequest(w.repository, h.pr);
      if (!autoMergeOn(p) || !sameLogin(p.autoMergeBy ?? "", await loginOf(r))) continue;
    } catch (e) { ok = false; r.say(`[${codeText("auto_merge_still_on")}] ${MERGE_STEPS.auto_merge_still_on.text} Work item ${w.id}: ${e instanceof Error ? e.message : String(e)}`); continue; }
    if (!(await offAtStop(r, h, "a person stopped the work item while no runner process ran"))) ok = false;
  }
  return ok;
}

/** Writes a line with no code to the runner's log, once for each key and text. */
const sayText = (r, key, text) => { if (r.said[key] === text) return; r.said[key] = text; r.say(text); };
/** Says a code of the runner once for each period: in its log, and so in its exit message after `--once`. */
const sayOnce = (r, key, code, extra = "") => {
  if (r.said[key] === code) return;
  r.said[key] = code;
  r.say(`[runner:${code}] ${MERGE_STEPS[code].text}${extra ? ` ${extra}` : ""}`);
};

/** The spending request at a cap (R3, DEC-524): one request for exactly daily_cap_usd, with the subject {amount_usd, runner, day} or
 *  {amount_usd, runner, month} of the UTC period of the cap reached. None when the shared budget is reached (also with a cap: the
 *  runner reads write_refusals), none while the stop switch is set, none while one for the
 *  period is pending, none after S declined one for the period. Each such code goes to the runner's log, not to a work item: the
 *  API refuses report_work_item at a cap, and the work item keeps its state. Gives the codes, one for each period reached. */
export async function capRequest(r, self) {
  const s = self.spending;
  // each write refusal that holds (runner_json write_refusals, migration 0208). Without the list the runner cannot tell whether the
  // shared budget is also reached, so it raises no request (fail closed).
  if (!Array.isArray(self.write_refusals)) {
    // a runner view without the list (review L-3 of f784dd515): only the first refusal is known
    const w = self.write_refusal;
    if (w !== "agent:runner_budget_reached") delete r.said.budget;
    if (w === "agent:runner_budget_reached") { sayOnce(r, "budget", "budget_reached_no_request"); return ["budget_reached_no_request"]; }
    if (w === "agent:runner_stopped") sayText(r, "fallback", "The stop switch is set, so the runner raises no spending request.");
    if (w === "agent:runner_cap_reached") {
      sayText(r, "fallback", "The runner view gives no write_refusals, so the runner cannot tell whether the shared budget is also reached. It raises no spending request.");
    }
    return [];
  }
  const all = self.write_refusals;
  const budget = all.includes("agent:runner_budget_reached");
  if (!budget) delete r.said.budget;
  if (budget) { sayOnce(r, "budget", "budget_reached_no_request"); return ["budget_reached_no_request"]; }
  if (!all.includes("agent:runner_cap_reached") || all.includes("agent:runner_stopped") || !s) return [];
  const n = (x) => Number(x ?? NaN);
  // the server decides which cap is reached (runner_caps_reached, migration 0209; state audit L-1 of 598bb4c6f). The runner
  // computes nothing. Without the field the runner cannot tell the period, so it raises no request (fail closed).
  const reached = self.caps_reached;
  if (!reached || typeof reached !== "object") {
    sayText(r, "fallback", "The runner view gives no caps_reached, so the runner cannot tell which cap is reached. It raises no spending request.");
    return [];
  }
  const periods = [];
  if (reached.day === true) periods.push(["day", String(s.day)]);
  if (reached.month === true) periods.push(["month", String(s.month)]);
  const amount = n(self.daily_cap_usd ?? s.daily_cap_usd);
  if (!periods.length || !(amount > 0)) return [];
  const raised = (await r.api.raised()).filter((q) => q.kind === "spending" && q.subject?.runner === self.id);
  const codes = [];
  for (const [unit, value] of periods) {
    const mine = raised.filter((q) => q.subject?.[unit] === value);
    const key = `cap:${unit}:${value}`;
    let code;
    if (mine.some((q) => q.state === REQUEST_STATE.pending)) code = "spending_request_pending";
    else if (mine.some((q) => q.state === REQUEST_STATE.declined)) code = "spending_request_declined";
    else {
      await r.api.raise({ kind: "spending", projectId: null, subject: { amount_usd: amount, runner: self.id, [unit]: value },
        reason: `The runner ${self.name ?? self.id} reached its ${unit === "day" ? "daily" : "monthly"} spending cap for ${value} (UTC).`,
        ifGranted: `The runner may spend ${amount} USD more in ${value}.`, ifDeclined: `The runner spends nothing more in ${value}.` },
      // the id of this raise: one for each period, amount and count of the earlier requests of the period, so a retry after a
      // lost answer sends the same body with the same id, and a changed amount or a new cap after a grant gets a new id (the
      // server refuses an id used again with other inputs, migration 0230; review L-2 of 3d3851524)
      (r.ids[`${key}:${amount}:${mine.length}`] ??= randomUUID()));
      code = "spending_request_raised";
    }
    sayOnce(r, key, code, `(${unit} ${value})`);
    codes.push(code);
  }
  return codes;
}

/** The start checks of the runner (R1, R4), before it claims a work item. It refuses to start with `runner_not_isolated` when the
 *  probe through isolation.wrapper or isolation.reviewWrapper passes a limit or cannot run, or when isolation.killAll does not end
 *  a sleeper that leaves its process group (checkKillAll). It refuses to start with `runner_login_holds_god` when [roles]
 *  god of sdd/sdd.toml on the default branch of a repository that its token lists, or of one that its config names, names its
 *  login, or when such a file cannot be read or parsed. A missing file or list is an empty list. */
export async function startRunner(r) {
  const iso = r.config.isolation;
  mkdirSync(resolve(r.config.worktrees), { recursive: true });
  // the probe and the kill check run through each wrapper: the coding agent's and the review session's
  for (const [name, wrapper] of [["isolation.wrapper", iso.wrapper], ["isolation.reviewWrapper", iso.reviewWrapper]]) {
    const p = await probeIsolation({ wrapper, node: iso.node ?? "node", runnerDir: resolve(r.config.store), cwd: resolve(r.config.worktrees),
      key: r.config.signing.key, run: r.run, env: agentEnv(r.env) });
    if (!p.isolated) throw new RunnerError("runner_not_isolated", `${MERGE_STEPS.runner_not_isolated.text} Through ${name}: ${p.why}.`);
    const k = await checkKillAll({ wrapper, node: iso.node ?? "node", killAll: iso.killAll, run: r.run, env: agentEnv(r.env) });
    if (!k.ok) throw new RunnerError("runner_not_isolated", `${MERGE_STEPS.runner_not_isolated.text} Through ${name}: ${k.why}.`);
  }
  // the coding agent and the review session are not one OS user (review M-3 of f784dd515)
  const sep = await checkSeparateUsers({ wrapper: iso.wrapper, reviewWrapper: iso.reviewWrapper, node: iso.node ?? "node", run: r.run, env: agentEnv(r.env),
    reviewEnv: withoutHome(agentEnv(r.env)) });
  if (!sep.ok) throw new RunnerError("runner_not_isolated", `${MERGE_STEPS.runner_not_isolated.text} ${sep.why}.`);
  clearReviewRoot(makeReviewRoot(r));
  if (!existsSync(r.config.signing.key)) throw new RunnerError("bad_config", "The signing key file of the config does not exist.");
  const login = await loginOf(r);
  if (!login) throw new RunnerError("no_login", "The runner cannot read its code-host login.");
  if (!sameLogin(r.config.signing.name, login)) {
    throw new RunnerError("bad_config", `The committer name of the config is not the runner's code-host login ${login}.`);
  }
  const held = (repo, why) => new RunnerError("runner_login_holds_god", `${MERGE_STEPS.runner_login_holds_god.text} ${repo}: ${why}`);
  const msg = (e) => (e instanceof Error ? e.message : String(e));
  let repos;
  try {
    repos = new Map((await r.host.listRepositories()).map((x) => [x.repo.toLowerCase(), x]));
    for (const repo of r.config.repositories) if (!repos.has(repo.toLowerCase())) repos.set(repo.toLowerCase(), await r.host.repository(repo));
  } catch (e) { throw held("the repositories", `the list is not readable (${msg(e)})`); }
  for (const { repo, defaultBranch } of repos.values()) {
    if (!defaultBranch) throw held(repo, "the default branch is not readable");
    let text;
    try { text = await r.host.fileAt(repo, defaultBranch, "sdd/sdd.toml"); } catch (e) { throw held(repo, `sdd/sdd.toml is not readable (${msg(e)})`); }
    const g = await godList({ text, run: r.run, python: r.python, env: agentEnv(r.env) });
    if (g.error) throw held(repo, `sdd/sdd.toml is not parsable (${g.error})`);
    if (listsLogin(g.god, login)) throw held(repo, `[roles] god names the login ${login}`);
  }
}

/** One tick: a heartbeat, the spending request at a cap, a step of each held work item, then a claim when the runner may write. */
export async function runnerTick(r) {
  await r.api.heartbeat().catch((e) => r.say(`The heartbeat was refused: ${e instanceof Error ? e.message : String(e)}`));
  const self = await r.api.self().catch(() => null);
  if (self) r.runnerId = self.id;
  if (self) await capRequest(r, self).catch((e) => r.say(`The spending request failed: ${e instanceof Error ? e.message : String(e)}`));
  if (self && (!r.restartChecked || !r.stopsChecked)) {
    r.restartChecked = await reportRestarted(r, self).catch((e) => {
      r.say(`[${codeText("step_failed")}] ${MERGE_STEPS.step_failed.text} The check of the work items of an earlier process: ${e instanceof Error ? e.message : String(e)}`);
      return false;
    }) || r.restartChecked;
  }
  for (const h of self ? [...r.held.values()] : []) {   // no step of a held item while the runner cannot read itself
    try {
      // the runner reads the rule of the claim again where it uses the item (DEC-248 clause 3): a work item that a person stopped, or whose
      // lease ended, is no longer the runner's; the runner lets it go and writes nothing for it
      // At a pause the heartbeat renews the lease (revision v0.33, DEC-531), so the item still reads held and the runner keeps it.
      const w = await r.api.workItem(h.item.id);
      if (!w || w.claimed_by !== self.id || !HELD_STATES.includes(w.state)) {
        // one path for an item that the runner no longer holds (state audit L-1 of the v0.33 code): letGo. After a person's stop
        // while auto-merge is on, it turns auto-merge off and reads it back first (DEC-533). When the read-back still shows it on,
        // the runner keeps the item and tries again at the next tick.
        h.notHeld = true;
        h.notHeldState = w ? w.state : "not readable by the agent account";
        await letGo(r, h);
        continue;
      }
      delete r.said[`unreadable:${h.item.id}`];   // the read succeeded
      const refusal = await r.api.mayWrite();
      if (refusal) {
        noteNoWrite(r, h, refusal);
        // the stop switch while auto-merge is on (DEC-533): auto-merge off and read back, and the runner keeps the item (DEC-531)
        if (refusal === "agent:runner_stopped") await offAtStop(r, h, "the stop switch is set");
        continue;
      }
      forgetNoWrite(r, h, false);   // the switch is clear: the next stop is logged again (round 3 L-1 of c1ba48403)
      // a request of the agent: the item waits on it until it is decided or closed (REQ-RUN-07; revision v0.33, DEC-532)
      if (h.reported === "waiting_on_request") { await endAgentRequest(r, h); continue; }
      if (h.phase && MERGE_STEPS[h.phase]?.via === "phase") {
        const x = MERGE_STEPS[h.phase].extra;
        const extra = x === "refusal" ? `(${h.refusal})` : x === "error" ? String(h.error ?? "").slice(0, 500) : x === "repository" ? h.item.repository : "";
        await reportStep(r, h, h.phase, extra);
        continue;
      }
      if (h.ran && !h.delivered) { try { await deliver(r, h); } catch (e) { if (!h.delivered) await deliverFailed(r, h, e); throw e; } }
      else if (h.delivered) await advance(r, h);
    } catch (e) { r.say(`[${codeText("step_failed")}] ${MERGE_STEPS.step_failed.text} Work item ${h.item.id}: ${e instanceof Error ? e.message : String(e)}`); }
    // a write read showed that the runner no longer holds the item: it lets the item go and writes nothing for it
    await letGo(r, h).catch(() => {});
  }
  if (!self || !r.restartChecked || await r.api.mayWrite()) return { claimed: null };
  let c;
  try { c = await r.api.claim(); } catch (e) { r.say(`The claim was refused: ${e instanceof Error ? e.message : String(e)}`); return { claimed: null }; }
  if (c?.status !== "claimed" || !c.work_item) return { claimed: null };
  return { claimed: c.work_item, outcome: await runWorkItem(r, c.work_item, self.agent_account) };
}

/** Reads the runner's config file: {installation, store, repositories: ["owner/name"], worktrees, agent: [program, ...args],
 *  review: [program, ...args], isolation: {wrapper, reviewWrapper, killAll (each [program, ...args]), node?}, signing: {key, name,
 *  email}, codeHost?: {api, web}}.
 *  `store` and `worktrees` are absolute, and neither is in the other. `signing.key` is the absolute path of the runner's own SSH
 *  private key file; the coding agent cannot read it. `signing.name` is the agent account's code-host login. It holds no
 *  credential. */
export function readRunnerConfig(path) {
  let c;
  try { c = JSON.parse(readFileSync(path, "utf8")); } catch (e) { throw new RunnerError("bad_config", `The config ${path} is not readable JSON (${e instanceof Error ? e.message : String(e)}).`); }
  return checkRunnerConfig(c);
}
/** The checks of readRunnerConfig on a parsed config. */
export function checkRunnerConfig(c) {
  if (!c || typeof c.installation !== "string" || typeof c.worktrees !== "string" || typeof c.store !== "string" || !Array.isArray(c.agent) || !c.agent.length
      || !c.agent.every((a) => typeof a === "string") || !Array.isArray(c.repositories) || !c.repositories.every(validRepo)) {
    throw new RunnerError("bad_config", "The config needs installation, store, repositories (owner/name), worktrees and agent.");
  }
  if (!isAbsolute(c.store) || !isAbsolute(c.worktrees)) throw new RunnerError("bad_config", "store and worktrees must be absolute paths.");
  const argv = (x) => Array.isArray(x) && x.length > 0 && x.every((a) => typeof a === "string" && a.length > 0);
  if (!argv(c.review)) throw new RunnerError("bad_config", "The config needs review: the program of the review session (R2).");
  if (!c.isolation || !argv(c.isolation.wrapper) || !argv(c.isolation.reviewWrapper) || !argv(c.isolation.killAll)
      || (c.isolation.node !== undefined && (typeof c.isolation.node !== "string" || !c.isolation.node))) {
    throw new RunnerError("bad_config", "The config needs isolation.wrapper (the coding agent as another OS user or in a container, R1), isolation.reviewWrapper (the review session apart from the agent, R2) and isolation.killAll (the command that ends each of their processes).");
  }
  const sg = c.signing;
  if (!sg || typeof sg.key !== "string" || !isAbsolute(sg.key) || typeof sg.name !== "string" || !sg.name.trim() || typeof sg.email !== "string"
      || !/^[^\s<>@]+@[^\s<>@]+$/.test(sg.email) || /[<>\n]/.test(sg.name)) {
    throw new RunnerError("bad_config", "The config needs signing: {key: the absolute path of the runner's SSH key, name: the agent account's login, email} (R4).");
  }
  const inside = (a, b) => { const rel = relative(resolve(b), resolve(a)); return rel === "" || !(rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)); };
  if (inside(c.store, c.worktrees) || inside(c.worktrees, c.store)) throw new RunnerError("bad_config", "store and worktrees must not be in each other.");
  if (inside(reviewRoot(c), c.worktrees) || inside(c.worktrees, reviewRoot(c))) {
    throw new RunnerError("bad_config", `worktrees and the review folder ${reviewRoot(c)} must not be in each other.`);
  }
  return c;
}

/** `cyberos runner --config <file> [--once]`: runs until it gets SIGINT or SIGTERM, one tick a minute. */
export async function runRunner({ configPath, once = false, env = process.env, fetchImpl = globalThis.fetch, say = console.log }) {
  const config = readRunnerConfig(configPath);
  // the runner keeps the two credentials in its own variables. They leave the environment, so no program inherits them.
  const token = env[RUNNER_ENV.token], credential = env[RUNNER_ENV.credential];
  delete env[RUNNER_ENV.token]; delete env[RUNNER_ENV.credential];
  if (!token) throw new RunnerError("no_token", `${RUNNER_ENV.token} holds no code-host token.`);
  const api = await runnerApi({ installation: config.installation, credential, fetchImpl });
  const host = githubHost({ token, api: config.codeHost?.api, web: config.codeHost?.web, fetchImpl });
  const r = newRunner({ api, host, config, token, say, env });
  await startRunner(r);
  let stop = false;
  const onSignal = () => { stop = true; };
  process.once("SIGINT", onSignal); process.once("SIGTERM", onSignal);
  try {
    do {
      await runnerTick(r);
      if (!once) await new Promise((res) => setTimeout(res, HEARTBEAT_MS));
    } while (!once && !stop);
  } finally { process.off("SIGINT", onSignal); process.off("SIGTERM", onSignal); }
}

export { CliError };
