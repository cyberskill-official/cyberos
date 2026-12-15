// Types for cli/runner_merge.mjs (T-RUN01-03), so TypeScript tests can import it.
export type RunResult = { code: number; stdout: string; stderr: string };
export type Run = (cmd: string, args: string[], o?: { cwd?: string; env?: Record<string, string | undefined> }) => Promise<RunResult>;
export type PullRequest = { number: number; head: string; headRef?: string; base: string; author: string; state: string; merged: boolean;
  autoMerge: boolean; url?: string | null; nodeId?: string };
export type Findings = { head: string; high: number; medium: number; low: number } | "form_open" | null;
export type Review = { login: string; state: string; commit: string; at?: string };
export type CheckRun = { name: string; status?: string; conclusion: string | null };
export type CodeHost = {
  login(): Promise<string>;
  requiredChecks(repo: string, branch: string): Promise<string[]>;
  remote(repo: string): { url: string; host: string };
  findPullRequest(repo: string, branch: string): Promise<number | null>;
  openPullRequest(repo: string, o: { branch: string; base: string; title: string; body: string }): Promise<number>;
  pullRequest(repo: string, n: number): Promise<PullRequest>;
  reviewFindings(repo: string, n: number, head: string): Promise<Findings>;
  reviews(repo: string, n: number): Promise<Review[]>;
  checks(repo: string, sha: string): Promise<CheckRun[]>;
  enableAutoMerge(repo: string, n: number, head: string): Promise<void>;
  merge(repo: string, n: number, head: string): Promise<void>;
  reviewRuns(repo: string, head: string): Promise<{ id: number; started_at: string; base_sha?: string | null }[]>;
  rerun(repo: string, id: number): Promise<void>;
  branchTip(repo: string, branch: string): Promise<{ sha: string; at: string }>;
};
export type MergeStep = "working" | "failed" | "restarted" | "no_repository" | "not_started" | "agent_stopped" | "agent_failed" | "no_change"
  | "pr_closed" | "deliver_failed" | "not_pushed" | "waiting_on_request" | "open_only" | "merged" | "closed" | "auto_merge_on" | "waiting_review"
  | "review_form_open" | "head_moved" | "base_changed" | "records_failed" | "waiting_grant" | "waiting_approval" | "waiting_checks"
  | "rerun" | "stopped";
export const GATE_CHECK: "gate";
export const REVIEW_CHECK: "review-evidence";
export const REVIEW_RUN: "review evidence";
export const RECORDS_CHECK: "records";
export const TOOLS_DIRS: string[];
export const MERGE_STEPS: Record<MergeStep, { done: boolean; waits: boolean; text: string }>;
export const execFile: Run;
export const GIT_SAFE_ENV: Record<string, string>;
export const GIT_SAFE_ARGS: string[];
export function gitEnv(env?: Record<string, string | undefined>): Record<string, string | undefined>;
export function gitSafe(run: Run, cwd: string, args: string[], env?: Record<string, string | undefined>): Promise<RunResult>;
export type KitJudge = { available: boolean; agentAccount: string | null; approvers: string[] | null; dangerous: boolean; dangers: [string, string][]; why: string | null };
export function kitJudge(o: { store: string; baseSha: string; head: string; run?: Run; python?: string; env?: Record<string, string | undefined> }): Promise<KitJudge>;
export type Conditions = { login: string; agentAccount: string | null; approvers: string[] | null; required: string[]; loginIsAgent: boolean;
  rulesetRequires: boolean; kitFunction: boolean; dangerous: boolean; dangers: [string, string][]; why: string | null; mergeRule: boolean };
export function mergeConditions(o: { host: CodeHost; repo: string; baseBranch: string; store: string; baseSha: string; head: string; run?: Run; python?: string;
  env?: Record<string, string | undefined> }): Promise<Conditions>;
export function zeroFindings(review: Findings, head: string): boolean;
export type RaisedRequest = { kind: string; state: string; raised_by: string; subject: Record<string, unknown> };
export function grantCovers(requests: RaisedRequest[], o: { agentAccount: string | null; repo: string; pr: number; head: string }): boolean;
export function approvalCovers(reviews: Review[], o: { approvers: string[] | null; author: string; head: string }): boolean;
export function checksPass(required: string[], runs: CheckRun[]): boolean;
export function mergeStep(o: { host: CodeHost; repo: string; pr: number; cond: Conditions; head: string; base: string; agentAccount: string | null;
  mayWrite: () => Promise<string | null>; raised: () => Promise<RaisedRequest[]> }): Promise<{ step: MergeStep; head: string; refusal?: string; reran?: number[] }>;
