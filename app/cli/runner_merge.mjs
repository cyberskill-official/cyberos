// The runner's merge rule and its grant check (T-RUN01-03; spec REQ-RUN-01, REQ-RUN-08, REQ-MERGE-01, REQ-MERGE-03, REQ-INB-02,
// AC-RUN-01; ADR-019 point 5; plan section 31 items 7 and 8; DEC-456, DEC-459; revision v0.31 R2 and R5, DEC-523; revision v0.32
// F1, DEC-529). This file is in the dangerous set (sdd/tools/governed_paths.py RUNNER_GRANT_FILES): it decides when the runner
// merges.
//
// The runner merges its pull request by the agent merge rule only when three conditions are true (REQ-RUN-01):
//   1. its login on the code host is the project's agent account ([roles] agent_account of sdd/sdd.toml at the base tip);
//   2. the ruleset of the base branch requires the gate check and the review check;
//   3. it decides "dangerous" by governed_paths.dangerous_changes() of the base tip's own copy of the kit's tools.
// When one condition is false, the runner pushes and opens the pull request only.
// The review (R2): for each head commit of its pull request, the runner starts a fresh review session that has not seen the work.
// The runner posts the session's result as an issue comment. The first line of the comment has the form of plan section 31 "A GOD
// holder acting as Stephen" item 2. Only the latest comment in that form by the runner's own login counts, only when it names the
// full head commit SHA, and only when it was not edited and no later comment of that login was edited (latestReview).
// A pull request that is not dangerous: the runner turns on auto-merge only when that comment reports 0 high, 0 medium and 0 low
// on the head commit, and the records check passed (REQ-MERGE-03). While auto-merge is on, the runner reads the required checks of
// the head commit. When one failed, it turns auto-merge off, reads it back and stops the work item with required_check_failed
// (revision v0.32 F1).
// A dangerous pull request: the runner merges only when these cover the current head commit (plan section 31 item 8): the same
// clean review, S's grant of a dangerous_merge request that its own agent account raised, an approval by an approver on the code
// host, and the required checks. The review does not replace the grant or the approval. After the clean review and before the
// grant check, the runner reads the required checks of the head commit (revision v0.34 G1, DEC-537). When one failed, the runner
// withdraws its own pending dangerous_merge request of the pull request and stops the work item with required_check_failed. A
// failed review-evidence run counts only when it started after the approval covered the head commit (failedDangerousCheck).
// When the base branch moved after the last
// review evidence run, the runner reruns nothing (R5): it updates its branch by a signed merge commit, and the new head needs all
// of these again.
// Before each write on the code host it reads its stop switch.
// Standard library only. Security-sensitive (access rules): reviewed at high effort.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { clearTimeout, setTimeout } from "node:timers";

/** The check names that the base branch's ruleset must require (REQ-RUN-01 condition 2): the gate job and the review job. */
export const GATE_CHECK = "gate";
export const REVIEW_CHECK = "review-evidence";
/** The workflow name of the review runs whose base commit tells whether the base moved after the last run (R5). */
export const REVIEW_RUN = "review evidence";
/** The records check (REQ-MERGE-03): auto-merge only when it passed on the head commit. */
export const RECORDS_CHECK = "records";
/** The kit's tools, in an installed kit's layout first, then in the kit's own repository. */
export const TOOLS_DIRS = [".sdd/kit/sdd/tools", "sdd/tools"];

/** Each step and refusal code of the runner, declared once (DEC-248 clause 1; revision v0.31 section 3 "Codes"): the steps of the
 *  merge rule (each answer of mergeStep() names one), the steps of the runner before the merge rule, and the runner's refusals.
 *  The progress of the work item starts with the code. `done` says whether the work item ends at that step. `waits` says whether
 *  it waits on a request. `via` says how the runner reports the code:
 *  - "report" (the default): report_work_item at the step.
 *  - "phase": report_work_item, and a later tick reports it again from the held item's phase when the runner could not write.
 *  - "exit": a start refusal. The runner does not start, claims no work item and gives the code in its exit message.
 *  - "log": the runner's log and exit message only. The spending request codes go there because the API refuses
 *    report_work_item at a cap; the work item keeps its state. The other "log" codes are not a step of a work item.
 *  `stops` marks a code for which the approved text names the work item state `stopped` (revision v0.31 "Codes"): the runner
 *  reports the item with the state stopped (report_work_item, migration 0208) and writes nothing more for it.
 *  `extra` says what a later tick adds to the progress when it reports a "phase" code again from the held item: "error" (the
 *  held item's error), "refusal" (its refusal code, in parentheses) or "repository" (the work item's repository). */
