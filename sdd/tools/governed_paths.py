#!/usr/bin/env python3
"""Governed paths: the gate refuses a change to any path SDD does not govern (REC-AUDIT-004 F-002, F-064; DEC-116).

A change may add or modify files only under the entries of [repository] governed in sdd/sdd.toml (directories such
as sdd, docs and .github, and named root files) or under [implementation] dir ("." makes the whole repository the
implementation). Anything else, a directory such as ai/ or a new root file, fails: code there would reach the
working branch with no test, lint, audit or review the gate knows of. Deleting a file is always allowed.

The allow-list is read from sdd/sdd.toml as committed at the base commit, never from the change itself, so the
change's own edit of the list does not judge that change: a new implementation directory is added to the configuration
in one pull request and its code follows in another.

A change to the gate's own enforcement is reported as an "enforcement change" and fails unless it is declared with the
token [gate-change] in the head commit's message (or, for a merge commit, its last parent's) or in SDD_GATE_DECLARED
(the gate passes the pull request title there). The enforcement is this file, the governed-paths step of
.github/workflows/sdd-gate.yml, and the [repository] governed and [implementation] dir values. Deleting one of them
counts too. The token makes such a change visible and deliberate; it does not make it safe. A pull request runs its own
copy of the workflow, so it can drop the step, and then nothing here runs at all. The control that holds is who can
push and merge: DEC-117 (only Stephen and Demo hold push until the code-owner rule of revision v0.8, DEC-097, is active).

  python3 <tools>/governed_paths.py --base <commit>    files added or modified in <commit>..HEAD
  python3 <tools>/governed_paths.py --base ""          no comparable base: every file of HEAD, against HEAD's list
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository)

Exit 0 when every path is governed, 1 when one is not or an enforcement change is undeclared, 2 on a usage or git
error. Standard library only.
"""
import argparse, os, re, subprocess, sys, tempfile
from pathlib import Path, PurePosixPath

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_config

ZERO = "0" * 40
TOKEN = "[gate-change]"   # declares a change to the gate's own enforcement (review 6130228167 M1)
WORKFLOW = ".github/workflows/sdd-gate.yml"
CHECKER = f"{sdd_config.TOOLS_REL}/governed_paths.py"


def git(root, *args):
    """stdout of a git command in `root`, or None when it fails."""
    r = subprocess.run(["git", "--no-replace-objects", "-C", str(root), *args], capture_output=True, text=True)
    return r.stdout if r.returncode == 0 else None


def config_at(root, rev):
    """(governed entries, implementation dir, problems) from sdd/sdd.toml as committed at `rev`."""
    text = git(root, "show", f"{rev}:sdd/sdd.toml")
    if text is None:
        cfg, problems = sdd_config.DEFAULTS, [f"sdd/sdd.toml is not readable at {rev[:12]}; the kit's defaults apply"]
    else:
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "sdd.toml"; p.write_text(text, encoding="utf-8")
            cfg, problems = sdd_config.load(p)
    return list(cfg["repository"]["governed"]), cfg["implementation"]["dir"], problems


def allowed(path, governed, impl):
    """True when `path` lies at or under a governed entry or the implementation directory."""
    impl = impl.strip("/")
    if impl == ".": return True
    roots = [g.strip("/") for g in governed] + ([impl] if impl else [])
    p = PurePosixPath(path)
    return any(r and (p == PurePosixPath(r) or p.is_relative_to(r)) for r in roots)


def changed(root, base):
    """Files added, copied, modified, renamed to or retyped in base..HEAD (renames split: the new name counts)."""
    out = git(root, "diff", "--name-only", "--no-renames", "--diff-filter=d", "-z", base, "HEAD")
    if out is None: raise SystemExit(f"governed paths: git diff {base[:12]}..HEAD failed")
    return [n for n in out.split("\0") if n]


def gate_step(text):
    """The governed-paths step of a workflow text, from its `- name:` line to the next step; None when absent."""
    m = re.search(r"(?m)^( *)- name: Governed paths\b.*\n(?:\1  .*\n|[ \t]*\n)*", text or "")
    return m.group(0).rstrip() if m else None


