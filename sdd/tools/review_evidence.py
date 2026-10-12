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

  REPO=owner/name PR=123 AUTHOR=login HEAD=<sha> GH_TOKEN=… python3 <tools>/review_evidence.py
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository)
"""
import json, os, re, subprocess, sys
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


def decide(reviews, author, head, optional_authors, approvers=()):
    """(passed, lines): the check's verdict and the log lines explaining it."""
    passing, problems = verdict(reviews, author, head, approvers)
    lines = [f"ok: {login} — {text}" for login, text in passing] + [f"not counted: {p}" for p in problems]
    if author.casefold() in {a.casefold() for a in optional_authors}:
        return True, lines + [f"review-evidence: passed — approval optional for {author} ([review] approval_optional_authors); a human review happens on request"]   # C-37 v0.6, DEC-086
    if passing:
        return True, lines + ["review-evidence: passed"]
    who = f"by one of {', '.join(approvers)}, other than the author" if approvers else "by someone other than the author"
    return False, lines + [f"review-evidence: waiting for an approval on the head commit, {who}"]


def review_config(path=None):
    """(exempt authors, approvers), read from sdd/sdd.toml as on the base branch (the workflow checks out the base branch).
    Fails closed (RV6-F3): a missing file, or any configuration problem, exempts nobody. A problem outside [review]
    keeps the approver list, so a broken base never widens who may approve (REC-AUDIT-004 F-137); only when [review]
    itself is unreadable (the file is missing or not TOML, or a [review] value is wrong) is the list not applied (any
    non-author approval counts): a broken base configuration must not block the pull request that repairs it, and a
    pull request cannot break it on the base, because its own records check fails first."""
    import sdd_config
    path = Path(path) if path else sdd_config.CONFIG_FILE
    if not path.exists():
        print(f"config: {path.name} not found — no author is exempt from the approval; any non-author approval counts"); return [], []
    cfg, problems = sdd_config.load(path)
    problems = problems + sdd_config.check_values(cfg, sdd_config.missing_keys(problems))[0]
    if problems:
        for p in problems: print(f"config: {p}")
        review_broken = [p for p in problems if "review." in p or "defaults used" in p]
        if review_broken:
            print("config: [review] itself has a problem — no author is exempt from the approval; any non-author approval counts"); return [], []
        approvers = list(cfg["review"]["approvers"])
        print("config: problems outside [review] — no author is exempt from the approval; approvers kept: "
              + (", ".join(approvers) if approvers else "[] (any non-author approval counts, as configured)"))
        return [], approvers
    return list(cfg["review"]["approval_optional_authors"]), list(cfg["review"]["approvers"])


def optional_authors(path=None):
    """Authors exempt from the approval (see review_config)."""
    return review_config(path)[0]


def main():
    repo, pr, author, head = (os.environ[k] for k in ("REPO", "PR", "AUTHOR", "HEAD"))
    out = subprocess.run(["gh", "api", "--paginate", f"repos/{repo}/pulls/{pr}/reviews", "--jq", ".[]"],
                         capture_output=True, text=True, check=True).stdout
    reviews = [json.loads(line) for line in out.splitlines() if line.strip()]
    exempt, approvers = review_config()
    passed, lines = decide(reviews, author, head, exempt, approvers)
    for line in lines: print(line)
    return 0 if passed else 1


if __name__ == "__main__":
    sys.exit(main())
