#!/usr/bin/env python3
"""Release names YEAR.MONTH.BUILD (T-VER01-01; spec §22 REQ-VER-01, REQ-VER-02, REQ-VER-04; plan §20; DEC-305, DEC-313).

One check for every module's release tools: the SDD application (tags sdd-v*), the kit (kit-v*) and the shells (apps-v*).

  python3 sdd/tools/release_names.py check --module sdd|kit|apps --name NAME --published FILE [--message FILE] [--at ISO]
      run the checks the release workflow runs, before the holder pushes a release tag (a tag cannot be moved, DEC-247):
      NAME is YEAR.MONTH.BUILD or YEAR.MONTH.BUILD-candidate.N (without the tag's prefix); FILE lists the module's
      published releases, one tag name per line (a release whose release workflow run succeeded); --message is the
      annotated tag's message, whose first line must begin "Operator action:"; --at is the build's clock (default now).
      The published list, as the workflows read it (repository and workflow file of the module: sdd-release.yml,
      kit-release.yml):
        gh api --paginate "repos/OWNER/REPO/actions/workflows/sdd-release.yml/runs?event=push&status=success" \\
          --jq '.workflow_runs[].head_branch' > published.txt
      Exit 0 with no problem, 1 with one line per problem.

The checks (name_problems): the form (three whole numbers, no leading zero; a candidate suffix -candidate.N, N 1 to
999999); the month 1 to 12; BUILD exactly one above the module's newest published release in this form (1 with none);
YEAR.MONTH equal to the UTC month of `built_at` for the build's first candidate, or for a release of a build with no
published candidate (the kit builds no candidates: its release build is its first candidate), and otherwise equal to the
name of that build's first published candidate, so every candidate and the release of a build share its name. Tags of
the old form (X.Y.Z with X below FIRST_YEAR) are read and ignored for the counter; nothing is renamed. Because the
counter reads published releases only, a refused tag uses up no BUILD number, and a refused candidate is retried as the
next candidate number of the same build. Standard library only (Python 3.10+).
"""
import argparse, re, sys
from datetime import datetime, timezone
from pathlib import Path

PREFIX = {"sdd": "sdd-v", "kit": "kit-v", "apps": "apps-v"}
CANDIDATES = {"sdd": True, "kit": False, "apps": True}   # the kit builds no candidates (REQ-VER-01 (P))
NAME_RE = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(?:-candidate\.([1-9][0-9]{0,5}))?")
FIRST_YEAR = 2026   # a name whose first number is below this is the old X.Y.Z form (kit-v0.2.0, sdd-v1.0.0-candidate.3)
OPERATOR = "Operator action:"


def parse(name):
    """(year, month, build, candidate N or None) of a name in this form, else None (the old form included)."""
    m = NAME_RE.fullmatch(name or "")
    if not m or int(m.group(1)) < FIRST_YEAR: return None
    return int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4)) if m.group(4) else None


def name_problems(module, name, tags, built_at):
    """The reasons `name` may not be built now by `module`, [] when it may. `tags` are the module's published releases
    (tag names with or without the module's prefix; other modules' and the old form's are ignored, and so is `name`
    itself, so a re-run reads the same list); `built_at` is the build's clock (an aware datetime, read in UTC)."""
    if module not in PREFIX: return [f"unknown module {module!r} (sdd, kit or apps)"]
    m = NAME_RE.fullmatch(name or "")
    if not m: return [f"{name!r} is not YEAR.MONTH.BUILD or YEAR.MONTH.BUILD-candidate.N (whole numbers, no leading zero)"]
    year, month, build = int(m.group(1)), int(m.group(2)), int(m.group(3))
    cand = int(m.group(4)) if m.group(4) else None
    out = []
    if year < FIRST_YEAR: out.append(f"{name}: YEAR {year} is before {FIRST_YEAR}; that is the old X.Y.Z form, which no release takes any more")
    if not 1 <= month <= 12: out.append(f"{name}: the month {month} is not 1 to 12")
    if cand is not None and not CANDIDATES[module]: out.append(f"{name}: the {module} builds no candidates; its release build is its first candidate")
    prefix, seen = PREFIX[module], []
    for t in tags:
        t = t.strip()
        if t.startswith(prefix): t = t[len(prefix):]   # another module's tag is not a bare name, so parse drops it
        p = parse(t)
        if p and t != name: seen.append(p)
    newest = max((b for _, _, b, c in seen if c is None), default=0)
    if build != newest + 1:
        out.append(f"{name}: BUILD must be {newest + 1}, one above the newest published {module} release in this form" +
                   (f" (build {newest})" if newest else " (none yet)"))
    firsts = sorted((c, y, mo) for y, mo, b, c in seen if b == build and c is not None)
    if firsts:
        _, y, mo = firsts[0]
        if (year, month) != (y, mo):
            out.append(f"{name}: build {build}'s first published candidate is named {y}.{mo}.{build}; its candidates and release keep that name")
    else:
        utc = built_at.astimezone(timezone.utc)
        if (year, month) != (utc.year, utc.month):
            out.append(f"{name}: YEAR.MONTH must be the build's month in UTC, {utc.year}.{utc.month}, for the first candidate of a build"
                       + (" (the kit's release build is its first candidate)" if module == "kit" else ""))
    return out


def operator_line(message):
    """The operator-action line: the first line of the annotated tag's message, which must begin "Operator action:" and
    say more (REQ-VER-02). Raises ValueError otherwise."""
    first = (message or "").lstrip("﻿").split("\n", 1)[0].strip()
    if not first.startswith(OPERATOR) or not first[len(OPERATOR):].strip():
        raise ValueError(f"the tag's message must begin with a line \"{OPERATOR} …\" saying whether the operator acts before "
                         f"upgrading, after it or not at all, and why (REQ-VER-02); its first line is {first[:80]!r}")
    return first


def read_lines(path):
    return [l.strip() for l in Path(path).read_text(encoding="utf-8").splitlines() if l.strip()]


def main(argv=None):
    ap = argparse.ArgumentParser(description="Check a release name YEAR.MONTH.BUILD and its tag message.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    c = sub.add_parser("check")
    c.add_argument("--module", required=True, choices=sorted(PREFIX))
    for k in ("--name", "--published"): c.add_argument(k, required=True)
    c.add_argument("--message", help="the annotated tag's message (the holder passes it before pushing the tag)")
    c.add_argument("--at", help="the build's clock, ISO 8601 with an offset (default: now)")
    a = ap.parse_args(argv)
    try:
        at = datetime.fromisoformat(a.at) if a.at else datetime.now(timezone.utc)
        if at.tzinfo is None: raise ValueError("--at needs an offset (Z or +07:00)")
        problems = name_problems(a.module, a.name, read_lines(a.published), at)
        if a.message:
            try: operator_line(Path(a.message).read_text(encoding="utf-8"))
            except ValueError as e: problems.append(str(e))
    except (OSError, ValueError) as e:
        problems = [str(e)]
    for p in problems: print(f"release_names: {p}", file=sys.stderr)
    if not problems: print(f"release_names: {PREFIX[a.module]}{a.name} may be tagged")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
