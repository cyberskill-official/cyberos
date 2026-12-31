#!/usr/bin/env python3
"""Governed paths: the gate refuses a change to any path SDD does not govern (REC-AUDIT-004 F-002, F-064; DEC-116).

A change may add or modify files only under the entries of [repository] governed in sdd/sdd.toml (directories such
as sdd, docs and .github, and named root files) or under [implementation] dir ("." makes the whole repository the
implementation). Anything else, a directory such as ai/ or a new root file, fails: code there would reach the
working branch with no test, lint, audit or review the gate knows of. Deleting a file is allowed (deleting a file a
governed entry names is an enforcement change, below). An entry
that is a file at the base commit governs that file only (README.md/x.py is not governed); an entry that is not a
path inside the repository (".", "./", one with "..") governs nothing, as sdd_config.check_values refuses it. Git's
own names (-z, never re-split or normalized) are judged by the same rule, sdd_config.repo_path: a changed path with a
"..", "." or ".git" part, a backslash, a part ending in "." or " ", or a control character is not governed, and case
counts (APP/ is not app/). A symlink may not point outside the governed directory that holds it nor through another
symlink (its target is walked component by component against HEAD's tree, never normalized first), and a submodule
is never governed.

The allow-list is read from sdd/sdd.toml as committed at the base commit, never from the change itself, so the
change's own edit of the list does not judge that change: a new implementation directory is added to the configuration
in one pull request and its code follows in another.

A change to the gate's own enforcement is reported as an "enforcement change" and fails unless it is declared with the
token [gate-change] in the head commit's message (or, for a merge commit, its last parent's) or in SDD_GATE_DECLARED
(the gate passes the pull request title there). The enforcement is each tool that a required check runs and each
module that it imports (this file and sdd_config.py, the path rule and the TOML reader it imports, among them), in
sdd/tools and in .sdd/kit/sdd/tools (WATCHED, constants: never derived from a checkout's configuration; T-MERGE01-01),
in .github/workflows/sdd-gate.yml the workflow's top-level settings, the whole governed-paths job (the
check runs there alone, review 6138206684 M1), the whole secret-preflight job (the secret scan every job that runs the
repository's code needs first; the gate split of 2026-10-19), how the gate job requires them (gate's keys, its needs
among them, and its steps up to the one that reads the governed-paths job's result, where it asserts every job), any
job of sdd-gate.yml added or removed or with its own keys changed (a job's name decides which required check it
reports, and YAML can write a name in forms this reader would miss; security review of 355f9ede), any change to another workflow under .github/workflows/ (any of its jobs can report a required check;
review 6139737039 L-1), and the [repository], [implementation], [kit], [roles], [review] and [enforcement] tables of
sdd/sdd.toml as parsed ([roles]: agent names are not word-listed and enter only through a declared change, pr309-lows
low 1, PRG-1018; [review]: who may approve a pull request, review-table-governed, PRG-1024; [enforcement]: the
cut-over rows from which each records rule holds, enforcement-table-governed, PRG-1031).
Deleting one of them counts too. The configuration at a revision is that
revision's sdd/sdd.toml parsed as data (tomllib, or the kit's subset reader on Python 3.10), never through a loader and
never from the checkout: sdd_config is imported with SDD_ROOT pointing at an empty directory, so a working tree's
sdd/sdd.toml (a [kit] line that moves TOOLS_REL, say) reaches nothing here (review 6131483403 M1). The token makes such a change visible and deliberate; it does not make it safe. A pull request runs its own
copy of the workflow, so it can drop the job or gate's requirement of it, and then nothing here runs at all. The job's
isolation (its own runner, no other step before the check, python3 -I) stops an earlier step from switching the check
off through files; it does not stop that. The control that holds is who can
push and merge: DEC-117 (only Stephen and Demo hold push until the code-owner rule of revision v0.8, DEC-097, is active).

dangerous_changes(root, base, head) decides which changes of a pull request are dangerous (REQ-MERGE-01, plan §31):
review_evidence.py and the runner call it, and neither copies it. It judges the merge result of head into base.

  python3 <tools>/governed_paths.py --base <commit>    files added or modified in <commit>..HEAD
  python3 <tools>/governed_paths.py --base ""          no comparable base: every file of HEAD, against HEAD's list
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository)

Exit 0 when every path is governed; 1 when one is not, an enforcement change is undeclared, or a git command fails
(failing closed, must); 2 on a usage error (argparse). The gate reads only zero or not (review8-notes N-1). Standard
library only.
"""
import argparse, os, posixpath, re, subprocess, sys, tempfile, unicodedata
from pathlib import Path

_HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(_HERE))


def _import_sdd_config():
    """sdd_config for its path rule, its defaults and its Python 3.10 TOML reader only. It reads <SDD_ROOT>/sdd/sdd.toml
    when imported, so SDD_ROOT points at an empty directory for the import and no checkout's configuration is read
    (review 6131483403 M1, route B); nothing here uses its CONFIG, ROOT or TOOLS_REL. When this import loads the module,
    it is taken out of sys.modules again, so that a later `import sdd_config` in the same process (review_evidence.py
    imports this file, T-MERGE01-02) reads the checkout's configuration and not the empty directory."""
    if "sdd_config" in sys.modules:
        return sys.modules["sdd_config"]
    saved = os.environ.get("SDD_ROOT")
    with tempfile.TemporaryDirectory() as empty:
        os.environ["SDD_ROOT"] = empty
        try:
            import sdd_config
        finally:
            sys.modules.pop("sdd_config", None)
            if saved is None: os.environ.pop("SDD_ROOT", None)
            else: os.environ["SDD_ROOT"] = saved
    return sdd_config


sdd_config = _import_sdd_config()

ZERO = "0" * 40
TOKEN = "[gate-change]"   # declares a change to the gate's own enforcement (review 6130228167 M1)
WORKFLOW = ".github/workflows/sdd-gate.yml"
CONFIG = "sdd/sdd.toml"
# the enforcement's files, as constants (review 6131483403 M1): each tool that a required check runs (sdd-gate.yml,
# review-evidence.yml and the kit's templates of both) and each module that such a tool imports, in the kit's own layout
# and in an installed kit's (T-MERGE01-01, REQ-MERGE-01 (d)). The tests of these tools stay ordinary changes (v0.10 proposal 2).
# test_governed_paths.py reads the workflows and the imports and fails when a file is missing here. For a dangerous
# change, every other file in a tools directory is a tool too (tool_path), the tools that build and release the kit
# included: the tools put their own directory first on sys.path, so a new sdd/tools/json.py would replace the standard
# library's json in every later run of review-evidence. WATCHED alone decides an enforcement change.
CHECKER = "sdd/tools/governed_paths.py"
KIT_COPY = ".sdd/kit/"
GATE_TOOLS = ("governed_paths.py", "sdd_config.py", "records_grammar.py", "review_evidence.py", "kit.py", "status.py",
              "sdd_docs.py", "records_archive.py", "archive_evidence.py", "audit_exception.py", "sdd_view.py")
TOOL_DIRS = ("sdd/tools", f"{KIT_COPY}sdd/tools")
# the files outside a tools directory that a tool runs (DEC-477; the reason is the one of revision v0.28.1 Q6). C-37 does not
# require them: no required check runs sdd_release.py with the catalog, and gate runs the catalog only in its tests, as it runs
# every test file. They are dangerous because sdd_release.py, a tool, runs them in the release workflow before the release key
# signs the archive (plan section 31, ADR-008 point 5). sdd_release.py runs app/scripts/privilege-catalog-json.mjs. That script loads
# app/scripts/privilege-catalog.mjs, and that script runs the catalog app/supabase/privilege-catalog.ts. This occurs before
# the release key signs the archive. The comparison is casefolded. TOOL_RUN_SCRIPTS holds the folder and the start and the end
# of the file's name, so a new app/scripts/privilege-catalog-x.mjs counts too. The application's source that `vercel build`
# runs stays an ordinary change (REQ-MERGE-01: source files stay ordinary).
# These rules judge only tracked paths. `vercel build` runs the application's source, and that source can change ignored
# files, such as app/node_modules and sdd/tools/__pycache__. So vercel build runs in the build job of sdd-release.yml, and
# sdd_release.py runs in the archive job, which runs no application code and runs Python with -I -B (review round 2 of the
# catalog, M-2).
TOOL_RUN_FILES = ("app/supabase/privilege-catalog.ts",)
TOOL_RUN_SCRIPTS = ("app/scripts", "privilege-catalog", ".mjs")
# sdd/kit.py: the installer of a project that installs the kit; its gate and review-evidence workflows run it
WATCHED = (tuple(f"sdd/tools/{n}" for n in GATE_TOOLS) + tuple(f"{KIT_COPY}sdd/tools/{n}" for n in GATE_TOOLS)
           + ("sdd/kit.py",))
SECTIONS = ("repository", "implementation", "kit", "roles", "review", "enforcement")   # the tables of sdd/sdd.toml whose change is an enforcement change


def git(root, *args):
    """stdout of a git command in `root`, or None when it fails (sdd_config.run_git and git_text: safe options, no line
    end changed, and a byte that is not UTF-8 as a surrogate, which sdd_config.repo_path refuses)."""
    r = sdd_config.run_git(root, *args)
    return sdd_config.git_text(r.stdout) if r.returncode == 0 else None


def must(root, *args):
    """git(), but a failure stops the check (exit 1) instead of reading as empty output: an enforcement diff that cannot
    be computed is not "no change" (security review of 355f9ede)."""
    out = git(root, *args)
    if out is None: raise SystemExit(f"governed paths: git {' '.join(args[:2])} failed; failing closed")
    return out


def text_at(root, rev, path):
    """The text of `path` at `rev` (a commit id or a tree id, T-MERGE01-01), None when `rev` has no such path. A git
    failure stops the check (must) instead of reading as an absent file, since one on both sides would compare equal,
    no change (review8-notes N-2): the commit or tree must be readable, presence is read from its tree (a missing blob
    is not an absent path), and a listed path must show.
    A listed path that is not a regular file stops the check too: a directory or a submodule would show as a tree
    listing or a commit, and a symlink (mode 120000, a blob to git) as its target string, none of them the file."""
    must(root, "cat-file", "-e", f"{rev}^{{tree}}")
    entry = must(root, "ls-tree", "-z", rev, "--", path).split("\0")[0]
    if not entry: return None
    mode, kind = entry.split()[:2]
    if kind != "blob" or mode not in ("100644", "100755"):
        raise SystemExit(f"governed paths: {path} at {rev[:12]} is not a regular file (mode {mode} {kind}); failing closed")
    return must(root, "show", f"{rev}:{path}")


