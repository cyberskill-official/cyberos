#!/usr/bin/env python3
"""The install contract of a module's repository part (T-INST01-01; spec REQ-INST-01 to -03, plan section 28,
AC-INST-01).

Every setup that writes into a repository follows it: `sdd_init.py init` and `adopt`, and `kit.py install`.

1. It detects the case: greenfield (nothing but .git and the git-ignored .sdd/), brownfield (other files, but no
   sdd/sdd.toml) or bluefield (an sdd/sdd.toml from an earlier setup).
2. Before it writes anything, it shows the setup report: the case, the tree hash before setup, every path it will
   write with its action (create, change or leave), every refusal it found and the undo command.
3. A run that finds a refusal writes nothing. A run without one writes exactly the listed paths.
4. The undo (`sdd_init.py undo`) returns the repository to the tree taken before setup.

The tree is what git shows of the directory: the tracked files and the untracked files that are not ignored. The
directory can be the top of a git work tree or a directory below it. When it is in no git work tree, or git ignores
the directory itself, the tree is every file. The .git directory and the git-ignored .sdd/ directory (the installed
kit and the setup record) are never part of it, and neither is a path that is only in git's index (a file that setup
wrote and the person staged, then the undo removed). The tree hash is the SHA-256 of the sorted lines
"<path> <kind> <sha256>", one for each file (kind: file, exec or link).

One setup or undo at a time runs in a directory (setup_lock). A setup never writes over a file (create_file), and it
does not start while the record of an earlier setup is there, because a new record would replace the only copy of the
tree before that setup.

kit.py is committed into a project as one standard-library file, so it cannot import this module there. It renders its
report in this form with its own copy of ACTIONS and of the report lines; test_install_contract.py checks that both
agree.

Standard library only, Python 3.10+.
"""
import contextlib, datetime, hashlib, json, os, shutil, subprocess, tempfile
from pathlib import Path
try: import fcntl
except ImportError: fcntl = None   # no flock on this system: create_file still stops a write over a file

CASES = ("greenfield", "brownfield", "bluefield")
ACTIONS = ("create", "change", "leave")
RECORD = ".sdd/setup.json"          # the setup record: the tree before setup and what setup wrote (git-ignored)
OUTSIDE_TREE = (".git", ".sdd")     # top-level names that are never part of the tree
# The form of the record. 1 (no "version" in the record): below the top of a git work tree, the tree was every file,
# git-ignored files too. 2: the tree of the module text, and "file_hashes". The undo reads both.
RECORD_VERSION = 2
# Refusal codes, declared once: each refusal of a setup or an undo names one of them.
REFUSALS = {
    "not-a-directory": "the target exists and is not a directory",
    "not-empty": "init needs a new or empty directory (it may hold only .git and .sdd); use adopt for an existing repository",
    "set-up-already": "the repository has sdd/sdd.toml; use `sdd_init.py configure` and `verify`",
    "record-exists": "the record of an earlier setup (.sdd/setup.json) is there; a new setup would replace it, and then nothing could undo the earlier one",
    "setup-running": "another setup or undo runs in this directory now; wait until it ends, then run the command again",
    "no-status-block": "README.md, AGENTS.md and their sdd/ alternatives all exist, so the status block has no place",
    "path-blocked": "a part of the path exists and is not a directory",
    "path-through-link": "a part of the path is a symbolic link, so the write could leave the repository",
    "no-record": "no setup record (.sdd/setup.json); nothing to undo",
    "changed-since-setup": "a file setup wrote has changed since; pass --force to remove it all the same",
    "tree-differs": "the tree after the undo would not match the tree before setup; nothing is removed",
    "tree-differs-after-removal": "the setup's files are removed, but the tree does not match the tree before setup; the record stays",
    "bad-record": "the setup record is not in the form that setup writes, or names a path outside the repository, a path in .git or .sdd, or a directory where setup wrote a file",
    "kit-dir-unsafe": ".sdd is a symbolic link or not a directory",
}


