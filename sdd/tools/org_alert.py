#!/usr/bin/env python3
"""The alert to Stephen (plan §31 "A GOD holder acting as Stephen" item 3; T-MERGE01-20; Q24 A, DEC-503).

A scheduled workflow, .github/workflows/org-alert.yml, runs this tool. The tool reads the organization's rulesets, its
owners, its members and its repositories with their visibility. It compares this read with the last read and opens one
issue for each change. Each issue names the accounts of --notify (Stephen). The tool does not use the organization audit
log API, because that API needs GitHub Enterprise Cloud.

The rulesets are the organization rulesets and the own rulesets of each repository of the organization (for example
29248426 of the `.github` repository), because Q24 and Q27 count on this alert to show a change of each of them. The tool
reads all of them through the repositories (`includes_parents=true`), and it reads each ruleset one time. The list
`orgs/ORG/rulesets` needs a token that can write the rulesets, and this alert has no such token.

Only while the repository of the alert is private (revision v0.43, DEC-577). The issues and the last read name members
and private repositories, so a public repository must not hold them. The first call of a run reads the fields `private`
and `visibility` of --repo from the API, never from the event payload. When they say public, the run writes one log
line and ends with exit code 0: it reads, writes and uploads nothing. When the read fails, a field is missing or a
value is not known, the run ends with exit code 1 and opens no issue. A run can take minutes, so the tool reads the two
fields again before each issue, each comment and the end. When the repository is not private then, the run stops with
exit code 1, and Stephen deletes or moves what it opened. It cannot see a change in the moment between a check and the
write after it. A good run writes `read=true` to GITHUB_OUTPUT, and the workflow uploads the last read only then.

The log. Its lines become public too if the repository becomes public again. So a log line names no other repository, no
member and no ruleset: it gives the code of an issue and its number. The issue holds the names and the full reason.

Two tokens. ORG_ALERT_READ_TOKEN is the read-only token that Stephen makes and keeps as a secret: the organization read
uses it and nothing else. It is a fine-grained token with the repository access "All repositories" and two permissions:
organization "Members" read, repository "Metadata" read. The pages of GitHub's REST API documentation that say so:
  - "REST API endpoints for rules" (repositories): the rulesets of a repository and one ruleset, "Metadata" read;
  - "REST API endpoints for repositories": the repositories of an organization, "Metadata" read;
  - "REST API endpoints for organization members": the members and one membership, "Members" read.
GH_TOKEN is the workflow's own token: the tool uses it to find the last read and to open the issues in this repository.

What a read-only token does not see in the rulesets:
  - GitHub gives `bypass_actors` only to a token that can write the ruleset ("Get a repository ruleset", the note). The
    state then says "not visible with this token", which is not an empty list. When the list is there, the tool compares it.
  - So the tool also compares the time of the last change (`updated_at`). When it is new and no visible field is, the tool
    opens a "ruleset-hidden-change" issue. GitHub's documents do not say that a change of the bypass list alone sets a new
    time: Stephen tests it before the grant.
  - A person who can only read sees the active rulesets ("About rulesets"). A ruleset that is not active may not be in the
    read. A ruleset that applies to no repository that the token reads is not in it. When a ruleset leaves the read, the tool
    opens an issue.
  - The `conditions` of an organization ruleset may not say which repositories it covers. So the state keeps the repositories
    that show each ruleset, and the tool compares them. It uses only the repositories that are in both reads: a repository that
    is new or gone has its own issue.

The last read. Each good run writes its read to OUT/last-read.json, and the workflow keeps that file as the artifact
ARTIFACT of the run. The next run uses the newest artifact of that name whose run is a successful run of this workflow
file, on the default branch, started by a schedule or by hand. It ignores an artifact of any other run.

Fail closed. After the first check, a failed read, a bad answer or a failed write of an issue fails the run. The run then
opens a "read-failed" issue, ends with exit code 1 and writes no last read. When a read-failed issue that BOT opened is
open, the run adds a comment to it and opens no second one. The next run compares with the earlier good read, so it
finds every change again. The issues and the log never show a token: the tool replaces each token value with "[token]".

A read token that sees too little. GitHub can give such a token a shorter list with no error. The run fails when one of
these three is not true, which finds a part of the cases:
  - the read has an owner;
  - the membership of the first owner shows the role "admin", which only the Members read permission lets the token read;
  - the read shows --repo as private.
No check can prove that the token reads each repository. So give the token the repository access "All repositories".

The first read. With no earlier read (the first run, or an expired artifact), the run opens one "first-read" issue. The
issue names each owner, member, repository and ruleset, and this read becomes the last read. Stephen checks that no name
is missing: the alert cannot see a change of something that is not in this list.

Duplicates, never silence. A good run opens one issue for each change that it finds, also when an open issue has the
same title and detail: a change can be made, undone and made again, and each time is a new change to report. No open
issue stops an issue, so an issue that a person opens cannot hide a change. A failed run keeps no read, so the next
run can open an issue again for a change that a failed run opened: the alert is sent twice, never zero times.

What it cannot see (Q24 A): it shows the state, not who changed it. It does not see a change that is undone between two
reads. A person who can change the workflow, the artifacts or the secret can stop the alert (residual R-74).

  python3 sdd/tools/org_alert.py --org ORG --repo OWNER/REPO --ref BRANCH --workflow .github/workflows/org-alert.yml \\
      --artifact org-alert-last-read --notify LOGIN --out DIR

Standard library and the gh command only. Exit codes: 0 the read is compared and each issue is open, or the
repository is public; 1 the run failed (a read-failed issue is open when the tool could open it); 2 bad arguments, or
the run is not on the default branch; 130 a signal stopped the run.
"""
import argparse, datetime, io, json, os, re, subprocess, sys, time, zipfile
from pathlib import Path