def repo_root():
    """SDD_ROOT, else the work tree that holds this file (sdd_config's own rule, without importing its configuration)."""
    if os.environ.get("SDD_ROOT"): return Path(os.environ["SDD_ROOT"]).resolve()
    top = git(_HERE, "rev-parse", "--show-toplevel")
    return Path(top.strip()) if top else _HERE.parents[1]


def parse_toml(text):
    """The tables of a TOML text: tomllib (3.11+), or the kit's subset reader on 3.10. No defaults are merged."""
    try:
        import tomllib
    except ImportError:
        return sdd_config.loads_subset(text)
    return tomllib.loads(text)


def toml_at(root, rev):
    """(tables, problem) of sdd/sdd.toml as committed at `rev`, parsed as data; (None, why) when absent or not TOML."""
    text = text_at(root, rev, CONFIG)
    if text is None: return None, f"{CONFIG} is not readable at {rev[:12]}; the kit's defaults apply"
    try: return parse_toml(text), None
    except Exception as e: return None, f"{CONFIG} at {rev[:12]} is not valid TOML ({e}); the kit's defaults apply"


def config_at(root, rev):
    """(governed entries, implementation dir, problems) from sdd/sdd.toml as committed at `rev`, read directly from that
    revision's text (review 6131483403 M1): a missing or mistyped value is the kit's default, as in sdd_config.load."""
    data, problem = toml_at(root, rev)
    problems = [problem] if problem else []
    table = lambda name: data[name] if isinstance(data, dict) and isinstance(data.get(name), dict) else {}
    default_governed, default_impl = sdd_config.DEFAULTS["repository"]["governed"], sdd_config.DEFAULTS["implementation"]["dir"]
    governed = table("repository").get("governed", default_governed)
    if not (isinstance(governed, list) and all(isinstance(g, str) for g in governed)):
        problems.append("repository.governed must be a list of strings; the kit's default applies"); governed = default_governed
    impl = table("implementation").get("dir", default_impl)
    if not isinstance(impl, str):
        problems.append("implementation.dir must be a string; the kit's default applies"); impl = default_impl
    return list(governed), impl, problems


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


# the code points HFS+ ignores in a name, as git's core.protectHFS skips them (utf8.c, next_hfs_char): docs/b‌ is
# docs/b on such a checkout (review8-L1)
HFS_IGNORED = dict.fromkeys([0x200C, 0x200D, 0x200E, 0x200F, *range(0x202A, 0x202F), *range(0x206A, 0x2070), 0xFEFF])


def fold(path):
    """A path as a case- and normalization-insensitive filesystem compares it: the code points HFS+ ignores dropped,
    then NFD, then casefolded (APFS and HFS+ on macOS match names insensitive to both; review 6139737039 L-2). Dropped,
    not refused: fold models how the filesystem compares, so a link name with one matches the link without it and the
    walk fails closed there, as it does for a case or normalization variant (review8-L1)."""
    return unicodedata.normalize("NFD", unicodedata.normalize("NFD", path.translate(HFS_IGNORED)).casefold())


def resolve(at, target, links):
    """The repository path a relative symlink `target` in directory `at` reaches, walked one component at a time as
    the filesystem does; "" when it is absolute, empty, climbs above the root, or passes through (or ends at) another
    symlink of `links`. No lexical normalization first, so a link that a ".." cancels is still seen (review 6131483403
    low 2: docs/b -> . with docs/l -> b/../app). Paths are compared casefolded, since a case-insensitive checkout (macOS,
    Windows) reads docs/l as docs/L (review 6138206684 low 2), and macOS reads an NFC and an NFD name alike (review 6139737039
    L-2); a real directory that differs from a link only in case
    then fails too, closed."""
    if not target or target.startswith("/"): return ""
    links = {fold(l) for l in links}
    parts = [x for x in at.split("/") if x]
    for c in target.split("/"):
        if c in ("", "."): continue
        if c == "..":
            if not parts: return ""
            parts.pop(); continue
        parts.append(c)
        if fold("/".join(parts)) in links: return ""
    return "/".join(parts)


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
        to = resolve(posixpath.dirname(p), target, links)
        ok = home is not None and bool(to) and inside(to) and "\\" not in target and (home == "" or under(to, home))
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
    """The governed-paths step of a workflow text, from its `- name:` line to the next step; None when absent. YAML ends
    a line at a "\\r" too, so this function and workflow_lines read the lines as YAML does, not as git does."""
    m = re.search(r"(?m)^( *)- name: Governed paths\b.*\n(?:\1  .*\n|[ \t]*\n)*", re.sub(r"\r\n?", "\n", text or ""))
    return m.group(0).rstrip() if m else None


def indent(line):
    return len(line) - len(line.lstrip(" "))


GATE_JOB, PATHS_JOB = "gate", "governed-paths"   # the required check, and the job that runs the check alone
PREFLIGHT_JOB = "secret-preflight"   # the secret scan; every job that runs the repository's code needs it
RECORDS_JOB = "records"   # the records check, and the step that refuses the kit's off setting in this repository (kitoff04-l4)
REQUIRED = ("gate", "review-evidence")   # the contexts ruleset protect-impl-first-wave requires from GitHub Actions (DEC-070)
WORKFLOWS = ".github/workflows/"


# The other characters that str.splitlines() reads as a line end. YAML readers do not agree on U+0085, U+2028 and U+2029:
# YAML 1.1 (libyaml, go-yaml) ends a line there, and YAML 1.2 does not. libyaml and go-yaml refuse the control characters.
OTHER_LINE_END = re.compile("[\v\f\x1c-\x1e\x85\u2028\u2029]")


def workflow_lines(text):
    """The lines of a workflow text without its comment and blank lines. A line ends at "\\r\\n", "\\r" or "\\n". A line that
    holds an OTHER_LINE_END is kept whole, a comment too, because a part of it can be a setting or a command."""
    return [l if OTHER_LINE_END.search(l) else l.rstrip() for l in re.split(r"\r\n|\r|\n", text or "")
            if OTHER_LINE_END.search(l) or (l.strip() and not l.lstrip().startswith("#"))]


def workflow_jobs(text):
    """{job id: (key lines, [step lines, ...])} of a workflow text, read by indentation (two spaces per level, as this
    repository writes it), not with a YAML parser. Comment and blank lines are dropped; key lines are everything of the
    job but its steps."""
    lines = workflow_lines(text)
    jobs, section, job, in_steps = {}, None, None, False
    for l in lines:
        if indent(l) == 0: section, job = l.split(":", 1)[0].strip(), None; continue
        if section != "jobs": continue
        if indent(l) <= 2: job, in_steps = l.strip().rstrip(":").strip(), False; jobs.setdefault(job, ([], [])); continue
        if job is None: continue
        keys, steps = jobs[job]
        if indent(l) == 4: in_steps = l.strip() == "steps:"
        if in_steps and indent(l) > 4:
            if l.lstrip().startswith("- ") and (not steps or indent(l) <= indent(steps[-1][0])): steps.append([l])
            elif steps: steps[-1].append(l)
        else: keys.append(l)
    return jobs


def gate_prelude(text):
    """(top-level settings, the governed-paths job, how gate requires it, the secret-preflight job, the records job) of a workflow text,
    each None when absent: the units whose change is an enforcement change (review 6138206684 M1).
    - Top-level: every key but jobs (env, defaults, permissions, on), and each line that holds an OTHER_LINE_END, at every
      place of the file, because such a line can start a job or a key that this function does not see.
    - The governed-paths job: the whole job, its keys and every step. The check runs there alone, and nothing else shares
      its runner.
    - The secret-preflight job: the whole job. Every job that runs the repository's code waits for it. Its keys alone would
      not show a scan that a pull request made empty.
    - The records job: the whole job (kitoff04-l4). Its steps are the records check and the refusal of the kit's off
      setting. A pull request that drops or weakens one of them changes what gate enforces.
    - How gate requires the governed-paths job: gate's own keys (if, needs, env and the rest), and its steps up to and
      including the first that reads needs.governed-paths (all of them when none does). So the function sees a requirement
      that is moved, weakened or removed, and a step that is put before it.
    Comment and blank lines are dropped. This reads the YAML by indentation. It cannot stop a pull request's own workflow,
    which is what runs (the module docstring)."""
    lines = workflow_lines(text)
    top, section = [l for l in lines if OTHER_LINE_END.search(l)], None
    for l in lines:
        if indent(l) == 0: section = l.split(":", 1)[0].strip()
        if section != "jobs": top.append(l)
    jobs = workflow_jobs(text)
    unit = lambda keys, steps: "\n".join(keys + [x for s in steps for x in s])
    paths = unit(*jobs[PATHS_JOB]) if PATHS_JOB in jobs else None
    gate = None
    if GATE_JOB in jobs:
        keys, steps = jobs[GATE_JOB]
        n = next((i for i, s in enumerate(steps) if any(f"needs.{PATHS_JOB}" in x for x in s)), len(steps) - 1)
        gate = unit(keys, steps[:n + 1])
    preflight = unit(*jobs[PREFLIGHT_JOB]) if PREFLIGHT_JOB in jobs else None
    records = unit(*jobs[RECORDS_JOB]) if RECORDS_JOB in jobs else None
    return "\n".join(top), paths, gate, preflight, records


