// The reference runner, `cyberos runner` (T-RUN01-03; spec SPEC v0.23 §31 REQ-RUN-01 to REQ-RUN-08, AC-RUN-01; ADR-019 point 5;
// plan section 29 and section 31 item 8; DEC-456, DEC-459). The runner contract on a host that the organization runs:
//
// - It acts under an agent account's credential (`cyos_svc_`, from CYBEROS_AGENT_CREDENTIAL). It pushes with its own code-host
//   token (CYBEROS_CODE_HOST_TOKEN; REQ-RUN-02: Contents write and Pull requests write, no administration right). It holds no
//   database credential. The coding agent that it starts gets neither of the two, and the runner never prints them.
// - Each tick: a heartbeat, a step of each work item that it holds, then a claim (POST /api/v1/runners/me/claim).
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
// refusal the agent makes no model call; the runner also ends it. The agent commits its work on the branch; the runner pushes
// only commits. Other lines are ignored.
// Standard library only, Node 22 or later. Security-sensitive (key handling and access rules): reviewed at high effort.
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { clearInterval, setInterval, setTimeout } from "node:timers";
import { apiClient, CliError, refusalText } from "./lib.mjs";
import { execFile, MERGE_STEPS, mergeConditions, mergeStep } from "./runner_merge.mjs";
import { githubHost } from "./runner_github.mjs";

/** The environment variables that hold the runner's two credentials. The coding agent's environment never has them. */
export const RUNNER_ENV = { credential: "CYBEROS_AGENT_CREDENTIAL", token: "CYBEROS_CODE_HOST_TOKEN" };
/** Variables that the coding agent never gets: the runner's credentials, and code-host tokens that a CI host may set. */
export const AGENT_ENV_REMOVED = [RUNNER_ENV.credential, RUNNER_ENV.token, "GH_TOKEN", "GITHUB_TOKEN", "CYBEROS_RUNNER_GIT_HOST"];
export const AGENT_CREDENTIAL_RE = /^cyos_svc_[A-Za-z0-9_-]{43}$/;
/** The heartbeat (agents.ts WORK_ITEM_HEARTBEAT_SECONDS): every minute, so a lease of 15 minutes never ends while the runner lives. */
export const HEARTBEAT_MS = 60 * 1000;
/** The work item states in which the runner still holds an item (report_work_item takes only these; agents.ts WORK_ITEM_STATES). */
export const HELD_STATES = ["claimed", "working", "waiting_on_request"];
/** The progress of a work item is at most 4000 characters (report_work_item). */
const PROGRESS_MAX = 4000;

/** A refusal of the runner: its first line names a code. */
export class RunnerError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) { super(`[runner:${code}] ${message}`); this.code = code; }
}

// ---------- the installation's API ----------
/** The runner's calls of the API under its agent account's credential. Each write has its own request id. */
export async function runnerApi({ installation, credential, fetchImpl = globalThis.fetch, timeoutMs }) {
  if (!AGENT_CREDENTIAL_RE.test(credential ?? "")) throw new RunnerError("no_credential", `${RUNNER_ENV.credential} does not hold an agent account's credential.`);
  // lib.mjs's client, with the credential from the environment in place of the keychain
  const api = await apiClient({ keychain: { get: async () => credential, set: async () => {}, remove: async () => {} }, settings: { installation }, fetchImpl, timeoutMs });
  const write = async (path, body) => {
    const r = await api.call("POST", path, { ...body, requestId: randomUUID() });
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
    report: (workItemId, state, progress) => write(`/api/v1/work-items/${encodeURIComponent(workItemId)}/report`,
      { state, progress: progress == null ? null : String(progress).slice(0, PROGRESS_MAX) }),
    raise: (o) => write("/api/v1/requests", { kind: o.kind, projectId: o.projectId ?? null, subject: o.subject, reason: o.reason,
      ifGranted: o.ifGranted, ifDeclined: o.ifDeclined }),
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
    submitEvidence: (packageId, delivery) => write(`/api/v1/packages/${encodeURIComponent(packageId)}/deliveries`, delivery),
  };
}

// ---------- git ----------
/** The credential helper for one push or fetch: it answers only for https on the code host's own host, with the token from the
 *  environment. So the token is never on a command line, and a rewritten address in the clone's config does not get it. */
export const CREDENTIAL_HELPER = "!f() { test \"$1\" = get || exit 0; p=; h=; while IFS= read -r l; do case \"$l\" in protocol=*) p=\"${l#protocol=}\";; host=*) h=\"${l#host=}\";; esac; done; "
  + "test \"$p\" = https && test -n \"$CYBEROS_RUNNER_GIT_HOST\" && test \"$h\" = \"$CYBEROS_RUNNER_GIT_HOST\" || exit 0; "
  + "echo username=x-access-token; echo \"password=$CYBEROS_CODE_HOST_TOKEN\"; }; f";