VERSION = 3   # of the last read; 3: the repositories that show each ruleset
STATE_FILE = "last-read.json"
READ_TOKEN_ENV = "ORG_ALERT_READ_TOKEN"
REPO_TOKEN_ENV = "GH_TOKEN"
EVENTS = ("schedule", "workflow_dispatch")   # the runs whose artifact can be the last read
MAX_ARTIFACT = 10 * 1024 * 1024
MAX_BLOCK = 20000   # characters of one block in an issue
MAX_BODY = 60000    # characters of an issue body; GitHub refuses a body longer than 65536
# The issue codes: each issue title starts "org alert [<code>]". This tuple is the one list of them.
CODES = ("first-read", "read-failed",
         "ruleset-added", "ruleset-removed", "ruleset-changed", "ruleset-hidden-change",
         "owner-added", "owner-removed", "member-added", "member-removed",
         "repository-added", "repository-removed", "repository-visibility")
# The fields of a ruleset that the alert compares one by one. The state also keeps `updated_at` and `repositories` (see "does
# not see" above) and `page`. The other fields (node ids, links, whether the reader can bypass) change with no change of the rule.
RULESET_FIELDS = ("id", "name", "target", "source_type", "source", "enforcement", "conditions", "rules", "bypass_actors")
NOT_VISIBLE = "not visible with this token"   # the bypass list of a ruleset when the answer does not hold it
SOURCES = {"Organization": "org", "Enterprise": "enterprise"}   # the level of a ruleset, as its key in the state names it
BOT = "github-actions[bot]"   # the author of the issues that the workflow token opens
PUBLIC_LINE = "the repository is public: the alert reads nothing"   # the one log line of a public run (T-MERGE01-20)
LOGIN = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})")


class ReadError(Exception):
    """A read, a check of an answer or a write to GitHub failed. The message holds no token. It can hold names, so only an
    issue shows it. `plain` is the text for the log: it holds no name (see "The log" above)."""

    def __init__(self, message, plain="a read, a check of an answer or a write failed"):
        super().__init__(message)
        self.plain = plain


def plain(e):
    """The reason of the error `e` for the log."""
    return e.plain if isinstance(e, ReadError) else f"an error of the type {type(e).__name__}"


def scrub(text, secrets=None):
    """`text` with each token value replaced by "[token]". With no `secrets`, the values of the two token variables."""
    if secrets is None:
        secrets = [os.environ.get(READ_TOKEN_ENV, ""), os.environ.get(REPO_TOKEN_ENV, "")]
    text = str(text)
    for s in secrets:
        if s and len(s) >= 8:
            text = text.replace(s, "[token]")
    return text