export const MERGE_STEPS = {
  // the runner before the merge rule (runner.mjs)
  working: { done: false, waits: false, text: "The coding agent works on the item." },
  failed: { done: true, waits: false, via: "phase", extra: "error", text: "The runner failed on the item before the coding agent finished. A person makes a new work item." },
  restarted: { done: true, waits: false, text: "The runner restarted while it held the item. A person makes a new work item for the rest." },
  no_repository: { done: true, waits: false, via: "phase", extra: "repository", text: "The runner's config does not name the item's repository." },
  not_started: { done: true, waits: false, via: "phase", text: "The runner was stopped before the coding agent started." },
  agent_stopped: { done: true, waits: false, via: "phase", extra: "refusal", text: "The runner stopped the coding agent before a model call. Its work is not pushed." },
  agent_failed: { done: true, waits: false, text: "The coding agent exited with an error code." },
  no_change: { done: true, waits: false, text: "The coding agent changed no file." },
  pr_closed: { done: true, waits: false, text: "The pull request of the branch is merged or closed, so the runner did not push." },
  deliver_failed: { done: true, waits: false, via: "phase", extra: "error", text: "The delivery failed after the coding agent finished. The runner did not complete the push, the pull request or the requests. A person makes a new work item." },
  not_pushed: { done: false, waits: false, text: "Auto-merge is on for the pull request, so the runner did not push." },
  waiting_on_request: { done: false, waits: true, text: "The runner raised the request that the coding agent asked for." },
  // the end of a work item that waits on the request that the coding agent asked for (a kind other than dangerous_merge; revision
  // v0.33, DEC-532): the runner reads the request at each tick. Before it reports, it withdraws its own pending dangerous_merge
  // request of the item's pull request. At a cap the API refuses the report, so the item keeps its step until a later tick.
  agent_request_granted: { done: true, waits: false, text: "S granted the request that the coding agent asked for. A person carries out the granted act. The pull request of the work item, if one is open, stays open with auto-merge off: a person merges or closes it, or makes a new work item that continues the branch." },
  agent_request_declined: { done: true, waits: false, stops: true, text: "S declined the request that the coding agent asked for. A person reads the reason of the decline. The pull request of the work item, if one is open, stays open with auto-merge off: a person closes or merges it, or makes a new work item that continues the branch." },
  agent_request_closed: { done: true, waits: false, stops: true, text: "The request that the coding agent asked for closed with no decision: it was withdrawn or it is stale. The pull request of the work item, if one is open, stays open with auto-merge off: a person closes or merges it, or makes a new work item that continues the branch." },
  // the runner cannot find the request that the coding agent asked for (state audit L-3 of the v0.33 code): it stops the item
  agent_request_unknown: { done: true, waits: false, stops: true, text: "The runner cannot find the request that the coding agent asked for, so the work item cannot wait on it. The pull request of the work item, if one is open, stays open with auto-merge off: a person closes or merges it, or makes a new work item that continues the branch." },
  evidence_other_project: { done: true, waits: false, stops: true, via: "phase", extra: "error", text: "The coding agent named a package of another project, or the runner could not read the package's project. The runner submitted no evidence." },
  runner_login_holds_god: { done: true, waits: false, stops: true, via: "phase", extra: "error", text: "[roles] god of the base branch's sdd/sdd.toml names the runner's code-host login, or the runner could not read or parse that file. The runner writes nothing more for the item." },
  // the merge rule (mergeStep)
  open_only: { done: true, waits: false, text: "A condition of the merge rule is false, so the runner only pushed and opened the pull request." },
  merged: { done: true, waits: false, text: "The pull request is merged." },
  closed: { done: true, waits: false, text: "The pull request is closed without a merge." },
  // the item stays held after auto-merge is on (review M-4 of 968eaa480): when the base moves, the runner updates its branch
  // (REQ-MERGE-03); the item ends at merged, closed, base_conflict or required_check_failed. It waits on no request, so its state
  // is working.
  auto_merge_on: { done: false, waits: false, text: "Auto-merge is on. The code host merges the pull request when its required checks pass. The runner keeps watching the base branch." },
  // a required check of the head commit failed. The progress names the failed check, and it says what the runner did first:
  // - A pull request that is not dangerous, while auto-merge was on (revision v0.32 F1, DEC-529): the runner turned auto-merge off
  //   and read it back (CHECK_FAILED_AUTO_MERGE_TEXT).
  // - A dangerous pull request (revision v0.34 G1, DEC-537): it has no auto-merge. When the runner had a pending dangerous_merge
  //   request of the pull request, it withdrew that request. A granted request stays granted (CHECK_FAILED_DANGEROUS_TEXT).
  // A person makes a new work item to retry.
  required_check_failed: { done: true, waits: false, stops: true, via: "phase", extra: "error", text: "A required check of the head commit failed." },
  waiting_review: { done: false, waits: false, text: "The runner waits for a review comment of its own login on the head commit." },
  review_findings: { done: true, waits: false, text: "The review session of the head commit found findings, so the runner does not merge. A new work item of the same task continues the branch." },
  review_failed: { done: true, waits: false, text: "The review session of the head commit gave no result that the runner can use, so the runner does not merge. A person merges the pull request or makes a new work item." },
  head_moved: { done: false, waits: false, text: "The head commit moved after the runner judged it. The runner judges it again and writes nothing on the code host." },
  base_changed: { done: true, waits: false, text: "The base branch of the pull request is not the work item's base branch, so the runner does not merge it." },
  records_failed: { done: false, waits: false, text: "The records check did not pass on the head commit, so auto-merge stays off." },
  waiting_grant: { done: false, waits: true, text: "The runner waits for S's grant of its dangerous_merge request for the head commit." },
  waiting_approval: { done: false, waits: true, text: "The runner waits for an approver's approval of the head commit on the code host." },
  waiting_checks: { done: false, waits: false, text: "The runner waits for the required checks to pass on the head commit." },
  base_updated: { done: false, waits: false, text: "The base branch moved after the last review evidence run. The runner merged the base tip into its branch by a signed merge commit and pushed it. The new head needs a new review." },
  base_conflict: { done: true, waits: false, stops: true, via: "phase", text: "The base branch moved, and its tip does not merge into the runner's branch without a conflict. The runner pushed nothing." },
  // the runner may not write now (state audit L-8 of 598bb4c6f: a name apart from the work item state and the runner state stopped)
  // The stop switch is set and auto-merge is on: the runner turns auto-merge off (revision v0.33, DEC-533). It makes no other write.
  may_not_write: { done: false, waits: false, via: "log", text: "The runner may not write now (its stop switch, a cap, or it no longer holds or cannot read the work item), so it did not write. While the stop switch is set and auto-merge is on, its only write is to turn auto-merge off (auto_merge_off_at_stop)." },
  // the base update push failed DELIVER_TRIES times for a reason that can go away (guide review N-5 of dfb050913): the item ends
  base_update_failed: { done: true, waits: false, via: "phase", extra: "error", text: "The push of the base update failed again and again. The runner stopped its work on the item. A person merges the pull request or makes a new work item." },
  // the agent replaced the worktree folder (state audit of 598bb4c6f, guide review H-1): the runner commits and pushes nothing
  worktree_replaced: { done: true, waits: false, text: "The worktree folder is not the folder that the runner made, so the runner committed and pushed nothing. A person makes a new work item." },
  // the runner's refusals at start (runner.mjs startRunner)
  runner_not_isolated: { done: false, waits: false, via: "exit", text: "The probe in the coding agent's place read a file of the runner, its environment or its memory, wrote a file of the runner, or did not run. The runner does not start." },
  // the spending request at a cap (runner.mjs capRequest); the start check also gives runner_login_holds_god as an exit refusal
  spending_request_pending: { done: false, waits: false, via: "log", text: "A spending request of the runner for this period is pending, so the runner raises no other." },
  spending_request_declined: { done: false, waits: false, via: "log", text: "S declined the runner's spending request for this period, so the runner raises no other." },
  budget_reached_no_request: { done: false, waits: false, via: "log", text: "The organization's shared AI budget is reached, so the runner raises no spending request." },
  spending_request_raised: { done: false, waits: false, via: "log", text: "The runner reached a cap and raised one spending request for its daily cap for the period." },
  // the other start refusals of runner.mjs (state audit L-4 of 598bb4c6f): the runner does not start and gives the code
  no_credential: { done: false, waits: false, via: "exit", text: "The environment does not hold an agent account's credential. The runner does not start." },
  no_token: { done: false, waits: false, via: "exit", text: "The environment holds no code-host token. The runner does not start." },
  bad_config: { done: false, waits: false, via: "exit", text: "The runner's config is not complete or not correct. The runner does not start." },
  no_login: { done: false, waits: false, via: "exit", text: "The runner cannot read its code-host login. The runner does not start." },
  // the codes that go only to the runner's log (state audit L-4 of 598bb4c6f); the step failed names some of them in the progress
  no_runner: { done: false, waits: false, via: "log", text: "This agent account has no runner." },
  unreadable: { done: false, waits: false, via: "log", text: "The runner could not read its own runner, so it does not write." },
  git_failed: { done: false, waits: false, via: "log", text: "A git command of the runner failed." },
  bad_work_item: { done: false, waits: false, via: "log", text: "The work item's id is not a UUID." },
  agent_not_started: { done: false, waits: false, via: "log", text: "The coding agent or the review session did not start." },
  agent_not_ended: { done: false, waits: false, via: "log", text: "The command isolation.killAll did not end each process of the agent, so the runner keeps the worktree." },
  spend_unreadable: { done: false, waits: false, via: "log", text: "The runner could not report a spending, so it ended the program before its next model call." },
  // DEC-248 clause 3 (state audit H-1 of 598bb4c6f): before each write the runner reads the work item again
  item_not_held: { done: false, waits: false, via: "log", text: "The runner no longer holds the work item: a person stopped it, its lease ended or it is done. After a person's stop while auto-merge is on, the runner first turns auto-merge off and reads it back (auto_merge_off_at_stop). Then it lets the item go and writes nothing more for it." },
  item_unreadable: { done: false, waits: false, via: "log", text: "The runner could not read the work item, so it does not write now. A coding agent that runs goes on. The next tick reads the item again." },
  // Auto-merge at a stop (revision v0.33, DEC-533). A person stopped the work item, or the stop switch is set, and auto-merge is
  // on. The runner turns auto-merge off and reads it back. It writes these codes to its own log, because the API refuses its report
  // at the stop switch, and a stopped item is no longer held. A cap, the end of a lease and the end of a membership are not stops.
  // After a restart the runner also does this for a work item of an earlier process (state audit H-1 and M-1 of the v0.33 code).
  auto_merge_off_at_stop: { done: false, waits: false, via: "log", text: "A person stopped the work item, or the stop switch is set, while auto-merge was on. The runner turned auto-merge off and read it back. It made no other write on the code host." },
  // the end of the request that the coding agent asked for (state audit L-5 of the v0.33 code): this is not a stop
  auto_merge_off_at_request_end: { done: false, waits: false, via: "log", text: "The request that the coding agent asked for ended while auto-merge was on. The runner turned auto-merge off and read it back before it reported the end. It made no other write on the code host." },
  auto_merge_still_on: { done: false, waits: false, via: "log", text: "The runner tried to turn auto-merge off at a stop or at the end of a request. The read-back still shows auto-merge on, or the code host failed. The runner tries again at its next tick." },
  // codes for log lines that had no code (state audit L-2 of the v0.33 code). Other such lines use an existing code:
  // auto_merge_still_on for a failure of the code host at a stop or at the end of a request, and agent_stopped for the stop of the coding agent.
  pull_request_ended_at_stop: { done: false, waits: false, via: "log", text: "The runner turned auto-merge off at a stop or at the end of a request, and the read-back shows the pull request merged or closed. Auto-merge has no effect now." },
  request_unreadable: { done: false, waits: false, via: "log", text: "The runner could not read the request that the coding agent asked for, so the work item keeps the wait. The next tick reads the request again." },
  step_failed: { done: false, waits: false, via: "log", text: "A step of the work item failed. The runner tries the step again at its next tick." },
  run_failed: { done: false, waits: false, via: "log", text: "The run of the work item failed. The runner reports failed or deliver_failed, or it tries the step again at its next tick." },
};