/** git with the runner's token for the code host: no hook, no other credential helper, no prompt. */
export async function gitRemote({ run, cwd, args, token, host, env = process.env }) {
  return run("git", ["-C", cwd, "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "credential.helper=", "-c", `credential.helper=${CREDENTIAL_HELPER}`, ...args],
    { env: { ...agentEnv(env), [RUNNER_ENV.token]: token, CYBEROS_RUNNER_GIT_HOST: host, GIT_TERMINAL_PROMPT: "0" } });
}
const must = async (p, what) => {
  const r = await p;
  if (r.code !== 0) throw new RunnerError("git_failed", `${what} failed: ${r.stderr.trim().split("\n").pop() ?? ""}`);
  return r.stdout.trim();
};

/** The runner's branch for a work item: one branch for each task, so that a later work item of the same task continues it. */
export const branchName = (item) => `runner/${String(item.task_ref).toLowerCase().replace(/[^a-z0-9._-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "").slice(0, 80) || "work"}`;

// ---------- the coding agent ----------
/** The agent's environment: the runner's own, without the runner's credentials (AGENT_ENV_REMOVED). */
export function agentEnv(env = process.env) {
  const out = { ...env };
  for (const k of AGENT_ENV_REMOVED) delete out[k];
  return out;
}

/** Runs the coding agent in the worktree with the protocol of the file header. `onSpend(phase, usd)` gives null when the call may
 *  go on, else a refusal code. Gives {code, result, refusal}. */
export function runAgent({ argv, cwd, item, env = agentEnv(), onSpend, onProgress }) {
  return new Promise((resolveRun) => {
    let result = null, refusal = null, chain = Promise.resolve();
    const p = spawn(argv[0], argv.slice(1), { cwd, env, stdio: ["pipe", "pipe", "inherit"] });
    const answer = (o) => { if (!p.stdin.destroyed) p.stdin.write(`${JSON.stringify(o)}\n`); };
    p.stdin.on("error", () => {});
    answer({ work_item: item });
    createInterface({ input: p.stdout }).on("line", (line) => {
      let ev;
      try { ev = JSON.parse(line); } catch { return; }
      if (!ev || typeof ev !== "object") return;
      // one line at a time, in order: a spending report finishes before the next line is read
      chain = chain.then(async () => {
        if (ev.event === "model_call" && (ev.phase === "before" || ev.phase === "after")) {
          const usd = typeof ev.usd === "number" && Number.isFinite(ev.usd) && ev.usd >= 0 ? ev.usd : 0;
          const code = refusal ?? await onSpend(ev.phase, usd);
          if (code) { refusal = code; answer({ ok: false, refusal: code }); p.kill("SIGTERM"); } else answer({ ok: true });
        } else if (ev.event === "progress" && typeof ev.text === "string") {
          await onProgress?.(ev.text);
        } else if (ev.event === "result") {
          result = ev;
        }
      }).catch(() => {});
    });
    p.on("error", () => { refusal = refusal ?? "runner:agent_not_started"; });
    p.on("close", (code) => { void chain.then(() => resolveRun({ code: code ?? 1, result, refusal })); });
  });
}

// ---------- the runner ----------
/** The runner's state in this process: the work items it holds, each with its branch, pull request and worktree. */
export function newRunner({ api, host, config, token, run = execFile, python = "python3", say = () => {}, env = process.env }) {
  // each program that the runner starts gets an environment without the two credentials, unless the call gives its own (the
  // push and the fetch of gitRemote): git reads the clone's config, and Python runs the kit's tools
  const safeRun = (cmd, args, o = {}) => run(cmd, args, { ...o, env: o.env ?? agentEnv(env) });
  return { api, host, config, token, run: safeRun, python, say, env, held: new Map() };
}

/** The progress of a work item for a merge step: the step's code first, so that a screen or a person reads the state. */
const progressOf = (step, h) => `[runner:${step}] ${MERGE_STEPS[step].text}${step === "open_only" ? ` False: ${falseConditions(h.cond).join(", ")}.` : ""}${h.prUrl ? ` ${h.prUrl}` : ""}`;
/** The codes of the conditions of REQ-RUN-01 that are false, in their order. */
export const falseConditions = (c) => [c && !c.loginIsAgent && "login_not_agent_account", c && !c.rulesetRequires && "ruleset_without_checks",
  c && !c.kitFunction && "no_kit_function"].filter(Boolean);

/** Reports a work item after reading the stop switch. Gives the refusal when the runner may not write, else null. */
async function reportIf(r, id, state, progress) {
  const refusal = await r.api.mayWrite();
  if (refusal) return refusal;
  await r.api.report(id, state, progress);
  return null;
}

/** The three conditions of REQ-RUN-01 for the head commit, judged against the base tip `baseSha`. */
async function judge(r, h, baseSha, head) {
  h.cond = await mergeConditions({ host: r.host, repo: h.item.repository, baseBranch: h.item.base_branch, clone: h.clone, baseSha, head,
    run: r.run, python: r.python });
  h.condFor = { base: baseSha, head };
}

/** The conditions again when the base tip or the head moved after the last judgement, so that "dangerous" is decided for what
 *  lands now. A pull request that became dangerous gets its dangerous_merge request for the head commit. Gives a refusal when
 *  the runner may not write that request. */
async function rejudge(r, h) {
  const { item } = h;
  const [tip, pr] = await Promise.all([r.host.branchTip(item.repository, item.base_branch), r.host.pullRequest(item.repository, h.pr)]);
  if (h.condFor && tip.sha === h.condFor.base && pr.head === h.condFor.head) return null;
  const remote = r.host.remote(item.repository);
  await must(gitRemote({ run: r.run, cwd: h.clone, token: r.token, host: remote.host, env: r.env,
    args: ["fetch", "--no-tags", remote.url, `+refs/heads/${item.base_branch}:refs/cyberos-runner/base`, `+refs/heads/${h.branch}:refs/cyberos-runner/branch`] }), "git fetch");
  const baseSha = await must(r.run("git", ["-C", h.clone, "rev-parse", "refs/cyberos-runner/base"]), "git rev-parse");
  const was = h.cond?.mergeRule && h.cond?.dangerous && h.condFor?.head === pr.head;
  await judge(r, h, baseSha, pr.head);
  if (h.cond.mergeRule && h.cond.dangerous && !was) {
    const refusal = await r.api.mayWrite();
    if (refusal) { h.condFor = null; return refusal; }   // judged again on the next tick, so the request is not lost
    await raiseDangerous(r, h, pr.head);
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
    ifDeclined: "The runner does not merge the pull request." });
}