class Gh:
    """The GitHub API through `gh api`, with one token. Each error is a ReadError with no token in it."""

    def __init__(self, token, pause=1.0):
        self.token, self.pause = token, pause

    def _run(self, args, data=None):
        env = {k: v for k, v in os.environ.items() if k not in (READ_TOKEN_ENV, REPO_TOKEN_ENV, "GITHUB_TOKEN")}
        env["GH_TOKEN"] = self.token
        try:
            r = subprocess.run(["gh", "api", *args], input=data, capture_output=True, env=env, timeout=120)
        except (OSError, subprocess.SubprocessError) as e:
            raise ReadError(scrub(f"gh api {args[-1] if args else ''}: {e}", [self.token]),
                            f"the command gh did not run or did not end ({type(e).__name__})") from None
        if r.returncode:
            msg = scrub(r.stderr.decode("utf-8", "replace").strip(), [self.token])[-500:]   # first the token, then the cut
            code = re.search(r"\bHTTP (\d{3})\b", msg)
            raise ReadError(scrub(f"gh api {' '.join(a for a in args if not a.startswith('-'))}: {msg}", [self.token]),
                            f"gh api ended with HTTP {code[1]}" if code else "gh api ended with an error")
        return r.stdout

    def get(self, path):
        """The JSON answer of one GET."""
        try:
            return json.loads(self._run([path]))
        except ValueError:
            raise ReadError(f"{path}: the answer is not JSON") from None

    def get_list(self, path, key=None):
        """The items of a list answer, every page. `key` names the list in an object answer (for example "artifacts")."""
        out = self._run(["--paginate", path, "--jq", f".{key}[]" if key else ".[]"])
        try:
            return [json.loads(line) for line in out.decode("utf-8").splitlines() if line.strip()]
        except ValueError:
            raise ReadError(f"{path}: the answer is not JSON") from None

    def get_bytes(self, path):
        return self._run([path])

    def post(self, path, body):
        out = self._run(["-X", "POST", path, "--input", "-"], json.dumps(body).encode("utf-8"))
        time.sleep(self.pause)   # GitHub limits how fast an account can make issues
        try:
            return json.loads(out)
        except ValueError:
            raise ReadError(f"{path}: the answer is not JSON") from None


# --- the read ---------------------------------------------------------------------------------------------------------

def _need(cond, what, plain=None):
    """A ReadError with the message `what` when `cond` is false. Give `plain` when a text with no name can say more in
    the log than the usual one."""
    if not cond:
        raise ReadError(what, plain) if plain else ReadError(what)


def is_public(meta):
    """True when the answer `meta` of repos/OWNER/REPO says public, False when it says private; else a ReadError."""
    private, visibility = (meta.get("private"), meta.get("visibility")) if isinstance(meta, dict) else (None, None)
    if private is True and visibility == "private": return False
    if private is False and visibility == "public": return True
    why = "the answer does not say private or public: a field is missing, or a value of `private` and `visibility` is not known"
    raise ReadError(why, why)


def still_private(api, repo):
    """Nothing when `repo` is private now; a ReadError otherwise. Each write to `repo` comes directly after it."""
    why = "the repository became public during the run, so the run stopped; delete or move the alert issues that are in it"
    _need(not is_public(api.get(f"repos/{repo}")), why, why)


def _logins(items, what):
    _need(isinstance(items, list), f"{what}: the answer is not a list")
    out = []
    for m in items:
        _need(isinstance(m, dict) and isinstance(m.get("login"), str) and m["login"], f"{what}: an item has no login")
        out.append(m["login"])
    return sorted(set(out), key=str.casefold)


def _ruleset(body, where):
    """The kept fields of one ruleset answer. A missing bypass list becomes NOT_VISIBLE, never an empty list. Each other
    missing field is an error."""
    _need(isinstance(body, dict), f"{where}: the answer is not an object")
    for k in ("id", "name", "enforcement", "rules", "updated_at"):
        _need(k in body, f"{where}: the answer has no {k!r}")
    _need(isinstance(body["updated_at"], str) and body["updated_at"], f"{where}: the time of the last change is not a text")
    bypass = body.get("bypass_actors")
    bypass = NOT_VISIBLE if bypass is None else bypass
    _need(isinstance(body["rules"], list) and (bypass == NOT_VISIBLE or isinstance(bypass, list)), f"{where}: bad rules or bypass list")
    page = ((body.get("_links") or {}).get("html") or {}).get("href")
    return {**{k: body[k] for k in RULESET_FIELDS if k in body}, "bypass_actors": bypass, "updated_at": body["updated_at"],
            "page": page if isinstance(page, str) else ""}