def enforcement_changes(root, base, head="HEAD"):
    """What base..head changes of the gate's own enforcement: the WATCHED files, the workflow step, the SECTIONS
    tables of sdd/sdd.toml as parsed ([repository], [implementation], [kit], [roles], [review], [enforcement]), and the two
    allow-list values. `base` and `head` are each a commit id or a tree id, so the merge result of a pull request can be
    judged (T-MERGE01-01)."""
    out = []
    status = must(root, "diff", "--name-status", "--no-renames", "-z", base, head, "--", *WATCHED).split("\0")
    for st, name in zip(status[0::2], status[1::2]):
        out.append(f"{name} {dict(A='added', D='deleted').get(st[:1], 'modified')}")
    wf0, wf1 = text_at(root, base, WORKFLOW), text_at(root, head, WORKFLOW)
    was, now = gate_step(wf0), gate_step(wf1)
    if was != now:
        out.append(f"{WORKFLOW} governed-paths step " + ("removed" if now is None else "added" if was is None else "changed"))
    # any other job of the workflow: added, removed, or its own keys (name:, if:, runs-on and the rest; not its steps)
    # changed. A job's name decides which check it reports, and a name is not read here, since YAML can write it in
    # forms an indentation reader misses (a flow mapping, a block scalar); so any such change is one (review 6139737039
    # L-1, security review of 355f9ede)
    j0 = {j: tuple(k) for j, (k, _) in workflow_jobs(wf0).items()}
    j1 = {j: tuple(k) for j, (k, _) in workflow_jobs(wf1).items()}
    for job in sorted((set(j0) | set(j1)) - {GATE_JOB, PATHS_JOB, PREFLIGHT_JOB, RECORDS_JOB}):
        if j0.get(job) != j1.get(job):
            what = "added" if job not in j0 else "removed" if job not in j1 else "keys changed"
            out.append(f"{WORKFLOW}: job {job} {what} (a job's name decides which required check it reports: {', '.join(REQUIRED)})")
    # any other workflow: a job of it can report a required check too, and none of them is compared step by step
    # (review 6139737039 L-1); a change to one is an enforcement change
    other = must(root, "diff", "--name-status", "--no-renames", "-z", base, head, "--", WORKFLOWS).split("\0")
    for st, name in zip(other[0::2], other[1::2]):
        if name != WORKFLOW:
            out.append(f"{name} {dict(A='added', D='deleted').get(st[:1], 'modified')} (a workflow can report a required check)")
    p0, p1 = gate_prelude(wf0), gate_prelude(wf1)
    for i, what in enumerate(("top-level settings (env, defaults, permissions, on)",
                              f"{PATHS_JOB} job (its keys and every step)",
                              f"{GATE_JOB} job (if, needs, env and its other keys, and its steps up to the one that requires the {PATHS_JOB} job)",
                              f"{PREFLIGHT_JOB} job (its keys and every step)",
                              f"{RECORDS_JOB} job (its keys and every step)")):
        if p0[i] != p1[i]: out.append(f"{WORKFLOW}: {what} " + ("removed" if p1[i] is None else "added" if p0[i] is None else "changed"))
    if text_at(root, base, CONFIG) != text_at(root, head, CONFIG):
        (t0, _), (t1, _) = toml_at(root, base), toml_at(root, head)
        if t0 is None or t1 is None:
            out.append(f"{CONFIG} changed and is not readable as TOML at " + ("both commits" if t0 is None and t1 is None else "the base" if t0 is None else "HEAD"))
        else:
            out += [f"{CONFIG} [{s}] changed" for s in SECTIONS if t0.get(s) != t1.get(s)]
    (g0, d0, _), (g1, d1, _) = config_at(root, base), config_at(root, head)
    if g0 != g1: out.append(f"[repository] governed {g0} -> {g1}")
    if d0 != d1: out.append(f"[implementation] dir {d0!r} -> {d1!r}")
    # a governed entry that is a file at the base governs that file only; deleted (or made a directory), it would govern
    # a directory of that name from the next pull request on (review 6138206684 low 1)
    for g in validate(g0, d0)[0]:
        if (git(root, "cat-file", "-t", f"{base}:{g}") or "").strip() == "blob" and (git(root, "cat-file", "-t", f"{head}:{g}") or "").strip() != "blob":
            out.append(f"governed file {g} deleted (an entry that is not a file governs a directory of that name)")
    return out


# --- dangerous changes (REQ-MERGE-01, plan §31 items 1 to 3; T-MERGE01-01) ---------------------------------------------
# The kinds of dangerous change, declared once. Each finding of dangerous_changes() names one of them.
DANGER_KINDS = {
    "gate-rule": "an enforcement change of the gate (the set that needs the [gate-change] token)",
    "github": "a path under .github/",
    "config": "sdd/sdd.toml, any part of it",
    "tool": "a WATCHED tool, any other file in a tools directory except a test module and fixtures/, or a file outside it "
            "that a tool runs (tool_path)",
    "approved-text": "an approved text, by [approved] paths of the base branch",
    "records": "a records line of the approver's act",
    "discipline": "an agent discipline file",
    "gate-input": "a file that decides what the gate job runs. A tracked file under a node_modules folder is such a file. In the root, app/ or app/scripts/, a package or lock file, a Yarn settings file (.yarnrc, .yarnrc.yml), a Yarn Plug'n'Play file (.pnp.cjs, .pnp.loader.mjs) and pnpm-workspace.yaml are such files too. So is each file under sdd/required-workflows/",
    "nosem": "an added line that contains nosem, in any letter case",
    "grant-migration": "an added migration line that names a grant function or its tables",
    "grant-file": "a file of who_grants or grant_request: the approval_inbox migration or a route under the requests API; or a "
                  "file of the runner's grant check (RUNNER_GRANT_FILES)",
    "guard-file": "a file of sign-in, of the session, of the limits of GOD or of an AI, or of a signature check, or a test of "
                  "these (guard_path, GUARD_MARKS)",
    "security-test": "a test that no key gets out, that checks a right, or that checks who reads what (SECURITY_TESTS, "
                     "SECURITY_TEST_MARKS), or a script that does these checks on a live database (SECURITY_CHECKS)",
    "access-rule": "a migration that removes a row policy or makes it wider, turns row security off, or changes a function that "
                   "decides who is a member, who is signed in, how the owner is protected, what GOD or an AI can do, or if a module "
                   "is entitled; or that adds, drops, turns off or replaces a trigger of a table, drops or replaces a table, or "
                   "changes or drops a view, that was there before; or that changes who can read or write in another way, or "
                   "runs a statement that the tool cannot read (access_rules)",
    "installer-file": "a file of the installer that an upgrade runs (INSTALLER_DIR)",
    # REQ-MERGE-06, plan §31 "A GOD holder acting as Stephen" item 2 (T-MERGE01-19). The tool finds this kind only when
    # [roles] god of the base tip lists a holder. A kept change needs an approval by the approver. This is true also
    # when a holder wrote the pull request.
    "kept": "a change kept for the approver: any change of sdd/sdd.toml (Q30 A, DEC-503), a decision row whose actor cell "
            "names the approver with no holder label or cannot be read, a progress row with main-schema:, or an "
            "authorized-packages: line whose decision row is kept or missing",
}
KEPT = "kept"   # the kind of a change kept for the approver (review_evidence.py reads it)
# the agent discipline files (DEC-429): AGENTS.md and CLAUDE.md at any depth, every path under a .claude/ directory,
# .mcp.json at any depth, the script of the SessionStart hook, and the agent guide
DISCIPLINE_NAMES = ("agents.md", "claude.md", ".mcp.json")   # compared casefolded, at any depth
DISCIPLINE_DIR = ".claude"   # a path with this part, compared casefolded, at any depth
DISCIPLINE_FILES = ("sdd/tools/cloud_session_start.sh", "docs/guide/agent.md")
# the files that decide what the gate job runs from a pull request: its npm steps, and the settings of npm and Semgrep
GATE_INPUT_FILES = ("app/package.json", "app/package-lock.json", "app/vitest.config.mts", "app/eslint.config.mjs",
                    "app/tsconfig.json", "app/scripts/schema-snapshot.mjs")
GATE_INPUT_NAMES = (".npmrc", ".semgrepignore")   # compared casefolded, at any depth
# a tracked file under a node_modules folder, at any depth, compared casefolded: Node finds a package there before the one that
# npm installs, so it can replace a package that the gate job or the release build runs (review of 1ff41a9e6, M1)
GATE_INPUT_DIR = "node_modules"
# the files that change how npm installs and how Node resolves a module, in each folder from app/scripts up to the root of the
# repository, compared casefolded (security review of c902a1ea4). The gate job and the release job run `npm ci` in app/, and
# npm looks up to the root for a workspace root: a root package.json with "workspaces" and its lock file change what npm ci
# installs, and then Node finds typescript in the root node_modules. Node reads the nearest package.json for each module.
# The package files of another package (app/installer, app/connector) stay ordinary: these jobs do not install or run it.
RESOLUTION_DIRS = ("", "app", "app/scripts")
RESOLUTION_NAMES = ("package.json", "package-lock.json", "npm-shrinkwrap.json", ".pnp.cjs", ".pnp.loader.mjs", ".yarnrc",
                    ".yarnrc.yml", "pnpm-workspace.yaml", "pnpm-lock.yaml", "yarn.lock")
# the copy of the required workflows of the organization's .github repository (plan §31 "Required workflows" item 2,
# T-MERGE01-15). It decides what the gate job runs. From T-MERGE01-18, this module will read the gate job from it. The
# read-back compares it with the .github repository by blob SHA. Each path under it is a gate input. The check compares
# casefolded paths.
REQUIRED_WORKFLOWS = "sdd/required-workflows"
NOSEM = "nosem"   # an added line that contains it, casefolded, turns off a Semgrep finding
# the inbox's grant functions and their tables (ADR-019 point 2). who_grants reads org_admins, request_project_approver,
# approver_assignments and is_current_approver. raise_request reads is_org_admin for a GOD act's party. request_decide is the
# guard of a grant. request_state and request_subject_sha256 decide a stale request; request_state and raise_request read
# agent_account_current. is_admitted and is_current_member are not in the list: most migrations name them (about 50 and 90),
# so each of those migrations would be dangerous.
GRANT_NAMES = ("who_grants", "grant_request", "decline_request", "request_grants", "approval_requests", "is_org_admin",
               "org_admins", "request_project_approver", "request_subject_sha256", "request_state", "request_decide",
               "approver_assignments", "is_current_approver", "agent_account_current")
