#!/usr/bin/env python3
"""Required check `review-evidence`.

A pull request into the working branch whose author is listed under [review] approval_optional_authors in sdd/sdd.toml
passes without an approval (C-37 v0.6, DEC-086): a human review happens when that author requests one. Any other pull
request passes when, for its current head commit, at least one person other than its author has approved it; when
[review] approvers lists accounts, only their approvals count (DEC-099), and an empty list counts any non-author. The review message is optional (DEC-077); a `Checked: …` line, when present, is echoed in the
log. Only each reviewer's latest decisive review counts (approve / request changes / dismissed); an approval on an
older commit does not count. An approval whose text still contains an unfilled template slot (text in angle brackets
with a space, such as `<paste my actual output>`) does not count (PRG-239) — an empty approval is fine. Run by
.github/workflows/review-evidence.yml from the BASE branch's copy of this file, so a pull request cannot change the
rule that judges it. Standard library only.

The agent account (REQ-MERGE-01, plan §31; T-MERGE01-02). When [roles] agent_account names the author (compared
casefolded) and the author is exempt, the check asks governed_paths.dangerous_changes(), the one function that decides,
for the merge of the pull request into the base. A dangerous pull request of the agent account needs the approval of an
account in [review] approvers other than its author on its head commit, Stephen's approval. When the check cannot tell,
governed_paths.py missing or a git failure included, the pull request needs that approval too (fail closed). These
exceptions hold also while the kit is off. For another exempt author U-57 B holds.

An exempt author's commits (REQ-MERGE-02, plan §31 item 5; T-MERGE01-11). The exemption of an exempt author, the agent
account and an exempt person alike, covers a pull request only when each of its commits is that author's commit:
foreign_commits() reads the commits through the API, every page, and a commit counts only when GitHub shows it as
verified and its committer's login is the author's. Anything it cannot tell needs an approval.

A GOD holder (REQ-MERGE-05, REQ-MERGE-06, plan §31 "A GOD holder acting as Stephen" item 2; T-MERGE01-19). A holder is
an entry of [roles] god other than the approver (sdd_config.holders()). This rule is for the agent account only, and
only while it is a holder (Q28 A, DEC-503). For that account, the independent-review comment takes the place of the
approval of a dangerous pull request. holder_review() reads the issue comments of the pull request through the API, not
the reviews. It takes the latest comment by that login whose first line has the form COMMENT. That comment must name the
full head commit SHA and report 0 high, 0 medium and 0 low. These do not pass: a comment by another account, a comment
in another form, a short SHA, a later comment of that form with a finding, and an edited comment (round 3, H-1). An
edit of a later comment by that login also stops the comment from counting. The exceptions above still hold: each
commit must be the holder's own signed commit, and "cannot tell" needs an approval. A pull request with a change kept
for the approver (governed_paths.KEPT: a kept records line, or any change of sdd/sdd.toml, Q30 A, DEC-503) needs an
approval by an account in [review] approvers on its head commit.
While the kit is off, a change of sdd/kit.py or of a workflow file needs that approval too; the comment does not count.
A holder that is another account follows the ordinary rule. With no holder, nothing here changes.

While the kit is off on the base branch ([kit] off = true in sdd/sdd.toml; plan §23, REQ-KITOFF-02 to -04) the run
says "kit off since <commit>" and passes without asking for reviews, unless the pull request changes sdd/sdd.toml in
anything but the off setting alone, or sdd/kit.py, or any workflow file under .github/workflows/ (T-MERGE01-03): then
the rule above applies with no author exempt (proposal 35, REQ-KITOFF-03). A pull request that would merge an sdd/sdd.toml whose
pin or off setting kit.py refuses fails whatever its approvals, on a base that installs the kit: every later run of
both checks would stop at `kit.py install`. kit_state() is the one function that decides the
state for this check, for status.py --check and for the gate workflow (`--kit-state`); any doubt leaves the kit on.

  REPO=owner/name PR=123 AUTHOR=login HEAD=<sha> GH_TOKEN=… python3 <tools>/review_evidence.py
  python3 <tools>/review_evidence.py --kit-state [--ref REF]   print "on" or "off since <commit>" (REF default HEAD)
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository)
The check needs the base branch's whole history and the pull request's head commit; the workflow fetches both.
"""
import contextlib, io, json, os, re, subprocess, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

CHECKED = re.compile(r"^\s*\**\s*Checked\s*:\s*\**\s*(.+?)\s*$", re.M | re.I)
# an unfilled template slot: <lowercase words with a space>, never an HTML tag (no attributes, no '=' or quotes)
PLACEHOLDER = re.compile(r"<[a-z][^<>\n=\"']*\s[^<>\n=\"']*>")


def verdict(reviews, author, head, approvers=()):
    """reviews: GitHub review objects in chronological order; approvers: the logins whose approval counts (empty = any
    non-author). Returns (passing [(login, text)], problems [str])."""
    allowed = {a.casefold() for a in approvers}
    latest = {}
    for r in reviews:
        user = r.get("user") or {}
        # an app's review is no person's: with "Allow GitHub Actions to approve pull requests" a writer's own workflow
        # can approve as github-actions[bot] (H-1, review 6086357463)
        if user.get("type") == "Bot" or str(user.get("login", "")).endswith("[bot]"):
            continue
        if r.get("state") in ("APPROVED", "CHANGES_REQUESTED", "DISMISSED"):
            latest[(r.get("user") or {}).get("login")] = r
    passing, problems = [], []
    for login, r in latest.items():
        if not login or login == author or r["state"] != "APPROVED":
            continue
        if allowed and login.casefold() not in allowed:
            problems.append(f"{login}: not in [review] approvers in sdd/sdd.toml — an approval by a listed approver is needed")   # DEC-099
            continue
        if r.get("commit_id") != head:
            problems.append(f"{login}: approval is on {str(r.get('commit_id'))[:8]}, not on the head commit {head[:8]} — approve again")
            continue
        slot = PLACEHOLDER.search(r.get("body") or "")
        if slot:
            problems.append(f"{login}: approval still contains an unfilled template placeholder {slot.group(0)!r} — fill it in and approve again")
            continue
        m = CHECKED.search(r.get("body") or "")
        passing.append((login, m.group(1) if m else "(no message — optional)"))
    return passing, problems


