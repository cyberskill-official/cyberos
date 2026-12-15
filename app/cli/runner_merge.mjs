// The runner's merge rule and its grant check (T-RUN01-03; spec REQ-RUN-01, REQ-RUN-08, REQ-MERGE-01, REQ-MERGE-03, REQ-INB-02,
// AC-RUN-01; ADR-019 point 5; plan section 31 items 7 and 8; DEC-456, DEC-459). This file is in the dangerous set
// (sdd/tools/governed_paths.py RUNNER_GRANT_FILES): it decides when the runner merges.
//
// The runner merges its pull request by the agent merge rule only when three conditions are true (REQ-RUN-01):
//   1. its login on the code host is the project's agent account ([roles] agent_account of sdd/sdd.toml at the base tip);
//   2. the ruleset of the base branch requires the gate check and the review check;
//   3. it decides "dangerous" by governed_paths.dangerous_changes() of the base tip's own copy of the kit's tools.
// When one condition is false, the runner pushes and opens the pull request only.
// A pull request that is not dangerous: the runner turns on auto-merge only when the independent review covers the head commit
// with zero findings, lows included, and the records check has no failure (REQ-MERGE-03).
// A dangerous pull request: the runner merges only when three things cover the current head commit (plan section 31 item 8):
// S's grant of a dangerous_merge request that its own agent account raised, an approval by an approver on the code host, and
// the required checks. Before the merge it reruns each "review evidence" run when the base branch moved after the last run.
// Before each write on the code host it reads its stop switch.
// Standard library only. Security-sensitive (access rules): reviewed at high effort.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/** The check names that the base branch's ruleset must require (REQ-RUN-01 condition 2): the gate job and the review job. */
export const GATE_CHECK = "gate";
export const REVIEW_CHECK = "review-evidence";
/** The workflow name of the review runs that the rerun finds (AGENTS.md, the rerun when the base moved). */
export const REVIEW_RUN = "review evidence";
/** The records check (REQ-MERGE-03): auto-merge only while it has no failure. */
export const RECORDS_CHECK = "records";
/** The kit's tools, in an installed kit's layout first, then in the kit's own repository. */
export const TOOLS_DIRS = [".sdd/kit/sdd/tools", "sdd/tools"];

/** The steps of the merge rule, declared once (DEC-248 clause 1). Each answer of mergeStep() names one. The progress of the work
 *  item names it as a code. `done` says whether the work item ends at that step; `waits` says whether it waits on a request. */
export const MERGE_STEPS = {
  open_only: { done: true, waits: false, text: "A condition of the merge rule is false, so the runner only pushed and opened the pull request." },
  merged: { done: true, waits: false, text: "The pull request is merged." },
  closed: { done: true, waits: false, text: "The pull request is closed without a merge." },
  auto_merge_on: { done: true, waits: false, text: "Auto-merge is on. The code host merges the pull request when its required checks pass." },
  waiting_review: { done: false, waits: false, text: "The runner waits for an independent review of the head commit with zero findings." },
  records_failed: { done: false, waits: false, text: "The records check failed on the head commit, so auto-merge stays off." },
  waiting_grant: { done: false, waits: true, text: "The runner waits for S's grant of its dangerous_merge request for the head commit." },
  waiting_approval: { done: false, waits: true, text: "The runner waits for an approver's approval of the head commit on the code host." },
  waiting_checks: { done: false, waits: false, text: "The runner waits for the required checks to pass on the head commit." },
  rerun: { done: false, waits: false, text: "The base branch moved after the last review evidence run, so the runner reran those runs." },
  stopped: { done: false, waits: false, text: "The runner may not write now (its stop switch or a cap), so it did not write on the code host." },
};