def detect_case(root):
    """greenfield, brownfield or bluefield for the directory root (which may not exist yet)."""
    root = Path(root)
    if os.path.lexists(root / "sdd/sdd.toml"): return "bluefield"
    if not root.is_dir() or all(p.name in OUTSIDE_TREE for p in root.iterdir()): return "greenfield"
    return "brownfield"


def _git_files(root, version=RECORD_VERSION):
    git = lambda *args: subprocess.run(["git", "-C", str(root), *args], capture_output=True)
    try:   # without git installed, the tree is every file (review L13)
        r = git("rev-parse", "--is-inside-work-tree", "--show-toplevel")
        inside, _, top = os.fsdecode(r.stdout).partition("\n")
        if r.returncode != 0 or inside != "true": return None
        if Path(top.strip()).resolve() != Path(root).resolve():   # below the top (INST-3)
            if version < 2: return None
            # git lists no untracked file in a directory that it ignores, so it cannot say what is there
            if git("check-ignore", "-q", ".").returncode != 1: return None
        r = git("ls-files", "-z", "-c", "-o", "--exclude-standard")   # paths below root, relative to it
    except OSError:
        return None
    if r.returncode != 0: return None
    return {p for p in r.stdout.decode("utf-8", "surrogateescape").split("\0") if p}


def tree_files(root, version=RECORD_VERSION):
    """The sorted paths of the tree (see the module text), by the rule of the given record version."""
    root = Path(root)
    if not root.is_dir(): return []
    files = _git_files(root, version)
    if files is None:
        files = set()
        for dirpath, dirnames, filenames in os.walk(root):
            if Path(dirpath) == root: dirnames[:] = [d for d in dirnames if d not in OUTSIDE_TREE]
            for name in filenames + [d for d in dirnames if Path(dirpath, d).is_symlink()]:
                files.add(Path(dirpath, name).relative_to(root).as_posix())
    return sorted(p for p in files if p.split("/", 1)[0] not in OUTSIDE_TREE)


def file_entry(root, rel):
    """(kind, sha256) of one path of the tree."""
    p = Path(root) / rel
    if p.is_symlink(): return "link", hashlib.sha256(os.readlink(p).encode("utf-8", "surrogateescape")).hexdigest()
    if not p.is_file(): return "missing", ""
    kind = "exec" if os.access(p, os.X_OK) else "file"
    h = hashlib.sha256()
    with open(p, "rb") as f:   # in parts: a large file is never read into memory whole (review L12)
        for block in iter(lambda: f.read(1 << 20), b""): h.update(block)
    return kind, h.hexdigest()


def tree_state(root, files):
    """{path: "<kind> <sha256>"} of the given paths, sorted; "missing" for a path that is not a file or a link."""
    return {rel: " ".join(file_entry(root, rel)).strip() for rel in sorted(set(files))}


def tree_hash(root, version=RECORD_VERSION):
    """The tree hash of the directory now."""
    return state_hash(tree_state(root, tree_files(root, version)))


def state_hash(state):
    """The tree hash of a tree_state; a missing path is left out."""
    lines = [f"{rel} {entry}" for rel, entry in sorted(state.items()) if entry != "missing"]
    return "sha256:" + hashlib.sha256(("\n".join(lines) + "\n").encode("utf-8", "surrogateescape")).hexdigest()


def differences(root, before, now, most=10):
    """The paths that differ between two tree states, as text for a refusal (INST-11). An entry of `before` is None when
    an old record holds only the path, and `before` is None when it holds no path."""
    if before is None: return "the record does not say which file differs"
    there = {p for p, e in now.items() if e != "missing"}
    gone = [p for p, e in before.items() if p not in there and e != "missing" and (e or p not in now or not os.path.lexists(Path(root) / p))]
    groups = (("not in the tree before setup", [p for p in now if p in there and before.get(p, "missing") == "missing"]),
              ("not in the tree now", gone),
              ("changed", [p for p in now if p in there and before.get(p) not in (None, "missing", now[p])]))
    text = [f"{name}: " + ", ".join(paths[:most]) + (f" and {len(paths) - most} more" if len(paths) > most else "") for name, paths in groups if paths]
    return "; ".join(text) or "the record does not say which file differs"


