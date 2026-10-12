#!/usr/bin/env python3
"""Governed paths: the gate refuses a change to any path SDD does not govern (REC-AUDIT-004 F-002, F-064; DEC-116).

A change may add or modify files only under the entries of [repository] governed in sdd/sdd.toml (directories such
as sdd, docs and .github, and named root files) or under [implementation] dir ("." makes the whole repository the
implementation). Anything else, a directory such as ai/ or a new root file, fails: code there would reach the
working branch with no test, lint, audit or review the gate knows of. Deleting a file is always allowed.

The allow-list is read from sdd/sdd.toml as committed at the base commit, never from the change itself, so a pull
request cannot widen the list it is judged by: a new implementation directory is added to the configuration in one
pull request and its code follows in another.

  python3 <tools>/governed_paths.py --base <commit>    files added or modified in <commit>..HEAD
  python3 <tools>/governed_paths.py --base ""          no comparable base: every file of HEAD, against HEAD's list
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository)

Exit 0 when every path is governed, 1 when one is not, 2 on a usage or git error. Standard library only.
"""
import argparse, subprocess, sys, tempfile
from pathlib import Path, PurePosixPath

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_config

ZERO = "0" * 40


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


def comparable(root, base):
    return bool(base) and base != ZERO and git(root, "cat-file", "-e", f"{base}^{{commit}}") is not None


def main(argv=None):
    ap = argparse.ArgumentParser(description="Fail when a change touches a path SDD does not govern.")
    ap.add_argument("--base", required=True, help='the commit the change is compared with ("" when there is none)')
    a = ap.parse_args(argv)
    root = sdd_config.ROOT
    if comparable(root, a.base):
        paths, rev, scope = changed(root, a.base), a.base, f"{a.base[:12]}..HEAD"
    else:
        out = git(root, "ls-tree", "-r", "-z", "--name-only", "HEAD")
        if out is None: raise SystemExit("governed paths: HEAD is not readable")
        paths, rev, scope = [n for n in out.split("\0") if n], "HEAD", "every file of HEAD (no comparable base)"
    governed, impl, problems = config_at(root, rev)
    for p in problems: print(f"config at {rev[:12]}: {p}")
    bad = sorted(p for p in paths if not allowed(p, governed, impl))
    where = f"[repository] governed {governed} and [implementation] dir {impl!r} at {rev[:12]}"
    if bad:
        for p in bad: print(f"not governed: {p}")
        print(f"governed paths: {len(bad)} of {len(paths)} changed files in {scope} lie outside {where}. SDD governs only "
              "these paths (DEC-116); work elsewhere belongs in its own repository, or its directory is added to "
              "[implementation] or [repository] governed by a pull request of its own first")
        return 1
    print(f"governed paths: all {len(paths)} changed files in {scope} lie within {where}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
