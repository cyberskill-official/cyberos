// The reference runner, `cyberos runner` (T-RUN01-03; spec SPEC v0.23 §31 REQ-RUN-01 to REQ-RUN-08, AC-RUN-01; ADR-019 point 5;
// plan section 29 and section 31 item 8; DEC-456, DEC-459). This file is in the dangerous set (sdd/tools/governed_paths.py
// RUNNER_GRANT_FILES): it gives the grant check its inputs. The runner contract on a host that the organization runs:
//
// - It acts under an agent account's credential (`cyos_svc_`, from CYBEROS_AGENT_CREDENTIAL).
//   It pushes with its own code-host token (CYBEROS_CODE_HOST_TOKEN).
//   REQ-RUN-02 gives that token Contents write and Pull requests write, and no administration right.
//   It holds no database credential.
//   It reads the two credentials from its environment. Then it removes them from process.env.
//   The coding agent and each other program that the runner starts get neither of the two.
//   The runner never prints them.
//   The coding agent runs as the same operating-system user. So it can still read the runner's memory or files.
//   Open item run01-agent-isolation decides whether it must run as another user or in a sandbox.
// - Git: each call that carries the token runs in a bare repository that the runner owns (the store, one for each repository,
//   under `store` of the config). The worktree of a work item is a repository of its own, made from the store, with no remote.
//   The runner takes the agent's commits into the store with a fetch from the worktree that carries no token, and it pushes
//   from the store. So a config, a hook or a replace ref that the agent writes in the worktree does not reach a call with the
//   token. Each git command of the runner gets gitEnv() and GIT_SAFE_ARGS (runner_merge.mjs).
// - Each tick: a heartbeat, a step of each work item that it holds, then a claim (POST /api/v1/runners/me/claim). At its first
//   tick it reports done each work item that it holds from an earlier process (the step `restarted`).
// - A work item: a worktree of its own, from the base branch or from the runner's branch of the same task when that exists; the
//   coding agent runs in it; the runner pushes the branch, opens a pull request, submits the evidence that the agent gives,
//   raises the request that the agent asks for, and merges by the merge rule of runner_merge.mjs where REQ-RUN-01 allows.
// - Spending: the coding agent tells the runner before and after each model call (the protocol below). The runner reports each
//   one (POST /api/v1/runners/me/spend). When the answer refuses, the runner stops the agent before its next call.
// - The stop switch: before each push, merge or write, the runner reads its own runner (GET /api/v1/runners) and goes on only
//   when it may write. The API refuses the writes in any case (REQ-RUN-07); the read stops the code-host writes too.
// - The auto-merge read-back: before each push to the branch of an open pull request, the runner reads the auto-merge state, and
//   it pushes only when auto-merge is off.
// - After each push to a dangerous pull request, it raises a new dangerous_merge request for the new head commit. The API makes
//   each earlier pending one of the same agent account for that pull request stale (DEC-456, DEC-459).
//
// The coding agent's protocol: the runner starts the program of `agent` in the config, in the worktree, with no shell. It writes
// one JSON line on the agent's standard input: {"work_item": {...}}. The agent writes JSON lines on its standard output:
//   {"event": "model_call", "phase": "before", "usd": n}   before each model call; usd is spending not reported yet (often 0)
//   {"event": "model_call", "phase": "after", "usd": n}    after each model call, with what the call cost
//   {"event": "progress", "text": "..."}                    a progress line for the work item
//   {"event": "result", "summary": "...", "evidence": {"packageId": "...", "delivery": {...}},
//    "request": {"kind": "...", "subject": {...}, "reason": "...", "ifGranted": "...", "ifDeclined": "..."}}
// The runner answers each model_call line with one JSON line: {"ok": true} or {"ok": false, "refusal": "<code>"}. After a
// refusal the agent makes no model call; the runner also ends it (SIGTERM to its process group, then SIGKILL after a grace
// period). The agent commits its work on the branch; the runner pushes only commits. The runner ignores other lines.
// Standard library only, Node 22 or later. Security-sensitive (key handling and access rules): reviewed at high effort.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { createInterface } from "node:readline";
import { clearInterval, clearTimeout, setInterval, setTimeout } from "node:timers";
import { apiClient, CliError, refusalText } from "./lib.mjs";
import { execFile, gitEnv, gitSafe, MERGE_STEPS, mergeConditions, mergeStep } from "./runner_merge.mjs";
import { CodeHostError, githubHost } from "./runner_github.mjs";