def enforcement_changes(root, base):
    """What base..HEAD changes of the gate's own enforcement: the checker, its workflow step, the two allow-list keys."""
    out = []
    status = git(root, "diff", "--name-status", "--no-renames", base, "HEAD", "--", CHECKER) or ""
    for line in status.splitlines():
        st, _, name = line.partition("\t")
        out.append(f"{name} {dict(A='added', D='deleted').get(st[:1], 'modified')}")
    was, now = gate_step(git(root, "show", f"{base}:{WORKFLOW}")), gate_step(git(root, "show", f"HEAD:{WORKFLOW}"))
    if was != now:
        out.append(f"{WORKFLOW} governed-paths step " + ("removed" if now is None else "added" if was is None else "changed"))
    (g0, d0, _), (g1, d1, _) = config_at(root, base), config_at(root, "HEAD")
    if g0 != g1: out.append(f"[repository] governed {g0} -> {g1}")
    if d0 != d1: out.append(f"[implementation] dir {d0!r} -> {d1!r}")
    return out


def declared(root):
    """True when the head commit's message, its last parent's when it is a merge, or SDD_GATE_DECLARED holds TOKEN."""
    texts = [os.environ.get("SDD_GATE_DECLARED", ""), git(root, "log", "-1", "--format=%B", "HEAD") or ""]
    parents = (git(root, "rev-list", "--parents", "-n", "1", "HEAD") or "").split()[1:]
    if len(parents) > 1: texts.append(git(root, "log", "-1", "--format=%B", parents[-1]) or "")
    return any(TOKEN in t for t in texts)


def comparable(root, base):
    return bool(base) and base != ZERO and git(root, "cat-file", "-e", f"{base}^{{commit}}") is not None


def main(argv=None):
    ap = argparse.ArgumentParser(description="Fail when a change touches a path SDD does not govern.")
    ap.add_argument("--base", required=True, help='the commit the change is compared with ("" when there is none)')
    a = ap.parse_args(argv)
    root = sdd_config.ROOT
    enforcement = []
    if comparable(root, a.base):
        paths, rev, scope = changed(root, a.base), a.base, f"{a.base[:12]}..HEAD"
        enforcement = enforcement_changes(root, a.base)
    else:
        out = git(root, "ls-tree", "-r", "-z", "--name-only", "HEAD")
        if out is None: raise SystemExit("governed paths: HEAD is not readable")
        paths, rev, scope = [n for n in out.split("\0") if n], "HEAD", "every file of HEAD (no comparable base)"
    governed, impl, problems = config_at(root, rev)
    for p in problems: print(f"config at {rev[:12]}: {p}")
    bad = sorted(p for p in paths if not allowed(p, governed, impl))
    where = f"[repository] governed {governed} and [implementation] dir {impl!r} at {rev[:12]}"
    for e in enforcement: print(f"enforcement change: {e}")
    undeclared = bool(enforcement) and not declared(root)
    if enforcement and not undeclared: print(f"governed paths: the enforcement change is declared with {TOKEN}")
    if undeclared:
        print(f"governed paths: this change alters the gate's own enforcement; if that is intended, put {TOKEN} in the pull "
              "request title or the head commit's message, so the change is visible and deliberate (review 6130228167 M1; "
              "what controls it is who may push and merge, DEC-117 and DEC-097)")
    if bad:
        for p in bad: print(f"not governed: {p}")
        print(f"governed paths: {len(bad)} of {len(paths)} changed files in {scope} lie outside {where}. SDD governs only "
              "these paths (DEC-116); work elsewhere belongs in its own repository, or its directory is added to "
              "[implementation] or [repository] governed by a pull request of its own first")
        return 1
    print(f"governed paths: all {len(paths)} changed files in {scope} lie within {where}")
    return 1 if undeclared else 0


if __name__ == "__main__":
    sys.exit(main())