/** True when the pull request `p` (as host.pullRequest gives it) is open and auto-merge is on (state audit L-7 of the v0.33 code).
 *  Each check of the runner for "auto-merge is on" uses this function. */
export const autoMergeOn = (p) => !!p && !p.merged && p.state === "open" && !!p.autoMerge;

/** The request states that the runner compares (agents.ts REQUEST_STATES; tests/cli/cyberos_runner.test.ts ties them). */
export const REQUEST_STATE = { pending: "pending", granted: "granted", declined: "declined", withdrawn: "withdrawn", stale: "stale" };
/** The reason of a stale request that can wait again: nobody can approve its GOD act now (agents.ts STALE_CODES; the same test ties it). */
export const REQUEST_NOT_APPROVABLE_NOW = "agent:request_not_approvable_now";

/** The environment of each git command of the runner: no system or global config, no replace object, no prompt, no attributes
 *  file of the runner's OS user. git reads that file ($HOME/.config/git/attributes) also when GIT_CONFIG_GLOBAL is /dev/null. The
 *  key core.attributesFile is in the environment too, so it also holds for the git commands of the kit's tools (kitJudge).
 *  gitSafe removes each variable whose name starts with GIT_ first, and then adds these.
 *  With GIT_SAFE_ARGS, the runner's git reads only the config of the repository that it runs in. */
