#!/usr/bin/env python3
"""Governed paths: the gate refuses a change to any path SDD does not govern (REC-AUDIT-004 F-002, F-064; DEC-116).

A change may add or modify files only under the entries of [repository] governed in sdd/sdd.toml (directories such
as sdd, docs and .github, and named root files) or under [implementation] dir ("." makes the whole repository the
implementation). Anything else, a directory such as ai/ or a new root file, fails: code there would reach the
working branch with no test, lint, audit or review the gate knows of. Deleting a file is always allowed. An entry
that is a file at the base commit governs that file only (README.md/x.py is not governed); an entry that is not a
path inside the repository (".", "./", one with "..") governs nothing, as sdd_config.check_values refuses it; a
symlink may not point outside the governed directory that holds it.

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
import argparse, os, posixpath, re, subprocess, sys, tempfile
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


def inside(entry):
    """True when `entry` names a path inside the repository: relative, no backslash, no empty, "." or ".." part."""
    s = entry.strip("/")
    return bool(s) and not entry.startswith("/") and "\\" not in entry and all(x not in ("", ".", "..") for x in s.split("/"))


def validate(governed, impl):
    """(governed, impl, problems): entries that are not paths inside the repository govern nothing, as
    sdd_config.check_values refuses them; implementation.dir "." (the whole repository) is allowed by design."""
    problems = [f"repository.governed: {g!r} is not a path inside the repository; it governs nothing" for g in governed if not inside(g)]
    if impl not in ("", ".") and not inside(impl):
        problems.append(f"implementation.dir: {impl!r} is not a path inside the repository; it governs nothing"); impl = ""
    return [g.strip("/") for g in governed if inside(g)], impl.strip("/") if impl != "." else ".", problems


def roots_at(root, rev, governed, impl):
    """[(path, kind)]: a governed entry that is a file at `rev` governs that file only; any other entry and the
    implementation directory govern everything under them."""
    out = [(g, "file" if (git(root, "cat-file", "-t", f"{rev}:{g}") or "").strip() == "blob" else "dir") for g in governed]
    return out + ([(impl, "dir")] if impl and impl != "." else [])


def allowed(path, roots, impl):
    """True when `path` is a governed file, or lies under a governed directory or the implementation directory."""
    if impl == ".": return True
    p = PurePosixPath(path)
    return any(p == PurePosixPath(r) or (kind == "dir" and p.is_relative_to(r)) for r, kind in roots)


def escaping_links(root, paths, roots, impl):
    """[(path, target)] for each symlink among `paths` at HEAD whose target leaves the governed directory holding it
    (the whole repository when implementation.dir is "."); a symlink in place of a governed file always does."""
    modes = git(root, "ls-tree", "-r", "-z", "HEAD") or ""
    links = {e.split("\t", 1)[1] for e in modes.split("\0") if e.startswith("120000 ")}
    out = []
    for p in paths:
        if p not in links: continue
        target = git(root, "cat-file", "blob", f"HEAD:{p}") or ""
        held = [r for r, kind in roots if kind == "dir" and PurePosixPath(p).is_relative_to(r)]
        home = max(held, key=len) if held else ("" if impl == "." else None)
        to = posixpath.normpath(posixpath.join(posixpath.dirname(p), target))
        ok = home is not None and not target.startswith("/") and to != ".." and not to.startswith("../") \
            and (home == "" or to == home or to.startswith(home + "/"))
        if not ok: out.append((p, target))
    return out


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
    governed, impl, invalid = validate(governed, impl)
    for p in problems + invalid: print(f"config at {rev[:12]}: {p}")
    roots = roots_at(root, rev, governed, impl)
    bad = sorted(p for p in paths if not allowed(p, roots, impl))
    links = escaping_links(root, [p for p in paths if p not in bad], roots, impl)
    for p, t in links: print(f"symlink points outside its governed path: {p} -> {t}")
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
    if links: print(f"governed paths: {len(links)} symlink(s) point outside the governed path that holds them")
    return 1 if undeclared or links else 0


if __name__ == "__main__":
    sys.exit(main())
