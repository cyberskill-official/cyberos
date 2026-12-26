// Types for cli/runner_merge.mjs (T-RUN01-03), so TypeScript tests can import it.
export type RunResult = { code: number; stdout: string; stderr: string };
export type Run = (cmd: string, args: string[], o?: { cwd?: string; env?: Record<string, string | undefined>; input?: string; timeoutMs?: number;
  onStdout?: (chunk: Buffer) => boolean | void }) => Promise<RunResult>;
export type PullRequest = { number: number; head: string; headRef?: string; base: string; author: string; state: string; merged: boolean; autoMergeBy?: string | null;
  autoMerge: boolean; url?: string | null; nodeId?: string };
export type Findings = { head: string; high: number; medium: number; low: number } | null;
export type IssueComment = { id?: number; login: string; body: string; created_at: string | null; updated_at: string | null };
export type Review = { login: string; state: string; commit: string; at?: string };
export type CheckRun = { id?: number; name: string; status?: string; conclusion: string | null; started_at?: string | null };
export type CommitStatus = { context: string; state: string };
export type CodeHost = {
  login(): Promise<string>;
  requiredChecks(repo: string, branch: string): Promise<string[]>;
  remote(repo: string): { url: string; host: string };
  findPullRequest(repo: string, branch: string): Promise<number | null>;
  openPullRequest(repo: string, o: { branch: string; base: string; title: string; body: string }): Promise<number>;
  pullRequest(repo: string, n: number): Promise<PullRequest>;
  issueComments(repo: string, n: number): Promise<IssueComment[]>;
  postComment(repo: string, n: number, body: string): Promise<void>;
  disableAutoMerge(repo: string, n: number): Promise<void>;
  reviews(repo: string, n: number): Promise<Review[]>;
  checks(repo: string, sha: string): Promise<CheckRun[]>;
  statuses(repo: string, sha: string): Promise<CommitStatus[]>;
  enableAutoMerge(repo: string, n: number, head: string): Promise<void>;
  merge(repo: string, n: number, head: string): Promise<void>;
  reviewRuns(repo: string, head: string): Promise<{ id: number; started_at: string; base_sha?: string | null }[]>;
  branchTip(repo: string, branch: string): Promise<{ sha: string; at: string }>;
  listRepositories(): Promise<{ repo: string; defaultBranch: string | null }[]>;
  repository(repo: string): Promise<{ repo: string; defaultBranch: string | null }>;
  fileAt(repo: string, ref: string, path: string): Promise<string | null>;
};
export type MergeStep = "working" | "failed" | "restarted" | "no_repository" | "not_started" | "agent_stopped" | "agent_failed" | "no_change"
  | "pr_closed" | "deliver_failed" | "not_pushed" | "waiting_on_request" | "open_only" | "merged" | "closed" | "auto_merge_on" | "required_check_failed" | "waiting_review"
  | "evidence_other_project" | "runner_login_holds_god" | "review_findings" | "review_failed" | "head_moved" | "base_changed" | "records_failed"
  | "waiting_grant" | "waiting_approval" | "waiting_checks" | "base_updated" | "base_conflict" | "may_not_write" | "base_update_failed" | "worktree_replaced"
  | "runner_not_isolated" | "spending_request_pending" | "spending_request_declined" | "budget_reached_no_request" | "spending_request_raised"
  | "no_credential" | "no_token" | "bad_config" | "no_login" | "no_runner" | "unreadable" | "git_failed" | "bad_work_item" | "agent_not_started"
  | "agent_not_ended" | "spend_unreadable" | "item_not_held" | "item_unreadable" | "agent_request_granted" | "agent_request_declined"
  | "agent_request_closed" | "auto_merge_off_at_stop" | "auto_merge_still_on" | "agent_request_unknown" | "pull_request_ended_at_stop"
  | "request_unreadable" | "step_failed" | "auto_merge_off_at_request_end" | "run_failed";