/** The environment variables that hold the runner's two credentials. No program that the runner starts gets them. */
export const RUNNER_ENV = { credential: "CYBEROS_AGENT_CREDENTIAL", token: "CYBEROS_CODE_HOST_TOKEN" };
/** Variables that no program of the runner gets, except the token in a call to the code host: the runner's credentials, and
 *  code-host tokens that a CI host may set. */
export const AGENT_ENV_REMOVED = [RUNNER_ENV.credential, RUNNER_ENV.token, "GH_TOKEN", "GITHUB_TOKEN", "CYBEROS_RUNNER_GIT_HOST"];
export const AGENT_CREDENTIAL_RE = /^cyos_svc_[A-Za-z0-9_-]{43}$/;
/** The heartbeat (agents.ts WORK_ITEM_HEARTBEAT_SECONDS): every minute. So a lease of 15 minutes never ends while the runner
 *  lives. */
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

/** A refusal of the runner: its first line names a code. */
export class RunnerError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) { super(`[runner:${code}] ${message}`); this.code = code; }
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
      try { return (await self()).write_refusal ?? null; } catch (e) { return `runner:${e instanceof RunnerError ? e.code : "unreadable"}`; }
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
const refsOf = (id) => ({ base: `refs/cyberos-runner/${id}/base`, branch: `refs/cyberos-runner/${id}/branch`, agent: `refs/cyberos-runner/${id}/agent` });