# the files of who_grants and grant_request (T-AGT01-02): any change of one, a deletion or a rename included, is dangerous
GRANT_MIGRATION = ("app/supabase/migrations", "_approval_inbox.sql")   # the directory and the end of the file's name
GRANT_ROUTES = "app/src/app/api/v1/requests"   # every path under it
# the files of the runner's grant check (T-RUN01-03; REQ-RUN-01, plan §31 item 8): each file that supplies an input of the
# grant check. runner.mjs gives the judged head, the store and the agent account; runner_merge.mjs has the merge rule and the
# grant check; runner_github.mjs has the code host's approval and check read-backs and its merge; runner_isolation.mjs has the
# isolation probe, the runner's signed commits and the [roles] god check (revision v0.31 R1, R4). Any change of one, a deletion
# or a rename included, is dangerous. The comparison is casefolded.
RUNNER_GRANT_FILES = ("app/cli/runner.mjs", "app/cli/runner_merge.mjs", "app/cli/runner_github.mjs", "app/cli/runner_isolation.mjs")
# the guard files (DEC-777): the code that decides who a request is from, what GOD or an AI can do, and if a release or an
# entitlement has a valid signature, and the tests of this code. A fault in one of them can turn off the other rules, so the
# founder reads each change. Four rules find such a file. All rules compare casefolded paths, and a rename or a move counts
# because both names are in the diff.
#   GUARD_FILES      the files whose name does not tell the role
#   GUARD_DIRS       each path under these folders
#   GUARD_NAMES      in GUARD_NAME_DIRS, the folders that hold a guard file, a file whose name tells the role
#   GUARD_MARKS      in CODE_DIRS, a file whose text, before or after the change, calls the sign-in service, reads a
#                    credential, sets the channel of a request or checks a signature
# So a new file with the same role counts by its name or by its text. A type declaration (*.d.mts, *.d.ts) runs no code and
# does not count.
GUARD_FILES = ("app/src/middleware.ts", "app/src/proxy.ts", "app/src/app/api/_lib.ts", "app/src/app/api/_jobgate.ts", "app/src/db/server.ts",
               "app/src/db/channel.ts", "app/src/domain/channels.ts", "app/src/domain/connector.ts", "app/src/domain/connectreturn.ts",
               "app/src/domain/remotemcp.ts", "app/src/config/installation.ts", "app/src/security/entitlement.ts",
               "app/scripts/entitlement-signer.mjs", "app/cli/lib.mjs", "app/connector/credentials.ts", "app/supabase/config.toml",
               "app/apple/shell/shellrules.swift", "app/apple/shell/shellcontroller.swift", "app/installer/preflight.mjs",
               "app/installer/cli.mjs", "app/installer/upgrade.mjs")
GUARD_DIRS = ("app/src/app/.well-known",)
# a folder with one of these names, below app/src/app or below app/src/app/api, holds the pages or the routes of the role
APP_DIR = "app/src/app/"
GUARD_FOLDERS = re.compile(r"(?:^|/)\(?(?:auth|oauth2?|sso|log-?in|log-?out|sign[-_]?in|sign[-_]?out|connect)\)?/")
GUARD_ROUTES = re.compile(r"^api/(?:.*/)?(?:god|owner|mcp|pair|pairing[-_a-z]*|credentials|handover|sessions?)/")
# each part of a path below the first folders is a name; below the last two folders, only the first part is
GUARD_NAME_DIRS = ("app/src/db", "app/src/domain", "app/src/ops", "app/src/security", "app/installer", "app/apple/shell")
GUARD_TOP_DIRS = ("app/src/app/api", "app/src")
# "auth" is not the start of "author", but it is the start of "authorize"
_AUTH = r"auth(?!or(?!i[sz]))"
GUARD_NAMES = re.compile(rf"{_AUTH}|handover|credential|pairing|identit|signature|signer|^(?!.*chat).*channel")
# words that are also a part of other words: the letter case shows where a word starts
GUARD_WORDS = re.compile(r"(?:(?:^|[^A-Za-z])[Gg]od|[a-z0-9]God|GOD)(?![a-z])|(?:^|[^A-Za-z])god(?:acts|limits|record)"
                         r"|(?:(?:^|[^A-Za-z])[Ss]|[a-z0-9]S)ign(?:[-_]?(?:[Ii]ns?|[Oo]uts?)|ing)(?![a-z])|SIGN[-_]?(?:IN|OUT)"
                         r"|(?:(?:^|[^A-Za-z])[Ss]ession|[a-z0-9]Session|SESSION)(?!s?[-_]?[Ll]ength)")
CODE_DIRS = ("app/src", "app/installer", "app/connector", "app/cli", "app/scripts", "app/apple")
CODE_FILE = re.compile(r"\.(?:[cm]?[jt]sx?|pub|swift)$")
TYPES_FILE = re.compile(r"\.d\.[cm]?ts$")
# a pattern for `git grep -E` (POSIX): no \b and no (?:...)
GUARD_MARKS = (r"@supabase/ssr|\.(getUser|getSession|getClaims|exchangeCodeForSession|signInWith[A-Za-z]*|signOut|setSession|"
               r"refreshSession|verifyOtp|updateUser)[[:space:]]*\(|auth\.admin|resolve_(paired|service)_credential|redeem_pairing_code"
               r"|shell_handover_|runWithChannel|verifyRelease|verifySshsig|pinnedSigner|verifyEntitlementFile|ENTITLEMENT_SIGNER|install_entitlement"
               r"|jwtVerify|createVerify[[:space:]]*\(|subtle\.verify|[^A-Za-z]verify[^A-Za-z].*from[[:space:]]*[\"'](node:)?crypto")
# the tests of the guard files: each file under app/tests or app/e2e whose path below it matches, or whose text imports the code of
# a guard file
TEST_DIRS = ("app/tests", "app/e2e", "app/apple/shelltests")
GUARD_TESTS = re.compile(rf"(?:^|/)_harness\.|(?:^|/)connect[_.]"
                         rf"|^(?!.*chat).*channel|login|{_AUTH}|cookies|(?:^|/)origin\.|handover|connect_return"
                         r"|pairing|paired|credential|service_(?:identit|device|job|actor)|mcp_(?:client|remote)|signature|entitlement"
                         r"|owner|agent_(?:account|membership)|approval_r|runners?\.|installer/_|shell(?:rules|controller)tests")
GUARD_TEST_MARKS = (r"(domain/(godActs|pairing|shellHandover|connectReturn|remoteMcp)|security/entitlement|entitlement-signer"
                    r"|installer/(entitlement|signature|preflight))(\.[a-z]+)?[\"']|verifyRelease|verifySshsig")
# the files that an upgrade runs. This is the coordinator's reading of DEC-777, not the words
# of the founder. A fast upgrade runs these files on a live installation, so a person decides each change of the files.
# cli.mjs starts an upgrade, and it loads the other modules of the installer, at its start or in a later step. So the list is each
# file under this folder, a new one too. A type declaration runs no code, and a guide and a package file have their own rules.
INSTALLER_DIR = "app/installer"
INSTALLER_OTHER = re.compile(r"\.md$|/(?:package|package-lock|npm-shrinkwrap)\.json$|/(?:yarn\.lock|bun\.lockb?|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc)$")
# the security tests (DEC-717): a test that a key does not get out, a test of a right, and a test of who reads what.
# The founder decides each change of such a test. A file under app/tests or app/e2e
# counts when its path below that folder matches, or when its text, before or after the change, asks the database for a right
# or for a row policy, or reads as a client role (asUser of app/tests/db.ts). So a new test counts by its text also when its name does not tell the role.
SECURITY_TESTS = re.compile(r"(?:^|/)security/|nonmember|privilege|exposure|denylist|keys_(?:scan|never|authority|crypto)"
                            r"|provider_keys|inference_keys|(?:^|/)keys\.|access_rule|_grants|secret|readonly_checks|readpaths|_reads\.|storage_read|(?:^|/)headers\.|(?:^|/)tls\.|(?:^|[/_])rls")
SECURITY_CHECKS = ("app/scripts/readonly-checks.mjs", "app/scripts/storage-exposure.mjs")   # the same checks on a live database
SECURITY_TEST_MARKS = (r"has_[a-z_]+_privilege|pg_polic(y|ies)|relrowsecurity|asUser"
                       r"|[Ss][Ee][Tt] ([Ll][Oo][Cc][Aa][Ll] )?[Rr][Oo][Ll][Ee] (anon|authenticated|service_role)|[Ss][Ee][Ss][Ss][Ii][Oo][Nn] [Aa][Uu][Tt][Hh][Oo][Rr][Ii]"
                       r"|role_(table|routine|column)_grants|aclexplode|row_security_active")
# the access rules of the database (DEC-762): the row policies, and the functions that decide who is a member, who is signed in
# and how the owner is protected. A change of one can open data to a person with no new grant, so the founder decides it. The
# list of the functions is closed. It has two parts. The schema snapshot of the base gives the first part (rule_functions): each
# function that a trigger runs, and each function that a row policy reads, with the functions that it calls. The second part is each
# function whose name matches ACCESS_ROLE, except the names of ACCESS_OTHER, which show or name a thing and decide no access. The
# functions of the limits of GOD and of an AI, and of the check of an entitlement, are in the list by the coordinator's reading of
# DEC-777, not by the words of the founder: DEC-777 names the files. A new function with such a name is in the list until
# ACCESS_OTHER names it. test_governed_paths.py compares the list with the schema of the application.
SNAPSHOT = "schema.snapshot.sql"   # in the folder above the migrations
ACCESS_ROLE = re.compile(r"owner|member|admi(?:t|ssion)|credential|pairing|pair_device|device_token|revoke_device|handover|hand_over"
                         r"|org_admin|mcp_(?:client|redirect)|service_identit|identity_(?:change|names|ended)|end_identity|is_identity"
                         r"|act_(?:by|of)_identity|(?:^|_)god(?:_|$)|sign_in|runner_(?:write|refus|caps|manager)|(?:^|_)may_|entitle|^is_current_"
                         r"|_reader$|module_(?:write_allowed|readable)|key_secret|_guard$|who_grants|^project_view$")
ACCESS_OTHER = frozenset((
    "delivery_owner", "member_keys_allowed", "member_keys_offered", "member_keys_statement",
    "my_paired_credentials", "org_admin_view", "owner_export_after_end", "owner_recovery_status",
    "owner_recovery_view", "paired_credential_name", "paired_credentials_admin_view", "project_members_json", "request_holder_owner",
    "set_member_keys", "entitlement_ending_soon", "entitlement_fetch_state", "entitlement_notice", "entitlement_view", "set_entitlement_fetch",
    "god_one_line", "god_quote"))
RECORDS_KEYS = ("decisions", "progress", "standing")   # sdd/sdd.toml [paths]: the three records files