class CannotTell(Exception):
    """The check cannot tell whether a pull request of the agent account is dangerous (REQ-MERGE-01): it needs an
    approval (fail closed). The message is the log line."""


GP_MISSING = "review-evidence: governed_paths.py is not installed, so a pull request by the agent account needs an approval"


def dangerous_changes(base, head, root=None):
    """[(kind, detail)]: the dangerous changes of merging `head` into `base`, as governed_paths.dangerous_changes()
    decides them (the one function, REQ-MERGE-01; this file never copies its list). Raises CannotTell when
    governed_paths.py is not installed, or when that function cannot tell (it raises SystemExit, a BaseException)."""
    import sdd_config
    root = Path(root) if root else sdd_config.ROOT
    try:
        import governed_paths
    except ImportError:
        raise CannotTell(GP_MISSING) from None
    try:
        return governed_paths.dangerous_changes(root, base, head)
    except SystemExit as e:
        raise CannotTell(f"review-evidence: cannot tell whether this pull request is dangerous ({e}), so a pull request "
                         "by the agent account needs an approval") from None


# the first line of the independent-review comment of a holder's dangerous pull request (plan §31 "A GOD holder acting as
# Stephen" item 2): a full 40-hex head SHA and three counts
COMMENT = re.compile(r"Independent agent review \(not human\) - head ([0-9a-f]{40}): (\d+) high, (\d+) medium, (\d+) low")


def holder_review(author, head, comments):
    """(passed, line): whether the independent-review comment takes the place of the approval of a holder's dangerous
    pull request (the one function that decides it, REQ-MERGE-05). `comments` is a callable that returns the issue
    comments of the pull request in order (oldest first), every page. Only a comment by `author` (compared casefolded)
    whose first line, stripped, has the form COMMENT counts, and of those only the latest. It passes when that comment
    names `head` (the full SHA) and its three counts are 0. A failure to read the comments, or no such comment, does not
    pass (fail closed). An edit can change a finding to 0 or take a comment out of the form. So the check fails when the
    latest comment of the form was edited, or when a later comment by `author` was edited. A comment is edited when its
    updated_at is not its created_at, or when one of the two is missing."""
    try:
        if comments is None:
            raise ValueError("no comment reader was given")
        found = comments()
    except (Exception, SystemExit) as e:
        return False, (f"review-evidence: cannot read the independent-review comment ({type(e).__name__}: {e}), so this "
                       "pull request needs an approval")
    latest, edited = None, False
    for c in found if isinstance(found, list) else []:
        if not isinstance(c, dict):
            continue
        login = (c.get("user") or {}).get("login")
        body = c.get("body")
        if not isinstance(login, str) or login.casefold() != author.casefold() or not isinstance(body, str):
            continue
        made, changed = c.get("created_at"), c.get("updated_at")
        was_edited = not (isinstance(made, str) and made and made == changed)
        m = COMMENT.fullmatch((body.split("\n", 1)[0]).strip())
        if m:
            latest, edited = m, was_edited
        elif was_edited:
            edited = True   # an edit can take a later finding comment out of the form
    if edited:
        return False, (f"review-evidence: an independent-review comment by {author}, or a later comment by {author}, was "
                       "edited after it was posted, so the comment does not count; post a new independent-review comment "
                       "on the head commit, or get an approval")
    if latest is None:
        return False, (f"review-evidence: no independent-review comment by {author} in the form \"Independent agent review "
                       "(not human) - head <40-hex SHA>: <n> high, <n> medium, <n> low\", so this pull request needs an "
                       "approval")
    sha, counts = latest.group(1), tuple(int(n) for n in latest.groups()[1:])
    if sha != head:
        return False, (f"review-evidence: the latest independent-review comment by {author} names {sha[:12]}, not the head "
                       f"commit {head[:12]}, so this pull request needs an approval or a new review of its head")
    if counts != (0, 0, 0):
        return False, (f"review-evidence: the latest independent-review comment by {author} on the head commit reports "
                       f"{counts[0]} high, {counts[1]} medium, {counts[2]} low, so this pull request needs an approval")
    return True, (f"review-evidence: the independent-review comment by {author} on the head commit {head[:12]} reports 0 "
                  "high, 0 medium, 0 low, and takes the place of the approval (REQ-MERGE-05)")


def is_holder(author, agent, holders):
    """True when `author` is the agent account ([roles] agent_account) and that account is a holder of [roles] god
    (Q28 A, DEC-503: the comment path covers only that login). Logins compare casefolded."""
    import sdd_config
    return is_agent(author, agent) and sdd_config.person(author) in {sdd_config.person(h) for h in holders}


def is_agent(author, agent):
    """True when `agent` ([roles] agent_account of the base branch) is set and names `author`, compared casefolded."""
    return bool(agent) and author.casefold() == agent.casefold()


def agent_exception(author, agent, dangerous, holders=(), head="", comments=None, notes=None):
    """The log lines that say why the agent account's exemption does not cover this pull request, [] when it does or
    when the author is not the agent account. `dangerous` is a callable that returns [(kind, detail)]; it is asked only
    for the agent account. No callable, or any failure of it, is "cannot tell" (fail closed). When the agent account
    is a holder (is_holder), a dangerous pull request with no KEPT change is covered when holder_review() passes on
    `head` and `comments`; the lines that say so go to `notes` (a list) when one is given."""
    if not is_agent(author, agent):
        return []
    try:
        if dangerous is None:
            raise CannotTell("review-evidence: no dangerous-change check was given, so a pull request by the agent "
                             "account needs an approval")
        found = dangerous()
    except CannotTell as e:
        return [str(e)]
    except (Exception, SystemExit) as e:
        return [f"review-evidence: cannot tell whether this pull request is dangerous ({type(e).__name__}: {e}), so a "
                "pull request by the agent account needs an approval"]
    if not found:
        return []
    lines = [f"dangerous change ({kind}): {detail}" for kind, detail in found]
    if is_holder(author, agent, holders):
        try:
            import governed_paths   # its KEPT is the one declaration of the kind
        except ImportError:
            return lines + [GP_MISSING]
        if any(kind == governed_paths.KEPT for kind, _ in found):
            return lines + [f"review-evidence: {author} is a holder of [roles] god, and this pull request has a change kept "
                            "for the approver (REQ-MERGE-06), so it needs an approval on its head commit by an account in "
                            "[review] approvers; the independent-review comment does not count"]
        passed, line = holder_review(author, head, comments)
        if passed:
            if notes is not None: notes.extend(lines + [line])
            return []
        return lines + [line]
    return lines + [
        f"review-evidence: {author} is the agent account ([roles] agent_account) and this pull request is dangerous "
        "(REQ-MERGE-01), so its exemption does not apply: it needs Stephen's approval on its head commit"]