export function autoMergeOn(p: { merged?: boolean; state?: string; autoMerge?: boolean } | null | undefined): boolean;
export const REQUEST_STATE: { pending: "pending"; granted: "granted"; declined: "declined"; withdrawn: "withdrawn"; stale: "stale" };
export const REQUEST_NOT_APPROVABLE_NOW: "agent:request_not_approvable_now";
export const GATE_CHECK: "gate";
export const REVIEW_CHECK: "review-evidence";
export const REVIEW_RUN: "review evidence";
export const RECORDS_CHECK: "records";
export const TOOLS_DIRS: string[];
export const MERGE_STEPS: Record<MergeStep, { done: boolean; waits: boolean; text: string; via?: "report" | "phase" | "exit" | "log"; stops?: boolean;
  extra?: "error" | "refusal" | "repository" }>;
export const execFile: Run;
export const GIT_SAFE_ENV: Record<string, string>;
export const GIT_SAFE_ARGS: string[];
export function gitEnv(env?: Record<string, string | undefined>): Record<string, string | undefined>;
export function gitSafe(run: Run, cwd: string, args: string[], env?: Record<string, string | undefined>,
  o?: { input?: string; timeoutMs?: number; onStdout?: (chunk: Buffer) => boolean | void }): Promise<RunResult>;
export type KitJudge = { available: boolean; agentAccount: string | null; approvers: string[] | null; dangerous: boolean; dangers: [string, string][]; why: string | null };
export function kitJudge(o: { store: string; baseSha: string; head: string; run?: Run; python?: string; env?: Record<string, string | undefined> }): Promise<KitJudge>;
export type Conditions = { login: string; agentAccount: string | null; approvers: string[] | null; required: string[]; loginIsAgent: boolean;
  rulesetRequires: boolean; kitFunction: boolean; dangerous: boolean; dangers: [string, string][]; why: string | null; mergeRule: boolean };
export function mergeConditions(o: { host: CodeHost; repo: string; baseBranch: string; store: string; baseSha: string; head: string; run?: Run; python?: string;
  env?: Record<string, string | undefined> }): Promise<Conditions>;
export const REVIEW_LINE_RE: RegExp;
export function sameLogin(a: unknown, b: unknown): boolean;
export function reviewLine(head: string, c: { high: number; medium: number; low: number }): string;
export function latestReview(comments: IssueComment[], login: string): Findings;
export function zeroFindings(review: Findings, head: string): boolean;
export type RaisedRequest = { kind: string; state: string; raised_by: string; subject: Record<string, unknown> };
export function grantCovers(requests: RaisedRequest[], o: { agentAccount: string | null; repo: string; pr: number; head: string }): boolean;
export function approvalCovers(reviews: Review[], o: { approvers: string[] | null; author: string; head: string }): boolean;
export function checksPass(required: string[], runs: CheckRun[]): boolean;
export const CHECK_PASS: string[];
export const STATUS_FAILED: string[];
export function failedRequiredCheck(required: string[], runs: CheckRun[], statuses: CommitStatus[]): { name: string; by: "check_run" | "status"; result: string } | null;
export function failedDangerousCheck(required: string[], runs: CheckRun[], statuses: CommitStatus[], approvedAt: string | null): { name: string; by: "check_run" | "status"; result: string } | null;
export function approvalAt(reviews: Review[], o: { approvers: string[] | null; author: string; head: string }): string | null;
export const CHECK_FAILED_AUTO_MERGE_TEXT: string;
export const CHECK_FAILED_DANGEROUS_TEXT: string;
export function mergeStep(o: { host: CodeHost; repo: string; pr: number; cond: Conditions; head: string; base: string; agentAccount: string | null;
  mayWrite: () => Promise<string | null>; raised: () => Promise<RaisedRequest[]>;
  review: (head: string) => Promise<{ refusal?: string; failed?: string }>; update: () => Promise<{ step: MergeStep; refusal?: string }>;
  checkOffFor?: string | null }): Promise<{ step: MergeStep; head: string; refusal?: string; why?: string; review?: Findings; check?: string; dangerous?: boolean }>;
