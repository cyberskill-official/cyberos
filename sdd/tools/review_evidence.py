#!/usr/bin/env python3
"""Required check `review-evidence` (DEC-070; REC-AUDIT-002 F-05; review-depth-standard).

A pull request into impl/first-wave passes only when, for its current head commit, at least one person other than
its author has approved it with a review whose text contains a line

    Checked: <what was examined, at least 15 characters>

Only each reviewer's latest decisive review counts (approve / request changes / dismissed). An approval on an older
commit does not count. An approval that still contains an unfilled template placeholder (text in angle brackets with
a space, such as `<paste my actual output>` or `<resolved / still open>`) does not count either (PRG-239). Run by .github/workflows/review-evidence.yml from the BASE branch's copy of this file, so a
pull request cannot change the rule that judges it. Standard library only.

  REPO=owner/name PR=123 AUTHOR=login HEAD=<sha> GH_TOKEN=… python3 sdd/tools/review_evidence.py
"""
import json, os, re, subprocess, sys

MIN_CHECKED = 15
CHECKED = re.compile(r"^\s*\**\s*Checked\s*:\s*\**\s*(.+?)\s*$", re.M | re.I)
# an unfilled template slot: <lowercase words with a space>, never an HTML tag (no attributes, no '=' or quotes)
PLACEHOLDER = re.compile(r"<[a-z][^<>\n=\"']*\s[^<>\n=\"']*>")


def verdict(reviews, author, head):
    """reviews: GitHub review objects in chronological order. Returns (passing [(login, text)], problems [str])."""
    latest = {}
    for r in reviews:
        if r.get("state") in ("APPROVED", "CHANGES_REQUESTED", "DISMISSED"):
            latest[(r.get("user") or {}).get("login")] = r
    passing, problems = [], []
    for login, r in latest.items():
        if not login or login == author or r["state"] != "APPROVED":
            continue
        if r.get("commit_id") != head:
            problems.append(f"{login}: approval is on {str(r.get('commit_id'))[:8]}, not on the head commit {head[:8]} — approve again")
            continue
        m = CHECKED.search(r.get("body") or "")
        if not m or len(m.group(1)) < MIN_CHECKED:
            problems.append(f"{login}: approval has no 'Checked: …' line saying what was examined (at least {MIN_CHECKED} characters)")
            continue
        slot = PLACEHOLDER.search(r.get("body") or "")
        if slot:
            problems.append(f"{login}: approval still contains an unfilled template placeholder {slot.group(0)!r} — fill it in and approve again")
            continue
        passing.append((login, m.group(1)))
    return passing, problems


def main():
    repo, pr, author, head = (os.environ[k] for k in ("REPO", "PR", "AUTHOR", "HEAD"))
    out = subprocess.run(["gh", "api", "--paginate", f"repos/{repo}/pulls/{pr}/reviews", "--jq", ".[]"],
                         capture_output=True, text=True, check=True).stdout
    reviews = [json.loads(line) for line in out.splitlines() if line.strip()]
    passing, problems = verdict(reviews, author, head)
    for login, text in passing: print(f"ok: {login} — Checked: {text}")
    for p in problems: print(f"not counted: {p}")
    if passing:
        print("review-evidence: passed"); return 0
    print("review-evidence: waiting for an approval on the head commit, by someone other than the author, with a 'Checked: …' line")
    return 1


if __name__ == "__main__":
    sys.exit(main())