WEB_FLOW = "web-flow"   # the committer of a commit that GitHub makes and signs itself
# The probe of T-MERGE01-10 part 1 (d): does GitHub sign an API commit that names another person as author? None until
# that probe is recorded; until then a web-flow commit is "cannot tell". The pull request that follows the record sets
# it to (the PRG row that records the probe, the `verification.verified` value that the probe read). With False, a
# web-flow commit counts when GitHub shows it as verified and its author's login is the pull request author's; with
# True it stays "cannot tell".
WEB_FLOW_PROBE = None
MAX_COMMITS = 250   # the pull request commits API lists 250 commits at most


def foreign_commits(author, head, expected, listing):
    """The log lines that say why the commits of a pull request are not each its author's commit, [] when each is (the
    one function that decides it, REQ-MERGE-02, plan §31 item 5). `listing` is a callable that returns the API's commit
    objects in order, every page; `expected` is the event's pull_request.commits; `head` is the run's head commit. A
    commit is the author's only when GitHub shows it as verified (signed) and its committer's login is the author's,
    compared casefolded. The function returns "cannot tell" in these cases, and "cannot tell" needs an approval too:
    - the listing fails, or it has 250 entries or more;
    - its count is not `expected`, or its last commit is not `head`;
    - the committer of a commit has no login;
    - the committer is web-flow and the probe of T-MERGE01-10 (d) is not recorded (WEB_FLOW_PROBE)."""
    try:
        commits = listing()
    except (Exception, SystemExit) as e:
        return [f"cannot tell: the commits of this pull request could not be listed ({type(e).__name__}: {e})"]
    if not isinstance(commits, list) or not all(isinstance(c, dict) for c in commits):
        return ["cannot tell: the commit listing is not a list of commits"]
    if len(commits) >= MAX_COMMITS:
        return [f"cannot tell: the listing has {len(commits)} commits, and the API lists {MAX_COMMITS} at most"]
    if not isinstance(expected, int) or isinstance(expected, bool) or len(commits) != expected:
        return [f"cannot tell: the listing has {len(commits)} commits, but the event's pull_request.commits is {expected!r}"]
    if not commits or commits[-1].get("sha") != head:
        last = str(commits[-1].get("sha"))[:8] if commits else "none"
        return [f"cannot tell: the last listed commit is {last}, not the run's head commit {head[:8]}"]
    out = []
    for c in commits:
        sha = str(c.get("sha"))[:8]
        verified = ((c.get("commit") or {}).get("verification") or {}).get("verified") is True
        committer = (c.get("committer") or {}).get("login")
        if not isinstance(committer, str) or not committer:
            out.append(f"{sha}: cannot tell: its committer has no login"); continue
        if committer.casefold() == WEB_FLOW:
            if WEB_FLOW_PROBE is None:
                out.append(f"{sha}: cannot tell: its committer is {WEB_FLOW}, and the probe of T-MERGE01-10 (d) is not recorded")
                continue
            if WEB_FLOW_PROBE[1] is not False:
                out.append(f"{sha}: cannot tell: its committer is {WEB_FLOW}, and GitHub signs an API commit that names "
                           f"another author ({WEB_FLOW_PROBE[0]})")
                continue
            login = (c.get("author") or {}).get("login")
            if not isinstance(login, str) or not login:
                out.append(f"{sha}: cannot tell: its committer is {WEB_FLOW} and its author has no login")
            elif login.casefold() != author.casefold():
                out.append(f"{sha}: another author ({login}), committed by {WEB_FLOW}")
            elif not verified:
                out.append(f"{sha}: no signature ({login}, committed by {WEB_FLOW})")
            continue
        if committer.casefold() != author.casefold():
            out.append(f"{sha}: another committer ({committer})")
        elif not verified:
            out.append(f"{sha}: no signature ({committer})")
    return out


def commits_exception(author, commits, approvers=()):
    """The log lines that say why an exempt author's exemption does not cover this pull request because of its commits,
    [] when each commit is the author's. `commits` is a callable that returns foreign_commits()'s lines; no callable is
    "cannot tell". When `approvers` lists nobody other than the author, no approval can come, so the last line names
    the way out instead (merge draft §3.12)."""
    if commits is None:
        found = ["cannot tell: no commit check was given"]
    else:
        try:
            found = commits()
        except (Exception, SystemExit) as e:
            found = [f"cannot tell: the commit check failed ({type(e).__name__}: {e})"]
    if not found:
        return []
    why = (f"review-evidence: the exemption of {author} covers a pull request only when each commit is {author}'s "
           "signed commit (REQ-MERGE-02), so it does not apply")
    if approvers and not [a for a in approvers if a.casefold() != author.casefold()]:
        return [f"commit not the author's: {line}" for line in found] + [
            f"{why}. No account in [review] approvers other than {author} can approve it. Commit the work again, signed, "
            "on a new branch, and open a new pull request"]
    return [f"commit not the author's: {line}" for line in found] + [
        f"{why}. This pull request needs an approval on its head commit by an account in [review] approvers other "
        "than its author"]