def merge_pairs(root, base, head):
    """(tip, [(old, new), ...]): what merging `head` into `base` lands, as pairs to compare. On git 2.38 or later one
    pair, the base tip and the merge result that `git merge-tree --write-tree` writes. On an older git (merge-tree exits
    128 with `unknown rev --write-tree`) one pair for each merge base, that merge base and `head`: a path counts as
    changed when it differs from any merge base. Raises SystemExit (fail closed) when git cannot read the base or the
    head, when the merge has a conflict, when there is no merge base, or when a git command fails."""
    tip = must(root, "rev-parse", "--verify", "--quiet", f"{base}^{{commit}}").strip()
    one = must(root, "rev-parse", "--verify", "--quiet", f"{head}^{{commit}}").strip()
    try:
        r = sdd_config.run_git(root, "merge-tree", "--write-tree", tip, one, timeout=300)
    except (OSError, subprocess.SubprocessError) as e:
        raise SystemExit(f"governed paths: git merge-tree failed ({e}); failing closed")
    if r.returncode == 0:
        tree = sdd_config.git_text(r.stdout).split("\n", 1)[0].strip()
        must(root, "cat-file", "-e", f"{tree}^{{tree}}")
        return tip, [(tip, tree)]
    if sdd_config.no_write_tree(r.returncode, sdd_config.git_text(r.stderr)):
        bases = must(root, "merge-base", "--all", tip, one).split()
        if not bases: raise SystemExit("governed paths: no merge base of the base and the head; failing closed")
        return tip, [(mb, one) for mb in bases]
    raise SystemExit(f"governed paths: git merge-tree exited {r.returncode} (a conflict, or git failed); failing closed")


def diff_lines(root, old, new, *pathspec):
    """(removed, added): the lines that old..new removes and adds, in the files of `pathspec` (every file when none).
    Read from `git diff -U0 --text` by the line counts of each hunk header, so a content line that looks like a header
    is still content; --text, so a .gitattributes line cannot hide a file's lines as binary. Only "\n" ends a line, so a
    line that holds a "\r" stays whole and each part of it is judged."""
    out = must(root, "diff", "-U0", "--text", "--no-renames", old, new, "--", *pathspec)
    removed, added, left = [], [], (0, 0)
    for line in out.split("\n"):
        if left != (0, 0):
            if line.startswith("\\"): continue   # "\ No newline at end of file"
            if line.startswith("-") and left[0]: removed.append(line[1:]); left = (left[0] - 1, left[1]); continue
            if line.startswith("+") and left[1]: added.append(line[1:]); left = (left[0], left[1] - 1); continue
            raise SystemExit("governed paths: git diff printed a hunk that its header does not count; failing closed")
        m = re.match(r"@@ -\d+(?:,(\d+))? \+\d+(?:,(\d+))? @@", line)
        if m: left = (int(m.group(1) or "1"), int(m.group(2) or "1"))
    if left != (0, 0): raise SystemExit("governed paths: git diff ended inside a hunk; failing closed")
    return removed, added


def line_parts(lines):
    """Each line of `lines`, and each part of a line that holds another line end ("\\r", U+2028 and the rest of
    str.splitlines()). Markdown shows such a part as a line of its own, so a row in it is judged too."""
    return [x for line in lines for x in ([line] if len(line.splitlines()) < 2 else [line, *line.splitlines()])]


def _table(data, name):
    return data[name] if isinstance(data, dict) and isinstance(data.get(name), dict) else {}


def _strings(value, default):
    if isinstance(value, str): return [value]
    return value if isinstance(value, list) and all(isinstance(v, str) for v in value) else default


def base_lists(root, tip):
    """The lists that judge a pull request, read from sdd/sdd.toml as committed at the base tip, never from the pull
    request: the approved paths, the records files, the migrations directory, the names of the person who acts (the
    approver and the GOD holders), the approver, and the holders (sdd_config.holders(): the entries of [roles] god other
    than the approver). A missing or mistyped value is the kit's default."""
    data, _ = toml_at(root, tip)
    d = sdd_config.DEFAULTS
    approved = _strings(_table(data, "approved").get("paths"), d["approved"]["paths"])
    paths = _table(data, "paths")
    records = [p for k in RECORDS_KEYS for p in _strings(paths.get(k), [d["paths"][k]])]
    migrations = _table(data, "implementation").get("migrations", d["implementation"]["migrations"])
    roles = _table(data, "roles")
    people = _strings(roles.get("approver"), []) + _strings(roles.get("god"), [])
    approver = roles.get("approver") if isinstance(roles.get("approver"), str) else ""
    holders = sdd_config.holders({"approver": approver, "god": _strings(roles.get("god"), [])})
    return ([a.rstrip("/") for a in approved if a.strip("/")], records,
            migrations.rstrip("/") if isinstance(migrations, str) else "", [p for p in people if p.strip()],
            approver.strip(), holders)


def _actor_names_person(line, people, approver="", holders=()):
    """True when the actor cell of a progress row (its fifth cell) names one of `people`: the first word of a name, as
    a whole word, casefolded. A line that is not a row of six cells is judged as a whole. The name of a holder (an entry
    of `holders`) counts only in its holder label "<holder> for <approver>", so the holder's other progress rows are not
    acts of the approver (REQ-MERGE-06)."""
    cells = sdd_config.cells(line)
    text = cells[4] if len(cells) >= 6 else line
    held = {sdd_config.person(h) for h in holders}
    for name in people:
        if sdd_config.person(name) in held:
            if sdd_config.holder_label(text, approver, [name]): return True
            continue
        if re.search(r"(?<!\w)" + re.escape(name.split()[0].casefold()) + r"(?!\w)", text.casefold()): return True
    return False


def _grammar():
    """records_grammar, the forms of the records lines of the approver's acts ([roles] approver), declared once. It is imported only here: the
    gate's governed-paths job copies this file and sdd_config.py alone, and its check needs no records forms. When it
    is missing, the check cannot tell (fail closed)."""
    try:
        import records_grammar
    except ImportError as e:
        raise SystemExit(f"governed paths: records_grammar.py is not installed ({e}); failing closed")
    return records_grammar


def decision_kept(line, approver, holders):
    """True when a decision row is kept for the approver (REQ-MERGE-06): its actor cell (the fourth cell) names the
    approver with no holder label, or it cannot be read (fewer than five cells, no DEC id, or an empty actor cell: fail
    closed). With no approver name (an empty `approver`), each row is kept (fail closed). A row of a holder labelled
    "<holder> for <approver>" alone is not kept."""
    if not str(approver).strip(): return True
    cells = sdd_config.cells(line, 5)
    if len(cells) < 5 or not re.fullmatch(r"DEC-\d+", cells[0]) or not cells[3].strip():
        return True
    return sdd_config.names_approver_unlabelled(cells[3], approver, holders)


def records_act(kind, line, people, approver="", holders=(), decision=None):
    """None when a records line (added, changed or removed) records no act of the approver ([roles] approver); else
    (why, kept) (REQ-MERGE-01 (f)). `kept` is True only when `holders` is not empty and the line is kept for the
    approver (REQ-MERGE-06): a decision row that decision_kept() keeps, a progress row with main-schema:, or an
    authorized-packages: line whose decision row, as `decision` (a callable: DEC id -> [rows] in the merge result)
    returns it, is kept or missing. The other reasons keep the change dangerous but are not kept."""
    records_grammar = _grammar()
    if kind == "decisions":
        if not line.lstrip().startswith("|"): return None
        return "a decision row", bool(holders) and decision_kept(line, approver, holders)
    if kind == "progress":
        kept = bool(holders) and bool(records_grammar.MAIN_SCHEMA.search(line))   # DEC-499 Q19 A
        if records_grammar.GATE_VERDICT.search(line) or records_grammar.GATE_VERDICT_OLD.search(line): return "a gate verdict", kept
        if records_grammar.CONSTITUTION_ADOPTED.search(line): return "a constitution adoption", kept
        if records_grammar.OVERRIDE.search(line): return "an override: token", kept
        if records_grammar.MAIN_SCHEMA.search(line): return "a main-schema: token", kept
        if line.lstrip().startswith("|") and _actor_names_person(line, people, approver, holders):
            return "an actor cell that names the approver", False
        return None
    m = records_grammar.AUTHORIZED_PACKAGES.search(line)
    if not m: return None
    if not holders: return "an authorized-packages: line", False
    # a digit after the id ("DEC-1000" read as DEC-100) names no row that can be read: the row is missing (kept)
    cut = m.end(2) < len(line) and line[m.end(2)].isdigit()
    rows = decision(m.group(2)) if decision and not cut else []
    return "an authorized-packages: line", not rows or any(decision_kept(r, approver, holders) for r in rows)


def tool_path(path):
    """True when a change of `path` is a change of the gate's tools: a WATCHED file, any file in a tools directory
    (TOOL_DIRS) other than a test module (test_*.py) or a file under fixtures/, or a file outside a tools directory that
    a tool runs (TOOL_RUN_FILES, TOOL_RUN_SCRIPTS). Python finds a module in the tools directory before the standard
    library, so any new module there can change what a tool runs."""
    if path in WATCHED:
        return True
    low = path.casefold()
    folder, _, name = low.rpartition("/")
    if low in TOOL_RUN_FILES or (folder == TOOL_RUN_SCRIPTS[0] and name.startswith(TOOL_RUN_SCRIPTS[1])
                                 and name.endswith(TOOL_RUN_SCRIPTS[2])):
        return True
    root = next((d for d in TOOL_DIRS if path.startswith(d + "/")), None)
    if root is None:
        return False
    parts = path[len(root) + 1:].split("/")
    return not (parts[0] == "fixtures" or (len(parts) == 1 and parts[0].startswith("test_") and parts[0].endswith(".py")))


def test_path(low):
    """The part of a casefolded path below the folder of the tests, or "" when it is not a test."""
    return next((low[len(d) + 1:] for d in TEST_DIRS if low.startswith(d + "/")), "")


def guard_path(path):
    """True when a change of `path` is a change of a guard file or of its test by its name alone."""
    low = path.casefold()
    if any(under(low, d) for d in GUARD_DIRS) or low in GUARD_FILES: return True
    stems = {f.rpartition(".")[0] for f in GUARD_FILES}   # the same file with another ending is the same guard file
    if CODE_FILE.search(low) and low.rpartition(".")[0] in stems: return True
    below = test_path(low)
    if below: return bool(GUARD_TESTS.search(below) or GUARD_WORDS.search(path[-len(below):]))
    if TYPES_FILE.search(low): return False
    if low.startswith(APP_DIR) and (GUARD_FOLDERS.search(low[len(APP_DIR):]) or GUARD_ROUTES.search(low[len(APP_DIR):])): return True
    if any(low.startswith(f + "/") for f in stems): return True   # a guard file that is a folder now
    for folder in (*GUARD_NAME_DIRS, *GUARD_TOP_DIRS):
        if not low.startswith(folder + "/"): continue
        rest = path[len(folder) + 1:]
        if folder in GUARD_TOP_DIRS: rest = rest.split("/")[0]
        return bool(CODE_FILE.search(low) and (GUARD_NAMES.search(rest.casefold()) or GUARD_WORDS.search(rest)))
    return False