/** One step of the merge rule for a held work item, and its report. Ends the work item when the step is final. */
export async function advance(r, h) {
  const refused = await rejudge(r, h);
  if (refused) { h.last = { step: "stopped", refusal: refused }; return h.last; }
  const s = await mergeStep({ host: r.host, repo: h.item.repository, pr: h.pr, cond: h.cond, agentAccount: h.agentAccount,
    mayWrite: r.api.mayWrite, raised: r.api.raised });
  h.last = s;
  const meta = MERGE_STEPS[s.step];
  if (s.step === "stopped") return s;   // no write while the runner may not write; the next tick reads the switch again
  const state = meta.done ? "done" : meta.waits ? "waiting_on_request" : "working";
  if (h.reported !== s.step) { if (!(await reportIf(r, h.item.id, state, progressOf(s.step, h)))) h.reported = s.step; }
  if (meta.done) await finish(r, h);
  return s;
}

async function finish(r, h) {
  r.held.delete(h.item.id);
  if (h.worktree) await r.run("git", ["-C", h.clone, "worktree", "remove", "--force", h.worktree]);
}

/** Pushes the worktree's branch: the auto-merge read-back first (the push goes only when auto-merge is off), then the stop switch.
 *  Gives null when pushed, else why not. */
export async function pushBranch(r, h) {
  if (h.pr) {
    const p = await r.host.pullRequest(h.item.repository, h.pr);
    if (p.merged || p.state !== "open") return "pr_closed";
    if (p.autoMerge) return "auto_merge_on";
  }
  const refusal = await r.api.mayWrite();
  if (refusal) return refusal;
  const remote = r.host.remote(h.item.repository);
  await must(gitRemote({ run: r.run, cwd: h.worktree, token: r.token, host: remote.host, env: r.env,
    args: ["push", "--no-verify", remote.url, `HEAD:refs/heads/${h.branch}`] }), "git push");
  return null;
}