export const GIT_SAFE_ENV = { GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: "/dev/null", GIT_NO_REPLACE_OBJECTS: "1", GIT_TERMINAL_PROMPT: "0",
  GIT_ATTR_NOSYSTEM: "1", GIT_CONFIG_COUNT: "1", GIT_CONFIG_KEY_0: "core.attributesFile", GIT_CONFIG_VALUE_0: "/dev/null" };
export const GIT_SAFE_ARGS = ["--no-replace-objects", "-c", "core.hooksPath=/dev/null", "-c", "core.fsmonitor=false", "-c", "core.attributesFile=/dev/null"];
/** `env` without each variable whose name starts with GIT_ (GIT_DIR, GIT_CONFIG_PARAMETERS, GIT_SSH_COMMAND and the others), with
 *  GIT_SAFE_ENV added. */
export const gitEnv = (env = {}) => ({ ...Object.fromEntries(Object.entries(env).filter(([k]) => !k.toUpperCase().startsWith("GIT_"))), ...GIT_SAFE_ENV });
/** git in `cwd` with GIT_SAFE_ARGS and gitEnv(env). `o` gives more options of execFile (`input`, `onStdout`). */
export const gitSafe = (run, cwd, args, env = {}, o = {}) => run("git", [...GIT_SAFE_ARGS, "-C", cwd, ...args], { ...o, env: gitEnv(env) });

/** Runs a program with no shell. Gives its exit code and output. `input` goes to its standard input. After `timeoutMs` the
 *  program gets SIGKILL, and the code is 124. With `onStdout`, each chunk of the output goes to that function as bytes, and the
 *  answer has no output, so a large output does not stay in memory. When the function gives false, the program gets SIGKILL. */