def text_hits(root, rev, pattern, *folders):
    """The paths under `folders` whose text at `rev` (a commit or a tree) matches `pattern`, a POSIX extended expression.
    --text, so a file that git reads as binary is read too. git grep exits 1 when it finds none; each other failure stops the
    check (fail closed)."""
    must(root, "cat-file", "-e", f"{rev}^{{tree}}")
    r = sdd_config.run_git(root, "grep", "-l", "-z", "--text", "-E", "-e", pattern, rev, "--", *(f":(top,icase){d}" for d in folders))
    if r.returncode not in (0, 1): raise SystemExit("governed paths: git grep failed; failing closed")
    return {n[len(rev) + 1:] for n in sdd_config.git_text(r.stdout).split("\0") if n}


def marked_files(root, old, new, names):
    """{(kind, detail)}: the changed files that their text, before or after the change, makes a guard file, its test
    or a security test."""
    out = set()
    for kind, pattern, folders in (("guard-file", GUARD_MARKS, CODE_DIRS), ("guard-file", GUARD_TEST_MARKS, TEST_DIRS),
                                   ("security-test", SECURITY_TEST_MARKS, TEST_DIRS)):
        marked = text_hits(root, old, pattern, *folders) | text_hits(root, new, pattern, *folders)
        out |= {(kind, n) for n in marked.intersection(names) if CODE_FILE.search(n.casefold()) and not TYPES_FILE.search(n.casefold())}
    return out


_LEX = re.compile(r"--[^\n\r]*|/\*|\be'(?:[^'\\]|\\.|'')*'|'(?:[^']|'')*'|\"[^\"]*\"|(?<![\w$])(\$(?:[^\W\d]\w*)?\$).*?\1", re.S)
_COMMENT_END = re.compile(r"/\*|\*/")
# a string that the database shows and never runs: the text of a comment and of a message
_SHOWN = re.compile(r"(?:\bcomment\s+on\b[^;']*\bis|\braise\s+(?:exception|notice|warning|info|log|debug))\s*$")


def sql_code(text):
    """The text of a migration, casefolded, without its comments. A string that the database only shows becomes empty. The
    body of a function is read in the same way. A text that the tool cannot read stays whole, so it can only make a change wait."""
    text = text.casefold()
    return text if "standard_conforming_strings" in text else _without_comments(text)


def _without_comments(text):
    out, at = [], 0
    while m := _LEX.search(text, at):
        out.append(text[at:m.start()]); at = m.end()
        if m[0] == "/*":
            depth = 1   # block comments nest
            while depth:
                end = _COMMENT_END.search(text, at)
                if not end: return text
                depth += 1 if end[0] == "/*" else -1; at = end.end()
            out.append(" ")
        elif m[0].startswith("--"): out.append(" ")
        elif m[1]: out.append(m[1] + _without_comments(m[0][len(m[1]):-len(m[1])]) + m[1])
        else: out.append("''" if m[0][0] != '"' and _SHOWN.search("".join(out[-12:])) else m[0])
    return "".join(out) + text[at:]


_GAP = r"(?:\s|/\*.*?\*/|--[^\n\r]*[\n\r])+"   # white space or a comment: a statement in a string can hold one
_G = rf"(?:{_GAP})?"
_NAME = r"(?:\"[^\"]+\"|[a-z_0-9$]+)"
_POLICY = re.compile(rf"\b(create|alter|drop){_GAP}policy\b", re.S)
_POLICY_ON = re.compile(rf"{_GAP}(?:if{_GAP}exists{_GAP})?{_NAME}{_GAP}on{_GAP}({_NAME}(?:\s*\.\s*{_NAME})?)({_GAP}as{_GAP}restrictive\b)?", re.S)
_ROW_SECURITY_OFF = re.compile(rf"\b(?:disable|no{_GAP}force){_GAP}row{_GAP}level{_GAP}security\b", re.S)
_TABLE = re.compile(rf"\b(create|drop|alter){_GAP}(?:unlogged{_GAP})?table{_GAP}(?:only{_GAP})?(if{_GAP}(?:not{_GAP})?exists{_GAP})?({_NAME}(?:\s*\.\s*{_NAME})?)", re.S)
_RENAME = re.compile(rf"\brename{_GAP}to{_GAP}({_NAME})", re.S)
_FUNCTION = re.compile(rf"\b(?:create|alter|drop)(?:{_GAP}or{_GAP}replace)?{_GAP}(?:function|routine|procedure)\b([^;]*)", re.S)
_FIRST_NAME = re.compile(rf"{_GAP}(?:if{_GAP}exists{_GAP})?({_NAME}(?:\s*\.\s*{_NAME})?)", re.S)
# triggers and views (the coordinator's reading of DEC-721, not sure means wait): a trigger can hold a protection and a view
# can decide who reads what, and the tool cannot tell which one does. A new trigger can change the row that is written, and a table
# takes its triggers and policies with it when it is dropped or gets another name
_REPLACE = rf"or{_GAP}replace{_GAP}"
_TRIGGER = re.compile(rf"\b(create{_GAP}(?:{_REPLACE})?(?:constraint{_GAP})?|drop{_GAP}|alter{_GAP})trigger\b(?:{_GAP}(?:if{_GAP}exists{_GAP})?{_NAME}"
                      rf"(?:(?:(?!\bon\b)[^;])*?\bon{_GAP}(?:only{_GAP})?({_NAME}(?:\s*\.\s*{_NAME})?))?)?", re.S)
_TRIGGER_OFF = re.compile(rf"\b(?:disable|enable{_GAP}replica){_GAP}trigger\b", re.S)
_TRIGGERS_OFF = re.compile(r"\bsession_replication_role\b")
_VIEW_KIND = rf"(?:(?:temp|temporary|recursive|materialized){_GAP})*view\b"
_VIEW = re.compile(rf"\b(create{_GAP}{_REPLACE}|create{_GAP}|drop{_GAP}|alter{_GAP}){_VIEW_KIND}(?:{_GAP}(?:if{_GAP}(?:not{_GAP})?exists{_GAP})?"
                   rf"({_NAME}(?:\s*\.\s*{_NAME})?))?", re.S)
_TABLE_STEP = re.compile(rf"\b(create|drop){_GAP}((?:(?:global|local|temp|temporary|unlogged|foreign){_GAP})*)table\b(?:{_GAP}(if{_GAP}(?:not{_GAP})?exists{_GAP})?"
                         rf"((?:{_NAME}\s*\.\s*)?{_NAME}(?:\s*,\s*(?:{_NAME}\s*\.\s*)?{_NAME})*))?", re.S)
_CASCADE = re.compile(rf"\bdrop{_GAP}(?:owned\b|[^;]*(?<!delete )(?<!update )\bcascade\b)", re.S)
_PATCH = re.compile(r"pg_get_functiondef|\bprosrc\b|\bpg_proc\b")
_SEARCH_PATH = re.compile(rf"(?:\A|;)\s*set\s+(?:(?:local|session)\s+)?search_path\b|\bset_config\b", re.S)


def created(code, pattern):
    """The matches of `pattern` in `code` that start in the plain text of the migration, not in a string or the body of a
    function. Only such a step surely creates its object. A migration that sets the search path itself has none, because the tool
    cannot tell the schema of a name."""
    plain = _LEX.sub(lambda m: m[0] if m[0][0] == '"' else " " * len(m[0]), code)
    return [] if _SEARCH_PATH.search(plain) or "standard_conforming_strings" in code else [m for m in pattern.finditer(code) if plain[m.start()] != " "]


def bare_name(name):
    """The name of a table or function with no quotes and with no schema when the schema is public."""
    parts = [p.strip().strip('"') for p in name.split(".")]
    return parts[-1] if len(parts) == 1 or parts[0] == "public" else ".".join(parts)


def access_function(name, listed=()):
    """True when `name` is a function of the closed list: `listed` is its part from the snapshot (rule_functions)."""
    return name in listed or (bool(ACCESS_ROLE.search(name)) and name not in ACCESS_OTHER)


def rule_functions(snapshot):
    """The functions of the schema snapshot that a trigger runs, and those that a row policy reads, with each function that these
    call in turn. Empty when the text holds no function."""
    bodies = {}
    for part in re.split(r"(?m)^(?=create )", snapshot.casefold()):
        m = re.match(r"create or replace function public\.\"?([a-z_0-9$]+)", part)
        if m: bodies[m[1]] = bodies.get(m[1], "") + part[m.end():]
    calls = lambda text: set(re.findall(r"\b([a-z_0-9$]+)\"?\s*\(", text)) & set(bodies)
    out, todo = set(), {n for n, body in bodies.items() if re.search(r"(?m)^\s*returns (?:event_)?trigger\b", body)}
    for policy in re.findall(r"(?m)^create policy [^\n]*", snapshot.casefold()): todo |= calls(policy)
    while todo:
        name = todo.pop(); out.add(name); todo |= calls(bodies[name]) - out
    return out


def function_changes(code, listed=()):
    """What `code` (sql_code) does to a function of the closed list, as details (`listed`: access_function; when it is None the base
    has no snapshot, and each trigger function, and each function that is altered or dropped, counts): it creates, alters or drops one, or it changes
    the text of functions with the catalog of the database and names one, or does not say which."""
    out, blind, listed = [], listed is None, listed or ()
    for m in _FUNCTION.finditer(code):
        first = _FIRST_NAME.match(m.group(1))
        if not first: out.append("changes a function in a form that the tool cannot read"); continue
        # a drop can name more than one function; the text after the name of a create or an alter is its arguments and body
        names = re.findall(r"[a-z_0-9$]+", m.group(1)) if m.group(0).startswith("drop") else [bare_name(first.group(1))]
        out += [f"changes the function {n}" for n in names if access_function(n, listed)]
        if blind and (not m.group(0).startswith("create") or re.search(rf"\breturns{_GAP}[^$]*?trigger\b", m.group(1), re.S)):
            out.append(f"changes the function {bare_name(first.group(1))}, and the base has no schema snapshot that tells who runs it")
    if _PATCH.search(code) and "execute" in code:
        end = r"(?:\(|')" if "proname" in code else r"\("
        out += [f"changes the function {n}" for n in re.findall(rf"'(?:public\.)?\"?([a-z_0-9$]+)\"?\s*{end}", code) if access_function(n, listed)]
        if re.search(r"'\"?(?:auth|storage)\"?\s*\.", code): out.append("changes a function of the schema of sign-in or of the storage")
        if re.search(r"\bpg_proc\b", code): out.append("changes functions that it finds in pg_proc, so the tool cannot tell which")
    return out