/** Runs one claimed work item: its worktree and the coding agent, then deliver(). */
export async function runWorkItem(r, item, agentAccount) {
  const clone = r.config.clones?.[item.repository];
  if (!clone) { await reportIf(r, item.id, "done", `[runner:no_clone] The runner has no clone of ${item.repository}.`); return { step: "no_clone" }; }
  const h = { item, clone, branch: branchName(item), pr: null, prUrl: null, worktree: null, cond: null, agentAccount,
    reported: null, ran: null, startSha: null, pushed: null, evidenceDone: false, requestDone: false, delivered: false, phase: null };
  r.held.set(item.id, h);
  try {
    const remote = r.host.remote(item.repository);
    const fetch = (ref, local) => gitRemote({ run: r.run, cwd: clone, token: r.token, host: remote.host, env: r.env,
      args: ["fetch", "--no-tags", remote.url, `+refs/heads/${ref}:${local}`] });
    await must(fetch(item.base_branch, "refs/cyberos-runner/base"), "git fetch of the base branch");
    const hasBranch = (await fetch(h.branch, "refs/cyberos-runner/branch")).code === 0;
    h.startSha = await must(r.run("git", ["-C", clone, "rev-parse", hasBranch ? "refs/cyberos-runner/branch" : "refs/cyberos-runner/base"]), "git rev-parse");
    h.pushed = hasBranch ? h.startSha : null;
    h.worktree = join(resolve(r.config.worktrees), item.id);
    mkdirSync(resolve(r.config.worktrees), { recursive: true });
    await must(r.run("git", ["-C", clone, "worktree", "add", "-B", h.branch, h.worktree, h.startSha]), "git worktree add");
    if (await reportIf(r, item.id, "working", "[runner:working] The coding agent works on the item.")) { h.phase = "not_started"; return { step: "stopped" }; }

    const beat = setInterval(() => { r.api.heartbeat().catch(() => {}); }, HEARTBEAT_MS);
    let ran;
    try {
      ran = await runAgent({ argv: r.config.agent, cwd: h.worktree, item, env: agentEnv(r.env),
        onSpend: async (_phase, usd) => { const s = await r.api.spend(usd, item.id); return s.refusal ?? null; },
        onProgress: async (text) => { await reportIf(r, item.id, "working", text); } });
    } finally { clearInterval(beat); }
    if (ran.refusal) {
      // the agent stopped before a model call: its work is not complete, so the runner pushes nothing of it. When the runner may
      // write again, it reports the item done with this code, and a person makes a new work item for the rest
      r.say(`The runner stopped the coding agent: ${ran.refusal}`);
      h.phase = "agent_stopped"; h.refusal = ran.refusal;
      return { step: "stopped", refusal: ran.refusal };
    }
    h.ran = ran;
    return await deliver(r, h);
  } catch (e) {
    r.say(`The work item ${item.id} failed: ${e instanceof Error ? e.message : String(e)}`);
    return { step: "failed", error: e };
  }
}

/** After the coding agent: the push, the pull request, the dangerous_merge request, the evidence, the agent's request and the
 *  first step of the merge rule. Each part is done once. When the runner may not write, it returns, and a later tick calls it
 *  again. */