@contextlib.contextmanager
def setup_lock(root):
    """Hold the lock of a setup or an undo in root; Undone("setup-running") when another process holds it (INST-6). The
    lock is an flock on the directory itself, so it writes nothing, and the system drops it when the process ends,
    however it ends. On a file system or a system without flock there is no lock."""
    fd = None
    try:
        if fcntl is not None:
            try:
                fd = os.open(root, os.O_RDONLY)
                fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            except BlockingIOError: raise Undone("setup-running", str(root)) from None
            except OSError: pass
        yield
    finally:
        if fd is not None: os.close(fd)


def create_file(path, data, like=None):
    """Write a new file; FileExistsError when anything is at the path, a link included (INST-6). `like`: the file whose
    mode and times the new file gets."""
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0), 0o666)
    with os.fdopen(fd, "wb") as f: f.write(data)
    if like is not None: shutil.copystat(like, path)


def path_refusals(root, rel):
    """[(code, detail)] that stop a write to root/rel: a part of the path that is a file, or a symbolic link."""
    root = Path(root)
    p = root
    parts = Path(rel).parts
    for i, part in enumerate(parts):
        p = p / part
        last = i == len(parts) - 1
        if p.is_symlink(): return [("path-through-link", rel)] if not last else []
        if not last and p.exists() and not p.is_dir(): return [("path-blocked", rel)]
    return []


class Report:
    """The setup report. entries: [(path, action, note)]. The setup writes its record first and the other
    paths in the order of the list."""

    def __init__(self, tool, root, case, tree=None, undo=""):
        assert case in CASES, case
        self.tool, self.root, self.case, self.tree, self.undo = tool, Path(root), case, tree, undo
        self.files = None   # the tree_state before setup; the record keeps it for the undo (review N2, INST-11)
        self.entries, self.refusals = [], []

    def add(self, path, action, note=""):
        assert action in ACTIONS, action
        self.entries.append((path, action, note))

    def refuse(self, code, detail=""):
        assert code in REFUSALS, code
        self.refusals.append((code, detail))

    def leave(self, path, note):
        """Change the action of a listed path to leave: a file of another appeared there after the report."""
        self.entries = [(p, "leave", note) if p == path else (p, a, n) for p, a, n in self.entries]

    def writes(self):
        """The paths this setup writes, in the order of the list."""
        return [p for p, a, _ in self.entries if a != "leave"]

    def render(self):
        return render(self.tool, self.root, self.case, self.tree, self.entries, self.refusals, self.undo)


def render(tool, root, case, tree, entries, refusals, undo):
    """The report's lines. kit.py renders the same lines (test_install_contract.py checks it)."""
    out = [f"setup report: {tool} in {root} (case: {case})"]
    out.append(f"tree before setup: {tree}" if tree else "tree before setup: this setup does not change it")
    if refusals:
        out.append("paths: none, because a refusal stops this setup before it writes")
    else:
        out.append("paths:")
        out += [f"  {action:<6}  {path}" + (f" ({note})" if note else "") for path, action, note in entries]
    out.append("refusals: none" if not refusals else "refusals:")
    out += [f"  [setup:{code}] {REFUSALS[code]}" + (f": {detail}" if detail else "") for code, detail in refusals]
    out.append("nothing is written" if refusals else f"undo: {undo}")
    return "\n".join(out)


# --- the setup record and the undo -------------------------------------------------------------------------------
def new_dirs(root, paths):
    """The directories that writing `paths` creates, parents first."""
    root, out = Path(root), []
    for rel in paths:
        p = root
        for part in Path(rel).parts[:-1]:
            p = p / part
            r = p.relative_to(root).as_posix()
            if not os.path.lexists(p) and r not in out: out.append(r)
    return out


