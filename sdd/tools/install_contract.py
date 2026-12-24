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

One `init`, `adopt` or undo at a time runs in a directory (setup_lock). `kit.py install` takes no lock: it makes the
kit in a new directory and then renames it. `init` and `adopt` never write over a file (create_file). They do not
start while the record of an earlier setup is there, because it holds the only copy of the tree before that setup.

kit.py is committed into a project as one standard-library file, so it cannot import this module there. It renders its
report in this form with its own copy of ACTIONS and of the report lines; test_install_contract.py checks that both
agree.

Standard library only, Python 3.10+.
"""
import contextlib, datetime, hashlib, json, os, shutil, stat, subprocess, tempfile, unicodedata
from pathlib import Path, PurePosixPath
try: import fcntl
except ImportError: fcntl = None   # no flock on this system: create_file still stops a write over a file

CASES = ("greenfield", "brownfield", "bluefield")
ACTIONS = ("create", "change", "leave")
RECORD = ".sdd/setup.json"          # the setup record: the tree before setup and what setup wrote (git-ignored)
OUTSIDE_TREE = (".git", ".sdd")     # top-level names that are never part of the tree
# The form of the record. 1 (no "version" in the record): below the top of a git work tree, the tree was every file,
# git-ignored files too. 2: the tree of the module text, "file_hashes", "planned" and "finished". The undo reads both.
RECORD_VERSION = 2
# Refusal codes, declared once: each refusal of a setup or an undo names one of them.
REFUSALS = {
    "not-a-directory": "the target exists and is not a directory",
    "not-empty": "init needs a new or empty directory (it may hold only .git and .sdd); use adopt for an existing repository",
    "cannot-read": "a file or a directory cannot be read; get the right to read it, or move it away, then run the command again",
    "set-up-already": "the repository has sdd/sdd.toml; use `sdd_init.py configure` and `verify`",
    "record-exists": "the record of an earlier setup (.sdd/setup.json) is there; a new setup would replace it, and then nothing could undo the earlier one",
    "setup-running": "another setup or undo runs in this directory now; wait until it ends, then run the command again",
    "no-status-block": "README.md, AGENTS.md and their sdd/ alternatives all exist, so the status block has no place; move one of them away, then run adopt again",
    "path-blocked": "a part of the path is a file, not a directory; move that file away, then run the command again",
    "path-through-link": "a part of the path is a symbolic link, so a write could leave the repository; move the link away, then run the command again",
    "no-record": "no setup record (.sdd/setup.json); nothing to undo",
    "changed-since-setup": "a file setup wrote has changed since; pass --force to remove it all the same",
    "tree-differs": "the tree after the undo would not match the tree before setup; nothing is removed. Move each new path away, put back each path that is gone or changed, then run the undo again",
    "tree-differs-after-removal": "the setup's files are removed, but the tree does not match the tree before setup; the record stays. Move each new path away, put back each path that is gone or changed, then run the undo again",
    "git-failed": "git stopped with an error, so the undo cannot see which files a .gitignore hides. Nothing is removed. Repair the cause that git names, then run the undo again",
    "cannot-remove": "this account may not remove a file or a directory of the setup. Nothing is removed. Unlock it, or get the right to write in its directory, then run the undo again",
    "bad-record": "the setup record cannot be read, is not in the form that setup writes, or names a path outside the repository, a path in .git or .sdd, or a directory where setup wrote a file",
    "kit-dir-unsafe": ".sdd is a symbolic link or not a directory; move it away, then run the command again",
}


def detect_case(root):
    """greenfield, brownfield or bluefield for the directory root (which may not exist yet)."""
    root = Path(root)
    if os.path.lexists(root / "sdd/sdd.toml"): return "bluefield"
    try:
        if not root.is_dir() or all(p.name in OUTSIDE_TREE for p in root.iterdir()): return "greenfield"
    except PermissionError as e: raise Undone("cannot-read", str(root)) from e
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


def hidden_files(root, gone, version=RECORD_VERSION):
    """The files below root that only a .gitignore of `gone` hides from git. Git shows them when `gone` is removed. A file
    that another rule hides too (.git/info/exclude, the user's own excludes file, another .gitignore) is not one. Undone("git-failed") when git cannot answer."""
    gone = [p for p in gone if Path(p).name == ".gitignore"]
    if not gone or _git_files(root, version) is None: return set()
    def git(*args, paths=None, good=(0,)):   # "./": a name that starts with ":" is a path, not a pattern of git
        r = subprocess.run(["git", *args], capture_output=True, input=None if paths is None else "\0".join("./" + p for p in paths).encode("utf-8", "surrogateescape"))
        if r.returncode not in good: raise Undone("git-failed", r.stderr.decode("utf-8", "replace").strip() or f"git ended with {r.returncode}")
        return r
    split = lambda r: [p.removeprefix("./") for p in r.stdout.decode("utf-8", "surrogateescape").split("\0")]
    top, git_dir, prefix = [os.fsdecode(git("-C", str(root), "rev-parse", a).stdout).removesuffix("\n") for a in ("--show-toplevel", "--absolute-git-dir", "--show-prefix")]
    ignored = [p for p in split(git("-C", str(root), "ls-files", "-z", "-o", "-i", "--exclude-standard")) if p and p.split("/", 1)[0] not in OUTSIDE_TREE]
    if not ignored: return set()
    gone = {prefix + p for p in gone}   # git names the source of a rule from the top of the work tree
    out = split(git("-C", str(root), "check-ignore", "-v", "-z", "--stdin", paths=ignored, good=(0, 1)))   # source, line, pattern, path
    hits = {prefix + path for source, path in zip(out[0::4], out[3::4]) if source in gone}
    if not hits: return set()
    # ask git again in a scratch work tree that holds only the other .gitignore files. git reads a relative
    # core.excludesFile from the top of the work tree, so the question gets the full path (third review, L-1)
    own = os.fsdecode(git("-C", top, "config", "--type=path", "--get", "core.excludesFile", good=(0, 1)).stdout).removesuffix("\n")
    own = ["-c", f"core.excludesFile={Path(top, own)}"] if own else []
    with tempfile.TemporaryDirectory(prefix="sdd-undo-") as tmp:
        for rel in {(d / ".gitignore").as_posix() for h in hits for d in PurePosixPath(h).parents} - gone:
            if Path(top, rel).is_file() and not Path(top, rel).is_symlink():   # git reads no .gitignore through a link
                Path(tmp, rel).parent.mkdir(parents=True, exist_ok=True)
                with contextlib.suppress(PermissionError): shutil.copyfile(Path(top, rel), Path(tmp, rel))
        hits -= set(split(git("-C", tmp, *own, "--git-dir", git_dir, "--work-tree", tmp, "check-ignore", "--no-index", "-z", "--stdin", paths=sorted(hits), good=(0, 1))))
    return {h[len(prefix):] for h in hits}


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
    """(kind, sha256) of one path of the tree. Undone("cannot-read") for a path that this account may not read."""
    try: return _file_entry(Path(root) / rel)
    except PermissionError as e: raise Undone("cannot-read", rel) from e


def _file_entry(p):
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
    """Write a new file; FileExistsError when anything is at the path, a link included (INST-6). A write that stops
    removes its part of the file, but never a file that came to the path after it. `like`: the file whose mode and
    times the new file gets."""
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_BINARY", 0), 0o666)
    mine = os.fstat(fd)
    try:
        with os.fdopen(fd, "wb") as f: f.write(data)
        if like is not None: shutil.copystat(like, path)
    except BaseException:
        with contextlib.suppress(FileNotFoundError):   # an editor can rename its own file over the path
            now = os.lstat(path)
            if (now.st_dev, now.st_ino) == (mine.st_dev, mine.st_ino): os.unlink(path)
        raise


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
        """Change the action of a listed path to leave: this setup did not write it."""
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


def write_record(root, report, dirs, digests=None, now=None, planned=None, finished=False):
    """Write the setup record. Before the first write it holds the tree and `planned`, the SHA-256 of each file that the
    setup is about to write, so the undo of a killed setup knows its files. After the writes it holds `digests`, the
    SHA-256 of each file that the setup wrote. Before the last step, `planned` holds the SHA-256 that this step will give
    its files. Each SHA-256 comes from the content in memory, never from the disk. `finished`: the last step is done."""
    root = Path(root)
    rec = {"version": RECORD_VERSION, "tool": report.tool, "case": report.case, "tree": report.tree, "paths": report.writes(), "dirs": dirs,
           "digests": digests or {}, "planned": planned or {}, "finished": finished, "at": (now or datetime.datetime.now().astimezone()).strftime("%Y-%m-%d %H:%M %z")}
    if report.files is not None: rec["files"], rec["file_hashes"] = list(report.files), list(report.files.values())
    bad = record_refusal(root)
    if bad: raise Undone(*bad)
    sdd = root / ".sdd"
    made = not sdd.is_dir()
    if made: os.mkdir(sdd)
    # a new file that no other path can name: a planted .sdd/setup.json.tmp, or any other link, is never followed
    tmp = None
    try:
        fd, tmp = tempfile.mkstemp(prefix=".setup-", suffix=".tmp", dir=sdd)
        with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(json.dumps(rec, indent=1, sort_keys=True) + "\n")
        os.replace(tmp, root / RECORD)   # a rename replaces the name itself, never the target of a link there
    except BaseException:
        if tmp and os.path.lexists(tmp): os.unlink(tmp)
        if made and not any(sdd.iterdir()): sdd.rmdir()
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


def unfinished(root):
    """None when the setup of root did its last step, or its record cannot be read. "whole" when only the last step is
    missing: sdd/sdd.toml, the last file, has the recorded SHA-256. "part" when the record does not show that."""
    try: rec = json.loads((Path(root) / RECORD).read_text(encoding="utf-8"))
    except (OSError, ValueError, RecursionError): return None
    if not isinstance(rec, dict) or (rec.get("finished") if rec.get("version", 1) != 1 else rec.get("digests")): return None
    known = [d["sdd/sdd.toml"] for d in (rec.get("planned"), rec.get("digests")) if isinstance(d, dict) and d.get("sdd/sdd.toml")]
    return "whole" if file_entry(root, "sdd/sdd.toml")[1] in known else "part"


class Undone(Exception):
    def __init__(self, code, detail=""):
        assert code in REFUSALS, code
        self.code, self.detail = code, detail
        super().__init__(f"[setup:{code}] {REFUSALS[code]}" + (f": {detail}" if detail else ""))


def undo(root, force=False, out=print):
    """_undo under the lock of the directory; Undone("setup-running") when another setup or undo runs there."""
    with setup_lock(root):
        try: return _undo(Path(root), force, out)
        except Undone as e:   # each refusal that the person may not be able to repair gives a way that ends
            if e.code not in ("bad-record", "path-blocked", "path-through-link", "tree-differs", "tree-differs-after-removal") or record_refusal(root): raise
            raise Undone(e.code, f"{e.detail}. To keep the tree as it is, delete {Path(root) / RECORD}; that setup has no undo from then on") from e


def same_files(root, paths, others):
    """The paths of `others` that name a file of `paths`: the same name, or a name that differs only in case or in its
    Unicode form and that the file system gives the same file."""
    fold = lambda p: unicodedata.normalize("NFC", p).casefold()
    ids = lambda p: (os.lstat(Path(root) / p).st_dev, os.lstat(Path(root) / p).st_ino)
    mine = {}
    for p in paths:
        if os.path.lexists(Path(root) / p): mine.setdefault(fold(p), set()).add(ids(p))
    return {q for q in others if q in paths or (fold(q) in mine and os.path.lexists(Path(root) / q) and ids(q) in mine[fold(q)])}


def not_removable(root, files, dirs):
    """The paths that this account may not remove: no right to write in the directory, or a locked or append-only file (macOS)."""
    locked = lambda q: getattr(os.lstat(q), "st_flags", 0) & (stat.UF_IMMUTABLE | stat.SF_IMMUTABLE | stat.UF_APPEND | stat.SF_APPEND)
    bad = []
    for p in [*files, *dirs, RECORD]:
        q = root / p
        if not os.path.lexists(q): continue
        if not os.access(q.parent, os.W_OK | os.X_OK) or locked(q) or locked(q.parent) or (p in dirs and not os.access(q, os.R_OK)): bad.append(p)
    return bad


def _undo(root, force, out):
    """Remove what the recorded setup wrote and check that the tree matches the tree before setup. Returns the tree hash.
    Refuses (Undone) with nothing removed and the record kept: no-record, bad-record, path-through-link, path-blocked,
    cannot-read, changed-since-setup (a written file changed and force is off), tree-differs (the tree after the undo would
    not be the tree before setup), git-failed and cannot-remove. Each condition that the undo can see before the removal is one of
    these. When something changes during the removal and the tree differs then, it refuses with
    tree-differs-after-removal and keeps the record."""
    bad = record_refusal(root)
    if bad: raise Undone(bad[0], f"{bad[1]}; nothing is removed")
    if not os.path.lexists(root / RECORD): raise Undone("no-record", str(root / RECORD))
    try: rec = json.loads((root / RECORD).read_text(encoding="utf-8"))
    except (OSError, ValueError, RecursionError) as e: raise Undone("bad-record", f"{type(e).__name__}: {e}; nothing is removed") from None
    # the form first, before any list is read: a string in place of a list would give its letters as paths
    if not isinstance(rec, dict): raise Undone("bad-record", "the record is not an object; nothing is removed")
    paths, dirs, files = rec.get("paths", []), rec.get("dirs", []), rec.get("files")
    digests, planned, tree = rec.get("digests", {}), rec.get("planned", {}), rec.get("tree")
    version, hashes = rec.get("version", 1), rec.get("file_hashes")
    if version not in range(1, RECORD_VERSION + 1): raise Undone("bad-record", f"version {version!r} is not one that this kit knows; use the kit that wrote it; nothing is removed")
    if not isinstance(paths, list) or not isinstance(dirs, list) or not isinstance(files, (list, type(None))):
        raise Undone("bad-record", "paths, dirs and files are lists; nothing is removed")
    if not isinstance(digests, dict) or not isinstance(planned, dict) or not isinstance(tree, (str, type(None))):
        raise Undone("bad-record", "digests and planned are objects and tree is a string; nothing is removed")
    if hashes is not None and not (isinstance(hashes, list) and len(hashes) == len(files or []) and all(isinstance(h, str) for h in hashes)):
        raise Undone("bad-record", "file_hashes is a list of strings, one for each path of files; nothing is removed")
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
        try:
            with contextlib.suppress(FileNotFoundError, NotADirectoryError): os.lstat(root / p)   # a name that no file can have
            bad = path_refusals(root, p)
        except PermissionError: raise Undone("cannot-read", f"{p}; nothing is removed") from None
        except (OSError, ValueError) as e: raise Undone("bad-record", f"{p[:80]!r} ({type(e).__name__}); nothing is removed") from None
        if bad: raise Undone(bad[0][0], f"{p}; nothing is removed")
    before = None if files is None else dict(zip(files, hashes if hashes is not None else [None] * len(files)))
    for p in paths:
        if (root / p).is_dir() and not (root / p).is_symlink(): raise Undone("bad-record", f"{p} is a directory: move it away, then run the undo again; nothing is removed")
    # A file is the setup's own only with the SHA-256 of what the setup wrote (review H-1). `planned` says that for a
    # killed setup. Any other file at a planned path is not the setup's: the undo keeps it, with --force too.
    others = []
    if version > 1:
        others = [p for p in paths if p not in digests and os.path.lexists(root / p) and (not planned.get(p) or planned[p] != file_entry(root, p)[1])]
        paths = [p for p in paths if p not in others]
    own = {p: [d[p] for d in ((planned, digests) if version > 1 else (digests,)) if d.get(p)] for p in paths}   # before or after the last step
    # in a record of version 1, a path with no digest (a setup that stopped early) counts as changed: the person may have
    # made it. An empty digest matches no file: a FIFO or a device at the path ("missing", "") counts as changed too
    changed = [p for p in paths if os.path.lexists(root / p) and file_entry(root, p)[1] not in own[p]]
    if changed and not force:
        early = "" if digests or planned else "; the setup stopped before it recorded what it wrote, so a listed file can be yours: look at each one first"
        raise Undone("changed-since-setup", ", ".join(changed) + early)
    if rec.get("tree") is not None:   # the result is checked before anything is removed (review M4)
        # The recorded paths of the tree before setup, and every path git shows now. A .gitignore that the setup
        # wrote can hide a file of the tree before setup, so git alone does not give the old paths (review N2). It can
        # also hide a file that came after the setup. Git shows that file when the .gitignore is gone (review M-2).
        hidden = hidden_files(root, [p for p in paths if os.path.lexists(root / p)], version)
        now_there = set(tree_files(root, version)) | hidden
        state = tree_state(root, (now_there | set(files or [])) - same_files(root, set(paths), now_there))
        will = state_hash(state)
        if will != rec["tree"]:
            hidden = sorted(p for p in hidden if p not in (before or {}))
            raise Undone("tree-differs", f"before setup {rec['tree']}, after the undo {will}; " + differences(root, before, state)
                         + (f"; the setup did not write, or did not finish, {', '.join(others)}" if others else "")
                         + (f"; the .gitignore of the setup hides these files from git: {', '.join(hidden[:10])}" + (f" and {len(hidden) - 10} more" if len(hidden) > 10 else "")
                            + ". The setup did not write them, so the undo does not delete them. Usually a tool made them after the setup: sdd_view.py"
                              " makes .sdd-view/, and Python makes __pycache__/. You can move them away or delete them" if hidden else ""))
    bad = not_removable(root, paths, dirs)
    if bad: raise Undone("cannot-remove", ", ".join(bad[:10]) + (f" and {len(bad) - 10} more" if len(bad) > 10 else ""))
    out(f"undo of {rec.get('tool')} (case: {rec.get('case')}, at {rec.get('at')}):")
    for p in paths:
        if os.path.lexists(root / p):
            out(f"  remove  {p}"); (root / p).unlink(missing_ok=True)
    now = None
    if rec.get("tree") is not None:   # the full check after the removal (review P1), by the same rule as before it (M-1)
        state = tree_state(root, set(tree_files(root, version)) | set(files or []))
        now = state_hash(state)
        if now != rec["tree"]:
            raise Undone("tree-differs-after-removal", f"before setup {rec['tree']}, after the removal {now}; " + differences(root, before, state))
    def remove_dir(d):   # a directory setup made, once it is empty again
        q = root / d
        if q.is_dir() and not q.is_symlink() and not any(q.iterdir()):
            out(f"  remove  {d}/"); q.rmdir()
    # the record after the directories, so an undo that stops here can run again; .sdd holds the record, so it is last
    for d in reversed(dirs):
        if d != ".sdd": remove_dir(d)
    (root / RECORD).unlink(missing_ok=True)   # after the checks, so a refused undo keeps its record (review L1)
    if ".sdd" in dirs:   # the record is gone, so a failure here is only an empty directory outside the tree (review L-6)
        try: remove_dir(".sdd")
        except OSError as e: out(f"  the empty directory .sdd stays ({e}); you can remove it")
    if now is not None: out(f"tree restored: {now}")
    return now