export async function deliver(r, h) {
  const { item, ran } = h;
  const summary = typeof ran.result?.summary === "string" ? ran.result.summary : "";
  if (ran.code !== 0) {
    if (await reportIf(r, item.id, "done", `[runner:agent_failed] The coding agent exited with code ${ran.code}. ${summary}`)) return { step: "stopped" };
    await finish(r, h);
    return { step: "agent_failed" };
  }
  const head = await must(r.run("git", ["-C", h.worktree, "rev-parse", "HEAD"]), "git rev-parse");
  h.pr = h.pr ?? await r.host.findPullRequest(item.repository, h.branch);
  if (head === h.startSha && !h.pr) {
    if (await reportIf(r, item.id, "done", `[runner:no_change] The coding agent made no commit. ${summary}`)) return { step: "stopped" };
    await finish(r, h);
    return { step: "no_change" };
  }
  let pushedNow = false;
  if (head !== h.pushed) {
    const why = await pushBranch(r, h);
    if (why === "pr_closed") {
      if (await reportIf(r, item.id, "done", `[runner:pr_closed] The pull request of the branch is merged or closed, so the runner did not push.`)) return { step: "stopped" };
      await finish(r, h);
      return { step: "pr_closed" };
    }
    if (why === "auto_merge_on") {
      // the auto-merge read-back (REQ-MERGE-03): a new commit would merge with no review, so the runner does not push
      if (h.reported !== "not_pushed" && !(await reportIf(r, item.id, "working", "[runner:not_pushed] Auto-merge is on for the pull request, so the runner did not push."))) h.reported = "not_pushed";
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
    const baseSha = await must(r.run("git", ["-C", h.clone, "rev-parse", "refs/cyberos-runner/base"]), "git rev-parse");
    await judge(r, h, baseSha, pr.head);
    h.raiseFor = pushedNow && h.cond.mergeRule && h.cond.dangerous ? pr.head : null;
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
  if (!h.evidenceDone && ev && typeof ev.packageId === "string" && ev.delivery && typeof ev.delivery === "object") {
    const refusal = await r.api.mayWrite();
    if (refusal) return { step: "stopped", refusal };
    await r.api.submitEvidence(ev.packageId, ev.delivery);
    h.evidenceDone = true;
  }
  const q = ran.result?.request;
  // the runner alone raises a dangerous_merge request, for the head that it pushed and judged
  if (q && typeof q.kind === "string" && q.kind !== "dangerous_merge") {
    if (!h.requestDone) {
      const refusal = await r.api.mayWrite();
      if (refusal) return { step: "stopped", refusal };
      await r.api.raise({ ...q, projectId: q.projectId ?? item.project_id });
      h.requestDone = true;
    }
    if (await reportIf(r, item.id, "waiting_on_request", `[runner:waiting_on_request] The runner raised a ${q.kind} request. ${h.prUrl ?? ""}`.trim())) return { step: "stopped" };
    h.reported = "request"; h.delivered = true;
    return { step: "waiting_on_request" };
  }
  h.delivered = true;
  return await advance(r, h);
}

/** One tick: a heartbeat, a step of each held work item, then a claim when the runner may write. */
export async function runnerTick(r) {
  await r.api.heartbeat().catch((e) => r.say(`The heartbeat was refused: ${e instanceof Error ? e.message : String(e)}`));
  const self = await r.api.self().catch(() => null);
  for (const h of self ? [...r.held.values()] : []) {   // no step of a held item while the runner cannot read itself
    try {
      // the rule of the claim, read again where the item is used (DEC-248 clause 3): a work item that a person stopped, or whose
      // lease ended, is no longer the runner's; the runner lets it go and writes nothing for it
      const w = await r.api.workItem(h.item.id);
      if (!w || w.claimed_by !== self.id || !HELD_STATES.includes(w.state)) { await finish(r, h); continue; }
      if (h.reported === "request") continue;   // a request of the agent: the work item waits on it (REQ-RUN-07)
      if (await r.api.mayWrite()) continue;
      if (h.phase === "not_started" || h.phase === "agent_stopped") {
        const text = h.phase === "agent_stopped" ? `[runner:agent_stopped] The runner stopped the coding agent before a model call (${h.refusal}). Its work is not pushed.`
          : "[runner:not_started] The runner was stopped before the coding agent started.";
        if (!(await reportIf(r, h.item.id, "done", text))) await finish(r, h);
        continue;
      }
      if (h.ran && !h.delivered) await deliver(r, h);
      else if (h.delivered) await advance(r, h);
    } catch (e) { r.say(`The work item ${h.item.id} failed: ${e instanceof Error ? e.message : String(e)}`); }
  }
  if (!self || await r.api.mayWrite()) return { claimed: null };
  let c;
  try { c = await r.api.claim(); } catch (e) { r.say(`The claim was refused: ${e instanceof Error ? e.message : String(e)}`); return { claimed: null }; }
  if (c?.status !== "claimed" || !c.work_item) return { claimed: null };
  return { claimed: c.work_item, outcome: await runWorkItem(r, c.work_item, self.agent_account) };
}

/** Reads the runner's config file: {installation, clones: {"owner/name": "/path/to/clone"}, worktrees, agent: [program, ...args],
 *  codeHost?: {api, web}}. It holds no credential. */
export function readRunnerConfig(path) {
  let c;
  try { c = JSON.parse(readFileSync(path, "utf8")); } catch (e) { throw new RunnerError("bad_config", `The config ${path} is not readable JSON (${e instanceof Error ? e.message : String(e)}).`); }
  if (!c || typeof c.installation !== "string" || typeof c.worktrees !== "string" || !Array.isArray(c.agent) || !c.agent.length
      || !c.agent.every((a) => typeof a === "string") || typeof c.clones !== "object" || !c.clones) {
    throw new RunnerError("bad_config", "The config needs installation, clones, worktrees and agent.");
  }
  return c;
}

/** `cyberos runner --config <file> [--once]`: runs until it gets SIGINT or SIGTERM, one tick a minute. */
export async function runRunner({ configPath, once = false, env = process.env, fetchImpl = globalThis.fetch, say = console.log }) {
  const config = readRunnerConfig(configPath);
  const token = env[RUNNER_ENV.token];
  if (!token) throw new RunnerError("no_token", `${RUNNER_ENV.token} holds no code-host token.`);
  const api = await runnerApi({ installation: config.installation, credential: env[RUNNER_ENV.credential], fetchImpl });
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