def _rulesets(api, org, names):
    """The rulesets that apply to the repositories `names`, by key: "org:<id>" for one of the organization, "<repository>:<id>"
    for an own one. A ruleset of a higher level applies to many repositories: the first of them gives its fields, and
    `repositories` names all of them."""
    out = {}
    for name in sorted(names, key=str.casefold):
        where = f"repository {name}"
        items = api.get_list(f"repos/{org}/{name}/rulesets?includes_parents=true&per_page=100")
        _need(isinstance(items, list), f"{where}: the answer is not a list")
        for r in items:
            _need(isinstance(r, dict) and isinstance(r.get("id"), int) and not isinstance(r.get("id"), bool),
                  f"{where}: a ruleset has no id")
            source = name if r.get("source_type") == "Repository" else SOURCES.get(r.get("source_type"))
            _need(source, f"{where}: the ruleset {r['id']} has no known source")
            key = f"{source}:{r['id']}"
            if key not in out:
                out[key] = {**_ruleset(api.get(f"repos/{org}/{name}/rulesets/{r['id']}?includes_parents=true"),
                                       f"{where} ruleset {r['id']}"), "repositories": []}
            out[key]["repositories"].append(name)
    return out


def read_org(api, org, now=None):
    """One read of the organization: its rulesets, owners, members, and repositories with their visibility."""
    repos = api.get_list(f"orgs/{org}/repos?type=all&per_page=100")
    _need(isinstance(repos, list), "repositories: the answer is not a list")
    repositories = {}
    for r in repos:
        _need(isinstance(r, dict) and isinstance(r.get("name"), str) and r["name"], "repositories: an item has no name")
        _need(isinstance(r.get("visibility"), str) and r["visibility"], f"repository {r['name']}: no visibility")
        repositories[r["name"]] = r["visibility"]
    owners = _logins(api.get_list(f"orgs/{org}/members?role=admin&per_page=100"), "owners")
    why = f"the read has no owner: does {READ_TOKEN_ENV} have the Members read permission?"
    _need(owners, why, why)
    member = api.get(f"orgs/{org}/memberships/{owners[0]}")   # see "sees too little" above
    why = f"the read does not show the role of an owner: does {READ_TOKEN_ENV} have the Members read permission?"
    _need(isinstance(member, dict) and member.get("role") == "admin", why, why)
    return {"version": VERSION, "org": org,
            "read_at": (now or datetime.datetime.now(datetime.timezone.utc)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "rulesets": _rulesets(api, org, repositories),
            "owners": owners,
            "members": _logins(api.get_list(f"orgs/{org}/members?role=all&per_page=100"), "members"),
            "repositories": repositories}


def check_read(state, org):
    """`state` when it is a read of this tool for `org`; a ReadError otherwise."""
    ok = (isinstance(state, dict) and state.get("version") == VERSION and isinstance(state.get("org"), str)
          and state["org"].casefold() == org.casefold() and isinstance(state.get("read_at"), str)
          and isinstance(state.get("rulesets"), dict)
          and all(isinstance(v, dict) and isinstance(v.get("repositories"), list) and all(isinstance(n, str) for n in v["repositories"])
                  for v in state["rulesets"].values())
          and isinstance(state.get("owners"), list) and all(isinstance(v, str) for v in state["owners"])
          and isinstance(state.get("members"), list) and all(isinstance(v, str) for v in state["members"])
          and isinstance(state.get("repositories"), dict)
          and all(isinstance(v, str) for v in state["repositories"].values()))
    _need(ok, f"the last read is not a version {VERSION} read of the organization {org}")
    return state


# --- the last read ----------------------------------------------------------------------------------------------------

def last_read(api, repo, workflow, artifact, branch, org, log=print):
    """(state, run id) of the newest artifact `artifact` whose run is a successful run of `workflow` on `branch`, started
    by an event of EVENTS; (None, None) when there is none. An artifact of another run is ignored, with a log line."""
    arts = api.get_list(f"repos/{repo}/actions/artifacts?name={artifact}&per_page=100", "artifacts")
    arts = [a for a in arts if isinstance(a, dict) and a.get("name") == artifact and not a.get("expired")]
    arts.sort(key=lambda a: (str(a.get("created_at") or ""), a.get("id") or 0), reverse=True)
    for a in arts:
        run = a.get("workflow_run") or {}
        rid = run.get("id")
        if not isinstance(rid, int) or isinstance(rid, bool):
            log(f"artifact {a.get('id')}: no run id; ignored")
            continue
        r = api.get(f"repos/{repo}/actions/runs/{rid}")
        why = [k for k, ok in (("path", r.get("path") == workflow), ("head_branch", r.get("head_branch") == branch),
                                                     ("event", r.get("event") in EVENTS), ("conclusion", r.get("conclusion") == "success"))
               if not ok]
        if (r.get("repository") or {}).get("full_name", "").casefold() != repo.casefold():
            why.append("repository")
        if why:
            log(f"artifact {a.get('id')} of run {rid}: not a good run of {workflow} (wrong: {', '.join(why)}); ignored")
            continue
        data = api.get_bytes(f"repos/{repo}/actions/artifacts/{a['id']}/zip")
        _need(len(data) <= MAX_ARTIFACT, f"artifact {a['id']}: larger than {MAX_ARTIFACT} bytes")
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as z:
                names = z.namelist()
                _need(names == [STATE_FILE], f"artifact {a['id']}: holds {names}, not only {STATE_FILE}")
                _need(z.getinfo(STATE_FILE).file_size <= MAX_ARTIFACT, f"artifact {a['id']}: {STATE_FILE} is too large")
                state = json.loads(z.read(STATE_FILE).decode("utf-8"))
        except (zipfile.BadZipFile, ValueError, UnicodeDecodeError, KeyError) as e:
            raise ReadError(f"artifact {a['id']}: cannot read {STATE_FILE} ({type(e).__name__})") from None
        log(f"last read: artifact {a['id']} of run {rid}")
        return check_read(state, org), rid
    return None, None


# --- the comparison ---------------------------------------------------------------------------------------------------

def _code(s):
    """`s` as inline code that no Markdown and no mention can break out of."""
    s = re.sub(r"[`\r\n\t]", " ", str(s)).strip() or "?"
    return f"`{s}`"


def _block(obj, limit=MAX_BLOCK):
    """`obj` as a fenced block (a string as text, any other value as JSON), cut at `limit` characters. The fence is
    longer than any run of backticks in it, so the text cannot end the block."""
    text, lang = (obj, "text") if isinstance(obj, str) else (json.dumps(obj, indent=2, sort_keys=True, ensure_ascii=False), "json")
    if len(text) > limit:
        text = text[:limit] + "\n... (cut; the artifact of the run holds the full read)"
    fence = "`" * max(3, 1 + max((len(m) for m in re.findall(r"`+", text)), default=0))
    return f"{fence}{lang}\n{text}\n{fence}"


def _title(code, what):
    assert code in CODES, code
    what = re.sub(r"[\x00-\x1f\x7f]", " ", what)
    return f"org alert [{code}]: {what}"[:250]


def _look(ruleset):
    return f"Look at the page of the ruleset{': ' + _code(ruleset['page']) if ruleset.get('page') else ''}."


def _bypass(ruleset):
    b = ruleset.get("bypass_actors")
    return b if isinstance(b, str) else f"{len(b)} entry(s)" if b else "nobody"


def compare(last, now):
    """[(code, title, detail)], one for each change from `last` to `now`, in a fixed order."""
    out = []
    lr, nr = last["rulesets"], now["rulesets"]
    both = set(last["repositories"]) & set(now["repositories"])
    for k in sorted(set(nr) - set(lr)):
        out.append(("ruleset-added", f"ruleset {k} {nr[k].get('name', '')}", f"The ruleset {_code(k)} is new, or the token could not see it before:\n\n{_block(nr[k])}"))
    for k in sorted(set(lr) - set(nr)):
        out.append(("ruleset-removed", f"ruleset {k} {lr[k].get('name', '')}", f"The ruleset {_code(k)} is gone from the read: deleted, not active now, or "
                    f"it applies to no repository that the token can read. It was:\n\n{_block(lr[k])}"))
    for k in sorted(set(lr) & set(nr)):
        hidden = nr[k].get("bypass_actors") == NOT_VISIBLE
        fields = [f for f in sorted(RULESET_FIELDS) if lr[k].get(f) != nr[k].get(f)]
        new_time = lr[k].get("updated_at") != nr[k].get("updated_at")
        covered, covers = (both & set(x[k]["repositories"]) for x in (lr, nr))
        moved = [(text, sorted(names, key=str.casefold)) for text, names in (
            ("It does not cover these repositories now. The last read showed it on them", covered - covers),
            ("It covers these repositories now. The last read did not show it on them", covers - covered)) if names]
        if fields or moved:
            limit = min(MAX_BLOCK, (MAX_BODY - 5000) // (2 * len(fields) + len(moved)))   # all blocks together fit in one body
            changed = [_code(f) for f in fields] + (["the repositories that it covers"] if moved else [])
            parts = [f"The ruleset {_code(k)} changed in {', '.join(changed)}."]
            for text, names in moved:
                parts.append(f"{text}:\n\n{_block(chr(10).join(names), limit)}")
            for f in fields:
                parts.append(f"{_code(f)} before:\n\n{_block(lr[k].get(f), limit)}\n\n{_code(f)} now:\n\n{_block(nr[k].get(f), limit)}")
            if hidden and (fields or new_time): parts.insert(1, f"The token cannot see who may bypass it. That list can have a change too. {_look(nr[k])}")
            out.append(("ruleset-changed", f"ruleset {k} {nr[k].get('name', '')}", "\n\n".join(parts)))
        elif new_time:
            out.append(("ruleset-hidden-change", f"ruleset {k} {nr[k].get('name', '')}",
                        f"The ruleset {_code(k)} changed at {_code(nr[k].get('updated_at'))}, and each part that this token can see is "
                        f"the same. The change is in a part that this token cannot see{', for example who may bypass it' if hidden else ''}. "
                        f"Or somebody saved the ruleset with no change, or changed it and changed it back. {_look(nr[k])}"))
    for kind in ("owner", "member"):
        before = {x.casefold(): x for x in last[kind + "s"]}
        after = {x.casefold(): x for x in now[kind + "s"]}
        for k in sorted(set(after) - set(before)):
            out.append((f"{kind}-added", f"{kind} {after[k]}", f"The account {_code(after[k])} is now an organization {kind}."))
        for k in sorted(set(before) - set(after)):
            out.append((f"{kind}-removed", f"{kind} {before[k]}", f"The account {_code(before[k])} is no longer an organization {kind}."))
    lp, np_ = last["repositories"], now["repositories"]
    for k in sorted(set(np_) - set(lp), key=str.casefold):
        out.append(("repository-added", f"repository {k}", f"A new repository {_code(k)}, visibility {_code(np_[k])}."))
    for k in sorted(set(lp) - set(np_), key=str.casefold):
        out.append(("repository-removed", f"repository {k}",
                    f"The repository {_code(k)} (visibility {_code(lp[k])}) is gone: deleted, renamed or moved."))
    for k in sorted(set(lp) & set(np_), key=str.casefold):
        if lp[k] != np_[k]:
            out.append(("repository-visibility", f"repository {k}",
                        f"The visibility of the repository {_code(k)} changed from {_code(lp[k])} to {_code(np_[k])}."))
    return [(c, _title(c, w), d) for c, w, d in out]


def first_read(now):
    """The one issue of a run with no earlier read: what this read holds, so that Stephen can check it."""
    lines = ["No earlier read to compare with (the first run, or the last read expired). This read is now the base.",
             "Check that no repository and no member is missing: the alert cannot see a change of a name that is not here.",
             "", f"Owners ({len(now['owners'])}): " + ", ".join(_code(x) for x in now["owners"]),
             "", f"Members ({len(now['members'])}): " + ", ".join(_code(x) for x in now["members"]),
             "", f"Repositories ({len(now['repositories'])}: "
             f"{', '.join(f'{n} {v}' for v, n in sorted(_count(now['repositories']).items()))}):"]
    lines += [f"- {_code(k)}, {v}" for k, v in sorted(now["repositories"].items(), key=lambda x: x[0].casefold())]
    lines += ["", f"Rulesets ({len(now['rulesets'])}):"]
    lines += [f"- {_code(k)} {_code(v.get('name', ''))}, enforcement {_code(v.get('enforcement', ''))}, who may bypass it: {_bypass(v)}"
              for k, v in sorted(now["rulesets"].items())]
    lines += ["", "What this list does not show:",
              "- A ruleset that is not active may not be in it. A ruleset that applies to no repository of this list is not in it. "
              "The alert cannot see a change of a ruleset that is not in it."]
    if any(v.get("bypass_actors") == NOT_VISIBLE for v in now["rulesets"].values()):
        lines += ["- The token cannot see who may bypass a ruleset. The alert then sees only that the ruleset has a new time of the "
                  "last change. Look at the page of each ruleset now, and check who may bypass it."]
    return [("first-read", _title("first-read", f"the base read of {now['org']}"), "\n".join(lines))]


def _count(repos):
    out = {}
    for v in repos.values():
        out[v] = out.get(v, 0) + 1
    return out


def run_url(repo):
    rid = os.environ.get("GITHUB_RUN_ID", "")
    return f"{os.environ.get('GITHUB_SERVER_URL', 'https://github.com')}/{repo}/actions/runs/{rid}" if rid else "unknown"


def _cut(detail):
    """`detail` as an issue body holds it. A last guard: compare() already keeps each detail below MAX_BODY."""
    return detail[:MAX_BODY] + "\n\n... (cut; the artifact of the run holds the full read)" if len(detail) > MAX_BODY else detail


def body(notify, detail, read_line, url):
    """The issue body: the mentions first, then the change, then which reads it compares and the run."""
    detail = _cut(detail)
    head = " ".join(f"@{n}" for n in notify)
    return (f"{head} The organization alert found this (plan section 31 \"A GOD holder acting as Stephen\" item 3).\n\n"
            f"{detail}\n\n{read_line} Run: {url}.\n\n"
            "The alert shows the state, not who changed it. It does not see a change that was undone between two reads.")


def open_alerts(api, repo):
    """{number: (title, body, author login)} of each open issue in `repo` whose title starts "org alert [". A pull
    request is not an issue here. Only the read-failed path uses it: a good run opens each issue (duplicates, never
    silence)."""
    out = {}
    for i in api.get_list(f"repos/{repo}/issues?state=open&per_page=100"):
        _need(isinstance(i, dict) and isinstance(i.get("number"), int) and isinstance(i.get("title"), str),
              "an open issue has no number or title")
        if "pull_request" not in i and i["title"].startswith("org alert ["):
            out[i["number"]] = (i["title"], i.get("body") if isinstance(i.get("body"), str) else "",
                                (i.get("user") or {}).get("login") if isinstance(i.get("user"), dict) else None)
    return out


def comment(api, repo, number, text):
    still_private(api, repo)
    r = api.post(f"repos/{repo}/issues/{number}/comments", {"body": text})
    _need(isinstance(r, dict) and isinstance(r.get("id"), int), f"the new comment on issue #{number} has no id")
    return r["id"]


def open_issue(api, repo, title, text):
    still_private(api, repo)
    r = api.post(f"repos/{repo}/issues", {"title": title, "body": text})
    _need(isinstance(r, dict) and isinstance(r.get("number"), int), f"the new issue {title!r} has no number")
    return r["number"]


# --- the run ----------------------------------------------------------------------------------------------------------

def run(args, branch, repo_api, org_api, log=print, now=None):
    """One run on the default branch `branch`. It returns the number of changes it found; a ReadError when anything
    fails. It opens one issue for each change, also when an open issue has the same title and detail (duplicates,
    never silence). It writes the read only after it opened every issue, so a failed run keeps no read. The caller has read
    that args.repo is private."""
    last, last_run = last_read(repo_api, args.repo, args.workflow, args.artifact, branch, args.org, log)
    current = read_org(org_api, args.org, now)
    owner, name = args.repo.casefold().split("/")
    if owner == args.org.casefold():
        why = f"the read does not show the repository of the alert as private: can {READ_TOKEN_ENV} read each private repository?"
        _need({k.casefold(): v for k, v in current["repositories"].items()}.get(name) == "private", why, why)
    found = compare(last, current) if last else first_read(current)
    since = f"the last read {last['read_at']} (run {last_run})" if last else "no earlier read"
    for code, title, detail in found:
        text = body(args.notify, detail, f"This read: {current['read_at']}; compared with {since}.", run_url(args.repo))
        n = open_issue(repo_api, args.repo, title, text)
        log(f"issue #{n}: {code}")
    still_private(repo_api, args.repo)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / STATE_FILE).write_text(json.dumps(current, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    if os.environ.get("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as f: f.write("read=true\n")
    log(f"{len(found)} change(s); {len(current['rulesets'])} rulesets, {len(current['owners'])} owners, "
        f"{len(current['members'])} members, {len(current['repositories'])} repositories; the read is in {out / STATE_FILE}")
    return len(found)


def parse(argv):
    p = argparse.ArgumentParser(description="Compare the organization with the last read and open an issue for each change.")
    p.add_argument("--org", required=True)
    p.add_argument("--repo", required=True, help="OWNER/REPO, where the issues and the artifacts are")
    p.add_argument("--ref", required=True, help="the branch of this run; it must be the default branch")
    p.add_argument("--workflow", required=True, help="the path of the workflow file, for example .github/workflows/org-alert.yml")
    p.add_argument("--artifact", required=True, help="the name of the artifact that keeps the last read")
    p.add_argument("--notify", action="append", required=True, help="a login that each issue names (repeat for more)")
    p.add_argument("--out", required=True, help="the folder for last-read.json")
    a = p.parse_args(argv)
    if not LOGIN.fullmatch(a.org) or not re.fullmatch(r"[A-Za-z0-9-]+/[A-Za-z0-9._-]+", a.repo):
        p.error("--org or --repo is not a GitHub name")
    if any(not LOGIN.fullmatch(n) for n in a.notify):
        p.error("--notify is not a GitHub login")
    if not re.fullmatch(r"[A-Za-z0-9._-]+", a.artifact) or not re.fullmatch(r"\.github/workflows/[A-Za-z0-9._-]+\.ya?ml", a.workflow):
        p.error("--artifact or --workflow is not a plain name")
    return a


def main(argv=None, make_api=Gh, log=print):
    args = parse(argv)
    read_token, repo_token = os.environ.get(READ_TOKEN_ENV, ""), os.environ.get(REPO_TOKEN_ENV, "")
    if not repo_token:
        log(f"::error::{REPO_TOKEN_ENV} is empty: the run cannot find the last read or open an issue")
        return 1
    repo_api = make_api(repo_token)
    try:   # first, and outside the next try: with no known private repository, no failure opens an issue
        meta = repo_api.get(f"repos/{args.repo}")
        public = is_public(meta)
    except Exception as e:
        log(f"::error::the visibility of the repository is not known, so the alert reads nothing and opens no issue: {plain(e)}")
        return 1
    if public:
        log(PUBLIC_LINE)
        return 0
    try:
        _need(isinstance(meta.get("default_branch"), str), "the repository has no default branch")
        if meta["default_branch"] != args.ref:
            log(f"::error::the run is on {args.ref!r}, not on the default branch {meta['default_branch']!r}: no read")
            return 2
        why = f"{READ_TOKEN_ENV} is empty: Stephen's read-only token is missing or not given to this job"
        _need(read_token, why, why)
        run(args, meta["default_branch"], repo_api, make_api(read_token), log)
        return 0
    except Exception as e:   # fail closed: any failure opens an issue and fails the run
        why = scrub(str(e) if isinstance(e, ReadError) else f"{type(e).__name__}: {e}")[:1500]
        log(f"::error::the organization alert failed: {plain(e)}")
        try:
            still_private(repo_api, args.repo)
        except Exception as e1:
            log(f"::error::the run opens no read-failed issue: {plain(e1)}")
            return 1
        title = _title("read-failed", f"the run could not read or compare {args.org}")
        text = body(args.notify, "The run failed, so it compared nothing and kept no read. The next run compares "
                    f"with the last good read. Reason:\n\n{_block(why)}", "This run kept no read.", run_url(args.repo))
        try:
            try:   # an open read-failed issue of BOT gets a comment, not a second issue
                n = next((n for n, (t, _, a) in open_alerts(repo_api, args.repo).items() if t == title and a == BOT),
                         None)
            except Exception as e3:
                log(f"::warning::the run could not list the open issues: {plain(e3)}")
                n = None
            if n is not None:
                try:
                    comment(repo_api, args.repo, n, text)
                    log(f"issue #{n}: the read failed again (a comment)")
                except Exception as e4:   # the comment failed: open a new issue (duplicates, never silence)
                    log(f"::warning::the run could not comment on issue #{n}: {plain(e4)}")
                    n = None
            if n is None:
                n = open_issue(repo_api, args.repo, title, text)
                log(f"issue #{n}: the read failed")
        except Exception as e2:
            log(f"::error::the run could not open the read-failed issue either: {plain(e2)}")
        return 1


if __name__ == "__main__":
    try:
        sys.exit(main())
    except KeyboardInterrupt:   # with no text of Python: it can name a private repository
        print("::error::a signal stopped the run: it kept no read")
        sys.exit(130)