def trigger_and_view_changes(code, made):
    """What `code` (sql_code) does to a trigger or a view that was there before, as details. `made` holds the names of the tables
    and views that the same change creates: a trigger on one, and a change of one, are ordinary."""
    out = []
    for m in _TRIGGER.finditer(code):
        verb = "replaces" if "replace" in m.group(1) else "adds" if m.group(1).startswith("create") else "drops" if m.group(1).startswith("drop") else "changes"
        if not m.group(2): out.append(f"{verb} a trigger in a form that the tool cannot read")
        elif bare_name(m.group(2)) not in made: out.append(f"{verb} a trigger on {bare_name(m.group(2))}")
    for m in _TRIGGER_OFF.finditer(code):
        # the table is in the alter table of the same statement
        table = [t for _, _, t in _TABLE.findall(code[code.rfind(";", 0, m.start()) + 1:m.start()])][-1:]
        if not table or bare_name(table[0]) not in made: out.append(f"turns off a trigger on {bare_name(table[0]) if table else 'a table that the tool cannot read'}")
    if _TRIGGERS_OFF.search(code): out.append("can turn off all triggers (session_replication_role)")
    for m in _VIEW.finditer(code):
        first = m.group(1).split()[0].split("/")[0]
        if not m.group(2): out.append(f"{first} view in a form that the tool cannot read")
        elif bare_name(m.group(2)) not in made and not (first == "create" and "replace" not in m.group(1)):
            out.append(f"changes or drops the view {bare_name(m.group(2))}")
    if _CASCADE.search(code): out.append("drops what depends on an object or belongs to a role, so the tool cannot tell which triggers and views")
    return out


def dropped_tables(codes):
    """[(index, detail)]: each drop of a table that was there before, in `codes`, the migrations of a change in their order. A drop
    of a table that an earlier step of the same change creates is ordinary."""
    out, made, temp, renamed = [], set(), set(), {bare_name(n) for code in codes for n in _RENAME.findall(code)}
    for i, code in enumerate(codes):
        sure = {m.start() for m in created(code, _TABLE_STEP)}
        for m in _TABLE_STEP.finditer(code):
            verb, kind, maybe, tables = (x or "" for x in m.groups())
            names = [t.strip() for t in tables.split(",") if t.strip()]
            if verb == "create":
                (temp if "temp" in kind else made).update(t if "temp" in kind else bare_name(t) for t in names if not maybe and m.start() in sure)
                continue
            if not names: out.append((i, "drops a table in a form that the tool cannot read"))
            for t in names:
                if t in temp: temp.discard(t)   # a drop that names a schema is not a drop of the temporary table
                elif bare_name(t) in made - renamed: made.discard(bare_name(t))
                else: out.append((i, f"drops the table {bare_name(t)}"))
    return out


_OTHER_RULES = (
    (re.compile(rf"\b(?:create{_GAP}(?:{_REPLACE})?|drop{_GAP}|alter{_GAP}|disable{_GAP}|enable{_GAP}replica{_GAP})rule\b", re.S), "changes a rule of a table"),
    (re.compile(rf"\bevent{_GAP}trigger\b", re.S), "changes an event trigger"),
    (re.compile(r"\b(?:bypassrls|superuser)\b"), "gives a role the right to pass the row policies"),
    (re.compile(rf"\bgrant{_GAP}{_NAME}(?:\s*,\s*{_NAME})*{_GAP}to\b|\bcreate{_GAP}(?:role|user|group)\b|\balter{_GAP}group\b", re.S), "makes a role or gives a role to another role"),
    (re.compile(rf"\balter{_GAP}(?:role|user|database|system)\b", re.S), "changes a role or a setting of the database"),
    (re.compile(rf"\b(?:create{_GAP}(?:{_REPLACE})?|alter{_GAP}|drop{_GAP})(?:(?:function|routine|procedure){_G}(?:if{_GAP}exists{_G})?(?:[^;(]*?\([^()]*\)\s*,\s*)*\"?(?:auth|storage)"
                rf"|(?:(?:foreign|unlogged|materialized|recursive){_GAP})*(?:table|view|type){_G}(?:if{_GAP}(?:not{_GAP})?exists{_G})?(?:only{_G})?\"?auth)\"?\s*\."
                rf"|\b(?:create|alter|drop){_GAP}schema{_G}(?:if{_GAP}(?:not{_GAP})?exists{_G})?\"?(?:auth|storage)\b", re.S),
     "changes the schema of sign-in or of the storage"),
    (re.compile(rf"\balter{_GAP}(?:foreign{_GAP})?table\b[^;]*\bowner{_GAP}to\b|\breassign{_GAP}owned\b", re.S), "gives a table to another role"),
    (re.compile(rf"\balter{_GAP}(?:function|routine|procedure)\b[^;]*\bsecurity{_GAP}definer\b", re.S), "lets a function run with the rights of its owner"),
    (re.compile(rf"\balter{_GAP}(?:default{_GAP}privileges|publication)\b", re.S), "changes the default privileges or a publication"),
    (re.compile(r"\bu&\""), "writes a name in a form that the tool cannot read"),
    (re.compile(rf"\bdrop{_GAP}schema\b", re.S), "drops a schema"),
    (re.compile(rf"\b(?:insert{_GAP}into|update|delete{_GAP}from|merge{_GAP}into|copy|truncate(?:{_GAP}table)?){_GAP}(?:only{_GAP})?"
                rf"(?:(?:\"?(?:public|pg_catalog|storage)\"?)\s*\.\s*)?\"?(pg_[a-z_]+|entitlement_signers|org_admins|god_holders|buckets|auth\"?\s*\.\s*\"?[a-z_0-9$]+)\b", re.S), "writes the table "))
_MOVED = re.compile(rf"\balter{_GAP}(?:foreign{_GAP})?(?:table|(?:materialized{_GAP})?view)\b(?:(?!\balter\b)[^;])*?(?:\brename{_GAP}to\b|\bset{_GAP}schema\b)", re.S)
_MOVE = re.compile(rf"\balter{_GAP}(?:foreign{_GAP})?(?:table|(?:materialized{_GAP})?view){_G}(?:\bif{_GAP}exists{_G})?(?:\bonly{_G})?"
                   rf"({_NAME}(?:\s*\.\s*{_NAME})?){_G}\*?{_G}(?:rename{_GAP}to{_G}({_NAME})|set{_GAP}schema{_G}({_NAME}))", re.S)


_EXECUTE = re.compile(rf"(?<!')\bexecute\b(?!{_GAP}(?:function|procedure|on|privilege)\b)(?!\s*[,;)'])|(?<!')\bexecute(?=\s*')", re.S)
# what a statement that code runs must show at its start: a literal with the verb and, for create, alter and drop, the kind of the object
_READABLE = re.compile(rf"{_G}(?:format\s*\({_G})?(?:'|\$[a-z_0-9]*\$)\s*(?:(?:create|alter|drop){_GAP}(?:{_REPLACE})?[a-z]+\b(?!')"
                       r"|(?:select|insert|update|delete|with|merge|values|set|reset|lock|truncate|copy|grant|revoke|comment|analyze|refresh|notify|call|do|perform|explain)\b)", re.S)


def joined(code):
    """`code` with each two literals that `||` or a new line divides as one literal, so a statement in parts reads as a whole."""
    return re.sub(r"'\s*\|\|\s*'|'[^\S\n]*\n\s*'", "", code)


def hidden_statements(code):
    """A finding when `code` runs a statement whose start the tool cannot read. A patch of a function (_PATCH) runs a text that it
    reads from the database: function_changes reads its name."""
    for m in _EXECUTE.finditer(code):
        rest = code[m.end():]
        if _READABLE.match(rest): continue
        literal = re.match(rf"{_G}(?:[a-z_]+\s*\({_G})?(?:e?'|\$)", rest) and not re.match(rf"{_G}(?:regexp_)?replace\b", rest)
        if literal or not _PATCH.search(code): return ["runs a statement that the tool cannot read"]
    if _EXECUTE.search(code) and re.search(rf"\b(?:create|alter|drop){_GAP}(?:%|'\s*(?:\|\||,))", code, re.S): return ["runs a statement that the tool cannot read"]
    return []


def other_rule_changes(code):
    """What `code` (sql_code) does to who can read or write by another way than a policy, a function, a trigger or a view."""
    return [says + (m.group(1) if m.groups() else "") for pattern, says in _OTHER_RULES for m in pattern.finditer(code)]


def moved_tables(codes):
    """([(index, detail)], names, names): the moves (a new name or another schema) of tables and views in `codes`, the migrations of a
    change in their order. A move that the tool cannot read is a finding. So is a move of a table that was there before, when the
    same change gives its name to another table: the policies and triggers do not go with the name. The first
    names are the old and the new names of the tables that were there before. The second names are the new names of the tables that
    the change creates."""
    out, steps = [], []
    for i, code in enumerate(codes):
        sure = {m.start() for pattern in (_TABLE, _VIEW) for m in created(code, pattern)}
        for m in _TABLE.finditer(code):
            if m[1] == "create": steps.append(((i, m.start()), bare_name(m[3]), "new" if m.start() in sure and not m[2] else "perhaps"))
        for m in _VIEW.finditer(code):
            if m[2] and m[1].startswith("create"): steps.append(((i, m.start()), bare_name(m[2]), "new" if m.start() in sure and "replace" not in m[1] else "perhaps"))
        for m in _MOVED.finditer(code):
            move = _MOVE.match(code, m.start())
            if not move: out.append((i, "gives a table a new name in a form that the tool cannot read")); continue
            steps.append(((i, m.start()), bare_name(move[1]), "gone"))
            to = move[2] or f"{move[3]}.{move[1].split('.')[-1]}"
            steps.append(((i, m.start()), bare_name(to), "moved in"))   # directly after its "gone": sorted() keeps the order
    own, away, others, ours = set(), set(), set(), False   # ours: the table that moves is one that this change creates
    for (i, _), name, what in sorted(steps, key=lambda s: s[0]):
        if what == "gone":
            ours = name in own
            (own.discard if ours else away.add)(name)
        else:
            if name in away: out.append((i, f"replaces the table {name}"))
            if what == "new" or (what == "moved in" and ours): own.add(name)
            elif what == "moved in": others.add(name)
    return out, away | others, {n for _, n, what in steps if what == "moved in"} & own - away - others


