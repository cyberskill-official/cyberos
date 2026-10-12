#!/usr/bin/env python3
"""Governed paths: the gate refuses a change to any path SDD does not govern (REC-AUDIT-004 F-002, F-064; DEC-116).

A change may add or modify files only under the entries of [repository] governed in sdd/sdd.toml (directories such
as sdd, docs and .github, and named root files) or under [implementation] dir ("." makes the whole repository the
implementation). Anything else, a directory such as ai/ or a new root file, fails: code there would reach the
working branch with no test, lint, audit or review the gate knows of. Deleting a file is always allowed. An entry
that is a file at the base commit governs that file only (README.md/x.py is not governed); an entry that is not a
path inside the repository (".", "./", one with "..") governs nothing, as sdd_config.check_values refuses it. Git's
own names (-z, never re-split or normalized) are judged by the same rule, sdd_config.repo_path: a changed path with a
"..", "." or ".git" part, a backslash, a part ending in "." or " ", or a control character is not governed, and case
counts (APP/ is not app/). A symlink may not point outside the governed directory that holds it nor through another
symlink, and a submodule is never governed.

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
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_config

ZERO = "0" * 40
TOKEN = "[gate-change]"   # declares a change to the gate's own enforcement (review 6130228167 M1)
WORKFLOW = ".github/workflows/sdd-gate.yml"
CHECKER = f"{sdd_config.TOOLS_REL}/governed_paths.py"


def git(root, *args):
    """stdout of a git command in `root`, or None when it fails. Bytes that are not UTF-8 come back as surrogates, which
    sdd_config.repo_path refuses, so a name is never decoded into something it is not."""
    r = subprocess.run(["git", "--no-replace-objects", "-C", str(root), *args], capture_output=True,
                       encoding="utf-8", errors="surrogateescape")
    return r.stdout if r.returncode == 0 else None


def config_at(root, rev):
    """(governed entries, implementation dir, problems) from sdd/sdd.toml as committed at `rev`."""
    text = git(root, "show", f"{rev}:sdd/sdd.toml")
    if text is None:
        cfg, problems = sdd_config.DEFAULTS, [f"sdd/sdd.toml is not readable at {rev[:12]}; the kit's defaults apply"]
    else:
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "sdd.toml"; p.write_text(text, encoding="utf-8", errors="surrogateescape")
            cfg, problems = sdd_config.load(p)
    return list(cfg["repository"]["governed"]), cfg["implementation"]["dir"], problems


inside = sdd_config.repo_path   # one rule for the configured entries and the changed paths (review 6130228167)


def validate(governed, impl):
    """(governed, impl, problems): entries that are not paths inside the repository govern nothing, as
    sdd_config.check_values refuses them; implementation.dir "." (the whole repository) is allowed by design."""
    problems = [f"repository.governed: {g!r} is not a path inside the repository; it governs nothing" for g in governed if not inside(g)]
    if impl not in ("", ".") and not inside(impl):
        problems.append(f"implementation.dir: {impl!r} is not a path inside the repository; it governs nothing"); impl = ""
    return [g.rstrip("/") for g in governed if inside(g)], impl if impl == "." else impl.rstrip("/"), problems


def roots_at(root, rev, governed, impl):
    """[(path, kind)]: a governed entry that is a file at `rev` governs that file only; any other entry and the
    implementation directory govern everything under them."""
    out = [(g, "file" if (git(root, "cat-file", "-t", f"{rev}:{g}") or "").strip() == "blob" else "dir") for g in governed]
    return out + ([(impl, "dir")] if impl and impl != "." else [])


def under(path, r):
    return path == r or path.startswith(r + "/")


def allowed(path, roots, impl):
    """True when `path` is a path inside the repository (sdd_config.repo_path) and is a governed file or lies under a
    governed directory or the implementation directory. Plain string comparison of git's own names: no
    normalization that git or a checkout would not make (review 6130228167)."""
    if not inside(path): return False
    if impl == ".": return True
    return any(path == r or (kind == "dir" and under(path, r)) for r, kind in roots)


def special_entries(root, paths, roots, impl):
    """[(path, why)] for each submodule among `paths` at HEAD (its content lies in another repository), and each
    symlink whose target leaves the governed directory holding it (the whole repository when implementation.dir is
    "."), is not a path inside the repository, or passes through another symlink; a symlink in place of a governed
    file always does."""
    modes = git(root, "ls-tree", "-r", "-z", "HEAD") or ""
    entries = {e.split("\t", 1)[1]: e.split(" ", 1)[0] for e in modes.split("\0") if "\t" in e}
    links = {k for k, m in entries.items() if m == "120000"}
    out = []
    for p in paths:
        mode = entries.get(p)
        if mode == "160000": out.append((p, f"submodule: {p} (its content is outside this repository)")); continue
        if mode != "120000": continue
        target = git(root, "cat-file", "blob", f"HEAD:{p}") or ""
        held = [r for r, kind in roots if kind == "dir" and under(p, r) and p != r]
        home = max(held, key=len) if held else ("" if impl == "." else None)
        to = posixpath.normpath(posixpath.join(posixpath.dirname(p), target)) if target and not target.startswith("/") else ""
        prefixes = ["/".join(to.split("/")[:n]) for n in range(1, to.count("/") + 2)] if to else []
        ok = home is not None and bool(to) and inside(to) and "\\" not in target and (home == "" or under(to, home)) \
            and not any(x in links for x in prefixes)
        if not ok: out.append((p, f"symlink points outside its governed path: {p} -> {target}"))
    return out


def changed(root, base):
    """Files added, copied, modified, renamed to or retyped in base..HEAD, as git names them (-z: no quoting); with
    --no-renames a rename or copy is its old name deleted and its new name added, so the new name is judged and the
    deletion is allowed, as every deletion is."""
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
    status = (git(root, "diff", "--name-status", "--no-renames", "-z", base, "HEAD", "--", CHECKER) or "").split("\0")
    for st, name in zip(status[0::2], status[1::2]):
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
    links = special_entries(root, [p for p in paths if p not in bad], roots, impl)
    for _, why in links: print(why)
    where = f"[repository] governed {governed} and [implementation] dir {impl!r} at {rev[:12]}"
    for e in enforcement: print(f"enforcement change: {e}")
    undeclared = bool(enforcement) and not declared(root)
    if enforcement and not undeclared: print(f"governed paths: the enforcement change is declared with {TOKEN}")
    if undeclared:
        print(f"governed paths: this change alters the gate's own enforcement; if that is intended, put {TOKEN} in the pull "
              "request title or the head commit's message, so the change is visible and deliberate (review 6130228167 M1; "
              "what controls it is who may push and merge, DEC-117 and DEC-097)")
    if bad:
        for p in bad: print(f"not governed: {p if p.isprintable() else repr(p)}")   # a newline in a name cannot forge a line
        print(f"governed paths: {len(bad)} of {len(paths)} changed files in {scope} lie outside {where}. SDD governs only "
              "these paths (DEC-116); work elsewhere belongs in its own repository, or its directory is added to "
              "[implementation] or [repository] governed by a pull request of its own first")
        return 1
    print(f"governed paths: all {len(paths)} changed files in {scope} lie within {where}")
    if links: print(f"governed paths: {len(links)} symlink(s) or submodule(s) lead outside the governed paths")
    return 1 if undeclared or links else 0


if __name__ == "__main__":
    sys.exit(main())