def decide(reviews, author, head, optional_authors, approvers=(), agent="", dangerous=None, commits=None, holders=(),
           comments=None):
    """(passed, lines): the check's verdict and the log lines explaining it. `agent` is [roles] agent_account of the
    base branch; `dangerous` is asked only when the author is that account (agent_exception); `commits` is asked for
    every exempt author (commits_exception, foreign_commits). `holders` are the holders of [roles] god of the base
    branch, and `comments` (a callable) returns the pull request's issue comments, asked only for a holder's dangerous
    pull request (holder_review)."""
    passing, problems = verdict(reviews, author, head, approvers)
    lines = [f"ok: {login} — {text}" for login, text in passing] + [f"not counted: {p}" for p in problems]
    if author.casefold() in {a.casefold() for a in optional_authors}:
        notes = []
        lost = agent_exception(author, agent, dangerous, holders, head, comments, notes) + commits_exception(author, commits, approvers)
        if not lost:
            return True, lines + notes + [f"review-evidence: passed — approval optional for {author} ([review] approval_optional_authors); a human review happens on request"]   # C-37 v0.6, DEC-086
        lines += lost
    if passing:
        return True, lines + ["review-evidence: passed"]
    if approvers and not [a for a in approvers if a.casefold() != author.casefold()]:   # review round 2, N2
        return False, lines + [f"review-evidence: failed — no account in [review] approvers other than {author} can "
                               "approve this pull request"]
    who = f"by one of {', '.join(approvers)}, other than the author" if approvers else "by someone other than the author"
    return False, lines + [f"review-evidence: waiting for an approval on the head commit, {who}"]


# a problem sdd_config reports in [review], in the forms its load() and check_values() write them, and no other: a
# problem elsewhere that only echoes a value such as "review.x" (a [[roles.former]] role) is not one
REVIEW_PROBLEM = re.compile(r"^(?:sdd\.toml: )?(?:review\.|missing review\.|unknown key review\.|unknown section \[review\]$)")


class ConfigUnreadable(Exception):
    """sdd/sdd.toml on the base branch cannot be read or parsed, or its [review] has a problem: neither the approvers
    nor the exempt authors are known, so no approval can be judged (fail closed)."""


def review_config(path=None, root=None):
    """(exempt authors, approvers): review_roles() without the agent account and the holders."""
    return review_roles(path, root)[:2]


def review_roles(path=None, root=None):
    """(exempt authors, approvers, agent account, holders of [roles] god other than the approver), read from sdd/sdd.toml
    as committed at HEAD (the workflow checks out the base branch): the blob's bytes, decoded strictly, never the
    checked-out file, so a .gitattributes line (such as a working-tree-encoding) cannot change what is read. With no
    such blob (the pull request that adopts the kit, whose own sdd/sdd.toml the workflow writes out with git show) the
    file in the working tree is read; `path` reads that file instead (tests). Raises ConfigUnreadable when there is no
    file, when it is not UTF-8 or not TOML, or when sdd_config (load and check_values, no second validator) reports a
    problem in [review]: [review] not a table, an unknown key, a wrong type such as `approvers = "zintaen"` or a non-
    string entry, a malformed or repeated login, a bot exempt from approval, or an approver whose own pull requests
    could never be approved. The check then fails, whatever the approvals, rather than letting any non-author approval
    count. A problem outside [review] exempts nobody and keeps the approver list (RV6-F3, REC-AUDIT-004 F-137), so a
    broken base never widens who may approve. A base this refuses blocks the pull request that repairs it too: only a
    merge that bypasses the check repairs it. With a problem outside [review], the holders are [] (no comment path).
    """
    import sdd_config
    if path is None:
        raw = _blob(Path(root) if root else sdd_config.ROOT, "HEAD", CONFIG_REL)
        path = sdd_config.CONFIG_FILE
        where = f"HEAD:{CONFIG_REL}"
    else:
        path, raw = Path(path), None
        where = str(path)
    if raw is None:
        try:
            raw = path.read_bytes()
        except OSError as e:
            raise ConfigUnreadable(f"{where}: not found or unreadable ({e.strerror or e})") from None
    cfg, problems = _review_checked(raw, where)
    if problems:
        for p in problems: print(f"config: {p}")
        approvers = list(cfg["review"]["approvers"])
        print("config: problems outside [review] — no author is exempt from the approval; approvers kept: "
              + (", ".join(approvers) if approvers else "[] (any non-author approval counts, as configured)"))
        return [], approvers, cfg["roles"].get("agent_account", ""), []
    return (list(cfg["review"]["approval_optional_authors"]), list(cfg["review"]["approvers"]),
            cfg["roles"].get("agent_account", ""), sdd_config.holders(cfg["roles"]))


def _review_checked(raw, where):
    """(config, problems) of the bytes of an sdd/sdd.toml, through sdd_config's own load() and check_values(), read
    as review_config reads them. Raises ConfigUnreadable when they are not UTF-8 or not TOML, or when a problem is in
    [review]; the problems returned are all outside it."""
    import sdd_config
    with tempfile.TemporaryDirectory() as d:
        copy = Path(d) / "sdd.toml"   # the name REVIEW_PROBLEM expects in load()'s messages
        copy.write_bytes(raw)   # load() decodes strictly, as kit.py install does
        cfg, problems = sdd_config.load(copy)
    unread = [p for p in problems if "defaults used" in p]
    if unread:
        raise ConfigUnreadable(f"{where}: {unread[0]}")
    problems = problems + sdd_config.check_values(cfg, sdd_config.missing_keys(problems))[0]
    review = [p for p in problems if REVIEW_PROBLEM.search(p)]
    if review:
        raise ConfigUnreadable(f"{where}: [review] has a problem: {'; '.join(review)}")
    return cfg, problems


def optional_authors(path=None):
    """Authors exempt from the approval (see review_config)."""
    return review_config(path)[0]


# --- the kit's off setting (plan §23; REQ-KITOFF-02 to REQ-KITOFF-04) ----------------------------------------------
CONFIG_REL = "sdd/sdd.toml"
# what the review rule still covers while the kit is off, beside sdd/sdd.toml (proposal 35, REQ-KITOFF-03): the
# installer and every workflow file under .github/workflows/, not only the four an installed kit writes (revision
# v0.28, v0.10 proposal 3; kit-off-workflow-gap, T-MERGE01-03). Any of them can report a required check.
KIT_GUARDED = ("sdd/kit.py",)
GUARDED_DIR = ".github/workflows/"


def kit_guarded(path):
    """True when the review rule still covers a change of `path` while the kit is off (sdd/sdd.toml aside)."""
    return path in KIT_GUARDED or path.startswith(GUARDED_DIR)
OFF_SINCE = re.compile(r"off since ([0-9a-f]{40}|[0-9a-f]{64})")


def _run_git(root, *args):
    import sdd_config
    return sdd_config.run_git(root, *args, timeout=120)