def access_rules(root, old, new, names, migrations):
    """{("access-rule", detail)}: what the changed migrations do to the access rules (DEC-762).
    A new migration: a policy on a table that the same change creates is a rule for new data, and a new restrictive policy
    makes the rules tighter, so these are ordinary. Another create (policies of one table add up), an alter, a drop, row
    security off, and a change of a function of the closed list are findings. So are a trigger that is added, dropped, turned
    off or replaced, a table that is dropped, and a view that is changed or dropped, when the same change does not create the table
    or the view.
    A migration that was there before and is changed, deleted or renamed: any access rule in its text, before or after, is a
    finding, because the tool does not compare two versions of a rule. A form that the tool cannot read is a finding
    too (DEC-721)."""
    files = sorted(n for n in names if n.casefold().endswith(".sql") and (not migrations or under(n, migrations)))
    was = {n: text_at(root, old, n) for n in files}
    fresh = {n: sql_code(text_at(root, new, n) or "") for n in files if was[n] is None}
    listed = rule_functions(text_at(root, old, f"{migrations.rpartition('/')[0]}/{SNAPSHOT}") or "") or None if migrations else None
    moved, gone, ours = moved_tables(list(fresh.values()))
    out = {(list(fresh)[i], d) for i, d in (*dropped_tables(list(fresh.values())), *moved)}
    if any("execute" in c for c in fresh.values()):
        out |= {(list(fresh)[i], d) for i, d in moved_tables([joined(c) for c in fresh.values()])[0]}
    made = set()
    for code in fresh.values():
        made |= {bare_name(m[3]) for m in created(code, _TABLE) if m[1] == "create" and not m[2]}
        gone |= {bare_name(t) for m in _TABLE_STEP.finditer(code) if m[1] == "drop" for t in (m[4] or "").split(",")}
        gone |= {bare_name(n) for n in _RENAME.findall(code)}
    for code in fresh.values():
        for how, view in _VIEW.findall(code):
            if not view: continue
            if how.startswith("drop"): gone.add(bare_name(view))
        made |= {bare_name(m[2]) for m in created(code, _VIEW) if m[2] and m[1].startswith("create") and "replace" not in m[1]}
    made = (made - gone) | ours
    for n, code in fresh.items():
        whole = joined(code)
        out |= {(n, d) for d in hidden_statements(whole)}
        if whole != code and "execute" in code: out |= {(n, d) for _, d in dropped_tables([whole])}
    for n, code in [(n, c) for n, code in fresh.items() for c in ({code, joined(code)} if "execute" in code else {code})]:
        for m in _POLICY.finditer(code):
            verb, on = m.group(1), _POLICY_ON.match(code, m.end())
            if not on: out.add((n, f"{verb} policy in a form that the tool cannot read")); continue
            if verb == "alter" or not (bare_name(on.group(1)) in made or (verb == "create" and on.group(2))):
                out.add((n, f"{verb} policy on {bare_name(on.group(1))}"))
        if _ROW_SECURITY_OFF.search(code): out.add((n, "turns row security off"))
        out |= {(n, d) for d in (*function_changes(code, listed), *trigger_and_view_changes(code, made), *other_rule_changes(code))}
    for n in files:
        if n in fresh: continue
        for code in (sql_code(was[n]), sql_code(text_at(root, new, n) or "")):
            if _POLICY.search(code) or re.search(rf"\brow{_GAP}level{_GAP}security\b", code, re.S) or function_changes(code, listed) or other_rule_changes(code) or hidden_statements(joined(code)) \
                    or trigger_and_view_changes(code, ()) or dropped_tables([code]) or any(moved_tables([code])[:2]) or re.search(r"\bview\b", code):
                out.add((n, "an earlier migration with an access rule changes"))
    return {("access-rule", f"{n}: {d}") for n, d in out}


def path_kinds(path, approved):
    """The kinds of dangerous change that a change of `path` is by its name alone."""
    low, parts = path.casefold(), path.casefold().split("/")
    out = []
    if under(path, ".github"): out.append("github")
    if path == CONFIG: out.append("config")
    if tool_path(path): out.append("tool")
    if any(under(path, a) for a in approved): out.append("approved-text")
    if parts[-1] in DISCIPLINE_NAMES or DISCIPLINE_DIR in parts[:-1] or parts[-1] == DISCIPLINE_DIR or path in DISCIPLINE_FILES:
        out.append("discipline")
    if (path in GATE_INPUT_FILES or parts[-1] in GATE_INPUT_NAMES or GATE_INPUT_DIR in parts
            or ("/".join(parts[:-1]) in RESOLUTION_DIRS and parts[-1] in RESOLUTION_NAMES)
            or under(low, REQUIRED_WORKFLOWS)): out.append("gate-input")
    folder, _, name = path.rpartition("/")
    if ((folder == GRANT_MIGRATION[0] and name.endswith(GRANT_MIGRATION[1])) or under(path, GRANT_ROUTES)
            or low in RUNNER_GRANT_FILES): out.append("grant-file")
    if guard_path(path): out.append("guard-file")
    if low.startswith(INSTALLER_DIR + "/") and not TYPES_FILE.search(low) and not INSTALLER_OTHER.search(low): out.append("installer-file")
    if SECURITY_TESTS.search(test_path(low)) or low in SECURITY_CHECKS: out.append("security-test")
    return out


def _decision_rows(root, rev, rel):
    """A callable: a DEC id -> the rows of the decision log `rel` as `rev` (the merge result) holds it whose first cell
    is that id. The log is read once, when first asked; a log that `rev` does not hold has no rows. A git failure stops
    the check (text_at, fail closed)."""
    rows = {}
    def lookup(dec_id):
        if "text" not in rows:
            rows["text"] = text_at(root, rev, rel) or ""
        return [l for l in line_parts(rows["text"].split("\n")) if l.lstrip().startswith("|") and sdd_config.raw_cells(l)[0] == dec_id]
    return lookup


def dangerous_changes(root, base, head):
    """[(kind, detail)]: the dangerous changes of a pull request whose head commit is `head`, into the branch whose tip
    is `base` (REQ-MERGE-01; plan §31 items 1 to 3). Empty when it has none. What lands is judged: the merge result
    (merge_pairs), with --no-renames and no diff filter, so a deletion counts and both names of a rename count. The
    approved paths, the records files and the people are read from the base tip (base_lists); WATCHED and the other
    lists are this file's constants, and review-evidence runs the base branch's copy of this file. Raises SystemExit
    when it cannot tell (fail closed): the caller then treats the pull request as dangerous. Each kind is one of
    DANGER_KINDS. The kind KEPT is found only when [roles] god of the base tip lists a holder (REQ-MERGE-06): a
    change of sdd/sdd.toml, and each records line that records_act() keeps, also gives a KEPT finding. A migration
    line is dangerous when it holds a grant function's or table's name as plain text. A
    line that writes the name in another form (an escaped identifier, or dynamic SQL that joins its parts) is not found:
    the database-push grant (REQ-INB-02, DEC-066) is the control for that risk."""
    root = Path(root)
    tip, pairs = merge_pairs(root, base, head)
    approved, records, migrations, people, approver, holders = base_lists(root, tip)
    found = set()
    for old, new in pairs:
        names = [n for n in must(root, "diff", "--name-only", "--no-renames", "-z", old, new, "--").split("\0") if n]
        for n in names:
            for kind in path_kinds(n, approved): found.add((kind, n))
        found |= marked_files(root, old, new, names)
        if holders and CONFIG in names:   # Q30 A, DEC-503: any change of sdd/sdd.toml is kept for the approver
            found.add((KEPT, f"{CONFIG}: any change of it is kept for the approver (Q30 A, DEC-503)"))
        for e in enforcement_changes(root, old, new): found.add(("gate-rule", e))
        decision = _decision_rows(root, new, records[0]) if holders and records else None
        for key, rel in zip(RECORDS_KEYS, records):
            if rel not in names: continue
            removed, added = diff_lines(root, old, new, rel)
            for sign, lines in (("-", removed), ("+", added)):
                for line in line_parts(lines):
                    act = records_act(key, line, people, approver, holders, decision)
                    if not act: continue
                    why, kept = act
                    found.add(("records", f"{rel}: {sign} {why}: {line[:120]}"))
                    if kept: found.add((KEPT, f"{rel}: {sign} {why}: {line[:120]}"))
        _, added = diff_lines(root, old, new)
        for line in added:
            if NOSEM in line.casefold(): found.add(("nosem", line.strip()[:120]))
        found |= access_rules(root, old, new, names, migrations)
        spec = [migrations] if migrations else [f":(glob)**/*.sql"]
        _, added = diff_lines(root, old, new, *spec)
        for line in added:
            low = line.casefold()
            hit = [g for g in GRANT_NAMES if g in low]
            if hit: found.add(("grant-migration", f"{', '.join(hit)}: {line.strip()[:120]}"))
    return sorted(found)


def declared(root):
    """True when the head commit's message, its last parent's when it is a merge, or SDD_GATE_DECLARED holds TOKEN."""
    texts = [os.environ.get("SDD_GATE_DECLARED", ""), git(root, "log", "-1", "--format=%B", "HEAD") or ""]
    parents = (git(root, "rev-list", "--parents", "-n", "1", "HEAD") or "").split()[1:]
    if len(parents) > 1: texts.append(git(root, "log", "-1", "--format=%B", parents[-1]) or "")
    return any(TOKEN in t for t in texts)


def comparable(root, base):
    return bool(base) and base != ZERO and git(root, "cat-file", "-e", f"{base}^{{commit}}") is not None


def main(argv=None):
    sdd_config.show_each_letter()   # a changed file can have a name with a letter that the terminal does not have
    ap = argparse.ArgumentParser(description="Fail when a change touches a path SDD does not govern.")
    ap.add_argument("--base", required=True, help='the commit the change is compared with ("" when there is none)')
    a = ap.parse_args(argv)
    root = repo_root()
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
        # REC-AUDIT-005 tools-ci-1#11: the run reads the title from its event, so a title edit alone re-runs nothing
        print(f"governed paths: this change alters the gate's own enforcement; if that is intended, put {TOKEN} in the head "
              "commit's message and push, or in the pull request title and then push a new commit (an empty one, git commit "
              "--allow-empty, counts) or close and reopen the pull request: editing the title alone starts no run, and a "
              "re-run replays the old title. So the change is visible and deliberate (review 6130228167 M1; what controls "
              "it is who may push and merge, DEC-117 and DEC-097)")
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