def write_record(root, report, dirs, digests=None, now=None):
    """Write the setup record. Before the writes it holds the tree and the planned paths (so an interrupted run can be
    undone); after them, also each written file's SHA-256."""
    root = Path(root)
    rec = {"version": RECORD_VERSION, "tool": report.tool, "case": report.case, "tree": report.tree, "paths": report.writes(), "dirs": dirs,
           "digests": digests or {}, "at": (now or datetime.datetime.now().astimezone()).strftime("%Y-%m-%d %H:%M %z")}
    if report.files is not None: rec["files"], rec["file_hashes"] = list(report.files), list(report.files.values())
    bad = record_refusal(root)
    if bad: raise Undone(*bad)
    sdd = root / ".sdd"
    if not sdd.is_dir(): os.mkdir(sdd)
    # a new file that no other path can name: a planted .sdd/setup.json.tmp, or any other link, is never followed
    fd, tmp = tempfile.mkstemp(prefix=".setup-", suffix=".tmp", dir=sdd)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(json.dumps(rec, indent=1, sort_keys=True) + "\n")
        os.replace(tmp, root / RECORD)   # a rename replaces the name itself, never the target of a link there
    except BaseException:
        if os.path.lexists(tmp): os.unlink(tmp)
        raise
    return rec


def record_refusal(root):
    """(code, path) that stops a setup or an undo at the record, or None. A symbolic link at .sdd or .sdd/setup.json
    gives path-through-link: through it they would read or write outside the repository. A .sdd that is a file gives
    path-blocked."""
    root = Path(root)
    for rel in (".sdd", RECORD):
        if (root / rel).is_symlink(): return ("path-through-link", rel)
    if (root / ".sdd").exists() and not (root / ".sdd").is_dir(): return ("path-blocked", ".sdd")
    return None


def digests_of(root, paths):
    """{path: SHA-256} of the written paths. A path that is not there gets no digest, so the undo counts a later
    file there as changed."""
    return {p: e[1] for p in paths if p != RECORD for e in [file_entry(root, p)] if e[0] != "missing"}


class Undone(Exception):
    def __init__(self, code, detail=""):
        assert code in REFUSALS, code
        self.code, self.detail = code, detail
        super().__init__(f"[setup:{code}] {REFUSALS[code]}" + (f": {detail}" if detail else ""))


def undo(root, force=False, out=print):
    """_undo under the lock of the directory; Undone("setup-running") when another setup or undo runs there."""
    with setup_lock(root): return _undo(root, force, out)