/** Makes the store of a repository when it does not exist. Gives its path. */
async function ensureStore(r, repo) {
  const store = storePath(r.config, repo);
  if (!existsSync(join(store, "HEAD"))) {
    mkdirSync(store, { recursive: true });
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

// ---------- the coding agent ----------
/** The environment of each program of the runner: the runner's own, without its credentials (AGENT_ENV_REMOVED). */
export function agentEnv(env = process.env) {
  const out = { ...env };
  for (const k of AGENT_ENV_REMOVED) delete out[k];
  return out;
}

/** Runs the coding agent in the worktree with the protocol of the file header, in a process group of its own.
 *  `onSpend(phase, usd)` gives null when the call may go on, else a refusal code.
 *  When onSpend fails, the answer is the refusal runner:spend_unreadable.
 *  When the agent's own process exits, the runner ends the rest of its group (SIGTERM, then SIGKILL after `graceMs`). A child
 *  that keeps standard output open does not keep the runner waiting: after the grace period the runner closes the pipe.
 *  Gives {code, result, refusal}. */
export function runAgent({ argv, cwd, item, env = agentEnv(), onSpend, onProgress, graceMs = AGENT_KILL_GRACE_MS }) {
  return new Promise((resolveRun) => {
    let result = null, refusal = null, chain = Promise.resolve(), exitCode = null, settled = false;
    const p = spawn(argv[0], argv.slice(1), { cwd, env, stdio: ["pipe", "pipe", "inherit"], detached: true });
    const group = (sig) => { try { process.kill(-p.pid, sig); } catch { /* the group has ended */ } };
    /** True while a process of the group lives (signal 0 sends nothing; ESRCH means the group has ended). */
    const alive = () => { try { process.kill(-p.pid, 0); return true; } catch { return false; } };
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
    answer({ work_item: item });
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
  return { api, host, config, token, run: safeRun, python, say, env: agentEnv(env), held: new Map(), restartChecked: false };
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
const stateOf = (step) => (MERGE_STEPS[step].done ? "done" : MERGE_STEPS[step].waits ? "waiting_on_request" : "working");

/** Reports a step of a work item after reading the stop switch, once for each step. Gives the refusal when the runner may not
 *  write, else null. A step that ends the work item finishes it only after the API writes its report. */
async function reportStep(r, h, step, extra = "") {
  if (h.reported === step) return null;
  const refusal = await r.api.mayWrite();
  if (refusal) return refusal;
  const progress = progressOf(step, h, extra);
  h.reportSeq = h.reportSeq ?? 0;
  await r.api.report(h.item.id, stateOf(step), progress, idFor(h, `report:${step}:${h.reportSeq}`));
  h.reportSeq += 1;
  h.reported = step;
  if (MERGE_STEPS[step].done) await finish(r, h);
  return null;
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
  if (h.cond.mergeRule && h.cond.dangerous && !was) {
    const refusal = await r.api.mayWrite();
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

/** One step of the merge rule for a held work item, and its report. Ends the work item when the step is final and its report is
 *  written. */
export async function advance(r, h) {
  const refused = await rejudge(r, h);
  if (refused) { h.last = { step: "stopped", refusal: refused }; return h.last; }
  const s = await mergeStep({ host: r.host, repo: h.item.repository, pr: h.pr, cond: h.cond, head: h.condFor.head, base: h.item.base_branch,
    agentAccount: h.agentAccount, mayWrite: r.api.mayWrite, raised: r.api.raised });
  h.last = s;
  if (s.step === "stopped") return s;   // no write while the runner may not write; the next tick reads the switch again
  if (s.step === "head_moved") h.condFor = null;   // the next tick judges the new head
  await reportStep(r, h, s.step);
  return s;
}

/** Lets a work item go: it removes the item's worktree and its refs in the store. */
async function finish(r, h) {
  r.held.delete(h.item.id);
  if (h.worktree) rmSync(h.worktree, { recursive: true, force: true });
  if (h.store) for (const ref of Object.values(refsOf(h.item.id))) await gitLocal(r, h.store, ["update-ref", "-d", ref]);
}

/** Pushes the agent's head commit from the store: the auto-merge read-back first (the push goes only when auto-merge is off),
 *  then the stop switch. Gives null when pushed, else why not. */
export async function pushBranch(r, h, head) {
  if (h.pr) {
    const p = await r.host.pullRequest(h.item.repository, h.pr);
    if (p.merged || p.state !== "open") return "pr_closed";
    if (p.autoMerge) return "auto_merge_on";
  }
  const refusal = await r.api.mayWrite();
  if (refusal) return refusal;
  const remote = r.host.remote(h.item.repository);
  await must(gitRemote({ run: r.run, store: h.store, token: r.token, host: remote.host, env: r.env,
    args: ["push", "-q", "--no-verify", remote.url, `${head}:refs/heads/${h.branch}`] }), "git push");
  return null;
}

/** Runs one claimed work item: its worktree and the coding agent, then deliver(). */
export async function runWorkItem(r, item, agentAccount) {
  const h = { item, store: null, branch: branchName(item), pr: null, prUrl: null, worktree: null, cond: null, condFor: null, agentAccount,
    reported: null, ran: null, startSha: null, pushed: null, evidenceDone: false, requestDone: false, delivered: false, phase: null, ids: {} };
  r.held.set(item.id, h);
  try {
    if (!UUID_RE.test(String(item.id))) throw new RunnerError("bad_work_item", "The work item's id is not a UUID.");
    if (!validRepo(item.repository) || !Array.isArray(r.config.repositories) || !r.config.repositories.includes(item.repository)) {
      h.phase = "no_repository";
      return (await reportStep(r, h, "no_repository", item.repository)) ? { step: "stopped" } : { step: "no_repository" };
    }
    h.store = await ensureStore(r, item.repository);
    await must(gitLocal(r, h.store, ["check-ref-format", "--branch", h.branch]), `the branch name ${h.branch}`);
    const hasBranch = await fetchRemote(r, h, { branch: true });
    const refs = refsOf(item.id);
    h.startSha = await must(gitLocal(r, h.store, ["rev-parse", "--verify", `${hasBranch ? refs.branch : refs.base}^{commit}`]), "git rev-parse");
    h.pushed = hasBranch ? h.startSha : null;
    // the worktree: a repository of its own, with no remote. The store is not one of its remotes. So the agent's git does not
    // write there.
    h.worktree = join(resolve(r.config.worktrees), item.id);
    rmSync(h.worktree, { recursive: true, force: true });
    mkdirSync(h.worktree, { recursive: true });
    await must(r.run("git", ["init", "-q", h.worktree], { env: gitEnv(agentEnv(r.env)) }), "git init of the worktree");
    await must(gitLocal(r, h.worktree, ["fetch", "-q", "--no-tags", "--no-write-fetch-head", h.store, `+${hasBranch ? refs.branch : refs.base}:refs/heads/${h.branch}`]), "git fetch into the worktree");
    await must(gitLocal(r, h.worktree, ["checkout", "-q", h.branch]), "git checkout");
    if (await reportStep(r, h, "working")) { h.phase = "not_started"; return { step: "stopped" }; }

    const beat = setInterval(() => { r.api.heartbeat().catch(() => {}); }, HEARTBEAT_MS);
    let ran;
    try {
      ran = await runAgent({ argv: r.config.agent, cwd: h.worktree, item, env: agentEnv(r.env),
        // At agent:runner_cap_reached or agent:runner_budget_reached the runner stops the agent. It raises no spending request.
        // A spending request names amount_usd above zero, and no approved text gives that amount (open item
        // run01-cap-request-amount). So the runner fails closed, and a person raises the request.
        onSpend: async (_phase, usd) => { const s = await r.api.spend(usd, item.id); return s.refusal ?? null; },
        onProgress: async (text) => { if (!(await r.api.mayWrite())) await r.api.report(item.id, "working", text); } });
    } finally { clearInterval(beat); }
    if (ran.refusal === "runner:agent_not_started") throw new RunnerError("agent_not_started", "The coding agent did not start.");
    if (ran.refusal) {
      // The agent stopped before a model call. Its work is not complete, so the runner pushes nothing of it.
      // When the runner may write, it reports the item done with this code. A person makes a new work item for the rest.
      r.say(`The runner stopped the coding agent: ${ran.refusal}`);
      h.phase = "agent_stopped"; h.refusal = ran.refusal;
      await reportStep(r, h, "agent_stopped", `(${ran.refusal})`);
      return { step: "stopped", refusal: ran.refusal };
    }
    h.ran = ran;
    return await deliver(r, h);
  } catch (e) {
    const why = e instanceof Error ? e.message : String(e);
    r.say(`The work item ${item.id} failed: ${why}`);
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
  if (ran.code !== 0) return (await reportStep(r, h, "agent_failed", `Code ${ran.code}. ${summary}`)) ? { step: "stopped" } : { step: "agent_failed" };
  // the agent's commits come into the store by a fetch from the worktree that carries no token
  const refs = refsOf(item.id);
  await must(gitLocal(r, h.store, ["-c", "protocol.file.allow=always", "-c", "fetch.fsckObjects=true", "fetch", "-q", "--no-tags",
    "--no-write-fetch-head", h.worktree, `+HEAD:${refs.agent}`]), "git fetch of the agent's commits");
  const head = await must(gitLocal(r, h.store, ["rev-parse", "--verify", `${refs.agent}^{commit}`]), "git rev-parse");
  h.pr = h.pr ?? await r.host.findPullRequest(item.repository, h.branch);
  if (head === h.startSha && !h.pr) return (await reportStep(r, h, "no_change", summary)) ? { step: "stopped" } : { step: "no_change" };
  let pushedNow = false;
  if (head !== h.pushed) {
    const why = await pushBranch(r, h, head);
    if (why === "pr_closed") return (await reportStep(r, h, "pr_closed")) ? { step: "stopped" } : { step: "pr_closed" };
    if (why === "auto_merge_on") {
      // the auto-merge read-back (REQ-MERGE-03): a new commit would merge with no review, so the runner does not push
      await reportStep(r, h, "not_pushed");
      return { step: "not_pushed", why };
    }
    if (why) return { step: "stopped", refusal: why };
    h.pushed = head; pushedNow = true;
  }
  if (!h.pr) {
    const refusal = await r.api.mayWrite();
    if (refusal) return { step: "stopped", refusal };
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
    const refusal = await r.api.mayWrite();
    if (refusal) return { step: "stopped", refusal };
    await raiseDangerous(r, h, h.raiseFor);
    h.raiseFor = null;
  }
  const ev = ran.result?.evidence;
  if (!h.evidenceDone && ev && typeof ev.packageId === "string" && UUID_RE.test(ev.packageId) && ev.delivery && typeof ev.delivery === "object") {
    const refusal = await r.api.mayWrite();
    if (refusal) return { step: "stopped", refusal };
    await r.api.submitEvidence(ev.packageId, ev.delivery, idFor(h, "evidence"));
    h.evidenceDone = true;
  }
  const q = ran.result?.request;
  // the runner alone raises a dangerous_merge request, for the head that it pushed and judged
  if (q && typeof q.kind === "string" && q.kind !== "dangerous_merge") {
    if (!h.requestDone) {
      const refusal = await r.api.mayWrite();
      if (refusal) return { step: "stopped", refusal };
      await r.api.raise({ ...q, projectId: item.project_id }, idFor(h, "raise:agent"));
      h.requestDone = true;
    }
    if (await reportStep(r, h, "waiting_on_request", `The kind is ${q.kind}.`)) return { step: "stopped" };
    h.delivered = true;
    return { step: "waiting_on_request" };
  }
  h.delivered = true;
  return await advance(r, h);
}

/** At the first tick: each work item that the runner's own runner holds and that this process does not hold is from an earlier
 *  process. The runner reports it done with the step `restarted`. Gives true when the API writes each such report. */
async function reportRestarted(r, self) {
  if (await r.api.mayWrite()) return false;
  let ok = true;
  for (const w of await r.api.workItems()) {
    if (w.claimed_by !== self.id || !HELD_STATES.includes(w.state) || r.held.has(w.id)) continue;
    const h = { item: w, store: null, worktree: null, reported: null, prUrl: null, cond: null, ids: {} };
    try { if (await reportStep(r, h, "restarted")) ok = false; } catch (e) { ok = false; r.say(`The work item ${w.id} failed: ${e instanceof Error ? e.message : String(e)}`); }
  }
  return ok;
}

/** One tick: a heartbeat, a step of each held work item, then a claim when the runner may write. */
export async function runnerTick(r) {
  await r.api.heartbeat().catch((e) => r.say(`The heartbeat was refused: ${e instanceof Error ? e.message : String(e)}`));
  const self = await r.api.self().catch(() => null);
  if (self && !r.restartChecked) r.restartChecked = await reportRestarted(r, self).catch(() => false);
  for (const h of self ? [...r.held.values()] : []) {   // no step of a held item while the runner cannot read itself
    try {
      // the runner reads the rule of the claim again where it uses the item (DEC-248 clause 3): a work item that a person stopped, or whose
      // lease ended, is no longer the runner's; the runner lets it go and writes nothing for it
      const w = await r.api.workItem(h.item.id);
      if (!w || w.claimed_by !== self.id || !HELD_STATES.includes(w.state)) { await finish(r, h); continue; }
      if (h.reported === "waiting_on_request") continue;   // a request of the agent: the work item waits on it (REQ-RUN-07)
      if (await r.api.mayWrite()) continue;
      if (["not_started", "agent_stopped", "failed", "no_repository", "deliver_failed"].includes(h.phase)) {
        const extra = h.phase === "agent_stopped" ? `(${h.refusal})` : h.phase === "failed" || h.phase === "deliver_failed" ? String(h.error ?? "").slice(0, 500)
          : h.phase === "no_repository" ? h.item.repository : "";
        await reportStep(r, h, h.phase, extra);
        continue;
      }
      if (h.ran && !h.delivered) { try { await deliver(r, h); } catch (e) { if (!h.delivered) await deliverFailed(r, h, e); throw e; } }
      else if (h.delivered) await advance(r, h);
    } catch (e) { r.say(`The work item ${h.item.id} failed: ${e instanceof Error ? e.message : String(e)}`); }
  }
  if (!self || !r.restartChecked || await r.api.mayWrite()) return { claimed: null };
  let c;
  try { c = await r.api.claim(); } catch (e) { r.say(`The claim was refused: ${e instanceof Error ? e.message : String(e)}`); return { claimed: null }; }
  if (c?.status !== "claimed" || !c.work_item) return { claimed: null };
  return { claimed: c.work_item, outcome: await runWorkItem(r, c.work_item, self.agent_account) };
}

/** Reads the runner's config file: {installation, store, repositories: ["owner/name"], worktrees, agent: [program, ...args],
 *  codeHost?: {api, web}}. `store` and `worktrees` are absolute, and neither is in the other. It holds no credential. */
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
  const inside = (a, b) => { const rel = relative(resolve(b), resolve(a)); return rel === "" || !(rel === ".." || rel.startsWith(`..${sep}`) || isAbsolute(rel)); };
  if (inside(c.store, c.worktrees) || inside(c.worktrees, c.store)) throw new RunnerError("bad_config", "store and worktrees must not be in each other.");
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