def _git(root, *args):
    """stdout of one git command in `root`, or None when it fails."""
    out = _git_bytes(root, *args)
    return None if out is None else out.decode("utf-8", "replace")


def _git_bytes(root, *args):
    try:
        r = _run_git(root, *args)
    except (OSError, subprocess.SubprocessError):
        return None
    return r.stdout if r.returncode == 0 else None


class BlobUnreadable(ConfigUnreadable):
    """`rev` is readable and names the file, but git cannot read its object (a failed lazy fetch in a partial clone),
    or git cannot list its tree entry in a revision it reads (review round 7, L1)."""


def _blob(root, rev, rel):
    """The bytes of `rel` as committed in `rev` (a commit or a tree), or None when `rev` has no such file. Bytes, never
    text decoded leniently: kit.py and sdd_config decode them strictly, as `kit.py install` reads the file, so a
    byte that is not UTF-8 is read here as it will be read there. Any other failure (no git, `rev` unreadable, the
    blob missing from a partial clone that cannot fetch it) raises ConfigUnreadable: it is never taken for a file
    that is absent."""
    if _git_bytes(root, "cat-file", "-e", f"{rev}:{rel}") is None:
        if _git_bytes(root, "rev-parse", "--verify", "--quiet", f"{rev}^{{tree}}") is None:
            raise ConfigUnreadable(f"git cannot read {rev} in {root}")
        if _git_bytes(root, "rev-parse", "--verify", "--quiet", f"{rev}:{rel}") is not None:
            raise BlobUnreadable(f"git cannot read {rev}:{rel}")   # named in the tree, its object missing
        return None   # `rev` is readable and has no such path
    raw = _git_bytes(root, "cat-file", "blob", f"{rev}:{rel}")
    if raw is None:
        raise BlobUnreadable(f"git cannot read {rev}:{rel}")
    return raw


def _is_rev(rev):   # a revision git cannot read as an option
    return isinstance(rev, str) and bool(rev) and not rev.startswith("-") and not any(c.isspace() or c == "\0" for c in rev)


def kit_ref(names, root):
    """(revision, note) from kit.default_ref: where a check reads the kit's state when no revision is given. `names` are
    the working branch's names (sdd_config.working_branches). Without kit.py (a copy of the tools in a project), the kit is
    always on (kit_state), so the revision changes nothing."""
    try:
        import kit
    except ImportError:
        return "HEAD", None
    return kit.default_ref(Path(root), names)


def kit_state(ref="HEAD", root=None):
    """(commit, notes): the commit that turned the kit off when it is off on `ref`, else None (the kit is on); notes
    explain an "on" that a problem decided. Off needs all three: the configuration as committed at `ref` loads with no
    problem, sdd_config.kit_off() reads it as off, and kit.py's state() finds the commit that set it on `ref`'s
    first-parent history (it needs the whole history). Anything else is on, so the checks run in full."""
    import sdd_config
    root = Path(root) if root else sdd_config.ROOT
    if not _is_rev(ref):
        return None, [f"kit: {ref!r} is not a revision: the kit is on"]
    try:
        raw = _blob(root, ref, CONFIG_REL)
    except ConfigUnreadable as e:
        return None, [f"kit: {e}: the kit is on"]
    if raw is None:
        return None, []   # no configuration there (the pull request that adopts the kit): on
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / "sdd.toml"
        path.write_bytes(raw)   # load() decodes strictly: a file that is not UTF-8 has a problem, so the kit is on
        cfg, problems = sdd_config.load(path)
    if not sdd_config.kit_off(cfg):
        return None, []
    problems = problems + sdd_config.check_values(cfg, sdd_config.missing_keys(problems))[0]
    if problems:
        return None, [f"kit: [kit] off = true on {ref}, but the configuration there has a problem ({problems[0]}): "
                      "the kit is on"]
    try:
        import kit   # beside this file in the kit's own repository and in an installed release
        state = kit.state(root, root / CONFIG_REL, ref)
    except Exception as e:   # kit.py missing, a shallow clone, an unreadable history: on
        return None, [f"kit: [kit] off = true on {ref}, but the commit that set it was not found ({e}): the kit is on"]
    m = OFF_SINCE.fullmatch(state.strip())
    if not m:
        return None, [f"kit: sdd_config reads [kit] off = true on {ref}, kit.py reads {state.strip()!r}: the kit is on"]
    return m.group(1), []


_TABLE = re.compile(r"\s*\[\[?\s*([^\]]*?)\s*\]\]?\s*(?:#.*)?$")
_OFF_LINE = re.compile(r"\s*off\s*=")
_FINAL_NEWLINE = re.compile(r"\r?\n\Z")


def _without_off_lines(text):
    """The text less every off line of [kit]. Lines are TOML's, as kit.py's _toml_lines has them: split on "\n"
    alone (each kept with its end), so a U+2028 in a comment or a string is no line break here either."""
    out, table = [], None
    for line in re.split(r"(?<=\n)", text):
        bare = line[:-1] if line.endswith("\n") else line
        bare = bare[:-1] if bare.endswith("\r") else bare
        m = _TABLE.match(bare)
        if m:
            table = m.group(1)
        elif table == "kit" and _OFF_LINE.match(bare):
            continue
        out.append(line)
    return "".join(out)


def _text(data):
    """`data` (bytes, or text already) decoded strictly, as kit.py and sdd_config read the file; None when it is not
    UTF-8 (or missing)."""
    if isinstance(data, bytes):
        try:
            return data.decode("utf-8")
        except UnicodeDecodeError:
            return None
    return data