export const execFile = (cmd, args, o = {}) => new Promise((resolve) => {
  let stdout = "", stderr = "", timer = null, timedOut = false;
  let p;
  try { p = spawn(cmd, args, { stdio: [o.input == null ? "ignore" : "pipe", "pipe", "pipe"], cwd: o.cwd, env: o.env }); }
  catch (e) { resolve({ code: 127, stdout, stderr: e instanceof Error ? e.message : String(e) }); return; }
  if (o.timeoutMs) timer = setTimeout(() => { timedOut = true; try { p.kill("SIGKILL"); } catch { /* it has ended */ } }, o.timeoutMs);
  let stopped = false;
  p.stdout.on("data", (d) => {
    if (!o.onStdout) { stdout += d; return; }
    if (stopped || o.onStdout(d) !== false) return;
    stopped = true;
    try { p.kill("SIGKILL"); } catch { /* it has ended */ }
  });
  p.stderr.on("data", (d) => { stderr += d; });
  if (o.input != null) { p.stdin.on("error", () => {}); p.stdin.end(o.input); }
  p.on("error", (e) => { clearTimeout(timer); resolve({ code: 127, stdout, stderr: e.message }); });
  p.on("close", (code) => { clearTimeout(timer); resolve({ code: timedOut ? 124 : code ?? 1, stdout, stderr }); });
});

// The Python program that asks the base tip's own copy of the kit for three things: [roles] agent_account and [review] approvers of
// sdd/sdd.toml at the base tip (as review_evidence.py reads them), and dangerous_changes(root, base, head). It prints one JSON
// line. When dangerous_changes raises an exception (SystemExit included), the check cannot tell, so the pull request is dangerous
// (plan section 31 item 3).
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
    # a non-empty list of non-empty strings, or nothing: an approver list of another shape approves nobody
    ok = isinstance(approvers, list) and approvers and all(isinstance(a, str) and a.strip() for a in approvers)
    out["approvers"] = approvers if ok else None
except BaseException as e:
    out["config_error"] = str(e)
try:
    out["dangers"] = [[k, d] for k, d in g.dangerous_changes(root, base, head)]
except BaseException as e:
    out["dangers_error"] = str(e) or type(e).__name__
