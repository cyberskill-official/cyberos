// The runner's code host on GitHub (T-RUN01-03; spec REQ-RUN-01, REQ-RUN-02, REQ-RUN-08; ADR-019 point 5; plan section 31 items 7
// and 8). This file is in the dangerous set (sdd/tools/governed_paths.py RUNNER_GRANT_FILES): its approval read-back, its check
// read-back and its merge are part of the runner's grant check.
//
// It calls the REST API (and GraphQL for auto-merge, which REST does not have) with the runner's own token (REQ-RUN-02: Contents
// write and Pull requests write, no administration right; revision v0.31 R6: also Metadata read, Checks read, Actions read and
// Commit statuses read; no Actions write, so it has no rerun call, R5). Each call goes under the API's base address only and follows
// no redirect. The runner reads and writes the issue comments of its pull requests with Pull requests write (R2).
// The runner never prints the token. The tests use a test double with the same methods (tests/cli/cyberos_runner.test.ts).
// Standard library only. Security-sensitive (key handling and access rules): reviewed at high effort.
import { REVIEW_RUN } from "./runner_merge.mjs";

const REPO_RE = /^[A-Za-z0-9_.-]{1,100}\/[A-Za-z0-9_.-]{1,100}$/;
const CALL_TIMEOUT_MS = 60 * 1000;
/** A branch name in a path: each segment encoded, the slashes kept. */
const refPath = (b) => String(b).split("/").map(encodeURIComponent).join("/");

/** A refusal of the code host: its first line names a code. `transient` is true when the same call can pass later: an answer
 *  429, or an answer 403 of a rate limit. */
export class CodeHostError extends Error {
  /** @param {string} code @param {string} message @param {number} [status] @param {boolean} [transient] */
  constructor(code, message, status, transient = false) {
    super(`[codehost:${code}] ${message}`); this.code = code; this.status = status; this.transient = transient;
  }
}

/** True for an answer of a rate limit: 429, or 403 with x-ratelimit-remaining 0 or a message that names a rate limit. */
export const rateLimited = (status, remaining, message) => status === 429
  || (status === 403 && (remaining === "0" || /rate limit/i.test(String(message ?? ""))));

/** The code host on GitHub. `token` is the runner's code-host token. `api` is the REST base address: https://api.github.com, or
 *  https://<host>/api/v3 on GitHub Enterprise Server. githubHost keeps the path of `api`. GraphQL is at /graphql of api.github.com, and at
 *  /api/graphql on GitHub Enterprise Server. */