def only_off_changed(before, after):
    """True when two texts of sdd/sdd.toml differ in nothing but the [kit] off setting: equal once every off line of
    [kit] is dropped, and equal as parsed once kit.off is dropped (so a line that only looks like the setting, inside a
    multi-line string, still counts as a change). Each text must also hold the setting in its one accepted form and
    value, `off = true` or nothing: a change to another value (false, a string, a table) is a change of the
    configuration the review rule covers, since it breaks the base's configuration for every later check. A missing
    or unreadable text is a change, and so is one that is not UTF-8 (each may be given as the file's bytes). When the off
    line is added or removed, one newline at the end of the file may come or go with it: a file with no final newline
    needs one before the line can be added, and a revert takes both away (audit KO-4)."""
    import sdd_config
    before, after = _text(before), _text(after)
    if before is None or after is None:
        return False
    a, b = _without_off_lines(before), _without_off_lines(after)
    if a != b and ((a == before) == (b == after) or _FINAL_NEWLINE.sub("", a) != _FINAL_NEWLINE.sub("", b)):
        return False
    loads = sdd_config._toml_reader()[0]
    try:
        a, b = loads(before), loads(after)
    except Exception:
        return False
    for data, text in ((a, before), (b, after)):
        kit = data.get("kit")
        if kit is not None and not isinstance(kit, dict):
            return False
        if isinstance(kit, dict) and "off" in kit and kit["off"] is not True:
            return False
        if sdd_config._kit_off_problems(data, Path(CONFIG_REL), text):
            return False
        if isinstance(kit, dict):
            kit.pop("off", None)
    return a == b


def _git_rc(root, *args):
    """(exit code, stdout, stderr) of one git command in `root`; (None, "", "") when it cannot run."""
    try:
        r = _run_git(root, *args)
    except (OSError, subprocess.SubprocessError):
        return None, "", ""
    return r.returncode, r.stdout.decode("utf-8", "replace"), r.stderr.decode("utf-8", "replace")


class ConfigRefused(Exception):
    """The pull request would merge an sdd/sdd.toml that kit.py refuses, on a base that installs the kit."""


class ReviewRefused(ConfigRefused):
    """The pull request would merge an sdd/sdd.toml whose [review] review_config refuses (review round 4, M1)."""


class NotRegular(ConfigRefused):
    """The pull request would merge something at sdd/sdd.toml that is not a regular file: a symlink (mode 120000, a blob
    to git holding its target string), a directory or a submodule (review round 6, H1, L1). git show reads a symlink as
    its target string and the checkout reads the file it points to, so the two disagree: a symlink whose target is the
    file's text breaks what reads the checkout (the gate on a push, the weekly kit-update job, local tools), and one
    that points at a copy breaks what reads with git show (review-evidence, and the gate's install and kit-state
    steps) (review round 8, L1; review round 9, L4). For a directory or a submodule there is no file to read (git show
    prints a tree listing or fails) (review round 9, L2). So it is refused whatever the approvals, as governed_paths.py
    refuses one (review round 7, L2)."""


class ConfigUnfetched(ConfigRefused):
    """sdd/sdd.toml is among the changed paths but git cannot read its object (review round 5, M1), or git cannot list
    its tree entry in a revision it reads (review round 7, L1): neither refusal nor the off-line test can be judged, so
    the check fails and asks for a re-run; an approval does not change it."""


def pin_refusal(before, after):
    """Why kit.py would refuse `after`, the bytes of sdd/sdd.toml a pull request would merge, when `before` (the base's
    bytes) holds a pin kit.py accepts; else None (text is taken too, as UTF-8). kit.py's own reader decides, on the
    bytes as committed (read_pin: a strict UTF-8 decode, then _parse_kit), so a byte that is not UTF-8 is refused here
    as `kit.py install` refuses it: every
    later run of both checks installs the kit from the base branch's sdd/sdd.toml with the base's sdd/kit.py, so a
    pin or off setting it refuses stops them all at `kit.py install`, the pull request that repairs it included. A base
    with no pin kit.py accepts (the kit's own repository, which installs nothing) is not judged here."""
    if before is None:
        return None
    try:
        import kit
    except Exception:   # unreachable while off: kit_state needs kit.py too
        return None
    with tempfile.TemporaryDirectory() as d:
        path = Path(d) / "sdd.toml"
        as_bytes = lambda t: t.encode("utf-8") if isinstance(t, str) else t
        try:
            path.write_bytes(as_bytes(before))
            kit.read_pin(path)
        except kit.KitError:
            return None
        if after is None:
            return "this pull request deletes sdd/sdd.toml"
        try:
            path.write_bytes(as_bytes(after))
            kit.read_pin(path)
        except kit.KitError as e:
            return str(e).replace(str(path), CONFIG_REL)
    return None


def review_refusal(before, after):
    """Why review_config would refuse `after`, the bytes of sdd/sdd.toml a pull request would merge (a [review] problem,
    or a file it cannot read: not UTF-8, not TOML, or without tomllib outside the TOML subset; or no file at all), when
    `before` (the base's bytes) is one it reads; else None. After such a merge every later run of review-evidence fails,
    the pull request that repairs it included (review round 4, M1; round 5, L2)."""
    if before is None:
        return None   # no base configuration to keep (the pull request that adopts the kit)
    before, after = (t.encode("utf-8") if isinstance(t, str) else t for t in (before, after))
    with contextlib.redirect_stdout(io.StringIO()):   # its notes on problems outside [review] are not this check's
        try:
            _review_checked(before, "")
        except ConfigUnreadable:
            return None   # the base itself is refused: review_config fails this run before anything is judged
        if after is None:
            return "this pull request deletes sdd/sdd.toml"   # review round 5, L2: the next run would find no file
        try:
            _review_checked(after, CONFIG_REL)
        except ConfigUnreadable as e:
            # any file it cannot read, valid TOML outside the subset read without tomllib included: the next run of
            # review_config on this interpreter would fail on it as the base, so it is refused, never left unjudged
            return str(e)
    return None


REGULAR = ("100644", "100755")


def _entry(root, rev, rel):
    """(mode, type) of `rel`'s tree entry in `rev` (a commit or a tree), as `git ls-tree` names them, or None when `rev`
    has no such path. Read from the tree alone, so a blob a partial clone cannot fetch still shows here. Raises
    ConfigUnreadable when git cannot read `rev`; BlobUnreadable when `rev` reads as a tree but `git ls-tree` fails
    on it all the same (an error or a timeout), so the caller asks for a re-run rather than taking it for a
    revision git cannot read (review round 7, L1)."""
    out = _git_bytes(root, "ls-tree", "-z", "--full-tree", rev, "--", rel)
    if out is None:
        if _git_bytes(root, "rev-parse", "--verify", "--quiet", f"{rev}^{{tree}}") is not None:
            raise BlobUnreadable(f"git cannot list {rel} in {rev}")
        raise ConfigUnreadable(f"git cannot read {rev} in {root}")
    for rec in out.split(b"\0"):
        meta, _, name = rec.partition(b"\t")
        if name.decode("utf-8", "replace") == rel:
            mode, kind = meta.decode("ascii", "replace").split()[:2]
            return mode, kind
    return None