print(json.dumps(out))
`;

/** Asks the kit's function at the base tip (REQ-RUN-01 condition 3).
 *  The tools come from the base tip itself, never from the pull request or the worktree. So a pull request that changes
 *  governed_paths.py does not judge itself.
 *  `store` is the runner's own bare repository. The coding agent does not use it.
 *  Each git command, the kit's own included, gets gitEnv(). So a replace ref or a system or global config does not change the
 *  verdict.
 *  Gives {available, agentAccount, approvers, dangerous, dangers, why}.
 *  `available` is false when the base tip has no governed_paths.py or Python cannot import it. Then condition 3 is false.
 *  `dangerous` is true when the function names a change or cannot tell. */
export async function kitJudge({ store, baseSha, head, run = execFile, python = "python3", env = {} }) {
  let toolsRel = null;
  for (const d of TOOLS_DIRS) {
    if ((await gitSafe(run, store, ["cat-file", "-e", `${baseSha}:${d}/governed_paths.py`], env)).code === 0) { toolsRel = d; break; }
  }
  if (!toolsRel) return { available: false, agentAccount: null, approvers: null, dangerous: true, dangers: [], why: "the base tip has no governed_paths.py" };
  const dir = mkdtempSync(join(tmpdir(), "cyberos-runner-kit-"));
  try {
    const tar = join(dir, "tools.tar");
    const a = await gitSafe(run, store, ["archive", "--format=tar", "-o", tar, baseSha, "--", toolsRel], env);
    const x = a.code === 0 ? await run("tar", ["-xf", tar, "-C", dir], { env }) : a;
    if (x.code !== 0) return { available: false, agentAccount: null, approvers: null, dangerous: true, dangers: [], why: "the kit's tools at the base tip are not readable" };
    // -I: no environment variable, user site or current directory reaches the import path; -B: Python writes no .pyc
    const r = await run(python, ["-I", "-B", "-c", JUDGE_PY, join(dir, toolsRel), store, baseSha, head], { env: gitEnv(env) });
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
/** True when two code-host logins are the same, compared casefolded (the one compare of the runner: the agent account, the review
 *  comment, [roles] god and the committer name). */
export const sameLogin = (a, b) => typeof a === "string" && typeof b === "string" && a.length > 0 && fold(a) === fold(b);

/** The three conditions of REQ-RUN-01 for a pull request. `mergeRule` is true only when all three hold. */
export async function mergeConditions({ host, repo, baseBranch, store, baseSha, head, run, python, env }) {
  const [login, required, kit] = await Promise.all([host.login(), host.requiredChecks(repo, baseBranch),
    kitJudge({ store, baseSha, head, run, python, env })]);
  const loginIsAgent = sameLogin(login, kit.agentAccount);
  const rulesetRequires = Array.isArray(required) && required.includes(GATE_CHECK) && required.includes(REVIEW_CHECK);
  return { login, agentAccount: kit.agentAccount, approvers: kit.approvers, required: Array.isArray(required) ? required : [],
    loginIsAgent, rulesetRequires, kitFunction: kit.available, dangerous: kit.dangerous, dangers: kit.dangers, why: kit.why,
    mergeRule: loginIsAgent && rulesetRequires && kit.available };
}

/** The first line of the runner's review comment (plan section 31 "A GOD holder acting as Stephen" item 2; review_evidence.py
 *  COMMENT): a full 40-hex head SHA and three counts, and nothing else on the line. */
export const REVIEW_LINE_RE = /^Independent agent review \(not human\) - head ([0-9a-f]{40}): (\d+) high, (\d+) medium, (\d+) low$/;
/** The first line for a head commit and its counts. */
export const reviewLine = (head, c) => `Independent agent review (not human) - head ${head}: ${c.high} high, ${c.medium} medium, ${c.low} low`;

/** The review that counts for the runner (R2; REQ-MERGE-03): the latest issue comment by `login` (compared casefolded) whose
 *  first line, stripped, has the form REVIEW_LINE_RE. `comments` are in order, oldest first. It gives {head, high, medium, low},
 *  or null when there is no such comment, or when that comment or a later comment by `login` was edited (its updated_at is not
 *  its created_at, or one of the two is missing), as review_evidence.py holder_review reads it. */
export function latestReview(comments, login) {
  if (!Array.isArray(comments) || !login) return null;
  let latest = null, edited = false;
  for (const c of comments) {
    if (!c || typeof c.body !== "string" || !sameLogin(c.login, login)) continue;
    const wasEdited = !(typeof c.created_at === "string" && c.created_at && c.created_at === c.updated_at);
    const m = REVIEW_LINE_RE.exec(c.body.split("\n", 1)[0].trim());
    if (m) { latest = m; edited = wasEdited; } else if (wasEdited) edited = true;
  }
  if (!latest || edited) return null;
  return { head: latest[1], high: Number(latest[2]), medium: Number(latest[3]), low: Number(latest[4]) };
}

/** True when the review covers `head` with zero findings, lows included (REQ-MERGE-03). */
export const zeroFindings = (review, head) => !!review && review.head === head
  && review.high === 0 && review.medium === 0 && review.low === 0;

/** The grant check (REQ-RUN-01, REQ-INB-02; DEC-456, DEC-459): S granted a dangerous_merge request that the runner's own agent
 *  account raised, for this repository, this pull request and this head commit. A request of another raiser never counts, even
 *  when the API lists it. The check compares the repository's name in the one form that raise_request stores (lower case, trimmed). */
export function grantCovers(requests, { agentAccount, repo, pr, head }) {
  if (!agentAccount || !Array.isArray(requests)) return false;
  return requests.some((q) => q && q.kind === "dangerous_merge" && q.state === REQUEST_STATE.granted && q.raised_by === agentAccount
    && q.subject && q.subject.repository === fold(repo).trim() && q.subject.pull_request === pr && q.subject.head_sha === head);
}

/** The approval read-back (plan section 31 item 8).
 *  The latest review of each account, comments left out, must be an approval of `head`.
 *  The account must be in `approvers` ([review] approvers at the base tip), and it must not be the author.
 *  When the list is missing or is not a list of strings, nobody approves, as in review_evidence.py (ConfigUnreadable).
 *  When the list is empty, the runner is stricter than review_evidence.py: DEC-099 counts any account other than the author
 *  there. The runner merges with no person present, so it fails closed. A dangerous pull request of the runner then waits for
 *  an approver that the config names. */
export const approvalCovers = (reviews, o) => coveringApprovals(reviews, o).length > 0;

/** The approvals that cover `head` by approvalCovers' rule: the latest review of each approver, other than the author, is an
 *  approval of `head`. Gives the list of those reviews. */
function coveringApprovals(reviews, { approvers, author, head }) {
  if (!Array.isArray(reviews) || !Array.isArray(approvers) || !approvers.length
      || !approvers.every((a) => typeof a === "string" && a.trim())) return [];
  const latest = new Map();
  for (const r of reviews) if (r && r.state !== "COMMENTED" && r.login) latest.set(fold(r.login), r);
  const allowed = new Set(approvers.map(fold));
  return [...latest].filter(([login, r]) => r.state === "APPROVED" && r.commit === head && login !== fold(author) && allowed.has(login))
    .map(([, r]) => r);
}

/** The time at which an approval first covered `head` (revision v0.34 G1): the earliest submitted time of the covering approvals.
 *  Gives null when no approval covers the head, or when no covering approval has a time that the runner can read. */
export function approvalAt(reviews, o) {
  const times = coveringApprovals(reviews, o).map((r) => r.at).filter((t) => typeof t === "string" && !Number.isNaN(Date.parse(t)));
  return times.length ? times.reduce((a, b) => (Date.parse(b) < Date.parse(a) ? b : a)) : null;
}

/** The first failed required check of the head commit of a dangerous pull request, or null (revision v0.34 G1, DEC-537). The rule
 *  is the rule of failedRequiredCheck, with one change: a review-evidence check run (REVIEW_CHECK) counts only when it started
 *  after `approvedAt`, the time at which the approval covered the head. An earlier failed run keeps the wait: the repository runs
 *  the review check again on the approval. With no approval time, no review-evidence check run counts. A commit status of each
 *  name, and the check runs of other names, count at once (REQ-MERGE-03 v0.43; review round 3 M-1 of 292ee0ce3). */
export function failedDangerousCheck(required, runs, statuses, approvedAt) {
  const since = approvedAt == null ? NaN : Date.parse(approvedAt);
  const after = (t) => !Number.isNaN(since) && typeof t === "string" && Date.parse(t) > since;
  return failedRequiredCheck(required, (Array.isArray(runs) ? runs : []).filter((c) => c?.name !== REVIEW_CHECK || after(c.started_at)), statuses);
}

/** The words of the progress of required_check_failed: what the runner did first (revision v0.34 G1). The screen reads
 *  CHECK_FAILED_DANGEROUS_TEXT to drop the words about auto-merge (app/src/app/runners/words.ts). */
export const CHECK_FAILED_AUTO_MERGE_TEXT = "Auto-merge was on. The runner turned it off and read it back.";
export const CHECK_FAILED_DANGEROUS_TEXT = "A dangerous pull request has no auto-merge. If the runner had a pending request to merge the pull request, it withdrew that request.";

/** True when each required check has a successful run on the head commit. */
export const checksPass = (required, runs) => required.length > 0
  && required.every((name) => runs.some((c) => c.name === name && c.conclusion === "success"));

/** The conclusions of a complete check run that the code host counts as a pass for a required check (revision v0.32 section 6). */
export const CHECK_PASS = ["success", "neutral", "skipped"];
/** The states of a commit status that are a failure (revision v0.32 section 6). "pending" keeps the wait, and "success" is a pass. */
export const STATUS_FAILED = ["failure", "error"];

/** The first required check that failed on the head commit, or null (revision v0.32 F1). Only the read while auto-merge is on uses
 *  it; checksPass() of a dangerous pull request does not change. A required name can be met by a check run or by a commit status,
 *  and both count:
 *  - a check run: the latest run of the name (the highest id; with no id, the last in the list) is complete, and its conclusion is
 *    not in CHECK_PASS. A run that is not complete, or that has no conclusion yet, keeps the wait.
 *  - a commit status: the latest status of the name (the code host's combined status gives one for each name) has a state in
 *    STATUS_FAILED.
 *  Gives {name, by: "check_run" | "status", result}. */
export function failedRequiredCheck(required, runs, statuses) {
  for (const name of Array.isArray(required) ? required : []) {
    let latest = null;
    for (const c of Array.isArray(runs) ? runs : []) {
      if (!c || c.name !== name) continue;
      if (!latest || !(Number(latest.id) > Number(c.id))) latest = c;
    }
    if (latest && (latest.status ?? "completed") === "completed" && latest.conclusion != null && !CHECK_PASS.includes(latest.conclusion)) {
      return { name, by: "check_run", result: String(latest.conclusion) };
    }
    const s = (Array.isArray(statuses) ? statuses : []).find((x) => x && x.context === name);
    if (s && STATUS_FAILED.includes(s.state)) return { name, by: "status", result: s.state };
  }
  return null;
}

/** One step of the merge rule for an open pull request. `head` is the head commit that `cond` judged, and `base` is the work
 *  item's base branch. `mayWrite()` reads the stop switch through the API: null when the runner may write, else the refusal
 *  code. `raised()` gives the requests that the runner's agent account raised (GET /api/v1/requests). `review(head)` runs the
 *  review session of the head commit and posts its comment, once for each head: it gives {refusal} when the runner may not
 *  write or the session was stopped at a cap, {failed} when the session gave no result, else {}. `update()` merges the moved base
 *  tip into the branch and pushes it (R5): it gives the step. `checkOffFor` is the head commit for which the runner turned
 *  auto-merge off for a failed required check and the read-back still showed it on (not_pushed with `check`), else null.
 *  Gives {step, ...}; step is a key of MERGE_STEPS. */
export async function mergeStep({ host, repo, pr, cond, head, base, agentAccount, mayWrite, raised, review, update, checkOffFor = null }) {
  const p = await host.pullRequest(repo, pr);
  if (p.merged) return { step: "merged", head: p.head };
  if (p.state !== "open") return { step: "closed", head: p.head };
  if (p.base !== base) return { step: "base_changed", head: p.head };
  // the verdict is of the judged head only: when the head moved, the runner writes nothing until it judges the new head
  if (p.head !== head) return { step: "head_moved", head: p.head };
  if (!cond.mergeRule) return { step: "open_only", head: p.head };
  // the base moved (R5): a review evidence run is stale when the base commit that it used is not the base tip. When the code host
  // does not name that commit, the run is stale when it started before the tip's commit time. The runner reruns no check: it
  // updates its branch (update() turns auto-merge off and reads it back before the push), and that push starts new runs.
  const baseMoved = async () => {
    const [runs, tip] = await Promise.all([host.reviewRuns(repo, p.head), host.branchTip(repo, p.base)]);
    return runs.some((r) => (r.base_sha ? r.base_sha !== tip.sha : !(r.started_at >= tip.at)));
  };
  const updated = async () => {
    const refusal = await mayWrite();
    if (refusal) return { step: "may_not_write", head: p.head, refusal };
    return { ...(await update()), head: p.head };
  };
  /** The step required_check_failed for a failed required check: the progress names the check and what the runner did first.
   *  For a dangerous pull request (`dangerous` true), the runner withdraws its pending dangerous_merge request before the report
   *  (advance in runner.mjs). */
  const checkFailed = (failed, dangerous = false) => ({ step: "required_check_failed", head: p.head, check: failed.name, dangerous,
    why: `${dangerous ? CHECK_FAILED_DANGEROUS_TEXT : CHECK_FAILED_AUTO_MERGE_TEXT} The required check ${failed.name} failed: its latest ${failed.by === "status" ? "commit status" : "check run"} gives ${failed.result}.` });
  // the review of the head commit (R2): a session for each head, dangerous or not; only the runner's own comment counts
  let rv = latestReview(await host.issueComments(repo, pr), cond.login);
  if (!cond.dangerous && autoMergeOn(p)) {
    // auto-merge is on: it stays on only for a head with a clean review (review M-1 of f784dd515). For another head (for example
    // one that another account pushed), the runner turns auto-merge off, reads it back and goes on to the review step.
    if (zeroFindings(rv, p.head)) {
      // a required check failed (revision v0.32 F1): the runner turns auto-merge off, reads it back and stops the item, also when
      // the base moved. When the read-back shows auto-merge still on, it gives not_pushed and tries again at its next tick.
      const failed = failedRequiredCheck(cond.required, await host.checks(repo, p.head), await host.statuses(repo, p.head));
      if (!failed) return (await baseMoved()) ? updated() : { step: "auto_merge_on", head: p.head };
      const refusal = await mayWrite();
      if (refusal) return { step: "may_not_write", head: p.head, refusal };
      await host.disableAutoMerge(repo, pr);
      if (autoMergeOn(await host.pullRequest(repo, pr))) {
        return { step: "not_pushed", head: p.head, check: failed.name, why: "Auto-merge is still on after the runner turned it off for a failed required check." };
      }
      return checkFailed(failed);
    }
    // the read of the stop switch and of the hold before this write (review M-1 of 3497512ef)
    const refusal = await mayWrite();
    if (refusal) return { step: "may_not_write", head: p.head, refusal };
    await host.disableAutoMerge(repo, pr);
    // the read-back still shows auto-merge on (state audit L-5 of 598bb4c6f): a coded step, and the next tick tries again
    if (autoMergeOn(await host.pullRequest(repo, pr))) {
      return { step: "not_pushed", head: p.head, why: `Auto-merge of the pull request ${pr} is still on after the runner turned it off for a head with no clean review.` };
    }
  } else if (!cond.dangerous && checkOffFor === p.head) {
    // auto-merge is off now, after a read-back that still showed it on (review L-1 of 9070ea28d): the runner reads the checks
    // again. When the failure stays, it stops the item and does not turn auto-merge on again.
    const failed = failedRequiredCheck(cond.required, await host.checks(repo, p.head), await host.statuses(repo, p.head));
    if (failed) return checkFailed(failed);
  }
  if (!rv || rv.head !== p.head) {
    const out = await review(p.head);
    if (out.refusal) return { step: "may_not_write", head: p.head, refusal: out.refusal };
    if (out.failed) return { step: "review_failed", head: p.head, why: out.failed };
    rv = latestReview(await host.issueComments(repo, pr), cond.login);
  }
  if (!rv || rv.head !== p.head) return { step: "waiting_review", head: p.head };
  if (!zeroFindings(rv, p.head)) return { step: "review_findings", head: p.head, review: rv };
  if (!cond.dangerous) {
    const records = (await host.checks(repo, p.head)).filter((c) => c.name === RECORDS_CHECK);
    if (!records.length || records.some((c) => c.status && c.status !== "completed")) return { step: "waiting_checks", head: p.head };
    if (!records.every((c) => c.conclusion === "success")) return { step: "records_failed", head: p.head };
    if (await baseMoved()) return updated();
    const refusal = await mayWrite();
    if (refusal) return { step: "may_not_write", head: p.head, refusal };
    await host.enableAutoMerge(repo, pr, p.head);
    return { step: "auto_merge_on", head: p.head };
  }
  // a dangerous pull request: the clean review does not replace S's grant or the approval (REQ-MERGE-03, REQ-RUN-01)
  // A failed required check stops the item before and after the grant and the approval (revision v0.34 G1, DEC-537). The runner
  // makes no auto-merge call: a dangerous pull request has no auto-merge.
  const reviews = await host.reviews(repo, pr);
  const approval = { approvers: cond.approvers, author: p.author, head: p.head };
  const failed = failedDangerousCheck(cond.required, await host.checks(repo, p.head), await host.statuses(repo, p.head), approvalAt(reviews, approval));
  if (failed) return checkFailed(failed, true);
  if (!grantCovers(await raised(), { agentAccount, repo, pr, head: p.head })) return { step: "waiting_grant", head: p.head };
  if (!approvalCovers(reviews, approval)) {
    return { step: "waiting_approval", head: p.head };
  }
  if (!checksPass(cond.required, await host.checks(repo, p.head))) return { step: "waiting_checks", head: p.head };
  if (await baseMoved()) return updated();
  const refusal = await mayWrite();
  if (refusal) return { step: "may_not_write", head: p.head, refusal };
  await host.merge(repo, pr, p.head);
  return { step: "merged", head: p.head };
}
