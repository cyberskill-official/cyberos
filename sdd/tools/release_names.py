#!/usr/bin/env python3
"""Release names YEAR.MONTH.BUILD (T-VER01-01; spec §22 REQ-VER-01, REQ-VER-02, REQ-VER-04; plan §20; DEC-305, DEC-313).

One check for every module's release tools: the SDD application (tags sdd-v*), the kit (kit-v*) and the shells (apps-v*).

  python3 sdd/tools/release_names.py check --module sdd|kit|apps --name NAME --published FILE --message FILE [--at ISO]
      run the checks the release workflow runs, before the holder pushes a release tag (a published tag never moves, DEC-247, DEC-325):
      NAME is YEAR.MONTH.BUILD or YEAR.MONTH.BUILD-candidate.N (without the tag's prefix); FILE lists the module's
      published releases, one tag name per line (a release whose release workflow run succeeded); --message is the
      annotated tag's message, whose first line must begin "Operator action:"; --at is the build's clock (default now).
{published_list}      Exit 0 with no problem, 1 with one line per problem.
  python3 sdd/tools/release_names.py shell-tag < TAGS
      of the apps-v* tags on the commit checked out (stdin, one per line), the one a shell build takes: the highest
      candidate number of the newest build, so the next candidate on the same commit takes its own build (T-VER01-04).
      The owner pushes a refused candidate again under the number that the check expects, after he deletes its tag; he
      pushes a failed candidate of the SDD application again under the same number, after he deletes its tag (REQ-VER-04)
  python3 sdd/tools/release_names.py shell-version --tag TAG [--published FILE] [--at ISO]
      print the shells' build settings for an apps-v*-candidate.N tag: MARKETING_VERSION=YEAR.MONTH.BUILD (no candidate
      suffix) CURRENT_PROJECT_VERSION=BUILD.N; with --published, the name check first (REQ-VER-04)

What "published" means, per module (the one definition; the approved text names a release list that does not exist yet
for two of them, open item ver01-published-source): sdd and kit, a tag whose run of its release workflow ended in success,
read from the run list (`status=success`); the kit's run ends with its publish job, the SDD's with its verify job until the
release channel of T-DIST01-12 adds publishing (so until then a published SDD release is a successful sdd-release run). A
deleted run drops out of the list. apps, every apps-v* tag in git: the shells have no release workflow; a shell release is
marked by the tag apps-vYEAR.MONTH.BUILD on its promoted candidate's commit, which builds nothing (open item
ver01-shell-release-build).

The checks (name_problems): the form (three whole numbers, no leading zero; a candidate suffix -candidate.N, N 1 to
999999); the month 1 to 12; BUILD exactly one above the module's newest published release in this form (1 with none);
YEAR.MONTH equal to the UTC month of `built_at` for the build's first candidate, or for a release of a build with no
published candidate (the kit builds no candidates: its release build is its first candidate), and otherwise equal to the
name of that build's first published candidate, so every candidate and the release of a build share its name. Tags of
the old form (X.Y.Z with X below FIRST_YEAR) are read and ignored for the counter; nothing is renamed. Because the
counter reads published releases only, a refused tag uses up no BUILD number. The number N of a candidate is exactly one
above the newest published candidate of its build, or 1 when the build has none (T-STATE02-07, REQ-VER-04). The owner of
the repository pushes a refused candidate again under the number that the check expects: the same number, unless that
number caused the refusal. He pushes a candidate of the SDD application whose release run did not succeed again under the
same number. He deletes the old tag first and records each deletion. Each refusal begins with its code, [release:<code>], before its sentence (DEC-540
Q4; ver01-review-lows L-6). Standard library only (Python 3.10+).
"""
import argparse, textwrap, re, sys

# How the workflows read the published list (repository and workflow file of the module): the docstring and the help of
# `check` print this one text (kitfollow-review-lows: the help no longer slices the docstring)
PUBLISHED_LIST = """      The published list, as the workflows read it (repository and workflow file of the module: sdd-release.yml,
      kit-release.yml):
        gh api --paginate "repos/OWNER/REPO/actions/workflows/sdd-release.yml/runs?event=push&status=success" \\
          --jq '.workflow_runs[].head_branch' > published.txt
"""
__doc__ = __doc__.replace("{published_list}", PUBLISHED_LIST)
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
    if module not in PREFIX: return [f"[release:unknown_module] unknown module {module!r} (sdd, kit or apps)"]
    m = NAME_RE.fullmatch(name or "")
    if not m: return [f"[release:bad_form] {name!r} is not YEAR.MONTH.BUILD or YEAR.MONTH.BUILD-candidate.N (whole numbers, no leading zero)"]
    year, month, build = int(m.group(1)), int(m.group(2)), int(m.group(3))
    cand = int(m.group(4)) if m.group(4) else None
    out = []
    if year < FIRST_YEAR: out.append(f"[release:old_form] {name}: YEAR {year} is before {FIRST_YEAR}; that is the old X.Y.Z form, which no release takes any more")
    if not 1 <= month <= 12: out.append(f"[release:bad_month] {name}: the month {month} is not 1 to 12")
    if cand is not None and not CANDIDATES[module]: out.append(f"[release:no_candidates] {name}: the {module} builds no candidates; its release build is its first candidate")
    prefix, seen = PREFIX[module], []
    for t in tags:
        t = t.strip()
        if t.startswith(prefix): t = t[len(prefix):]   # another module's tag is not a bare name, so parse drops it
        p = parse(t)
        if p and t != name: seen.append(p)
    newest = max((b for _, _, b, c in seen if c is None), default=0)
    if build != newest + 1:
        out.append(f"[release:wrong_build] {name}: BUILD must be {newest + 1}, one above the newest published {module} release in this form" +
                   (f" (build {newest})" if newest else " (none yet)"))
    firsts = sorted((c, y, mo) for y, mo, b, c in seen if b == build and c is not None)
    if firsts:
        _, y, mo = firsts[0]   # the lowest number: the first candidate gives the build its name
        if (year, month) != (y, mo):
            out.append(f"[release:wrong_name] {name}: build {build}'s first published candidate is named {y}.{mo}.{build}; its candidates and release keep that name")
    else:
        utc = built_at.astimezone(timezone.utc)
        if (year, month) != (utc.year, utc.month):
            out.append(f"[release:wrong_month] {name}: YEAR.MONTH must be the build's month in UTC, {utc.year}.{utc.month}, for the first candidate of a build"
                       + (" (the kit's release build is its first candidate)" if module == "kit" else ""))
    # the number is judged only for the build that the check expects: a wrong BUILD has no expected number of its own
    if cand is not None and CANDIDATES[module] and build == newest + 1:
        last = firsts[-1][0] if firsts else 0
        if cand != last + 1:
            out.append(f"[release:wrong_candidate] {name}: the candidate number must be {last + 1}, " +
                       (f"one above the newest published candidate of build {build} (candidate {last})" if last else f"because build {build} has no published candidate"))
    return out