export function githubHost({ token, api = "https://api.github.com", web = "https://github.com", fetchImpl = globalThis.fetch, timeoutMs = CALL_TIMEOUT_MS }) {
  if (typeof token !== "string" || token.length < 20) throw new CodeHostError("no_token", "The runner has no code-host token.");
  const apiUrl = new URL(api);
  if (apiUrl.protocol !== "https:" || apiUrl.search || apiUrl.hash) throw new CodeHostError("bad_api", "The code host's API address must be https, with no query.");
  const origin = apiUrl.origin;
  const base = origin + apiUrl.pathname.replace(/\/+$/, "");   // the REST base, with no slash at its end
  const graphql = apiUrl.pathname.replace(/\/+$/, "").endsWith("/api/v3") ? `${base.slice(0, -"/v3".length)}/graphql` : `${base}/graphql`;
  /** True when `u` is under the REST base or is the GraphQL address. */
  const allowed = (u) => u.origin === origin && (u.href === graphql || u.href.startsWith(`${base}/`));
  const webOrigin = new URL(web);
  const repoPath = (repo) => {
    // a dot segment would change the path of the request (/repos/../x), so repoPath refuses it too
    if (!REPO_RE.test(repo) || repo.split("/").some((x) => x === "." || x === "..")) {
      throw new CodeHostError("bad_repository", `"${repo}" is not a repository name of the form owner/name.`);
    }
    return `/repos/${repo.split("/").map(encodeURIComponent).join("/")}`;
  };
  /** One call. `path` starts with "/" and is under the REST base, or it is a full address that `allowed` accepts. */
  const call = async (method, path, body) => {
    const url = new URL(/^https:/.test(path) ? path : `${base}${path}`);
    if (!allowed(url) || url.pathname.split("/").some((x) => x === "..")) throw new CodeHostError("bad_path", "The path is not on the code host's API.");
    const r = await fetchImpl(url.toString(), { method, redirect: "error", signal: globalThis.AbortSignal.timeout(timeoutMs),
      headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28",
        ...(body === undefined ? {} : { "content-type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) {
      throw new CodeHostError("refused", `${method} ${url.pathname} answered HTTP ${r.status}${data?.message ? `: ${data.message}` : ""}`, r.status,
        rateLimited(r.status, r.headers.get("x-ratelimit-remaining"), data?.message));
    }
    return { data, link: r.headers.get("link") };
  };
  /** Throws for a page that is not a list, so a caller that reads a list fails closed. */
  const listOnly = (d) => { if (!Array.isArray(d)) throw new CodeHostError("unreadable", "The code host's answer is not a list."); return d; };
  /** The most pages that the runner reads of one list. */
  const PAGES_MAX = 50;
  /** Every page of a list: the Link header's next page, under the REST base only. `pick` takes the items from one page. A next
   *  link that leaves the REST base, or a next link after PAGES_MAX pages, throws: the runner does not use a part of a list. */
  const pages = async (path, pick = (d) => d) => {
    const items = [];
    let next = path;
    for (let n = 0; next; n++) {
      if (n >= PAGES_MAX) throw new CodeHostError("unreadable", `The list ${path} has more than ${PAGES_MAX} pages.`);
      const { data, link } = await call("GET", next);
      items.push(...(pick(data) ?? []));
      const m = /<([^>]+)>;\s*rel="next"/.exec(link ?? "");
      if (m && !allowed(new URL(m[1]))) throw new CodeHostError("unreadable", `The next page of ${path} is not under the API's base address.`);
      next = m ? new URL(m[1]).href : null;
    }
    return items;
  };
  const prOf = (d) => ({ number: d.number, head: d.head?.sha, headRef: d.head?.ref, base: d.base?.ref, author: d.user?.login ?? "",
    state: d.state, merged: !!d.merged, autoMerge: d.auto_merge != null, autoMergeBy: d.auto_merge?.enabled_by?.login ?? null, url: d.html_url, nodeId: d.node_id });
  return {
    /** The login of the token's account. */
    async login() { return (await call("GET", "/user")).data?.login ?? ""; },
    /** The names of the status checks that the rules of the branch require. The rules are the rulesets and the branch rules. */
    async requiredChecks(repo, branch) {
      const rules = await pages(`${repoPath(repo)}/rules/branches/${refPath(branch)}?per_page=100`);
      return rules.filter((r) => r?.type === "required_status_checks")
        .flatMap((r) => (r.parameters?.required_status_checks ?? []).map((c) => c.context)).filter((c) => typeof c === "string");
    },
    /** Where the runner pushes: the repository's address over HTTPS, and the host that the credential helper answers for. */
    remote(repo) { repoPath(repo); return { url: `${webOrigin.origin}/${repo}.git`, host: webOrigin.host }; },
    async findPullRequest(repo, branch) {
      const owner = repo.split("/")[0];
      const list = (await call("GET", `${repoPath(repo)}/pulls?state=open&head=${encodeURIComponent(`${owner}:${branch}`)}&per_page=10`)).data ?? [];
      return list.length ? list[0].number : null;
    },
    async openPullRequest(repo, { branch, base, title, body }) {
      return (await call("POST", `${repoPath(repo)}/pulls`, { title, head: branch, base, body })).data.number;
    },
    async pullRequest(repo, n) { return prOf((await call("GET", `${repoPath(repo)}/pulls/${Number(n)}`)).data); },
    /** The issue comments of a pull request, oldest first, every page (R2): who wrote each, its body, and when it was made and
     *  changed. */
    async issueComments(repo, n) {
      const list = await pages(`${repoPath(repo)}/issues/${Number(n)}/comments?per_page=100`, listOnly);
      return list.map((c) => ({ id: c.id, login: c.user?.login ?? "", body: typeof c.body === "string" ? c.body : "", created_at: c.created_at ?? null,
        updated_at: c.updated_at ?? null }));
    },
    /** A new issue comment on a pull request (R2: the result of the review session). */
    async postComment(repo, n, body) { await call("POST", `${repoPath(repo)}/issues/${Number(n)}/comments`, { body }); },
    async reviews(repo, n) {
      const list = await pages(`${repoPath(repo)}/pulls/${Number(n)}/reviews?per_page=100`);
      return list.map((r) => ({ login: r.user?.login ?? "", state: r.state, commit: r.commit_id, at: r.submitted_at }));
    },
    async checks(repo, sha) {
      const list = await pages(`${repoPath(repo)}/commits/${encodeURIComponent(sha)}/check-runs?per_page=100`, (d) => d?.check_runs);
      return list.map((c) => ({ id: c.id, name: c.name, status: c.status, conclusion: c.conclusion, started_at: c.started_at ?? null }));
    },
    /** The commit statuses of a commit, every page (revision v0.32 F1): the combined status, which gives the latest status of each
     *  name (context). A page that has no list of statuses throws, so the caller fails closed. */
    async statuses(repo, sha) {
      const list = await pages(`${repoPath(repo)}/commits/${encodeURIComponent(sha)}/status?per_page=100`, (d) => listOnly(d?.statuses));
      return list.map((x) => ({ context: x?.context, state: x?.state, at: x?.created_at ?? null }));
    },
    async enableAutoMerge(repo, n, head) {
      const p = await this.pullRequest(repo, n);
      if (p.head !== head) throw new CodeHostError("head_moved", "The head commit moved; auto-merge stays off.");
      const q = "mutation($id: ID!, $oid: GitObjectID!) { enablePullRequestAutoMerge(input: {pullRequestId: $id, mergeMethod: MERGE, expectedHeadOid: $oid}) { clientMutationId } }";
      const { data } = await call("POST", graphql, { query: q, variables: { id: p.nodeId, oid: head } });
      if (data?.errors?.length) throw new CodeHostError("refused", `auto-merge: ${data.errors[0].message}`);
    },
    /** Turns auto-merge off (R5: before the push of a merge commit of a moved base). The caller reads the state back. */
    async disableAutoMerge(repo, n) {
      const p = await this.pullRequest(repo, n);
      const q = "mutation($id: ID!) { disablePullRequestAutoMerge(input: {pullRequestId: $id}) { clientMutationId } }";
      const { data } = await call("POST", graphql, { query: q, variables: { id: p.nodeId } });
      if (data?.errors?.length) throw new CodeHostError("refused", `auto-merge: ${data.errors[0].message}`);
    },
    /** A merge commit, and only of the head commit that the runner judged (the sha guard). */
    async merge(repo, n, head) { await call("PUT", `${repoPath(repo)}/pulls/${Number(n)}/merge`, { merge_method: "merge", sha: head }); },
    /** Each pull-request run named "review evidence" of the head commit, found by head_sha and name (AGENTS.md), with the base
     *  commit that it used when the code host names it. */
    async reviewRuns(repo, head) {
      const list = await pages(`${repoPath(repo)}/actions/runs?head_sha=${encodeURIComponent(head)}&event=pull_request&per_page=100`, (d) => d?.workflow_runs);
      return list.filter((r) => r.name === REVIEW_RUN).map((r) => ({ id: r.id, started_at: r.run_started_at ?? r.created_at,
        base_sha: typeof r.pull_requests?.[0]?.base?.sha === "string" ? r.pull_requests[0].base.sha : null }));
    },
    async branchTip(repo, branch) {
      const d = (await call("GET", `${repoPath(repo)}/commits/${refPath(branch)}`)).data;
      return { sha: d.sha, at: d.commit?.committer?.date ?? "" };
    },
    /** Each repository that the token can list, with its default branch (R4: the start check of [roles] god). */
    async listRepositories() {
      const list = await pages("/user/repos?per_page=100", listOnly);
      return list.filter((r) => typeof r?.full_name === "string").map((r) => ({ repo: r.full_name, defaultBranch: r.default_branch ?? null }));
    },
    /** One repository and its default branch. */
    async repository(repo) {
      const d = (await call("GET", repoPath(repo))).data;
      return { repo: d?.full_name ?? repo, defaultBranch: d?.default_branch ?? null };
    },
    /** The text of a file at a branch (the contents API): null when the file does not exist (404). Another failure, a file that is
     *  not a file or a file that the API does not give in base64 throws, so the caller fails closed. */
    async fileAt(repo, ref, path) {
      let d;
      try { d = (await call("GET", `${repoPath(repo)}/contents/${refPath(path)}?ref=${encodeURIComponent(ref)}`)).data; }
      catch (e) { if (e instanceof CodeHostError && e.status === 404) return null; throw e; }
      if (!d || d.type !== "file" || d.encoding !== "base64" || typeof d.content !== "string") {
        throw new CodeHostError("unreadable", `${path} of ${repo} at ${ref} is not a file that the API gives`);
      }
      return Buffer.from(d.content, "base64").toString("utf8");
    },
  };
}