def _guarded_in(root, changed, before_rev, after_rev, base_rev=None):
    """The guarded paths among `changed` (sdd/sdd.toml only when more than its off line changed between the two, its
    mode included: 100644 to 100755 is a change). Raises NotRegular when what `after_rev` holds at sdd/sdd.toml is not
    a regular file (a symlink, a directory, a submodule), read from its tree entry before any blob; ConfigRefused when
    the sdd/sdd.toml of `after_rev` is one kit.py refuses (pin_refusal), or one whose [review] review_config refuses
    (review_refusal), both judged against the base tip `base_rev` (default `before_rev`): the file that decides the
    next run (review round 5, L1). ConfigUnfetched when git cannot read the object of a regular file it names, or
    cannot list the tree entry of a revision it reads (review round 7, L1); ConfigUnreadable when git cannot read a
    revision. A directory or a submodule at sdd/sdd.toml in `before_rev` or `base_rev` reads as no file there."""
    out = sorted(p for p in changed if kit_guarded(p))
    if CONFIG_REL in changed:
        read = lambda rev, entry: _blob(root, rev, CONFIG_REL) if entry is not None and entry[1] == "blob" else None
        base_same = base_rev in (None, before_rev)
        try:
            after_entry = _entry(root, after_rev, CONFIG_REL)
            if after_entry is not None and (after_entry[1] != "blob" or after_entry[0] not in REGULAR):
                mode, kind = after_entry
                raise NotRegular(f"{CONFIG_REL} is not a regular file (mode {mode} {kind})")
            before_entry = _entry(root, before_rev, CONFIG_REL)
            base_entry = before_entry if base_same else _entry(root, base_rev, CONFIG_REL)
            before, after = read(before_rev, before_entry), read(after_rev, after_entry)
            base = before if base_same else read(base_rev, base_entry)
        except BlobUnreadable as e:
            raise ConfigUnfetched(f"cannot read {CONFIG_REL} to judge this pull request: {e}; re-run") from None
        refusal = pin_refusal(base, after)
        if refusal:
            raise ConfigRefused(refusal)
        refusal = review_refusal(base, after)
        if refusal:
            raise ReviewRefused(refusal)
        if before_entry != after_entry or not only_off_changed(before, after):
            out.append(CONFIG_REL)
    return out


def guarded_changes(base, head, root=None):
    """The paths the review rule still covers while the kit is off that merging the pull request would change on the
    base, sorted; None when git cannot tell (a conflict included). What lands is judged: the merge of head into the base
    tip (`git merge-tree --write-tree`) against the base tip, so a criss-cross history cannot hide a change; a conflict
    (exit 1) or any other failure of it gives None. On a git without --write-tree (before 2.38, whose merge-tree reads
    --write-tree as a revision and exits 128 with `unknown rev --write-tree`), a guarded path counts as changed when
    head's copy differs from its copy at any merge base, and the refusals (kit.py's, review_config's, a path that is not
    a regular file) judge head's own sdd/sdd.toml, not the file the merge would land: a change the base branch made
    since the merge base that the merge would combine with head's is not seen by them (review round 6, L3). Raises
    ConfigRefused when the sdd/sdd.toml that would land (head's, on the fallback) is one kit.py, or review_config,
    refuses, or is not a regular file."""
    import sdd_config
    root = Path(root) if root else sdd_config.ROOT
    try:
        return _guarded_changes(base, head, root)
    except ConfigUnreadable:
        return None   # git cannot read a revision: it cannot tell, and the rule applies


def _guarded_changes(base, head, root):
    if not (_is_rev(base) and _is_rev(head)):
        return None
    tip = _git(root, "rev-parse", "--verify", "--quiet", f"{base}^{{commit}}")
    if tip is None or _git(root, "rev-parse", "--verify", "--quiet", f"{head}^{{commit}}") is None:
        return None
    tip = tip.strip()
    rc, out, err = _git_rc(root, "merge-tree", "--write-tree", tip, head)
    if rc == 0:
        tree = out.split("\n", 1)[0].strip()
        names = _git(root, "diff", "--name-only", "--no-renames", "-z", tip, tree, "--")
        if not tree or names is None:
            return None
        return sorted(_guarded_in(root, {n for n in names.split("\0") if n}, tip, tree))
    import sdd_config
    if not sdd_config.no_write_tree(rc, err):
        # a conflict (1), no git (None) or any other failure (a 128 with another message, such as a failed lazy
        # fetch, included): the rule applies; only a git before 2.38, which reads --write-tree as a revision and
        # exits 128 with `unknown rev --write-tree`, takes the fallback (review round 10, L2; round 11, M1)
        return None
    bases = (_git(root, "merge-base", "--all", tip, head) or "").split()
    if not bases:
        return None
    out = set()
    for mb in bases:
        names = _git(root, "diff", "--name-only", "--no-renames", "-z", mb, head, "--")
        if names is None:
            return None
        out.update(_guarded_in(root, {n for n in names.split("\0") if n}, mb, head, tip))
    return sorted(out)