def operator_line(message):
    """The operator-action line: the first line of the annotated tag's message, which must begin "Operator action:" and
    say more (REQ-VER-02). Raises ValueError otherwise."""
    first = (message or "").lstrip("﻿").split("\n", 1)[0].strip()
    if not first.startswith(OPERATOR) or not first[len(OPERATOR):].strip():
        raise ValueError(f"[release:no_operator_line] the tag's message must begin with a line \"{OPERATOR} …\" saying whether the operator acts before "
                         f"upgrading, after it or not at all, and why (REQ-VER-02); its first line is {first[:80]!r}")
    return first


def parse_at(text):
    """The build's clock from ISO 8601 with an offset ("Z" too, which Python 3.10's fromisoformat does not read), else now."""
    if not text: return datetime.now(timezone.utc)
    try: at = datetime.fromisoformat(text[:-1] + "+00:00" if text.endswith("Z") else text)
    except ValueError: raise ValueError(f"[release:bad_at] --at {text} is not an ISO 8601 time") from None
    if at.tzinfo is None: raise ValueError(f"[release:bad_at] --at {text} needs an offset (Z or +07:00)")
    return at


def shell_tag(tags):
    """Of the apps-v* tags on one commit, the candidate a shell build takes: the newest build's highest candidate number."""
    got = [(p[2], p[3], t) for t in (x.strip() for x in tags) if t.startswith(PREFIX["apps"])
           for p in [parse(t[len(PREFIX["apps"]):])] if p and p[3] is not None]
    if not got: raise ValueError("[release:no_shell_tag] the commit checked out carries no tag apps-vYEAR.MONTH.BUILD-candidate.N")
    return max(got)[2]


def shell_version(tag):
    """(shown version YEAR.MONTH.BUILD, build field BUILD.N) of an apps-v*-candidate.N tag (REQ-VER-04)."""
    p = parse(tag[len(PREFIX["apps"]):]) if tag.startswith(PREFIX["apps"]) else None
    if not p: raise ValueError(f"[release:bad_form] {tag} is not apps-vYEAR.MONTH.BUILD-candidate.N")
    if p[3] is None: raise ValueError(f"[release:no_candidate] {tag} names no candidate number; the build field BUILD.N needs one (REQ-VER-04)")
    return f"{p[0]}.{p[1]}.{p[2]}", f"{p[2]}.{p[3]}"


def read_lines(path):
    return [l.strip() for l in Path(path).read_text(encoding="utf-8").splitlines() if l.strip()]


def main(argv=None):
    ap = argparse.ArgumentParser(description="Check a release name YEAR.MONTH.BUILD and its tag message.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    # the help names the command that makes --published, as the docstring above gives it (EV1-06 of the SDD-VER-01 review)
    c = sub.add_parser("check", formatter_class=argparse.RawDescriptionHelpFormatter, epilog=textwrap.dedent(PUBLISHED_LIST))
    c.add_argument("--module", required=True, choices=sorted(PREFIX))
    for k in ("--name", "--published", "--message"): c.add_argument(k, required=True)
    c.add_argument("--at", help="the build's clock, ISO 8601 with an offset (default: now)")
    sub.add_parser("shell-tag")
    v = sub.add_parser("shell-version"); v.add_argument("--tag", required=True); v.add_argument("--published"); v.add_argument("--at")
    a = ap.parse_args(argv)
    if a.cmd != "check":
        try:
            if a.cmd == "shell-tag": print(shell_tag(sys.stdin.read().splitlines())); return 0
            version, build = shell_version(a.tag)
            problems = name_problems("apps", a.tag[len(PREFIX["apps"]):], read_lines(a.published), parse_at(a.at)) if a.published else []
        except OSError as e: problems = [f"[release:unreadable] {e}"]
        except ValueError as e: problems = [str(e)]
        for p in problems: print(f"release_names: {p}", file=sys.stderr)
        if problems: return 1
        print(f"MARKETING_VERSION={version} CURRENT_PROJECT_VERSION={build}"); return 0
    try:
        at = parse_at(a.at)
        problems = name_problems(a.module, a.name, read_lines(a.published), at)
        try: operator_line(Path(a.message).read_text(encoding="utf-8"))
        except ValueError as e: problems.append(str(e))
    except OSError as e:
        problems = [f"[release:unreadable] {e}"]
    except ValueError as e:
        problems = [str(e)]
    for p in problems: print(f"release_names: {p}", file=sys.stderr)
    if not problems: print(f"release_names: {PREFIX[a.module]}{a.name} may be tagged")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