/** Runs a program with no shell. Gives its exit code and output. */
export const execFile = (cmd, args, o = {}) => new Promise((resolve) => {
  let stdout = "", stderr = "";
  let p;
  try { p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"], cwd: o.cwd, env: o.env }); }
  catch (e) { resolve({ code: 127, stdout, stderr: e instanceof Error ? e.message : String(e) }); return; }
  p.stdout.on("data", (d) => { stdout += d; }); p.stderr.on("data", (d) => { stderr += d; });
  p.on("error", (e) => resolve({ code: 127, stdout, stderr: e.message }));
  p.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
});

// The Python program that asks the base tip's own copy of the kit: [roles] agent_account and [review] approvers of sdd/sdd.toml
// at the base tip (as review_evidence.py reads them), and dangerous_changes(root, base, head). It prints one JSON line. When
// dangerous_changes raises (SystemExit included), the check cannot tell: the pull request is dangerous (plan section 31 item 3).
const JUDGE_PY = `
import json, sys
tools, root, base, head = sys.argv[1:5]
sys.path.insert(0, tools)
out = {}
try:
    import governed_paths as g
except BaseException as e:
    print(json.dumps({"error": "governed_paths is not importable: %s" % e})); sys.exit(0)
try:
    data, _ = g.toml_at(root, base)
    data = data if isinstance(data, dict) else {}
    roles = data.get("roles") if isinstance(data.get("roles"), dict) else {}
    review = data.get("review") if isinstance(data.get("review"), dict) else {}
    agent = roles.get("agent_account")
    out["agent_account"] = agent if isinstance(agent, str) else None
    approvers = review.get("approvers")
    out["approvers"] = [a for a in approvers if isinstance(a, str)] if isinstance(approvers, list) else None
except BaseException as e:
    out["config_error"] = str(e)
try:
    out["dangers"] = [[k, d] for k, d in g.dangerous_changes(root, base, head)]
except BaseException as e:
    out["dangers_error"] = str(e) or type(e).__name__
print(json.dumps(out))
`;

/** Asks the kit's function at the base tip (REQ-RUN-01 condition 3). The tools come from the base tip itself, never from the pull
 *  request or the worktree: a pull request that changes governed_paths.py does not judge itself. Gives
 *  {available, agentAccount, approvers, dangerous, dangers, why}. `available` is false when the base tip has no governed_paths.py
 *  or Python cannot import it: then condition 3 is false. `dangerous` is true when the function names a change or cannot tell. */
export async function kitJudge({ clone, baseSha, head, run = execFile, python = "python3" }) {
  let toolsRel = null;
  for (const d of TOOLS_DIRS) {
    if ((await run("git", ["-C", clone, "cat-file", "-e", `${baseSha}:${d}/governed_paths.py`])).code === 0) { toolsRel = d; break; }
  }
  if (!toolsRel) return { available: false, agentAccount: null, approvers: null, dangerous: true, dangers: [], why: "the base tip has no governed_paths.py" };
  const dir = mkdtempSync(join(tmpdir(), "cyberos-runner-kit-"));
  try {
    const tar = join(dir, "tools.tar");
    const a = await run("git", ["-C", clone, "archive", "--format=tar", "-o", tar, baseSha, "--", toolsRel]);
    const x = a.code === 0 ? await run("tar", ["-xf", tar, "-C", dir]) : a;
    if (x.code !== 0) return { available: false, agentAccount: null, approvers: null, dangerous: true, dangers: [], why: "the kit's tools at the base tip are not readable" };
    // -I: no environment variable, user site or current directory reaches the import path; -B: no .pyc is written
    const r = await run(python, ["-I", "-B", "-c", JUDGE_PY, join(dir, toolsRel), clone, baseSha, head]);
    let out = null;
    try { out = JSON.parse(r.stdout.trim().split("\n").pop() ?? ""); } catch { out = null; }
    if (r.code !== 0 || !out || typeof out !== "object" || out.error) {
      return { available: false, agentAccount: null, approvers: null, dangerous: true, dangers: [], why: out?.error ?? `python exited ${r.code}` };
    }
    const dangers = Array.isArray(out.dangers) ? out.dangers : [];
    const cannotTell = typeof out.dangers_error === "string" || !Array.isArray(out.dangers);
    return { available: true, agentAccount: typeof out.agent_account === "string" ? out.agent_account : null,
      approvers: Array.isArray(out.approvers) ? out.approvers : null, dangerous: cannotTell || dangers.length > 0,
      dangers: cannotTell ? [["cannot-tell", String(out.dangers_error ?? "no answer")], ...dangers] : dangers, why: null };
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const fold = (s) => String(s ?? "").normalize("NFC").toLowerCase();

/** The three conditions of REQ-RUN-01 for a pull request. `mergeRule` is true only when all three hold. */
export async function mergeConditions({ host, repo, baseBranch, clone, baseSha, head, run, python }) {
  const [login, required, kit] = await Promise.all([host.login(), host.requiredChecks(repo, baseBranch), kitJudge({ clone, baseSha, head, run, python })]);
  const loginIsAgent = !!kit.agentAccount && fold(login) === fold(kit.agentAccount);
  const rulesetRequires = Array.isArray(required) && required.includes(GATE_CHECK) && required.includes(REVIEW_CHECK);
  return { login, agentAccount: kit.agentAccount, approvers: kit.approvers, required: Array.isArray(required) ? required : [],
    loginIsAgent, rulesetRequires, kitFunction: kit.available, dangerous: kit.dangerous, dangers: kit.dangers, why: kit.why,
    mergeRule: loginIsAgent && rulesetRequires && kit.available };
}

/** True when the independent review covers `head` with zero findings, lows included (REQ-MERGE-03). */
export const zeroFindings = (review, head) => !!review && review.head === head
  && review.high === 0 && review.medium === 0 && review.low === 0;

/** The grant check (REQ-RUN-01, REQ-INB-02; DEC-456, DEC-459): S granted a dangerous_merge request that the runner's own agent
 *  account raised, for this repository, this pull request and this head commit. A request of another raiser never counts, even
 *  when the API lists it. The repository's name is compared in the one form that raise_request stores (lower case, trimmed). */
export function grantCovers(requests, { agentAccount, repo, pr, head }) {
  if (!agentAccount || !Array.isArray(requests)) return false;
  return requests.some((q) => q && q.kind === "dangerous_merge" && q.state === "granted" && q.raised_by === agentAccount
    && q.subject && q.subject.repository === fold(repo).trim() && q.subject.pull_request === pr && q.subject.head_sha === head);
}

/** The approval read-back (plan section 31 item 8): the latest review of each account, comments left out, is an approval of `head`
 *  by an account in `approvers` ([review] approvers at the base tip). An empty or missing list counts any account other than the
 *  author, as review_evidence.py does. */
export function approvalCovers(reviews, { approvers, author, head }) {
  if (!Array.isArray(reviews)) return false;
  const latest = new Map();
  for (const r of reviews) if (r && r.state !== "COMMENTED" && r.login) latest.set(fold(r.login), r);
  const allowed = Array.isArray(approvers) && approvers.length ? new Set(approvers.map(fold)) : null;
  for (const [login, r] of latest) {
    if (r.state !== "APPROVED" || r.commit !== head || login === fold(author)) continue;
    if (!allowed || allowed.has(login)) return true;
  }
  return false;
}

/** True when each required check has a successful run on the head commit. */
export const checksPass = (required, runs) => required.length > 0
  && required.every((name) => runs.some((c) => c.name === name && c.conclusion === "success"));

/** One step of the merge rule for an open pull request. `mayWrite()` reads the stop switch through the API: null when the runner
 *  may write, else the refusal code. `raised()` gives the requests that the runner's agent account raised (GET /api/v1/requests).
 *  Gives {step, ...}; step is a key of MERGE_STEPS. */
export async function mergeStep({ host, repo, pr, cond, agentAccount, mayWrite, raised }) {
  const p = await host.pullRequest(repo, pr);
  if (p.merged) return { step: "merged", head: p.head };
  if (p.state !== "open") return { step: "closed", head: p.head };
  if (!cond.mergeRule) return { step: "open_only", head: p.head };
  if (!cond.dangerous) {
    if (p.autoMerge) return { step: "auto_merge_on", head: p.head };
    if (!zeroFindings(await host.reviewFindings(repo, pr, p.head), p.head)) return { step: "waiting_review", head: p.head };
    const checks = await host.checks(repo, p.head);
    if (checks.some((c) => c.name === RECORDS_CHECK && c.conclusion === "failure")) return { step: "records_failed", head: p.head };
    const refusal = await mayWrite();
    if (refusal) return { step: "stopped", head: p.head, refusal };
    await host.enableAutoMerge(repo, pr, p.head);
    return { step: "auto_merge_on", head: p.head };
  }
  if (!grantCovers(await raised(), { agentAccount, repo, pr, head: p.head })) return { step: "waiting_grant", head: p.head };
  if (!approvalCovers(await host.reviews(repo, pr), { approvers: cond.approvers, author: p.author, head: p.head })) {
    return { step: "waiting_approval", head: p.head };
  }
  if (!checksPass(cond.required, await host.checks(repo, p.head))) return { step: "waiting_checks", head: p.head };
  // the rerun when the base moved: before a merge that the runner makes itself (AGENTS.md; plan section 31 item 7)
  const [runs, tip] = await Promise.all([host.reviewRuns(repo, p.head), host.branchTip(repo, p.base)]);
  const last = runs.reduce((m, r) => (r.started_at > m ? r.started_at : m), "");
  if (runs.length && tip.at > last) {
    const refusal = await mayWrite();
    if (refusal) return { step: "stopped", head: p.head, refusal };
    for (const r of runs) await host.rerun(repo, r.id);
    return { step: "rerun", head: p.head, reran: runs.map((r) => r.id) };
  }
  const refusal = await mayWrite();
  if (refusal) return { step: "stopped", head: p.head, refusal };
  await host.merge(repo, pr, p.head);
  return { step: "merged", head: p.head };
}