def _undo(root, force, out):
    """Remove what the recorded setup wrote and check that the tree matches the tree before setup. Returns the tree hash.
    Refuses (Undone) with nothing removed and the record kept: no-record, bad-record, path-through-link, path-blocked,
    changed-since-setup (a written file changed and force is off) and tree-differs (the tree after the undo would not
    be the tree before setup). When the tree after the removal still differs, the files are removed already: it refuses
    with tree-differs-after-removal and keeps the record."""
    root = Path(root)
    bad = record_refusal(root)
    if bad: raise Undone(bad[0], f"{bad[1]}; nothing is removed")
    try: rec = json.loads((root / RECORD).read_text(encoding="utf-8"))
    except (OSError, ValueError) as e: raise Undone("no-record", str(root / RECORD) + (f" ({e})" if not isinstance(e, FileNotFoundError) else "")) from None
    # the form first, before any list is read: a string in place of a list would give its letters as paths
    if not isinstance(rec, dict): raise Undone("bad-record", "the record is not an object; nothing is removed")
    paths, dirs, files = rec.get("paths", []), rec.get("dirs", []), rec.get("files")
    digests, tree = rec.get("digests", {}), rec.get("tree")
    version, hashes = rec.get("version", 1), rec.get("file_hashes")
    if version not in range(1, RECORD_VERSION + 1): raise Undone("bad-record", f"version {version!r} is not one that this kit knows; use the kit that wrote it; nothing is removed")
    if not isinstance(paths, list) or not isinstance(dirs, list) or not isinstance(files, (list, type(None))):
        raise Undone("bad-record", "paths, dirs and files are lists; nothing is removed")
    if not isinstance(digests, dict) or not isinstance(tree, (str, type(None))):
        raise Undone("bad-record", "digests is an object and tree is a string; nothing is removed")
    if hashes is not None and not (isinstance(hashes, list) and len(hashes) == len(files or []) and all(isinstance(h, str) for h in hashes)):
        raise Undone("bad-record", "file_hashes is a list of strings, one for each path of files; nothing is removed")
    before = None if files is None else dict(zip(files, hashes if hashes is not None else [None] * len(files)))
    paths = [p for p in paths if p != RECORD]
    for p in paths + dirs + (files or []):   # a record names only paths inside the repository, through no link
        if not isinstance(p, str) or not p or "\0" in p or not Path(p).parts or Path(p).is_absolute() or ".." in Path(p).parts:
            raise Undone("bad-record", f"{p!r}; nothing is removed")
        # never a path in a .git (at any depth: a nested repository's too) or in .sdd: casefolded, because a file
        # system can ignore case (.GIT/HEAD is .git/HEAD). The one exception: ".sdd" itself in dirs, the directory the
        # setup made for its record.
        parts = [x.casefold() for x in Path(p).parts]
        sdd_dir = p == ".sdd" and p in dirs and p not in paths + (files or [])
        # only for the lists the undo removes: "files" (the tree before setup, only read) can hold a nested .git when
        # the directory is not the top of a git work tree
        removed = p in paths or p in dirs
        if removed and (".git" in parts or (parts[0] == ".sdd" and not sdd_dir)): raise Undone("bad-record", f"{p} is in .git or .sdd; nothing is removed")
        bad = path_refusals(root, p)
        if bad: raise Undone(bad[0][0], f"{p}; nothing is removed")
    for p in paths:
        if (root / p).is_dir() and not (root / p).is_symlink(): raise Undone("bad-record", f"{p} is a directory; nothing is removed")
    # a path with no digest (a setup that stopped before it wrote them) counts as changed: the person may have made it
    # an empty digest matches no file: a FIFO or a device at the path ("missing", "") counts as changed too
    changed = [p for p in paths if os.path.lexists(root / p) and (not digests.get(p) or digests.get(p) != file_entry(root, p)[1])]
    if changed and not force:
        early = "" if digests else "; the setup stopped before it recorded what it wrote, so a listed file can be yours: look at each one first"
        raise Undone("changed-since-setup", ", ".join(changed) + early)
    if rec.get("tree") is not None:   # the result is checked before anything is removed (review M4)
        # The recorded paths of the tree before setup, and every path git shows now. A .gitignore that the setup
        # wrote can hide a file of the tree before setup, so git alone does not give the old paths (review N2).
        state = tree_state(root, (set(tree_files(root, version)) | set(files or [])) - set(paths))
        will = state_hash(state)
        if will != rec["tree"]:
            raise Undone("tree-differs", f"before setup {rec['tree']}, after the undo {will}; " + differences(root, before, state))
    out(f"undo of {rec.get('tool')} (case: {rec.get('case')}, at {rec.get('at')}):")
    for p in paths:
        if os.path.lexists(root / p):
            out(f"  remove  {p}"); (root / p).unlink(missing_ok=True)
    now = tree_hash(root, version) if rec.get("tree") is not None else None
    if now is not None and now != rec["tree"]:   # the full check after the removal (review P1)
        raise Undone("tree-differs-after-removal", f"before setup {rec['tree']}, after the removal {now}; "
                     + differences(root, before, tree_state(root, tree_files(root, version))))
    (root / RECORD).unlink(missing_ok=True)   # after the checks, so a refused undo keeps its record (review L1)
    for d in reversed(dirs):   # a directory setup made, once it is empty again
        q = root / d
        if q.is_dir() and not q.is_symlink() and not any(q.iterdir()):
            out(f"  remove  {d}/"); q.rmdir()
    if now is not None: out(f"tree restored: {now}")
    return now