def judge(since, author, head, exempt, approvers, reviews, guarded, agent="", dangerous=None, commits=None, holders=(),
          comments=None):
    """(passed, lines) for a pull request, given the kit's state `since` (None = on). `reviews`, `guarded`,
    `dangerous` and `comments` are callables, asked only when the answer needs them. While the kit is off, a pull
    request of the agent account that changes nothing guarded is still asked for its dangerous changes (REQ-MERGE-01,
    T-MERGE01-02), and a pull request of any exempt author for its commits (REQ-MERGE-02, T-MERGE01-11: "the same while
    the kit is off"). An author who is not exempt is asked for neither. A holder's independent-review comment counts
    only when the pull request changes nothing guarded (REQ-MERGE-05)."""
    if since is None:
        return decide(reviews(), author, head, exempt, approvers, agent, dangerous, commits, holders, comments)
    try:
        g = guarded()
    except ConfigUnfetched as e:
        return False, [f"kit off since {since}, but review-evidence {e}",
                       "review-evidence: failed — this pull request changes sdd/sdd.toml and git could not read the file, "
                       "so whether it may merge cannot be judged; re-run this check (an approval does not change this)"]
    except NotRegular as e:
        return False, [f"kit off since {since}, but review-evidence refuses sdd/sdd.toml as this pull request would "
                       f"merge it: {e}",
                       "review-evidence: failed — git show reads a symlink as its target string and the checkout reads "
                       "the file it points to, so the two disagree: a symlink whose target is the file's text breaks what "
                       "reads the checkout (the gate on a push, the weekly kit-update job, local tools), and one that "
                       "points at a copy breaks what reads with git show (review-evidence, and the gate's install and "
                       "kit-state steps); for a directory or a submodule there is no file to read (git show prints a "
                       "tree listing or fails); make it a regular file in this pull request (an approval does not "
                       "change this)"]
    except ReviewRefused as e:
        return False, [f"kit off since {since}, but review-evidence refuses sdd/sdd.toml as this pull request would "
                       f"merge it: {e}",
                       "review-evidence: failed — after this merge every run of review-evidence reads its approvers and "
                       "exempt authors from the base branch's sdd/sdd.toml and would fail, on every pull request, the one "
                       "that repairs it included; fix sdd/sdd.toml in this pull request (an approval does not change this)"]
    except ConfigRefused as e:
        return False, [f"kit off since {since}, but kit.py refuses sdd/sdd.toml as this pull request would merge it: {e}",
                       "review-evidence: failed — after this merge every run of the gate and of review-evidence installs "
                       "the kit from the base branch's sdd/sdd.toml and would stop at `kit.py install`, on every pull "
                       "request, the one that repairs it included; fix sdd/sdd.toml in this pull request (an approval "
                       "does not change this)"]
    if g == []:
        is_exempt = author.casefold() in {a.casefold() for a in exempt}
        notes = []
        lost = (agent_exception(author, agent, dangerous, holders if is_exempt else (), head, comments, notes)
                + (commits_exception(author, commits, approvers) if is_exempt else []))
        if lost:
            passed, lines = decide(reviews(), author, head, [], approvers)
            who = "the agent account" if is_agent(author, agent) else "an exempt author"
            return passed, [f"kit off since {since}, but this pull request is by {who}, and the exceptions to its "
                            "exemption hold while the kit is off (REQ-MERGE-01, REQ-MERGE-02)"] + lost + lines
        return True, [f"kit off since {since}: the kit is off in this repository, and this pull request changes nothing "
                      "the review rule still covers while it is off"] + notes + [f"review-evidence: passed — kit off since {since}"]
    what = "git cannot tell what this pull request changes" if g is None else f"this pull request changes {', '.join(g)}"
    passed, lines = decide(reviews(), author, head, [], approvers)
    return passed, [f"kit off since {since}, but {what}: the project's review rule applies, with no author exempt"] + lines


def fetch_commits(repo, pr):
    """The pull request's commits, every page, as the API lists them (oldest first)."""
    out = subprocess.run(["gh", "api", "--paginate", f"repos/{repo}/pulls/{pr}/commits?per_page=100", "--jq", ".[]"],
                         capture_output=True, text=True, check=True, timeout=120).stdout
    return [json.loads(line) for line in out.split("\n") if line.strip()]


def event_commits():
    """pull_request.commits of the event that started the run (GITHUB_EVENT_PATH), or None when it cannot be read. A
    re-run keeps the event of its first run."""
    try:
        with open(os.environ["GITHUB_EVENT_PATH"], encoding="utf-8") as f:
            n = json.load(f)["pull_request"]["commits"]
    except (KeyError, OSError, ValueError, TypeError):
        return None
    return n if isinstance(n, int) and not isinstance(n, bool) else None


def fetch_comments(repo, pr):
    """The pull request's issue comments, every page, as the API lists them (oldest first): the independent-review
    comment of a holder is an issue comment, not a review (REQ-MERGE-05)."""
    out = subprocess.run(["gh", "api", "--paginate", f"repos/{repo}/issues/{pr}/comments?per_page=100", "--jq", ".[]"],
                         capture_output=True, text=True, check=True, timeout=120).stdout
    return [json.loads(line) for line in out.split("\n") if line.strip()]


def fetch_reviews(repo, pr):
    out = subprocess.run(["gh", "api", "--paginate", f"repos/{repo}/pulls/{pr}/reviews", "--jq", ".[]"],
                         capture_output=True, text=True, check=True).stdout
    return [json.loads(line) for line in out.split("\n") if line.strip()]


def main(argv=None):
    argv = sys.argv[1:] if argv is None else list(argv)
    if argv[:1] == ["--kit-state"]:
        if not (len(argv) == 1 or (len(argv) == 3 and argv[1] == "--ref")):
            print("usage: review_evidence.py --kit-state [--ref REF]", file=sys.stderr)
            return 2
        since, notes = kit_state(argv[2] if len(argv) == 3 else "HEAD")
        for n in notes: print(n, file=sys.stderr)
        print(f"off since {since}" if since else "on")
        return 0
    repo, pr, author, head = (os.environ[k] for k in ("REPO", "PR", "AUTHOR", "HEAD"))
    since, notes = kit_state("HEAD")   # the workflow checks out the base branch: its configuration and history
    for n in notes: print(n)
    try:
        exempt, approvers, agent, holders = review_roles()
    except ConfigUnreadable as e:
        print(f"config: {e}")
        print("review-evidence: failed — sdd/sdd.toml on the base branch cannot be read, or its [review] has a "
              "problem, so neither its approvers nor its exempt authors are known and no approval can be judged; "
              "repair it on the base branch (a merge that bypasses this check is the only way in)")
        return 1
    passed, lines = judge(since, author, head, exempt, approvers, lambda: fetch_reviews(repo, pr),
                          lambda: guarded_changes("HEAD", head), agent, lambda: dangerous_changes("HEAD", head),
                          lambda: foreign_commits(author, head, event_commits(), lambda: fetch_commits(repo, pr)),
                          holders, lambda: fetch_comments(repo, pr))
    for line in lines: print(line)
    return 0 if passed else 1


if __name__ == "__main__":
    import sdd_config
    sdd_config.show_each_letter()
    sys.exit(main())
