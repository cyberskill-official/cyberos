#!/usr/bin/env python3
"""Fixture tests for status.py --check (PLAN-RW-001, RW-ENF-04): each seeded fault must fail the check, the real
ledger must pass. Runs against a throw-away clone, never the working repository.

  python3 -m unittest sdd/tools/test_status.py
"""
import atexit, contextlib, datetime, hashlib, io, json, os, re, shutil, subprocess, sys, tempfile, time, tracemalloc, unittest, unittest.mock, zlib
from pathlib import Path

REPO = Path(__file__).resolve().parents[2]
TOOL = REPO / "sdd/tools/status.py"
CLOCK = "2099-01-01 12:00 +07"   # the run's time the fixtures inject (review round 16, L2)
COPY = ["sdd", "docs", "README.md", "AGENTS.md", "CLAUDE.md", "app/README.md", "app/supabase/migrations", ".github"]


def run(root, env=None, timeout=300):
    """status.py --check on the fixture as a local run: the gate's GITHUB_* variables are dropped, so a test run under CI
    judges the fixture as it does on a person's machine; `env` adds variables (a simulated gate run, review round 4), and
    a variable it gives as None is dropped. `timeout` is the limit of the run in seconds."""
    base = {k: v for k, v in os.environ.items() if not k.startswith("GITHUB_")}
    # the fixtures' rows are dated 2099: the run's time for the GOD rows' upper date bound is injected (review round 16,
    # L2); a test passes SDD_CHECK_NOW "" for the clock
    env_ = {k: v for k, v in {**base, "SDD_ROOT": str(root), "SDD_CHECK_NOW": CLOCK, **(env or {})}.items() if v is not None}
    r = subprocess.run([sys.executable, str(TOOL), "--check"], env=env_, capture_output=True, text=True, timeout=timeout)
    return r.returncode, r.stdout + r.stderr


GOD_KEY_LINE = re.compile(rb"(?m)^god_risks_from_dec[ \t]*=.*\n?")
CONFIG_PATH = b"sdd/sdd.toml"


def fast_export_items(stream):
    """The commands of a `git fast-export` stream, in order: (line, None) for a command line and (b"data", bytes) for
    the payload of a data command. The payload is never read as commands."""
    at = 0
    while at < len(stream):
        nl = stream.find(b"\n", at)
        line = stream[at:nl if nl >= 0 else len(stream)]
        at = nl + 1 if nl >= 0 else len(stream)
        if line.startswith(b"data "):
            size = int(line[5:]); yield b"data", stream[at:at + size]; at += size
            if stream[at:at + 1] == b"\n": at += 1   # the optional line feed after a payload
        else:
            yield line, None


def working_refs(root):
    """The refs of origin's working branch, refs/remotes/origin/<name>. The names come from the sdd/sdd.toml at `root`, in
    the order of status.py. implementation.branch is first. Each name of implementation.branch_aliases follows."""
    sys.path.insert(0, str(REPO / "sdd/tools"))
    import sdd_config
    return [f"refs/remotes/origin/{n}" for n in sdd_config.working_branches(sdd_config.load(Path(root) / "sdd/sdd.toml")[0]["implementation"])]


def names_a_commit(repo, ref):
    return subprocess.run(["git", "rev-parse", "-q", "--verify", f"{ref}^{{commit}}"], cwd=repo, capture_output=True).returncode == 0


def working_ref(root, probe=None):
    """The ref of origin's working branch (status.py reads the base from it): the first of working_refs(root) that names a
    commit in the repository `probe`, or in `root` without `probe`. When none does, the ref of implementation.branch."""
    refs = working_refs(root)
    return next((ref for ref in refs if names_a_commit(probe or root, ref)), refs[0])


def mirror_working_ref(source, root):
    """Give the copy at `root` the ref of origin's working branch that the repository `source` holds. When `source` holds
    none, the copy does not change."""
    wk = working_ref(root, probe=source)   # the copy does not hold the ref before the fetch below
    if not names_a_commit(source, wk): return
    subprocess.run(["git", "fetch", "-q", str(source), f"+{wk}:{wk}"], cwd=root, check=True)
    # A person's clone can keep a local branch with the old name after the rename. The copy then holds a ref that origin
    # does not have. status.py would take the base from that stale ref. So the loop deletes it.
    for ref in working_refs(root):
        if not names_a_commit(source, ref): subprocess.run(["git", "update-ref", "-d", ref], cwd=root, check=True)


def unset_god_key(root):
    """Take enforcement.god_risks_from_dec out of the history of the copy at `root` (T-MERGE01-07).

    The repository sets the key from its v0.12 adoption row (DEC-439). The fixtures were written for a history in which no
    commit sets it: their "never set" controls and their own adoptions start from that. A test that needs the key sets
    it itself.

    What it does. It finds the commits whose sdd/sdd.toml diff adds or removes a line that starts with
    `god_risks_from_dec =`. It exports, with git fast-export, the refs that contain one of them (HEAD included), from the
    first of them on: only that commit's parents are excluded. The same stream also exports the copy's ref of origin's
    working branch (working_ref), when it exists, even if it holds no such commit. The export takes the signatures out
    of every commit after the excluded ones, so a commit of that ref after them gets a new id too. With the ref in the
    same stream, it names the same rewritten commit that HEAD holds. So the merge-base of the two stays where it was.
    It takes that line out of each blob that a commit of the stream writes at sdd/sdd.toml, and only there. Then it
    imports the stream again. The export has no file contents (--no-data): it names each blob by its id, and the blobs are
    in the copy already. With the contents, the stream holds each version of each file after the first of the commits, and
    its size was 2.8 GB on 2027-01-01. Without them it was 3.6 MB. Each such ref, and HEAD, then names the rewritten
    commit. The commits before the first of them keep their ids, so the gate commits, the custody tags and the baselines do not change. Every rewritten
    commit, and every ref that holds one, gets a new id. The old commits stay readable in the copy by their old ids.
    Commit and tag signatures are taken out of the rewritten objects. No status check reads them.
    A record that names a rewritten commit then names a commit that is not in the copy's history. carry_commit_ids()
    corrects that, from the map that this function returns: {old id: new id} of each rewritten commit, empty when HEAD
    names the same commit as before.

    Known limits. (1) Ancestry: only the parents of the first commit that sets the key are excluded. A commit can set the
    key on a line that does not descend from that commit. Then the export goes back along that line to the excluded
    history, or to its root. A ref that holds no such commit is not rewritten, except the working branch's ref. (2) Spelling: only the plain form
    `god_risks_from_dec = <n>` at the start of a line is found and taken out. status.py reads every spelling (quoted,
    dotted, an inline table), so another spelling stays set in the copy and the tests show it. (3) A blob of the same
    bytes at another path is the same object, so the line is taken out there too; only sdd/sdd.toml holds the line.
    (4) Cost: the export, the filter and the import run once for each test class in each process, so once in each of the
    gate's slices. Their time and their memory grow with the commits after the first one that sets the key, and not with
    the size of the files: about 2 seconds and 100 MB with 2816 commits on a developer machine (2027-01-01)."""
    def git(*a, **k):
        return subprocess.run(["git", *a], cwd=root, capture_output=True, check=True, **k).stdout
    setters = git("log", "--all", "--reverse", "--format=%H", "-G", r"^god_risks_from_dec[[:space:]]*=", "--",
                  "sdd/sdd.toml").decode().split()
    if not setters: return {}
    old_head = git("rev-parse", "HEAD").decode().strip()
    head_ref = subprocess.run(["git", "symbolic-ref", "-q", "HEAD"], cwd=root, capture_output=True, text=True).stdout.strip()
    tmp = "refs/heads/fx-unset-god-key-head"
    git("update-ref", tmp, "HEAD")
    refs = sorted({r for s in setters for r in git("for-each-ref", "--format=%(refname)", "--contains", s).decode().split()})
    if not refs: git("update-ref", "-d", tmp); return {}
    wk = working_ref(root)   # rewritten in the same stream, so the merge-base with HEAD does not go back (PR 2 review H4)
    if subprocess.run(["git", "rev-parse", "-q", "--verify", wk], cwd=root, capture_output=True).returncode == 0:
        refs = sorted(set(refs) | {wk})
    exclude = [f"^{p}" for p in git("rev-list", "--no-walk", "--parents", setters[0]).decode().split()[1:]]
    export = ["git", "fast-export", "--no-data", "--reference-excluded-parents", "--show-original-ids", "--signed-tags=strip", *refs, *exclude]
    r = subprocess.run(export[:2] + ["--signed-commits=strip"] + export[2:], cwd=root, capture_output=True)
    if r.returncode != 0 and b"signed-commits" in r.stderr:   # a git before 2.48 drops commit signatures anyway
        r = subprocess.run(export, cwd=root, capture_output=True)
    if r.returncode != 0: raise RuntimeError(r.stderr.decode("utf-8", "replace"))
    items = list(fast_export_items(r.stdout))
    # pass 1: the blobs that a commit writes at sdd/sdd.toml ("M <mode> <id> <path>"), and a new blob without the key's line
    # for each one that holds it: {old id: new id}
    entry, blobs = re.compile(rb"(M \d+ )(\S+)( (.+))"), {}
    for oid in {m[2] for line, _ in items if (m := entry.fullmatch(line)) and m[4] == CONFIG_PATH}:
        data = git("cat-file", "blob", oid.decode())
        if GOD_KEY_LINE.search(data): blobs[oid] = git("hash-object", "-w", "--stdin", input=GOD_KEY_LINE.sub(b"", data)).strip()
    # pass 2: write the stream again, with the new ids of those blobs. A payload (a message) does not change.
    out, kind, mark, old_ids = [], b"", None, {}
    for line, data in items:
        if data is not None:
            out.append(b"data %d\n" % len(data) + data + b"\n")
            continue
        if line.startswith(b"mark "): mark = line[5:]
        elif line.startswith(b"original-oid "):
            if kind == b"commit": old_ids[mark.decode()] = line[13:].decode()
        elif m := entry.fullmatch(line): line = m[1] + blobs.get(m[2], m[2]) + m[3]
        elif line: kind, mark = line.split(b" ", 1)[0], None
        out.append(line + b"\n")
    with tempfile.TemporaryDirectory(prefix="sdd-marks-") as d:
        marks_file = Path(d) / "marks"
        r = subprocess.run(["git", "fast-import", "--force", "--quiet", f"--export-marks={marks_file}"], cwd=root, input=b"".join(out), capture_output=True)
        if r.returncode != 0: raise RuntimeError(r.stderr.decode("utf-8", "replace"))   # git's own message (PR 2 review M3)
        new_ids = dict(line.split() for line in marks_file.read_text(encoding="ascii").splitlines())
    new_head = git("rev-parse", tmp).decode().strip()
    if head_ref: git("symbolic-ref", "HEAD", head_ref)   # the branch was rewritten with the others
    else: git("update-ref", "--no-deref", "HEAD", new_head)
    git("update-ref", "-d", tmp)
    git("reset", "-q")   # the index follows the rewritten HEAD; the working tree is the copy's own
    if git("rev-parse", "HEAD").decode().strip() == old_head: return {}
    return {old: new_ids[m] for m, old in old_ids.items()}


# the texts that carry_commit_ids() changes; the archived logs come first, because the two others after them hold their digests
CARRIED = re.compile(r"sdd/records/(archive/progress-[^/]+\.md|archive/MANIFEST\.md|progress\.md|evidence/ci/MANIFEST\.md)")
REPORT_DIR = re.compile(r"(sdd/records/evidence/(?:ci|staging)/)([0-9a-f]{40})(?=/|$)")


def carry_commit_ids(root, ids):
    """Give the records of the copy at `root` the new ids of the commits that unset_god_key() rewrote. `ids` is its map.

    status.py accepts a stored test report only when its commit is in the history of HEAD and holds each commit that the
    task row binds. In the copy, a commit after the first one that sets the key has a new id. Without this function, a row
    that cites the report of such a commit fails in the copy, although it passes in the repository.

    What it changes: the name of each folder of a stored report, the ids in the manifest of the reports, and the ids of
    the `commit:` tokens in the progress log and its archive. The digest of a changed archive file is changed where the
    records name it. A short id keeps its length, or gets the next length that names one object.
    It changes the working tree, and it changes the tree of HEAD in the same way, so a test that resets the copy gets the
    same records. HEAD gets a new id, with the same parents, message and dates, and so does each branch that names it.

    Known limits. (1) Only the tree of HEAD is changed: an older commit, and the base when it is not HEAD, keeps the old
    ids in its files. (2) decisions.md is not changed, because its rows are append-only. Its ids name commits that the copy can
    still read."""
    if not ids: return
    env = {**os.environ, "GIT_INDEX_FILE": str(Path(root) / ".git/fx-carry-index")}
    def git(*a, **k):
        return subprocess.run(["git", *a], cwd=root, capture_output=True, check=True, env=env, **k).stdout
    by_start, short = {}, {}
    for old in ids: by_start.setdefault(old[:7], []).append(old)
    def new_id(old):
        known = [o for o in by_start.get(old[:7], ()) if o.startswith(old)]
        if len(known) != 1: return old   # not a rewritten commit
        new = ids[known[0]]
        if len(old) == 40: return new
        if len(old) not in short:   # git gives each short id of this length, longer when two objects start with it
            lines = git("log", "--no-walk=unsorted", "--stdin", f"--abbrev={len(old)}", "--format=%H %h",
                        input="".join(n + "\n" for n in ids.values()).encode()).decode().split("\n")
            short[len(old)] = dict(ln.split() for ln in lines if ln)
        return short[len(old)][new]
    def new_texts(texts):   # {path: bytes} of the paths CARRIED names, in the order of the files that change first
        out, digests = {}, {}
        for path, data in sorted(texts.items(), key=lambda x: "/archive/progress-" not in x[0]):
            before = rb"(?<![\w-])" if path.endswith("ci/MANIFEST.md") else rb"\bcommit:"   # the manifest: each id; a log: tokens only
            new = re.sub(rb"(" + before + rb")([0-9a-f]{7,40})\b", lambda m: m[1] + new_id(m[2].decode()).encode(), data)
            for a, b in digests.items(): new = new.replace(a, b)
            if "/archive/progress-" in path and new != data:
                digests[hashlib.sha256(data).hexdigest().encode()] = hashlib.sha256(new).hexdigest().encode()
            out[path] = new
        return out
    new_path = lambda path: REPORT_DIR.sub(lambda m: m[1] + new_id(m[2]), path)
    # the tree of HEAD, through an index of its own
    head = git("rev-parse", "HEAD").decode().strip()
    git("read-tree", head)
    changes, held = [], {}
    for entry in git("ls-tree", "-r", "-z", head, "--", "sdd/records").decode("utf-8", "surrogateescape").split("\0")[:-1]:
        (mode, _, oid), path = entry.split("\t", 1)[0].split(), entry.split("\t", 1)[1]
        if CARRIED.fullmatch(path): held[path] = git("cat-file", "blob", oid)
        elif new_path(path) != path: changes += [f"0 {'0' * 40}\t{path}\0", f"{mode} {oid}\t{new_path(path)}\0"]
    for path, new in new_texts(held).items():
        changes.append(f"100644 {git('hash-object', '-w', '--stdin', input=new).decode().strip()}\t{path}\0")
    git("update-index", "-z", "--index-info", input="".join(changes).encode("utf-8", "surrogateescape"))
    tree = git("write-tree"); (Path(root) / ".git/fx-carry-index").unlink()
    text = re.sub(rb"\Atree [0-9a-f]+\n", lambda _: b"tree " + tree, git("cat-file", "commit", head))
    new_head = git("hash-object", "-t", "commit", "-w", "--stdin", input=text).decode().strip()
    for ref in git("for-each-ref", "--format=%(objectname) %(refname) %(symref)", "refs/heads", "refs/remotes").decode().splitlines():
        at, name, target = ref.split(" ")
        if at == head and not target: git("update-ref", name, new_head)   # a symbolic ref follows its target
    git("update-ref", "HEAD", new_head)
    subprocess.run(["git", "reset", "-q"], cwd=root, check=True)   # the copy's own index follows
    ids.update({old: new_head for old, new in ids.items() if new == head}); short.clear()
    # the working tree, with its uncommitted rows and reports
    files = {p.relative_to(root).as_posix(): p for p in (Path(root) / "sdd/records").rglob("*.md")}
    for path, new in new_texts({n: p.read_bytes() for n, p in files.items() if CARRIED.fullmatch(n)}).items(): files[path].write_bytes(new)
    for d in [d for kind in ("ci", "staging") for d in (Path(root) / "sdd/records/evidence" / kind).glob("*")]:
        rel = d.relative_to(root).as_posix()
        if new_path(rel) != rel: d.rename(Path(root) / new_path(rel))


def without_commit_subjects(out):
    """status.py's output without the lines that show commit subjects: the HEAD line and the "recent commits:" block.
    A subject is free text, not a finding. The first line of the block has no indent, because status.py strips the git output."""
    out = re.sub(r"(?m)^branch: .*\| HEAD: .*\n?", "", out)
    return re.sub(r"recent commits:\n.*\n?(?:  .*\n?)*", "", out)


class WorkingRef(unittest.TestCase):   # the rename of impl/first-wave to main (DEC-453)
    def test_the_copy_holds_no_ref_that_origin_does_not_have(self):
        """`source` is a person's clone after the rename: origin has the alias only, and a local branch keeps the old name.
        The copy is a clone of it, so the local branch gives it a stale ref."""
        with tempfile.TemporaryDirectory(prefix="sdd-working-ref-") as d:
            source, root = Path(d) / "source", Path(d) / "root"; source.mkdir()
            g = lambda at, *a: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], cwd=at, capture_output=True, text=True, check=True).stdout.strip()
            commit = lambda m: (g(source, "commit", "-q", "--allow-empty", "--no-verify", "--no-gpg-sign", "-m", m), g(source, "rev-parse", "HEAD"))[1]
            g(source, "init", "-q", "-b", "wave-fixture"); commit("old"); g(source, "checkout", "-q", "-b", "work-fixture"); new = commit("new")
            first, alias = "refs/remotes/origin/wave-fixture", "refs/remotes/origin/trunk-fixture"
            g(Path(d), "clone", "-q", str(source), str(root)); (root / "sdd").mkdir()
            (root / "sdd/sdd.toml").write_text('[implementation]\nbranch = "wave-fixture"\nbranch_aliases = ["trunk-fixture"]\n', encoding="utf-8")
            mirror_working_ref(source, root)
            self.assertEqual(working_ref(root), first)   # the source has no ref of origin: the copy does not change
            g(source, "update-ref", alias, new); mirror_working_ref(source, root)
            self.assertFalse(names_a_commit(root, first))
            self.assertEqual((working_ref(root), g(root, "rev-parse", alias)), (alias, new))

    def test_the_ref_is_that_of_the_first_name_that_resolves(self):
        """After the rename on GitHub, a checkout holds only the ref of the alias. The probe is the repository that must
        hold the ref; the names come from the root."""
        with tempfile.TemporaryDirectory(prefix="sdd-working-ref-") as d:
            root, probe = Path(d) / "root", Path(d) / "probe"
            g = lambda at, *a: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], cwd=at, capture_output=True, text=True, check=True).stdout.strip()
            for at in (root, probe):
                at.mkdir(); g(at, "init", "-q")
                g(at, "commit", "-q", "--allow-empty", "--no-verify", "--no-gpg-sign", "-m", "fixture")
            (root / "sdd").mkdir()
            (root / "sdd/sdd.toml").write_text('[implementation]\nbranch = "wave-fixture"\nbranch_aliases = ["trunk-fixture"]\n', encoding="utf-8")
            first, alias = "refs/remotes/origin/wave-fixture", "refs/remotes/origin/trunk-fixture"
            self.assertEqual(working_ref(root), first)               # no name resolves
            g(root, "update-ref", alias, "HEAD")
            self.assertEqual(working_ref(root), alias)               # only the alias resolves
            self.assertEqual(working_ref(root, probe=probe), first)  # the probe holds neither
            g(probe, "update-ref", alias, "HEAD"); g(root, "update-ref", first, "HEAD")
            self.assertEqual(working_ref(root), first)               # both resolve: implementation.branch is first
            self.assertEqual(working_ref(root, probe=probe), alias)


class StatusCheck(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="sdd-status-"))
        cls.addClassCleanup(shutil.rmtree, cls.tmp, True)   # also when setUpClass fails after this line (PR 2 review M3)
        cls.root = cls.tmp / "repo"
        subprocess.run(["git", "-c", "advice.detachedHead=false", "clone", "-q", str(REPO), str(cls.root)], check=True)   # nit 3, review 6053628761: no advice in the log
        for rel in COPY:   # the working tree, so uncommitted edits are tested too
            src, dst = REPO / rel, cls.root / rel
            if src.is_dir():
                shutil.rmtree(dst, ignore_errors=True); shutil.copytree(src, dst)
            elif src.exists():
                dst.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(src, dst)
        cls.head = subprocess.run(["git", "rev-parse", "HEAD"], cwd=cls.root, capture_output=True, text=True).stdout.strip()
        # the gate's checkout (a detached merge ref) has no local branches, so its clone lacks origin's working branch that
        # a clone of a person's repository has: it is mirrored from the checkout's own remote-tracking ref (review round 4)
        # A person's clone mirrors it too: the copy's origin/* refs are the repository's local branches, and a stale local
        # branch would give the copy an older base than status.py reads in the repository itself, which judges every
        # record line added since as added (review round 13, L-4)
        mirror_working_ref(REPO, cls.root)
        wk = working_ref(cls.root)   # from the copy, as unset_god_key reads it: REPO can hold a local branch and no origin ref
        ids = unset_god_key(cls.root)   # the copy never sets the repository's own key; a test that needs the key sets it
        if ids:
            carry_commit_ids(cls.root, ids)   # a report of a recent commit stays valid in the copy
            cls.head = subprocess.run(["git", "rev-parse", "HEAD"], cwd=cls.root, capture_output=True, text=True).stdout.strip()
        # A decision row with override: that HEAD adds and the base does not hold is history for the fixtures. Their own
        # cut-over comes after it, and an added override line before the cut-over fails 8c. So the copy's base moves to
        # HEAD. The rows stay in the repository and the gate judges them there (PR 2 review H1, DEC-441).
        # The move is one merge commit: its first parent is the old base and its second parent is HEAD, with HEAD's tree.
        # The base's first-parent line then shows each row of the branch once, in its last form. A row that the branch
        # corrected before its merge (DEC-178, as DEC-446 corrects DEC-441) is then no edit of a row the base holds. The
        # branch and the base both name the merge, so HEAD stays on the base's first-parent line.
        def committed(rev):
            r = subprocess.run(["git", "show", f"{rev}:sdd/records/decisions.md"], cwd=cls.root, capture_output=True, text=True)
            return set(r.stdout.splitlines()) if r.returncode == 0 else set()
        if subprocess.run(["git", "rev-parse", "-q", "--verify", wk], cwd=cls.root, capture_output=True).returncode == 0:
            if any(re.search(r"override:", l, re.I) for l in committed("HEAD") - committed(wk)):
                git_ = lambda *a: subprocess.run(["git", *a], cwd=cls.root, capture_output=True, text=True, check=True).stdout.strip()
                merge = git_("-c", "user.name=fixture", "-c", "user.email=fixture@example.invalid", "commit-tree", "--no-gpg-sign",
                             "HEAD^{tree}", "-p", wk, "-p", "HEAD", "-m", "fixture: the base takes the branch")
                git_("update-ref", wk, merge)
                git_("update-ref", "HEAD", merge)   # through the branch's ref when HEAD names one
                cls.head = merge
        # a session open in the working tree (the one running these tests) is closed in the copy, so a fixture's session
        # never meets it: since C-35 is enforced both ways, an open implementer session failed every analyst fixture (PRG-1015).
        # A marker counts only at the start of the subject cell, as in status.py; the end row takes the last row's time.
        log = cls.root / "sdd/records/progress.md"; text = log.read_text(encoding="utf-8")
        marks = re.findall(r"^\| (PRG-\d+) \|[^|]*\|\s*session:(start|end)(?![\w-])", text, re.M)
        # DEC-155 (b): a live one-row session has no row yet, only the lock, which the copy lacks: it gets its end row
        lock = REPO / ".sdd/session.lock"
        live = re.fullmatch(r"kind=(analyst|implementer|other) started=(\d{4}-\d\d-\d\d \d\d:\d\d \+07) .*", lock.read_text(encoding="utf-8").strip()) if lock.is_file() else None
        n = max(int(x) for x in re.findall(r"^\| PRG-(\d+) ", text, re.M)) + 1
        last = re.findall(r"^\| PRG-\d+ \| ([^|]+) \|", text, re.M)[-1].strip()
        # the closing row names the branch, so the hand-over rule (DEC-167) holds for it on a feature branch too
        nxt = "next: none, " + subprocess.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=cls.root, capture_output=True, text=True).stdout.strip()
        with open(log, "a", encoding="utf-8") as f:
            if marks and marks[-1][1] == "start":   # closed in the one-row form, valid on both sides of the DEC-155 cut-over
                row = re.search(rf"^\| {marks[-1][0]} \| ([^|]+?) \| ([^|]*)", text, re.M)
                kind = next((k for k in ("analyst", "implementer") if f"{k} session" in row[2]), "other")
                f.write(f"| PRG-{n:03d} | {last} | session:end - {kind} session, started {row[1]}: test copy closes {marks[-1][0]}"
                        f" | reported complete | Claude{'' if kind == 'other' else f' ({kind})'} | {nxt} |\n")
            elif live:   # shortcut: max() compares the times as text, so the lock is read only at +07; upgrade when the lock can have another zone
                f.write(f"| PRG-{n:03d} | {max(last, live[2])} | session:end - {live[1]} session, started {live[2]}: test copy closes the live session"
                        f" | reported complete | Claude{'' if live[1] == 'other' else f' ({live[1]})'} | {nxt} |\n")
        # DEC-155's opt-in keys are set by the tests of them; every other fixture writes rows in the format before the
        # cut-over (session:start rows, long rows), so the copy runs without them (test_00 runs on the real sdd.toml).
        # The same holds for enforcement.god_risks_from_dec (T-MERGE01-07): the copy's history has it unset (above), and so
        # does its working tree
        cfg = cls.root / "sdd/sdd.toml"
        cfg.write_text(re.sub(r"(?m)^(?:session_row_from_prg|row_chars_from_prg|row_chars_warn|row_chars_fail|readback_from_prg|god_risks_from_dec)\s*=.*\n", "", cfg.read_text(encoding="utf-8")), encoding="utf-8")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    def setUp(self):
        self.saved = {p: (self.root / p).read_text(encoding="utf-8") for p in
                      ("sdd/records/progress.md", "sdd/records/decisions.md", "sdd/records/standing.md", "README.md", "sdd/sdd.toml")}
        arch = self.root / "sdd/records/archive"   # DEC-155 fixtures add to the archive and write a session lock
        self.saved_archive = {p: p.read_bytes() for p in arch.iterdir()} if arch.is_dir() else None

    def tearDown(self):
        for p, s in self.saved.items(): (self.root / p).write_text(s, encoding="utf-8")
        arch = self.root / "sdd/records/archive"; shutil.rmtree(arch, ignore_errors=True)
        if self.saved_archive is not None:
            arch.mkdir(parents=True)
            for p, b in self.saved_archive.items(): p.write_bytes(b)
        (self.root / ".sdd/session.lock").unlink(missing_ok=True)

    def next_id(self, prefix):
        text = (self.root / f"sdd/records/{'progress' if prefix == 'PRG' else 'decisions'}.md").read_text(encoding="utf-8")
        return max(int(n) for n in re.findall(rf"^\| {prefix}-(\d+) ", text, re.M)) + 1

    def prg(self, subject, status, actor, notes, t="2099-01-01 10:00 +07"):
        n = self.next_id("PRG")
        with open(self.root / "sdd/records/progress.md", "a", encoding="utf-8") as f:
            f.write(f"| PRG-{n:03d} | {t} | {subject} | {status} | {actor} | {notes} |\n")
        return f"PRG-{n:03d}"

    def dec(self, text, t="2099-01-01 10:05 +07"):
        n = self.next_id("DEC")
        with open(self.root / "sdd/records/decisions.md", "a", encoding="utf-8") as f:
            f.write(f"| DEC-{n:03d} | {t} | {text} | Tester | fixture |\n")
        with open(self.root / "sdd/records/standing.md", "a", encoding="utf-8") as f:
            f.write(f"\n- fixture DEC-{n:03d}\n")
        return f"DEC-{n:03d}"

    def assertFails(self, needle):
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        self.assertRegex(out, needle)

    def test_secret_scan_runs_before_any_pull_request_code(self):   # R-L1, review 6056200062
        """The secret scan runs in the secret-preflight job, right after its checkout, and runs no repository code:
        only git, the gitleaks release and an isolated python3 -I reading sdd/sdd.toml as data. Every other job that
        runs code of the repository needs that job (the gate split of 2026-10-19), and gate needs and asserts it."""
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        jobs = job_texts(wf)
        gate = jobs["gate"]
        # review 6138206684 M1: gate's first step reads the governed-paths job's result, with no repository on the runner;
        # it reads the secret preflight's there too
        steps = re.findall(r"\n      - (?:name: ([^\n]+)|uses: ([^\n]+))", gate)
        self.assertEqual(steps[0][0], "Every required job succeeded", steps[:3])
        first = step_text(gate, "Every required job succeeded")
        self.assertNotIn("sdd/tools", first); self.assertNotIn("python3", first); self.assertIn("needs.governed-paths.result", first)
        self.assertIn("PREFLIGHT: ${{ needs.secret-preflight.result }}", first); self.assertIn('check secret-preflight "$PREFLIGHT"', first)
        self.assertRegex(gate, r"\n    needs: \[[^\]]*\bsecret-preflight\b")
        pre = jobs["secret-preflight"]
        self.assertIn("\n    needs: [governed-paths]\n", pre)
        steps = re.findall(r"\n      - (?:name: ([^\n]+)|uses: ([^\n]+))", pre)
        self.assertEqual(len(steps), 2, steps)   # the checkout, then the scan, nothing else on this runner
        self.assertTrue(steps[0][1].startswith("actions/checkout@"), steps[:2])
        self.assertTrue(steps[1][0].startswith("Secret scan"), steps[:2])
        for name, text in jobs.items():   # every job that checks the repository out, but the two before it, waits for it
            if name not in ("governed-paths", "secret-preflight", "gate"):
                self.assertRegex(text, r"\n    needs: \[[^\]]*\bsecret-preflight\b", name)
        scan = step_text(pre, "Secret scan")
        self.assertNotIn("sdd/tools", scan)
        self.assertIn("python3 -I", scan)
        self.assertIn('GIT_NO_REPLACE_OBJECTS: "1"', pre[:pre.index("steps:")])
        # S-M1, review 6057732754: gitleaks reads no configuration from the pull request's tree
        self.assertIn("git clone -q --bare --no-local . ", scan)
        for flag in ("--config", "--gitleaks-ignore-path", "--ignore-gitleaks-allow"): self.assertIn(flag, scan)
        self.assertNotIn("./gitleaks git . ", scan)
        # T-M1, T-L1 and nit b, review 6059142156: merges' own diffs, the repository's rules, a full 40-digit tip
        self.assertIn("--diff-merges=first-parent", scan)
        self.assertIn("cp .github/gitleaks.toml", scan)
        self.assertIn("grep -Eqx '[0-9a-f]{40}'", scan)
        rules = (REPO / ".github/gitleaks.toml").read_text(encoding="utf-8")
        head = rules[:rules.index("[[rules]]")]
        paths = re.findall(r"^paths = .*$", head, re.M)   # the global path allow-list holds only this file
        self.assertEqual(len(paths), 1, paths); self.assertIn(r"^\.github/gitleaks\.toml$", paths[0]); self.assertNotIn(",", paths[0])
        # U-L1 and U-L3, review 6063180672: no per-rule allow-list keyed on a path or the whole line; messages scanned;
        # V-L2, review 6064260444: nor on the whole match, so every per-rule allow-list keys on the secret itself
        for block in re.split(r"(?m)^(?=\[\[rules\]\]|\[\[rules\.allowlists\]\])", rules):
            if block.startswith("[[rules.allowlists]]"):
                self.assertNotRegex(block, r"(?m)^paths\s*="); self.assertNotRegex(block, r'(?m)^regexTarget\s*=\s*"(?!secret")')
        self.assertIn("gitleaks stdin", scan)
        self.assertEqual(scan.count('--gitleaks-ignore-path "$scan"'), 2)
        # V-L1, V-L4 and nit a, review 6064260444: a fixed prefix no file-type sniff mistakes for binary; file names in
        # the stream; UTF-16 files refused; a failing git log fails the step. L2, review 6066329394: the commit objects
        # go in raw, every header included, in place of formatted fields
        pre = (REPO / "sdd/tools/precheck.sh").read_text(encoding="utf-8")
        for text in (scan, pre):
            self.assertIn("printf '%0999d\\n' $(seq 101)", text)
            self.assertIn('git -C "$scan/r.git" rev-list ${tip:+"${tip}.."}HEAD | git -C "$scan/r.git" cat-file --batch\n', text)
            # L2-R, review 6078274992: identities and message re-encoded to UTF-8 by git log as well
            self.assertIn('git -C "$scan/r.git" log --diff-merges=first-parent --name-only --format=\'%H%n%an <%ae>%n%cn <%ce>%n%B\' ${tip:+"${tip}..HEAD"}; }', text)
            self.assertIn('(b"\\xff\\xfe", b"\\xfe\\xff")', text)
        self.assertIn("set -o pipefail", scan[:scan.index('f="gitleaks_')])
        # T-1, review 6083604295: both tool-test jobs run the scan tests with the checksum-verified gitleaks on PATH, in
        # each process of each part (CI speed, 2026-12-06); their parts list test_status.py
        for job, runner in (("tool-tests", "python3"), ("tools-py310", '"${{ steps.py310.outputs.python-path }}"')):
            for x in "AB":
                self.assertRegex(jobs[job], rf'(?m)^ +SDD_TEST_SHARD="\$SHARD_{x}" PATH="\$RUNNER_TEMP/gitleaks:\$PATH" ' + re.escape(runner) + rf' -m unittest [^\n]*\$TESTS_{x}')
            self.assertRegex(jobs[job], r"(?m)^ +tests_[ab]: [^\n]*sdd/tools/test_status\.py")
        # one gitleaks pin across the workflow (precheck.sh reads the first)
        self.assertEqual(len(set(re.findall(r"GITLEAKS_VERSION: (\S+)", wf))), 1)
        self.assertEqual(len(set(re.findall(r"GITLEAKS_SHA256: (\S+)", wf))), 1)
        for job in ("tool-tests", "tools-py310"):
            self.assertIn('echo "${GITLEAKS_SHA256}  ${f}" | sha256sum -c -', jobs[job])

    def test_00_real_ledger_passes(self):   # on the real sdd.toml, DEC-155's keys included
        shutil.copy2(REPO / "sdd/sdd.toml", self.root / "sdd/sdd.toml")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_task_row_needs_deviations_and_docs(self):
        self.prg("task:T-GUI01-01 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md")
        self.assertFails(r"without `deviations:`")

    def test_task_status_is_one_of_the_four_declared_words(self):   # REC-AUDIT-005 H7: another word skipped every completion rule
        self.prg("task:T-GUI01-01 — fixture", "Reported complete", "Claude (implementer)", "files: AGENTS.md")
        self.assertFails(r"task:T-GUI01-01 status 'Reported complete' is not one of not started / in progress / blocked / reported complete \(the status values of sdd/tasks/tasks\.md\)")

    def test_task_status_words_are_the_ones_agents_md_declares(self):   # one declaration: AGENTS.md's task-row line (DEC-248 clause 1)
        # next(..., None) and a named failure, not a StopIteration error, when a line is gone (sm-batch-a-review-lows nit)
        line = next((l for l in (REPO / "AGENTS.md").read_text(encoding="utf-8").splitlines() if l.startswith("- Task rows carry")), None)
        self.assertIsNotNone(line, "AGENTS.md has no line starting '- Task rows carry'")
        said = re.search(r"\(`([^`]+)`\)", line).group(1).split(" / ")
        used = re.search(r'^TASK_STATUS = re\.compile\(r"\(([^)]+)\)', (REPO / "sdd/tools/status.py").read_text(encoding="utf-8"), re.M).group(1).split("|")
        self.assertEqual(used, said)
        self.assertEqual(len(said), 4)
        # REC-AUDIT-006 TOOL-11: the failure names the tasks file, and every file a project reads them in lists the same
        # words: CyberOS's tasks.md and the kit's templates of tasks.md and progress.md (the kit's AGENTS.md has none)
        tasks_line = lambda p: next((l for l in p.read_text(encoding="utf-8").splitlines() if l.startswith("- **Status values:**")), "")
        for p in (REPO / "sdd/tasks/tasks.md", REPO / "sdd/tools/templates/tasks.md"):
            with self.subTest(p=p.name, where=p.parent.name):
                self.assertEqual(re.findall(r"`([a-z ]+)`", tasks_line(p)), said)
        progress = next((l for l in (REPO / "sdd/tools/templates/progress.md").read_text(encoding="utf-8").splitlines() if l.startswith("- Columns:")), "")
        m = re.search(r"status \(([^)]+)\)", progress)
        self.assertIsNotNone(m, "the kit's progress.md template has no '- Columns:' line with the status words")
        self.assertEqual(m.group(1).split(" / "), said)

    def test_files_must_exist_in_git(self):
        self.prg("task:T-GUI01-01 — fixture", "reported complete", "Claude (implementer)",
                 "files: app/src/nowhere/ghost.tsx. deviations: none. docs: none")
        self.assertFails(r"names files that never existed in git: app/src/nowhere/ghost.tsx")

    def test_files_known_to_git_follow_the_logs_rename_detection(self):
        """9b knows the paths `git log --all --name-only` prints: a path only a merge brought in, renamed by a later
        commit, is not one of them (that log prints the new name only); one the later commit deleted is."""
        g, body = self.plumb, "fixture body, the same in both names\n" * 4
        side = g("commit-tree", f"{self.head}^{{tree}}", "-p", self.head, "-m", "fixture")
        g("read-tree", self.head)
        for path, data in (("sdd/fx-evil.md", body), ("sdd/fx-kept.md", "kept\n")):
            g("update-index", "--add", "--cacheinfo", f"100644,{g('hash-object', '-w', '--stdin', inp=data)},{path}")
        merge = g("commit-tree", g("write-tree"), "-p", self.head, "-p", side, "-m", "fixture")
        g("update-index", "--force-remove", "sdd/fx-evil.md"); g("update-index", "--force-remove", "sdd/fx-kept.md")
        g("update-index", "--add", "--cacheinfo", f"100644,{g('hash-object', '-w', '--stdin', inp=body)},sdd/fx-renamed.md")
        g("update-ref", "refs/heads/fx-evil", g("commit-tree", g("write-tree"), "-p", merge, "-m", "fixture"))
        self.addCleanup(g, "update-ref", "-d", "refs/heads/fx-evil")
        self.prg("task:T-GUI01-01 — fixture", "reported complete", "Claude (implementer)",
                 "files: sdd/fx-evil.md, sdd/fx-kept.md, sdd/fx-renamed.md. deviations: none. docs: none")
        self.assertFails(r"names files that never existed in git: sdd/fx-evil.md(?!,)")

    def test_completion_must_be_bound_to_a_commit_before_session_end(self):
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now")
        self.prg("task:T-GUI01-01 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: none. docs: none")
        self.prg("session:end — fixture", "reported complete", "Claude (implementer)", "resolves:fx-s next: none")
        self.assertFails(r"no row before its session ended binds it to a commit")

    def test_binding_row_satisfies_the_check(self):   # a task outside [evidence] packages: binding alone, no stored report
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now")
        self.prg("task:T-PLAN02-07 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: none. docs: none")
        self.prg("Binding — fixture", "reported complete", "Claude (implementer)", f"commit:{self.head} for:T-PLAN02-07 checks:status 1 file / 1 test passed")
        self.prg("session:end — fixture", "reported complete", "Claude (implementer)", "resolves:fx-s next: none")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    # REC-AUDIT-004 F-075: the check row names checks: as AGENTS.md requires, and no completion field is left empty
    # (rows from enforcement.checks_from_prg on)
    def test_binding_without_checks_fails(self):
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now")
        self.prg("task:T-PLAN02-07 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: none. docs: none")
        self.prg("Binding — fixture", "reported complete", "Claude (implementer)", f"commit:{self.head} for:T-PLAN02-07 checks:")
        self.prg("session:end — fixture", "reported complete", "Claude (implementer)", "resolves:fx-s next: none")
        self.assertFails(r"task:T-PLAN02-07 reported complete but neither its row nor its binding row names the checks run")

    def test_a_placeholder_checks_value_fails(self):   # review 6130228167 lows: checks:x names no checks
        for value in ("x", "x.", "tbd"):
            with self.subTest(value):
                try:
                    self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now")
                    self.prg("task:T-PLAN02-07 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: none. docs: none")
                    self.prg("Binding — fixture", "reported complete", "Claude (implementer)", f"commit:{self.head} for:T-PLAN02-07 checks:{value}")
                    self.prg("session:end — fixture", "reported complete", "Claude (implementer)", "resolves:fx-s next: none")
                    self.assertFails(r"task:T-PLAN02-07 reported complete but neither its row nor its binding row names the checks run")
                finally:
                    self.tearDown()

    def test_an_empty_completion_field_fails(self):
        self.prg("task:T-PLAN02-07 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: docs: none")
        self.assertFails(r"task:T-PLAN02-07 reported complete with an empty `deviations:`")

    def test_binding_to_an_unknown_commit_fails(self):
        self.prg("Binding — fixture", "reported complete", "Claude", "commit:0123456789abcdef0123456789abcdef01234567 for:T-GUI01-01")
        self.assertFails(r"cites commit 0123456789abcdef0123456789abcdef01234567 that is not in this repository")

    def test_staging_row_names_its_commit(self):
        self.prg("Staging check — fixture: remote suite 1 file / 1 test pass", "reported complete", "Stephen", "resolves:T-GUI01-01-staging")
        self.assertFails(r"staging check that does not name the tested commit")

    # REC-AUDIT-004 F-077: a staging check names its report by a stored digest (rows from enforcement.staging_report_from_prg)
    STAGED = ("9f2b8f971b2d92aa75ed671857894af9cddece9d", "cad9267c9a139299e00a2990688234822303280190b79634612f971ed23cc057")

    def test_staging_row_with_a_digest_kept_off_the_records_fails(self):
        self.prg("Staging check — fixture: remote suite 1 file / 1 test pass", "reported complete", "Stephen",
                 f"commit:{self.STAGED[0]} resolves:T-GUI01-01-staging tests/reports/vitest.json SHA-256 {'1' * 64} (kept on the Mac)")
        self.assertFails(r"is a staging check that cites no stored report")

    def test_the_lost_staging_reports_of_prg470_and_prg511_fail_as_new_rows(self):   # review 6130228167 M6
        # the live log and its monthly archives (DEC-155): PRG-470 and PRG-511 are October rows
        ledger = "".join(f.read_text(encoding="utf-8") for f in [*sorted((REPO / "sdd/records/archive").glob("progress-*.md")), REPO / "sdd/records/progress.md"])
        for rid in ("PRG-470", "PRG-511"):
            with self.subTest(rid):
                line = next(l for l in ledger.splitlines() if l.startswith(f"| {rid} |"))
                c = [x.strip() for x in line.strip().strip("|").split(" | ")]
                self.assertEqual(len(c), 6, rid)
                self.assertNotIn("remote suite", c[2].lower()); self.assertNotIn("-staging", line)   # the shape F-077 missed
                try:
                    new = self.prg(c[2], c[3], c[4], c[5])
                    self.assertFails(rf"{new} is a staging check that cites no stored report")
                finally:
                    self.tearDown()

    def test_a_staging_check_named_in_the_status_cell_fails_without_a_report(self):
        self.prg("Fixture run", "reported complete (staging check, remote mode)", "Stephen", f"commit:{self.STAGED[0]}")
        self.assertFails(r"is a staging check that cites no stored report")

    def test_a_row_that_only_opens_a_staging_run_is_no_staging_check(self):
        # a pending item asking for a remote-suite run is not the run (PRG-756 false positive)
        self.prg("Fixture batch merged", "reported complete", "Claude (implementer)",
                 f"commit:{self.STAGED[0]} pending:fx-staging Stephen pushes and runs the remote suite in remote mode as a staging check, owner tester due now")
        code, out = run(self.root)
        self.assertNotIn("is a staging check that cites no stored report", out)

    def test_staging_row_citing_a_stored_report_passes(self):
        self.prg("Staging check — fixture: remote suite 1 file / 1 test pass", "reported complete", "Stephen",
                 f"commit:{self.STAGED[0]} resolves:T-GUI01-01-staging report-sha256:{self.STAGED[1]}")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_decision_inside_an_implementer_session_fails(self):
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now", t="2099-01-01 10:00 +07")
        self.dec("**Fixture decision.**", t="2099-01-01 10:05 +07")
        self.assertFails(r"written inside implementer session")

    def test_an_unclosed_analyst_session_does_not_hide_a_later_implementer_decision(self):   # PRG-926: PRG-918 had no session:end
        # an analyst session left open used to stay open for good, so every later decision counted as inside it
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 09:00 +07")
        i = self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now", t="2099-01-01 10:00 +07")
        self.dec("**Fixture decision.**", t="2099-01-01 10:05 +07")
        self.assertFails(r"written inside implementer session")
        code, out = run(self.root)
        self.assertRegex(out, rf"treated as ended at the next session:start: [^\n]*{a} \(ended by {i}\)")   # AR-01, review 6196392456: the fixture's own ids

    def test_analyst_then_implementer_with_no_session_end_fails(self):   # AR-02, review 6196392456: C-35 needs the end
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 09:00 +07")
        i = self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-i owner tester due now", t="2099-01-01 10:00 +07")
        self.assertFails(rf"analyst session {a} has no session:end before implementer session {i}")

    def test_implementer_then_analyst_with_no_session_end_fails(self):   # review 6221245537 low 1: C-35 needs the end both ways
        i = self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-i owner tester due now", t="2099-01-01 09:00 +07")
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 10:00 +07")
        self.assertFails(rf"implementer session {i} has no session:end before analyst session {a}")

    def test_session_end_in_prose_does_not_close_a_session(self):   # review 6224162249 low 3: PRG-1006 quoted "no session:end"
        i = self.prg("session:start — implementer session, fixture: the last row had no session:end", "in progress", "Claude (implementer)", "pending:fx-i owner tester due now", t="2099-01-01 09:00 +07")
        self.prg("fixture work: a session:end comes later", "in progress", "Claude (implementer)", "notes quote session:end", t="2099-01-01 09:30 +07")
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 10:00 +07")
        self.assertFails(rf"implementer session {i} has no session:end before analyst session {a}")

    def test_session_start_in_prose_opens_no_session(self):   # review 6224162249 low 3: only a subject that begins with the marker
        p = self.prg("fixture: quotes session:start — implementer session in prose", "in progress", "Claude (implementer)", "notes quote session:start", t="2099-01-01 09:00 +07")
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 10:00 +07")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertNotRegex(out, rf"session {p}\b")
        self.assertRegex(out, rf"session {a} started -?[\d.]+ h ago")

    def test_hyphenated_markers_open_and_close_nothing(self):   # review 6229660737 low 2: session:end-of-day, session:start-up
        i = self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-i owner tester due now", t="2099-01-01 09:00 +07")
        self.prg("session:end-of-day note, fixture", "in progress", "Claude (implementer)", "notes", t="2099-01-01 09:30 +07")
        self.prg("session:start-up note, fixture", "in progress", "Claude (implementer)", "notes", t="2099-01-01 09:45 +07")
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 10:00 +07")
        self.assertFails(rf"implementer session {i} has no session:end before analyst session {a}")

    def test_hyphenated_markers_at_the_other_readers(self):   # review 6229660737 nit 3: the staging and owner/due readers
        p = self.prg("session:start-up note: staging check, fixture", "in progress", "Claude (implementer)", "pending:fx-u", t="2099-01-01 09:00 +07")
        self.assertFails(rf"{p} is a staging check that does not name the tested commit")
        code, out = run(self.root)
        self.assertRegex(out, rf"{p} opens fx-u without naming an owner and a due point")

    def test_hyphenated_end_marker_does_not_end_the_binding_window(self):   # review 6229660737 nit 3: ends_after
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now")
        self.prg("task:T-PLAN02-07 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: none. docs: none")
        self.prg("session:end-of-day note, fixture", "in progress", "Claude (implementer)", "notes")
        self.prg("Binding — fixture", "reported complete", "Claude (implementer)", f"commit:{self.head} for:T-PLAN02-07 checks:status 1 file / 1 test passed")
        self.prg("session:end — fixture", "reported complete", "Claude (implementer)", "resolves:fx-s next: none")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_implementer_other_analyst_with_no_session_end_fails(self):   # review 6229660737 low 2b, PRG-1024: a session of kind other is no way around C-35
        i = self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-i owner tester due now", t="2099-01-01 09:00 +07")
        o = self.prg("session:start — note, fixture", "in progress", "Claude", "pending:fx-o owner tester due now", t="2099-01-01 09:30 +07")
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 10:00 +07")
        self.assertFails(rf"implementer session {i} has no session:end before other session {o}")
        code, out = run(self.root)
        self.assertRegex(out, rf"other session {o} has no session:end before analyst session {a}")

    def test_other_then_implementer_with_no_session_end_fails(self):   # review 6229660737 low 2b
        o = self.prg("session:start — note, fixture", "in progress", "Claude", "pending:fx-o owner tester due now", t="2099-01-01 09:00 +07")
        i = self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-i owner tester due now", t="2099-01-01 10:00 +07")
        self.assertFails(rf"other session {o} has no session:end before implementer session {i}")

    def test_analyst_then_analyst_with_no_session_end_only_warns(self):   # AR-02: same kind stays a warning
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 09:00 +07")
        b = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-b owner tester due now", t="2099-01-01 10:00 +07")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertRegex(out, rf"{a} \(ended by {b}\)")

    def test_a_session_ended_at_an_unparsable_time_is_not_listed_as_ended(self):   # AR-03, review 6196392456
        a = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 09:00 +07")
        b = self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-b owner tester due now", t="sometime")
        code, out = run(self.root)
        self.assertNotRegex(out, rf"{a} \(ended by {b}\)")

    def test_decision_inside_an_analyst_session_passes(self):
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-s owner tester due now", t="2099-01-01 10:00 +07")
        self.dec("**Fixture decision.**", t="2099-01-01 10:05 +07")
        self.prg("session:end — fixture", "reported complete", "Claude (analyst)", "resolves:fx-s next: none", t="2099-01-01 10:06 +07")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_analyst_then_implementer_in_the_same_minute(self):
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-a owner tester due now", t="2099-01-01 10:00 +07")
        self.dec("**Fixture decision.**", t="2099-01-01 10:00 +07")
        self.prg("session:end — fixture", "reported complete", "Claude (analyst)", "resolves:fx-a next: none", t="2099-01-01 10:00 +07")
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-i owner tester due now", t="2099-01-01 10:00 +07")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_gate_verdict_blocked_by_open_spec_debt(self):
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-s owner tester due now", t="2099-01-01 10:00 +07")
        self.prg("Fixture spec debt", "in progress", "Claude (analyst)", "pending:spec-debt-DEC-900 owner tester due now", t="2099-01-01 10:01 +07")
        self.dec(f"**Fixture gate.** gate:1 verdict:approve subject:{self.head}", t="2099-01-01 10:05 +07")
        self.assertFails(r"gate verdict while spec debt is open: .*spec-debt-DEC-900")

    def test_spec_debt_reads_the_open_item_grammar(self):   # review round 1 L-1: a trailing dot ends the id in 9e too
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-s owner tester due now", t="2099-01-01 10:00 +07")
        self.prg("Fixture spec debt", "in progress", "Claude (analyst)", "opens pending:spec-debt-DEC-902. owner tester due now", t="2099-01-01 10:01 +07")
        self.prg("Fixture revision", "reported complete", "Claude (analyst)", "the revision states it, resolves:spec-debt-DEC-902", t="2099-01-01 10:02 +07")
        self.dec(f"**Fixture gate.** gate:1 verdict:approve subject:{self.head}", t="2099-01-01 10:05 +07")
        # review round 2 L2-1: a hyphen before the token opens nothing, in section 8 and in the caveat check alike
        quoted = self.prg("Fixture quoted token row", "in progress", "Claude (analyst)", "TODO, the text quotes no-pending:fx-q", t="2099-01-01 10:06 +07")
        code, out = run(self.root)
        # the clone carries the repository's own open spec debt (for example spec-debt-DEC-416), so check only the fixture's id
        self.assertNotRegex(out, r"records a gate verdict while spec debt is open: [^\n]*spec-debt-DEC-902")
        self.assertNotRegex(self.section(out, "Open items"), r"\n  spec-debt-DEC-902\.? +open")
        self.assertNotRegex(self.section(out, "Open items"), r"\n  fx-q +open")
        self.assertIn(f"  {quoted} [", self.section(out, "Untracked caveats"))   # the strong caveat is not tracked by a token
        self.assertNotRegex(out, rf"{quoted} opens fx-q")

    def test_open_items_replay_both_logs_in_time_order(self):   # REC-AUDIT-005 tools-ci-1#3: the order 9e reads
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-s owner tester due now", t="2099-01-01 10:00 +07")
        self.prg("Fixture opens an item a later decision closes", "in progress", "Claude (analyst)", "pending:fx-late owner tester due now", t="2099-01-01 10:01 +07")
        self.prg("Fixture resolves spec debt a later decision opens", "in progress", "Claude (analyst)", "resolves:spec-debt-DEC-901", t="2099-01-01 10:01 +07")
        self.dec("Fixture decision resolves:fx-late and opens pending:spec-debt-DEC-901", t="2099-01-01 10:05 +07")
        self.prg("Fixture quotes no-pending:fx-quoted", "in progress", "Claude (analyst)", "a hyphen before the token opens nothing", t="2099-01-01 10:06 +07")
        code, out = run(self.root)
        items = self.section(out, "Open items")
        self.assertNotRegex(items, r"\n  fx-late +open")
        self.assertRegex(items, r"\n  spec-debt-DEC-901 +open")
        self.assertNotRegex(items, r"\n  fx-quoted +open")

    # T-EVID01-02 (REC-AUDIT-002 F-06 "stored report per task"; ADR-007 §8): stored reports and the rows that cite them
    def git_(self, *args):
        return subprocess.run(["git", *args], cwd=self.root, capture_output=True, text=True).stdout.strip()

    def stored_report(self, newest=True):
        """(full commit, digest) of a stored CI report: the newest row of a merge commit (one with two parents) that is in the
        history of the copy's HEAD, or the oldest row (a stale report for HEAD)."""
        rows = re.findall(r"^\| `([0-9a-f]{7,40})` \| yes \| [^|]+ \| \d+ \| \d+ \| `([0-9a-f]{64})` \|", (self.root / "sdd/records/evidence/ci/MANIFEST.md").read_text(encoding="utf-8"), re.M)
        rows = [(self.git_("rev-parse", c), d) for c, d in rows]
        if not newest: return rows[0]
        # a report can be of a commit that is not in the history of HEAD, for example of a branch that was not merged.
        # status.py refuses such a report, so only a row whose commit is in that history can stand for a passing one
        ancestor = lambda c: subprocess.run(["git", "merge-base", "--is-ancestor", c, self.head], cwd=self.root, capture_output=True).returncode == 0
        return next((c, d) for c, d in reversed(rows) if len(self.git_("rev-list", "--parents", "-n", "1", c).split()) == 3 and ancestor(c))

    def archive_fixture(self, commit, head_matches="yes"):
        """Store a fresh report (new bytes, new digest) for `commit` in the clone with archive_evidence.py; returns the digest."""
        src = next((self.root / "sdd/records/evidence/ci").glob("*/vitest.json"))
        f = self.tmp / f"fixture-{commit[:8]}-{head_matches}.json"; f.write_bytes(src.read_bytes() + b"\n")
        r = subprocess.run([sys.executable, "-B", str(TOOL.parent / "archive_evidence.py"), "archive", "--kind", "ci", "--commit", commit,
                            "--report", str(f), "--head-matches", head_matches], env={**os.environ, "SDD_ROOT": str(self.root)}, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return re.search(r"report-sha256:([0-9a-f]{64})", r.stdout + r.stderr).group(1)

    def with_evidence_restored(self, body):
        manifest = self.root / "sdd/records/evidence/ci/MANIFEST.md"; saved = manifest.read_text(encoding="utf-8")
        dirs = [self.root / "sdd/records/evidence" / k for k in ("ci", "staging")]   # a staging fixture stores under staging/
        before = {p for d in dirs if d.is_dir() for p in d.iterdir()}
        try: body()
        finally:
            manifest.write_text(saved, encoding="utf-8")
            for p in {p for d in dirs if d.is_dir() for p in d.iterdir()} - before: shutil.rmtree(p)

    def stored_digest(self): return self.stored_report()[1]

    def v04_completion(self, report_note, commit=None):
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now")
        self.prg("task:T-EVID01-02 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: none. docs: none")
        self.prg("Binding — fixture", "reported complete", "Claude (implementer)", f"commit:{commit or self.head} for:T-EVID01-02 checks:vitest 1/1 {report_note}")
        self.prg("session:end — fixture", "reported complete", "Claude (implementer)", "resolves:fx-s next: none")

    def test_cited_report_that_is_not_stored_fails(self):
        self.prg("Staging check — fixture", "reported complete", "Stephen", f"commit:{self.head} report-sha256:{'0' * 64}")
        self.assertFails(r"cites report-sha256:0000000000000000… that is not stored")

    def test_stored_report_digest_mismatch_fails(self):
        f = next((self.root / "sdd/records/evidence/ci").glob("*/vitest.json"))
        saved = f.read_bytes()
        try:
            f.write_bytes(saved + b" ")
            self.assertFails(r"evidence custody: .*digest mismatch")
        finally:
            f.write_bytes(saved)

    def test_stored_report_without_manifest_row_fails(self):
        d = self.root / "sdd/records/evidence/ci" / ("f" * 40)
        d.mkdir()
        try:
            (d / "vitest.json").write_text("{}", encoding="utf-8")
            self.assertFails(r"stored file without a manifest row: evidence/ci/ffff")
        finally:
            shutil.rmtree(d)

    def test_v04_completion_without_a_stored_report_fails(self):
        self.v04_completion("")
        self.assertFails(r"task:T-EVID01-02 reported complete without a stored report")

    def test_v04_completion_citing_a_stored_report_passes(self):
        commit, digest = self.stored_report()
        self.v04_completion(f"report-sha256:{digest}", commit)
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    # review on PR #265, finding 2: a cited report must be of the bound commit or of a commit that contains it
    def test_report_of_a_commit_that_contains_the_bound_commit_passes(self):
        commit, digest = self.stored_report()   # a merge commit; its second parent is the pull request's head
        head_of_pr = subprocess.run(["git", "rev-parse", f"{commit}^2"], cwd=self.root, capture_output=True, text=True).stdout.strip()
        self.v04_completion(f"report-sha256:{digest}", head_of_pr)
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_a_report_of_a_commit_after_the_god_key_passes(self):   # the CI of pull request 734: 86 failures in test_status.py
        """The fixture gives a new id to each commit after the first one that sets god_risks_from_dec. A stored report of
        such a commit, and a row that cites it, get the new id too, in the working tree and in HEAD (carry_commit_ids)."""
        repo = lambda *a: subprocess.run(["git", *a], cwd=REPO, capture_output=True, text=True)
        key = repo("log", "--reverse", "--format=%H", "-G", r"^god_risks_from_dec[[:space:]]*=", "HEAD", "--", "sdd/sdd.toml").stdout.split()[0]
        held = lambda a, b: repo("merge-base", "--is-ancestor", a, b).returncode == 0
        rows = re.findall(r"^\| `([0-9a-f]{40})` \| yes \| [^|]+ \| \d+ \| \d+ \| `([0-9a-f]{64})` \|", (REPO / "sdd/records/evidence/ci/MANIFEST.md").read_text(encoding="utf-8"), re.M)
        merges = [(c, d) for c, d in rows if held(key, c) and held(c, "HEAD") and repo("rev-parse", "-q", "--verify", f"{c}^2").returncode == 0]
        self.assertTrue(merges, "no stored report of a merge commit after the key")
        old, digest = merges[-1]
        for text in ((self.root / "sdd/records/evidence/ci/MANIFEST.md").read_text(encoding="utf-8"), self.git_("show", "HEAD:sdd/records/evidence/ci/MANIFEST.md")):
            (new,) = re.findall(rf"^\| `([0-9a-f]{{40}})` \|.*{digest}", text, re.M)
            self.assertNotEqual(new, old)
            self.assertTrue(self.git_("ls-tree", "-r", "--name-only", "HEAD", "--", f"sdd/records/evidence/ci/{new}"))
        self.assertTrue((self.root / f"sdd/records/evidence/ci/{new}").is_dir())
        self.assertFalse((self.root / f"sdd/records/evidence/ci/{old}").exists())
        self.v04_completion(f"report-sha256:{digest}", self.git_("rev-parse", f"{new}^2"))
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_stale_report_for_the_bound_commit_fails(self):
        _, digest = self.stored_report(newest=False)   # the 2026-10-01 report; HEAD is not in that commit
        self.v04_completion(f"report-sha256:{digest}")
        self.assertFails(r"task:T-EVID01-02 cites no passing stored report of the bound commit")

    # second review on PR #265: N1 every bound commit needs a report; N2 a report of a commit outside the checked commit's history is refused (the rule after the third review, M1);
    # N3 a report whose manifest row shows a failed or head-mismatched run does not count
    def test_every_bound_commit_needs_a_report(self):
        commit, digest = self.stored_report()   # covers its own commit, not HEAD
        self.v04_completion(f"commit:{commit} report-sha256:{digest}")   # binding row: commit:HEAD commit:<merge>
        self.assertFails(rf"cites no passing stored report of the bound commit {self.head[:8]}")

    def test_report_of_a_commit_outside_the_history_fails(self):
        def body():
            # a stand-in for a pull request's test-merge commit: a child of HEAD, so never in HEAD's history; the identity is
            # given explicitly because a CI runner has none (third review on PR #265, B1)
            ident = {"GIT_AUTHOR_NAME": "fixture", "GIT_AUTHOR_EMAIL": "fixture@example.invalid",
                     "GIT_COMMITTER_NAME": "fixture", "GIT_COMMITTER_EMAIL": "fixture@example.invalid"}
            r = subprocess.run(["git", "commit-tree", "HEAD^{tree}", "-p", "HEAD", "-m", "test-merge stand-in"], cwd=self.root,
                               capture_output=True, text=True, env={**os.environ, **ident})
            dangling = r.stdout.strip(); self.assertRegex(dangling, r"^[0-9a-f]{40}$", r.stderr)
            self.v04_completion(f"report-sha256:{self.archive_fixture(dangling)}")
            self.assertFails(rf"cites the report of {dangling[:12]}, which is not in the history of the checked commit")
        self.with_evidence_restored(body)

    def test_report_with_a_head_mismatch_does_not_count(self):
        def body():
            self.v04_completion(f"report-sha256:{self.archive_fixture(self.head, head_matches='no')}")
            self.assertFails(r"task:T-EVID01-02 cites no passing stored report of the bound commit")
        self.with_evidence_restored(body)

    def staging_fixture(self, commit, tests, failed):
        """Store a staging report of `commit` whose counts are `tests` and `failed`; returns its digest."""
        f = self.tmp / f"staging-{commit[:8]}-{tests}-{failed}.json"
        import json
        f.write_text(json.dumps({"numTotalTests": tests, "numPassedTests": tests - failed, "numFailedTests": failed, "success": failed == 0}), encoding="utf-8")
        r = subprocess.run([sys.executable, "-B", str(TOOL.parent / "archive_evidence.py"), "archive", "--kind", "staging", "--commit", commit,
                            "--report", str(f), "--run", "fixture run", "--progress", "PRG-999"], env={**os.environ, "SDD_ROOT": str(self.root)}, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        return re.search(r"report-sha256:([0-9a-f]{64})", r.stdout + r.stderr).group(1)

    def test_a_staging_report_of_no_test_does_not_count(self):   # REC-AUDIT-005 class 5: Failed 0 alone is no pass
        def body():
            self.v04_completion(f"report-sha256:{self.staging_fixture(self.head, 0, 0)}")
            self.assertFails(r"task:T-EVID01-02 cites no passing stored report of the bound commit")
        self.with_evidence_restored(body)

    def test_a_staging_report_of_one_passing_test_counts(self):   # the control for the test above
        def body():
            self.v04_completion(f"report-sha256:{self.staging_fixture(self.head, 1, 0)}")
            code, out = run(self.root); self.assertEqual(code, 0, out[-3000:])
        self.with_evidence_restored(body)

    def test_fresh_report_of_the_bound_commit_passes(self):   # the control for the two tests above
        def body():
            self.v04_completion(f"report-sha256:{self.archive_fixture(self.head)}")
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])
        self.with_evidence_restored(body)

    def completion(self, tid, binding_note="", commit=None):
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now")
        self.prg(f"task:{tid} — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: none. docs: none")
        self.prg("Binding — fixture", "reported complete", "Claude (implementer)", f"commit:{commit or self.head} for:{tid} checks:vitest 1 file / 1 test passed {binding_note}".rstrip())
        self.prg("session:end — fixture", "reported complete", "Claude (implementer)", "resolves:fx-s next: none")

    def test_completion_outside_the_evidence_packages_needs_no_stored_report(self):
        self.completion("T-PLAN02-07")   # SDD-PLAN-02 is not in [evidence] packages, nor T-PLAN02-07 in its tasks
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    # evidence-scope (REC-AUDIT-003 correction 6): packages added later are enforced from their own row (package_from_prg);
    # the real ledger's earlier completions of them (T-AIPORT01-02…04, PRG-347…383) still pass test_00
    def test_widened_package_completion_without_a_stored_report_fails(self):
        self.completion("T-GUI01-01")
        self.assertFails(r"task:T-GUI01-01 reported complete without a stored report")

    def test_widened_package_completion_citing_a_stored_report_passes(self):
        commit, digest = self.stored_report()
        self.completion("T-GUI01-01", f"report-sha256:{digest}", commit)
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    # review on PR #265, finding 1: a single task outside the listed packages (T-PLAN03-06) is enforced from tasks_from_prg
    def test_listed_single_task_completion_without_a_stored_report_fails(self):
        self.completion("T-PLAN03-06")
        self.assertFails(r"task:T-PLAN03-06 reported complete without a stored report")

    # evidence-backfill (PRG-1479): SDD-PILOT-01, SDD-DIST-01 and T-PLAN02-05, -06, -08 are enforced from PRG-1486
    def test_backfilled_scope_completion_without_a_stored_report_fails(self):
        for tid in ("T-PILOT01-10", "T-DIST01-10", "T-PLAN02-06"):
            self.completion(tid)
            self.assertFails(rf"task:{tid} reported complete without a stored report")

    def test_package_start_for_an_unlisted_package_fails(self):
        toml = self.root / "sdd/sdd.toml"; saved = toml.read_text(encoding="utf-8")
        try:
            toml.write_text(saved.replace("SDD-SOURCE-01 = 522", "SDD-SOURCE-01 = 522\nSDD-PLAN-02 = 522"), encoding="utf-8")
            self.assertFails(r"evidence.package_from_prg names SDD-PLAN-02, which is not in evidence.packages")
            toml.write_text(saved.replace("SDD-SOURCE-01 = 522", "SDD-SOURCE-01 = 0"), encoding="utf-8")
            self.assertFails(r"evidence.package_from_prg values must be positive row numbers")
        finally:
            toml.write_text(saved, encoding="utf-8")

    # review on PR #265, finding 3: configurations that would switch enforcement off without a message
    def test_configuration_that_silently_disables_enforcement_fails(self):
        toml = self.root / "sdd/sdd.toml"; saved = toml.read_text(encoding="utf-8")
        try:
            for edit, needle in (
                (("SDD-GUI-01 = 522", "SDD-GUI-01 = 999999"), r"evidence.package_from_prg.SDD-GUI-01 = 999999 lies past the last progress row"),
                (('"SDD-GUI-01", "SDD-GUI-02"', '"SDD-GUI-1", "SDD-GUI-02"'), r"evidence.packages names SDD-GUI-1, which no work-package heading"),
                (('tasks = ["T-PLAN03-06", "T-PLAN03-08"', 'tasks = ["T-PLAN03-6", "T-PLAN03-08"'), r"evidence.tasks names T-PLAN03-6, which is not a task"),
                (("tasks_from_prg = 1486", "tasks_from_prg = 999999"), r"evidence.tasks_from_prg = 999999 lies past the last progress row")):
                self.assertIn(edit[0], saved)
                toml.write_text(saved.replace(*edit), encoding="utf-8")
                self.assertFails(needle)
        finally:
            toml.write_text(saved, encoding="utf-8")

    # REC-AUDIT-004 F-066: an enforcement cut-over past the last row would switch the ledger checks off with a green check
    def test_an_enforcement_cut_over_past_the_last_row_fails(self):
        toml = self.root / "sdd/sdd.toml"; saved = toml.read_text(encoding="utf-8")
        try:
            for old, key, table in (("from_prg = 178 ", "from_prg", "progress"), ("from_dec = 66 ", "from_dec", "decision"),
                                    ("main_push_from_prg = 184 ", "main_push_from_prg", "progress"),
                                    ("quoted_time_from_prg = 474 ", "quoted_time_from_prg", "progress"),
                                    ("quoted_time_from_dec = 76 ", "quoted_time_from_dec", "decision"),
                                    ("checks_from_prg = 753 ", "checks_from_prg", "progress"),
                                    ("staging_report_from_prg = 753 ", "staging_report_from_prg", "progress")):
                self.assertEqual(saved.count("\n" + old), 1, old)
                toml.write_text(saved.replace("\n" + old, "\n" + old.split("=")[0] + "= 100000 "), encoding="utf-8")
                self.assertFails(rf"configuration: enforcement.{key} = 100000 lies past the last {table} row .*so nothing is enforced")
            # files_at_commit_from_prg may run ahead of the ledger by at most 50 rows, with a warning (audit4-F013)
            self.assertEqual(saved.count("\nfiles_at_commit_from_prg = "), 1)
            last = self.next_id("PRG") - 1
            for v, needle in ((100000, r"FAIL — configuration: enforcement.files_at_commit_from_prg = 100000 lies more than 50 rows past"),
                              (last + 51, rf"WARNING: enforcement.files_at_commit_from_prg = {last + 51}: completions are checked")):
                toml.write_text(re.sub(r"\nfiles_at_commit_from_prg = \d+", f"\nfiles_at_commit_from_prg = {v}", saved), encoding="utf-8")
                code, out = run(self.root)
                self.assertRegex(out, needle); self.assertEqual(code, 1 if v == 100000 else 0, out[-3000:])
        finally:
            toml.write_text(saved, encoding="utf-8")

    # REC-AUDIT-004 F-016: the standing register calls an item "open" that the ledger has resolved. A warning while the
    # register's last change-log row is older than enforcement.standing_open_from, a failure from that date on
    def stale_open_item(self):
        self.prg("Fixture opens fx-stale", "in progress", "Claude (implementer)", "pending:fx-stale owner tester due now")
        closer = self.prg("Fixture closes fx-stale", "reported complete", "Claude (implementer)", "resolves:fx-stale")
        return closer

    def set_standing_open_from(self, date):
        # pin the F-016 cut-over in the fixture, so a test never depends on the date of the real register's last row
        cfg = self.root / "sdd/sdd.toml"
        cfg.write_text(re.sub(r'standing_open_from = "[^"]*"', f'standing_open_from = "{date}"', cfg.read_text(encoding="utf-8")), encoding="utf-8")

    def append_standing(self, text):   # the end of the register: its change log
        with open(self.root / "sdd/records/standing.md", "a", encoding="utf-8") as f: f.write(text)

    def in_section(self, text, before="\n## 6."):   # a line in sections 1-7 (section 5 by default)
        p = self.root / "sdd/records/standing.md"; st = p.read_text(encoding="utf-8"); at = st.index(before)
        p.write_text(st[:at].rstrip("\n") + "\n" + text + st[at:], encoding="utf-8")

    SOON = (datetime.date.today() + datetime.timedelta(days=10)).isoformat()   # a cut-over ahead, within the bound

    def test_standing_open_mention_of_a_resolved_item_warns_before_the_cut_over(self):
        self.set_standing_open_from(self.SOON)
        closer = self.stale_open_item()
        self.in_section("- fixture rule - DEC-001 (open: fx-stale, fx-other)\n")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertRegex(out, rf"WARNING: sdd/records/standing.md calls fx-stale open \(line \d+\), but {closer} resolved it")
        self.assertNotRegex(out, r"calls fx-other open")   # an id the ledger never opened is not judged here

    def test_standing_open_mention_of_a_resolved_item_fails_from_the_cut_over(self):
        closer = self.stale_open_item()
        self.in_section("- fixture rule - DEC-001 (open: `fx-stale`)\n")
        self.append_standing("| 2099-01-01 | fixture change | Tester |\n")
        self.assertFails(rf"sdd/records/standing.md calls fx-stale open \(line \d+\), but {closer} resolved it")

    # review 6130228167 lows: the rule reads sections 1-7 only (the change log and section 8 are history), its date is
    # the change log's latest, and a cut-over set far ahead fails like the other F-066 bounds
    def test_history_that_calls_a_resolved_item_open_is_not_judged(self):
        self.stale_open_item()
        self.in_section("- fixture history (open: fx-stale)\n", before="\n## Change log")   # section 8
        self.append_standing("| 2099-01-01 | fixture: fx-stale was open: fx-stale | Tester |\n")
        code, out = run(self.root)
        self.assertNotIn("calls fx-stale open", out)

    def test_an_old_dated_change_log_row_keeps_the_rule_failing(self):
        closer = self.stale_open_item()
        self.in_section("- fixture rule - DEC-001 (open: fx-stale)\n")
        self.append_standing("| 2099-01-01 | fixture change | Tester |\n| 2000-01-01 | fixture back-dated row | Tester |\n")
        self.assertFails(rf"FAIL — sdd/records/standing.md calls fx-stale open \(line \d+\), but {closer} resolved it")

    def test_a_standing_cut_over_far_ahead_fails(self):
        self.set_standing_open_from("2999-01-01")
        self.assertFails(r"configuration: enforcement.standing_open_from = '2999-01-01' lies more than 30 days past today")

    def test_standing_open_decisions_table_row_of_a_resolved_item_fails_from_the_cut_over(self):
        closer = self.stale_open_item()
        p = self.root / "sdd/records/standing.md"; st = p.read_text(encoding="utf-8")
        at = st.index("\n## 7.")
        p.write_text(st[:at].rstrip("\n") + "\n| P99-1, fx-stale | Fixture decision | PRG-001 |\n" + st[at:]
                     + "| 2099-01-01 | fixture change | Tester |\n", encoding="utf-8")
        self.assertFails(rf"sdd/records/standing.md calls fx-stale open \(line \d+\), but {closer} resolved it")

    def test_standing_open_mention_of_a_reopened_item_passes(self):
        self.stale_open_item()
        self.prg("Fixture re-opens fx-stale", "in progress", "Claude (implementer)", "pending:fx-stale owner tester due now")
        self.in_section("- fixture rule - DEC-001 (open: fx-stale)\n")
        self.append_standing("| 2099-01-01 | fixture change | Tester |\n")
        code, out = run(self.root)
        self.assertNotIn("calls fx-stale open", out)

    # REC-AUDIT-002 F-04, REC-AUDIT-004 F-013: from enforcement.files_at_commit_from_prg on, each files: path of a
    # completion must be in the commit its binding row names (or changed by it), not merely somewhere in history
    def plumb(self, *a, inp=None):   # git plumbing on a side index, the working tree untouched
        who = {"GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@x", "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@x",
               "GIT_INDEX_FILE": str(self.tmp / "fx-index")}
        return subprocess.run(["git", *a], cwd=self.root, capture_output=True, text=True, check=True, input=inp,
                              env={**os.environ, **who}).stdout.strip()

    def side_commits(self):
        """Commits A (adds sdd/fx-ghost.md), B (removes it) and C (adds sdd/fx-other.md) on a side ref, the working
        tree untouched: the ghost exists in history but not in C, and C does not touch it."""
        g = self.plumb
        def commit(parent, drop=(), add=()):
            g("read-tree", parent)
            for path in drop: g("update-index", "--force-remove", path)
            for path in add: g("update-index", "--add", "--cacheinfo", f"100644,{g('hash-object', '-w', '--stdin', inp=path)},{path}")
            return g("commit-tree", g("write-tree"), "-p", parent, "-m", "fixture")
        a = commit(self.head, add=["sdd/fx-ghost.md"]); b = commit(a, drop=["sdd/fx-ghost.md"]); c = commit(b, add=["sdd/fx-other.md"])
        g("update-ref", "refs/heads/fx-side", c)
        self.addCleanup(g, "update-ref", "-d", "refs/heads/fx-side")
        return a, b, c

    def bound_completion(self, files, commit):
        toml = self.root / "sdd/sdd.toml"; saved = toml.read_text(encoding="utf-8")
        self.addCleanup(toml.write_text, saved, encoding="utf-8")
        self.assertEqual(saved.count("\nfiles_at_commit_from_prg = "), 1)
        toml.write_text(re.sub(r"\nfiles_at_commit_from_prg = \d+", f"\nfiles_at_commit_from_prg = {self.next_id('PRG')}", saved), encoding="utf-8")
        self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-s owner tester due now")
        self.prg("task:T-PLAN02-07 — fixture", "reported complete", "Claude (implementer)", f"files: {files}. deviations: none. docs: none")
        self.prg("Binding — fixture", "reported complete", "Claude (implementer)", f"commit:{commit} for:T-PLAN02-07 checks:status 1 file / 1 test passed")
        self.prg("session:end — fixture", "reported complete", "Claude (implementer)", "resolves:fx-s next: none")

    def test_a_files_path_absent_from_the_bound_commit_fails(self):
        a, b, c = self.side_commits()
        self.bound_completion("sdd/fx-ghost.md, sdd/fx-other.md", c)
        self.assertFails(rf"task:T-PLAN02-07 names files that its bound commit {c[:8]} does not hold or change: sdd/fx-ghost.md(?!,)")

    def test_a_files_path_in_or_changed_by_the_bound_commit_passes(self):
        a, b, c = self.side_commits()
        for files, commit in (("sdd/fx-other.md, sdd/records", c), ("sdd/fx-ghost.md", b), ("sdd/fx-ghost.md", a)):
            with self.subTest(files=files, commit=commit[:8]):
                self.bound_completion(files, commit)
                code, out = run(self.root)
                self.assertEqual(code, 0, out[-3000:])
            self.tearDown()   # the records as they were, for the next case

    # REC-AUDIT-004 F-106: status.py reads a row with an unescaped pipe through the shared parser and says so
    def test_an_unescaped_pipe_is_joined_into_the_last_cell_with_a_warning(self):
        i = self.prg("Fixture row", "reported complete", "Claude (implementer)", "a | b")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertRegex(out, rf"WARNING: sdd/records/progress.md:\d+ {i} has 7 cells, expected 6 .*surplus joined into the last cell")

    # T-EVID01-04 (REC-AUDIT-002 F-06 "T-BOOT-05 done"): the Gate 2 verdict line of the record format parses as a Gate 2
    # verdict in a fixture ledger, while the real ledger reports none and the dry-run annex carries no gate token
    def gate2_row(self, n, t):
        fmt = (self.root / "sdd/records/gate2-record-and-review.md").read_text(encoding="utf-8")
        row = next(l for l in fmt.splitlines() if l.startswith("| DEC-nnn |"))
        row = row.replace("DEC-nnn", f"DEC-{n:03d}").replace("<YYYY-MM-DD HH:MM +07>", t)
        for placeholder, value in (("<ACCEPTED\\|REJECTED>", "ACCEPTED"), ("<accept\\|reject>", "accept"),
                                   ("<delivered commit, 40-hex>", self.head), ("<64-hex>", "d" * 64), ("<SDD-XXX-nn,…>", "SDD-GOD-01")):
            self.assertIn(placeholder, row); row = row.replace(placeholder, value)
        import sdd_config   # the verdict is signed by the designated approver the fixture's sdd.toml names (roles.approver)
        row = row.replace("<approver>", sdd_config.load(self.root / "sdd/sdd.toml")[0]["roles"]["approver"])
        return re.sub(r"<[^<>]*>", "x", row)

    def test_gate2_verdict_line_of_the_record_format_parses(self):
        self.set_standing_open_from(self.SOON)   # the fixture resolves spec debt the real register still names (F-016 is tested above)
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-s owner tester due now", t="2099-01-01 10:00 +07")
        # a verdict needs spec debt 0: the fixture's revision states whatever the real ledger still has open
        text = (self.root / "sdd/records/progress.md").read_text(encoding="utf-8") + (self.root / "sdd/records/decisions.md").read_text(encoding="utf-8")
        debt = sorted(set(re.findall(r"pending:(spec-debt-[\w-]+)", text)) - set(re.findall(r"resolves:(spec-debt-[\w-]+)", text)))
        if debt: self.prg("Fixture revision states open spec debt", "reported complete", "Claude (analyst)", " ".join(f"resolves:{d}" for d in debt), t="2099-01-01 10:01 +07")
        n = self.next_id("DEC")
        real = len(re.findall(r"gate:2\s+verdict:", (self.root / "sdd/records/decisions.md").read_text(encoding="utf-8")))
        with open(self.root / "sdd/records/decisions.md", "a", encoding="utf-8") as f: f.write(self.gate2_row(n, "2099-01-01 10:05 +07") + "\n")
        with open(self.root / "sdd/records/standing.md", "a", encoding="utf-8") as f: f.write(f"\n- fixture DEC-{n:03d}\n")
        self.prg("session:end — fixture", "reported complete", "Claude (analyst)", "resolves:fx-s next: none", t="2099-01-01 10:06 +07")
        saved = {p: (self.root / p).read_text(encoding="utf-8") for p in ("AGENTS.md", "app/README.md")}   # README.md: tearDown
        try:
            # the analyst regenerates the status blocks with the verdict, as for any new gate row
            subprocess.run([sys.executable, str(TOOL.parent / "sdd_docs.py"), "--write"], env={**os.environ, "SDD_ROOT": str(self.root)}, check=True, capture_output=True)
            code, out = run(self.root)
        finally:
            for p, t in saved.items(): (self.root / p).write_text(t, encoding="utf-8")
        self.assertEqual(code, 0, out[-3000:])
        self.assertIn(f"DEC-{n:03d} Gate 2 accept → {self.head[:8]}", out)
        self.assertIn(f"Gate 2 verdicts: {real + 1};", out)   # the fixture's, after the real ledger's own
        self.assertNotIn(f"DEC-{n:03d} has", out)   # the template's alternatives are escaped: the row has exactly 5 cells

    def test_real_ledger_reports_the_first_gate2_verdict_and_the_dry_run_has_no_gate_token(self):
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        # the count is the ledger's real verdicts (DEC-207 first, DEC-231 second); the dry run's rehearsed one never counts
        real = len(re.findall(r"gate:2\s+verdict:", (self.root / "sdd/records/decisions.md").read_text(encoding="utf-8")))
        self.assertIn(f"Gate 2 verdicts: {real};", out); self.assertIn("DEC-207 Gate 2 accept → 3a378eed", out)
        self.assertIn("DEC-231 Gate 2 accept → fc74ddd0", out)
        dry = (self.root / "sdd/records/gate2-dry-run.md").read_text(encoding="utf-8")
        self.assertIn("DRY RUN", dry.splitlines()[2])
        self.assertNotRegex(dry, r"gate:[12]|verdict:|GATE [12] —")

    def test_stale_generated_block_fails(self):
        p = self.root / "README.md"
        p.write_text(p.read_text(encoding="utf-8").replace("- Constitution: CONST-SDD-001", "- Constitution: STALE"), encoding="utf-8")
        self.assertFails(r"README.md: generated status block is stale")

    def test_only_the_exact_verdict_words_approve(self):   # REC-AUDIT-005 class 5: status.py and sdd_docs.py, one rule
        docs = lambda: subprocess.run([sys.executable, str(TOOL.parent / "sdd_docs.py")], env={**os.environ, "SDD_ROOT": str(self.root)},
                                      capture_output=True, text=True, timeout=60).stdout
        before = re.search(r"- Governing approved subject: .*", docs()).group(0)
        self.dec(f"**Fixture gate.** gate:1 verdict:approval subject:{'d' * 40} scope:SDD-ZZPEND-01")
        code, out = run(self.root)
        self.assertNotIn("SDD-ZZPEND-01 (", out)    # "approval" only starts like approve: it authorizes no scope
        self.assertIn(before, docs())               # the governing subject stays the last real approval
        for word in ("approve", "approved"):        # the control: both exact words authorize and govern
            with self.subTest(word=word):
                d = self.dec(f"**Fixture gate.** gate:1 verdict:{word} subject:{'e' * 40} scope:SDD-ZZ{word.upper()}-01")
                code, out = run(self.root)
                self.assertIn(f"SDD-ZZ{word.upper()}-01 ({d})", out)
                self.assertIn(f"- Governing approved subject: `eeeeeeee` ({d})", docs())

    def test_every_scope_token_after_the_subject_authorizes(self):   # status-multi-scope: status.py and sdd_docs.py, one rule
        d = self.dec(f"**Fixture gate.** gate:1 verdict:approve subject:{'e' * 40} scope:SDD-ZZA-01, scope:SDD-ZZH-01")
        d = self.dec(f"**Fixture gate.** gate:1 verdict:approve subject:{'e' * 40} scope:SDD-ZZA-01 scope:SDD-ZZB-01,SDD-ZZC-01, text. "
                     "This row does not approve scope:SDD-ZZH-01.")
        self.dec(f"**Fixture gate.** gate:1 verdict:reject subject:{'d' * 40} scope:SDD-ZZD-01 scope:SDD-ZZE-01")
        self.dec(f"**Fixture gate.** gate:2 verdict:accept subject:{'d' * 40} scope:SDD-ZZF-01 scope:SDD-ZZG-01")
        code, out = run(self.root); line = re.search(r"  authorized work packages: .*", out).group(0)
        for k in "BC": self.assertIn(f"SDD-ZZ{k}-01 ({d})", line)
        self.assertIn("SDD-ZZA-01 (", line); self.assertNotIn("packages:  (", line)
        for k in "DEFG": self.assertNotIn(f"SDD-ZZ{k}-01", line)   # a reject or a Gate 2 verdict authorizes no package
        self.assertNotIn(f"SDD-ZZH-01 ({d})", line)                # the text after the tokens authorizes no package
        docs = subprocess.run([sys.executable, str(TOOL.parent / "sdd_docs.py")], env={**os.environ, "SDD_ROOT": str(self.root)},
                              capture_output=True, text=True, timeout=60).stdout
        self.assertIn(f"{d} approve `eeeeeeee` (scope SDD-ZZA-01, SDD-ZZB-01, SDD-ZZC-01)", docs)

    def test_generated_block_governs_by_the_last_approved_gate_1_row(self):   # REC-AUDIT-005 tools-ci-1#9, as status.py
        docs = lambda: subprocess.run([sys.executable, str(TOOL.parent / "sdd_docs.py")], env={**os.environ, "SDD_ROOT": str(self.root)},
                                      capture_output=True, text=True, timeout=60).stdout
        before = re.search(r"- Governing approved subject: .*", docs()).group(0)
        d = self.dec(f"**Fixture gate.** gate:1 verdict:reject subject:{'d' * 40}")
        out = docs()
        self.assertIn(f"{d} reject `dddddddd`", out)   # the verdicts line lists the reject
        self.assertIn(before, out)                     # the governing subject stays the last approval

    # DEC-155 (records diet): the archive, one row per session, the session lock and the row length. Each new
    # [enforcement] key is written into the copy's sdd/sdd.toml by the test; without them nothing changes (test_00)
    def set_enforcement(self, **kv):
        cfg = self.root / "sdd/sdd.toml"; text = cfg.read_text(encoding="utf-8")
        self.assertEqual(text.count("\n[enforcement]\n"), 1)
        for k in kv: text = re.sub(rf"(?m)^{k}\s*=.*\n", "", text)   # a key the file sets already is replaced, not repeated (review round 2, M-b)
        cfg.write_text(text.replace("\n[enforcement]\n", "\n[enforcement]\n" + "".join(f"{k} = {v}\n" for k, v in kv.items())), encoding="utf-8")

    def shortcut_marks(self, text, attributes="", **kv):
        """(exit code, output) of status.py --check on the copy with a tracked file marks.txt that holds `text` (text or
        bytes). `attributes` is the text of a .gitattributes file beside it."""
        f = self.root / "docs/marks.txt"; f.write_bytes(text if isinstance(text, bytes) else text.encode("utf-8"))
        a = self.root / "docs/.gitattributes"; self.assertFalse(a.exists())
        try:
            if attributes: a.write_text(attributes, encoding="utf-8")
            subprocess.run(["git", "add", "-N", "docs/marks.txt"], cwd=self.root, check=True)
            self.set_enforcement(**{"shortcut_paths": '["docs/marks.txt"]', **kv})
            return run(self.root)
        finally:
            subprocess.run(["git", "rm", "-q", "--cached", "docs/marks.txt"], cwd=self.root, check=True); f.unlink(); a.unlink(missing_ok=True)

    MARK_ = "short" + "cut:"   # in two parts, so that this file holds no mark of its own

    def test_shortcut_marks_with_a_condition_are_listed_in_each_comment_style(self):
        said = f"{self.MARK_} one zone; upgrade when a second zone is used"
        lines = [f"# {said}", f"x = 1   # {said}", f"// {said}", f"/* {said} */", f"  {{/* {said} */}}", f" * {said} */", f"<!-- {said} -->", f"-- {said}",
                 f"Prose that names `{self.MARK_} <limit>` is no mark.", f"a {self.MARK_} b", f"{self.MARK_} at the start of a line with no comment"]
        code, out = self.shortcut_marks("\n".join(lines) + "\n")
        self.assertEqual(code, 0, out[-3000:])
        for n in range(1, 9):   # the end of the comment is no part of the condition
            self.assertRegex(out, rf"(?m)^  docs/marks\.txt:{n}: one zone; upgrade when a second zone is used$")
        self.assertIn("8 mark(s), 0 without a limit or a condition", out)

    def test_a_shortcut_mark_with_no_limit_or_no_condition_fails(self):
        bad = ["one zone", "one zone; use a setting later", "one zone; upgrade when", "one zone; upgrade when */", "; upgrade when a second zone is used", ""]
        code, out = self.shortcut_marks("".join(f"/* {self.MARK_} {b}\n" for b in bad) + f"// {self.MARK_} one zone; upgrade when used\n")
        self.assertEqual(code, 1, out[-3000:])
        for n in range(1, len(bad) + 1): self.assertIn(f"FAIL: docs/marks.txt:{n}: a shortcut mark gives its limit", out)
        self.assertNotIn(f"FAIL: docs/marks.txt:{len(bad) + 1}:", out)
        self.assertIn(f"{len(bad) + 1} mark(s), {len(bad)} without a limit or a condition", out)

    def test_an_attribute_does_not_hide_a_shortcut_mark(self):   # review 4 of D1, L-1
        for attribute in ("binary", "-diff"):
            with self.subTest(attribute):
                code, out = self.shortcut_marks(f"# {self.MARK_} one zone\n", attributes=f"*.txt {attribute}\n")
                self.assertEqual(code, 1, out[-3000:]); self.assertIn("FAIL: docs/marks.txt:1: a shortcut mark gives its limit", out)
        # a real binary file with a mark: listed too, and each character that a terminal cannot show is replaced
        mark = f"# {self.MARK_} one zone; upgrade when used".encode()
        code, out = self.shortcut_marks(b"\x89PNG\r\n\x1a\n\x00\xff\x00" + mark + b"\x00\x1b[31m\xfe\x07\n\x00\x01")
        self.assertEqual(code, 0, out[-3000:]); self.assertIn("1 mark(s), 0 without a limit or a condition", out)
        line = next(l for l in out.split("\n") if l.startswith("  docs/marks.txt:3: "))
        self.assertTrue(line.startswith("  docs/marks.txt:3: one zone; upgrade when used")); self.assertTrue(line.isprintable(), ascii(line))

    def test_each_space_and_a_long_run_of_spaces_in_a_shortcut_mark(self):   # review 5 of D1, L-1 and L-2
        gap, bad = " " * 100_000, f"{self.MARK_} one zone"
        lines = [f"# {bad}", f"#\u00a0{bad}", f"//\u3000{bad}", f"\u00a0* {bad}", f"#{gap}{bad}", f"# {bad}{gap}x", f"/* {bad};{gap}upgrade when{gap}x{gap}*/{gap}"]
        code, out = self.shortcut_marks("\n".join(lines) + "\n")   # run() stops after 300 s
        self.assertEqual(code, 1, out[-3000:])
        for n in range(1, 7): self.assertIn(f"FAIL: docs/marks.txt:{n}: a shortcut mark gives its limit", out)
        self.assertIn("7 mark(s), 6 without a limit or a condition", out)

    def test_a_shortcut_mark_in_a_documentation_comment(self):   # a pilot run of the agent rules
        openers = ["/**", "/*!", "//!", "///", "#:", "#!", "--!", "<!--!"]
        ends = {"/*": " */", "<!": " -->"}
        code, out = self.shortcut_marks("".join(f"{o} {self.MARK_} one zone{ends.get(o[:2], '')}\n" for o in openers))
        self.assertEqual(code, 1, out[-3000:])
        for n in range(1, len(openers) + 1): self.assertIn(f"FAIL: docs/marks.txt:{n}: a shortcut mark gives its limit", out)
        code, out = self.shortcut_marks("".join(f"{o}{self.MARK_} one zone; upgrade when used{ends.get(o[:2], '')}\n" for o in openers))
        self.assertEqual(code, 0, out[-3000:]); self.assertIn(f"  {len(openers)} mark(s), 0 without a limit or a condition", out)

    def test_the_text_after_the_end_of_a_comment_is_no_part_of_a_shortcut_mark(self):   # a pilot run of the agent rules
        after = 'x = "; upgrade when b"'
        bad = [f"/* {self.MARK_} a */ {after}", f"/** {self.MARK_} a */ {after}", f" * {self.MARK_} a */ {after}", f"{{/* {self.MARK_} a */}} {after}",
               f"/* // {self.MARK_} a */ {after}", f"<!-- {self.MARK_} a --> {after}", f"/* {self.MARK_} a; upgrade when */ b",
               f"<p>Don't</p> {{/* don't # {self.MARK_} a */}} \"; upgrade when b\""]   # two apostrophes in prose are no quoted text
        code, out = self.shortcut_marks("\n".join(bad) + "\n")
        self.assertEqual(code, 1, out[-3000:])
        for n in range(1, len(bad) + 1): self.assertIn(f"FAIL: docs/marks.txt:{n}: a shortcut mark gives its limit", out)
        good = [f"/* {self.MARK_} a; upgrade when b */ {after}", f"/* c */ x()  // {self.MARK_} reads app/**/x; upgrade when b",
                f" */ x()  // {self.MARK_} reads app/**/x; upgrade when b",
                f"# {self.MARK_} reads app/**/x --> y; upgrade when b",   # a line comment goes to the end of the line
                f'x = glob("app/*")  # {self.MARK_} reads app/*/x; upgrade when b', f"x = '<!--'  // {self.MARK_} a --> b; upgrade when c",   # a quoted text opens no comment
                f"/* don't */ f('a')  // {self.MARK_} reads app/*/x; upgrade when b"]
        code, out = self.shortcut_marks("\n".join(good) + "\n")
        self.assertEqual(code, 0, out[-3000:]); self.assertIn("  7 mark(s), 0 without a limit or a condition", out)

    def test_shortcut_marks_off_an_excluded_path_and_a_bad_pathspec(self):
        bad = f"# {self.MARK_} one zone\n"
        code, out = self.shortcut_marks(bad, shortcut_paths="[]")
        self.assertEqual(code, 0, out[-3000:]); self.assertNotIn("== Shortcut marks ==", out)
        code, out = self.shortcut_marks(bad, shortcut_paths='["docs", ":(exclude)docs/marks.txt", ":(exclude)docs/visual/cyberos-sdd.html"]')
        self.assertEqual(code, 0, out[-3000:]); self.assertIn("0 mark(s), 0 without a limit or a condition", out)
        code, out = self.shortcut_marks(bad, shortcut_paths='[":(nosuch)docs"]')   # never read as "no mark"
        self.assertEqual(code, 1, out[-3000:]); self.assertIn("the shortcut marks cannot be listed", out)

    def archive_records(self, progress=True, standing=False):
        """Move records into sdd/records/archive with records_archive.py, as DEC-155 (a) and (d) do: the progress rows of
        the live log's first month verbatim plus a carry row, and the register's change log, each file's SHA-256 in
        MANIFEST.md; the clock is the first of the month after the last row's. Returns the progress archive file."""
        sys.path.insert(0, str(TOOL.parent)); import records_archive
        months = re.findall(r"^\| PRG-\d+ \| (\d{4})-(\d\d)", (self.root / "sdd/records/progress.md").read_text(encoding="utf-8"), re.M)
        month, (y, m) = "-".join(months[0]), map(int, months[-1])
        now = datetime.datetime(y + m // 12, m % 12 + 1, 1, 9, 0, tzinfo=datetime.timezone(datetime.timedelta(hours=7)))
        arch, st = self.root / "sdd/records/archive", self.root / "sdd/records/standing.md"
        for f in sorted(arch.glob("standing-changelog-*.md")) if standing else []:
            # the real register's change log is archived already (cf214bb2): the copy gets it back, its archive file and
            # MANIFEST.md row dropped, so the move below really runs (review 6236401287 low 1)
            pointer = f"Archived to sdd/records/archive/{f.name} (DEC-155); later changes are in git history."
            text = st.read_text(encoding="utf-8"); self.assertIn(pointer, text)
            st.write_text(text.replace(pointer, "\n".join(f.read_text(encoding="utf-8").split("\n")[4:-1])), encoding="utf-8")
            man = arch / "MANIFEST.md"
            man.write_text("".join(l for l in man.read_text(encoding="utf-8").splitlines(True) if not l.startswith(f"| {f.name} |")), encoding="utf-8")
            f.unlink()
        for argv in ([["progress", "--month", month, "--actor", "Claude (implementer)"]] if progress else []) + ([["standing-changelog", "--month", month]] if standing else []):
            with contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(out):
                code = records_archive.main(argv, root=self.root, now=now)
            self.assertEqual(code, 0, out.getvalue())
        return self.root / f"sdd/records/archive/progress-{month}.md"

    def section(self, out, name):
        return out.split(f"\n== {name}", 1)[1].split("\n== ", 1)[0]

    def test_archived_rows_count_for_every_check(self):   # DEC-155 (a)
        code0, out0 = run(self.root)
        self.archive_records(standing=True)
        code, out = run(self.root)   # the generated blocks stay current: sdd_docs.py reads the archive too
        self.assertEqual((code0, code), (0, 0), out[-3000:])
        # counted on disk, not from MANIFEST.md, which status.py counts too (#403 review L1)
        files = sum(1 for f in (self.root / "sdd/records/archive").glob("*.md") if f.name != "MANIFEST.md")
        self.assertRegex(out, rf"Records archive \(sdd/records/archive/MANIFEST.md\): {files} file\(s\), \d+ archived progress rows, SHA-256 OK")
        # a run can cross an item's day boundary between the two: Open items and Metrics both print ages
        ageless = lambda s: re.sub(r"(median age|oldest) \d+ d", r"\1", re.sub(r"\bopen +\d+d\b", "open", s))
        for name in ("Open items", "Task board", "Untracked caveats", "Metrics", "Check summary"):
            self.assertEqual(ageless(self.section(out, name)), ageless(self.section(out0, name)), name)
        self.assertNotIn("id sequence has gaps", out)
        self.assertRegex(out, r"last register change: \d{4}-\d\d-\d\d")
        # id continuity: an id the archive holds is a duplicate in the live log
        with open(self.root / "sdd/records/progress.md", "a", encoding="utf-8") as f:
            f.write("| PRG-005 | 2099-01-01 10:00 +07 | Fixture reuses an archived id | reported complete | Claude | notes |\n")
        self.assertFails(r"duplicate PRG ids .*'PRG-005'")

    def test_sdd_docs_reads_an_archived_main_schema_row(self):   # DEC-155 (a): the archive precedes progress.md here too
        self.archive_records()
        self.assertNotIn("main-schema:", (self.root / "sdd/records/progress.md").read_text(encoding="utf-8"))
        r = subprocess.run([sys.executable, str(TOOL.parent / "sdd_docs.py"), "--check"], env={**os.environ, "SDD_ROOT": str(self.root)},
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)   # the same block, main schema and its row included

    def test_a_records_archive_that_does_not_match_its_manifest_fails(self):   # DEC-155 (a): custody like the baselines
        f = self.archive_records()
        with open(f, "a", encoding="utf-8") as fh: fh.write("\n")
        self.assertFails(rf"FAIL — records archive: {f.name}: SHA-256 [0-9a-f]+… does not match MANIFEST.md")
        f.unlink()
        self.assertFails(rf"FAIL — records archive: {f.name} is listed in MANIFEST.md but missing")

    # review 6236401287 M1: MANIFEST.md attests only to itself; the carry rows in the progress log pin each moved month,
    # and PRG ids increase across the archives (manifest order) and the progress log
    def rehash(self, f, text):   # an archived file rewritten with its MANIFEST.md SHA-256, as a deliberate edit would
        man = f.parent / "MANIFEST.md"; old = hashlib.sha256(f.read_bytes()).hexdigest()
        self.assertNotEqual(f.read_text(encoding="utf-8"), text)
        f.write_text(text, encoding="utf-8")
        man.write_text(man.read_text(encoding="utf-8").replace(old, hashlib.sha256(f.read_bytes()).hexdigest()), encoding="utf-8")

    def test_an_archived_row_edited_with_its_hash_rewritten_fails(self):   # M1 (a), (c)
        f = self.archive_records(); first = re.search(r"(?m)^\| (PRG-\d+) \|", f.read_text(encoding="utf-8")).group(1)
        self.rehash(f, re.sub(rf"(?m)^(\| {first} \| [^|]*\| )", r"\1edited: ", f.read_text(encoding="utf-8"), count=1))
        self.assertFails(rf"FAIL — records archive: carry row PRG-\d+ names {f.name} \({first} to PRG-\d+, SHA-256 [0-9a-f]+…\), which MANIFEST.md does not list")
        self.assertFails(rf"FAIL — records archive: MANIFEST.md lists {f.name} \({first} to PRG-\d+, SHA-256 [0-9a-f]+…\), but no carry row")

    def test_swapped_archived_rows_fail(self):   # M1 (b)
        f = self.archive_records(); lines = f.read_text(encoding="utf-8").split("\n")
        k = next(n for n, l in enumerate(lines) if l.startswith("| PRG-") and lines[n + 1].startswith("| PRG-"))
        a, b = (re.match(r"\| (PRG-\d+) ", lines[k + i]).group(1) for i in (0, 1))
        lines[k], lines[k + 1] = lines[k + 1], lines[k]
        self.rehash(f, "\n".join(lines))
        self.assertFails(rf"FAIL — records archive: PRG ids do not increase across the archives \(manifest order\) and the progress log: {a} after {b}")

    def second_month(self):   # a second archived month: the live log's next month, its rows dated after the carry row
        self.archive_records()
        # the carry row is stamped the first of the month after the live log's last row, so the fixture rows follow it in
        # that month whatever month the real records have reached (a fixed 2026-11 date broke once November had rows)
        day = re.findall(r"^\| PRG-\d+ \| (\d{4}-\d\d)", (self.root / "sdd/records/progress.md").read_text(encoding="utf-8"), re.M)[-1]
        self.prg("Fixture work", "reported complete", "Claude (implementer)", "notes", t=f"{day}-02 10:00 +07")
        self.prg(f"session:end - implementer session, started {day}-02 09:00 +07: fixture", "reported complete", "Claude (implementer)", "next: none", t=f"{day}-02 11:00 +07")
        return self.archive_records()

    def test_a_removed_or_reordered_archive_month_fails(self):   # M1 (a), (b)
        for case in ("removed", "reordered"):
            with self.subTest(case):
                try:
                    f = self.second_month(); man = f.parent / "MANIFEST.md"; text = man.read_text(encoding="utf-8")
                    self.assertEqual(run(self.root)[0], 0)   # the control: two moved months verify
                    if case == "removed":
                        f.unlink(); man.write_text(re.sub(rf"(?m)^\| {f.name} \|.*\n", "", text), encoding="utf-8")
                        self.assertFails(rf"FAIL — records archive: carry row PRG-\d+ names {f.name} .*which MANIFEST.md does not list")
                    else:
                        a, b = (re.search(rf"(?m)^\| progress-2026-{m}\.md \|.*\n", text).group(0) for m in ("10", "11"))
                        man.write_text(text.replace(a, "\0").replace(b, a).replace("\0", b), encoding="utf-8")
                        self.assertFails(r"FAIL — records archive: PRG ids do not increase .*: PRG-001 after PRG-\d+")
                finally:
                    self.tearDown()

    def test_an_archived_standing_change_log_keeps_the_register_checks(self):   # DEC-155 (d)
        closer = self.stale_open_item()
        self.in_section("- fixture rule - DEC-001 (open: fx-stale)\n")
        self.append_standing("| 2099-01-01 | fixture change | Tester |\n")
        self.archive_records(progress=False, standing=True)
        self.assertFails(rf"sdd/records/standing.md calls fx-stale open \(line \d+\), but {closer} resolved it")
        code, out = run(self.root)
        self.assertIn("last register change: 2099-01-01", out)

    def one_row(self, kind, started, t, actor=None, rest=": fixture"):
        return self.prg(f"session:end - {kind} session, started {started}{rest}", "reported complete", actor or f"Claude ({kind})", "next: none", t=t)

    def test_a_session_start_from_the_one_row_cut_over_fails(self):   # DEC-155 (b)
        n = self.next_id("PRG"); self.set_enforcement(session_row_from_prg=n)
        s = self.prg("session:start - implementer session, fixture", "in progress", "Claude (implementer)", "notes", t="2099-01-01 09:00 +07")
        self.assertFails(rf"{s} is a session:start row: one row per session from PRG-{n:03d}, written at its end \(DEC-155\)")
        code, out = run(self.root)
        self.assertNotRegex(out, rf"session {s} started .* POSSIBLY LIVE")   # rows after the cut-over no longer read as live

    def test_a_one_row_session_without_its_start_fails(self):   # DEC-155 (b)
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        e = self.prg("session:end - implementer session: fixture", "reported complete", "Claude (implementer)", "next: none", t="2099-01-01 10:00 +07")
        self.assertFails(rf"{e} is a session:end row without `<kind> session, started YYYY-MM-DD HH:MM \+ZZ`")

    def test_overlapping_one_row_sessions_are_reported_as_parallel(self):   # DEC-155 (b), DEC-104: parallel sessions on separate branches
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        a = self.one_row("implementer", "2099-01-01 09:00 +07", "2099-01-01 10:00 +07")
        b = self.one_row("implementer", "2099-01-01 09:30 +07", "2099-01-01 11:00 +07")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-2000:])
        self.assertRegex(out, rf"WARNING: {b} started 2099-01-01 09:30, before the previous session row {a} \(2099-01-01 10:00\): parallel sessions")
        c = self.one_row("implementer", "2099-01-01 12:30 +07", "2099-01-01 12:00 +07")
        self.assertFails(rf"{c} started 2099-01-01 12:30, after its own time 2099-01-01 12:00")

    def git_checkout_saved(self):
        """The fixture's checkout as git can restore it: the branch, or the commit when detached (CI; #325 review L-3)."""
        g = lambda *a: subprocess.run(["git", *a], cwd=self.root, capture_output=True, text=True, check=True).stdout.strip()
        ref = g("rev-parse", "--abbrev-ref", "HEAD")
        return g, (["--detach", g("rev-parse", "HEAD")] if ref == "HEAD" else [ref])

    def own_commit(self, g):   # a branch carries work only once it has a commit of its own
        g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "--no-verify", "-m", "fixture work")

    def test_a_session_ending_off_the_working_branch_names_its_branch_or_pull_request(self):   # hand-over rule (DEC-167)
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        g, before = self.git_checkout_saved()
        start = g("rev-parse", "HEAD")
        was = subprocess.run(["git", "rev-parse", "-q", "--verify", "refs/remotes/origin/impl/first-wave"], cwd=self.root, capture_output=True, text=True).stdout.strip()
        g("checkout", "-q", "-B", "feat/handover-fixture")
        commit_log = lambda: g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "rows", "--only", "sdd/records/progress.md")
        try:
            # a row inherited from the working branch was written for other work: not this branch's hand-over (#325 L-1)
            inherited = self.one_row("implementer", "2099-01-01 09:00 +07", "2099-01-01 10:00 +07")
            commit_log(); g("update-ref", "refs/remotes/origin/impl/first-wave", "HEAD")
            code, out = run(self.root)
            self.assertNotIn(f"{inherited} ends a session on branch", out)
            # a row this branch adds is checked, committed or not, whatever its commit date (#327 M-1; a rebase is not exercised, N-2)
            silent = self.one_row("implementer", "2099-01-01 11:00 +07", "2099-01-01 12:00 +07")
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-2000:])
            self.assertIn(f"WARNING: {silent} ends a session on branch feat/handover-fixture, but its next: names neither that branch nor a pull request", out)
            commit_log(); code, out = run(self.root)   # the branch's single commit carries the row
            self.assertIn(f"WARNING: {silent} ends a session on branch feat/handover-fixture", out)
            g("config", "color.ui", "always"); code, out = run(self.root); g("config", "--unset", "color.ui")   # #327 re-review N-1
            self.assertIn(f"WARNING: {silent} ends a session on branch feat/handover-fixture", out)
            g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--amend", "--no-edit", "--date=2000-01-01T00:00:00Z")   # dates do not matter
            code, out = run(self.root)
            self.assertIn(f"WARNING: {silent} ends a session on branch feat/handover-fixture", out)
            for nxt, named in (("next: Stephen pushes feat/handover-fixture", True), ("next: review #324 first", True),
                               ("next: open PR #5", True), ("next: fix finding #2", False), ("next: push feat/handover-fixture-old", False),
                               ("next: push feat/handover", False), ("next: Stephen pushes feat/handover-fixture.", True),
                               ("next: open pr #5", True), ("next: open pull request #7", True)):
                with self.subTest(nxt):
                    row = self.prg("session:end - implementer session, started 2099-01-02 11:00 +07: fixture", "reported complete", "Claude (implementer)", nxt, t="2099-01-02 12:00 +07")
                    code, out = run(self.root)
                    (self.assertNotIn if named else self.assertIn)(f"WARNING: {row} ends a session on branch", out)
            # an id cell with extra spaces is still this branch's row (pr331-review-lows N-3)
            padded = f"PRG-{self.next_id('PRG'):03d}"
            with open(self.root / "sdd/records/progress.md", "a", encoding="utf-8") as f:
                f.write(f"| {padded}   | 2099-01-03 12:00 +07 | session:end - implementer session, started 2099-01-03 11:00 +07: fixture | "
                        "reported complete | Claude (implementer) | next: none |\n")
            code, out = run(self.root)
            self.assertIn(f"WARNING: {padded} ends a session on branch feat/handover-fixture", out)
        finally:   # a repository with no remote is not checked: test_kit's fresh project covers it
            g("reset", "-q", start)   # the fixture's own commits go; the working tree stays for tearDown to restore
            g("checkout", "-q", *before)
            g("update-ref", "refs/remotes/origin/impl/first-wave", was) if was else g("update-ref", "-d", "refs/remotes/origin/impl/first-wave")

    def test_the_hand_over_check_takes_each_name_of_the_working_branch(self):   # review 6074616562, M3 and L2
        """After the rename on GitHub only origin/main resolves. A session on main is on the working branch, and a session
        on another branch still names its branch. The names come from the sdd.toml at the merge-base, so a change that
        drops an alias from its own sdd.toml is still checked by the base's names."""
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        cfg = self.root / "sdd/sdd.toml"
        self.assertRegex(cfg.read_text(encoding="utf-8"), r'(?m)^branch_aliases = \["main"\]')
        g, before = self.git_checkout_saved()
        start = g("rev-parse", "HEAD")
        refs = ("refs/remotes/origin/impl/first-wave", "refs/remotes/origin/main")
        was = {r: subprocess.run(["git", "rev-parse", "-q", "--verify", r], cwd=self.root, capture_output=True, text=True).stdout.strip() for r in refs}
        commit = lambda *paths: g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "fixture", "--only", *paths)
        try:
            g("checkout", "-q", "-B", "main"); commit("sdd/sdd.toml", "sdd/records/progress.md")
            subprocess.run(["git", "update-ref", "-d", refs[0]], cwd=self.root, capture_output=True)
            g("update-ref", refs[1], "HEAD")
            row = self.one_row("implementer", "2099-01-01 09:00 +07", "2099-01-01 10:00 +07")
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-2000:])
            self.assertNotIn(f"{row} ends a session on branch", out)   # main is a name of the working branch
            g("checkout", "-q", "-B", "feat/main-fixture"); self.own_commit(g)
            code, out = run(self.root)
            self.assertIn(f"WARNING: {row} ends a session on branch feat/main-fixture", out)
            # L2: the change's own sdd.toml drops the alias, and the base still lists it
            g("checkout", "-q", "-B", "main")
            cfg.write_text(re.sub(r"(?m)^branch_aliases\s*=.*\n", "", cfg.read_text(encoding="utf-8")), encoding="utf-8")
            g("update-ref", refs[0], "HEAD")   # the change's own name resolves, so the merge-base is found
            code, out = run(self.root)
            self.assertNotIn(f"{row} ends a session on branch", out)
        finally:
            g("reset", "-q", start)   # the fixture's own commits go; the working tree stays for tearDown to restore
            g("checkout", "-q", *before)
            for r, v in was.items():
                g("update-ref", r, v) if v else subprocess.run(["git", "update-ref", "-d", r], cwd=self.root, capture_output=True)
            subprocess.run(["git", "branch", "-q", "-D", "main", "feat/main-fixture"], cwd=self.root, capture_output=True)

    def test_without_a_configured_working_branch_the_hand_over_check_uses_origins_default(self):   # DEC-167, kit projects
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        cfg = self.root / "sdd/sdd.toml"; text = cfg.read_text(encoding="utf-8")
        self.assertEqual(text.count('\nbranch = "impl/first-wave"'), 1)
        text = re.sub(r"(?m)^branch_aliases\s*=.*\n", "", text)   # no aliases without implementation.branch
        cfg.write_text(text.replace('\nbranch = "impl/first-wave"', '\nbranch = ""'), encoding="utf-8")
        g, before = self.git_checkout_saved()
        head = subprocess.run(["git", "symbolic-ref", "-q", "refs/remotes/origin/HEAD"], cwd=self.root, capture_output=True, text=True).stdout.strip()   # CI's checkout has none
        g("checkout", "-q", "-B", "trunk-fixture"); g("update-ref", "refs/remotes/origin/trunk-fixture", "HEAD")
        try:
            g("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/trunk-fixture")
            row = self.one_row("implementer", "2099-01-01 09:00 +07", "2099-01-01 10:00 +07")
            code, out = run(self.root)
            self.assertNotIn(f"{row} ends a session on branch", out)   # origin's default branch is the working one
            g("checkout", "-q", "-B", "feat/kit-fixture"); self.own_commit(g)
            code, out = run(self.root)
            self.assertIn(f"WARNING: {row} ends a session on branch feat/kit-fixture", out)
            g("symbolic-ref", "--delete", "refs/remotes/origin/HEAD")
            code, out = run(self.root)
            self.assertNotIn(f"{row} ends a session on branch", out)   # neither configured nor known: no check
        finally:
            if head: g("symbolic-ref", "refs/remotes/origin/HEAD", head)
            else: subprocess.run(["git", "symbolic-ref", "--delete", "refs/remotes/origin/HEAD"], cwd=self.root, capture_output=True)
            g("checkout", "-q", *before); g("update-ref", "-d", "refs/remotes/origin/trunk-fixture")

    def test_a_one_row_session_kind_must_match_its_actor(self):   # session-kind-actor (PRG-1031, Stephen's "2 ok")
        for kind, actor, needle in (("analyst", "Claude (implementer per DEC-041)", "analyst session, but its actor cell names implementer"),
                                    ("review", "Claude (analyst)", "other session, but its actor cell names analyst"),
                                    ("implementer", "Claude", "implementer session, but its actor cell names neither analyst nor implementer")):
            with self.subTest(kind):
                try:
                    self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
                    e = self.one_row(kind, "2099-01-01 09:00 +07", "2099-01-01 10:00 +07", actor=actor)
                    self.assertFails(rf"{e} is an? {needle}")
                finally:
                    self.tearDown()

    def test_well_formed_one_row_sessions_pass(self):   # DEC-155 (b): the span of a one-row session is [started, row time]
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        # an implementer session: its completion is bound before the session row ends it (ends_after)
        self.prg("task:T-PLAN02-07 — fixture", "reported complete", "Claude (implementer)", "files: AGENTS.md. deviations: none. docs: none", t="2099-01-01 09:10 +07")
        self.prg("Binding — fixture", "reported complete", "Claude (implementer)", f"commit:{self.head} for:T-PLAN02-07 checks:status 1 file / 1 test passed", t="2099-01-01 09:20 +07")
        # a row that names no kind (a main push's author cell admits no "(implementer" label, LSN-010) sits in any session
        self.prg("Fixture push", "reported complete", "Stephen Cheng (authorization); Claude (record)", "notes", t="2099-01-01 09:25 +07")
        self.one_row("implementer", "2099-01-01 09:00 +07", "2099-01-01 09:30 +07", actor="Claude (implementer per DEC-041)")
        # an analyst session: a decision inside its span was written inside an analyst session; then a session of kind other
        self.dec("**Fixture decision.**", t="2099-01-01 10:05 +07")
        self.one_row("analyst", "2099-01-01 10:00 +07", "2099-01-01 10:10 +07")
        o = self.one_row("review", "2099-01-01 10:10 +07", "2099-01-01 10:20 +07", actor="Claude")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertIn(f"last session closed: {o}", out)

    # review 6236401287 M2: a session that has not written its row is visible after the cut-over too (C-35, F-11)
    def test_work_rows_closed_by_a_session_row_of_another_kind_fail(self):   # the review's probe
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        w = self.prg("Fixture work", "in progress", "Claude (implementer per DEC-041)", "pending:fx-hidden owner tester due now", t="2099-01-01 18:00 +07")
        e = self.one_row("analyst", "2099-01-01 18:30 +07", "2099-01-01 19:00 +07")
        self.assertFails(rf"FAIL — {w} names implementer in its actor cell, but the session row that closes it, {e}, is an analyst session")

    def test_rows_before_the_start_of_the_session_row_after_them_warn(self):   # a same-kind session stopped without its row
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        w = self.prg("Fixture work", "in progress", "Claude (implementer)", "notes", t="2099-01-01 09:00 +07")
        e = self.one_row("implementer", "2099-01-01 10:00 +07", "2099-01-01 11:00 +07")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertRegex(out, rf"WARNING: {w} is earlier than 2099-01-01 10:00, when {e} that closes it started: a session stopped without its row")

    def test_rows_after_the_last_session_row_without_a_live_lock_warn(self):
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).strftime("%Y-%m-%d %H:%M +07")
        w = self.prg("Fixture work", "in progress", "Claude (implementer)", "notes", t=now)
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertRegex(self.section(out, "Sessions and direction"), rf"WARNING: 1 row\(s\) after the last session row with no live session lock:"
                         rf" a session is open here or in another clone \({w}, the latest [\d.]+ h ago\) — POSSIBLY LIVE")
        self.lock(f"kind=implementer started={now} branch=records/x what=fixture")   # the lock of this clone's live session covers them
        code, out = run(self.root)
        self.assertNotIn("after the last session row", out)

    def test_rows_after_the_last_session_row_on_another_branch_are_reported(self):   # F-11 after the cut-over
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        log = self.root / "sdd/records/progress.md"; text = log.read_text(encoding="utf-8")
        now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))).strftime("%Y-%m-%d %H:%M +07")
        w = self.prg("Fixture work of a cloud session", "in progress", "Claude (implementer)", "notes", t=now)
        blob = self.plumb("hash-object", "-w", "--stdin", inp=log.read_text(encoding="utf-8")); log.write_text(text, encoding="utf-8")
        self.plumb("read-tree", self.head); self.plumb("update-index", "--add", "--cacheinfo", f"100644,{blob},sdd/records/progress.md")
        self.plumb("update-ref", "refs/remotes/origin/fx-elsewhere", self.plumb("commit-tree", self.plumb("write-tree"), "-p", self.head, "-m", "fixture"))
        self.addCleanup(self.plumb, "update-ref", "-d", "refs/remotes/origin/fx-elsewhere")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertRegex(out, rf"WARNING: branch origin/fx-elsewhere has 1 row\(s\) after its last session row \({w}, the latest [\d.]+ h ago\) — POSSIBLY LIVE elsewhere")
        self.assertNotIn("after the last session row with no", out)   # not on this branch

    def test_the_cut_over_crossing_is_one_session(self):   # review 6236401287 nit 1: "PRG-1034 (ended by PRG-1038)"
        s = self.prg("session:start — implementer session, fixture", "in progress", "Claude (implementer)", "notes", t="2099-01-01 09:00 +07")
        self.set_enforcement(session_row_from_prg=self.next_id("PRG"))
        self.prg("Fixture work", "reported complete", "Claude (implementer)", "notes", t="2099-01-01 09:30 +07")
        e = self.one_row("implementer", "2099-01-01 09:00 +07", "2099-01-01 10:00 +07")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertNotIn(f"{s} (ended by {e})", out)
        self.assertIn(f"last session closed: {e}", out)

    def lock(self, line):
        p = self.root / ".sdd/session.lock"; p.parent.mkdir(exist_ok=True); p.write_text(line + "\n", encoding="utf-8")

    def test_the_session_lock_is_reported(self):   # DEC-155 (b): a lock marks a live session
        now = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7)))
        for started, needle in ((now, r"WARNING: session lock: analyst session since \S+ \S+ \+07 \([\d.]+ h\) — POSSIBLY LIVE: coordinate before writing"),
                                (now - datetime.timedelta(days=2), r"WARNING: stale session lock: analyst session since \S+ \S+ \+07 \(4\d h\b"),
                                (None, r"WARNING: session lock \.sdd/session\.lock is malformed")):
            with self.subTest(needle):
                self.lock(f"kind=analyst started={started:%Y-%m-%d %H:%M} +07 branch=records/x what=fixture" if started else "kind=reviewer started=yesterday")
                code, out = run(self.root)
                self.assertEqual(code, 0, out[-3000:])
                self.assertRegex(self.section(out, "Sessions and direction"), needle)

    def test_a_decision_after_the_last_session_row_inside_an_analyst_lock_passes(self):   # DEC-155 (b)
        d = self.dec("**Fixture decision.**", t="2099-01-01 10:05 +07")
        self.assertFails(rf"{d} written outside any analyst session")   # the control: no lock
        self.lock("kind=analyst started=2099-01-01 10:00 +07 branch=records/x what=fixture")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.lock("kind=implementer started=2099-01-01 10:00 +07 branch=records/x what=fixture")
        self.assertFails(rf"{d} written outside any analyst session")

    def test_a_stale_lock_says_whether_its_branch_is_merged_or_which_row_closed_it(self):   # REC-AUDIT-005 tools-ci-1#8
        old = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))) - datetime.timedelta(days=2)
        here = subprocess.run(["git", "rev-parse", "--abbrev-ref", "HEAD"], cwd=self.root, capture_output=True, text=True).stdout.strip()
        subprocess.run(["git", "branch", "-f", "records/merged-fixture", "HEAD"], cwd=self.root, check=True)   # merged, not current
        for branch, needle in (("records/merged-fixture", r"\(4\d h, branch records/merged-fixture\) — .*\.sdd/session\.lock; branch records/merged-fixture is merged into HEAD: its commits are in HEAD\n"),
                               # review round 1 #4: the current branch is always "merged"; its uncommitted work is not in
                               (here, rf"\(4\d h, branch {re.escape(here)}\) — .*\.sdd/session\.lock; possibly closed by PRG-\d+, the first session:end row after its start"),
                               ("records/never-pushed", r"\(4\d h, branch records/never-pushed\) — .*\.sdd/session\.lock; possibly closed by PRG-\d+, the first session:end row after its start")):
            with self.subTest(branch):
                self.lock(f"kind=implementer started={old:%Y-%m-%d %H:%M} +07 branch={branch} what=fixture")
                code, out = run(self.root)
                self.assertRegex(self.section(out, "Sessions and direction"), r"WARNING: stale session lock: implementer session since \S+ \S+ \+07 " + needle)

    def test_a_stale_analyst_lock_covers_no_decision(self):   # REC-AUDIT-005 tools-ci-1#7: as in CI, which has no lock
        d = self.dec("**Fixture decision.**", t="2099-01-01 10:05 +07")
        old = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=7))) - datetime.timedelta(days=2)
        self.lock(f"kind=analyst started={old:%Y-%m-%d %H:%M} +07 branch=records/x what=fixture")
        self.assertFails(rf"{d} written outside any analyst session")

    def test_row_length_from_the_cut_over(self):   # DEC-155 (c)
        n = self.next_id("PRG"); self.set_enforcement(row_chars_from_prg=n)
        self.archive_records(); a = f"PRG-{n:03d}"   # records_archive.py's carry row lists every open id: no length bound
        self.assertGreater(len(re.search(rf"(?m)^\| {a} \|.*$", (self.root / "sdd/records/progress.md").read_text(encoding="utf-8")).group(0)), 400)
        w = self.prg("Fixture long row", "reported complete", "Claude", "detail " * 70)
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertNotRegex(out, rf"{a} is \d+ characters")
        self.assertRegex(out, rf"WARNING: {w} is \d+ characters, over enforcement.row_chars_warn 400")
        f = self.prg("Fixture longer row", "reported complete", "Claude", "detail " * 120)
        self.assertFails(rf"FAIL — {f} is \d+ characters, over enforcement.row_chars_fail 800")
        # review 6236401287 low 3: only the carry row's own form is exempt, not any subject that begins with archive:
        p = self.prg("archive: fixture prose that begins like a carry row", "reported complete", "Claude", "detail " * 120)
        self.assertFails(rf"FAIL — {p} is \d+ characters, over enforcement.row_chars_fail 800")

    def test_an_item_marked_readback_closes_only_with_its_source(self):   # DEC-191, LSN-023
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: an item closed on read-back output", "reported complete", "Claude", "pending:fixture-rb1 owner Stephen due now readback:fixture-rb1")
        self.prg("Fixture: read back", "reported complete", "Claude", "resolves:fixture-rb1 readback-source:screenshot (Stephen's screenshot in session)")
        self.prg("Fixture: an unmarked item", "reported complete", "Claude", "pending:fixture-plain owner Claude due now")
        self.prg("Fixture: closed in prose", "reported complete", "Claude", "resolves:fixture-plain")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.prg("Fixture: another marked item", "reported complete", "Claude", "pending:fixture-rb2 owner Stephen due now readback:fixture-rb2")
        bad = self.prg("Fixture: closed on someone's word", "reported complete", "Claude", "resolves:fixture-rb2 readback-source:memory")
        self.assertFails(rf"FAIL — {bad} resolves fixture-rb2, which needs a read-back \(readback:fixture-rb2\), without readback-source")

    def test_readback_holds_decision_rows_and_reads_rows_in_time_order(self):   # DEC-191; 2026-11 local review M2, M3, L4
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: the cut-over row", "reported complete", "Claude", "pending:fixture-dm owner Stephen due now readback:fixture-dm", t="2099-01-01 10:00 +07")
        self.prg("Fixture: an unmarked item closed", "reported complete", "Claude", "resolves:fixture-late", t="2099-01-01 10:01 +07")
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-rb owner tester due now", t="2099-01-01 10:02 +07")
        self.dec("Fixture decision naming readback:fixture-late after it closed", t="2099-01-01 10:02 +07")   # M3: no failure for the earlier row
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        d = self.dec("Fixture decision closing it resolves:fixture-dm with no-readback-source:cli-ish", t="2099-01-01 10:03 +07")   # M2, L4
        self.assertFails(rf"FAIL — {d} resolves fixture-dm, which needs a read-back")

    def test_readback_uses_real_times_and_a_resolve_ends_the_marker(self):   # PR #406 review 5729099372 L1, L2, L4
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: the cut-over row", "reported complete", "Claude", "pending:fixture-z owner Stephen due now readback:fixture-z", t="2099-01-01 22:00 +07")
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-z owner tester due now", t="2099-01-01 22:00 +07")
        # L1: 15:30 +00 is 22:30 +07, after the cut-over, though its text sorts before it
        d = self.dec("Fixture decision resolves:fixture-z", t="2099-01-01 15:30 +00")
        self.assertFails(rf"FAIL — {d} resolves fixture-z, which needs a read-back")

    def test_readback_a_decision_marker_counts_for_its_whole_minute(self):   # 2026-11 local review L1
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-m owner tester due now", t="2099-01-01 10:00 +07")
        self.dec("Fixture decision opens pending:fixture-m readback:fixture-m", t="2099-01-01 10:02 +07")
        p = self.prg("Fixture: closed in the same minute", "reported complete", "Claude", "resolves:fixture-m", t="2099-01-01 10:02 +07")
        self.assertFails(rf"FAIL — {p} resolves fixture-m, which needs a read-back")

    def test_readback_holds_a_decision_whose_time_or_the_cut_overs_cannot_be_read(self):   # local review L2, L3
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: the cut-over row, its time unreadable", "reported complete", "Claude", "pending:fixture-u owner Stephen due now readback:fixture-u", t="1 Jan 2099 10:00 +07")
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-u owner tester due now", t="2099-01-01 10:01 +07")
        d = self.dec("Fixture decision resolves:fixture-u", t="2099-01-01 10:05 +07")
        self.assertFails(rf"FAIL — {d} resolves fixture-u, which needs a read-back")

    def test_a_resolving_row_that_quotes_the_marker_still_ends_it(self):   # local review L4
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: marked", "reported complete", "Claude", "pending:fixture-q owner Stephen due now readback:fixture-q")
        self.prg("Fixture: read back", "reported complete", "Claude", "resolves:fixture-q readback-source:api (the item carried readback:fixture-q)")
        self.prg("Fixture: re-opened", "reported complete", "Claude", "pending:fixture-q owner Claude due now")
        self.prg("Fixture: closed", "reported complete", "Claude", "resolves:fixture-q")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_readback_open_and_close_in_one_row_ends_the_marker(self):   # PR #407 review 5729337492 L1
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: opened and read back at once", "reported complete", "Claude", "pending:fixture-oc owner Stephen due now readback:fixture-oc resolves:fixture-oc readback-source:cli (output cited)")
        self.prg("Fixture: re-opened, nothing to read back", "reported complete", "Claude", "pending:fixture-oc owner Claude due now")
        self.prg("Fixture: closed", "reported complete", "Claude", "resolves:fixture-oc")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_readback_a_row_that_closes_and_re_opens_with_the_marker_keeps_it(self):   # PR #407 review L2
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: marked", "reported complete", "Claude", "pending:fixture-rk owner Stephen due now readback:fixture-rk")
        self.prg("Fixture: closed and re-opened, still to read back", "reported complete", "Claude", "resolves:fixture-rk readback-source:api (output) pending:fixture-rk owner Stephen due now readback:fixture-rk")
        p = self.prg("Fixture: closed plainly", "reported complete", "Claude", "resolves:fixture-rk")
        self.assertFails(rf"FAIL — {p} resolves fixture-rk, which needs a read-back")

    def test_readback_holds_a_decision_whose_own_time_cannot_be_read(self):   # PR #407 review L2
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: the cut-over row", "reported complete", "Claude", "pending:fixture-ut owner Stephen due now readback:fixture-ut", t="2099-01-01 10:00 +07")
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-ut owner tester due now", t="2099-01-01 10:01 +07")
        d = self.dec("Fixture decision resolves:fixture-ut", t="Jan 1 2099, late")
        self.assertFails(rf"FAIL — {d} resolves fixture-ut, which needs a read-back")

    def test_a_re_opened_item_without_its_marker_closes_plainly(self):   # PR #406 review 5729099372 L4
        n = self.next_id("PRG"); self.set_enforcement(readback_from_prg=n)
        self.prg("Fixture: marked", "reported complete", "Claude", "pending:fixture-ro owner Stephen due now readback:fixture-ro")
        self.prg("Fixture: read back", "reported complete", "Claude", "resolves:fixture-ro readback-source:api (gh api output)")
        self.prg("Fixture: re-opened, nothing to read back now", "reported complete", "Claude", "pending:fixture-ro owner Claude due now")
        self.prg("Fixture: closed", "reported complete", "Claude", "resolves:fixture-ro")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_a_records_diet_cut_over_past_the_last_row_fails(self):   # REC-AUDIT-004 F-066 for the DEC-155 keys
        for key in ("session_row_from_prg", "row_chars_from_prg", "readback_from_prg"):
            with self.subTest(key):
                try:
                    self.set_enforcement(**{key: 100000})
                    self.assertFails(rf"configuration: enforcement.{key} = 100000 lies past the last progress row")
                finally:
                    self.tearDown()

    def test_without_the_records_diet_keys_nothing_changes(self):   # DEC-155 is opt-in: a kit project without the keys
        self.prg("session:start - implementer session, fixture", "in progress", "Claude (implementer)", "pending:fx-i owner tester due now", t="2099-01-01 09:00 +07")
        self.prg("Fixture long row", "in progress", "Claude (implementer)", "detail " * 150, t="2099-01-01 09:10 +07")
        self.prg("session:end - implementer session: fixture", "reported complete", "Claude (analyst)", "resolves:fx-i next: none", t="2099-01-01 09:20 +07")
        # a one-row session is still read as one, so a copy run without the keys sees the real ledger's spans
        self.dec("**Fixture decision.**", t="2099-01-01 10:05 +07")
        e = self.one_row("analyst", "2099-01-01 10:00 +07", "2099-01-01 10:10 +07")
        self.prg("Fixture work after the last session row", "in progress", "Claude (implementer)", "notes", t="2099-01-01 10:20 +07")
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        body = without_commit_subjects(out)   # a commit subject is not a finding (PR #688 CI: a subject named the session lock)
        self.assertIn(f"last session closed: {e}", body)   # the helper keeps the rest of the output (review L-1)
        for needle in (r"characters, over enforcement", r"session lock", r"one row per session", r"session:end row without", r"actor cell names",
                       r"after the last session row", r"in its actor cell, but", r"a session stopped without its row"):
            self.assertNotRegex(body, needle)

    def test_a_commit_subject_is_not_read_as_a_finding(self):   # PR #688 CI: the needles above read only the findings
        with self.fixture_branch() as g:
            g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "--no-verify", "-m", "records: fixture names the session lock")
            _, out = run(self.root)
        self.assertRegex(out, r"recent commits:\n\S+ .*fixture names the session lock")
        self.assertNotIn("fixture names the session lock", without_commit_subjects(out))
        self.assertIn("working tree:", without_commit_subjects(out))

    # AC-87 (plan §6 row 87; T-GOD02-07; constitution v0.11 C-32 and C-37 as drafted): GOD rows of this repository
    def god_dec(self, text, t="2099-01-01 10:05 +07"):
        """A decision row signed by the GOD holder (roles.god), so the override listing of 8b passes and only 8c judges it."""
        n = self.next_id("DEC")
        with open(self.root / "sdd/records/decisions.md", "a", encoding="utf-8") as f:
            f.write(f"| DEC-{n:03d} | {t} | {text} | Stephen Cheng (verdict); Claude (record, analyst) | fixture |\n")
        with open(self.root / "sdd/records/standing.md", "a", encoding="utf-8") as f:
            f.write(f"\n- fixture DEC-{n:03d}\n")
        return f"DEC-{n:03d}"

    def analyst_session(self, *texts, hour="10"):
        """An analyst session holding one GOD decision row per text, at 2099-01-01 <hour>:00 to :06; returns their ids."""
        self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", f"pending:fx-g{hour} owner tester due now", t=f"2099-01-01 {hour}:00 +07")
        ids = [self.god_dec(x, t=f"2099-01-01 {hour}:05 +07") for x in texts]
        self.prg("session:end — fixture", "reported complete", "Claude (analyst)", f"resolves:fx-g{hour} next: none", t=f"2099-01-01 {hour}:06 +07")
        return ids

    @contextlib.contextmanager
    def commit_clock(self, at="2099-01-01T12:00:00+07:00"):
        """The fixture's commits dated `at` (the run's time the fixtures inject), so a replayed commit's rows, dated 2099,
        are not dated ahead of its commit (review round 24, L-3)."""
        was = {k: os.environ.get(k) for k in ("GIT_COMMITTER_DATE", "GIT_AUTHOR_DATE")}
        os.environ.update(GIT_COMMITTER_DATE=at, GIT_AUTHOR_DATE=at)
        try:
            yield
        finally:
            for k, v in was.items():
                if v is None: os.environ.pop(k, None)
                else: os.environ[k] = v

    @contextlib.contextmanager
    def fixture_branch(self, name="feat/god-row-fixture"):
        """A branch of the fixture's own that is never merged; its commits and refs go afterwards."""
        g, before = self.git_checkout_saved()
        start = g("rev-parse", "HEAD")
        g("checkout", "-q", "-B", name)
        try:
            yield g
        finally:   # the fixture's own commits go; the working tree stays for tearDown to restore
            g("reset", "-q", start)
            g("checkout", "-q", *before)
            g("branch", "-q", "-D", name)
            (self.root / ".gitattributes").unlink(missing_ok=True)

    RECORDS = ("sdd/records/decisions.md", "sdd/records/standing.md", "sdd/records/progress.md")

    def floor(self):
        """enforcement.god_risks_from_dec as committed at the fixture's HEAD (0 when unset): once a commit sets it, status.py
        holds every later value to it, so the tests judge from it instead of their own row (review round 2, M-b)."""
        t = subprocess.run(["git", "show", "HEAD:sdd/sdd.toml"], cwd=self.root, capture_output=True, text=True).stdout
        m = re.search(r"(?m)^god_risks_from_dec\s*=\s*(\d+)", t)
        return int(m[1]) if m else 0

    def set_god(self, n):
        self.set_enforcement(god_risks_from_dec=self.floor() or n)

    def commit(self, g, msg, *paths):
        ps = paths or self.RECORDS
        g("add", *ps)
        g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "--no-verify", "-m", msg, "--only", *ps)

    def try_git(self, *a):   # cleanup that may find nothing to undo
        subprocess.run(["git", *a], cwd=self.root, capture_output=True)

    RISKS_TEXT = "risks: the evidence reviewer's check of this subject is set aside; it cannot be undone; it affects SDD-GOD-02"

    def test_a_god_row_states_the_risks_from_the_row_the_configuration_names_on(self):
        before, after = self.analyst_session("**Fixture override.** override:C-11 subject:" + "a" * 40,
                                             "**Fixture override.** override:C-11 subject:" + "b" * 40)
        floor = self.floor()
        if not floor:   # off (0): no row is judged
            self.set_enforcement(god_risks_from_dec=0)
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])
            self.assertNotIn("GOD rows (from", out)
        self.set_god(num(after))
        self.assertFails(rf"FAIL — {after} carries override: tokens but states no risks")
        code, out = run(self.root)
        if not floor:   # no risks rule before the row the configuration names; review round 15, L-c: the adopting change adds no
            self.assertNotIn(f"{before} carries override: tokens but", out)   # override: there
            self.assertRegex(out, rf"FAIL — sdd/records/decisions\.md:\d+ {before} carries override: and is added before the cut-over line")

    def test_a_one_person_mode_verdict_row_states_the_risks(self):
        verdict = f"**Fixture gate.** gate:1 verdict:approve subject:{self.head} override:C-11 override:C-12 override:C-35 override:C-36 override:C-40"
        bare, stated = self.analyst_session(verdict, verdict + " " + self.RISKS_TEXT)
        self.set_god(num(bare))
        self.assertFails(rf"FAIL — {bare} carries override: tokens but states no risks")
        code, out = run(self.root)
        self.assertNotIn(f"{stated} carries override:", out)

    def test_the_risks_are_a_statement_or_a_file_with_its_sha256(self):
        """The risks cases in two status.py runs: one session holds a row for each case that passes, and the run passes;
        another session holds a row for each case that fails, and each row fails with its own message. status.py judges
        every GOD row and names the row in each failure, so the rows do not hide each other. One run for each case took
        about 620 s on the runner (pending:god07-risks-batching)."""
        rel = "sdd/records/evidence/god-risks-fixture.md"; f = self.root / rel
        f.parent.mkdir(parents=True, exist_ok=True); f.write_text("Risks of the fixture override: none undone.\n", encoding="utf-8")
        digest = hashlib.sha256(f.read_bytes()).hexdigest()
        agents = hashlib.sha256(subprocess.run(["git", "show", "HEAD:AGENTS.md"], cwd=self.root, capture_output=True).stdout).hexdigest()
        kit = hashlib.sha256(subprocess.run(["git", "show", "HEAD:docs/guide/kit.md"], cwd=self.root, capture_output=True).stdout).hexdigest()
        loose = self.root / "sdd/records/evidence/god-risks-uncommitted.md"   # in the checkout only: no file HEAD holds (L-2)
        LINK = r"holds a link \('\]\('\) under risks:, which is a citation"   # review round 12, R4
        LBL = r"has the label 'SHA-256' under risks: and the first later word holding a digit"
        cases = (("statement", self.RISKS_TEXT, None),
                 ("statement, the word in capitals", self.RISKS_TEXT.replace("risks:", "RISKS:"), None),
                 # M-1 (review round 9): every 64-hex run binds to the word before it, a colon between them too
                 ("statement whose last word is followed by a colon and a digest", "risks: sdd/records/evidence/not-a-file.md would hold stale text: " + "e" * 64, r"names text under risks:, which is not a file committed at HEAD"),
                 # L-1 (review round 7): a word directly followed by a digest is a citation anywhere in the text
                 ("statement whose last word is directly followed by a digest", "risks: sdd/records/evidence/not-a-file.md would hold stale text " + "e" * 64, r"names text under risks:, which is not a file committed at HEAD"),
                 ("statement citing a file with its digest", f"risks: as {rel} {digest} states", None),
                 ("file", f"risks: {rel} (SHA-256 {digest})", None),
                 ("file in backticks", f"risks:`{rel}` sha256:{digest}", None),
                 ("file, its digest in capitals", f"risks: {rel} {digest.upper()}", None),
                 # review round 11, M-3: a backslash fails in a risks text, the escaped pipe of a cell too
                 ("cell ends the statement", "risks: \\| one \\| two", r'holds a backslash or "%2F" under risks:'),
                 ("placeholder", "risks: none", r"has risks: with no statement after it"),
                 ("empty", "risks:", r"has risks: with no statement after it"),
                 ("file without its digest", f"risks: {rel}", r"cites sdd/records/evidence/god-risks-fixture.md under risks: without the file's SHA-256"),
                 ("statement citing a file without its digest", f"risks: as {rel} states", r"without the file's SHA-256 directly after it"),
                 ("file with another digest", f"risks: {rel} (SHA-256 {'0' * 64})", r"with SHA-256 0000000000000000…, but the file's is"),
                 ("missing file", f"risks: sdd/records/evidence/no-such-risks.md {digest}", r"which is not a file committed at HEAD"),
                 # L-1 (review round 4): a cited path is normalised as git names it, so ./, // and an inner .. are the same file
                 ("a path through .. inside the repository", f"risks: sdd/../{rel} {digest}", None),
                 ("a path through .. out of the repository", f"risks: ../{rel} {digest}", r"which is not a file committed at HEAD"),
                 ("a ./ path with its digest", f"risks: ./{rel} {digest}", None),
                 ("a path with // and its digest", f"risks: sdd//records/evidence/god-risks-fixture.md {digest}", None),
                 ("statement citing a ./ path without its digest", "risks: as ./AGENTS.md says, nothing is undone", r"cites \./AGENTS\.md under risks: without the file's SHA-256"),
                 ("statement citing a path with // without its digest", "risks: the rule in sdd//sdd.toml is set aside", r"cites sdd//sdd\.toml under risks: without the file's SHA-256"),
                 ("statement citing a path without its digest", "risks: the rule in sdd/sdd.toml is set aside", r"cites sdd/sdd\.toml under risks: without the file's SHA-256"),
                 ("a path through .git", f"risks: sdd/.git/god-risks-fixture.md {digest}", r"which is not a file committed at HEAD"),
                 # L-1 (review round 3): a file HEAD holds at the root or without an extension needs its digest too
                 ("root-level file", f"risks: AGENTS.md {agents}", None),
                 ("statement citing a root-level file with its digest", f"risks: as `AGENTS.md` (SHA-256 {agents}) says", None),
                 ("statement citing a root-level file without its digest", "risks: as AGENTS.md says, nothing is undone", r"cites AGENTS.md under risks: without the file's SHA-256"),
                 ("statement citing an extensionless file without its digest", "risks: .github/CODEOWNERS keeps its owners", r"cites .github/CODEOWNERS under risks: without the file's SHA-256"),
                 ("root-level file with another digest", f"risks: AGENTS.md {'0' * 64}", r"names AGENTS.md under risks: with SHA-256 0000000000000000…"),
                 ("words that name no file", "risks: the sdd records stand; nothing in app is undone", None),
                 # L-2: only HEAD's blobs are read, never the checkout's files
                 ("file in the checkout only", f"risks: sdd/records/evidence/god-risks-uncommitted.md {digest}", r"which is not a file committed at HEAD"),
                 # L-2 (review round 6): a word directly followed by a digest is the file form whether or not the file is there
                 ("missing root-level file", f"risks: RISKS {digest}", r"names RISKS under risks:, which is not a file committed at HEAD"),
                 ("missing extensionless file", f"risks: sdd/records/evidence/RISKS {digest}", r"names sdd/records/evidence/RISKS under risks:, which is not a file committed at HEAD"),
                 ("missing file in backticks", f"risks: `RISKS` (SHA-256 {digest})", r"names RISKS under risks:, which is not a file committed at HEAD"),
                 # L-1 (review round 7): a word directly followed by a digest mid-text is a citation whether or not the file is there
                 ("statement citing a missing root-level file with a digest", f"risks: see RISKS {digest}", r"names RISKS under risks:, which is not a file committed at HEAD"),
                 ("statement citing a missing path with a digest", f"risks: stated in sdd/records/evidence/god-risks.md {digest}", r"names sdd/records/evidence/god-risks\.md under risks:, which is not a file committed at HEAD"),
                 ("statement citing a missing path in backticks with a digest", f"risks: (see `sdd/records/evidence/god-risks.md` SHA-256 {digest})", r"names sdd/records/evidence/god-risks\.md under risks:, which is not a file committed at HEAD"),
                 ("statement citing a file, its digest labelled SHA-256", f"risks: as {rel} SHA-256 {digest} states", None),
                 # L-2 (review round 8): a hex word is never a cited path; a SHA-256 label cites the word before it
                 ("statement giving a SHA-512", f"risks: the pack's sha512 {'a' * 128} is stated in the release notes", None),
                 # review round 9, M-1 part 2: a run longer than 64 other than 128 fails closed
                 ("statement giving a 65-hex key", f"risks: the key {'a' * 65} is rotated after the override", r"has a run of 65 hex digits under risks:, which is neither a SHA-256 nor a SHA-512"),
                 ("missing file, its digest glued on", f"risks: see missing.md{digest}", r"has a run of 65 hex digits under risks:, which is neither"),
                 ("file, its digest glued on", f"risks: see {rel}{digest}", r"has a run of 65 hex digits under risks:, which is neither a SHA-256 nor a SHA-512; put a space or a label between a file and its SHA-256"),
                 ("statement citing a missing path, a comma before its label", f"risks: see missing/x.md, SHA-256 {digest}", r"names missing/x\.md under risks:, which is not a file committed at HEAD"),
                 # L-3 (review round 8): a backtick may open the digest
                 ("missing path with its digest in backticks", f"risks: missing/x.md `{digest}`", r"names missing/x\.md under risks:, which is not a file committed at HEAD"),
                 # M-1 (review round 9): one rule for every 64-hex run, whatever non-word characters stand before its label
                 ("missing path, a dash before the label", f"risks: see missing/x.md - SHA-256 {digest}", r"names missing/x\.md under risks:, which is not"),
                 ("missing path in quotes, a label", f'risks: see "missing/x.md" SHA-256 {digest}', r"names missing/x\.md under risks:, which is not"),
                 ("missing path, the label in brackets", f"risks: see missing/x.md [SHA-256 {digest}]", r"names missing/x\.md under risks:, which is not"),
                 ("missing path, = before the label", f"risks: see missing/x.md = SHA-256 {digest}", r"names missing/x\.md under risks:, which is not"),
                 ("missing path, a no-break space before the label", f"risks: see missing/x.md\u00a0SHA-256 {digest}", r"holds U\+00A0 under risks:, which is not printable ASCII"),
                 ("missing path, a comma and a label with a colon", f"risks: see missing/x.md, SHA-256: {digest}", r"names missing/x\.md under risks:, which is not"),
                 ("file, a comma and a label with a colon", f"risks: see {rel}, SHA-256: {digest}", None),
                 ("file, a comma before its label", f"risks: see {rel}, SHA-256 {digest}", None),
                 ("file, a dash before the label, another digest", f"risks: see {rel} - SHA-256 {'0' * 64}", r"with SHA-256 0000000000000000…, but the file's is"),
                 ("file with its digest, then a missing path with a digest", f"risks: {rel} {digest}, and missing/y.md {digest}", r"names missing/y\.md under risks:, which is not"),
                 ("a digest with no word before it", f"risks: SHA-256 {digest} of the pack", r"gives the SHA-256 [0-9a-f]{16}… under risks: with no file named before it"),
                 ("a second digest bound to the first", f"risks: {rel} {digest} SHA-256 {'0' * 64} noted", rf"names {digest} under risks:, which is not"),
                 # review round 10, M-1 a: every word holding a "/" is a citation, bound to its file's SHA-256
                 ("lone missing path", "risks: sdd/records/evidence/no-such-risks.md", r"cites sdd/records/evidence/no-such-risks\.md under risks: \(a word holding"),
                 ("statement citing a missing path", "risks: see sdd/records/evidence/no-such-risks.md", r"cites sdd/records/evidence/no-such-risks\.md under risks: \(a word holding"),
                 ("file with 63 hex digits", f"risks: {rel} {digest[:63]}", r"cites sdd/records/evidence/god-risks-fixture\.md under risks: without the file's SHA-256"),
                 ("statement naming the decision log with its directory", "risks: rewriting sdd/records/decisions.md row DEC-100 loses its history", r"cites sdd/records/decisions\.md under risks: without the file's SHA-256"),
                 ("file with a trailing slash", f"risks: {rel}/ {digest}", r"cites sdd/records/evidence/god-risks-fixture\.md/ under risks: \(a word holding"),
                 ("a URL holding a missing path", "risks: see https://github.com/o/r/blob/main/sdd/records/evidence/no-such-risks.md", r"cites https://github\.com/\S+ under risks: \(a word holding"),
                 ("statement naming the decision log without its directory", "risks: rewriting decisions.md row DEC-100 loses its history", None),
                 # review round 10, M-1 b: a SHA-256 label is followed by exactly 64 hex digits (L-4: "SHA 256" too)
                 ("missing file, 16 hex digits", f"risks: sdd/records/evidence/no-such-risks.md SHA-256 {digest[:16]}", r"has the label 'SHA-256' under risks: and the first later word holding a digit"),
                 ("missing file, 63 hex digits", f"risks: sdd/records/evidence/no-such-risks.md SHA-256 {digest[:63]}", r"has the label 'SHA-256' under risks: and the first later word holding a digit"),
                 ("missing file, 128 hex digits", f"risks: sdd/records/evidence/no-such-risks.md SHA-256 {digest}{digest}", r"has the label 'SHA-256' under risks: and the first later word holding a digit"),
                 ("missing file, a Cyrillic letter in the digest", "risks: sdd/records/evidence/no-such-risks.md SHA-256 " + "a" * 30 + "\u0430" + "a" * 33, r"holds U\+0430 under risks:, which is not printable ASCII"),
                 ("missing file, the digest grouped", "risks: sdd/records/evidence/no-such-risks.md SHA-256 " + " ".join(digest[k:k + 8] for k in range(0, 64, 8)), r"has the label 'SHA-256' under risks: and the first later word holding a digit"),
                 ("missing file, the digest in colon pairs", "risks: sdd/records/evidence/no-such-risks.md SHA-256 " + ":".join(digest[k:k + 2] for k in range(0, 64, 2)), r"has the label 'SHA-256' under risks: and the first later word holding a digit"),
                 ("missing file, the digest full-width", "risks: sdd/records/evidence/no-such-risks.md SHA-256 " + "".join(chr(ord(ch) + 0xFEE0) for ch in digest), r"holds U\+FF.. under risks:, which is not printable ASCII"),
                 # review round 11, L-5 c: "digest", "hash" or "checksum" directly after the label are part of it
                 ("file, SHA-256 digest before the digest", f"risks: {rel} SHA-256 digest {digest}", None),
                 ("file, SHA-256 hash before the digest", f"risks: {rel}, SHA-256 hash {digest}", None),
                 ("file, sha256 checksum before the digest", f"risks: {rel} sha256 checksum: {digest}", None),
                 ("missing file, SHA-256 digest before the digest", f"risks: missing/x.md SHA-256 digest {digest}", r"names missing/x\.md under risks:, which is not"),
                 ("file, another word between the label and the digest", f"risks: {rel} SHA-256 value {digest}", r"names value under risks:, which is not"),
                 ("file, its digest labelled SHA 256", f"risks: {rel} SHA 256 {digest}", None),
                 ("missing file, its digest labelled SHA 256", f"risks: missing/x.md SHA 256 {digest}", r"names missing/x\.md under risks:, which is not"),
                 ("a digest labelled SHA 256 with no word before it", f"risks: SHA 256 {digest} of the pack", r"gives the SHA-256 [0-9a-f]{16}… under risks: with no file named before it"),
                 # review round 10, M-1 c: a format character inside a path or a digest fails
                 ("missing file, a zero-width space in the digest", f"risks: sdd/records/evidence/no-such-risks.md SHA-256 {digest[:30]}\u200b{digest[30:]}", r"holds the format character U\+200B \(Unicode Cf\) under risks:"),
                 ("missing file, a soft hyphen in the digest", f"risks: sdd/records/evidence/no-such-risks.md SHA-256 {digest[:30]}\u00ad{digest[30:]}", r"holds the format character U\+00AD \(Unicode Cf\) under risks:"),
                 ("file, a zero-width space in the digest", f"risks: {rel} {digest[:30]}\u200b{digest[30:]}", r"holds the format character U\+200B"),
                 ("file, a zero-width space in its path", f"risks: sdd/records/\u200bevidence/god-risks-fixture.md {digest}", r"holds the format character U\+200B"),
                 # review round 10, L-1: a placeholder in quotes or brackets, or followed by more placeholder words
                 ("placeholder in quotes", 'risks: "none"', r"has risks: with no statement after it"),
                 ("placeholder in brackets", "risks: (none)", r"has risks: with no statement after it"),
                 ("placeholder in square brackets", "risks: [TBD]", r"has risks: with no statement after it"),
                 ("placeholder followed by yet", "risks: none yet", r"has risks: with no statement after it"),
                 ("placeholder in backticks, then for now", "risks: `n/a` for now", r"has risks: with no statement after it"),
                 ("statement starting with none", "risks: none of the evidence reviewer's checks is undone", None),
                 # review round 11, L-3: more placeholder heads and fillers
                 *((f"placeholder {p!r}", f"risks: {p}", r"has risks: with no statement after it") for p in (
                     "no risks", "nothing", "not applicable", "N.A.", "none to report", "no known risks", "see above", "0",
                     "none whatsoever", "TBD - later", "none (yet)", "none!", "zero", "no risk to report", "as above")),
                 ("statement starting with no", "risks: no audit trail is kept for this subject, so a wrong merge goes unseen", None),
                 ("statement starting with nothing", "risks: nothing checks the subject's second review", None),
                 # review round 11, M-3: a risks text is printable ASCII only, without a backslash or %2F
                 *((f"missing path, its slashes {name}", f"risks: see {'sdd/records/evidence/no-such-risks.md'.replace('/', ch)}", needle_) for name, ch, needle_ in (
                     ("U+2215", "\u2215", r"holds U\+2215 under risks:, which is not printable ASCII"),
                     ("U+2044", "\u2044", r"holds U\+2044 under risks:, which is not printable ASCII"),
                     ("U+29F8", "\u29f8", r"holds U\+29F8 under risks:, which is not printable ASCII"),
                     ("U+FF0F", "\uff0f", r"holds U\+FF0F under risks:, which is not printable ASCII"),
                     ("backslashes", "\\", r'holds a backslash or "%2F" under risks:'),
                     ("%2F", "%2F", r'holds a backslash or "%2F" under risks:'),
                     ("%2f", "%2f", r'holds a backslash or "%2F" under risks:'))),
                 ("committed file, its slashes U+2215", "risks: see docs\u2215guide\u2215kit.md", r"holds U\+2215 under risks:, which is not printable ASCII"),
                 ("statement in Vietnamese", "risks: d\u1eef li\u1ec7u c\u00f3 th\u1ec3 b\u1ecb m\u1ea5t", r"holds U\+1EEF under risks:, which is not printable ASCII"),
                 ("statement with a no-break space", "risks: data\u00a0may be lost", r"holds U\+00A0 under risks:, which is not printable ASCII"),
                 ("statement ending in U+2026", "risks: data may be lost\u2026", r"holds U\+2026 under risks:, which is not printable ASCII"),
                 # review round 11, L-1: a word holding ":" or "+" together with "/" fails as a citation as a whole
                 ("file after a colon", f"risks: x:docs/guide/kit.md {kit}", r"cites x:docs/guide/kit\.md under risks: \(a word holding"),
                 ("file after a plus", f"risks: a+docs/guide/kit.md {kit}", r"cites a\+docs/guide/kit\.md under risks: \(a word holding"),
                 # review round 11, L-5 a: a word holding "/" is a citation only when its last segment holds a ".", its
                 # first segment names a top-level entry of the tree, or it holds "://"; URLs and Markdown links fail
                 *((f"statement with {w!r}", f"risks: {w}", None) for w in (
                     "data and/or the audit trail may be lost", "the service runs 24/7 and an outage may go unnoticed",
                     "about 1/2 of the evidence is set aside", "from 2026/12/04 the check is off for every pull request",
                     "read/write access is granted to the agent")),
                 ("statement with a URL", "risks: the rollback is described at https://example.com/rollback and may fail", r"cites https://example\.com/rollback under risks: \(a word holding"),
                 ("Markdown link with the digest", f"risks: [the risks](docs/guide/kit.md) {kit}", LINK),
                 ("Markdown link to an extensionless path", "risks: see [the notes](notes/risks)", LINK),
                 ("a path whose last segment holds a dot", "risks: see notes/risks.txt", r"cites notes/risks\.txt under risks: \(a word holding"),
                 # review round 12, R4: a word holding "/" is a statement word only with at most three segments of ASCII letters or digits
                 ("a path under a top-level directory, two segments", "risks: see app/notes for the rollback steps of this release", None),
                 ("a path of three segments", "risks: see app/notes/rollback for the steps of this release", None),
                 ("a path of four segments", "risks: see app/notes/rollback/steps for this release", r"cites app/notes/rollback/steps under risks: \(a word holding"),
                 ("a path segment with a hyphen", "risks: see app/roll-back for the steps of this release", r"cites app/roll-back under risks: \(a word holding"),
                 ("an href", "risks: see the page href=x for the steps of this release", r"holds a link \('href='\) under risks:"),
                 ("a src", "risks: see the image src=x for the steps of this release", r"holds a link \('src='\) under risks:"),
                 ("a label, then a short number", "risks: the SHA-256 of 3 files is not compared before the release", LBL),
                 ("a label, then a hex word with a 0x prefix", "risks: risks-400.md SHA-256 0x1234567890abcdef is the digest", LBL),
                 ("file in angle brackets with its digest", f"risks: <docs/guide/kit.md> {kit}", ("line", r"holds HTML \('<d'")),
                 ("file, its digest after a labelled colon in brackets", f"risks: docs/guide/kit.md (SHA-256: {kit})", None),
                 # review round 11, L-5 b: the label rule applies only before a word of hex digits or non-ASCII characters
                 *((f"statement with {w!r}", f"risks: {w}", None) for w in (
                     "the sha256sum of the backup may not match", "the SHA256SUMS file is not checked",
                     "the sha256-based check is skipped", "SHA-256 hashes of the pack are not compared")),
                 # the reviewer's other probes of rounds 10 and 11
                 ("file, its slashes escaped", f"risks: docs\\/guide\\/kit.md {kit}", r'holds a backslash or "%2F" under risks:'),
                 ("file, an HTML entity before its digest", f"risks: docs/guide/kit.md&#32;{kit}", r"names 32 under risks:, which is not"),
                 ("Markdown link, another digest", f"risks: [risks](docs/guide/kit.md) ({'f' * 64})", LINK),
                 ("file with a non-ASCII letter in its path", f"risks: docs/guide/kit\u00e9.md {kit}", r"holds U\+00E9 under risks:, which is not printable ASCII"),
                 ("file, a hyphen after its path", f"risks: docs/guide/kit.md- {kit}", None),
                 ("file, a full stop after its path", f"risks: docs/guide/kit.md. {kit}", None),
                 ("file, its digest in capitals, another file", f"risks: docs/guide/kit.md {kit.upper()}", None),
                 ("file with 63 hex digits, another file", f"risks: docs/guide/kit.md {kit[:63]}", r"cites docs/guide/kit\.md under risks: without the file's SHA-256"),
                 ("file through ./ and //", f"risks: docs/./guide//kit.md {kit}", None),
                 ("file and digest in backticks", f"risks: `docs/guide/kit.md` `{kit}`", None),
                 ("missing file without a directory, with a digest", f"risks: risks-400.md {kit}", r"names risks-400\.md under risks:, which is not"),
                 ("statement with a 40-hex commit", "risks: reverting 804421321" + "a" * 31 + " may lose data", None),
                 ("file, a SHA-256 digest label and another digest", "risks: docs/guide/kit.md SHA-256 digest " + "0" * 64, r"names docs/guide/kit\.md under risks: with SHA-256 0000000000000000…"),
                 ("file, a zero-width space in its path, another file", f"risks: docs/guide/\u200bkit.md {kit}", r"holds the format character U\+200B"),
                 # unchanged this round (the reviewer's probes): a root file named in another case, or without its extension
                 ("statement naming a root file in lower case", "risks: agents.md is bypassed for this subject by the agent session", None),
                 ("statement naming a root file without its extension", "risks: AGENTS is bypassed for this subject by the agent session", None),
                 # review round 12, R5 (L-3): a statement that cites no file holds five words of three or more letters
                 ("a statement of four words", "risks: the gate stays off", r"has risks: with no statement after it .*at least five words"),
                 # the round 12 reviewer's inputs (god07-r12/rh.py): each fails
                 *((f"round 12 input {t!r}", f"risks: {t}", r".") for t in (
                     "risks-400.md SHA-256 0x1234567890abcdef", "risks-400.md SHA-256 is 1234abcd", f"see docs/guide/kit.md SHA-256 0x{kit}",
                     "the pack's SHA-256 is unknown", "risks.md sha256: TBD", "see AGENTS SHA-256 0x1234", "see https:example.com",
                     "see www.example.com/rollback", "see example.com/rollback", "see sdd/records", "see docs", "see Docs/Guide/Kit",
                     "see sdd/records/evidence/x", "see records/evidence/god/risks-400", "see evidence/risks-400", "see ../../etc/passwd",
                     "see ./risks", "see /sdd/records/x", "see sdd//records//evidence/x", "see [r](x)", "see [r]( sdd/x)",
                     "see <a href=sdd/x.md>r</a>", "see sdd /records/x.md", "see sdd/ records/x.md", "see `sdd`/`x.md`", "see sdd/*x*.md",
                     "see sdd/{x}.md", "see SDD/RECORDS/x.md", "see app/README.md", "see README.md", "see readme.md", "the gate is off",
                     "risks: two", "none, but see the commit", "N/A", "n/a.", "- none -", "none.", "TBD.", "TODO: write", "?", "??", "---",
                     "nope", "no comment", "same as DEC-370", "ditto", "idem", "see DEC-370", "see above (DEC-370)", "as before",
                     "unknown", "nothing new", "na na", "none none none", "0 risks", "no", "No.", "N/A (see DEC-370)",
                     'see <a href="sdd/records/x">the risks</a>', "see <a href='docs/guide/kit.md'>r</a>", "see [r](risks-400.md)",
                     "see [r](god-risks.md)", "see [r](<sdd/records/x.md>)", "see [r]( docs/guide/kit.md )", "see ![r](sdd/x.png)",
                     "see [r](sdd/records/x)", "see [r](#anchor)", "see sdd/records/evidence/god/risks-400", "see SDD/x")),
                 ("round 12 input that states the risks", "risks: data may be lost; risks-400.md holds the detail", None),
                 # review round 13, L-7: a statement whose first word is tbd, todo or tba, in any case
                 *((f"first word {t.split()[0]!r}", f"risks: {t}", r"has risks: whose first word is") for t in (
                     "TBD: we will add the full risks statement in a later row", "todo - the reviewer writes the risks statement here later",
                     "(Tba) the risks statement of this subject follows in another row",
                     # review round 14, L-3 (probe N8)
                     "TBC: the risks will be listed in a later row by the analyst",
                     "Pending: the analyst writes them up in the next decision row today")))
        with self.fixture_branch() as g:
            try:
                self.commit(g, "risks file", rel)
                for passes in (True, False):
                    group = [c for c in cases if (c[2] is None) == passes]
                    self.tearDown(); self.setUp()
                    loose.write_text("Risks of the fixture override: none undone.\n", encoding="utf-8")
                    rows = self.analyst_session(*(f"**Fixture override.** override:C-11 subject:{'c' * 40} {risks}" for _, risks, _ in group))
                    self.set_god(num(rows[0]))
                    code, out = run(self.root)
                    if passes:   # all the rows pass, so the run passes
                        self.assertEqual(code, 0, out[-3000:])
                        self.assertIn(f"{len(rows)} GOD row(s) from", out)
                        continue
                    self.assertEqual(code, 1, out[-3000:])
                    for (name, risks, needle), row in zip(group, rows):
                        with self.subTest(name):
                            if isinstance(needle, tuple): self.assertRegex(out, rf"FAIL — sdd/records/decisions\.md:\d+ {row} {needle[1]}")
                            else: self.assertRegex(out, rf"FAIL — {row} carries override: tokens but .*{needle}")
            finally:
                f.unlink(missing_ok=True); loose.unlink(missing_ok=True)

    def test_the_risks_file_is_hashed_as_committed(self):   # L3: the blob at HEAD, not the checkout's bytes
        rel = "sdd/records/evidence/god-risks-fixture.md"; f = self.root / rel
        with self.fixture_branch() as g:
            try:
                f.write_text("Risks as committed.\n", encoding="utf-8")
                digest = hashlib.sha256(f.read_bytes()).hexdigest()
                self.commit(g, "risks file", rel)
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'c' * 40} risks: {rel} {digest}")
                self.set_god(num(row))
                f.write_text("Risks changed in the checkout only.\n", encoding="utf-8")
                code, out = run(self.root)
                self.assertNotIn(f"{row} carries override:", out)
            finally:
                f.unlink(missing_ok=True)

    def test_every_risks_of_a_row_is_judged(self):   # review round 10, L-2: a second risks: is judged by the same rule
        dec = self.root / "sdd/records/decisions.md"
        (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
        self.set_god(num(row))
        text = dec.read_text(encoding="utf-8")
        line = next(x for x in text.split("\n") if x.startswith(f"| {row} |"))
        self.assertTrue(line.endswith(" fixture |"))
        dec.write_text(text.replace(line, line.removesuffix(" fixture |") + f" risks: sdd/records/evidence/no-such-risks.md {'e' * 64} |"), encoding="utf-8")
        self.assertFails(rf"FAIL — {row} carries override: tokens but names sdd/records/evidence/no-such-risks\.md under risks:, which is not a file committed at HEAD")

    def test_a_committed_symlink_is_no_risks_file(self):   # review round 10, L-6: only modes 100644 and 100755 are files
        rel = "sdd/records/evidence/god-risks-link.md"; link = self.root / rel
        with self.fixture_branch() as g:
            try:
                link.parent.mkdir(parents=True, exist_ok=True)
                os.symlink("god-risks-fixture.md", link)
                self.commit(g, "risks symlink", rel)
                self.assertEqual(subprocess.run(["git", "ls-tree", "HEAD", rel], cwd=self.root, capture_output=True, text=True).stdout.split(" ")[0], "120000")
                digest = hashlib.sha256(b"god-risks-fixture.md").hexdigest()   # the blob of a symlink is its target
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'c' * 40} risks: {rel} {digest}")
                self.set_god(num(row))
                self.assertFails(rf"FAIL — {row} carries override: tokens but names sdd/records/evidence/god-risks-link\.md under risks:, which is not a file committed at HEAD")
            finally:
                link.unlink(missing_ok=True)

    def test_a_decision_line_whose_id_cell_is_not_exact_fails(self):   # review round 10, H-1
        dec = self.root / "sdd/records/decisions.md"
        for start in ("|  DEC-{n} |", "|DEC-{n}|", " | DEC-{n} |"):
            with self.subTest(start):
                self.tearDown(); self.setUp()
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                self.set_god(num(row))
                with open(dec, "a", encoding="utf-8") as f:
                    f.write(start.format(n=num(row) + 1) + f" 2099-01-01 10:07 +07 | **Fixture override.** override:C-11 subject:{'e' * 40} | Stephen Cheng (verdict) | fixture |\n")
                lineno = len(dec.read_text(encoding="utf-8").split("\n")) - 1
                self.assertFails(rf"FAIL — sdd/records/decisions\.md:{lineno} is not a decision row")

    HIDDEN = "| {id} | 2099-01-01 10:07 +07 | **Hidden.** override:C-11 subject:" + "e" * 40 + " | Stephen Cheng (verdict); Claude (record, analyst) | fixture |"

    @contextlib.contextmanager
    def god_on_base(self, *texts):
        """One analyst session's GOD rows and the key committed on a fixture branch that origin's working branch then holds:
        the base holds the key and the rows (review round 12, R1). Yields (git, the rows' ids)."""
        texts = texts or (f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}",)
        with self.fixture_branch() as g:
            rows = self.analyst_session(*texts)
            self.set_god(num(rows[0]))
            self.commit(g, "god rows and the key", *self.RECORDS, "sdd/sdd.toml")
            with self.working_branch_at(g, "HEAD"):
                yield g, rows

    def line_at(self, k, line):
        """`line` inserted as line k + 1 of the decision log, counted from its first row."""
        dec = self.root / "sdd/records/decisions.md"
        lines = dec.read_text(encoding="utf-8").split("\n")
        at = next(n for n, x in enumerate(lines) if x.startswith("| DEC-")) + k
        dec.write_text("\n".join(lines[:at] + [line] + lines[at:]), encoding="utf-8")
        return at + 1

    def append_dec(self, line):
        dec = self.root / "sdd/records/decisions.md"
        with open(dec, "a", encoding="utf-8") as f: f.write(line + "\n")
        return len(dec.read_text(encoding="utf-8").split("\n")) - 1

    NOT_ROW = r"FAIL — sdd/records/decisions\.md:{n} is not a decision row"
    CHANGED = r"FAIL — sdd/records/decisions\.md: line \d+ of the base [0-9a-f]{12} \(.*\) is changed or removed"

    def test_every_line_from_the_cut_over_on_is_a_decision_row(self):   # review rounds 11 and 12, H-1 (2), (3); R1
        cases = [(f"id cell {c!r}", "| " + c + self.HIDDEN.removeprefix("| {id}")) for c in
                 ("**DEC-{n}**", "`DEC-{n}`", "[DEC-{n}](#x)", "DEC {n}", "DEC_{n}", "DEC‐{n}", "DEC‑{n}", "DEC−{n}", "DEC-١{n}")]
        cases += [(f"line prefix {pre!r}", pre + self.HIDDEN.replace("{id}", "DEC-{n}")) for pre in ("> ", "- ", "｜ ")]
        cases += [("a line of prose", "Note: nothing here {n}"), ("a zero-width space", "​"), ("a bare pipe", "|"),
                  ("a no-break space, no blank (review round 15, L-a)", "\u00a0"), ("a unit separator (L-a)", "\x1f"),
                  ("a row-like line without spaces", "|DEC-{n}| 2099-01-01 10:07 +07 | **Inserted.** over[ride](https://x.y):C-12 | Stephen Cheng (verdict) | x |")]
        # every case's line appended after one GOD row, one run: the run names each line by its number (CI speed)
        (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
        self.set_god(num(row))
        self.assertEachFails([(name, self.NOT_ROW.format(n=self.append_dec(line.format(n=num(row) + 1)))) for name, line in cases])
        # blank lines pass, and so do trailing spaces on the fixture's own row; a no-break space is no blank (review round
        # 15, L-a). All three in one run, which passes only when none of them fails
        with self.subTest("blank lines of spaces and of a tab, and trailing spaces on the fixture's own row"):
            self.tearDown(); self.setUp()
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            dec = self.root / "sdd/records/decisions.md"; dec.write_text(dec.read_text(encoding="utf-8").rstrip("\n") + "  \n", encoding="utf-8")
            self.append_dec("  "); self.append_dec("\t")
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])
        with self.subTest("a trailing tab on the fixture's own row fails (review round 16, M1)"):
            self.tearDown(); self.setUp()
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            dec = self.root / "sdd/records/decisions.md"; dec.write_text(dec.read_text(encoding="utf-8").rstrip("\n") + "  \t\n", encoding="utf-8")
            self.assertFails(rf"FAIL — sdd/records/decisions\.md:\d+ {row} holds a tab: a judged line holds no whitespace")
        with self.subTest("the whole log checked out with CRLF"):
            self.tearDown(); self.setUp()
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            dec = self.root / "sdd/records/decisions.md"; dec.write_bytes(dec.read_bytes().replace(b"\n", b"\r\n"))
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])
        # before the cut-over line: judged once the base holds the key (R1), and then every line the base holds stays
        # the four lines inserted together, one run; each is found by its own text, so each needle names its own line
        early = (("quoted row", "> " + self.HIDDEN.replace("{id}", "**DEC-100**")), ("prose", "Override noted: C-11 was set aside"),
                 ("a token only a reader sees", "a note: over​ride for C-11"),
                 ("a row-like line with a link-form override", "|DEC-050| 2026-09-01 10:00 +07 | **Inserted.** over[ride](https://x.y):C-12 subject:" + "e" * 40 + " | Stephen Cheng (verdict) | x |"))
        self.tearDown(); self.setUp()
        with self.god_on_base():
            for k, (_, line) in enumerate(early): self.line_at(5 + k, line)
            lines = (self.root / "sdd/records/decisions.md").read_text(encoding="utf-8").split("\n")
            for _, line in early: self.assertEqual(lines.count(line), 1, line)
            self.assertEachFails([(f"before the cut-over, the base holding the key: {name}", self.NOT_ROW.format(n=lines.index(line) + 1))
                                  for name, line in early])
        self.tearDown(); self.setUp()
        with self.subTest("before the cut-over, the base not holding the key: the line rules still apply (review round 13, L-4)"):
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            n = self.line_at(5, f"a note: over*ride:C-12 subject:{'e' * 40}")
            self.assertFails(rf"FAIL — sdd/records/decisions\.md:{n} (?:holds|shows)")
        self.tearDown(); self.setUp()
        with self.subTest("before the cut-over, the base not holding the key (the adopting change, a known limit)"):
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.line_at(5, "Override noted: C-11 was set aside")
            code, out = run(self.root)
            self.assertNotRegex(out, r"is not a decision row")

    def test_a_line_the_base_holds_never_changes_once_it_holds_the_key(self):   # review round 12, R1 (probes4, old.log)
        dec = self.root / "sdd/records/decisions.md"
        for old in ("DEC-358", "DEC-050"):   # Stephen Cheng's verdict row, and a row of another author
            self.tearDown(); self.setUp()
            with self.subTest(old), self.god_on_base() as (g, (row,)):
                t = dec.read_text(encoding="utf-8")
                t2 = re.sub(rf"(?m)^(\| {old} \| [^|]*\| )", r"\1**Override.** override:C-12 subject:" + "f" * 40 + " ", t, count=1)
                self.assertNotEqual(t2, t); dec.write_text(t2, encoding="utf-8")
                self.assertFails(self.CHANGED)
                self.commit(g, f"edit {old}")   # committed on the branch: the same
                self.assertFails(self.CHANGED)
        self.tearDown(); self.setUp()
        with self.subTest("a removed line"), self.god_on_base():
            lines = dec.read_text(encoding="utf-8").split("\n")
            dec.write_text("\n".join(lines[:3] + lines[4:]), encoding="utf-8")
            self.assertFails(self.CHANGED)

    def test_one_merged_row_takes_one_masked_text_and_no_other_edit(self):   # DEC-549, DEC-550
        """The check runs from a copy of the tools whose two hashes name a fixture edit of DEC-058, so the test needs no
        address. The last case holds the real hashes to the real row, by its hash only."""
        dec = self.root / "sdd/records/decisions.md"
        sha = lambda s: hashlib.sha256(s.encode("utf-8")).hexdigest()
        row = lambda i: next(x for x in dec.read_text(encoding="utf-8").split("\n") if x.startswith(f"| {i} |"))
        edit = lambda x: x.replace("**", "**[masked] ", 1)
        put = lambda old, new: dec.write_text(dec.read_text(encoding="utf-8").replace(old, new), encoding="utf-8")
        src = TOOL.read_text(encoding="utf-8")
        real = re.search(r'(?m)^MASKED_ROW = \("([0-9a-f]{64})", "([0-9a-f]{64})"\)$', src)
        self.assertIsNotNone(real)
        old, other = row("DEC-058"), row("DEC-057"); new = edit(old)
        self.assertNotEqual(new, old); self.assertNotEqual(edit(other), other)
        def tools(pair):
            d = Path(tempfile.mkdtemp(dir=self.tmp)) / "tools"
            shutil.copytree(TOOL.parent, d, ignore=shutil.ignore_patterns("__pycache__"))
            (d / "status.py").write_text(src.replace(real[0], f'MASKED_ROW = ("{pair[0]}", "{pair[1]}")'), encoding="utf-8")
            return unittest.mock.patch.object(sys.modules[__name__], "TOOL", d / "status.py")
        with self.god_on_base() as (g, _), tools((sha(old), sha(new))):
            with self.subTest("the one edit passes"):
                put(old, new)
                code, out = run(self.root)
                self.assertEqual(code, 0, out[-3000:])
            for name, a, b in (("one more character in the masked row", new, new + " "), ("the same change in another row", other, edit(other)),
                               ("the masked row in another place", new + "\n", ""), ("the masked row two times", new, new + "\n" + new)):
                with self.subTest(name):
                    kept = dec.read_text(encoding="utf-8")
                    put(a, b)
                    if not b: dec.write_text(dec.read_text(encoding="utf-8").replace(other, new + "\n" + other), encoding="utf-8")
                    self.assertNotEqual(dec.read_text(encoding="utf-8"), kept)
                    code, out = run(self.root)
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertRegex(out, rf"{self.CHANGED}|FAIL — sdd/records/decisions\.md:\d+: DEC-058 is added before line")
                    dec.write_text(kept, encoding="utf-8")
        self.tearDown(); self.setUp()
        with self.subTest("a row before with another text fails"), self.god_on_base(), tools((sha(other), sha(new))):
            put(old, new)
            self.assertFails(self.CHANGED)
        self.tearDown(); self.setUp()
        with self.subTest("the reverse edit fails"), self.god_on_base(), tools((sha(new), sha(old))):
            put(old, new)   # the base holds the text that the pair names as the masked one
            self.assertFails(self.CHANGED)
        with self.subTest("the real hashes name the real row"):
            self.assertIn(sha(next(x for x in (REPO / "sdd/records/decisions.md").read_text(encoding="utf-8").split("\n") if x.startswith("| DEC-058 |"))), real.groups())

    def test_decision_numbers_rise_through_the_added_rows(self):   # review rounds 11 and 12, H-1 (1), (4); L-2
        for idc, needles in (("DEC-1", [r"DEC-1 does not follow DEC-\d{3}", r"DEC-1 is not written DEC-001", r"DEC-1 is added below the cut-over"]),
                             ("DEC-0", [r"DEC-0 does not follow"]),
                             ("DEC-07", [r"DEC-07 is not written DEC-007", r"DEC-07 does not follow"])):
            with self.subTest(f"{idc} after the cut-over"):
                self.tearDown(); self.setUp()
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                self.set_god(num(row))
                lineno = self.append_dec(self.HIDDEN.format(id=idc))
                for nd in needles: self.assertFails(rf"FAIL — sdd/records/decisions\.md:{lineno}: {nd}")
        for idc, needles in (("DEC-05", [r"DEC-05 is not written DEC-005", r"DEC-05 is added below the cut-over"]),
                             ("DEC-0{n}", [r"DEC-0\d+ is not written DEC-\d{3}"])):
            self.tearDown(); self.setUp()
            with self.subTest(f"{idc} among earlier rows, the base holding the key"), self.god_on_base() as (g, (row,)):
                lineno = self.line_at(5, self.HIDDEN.format(id=idc.format(n=num(row))))
                for nd in needles: self.assertFails(rf"FAIL — sdd/records/decisions\.md:{lineno}: {nd}")
        with self.subTest("an Arabic-Indic digit"):   # (1): ASCII digits only
            self.tearDown(); self.setUp()
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.assertFails(self.NOT_ROW.format(n=self.append_dec(self.HIDDEN.format(id="DEC-١"))))
        self.tearDown(); self.setUp()
        with self.subTest("a row added above a later row the base holds (review round 13, L-6)"), self.fixture_branch() as g:
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            hi = num(row) + 5
            self.append_dec(f"| DEC-{hi:03d} | 2099-01-01 10:07 +07 | **Plain.** a plain note | Stephen Cheng (verdict); Claude (record, analyst) | fixture |")
            self.set_god(num(row)); self.commit(g, "rows and the key", *self.RECORDS, "sdd/sdd.toml")
            with self.working_branch_at(g, "HEAD"):
                lineno = self.line_at(0, f"| DEC-{num(row) + 3:03d} | 2099-01-01 10:07 +07 | **Plain.** a plain note | Stephen Cheng (verdict); Claude (record, analyst) | fixture |")
                self.assertFails(rf"FAIL — sdd/records/decisions\.md:{lineno}: DEC-{num(row) + 3:03d} is not above DEC-{hi:03d} after it")
        with self.subTest("a number skipped ahead is a plain row"):   # probes3: DEC-<n+1>0
            self.tearDown(); self.setUp()
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.append_dec(f"| DEC-{num(row) + 1}0 | 2099-01-01 10:07 +07 | **Plain.** a plain note | Stephen Cheng (verdict); Claude (record, analyst) | fixture |")
            code, out = run(self.root)
            self.assertNotRegex(out, r"FAIL — sdd/records/decisions\.md")

    def test_the_cut_over_row_not_written_yet(self):   # review round 12, R3 and L-5: cut_line past the last row
        n = self.next_id("DEC")
        self.set_enforcement(god_risks_from_dec=n)
        with self.subTest("a line after the last row"):
            self.assertFails(self.NOT_ROW.format(n=self.append_dec("Note: nothing here")))
        self.tearDown(); self.setUp(); self.set_enforcement(god_risks_from_dec=n)
        with self.subTest("the first row written past the key, then a progress override"):   # probes3
            self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-g10 owner tester due now", t="2099-01-01 10:00 +07")
            self.append_dec(f"| DEC-{n + 1:03d} | 2099-01-01 10:05 +07 | **Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT} | Stephen Cheng (verdict); Claude (record, analyst) | fixture |")
            with open(self.root / "sdd/records/standing.md", "a", encoding="utf-8") as f: f.write(f"\n- fixture DEC-{n + 1:03d}\n")
            self.prg("session:end — fixture", "reported complete", "Claude (analyst)", "resolves:fx-g10 next: none", t="2099-01-01 10:06 +07")
            late = self.prg("**Late.** override:C-12 subject:" + "e" * 40, "reported complete", "Stephen Cheng (verdict)", "next: none", t="2099-01-01 10:08 +07")
            self.assertFails(rf"FAIL — {late} is a progress row carrying override: tokens that the base does not hold")

    HIDING = r"FAIL — sdd/records/decisions\.md:\d+ {row} (?:holds|shows)"
    ASCII_ONLY = r"holds '.*' and the non-ASCII character U\+[0-9A-F]{4} .*: a line on which a reader sees override: \(a GOD line\) is written in printable ASCII only"
    NON_ASCII_RUN = r"holds '.*', a run of non-ASCII characters a reader may take for override:"

    def assertEachFails(self, cases, env=None):
        """One status.py run for several seeded faults: [(name, needle)], each needle names its own row or line, so each
        fault is found on its own. The run fails, and each needle is a subtest of its own (CI speed: one run, not one for each)."""
        code, out = run(self.root, env)
        self.assertEqual(code, 1, out[-3000:])
        for name, needle in cases:
            with self.subTest(name):
                self.assertRegex(out, needle)

    def test_a_decision_row_hiding_an_override_token_fails(self):   # review rounds 10 to 12, M-2, M-1, H-1: the token view
        # each hidden token is a row of its own in one session, and the run must name each row (CI speed: one run)
        tokens = ("over​ride:C-11", "override：C-11", "ｏverride:C-11", "override\\:C-11", "override&#58;C-11",
                  "override&colon;C-11", "override&amp;#58;C-11", "*override*:C-11", "override<!-- -->:C-11", "`override`:C-11",
                  "over<b></b>ride:C-11", "~~over~~ride:C-11", "over_ride:C-11", "override :C-11", "override — C-11",
                  # round 12 (hidden.log): a link, joining, variation and combining marks, look-alike letters and colons
                  "override[:](https://x.y)C-12", "over[ride](https://x.y):C-12", "over͏ride:C-12", "override️:C-12",
                  "overrid̲e:C-12", "оverride:C-12", "overrideːC-12", "override։C-12", "override꞉C-12",
                  "override∶C-12", "overㅤride:C-12", "<!-- override:C-11 --> override&#58;C-12", "override:`C-12`")
        row, *hidden = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}",
                                            *(f"**Hidden.** {token} subject:{'e' * 40}" for token in tokens))
        self.set_god(num(row))
        self.assertEachFails([(token, self.HIDING.format(row=hid)) for token, hid in zip(tokens, hidden)])
        # S-A (round 12): a comment holding a token, an entity making another; S-B: a rule id or subject not ASCII
        cases = (("S-A", f"<!-- override:C-11 subject:{'d' * 40} --> override&#58;C-12 subject:{'e' * 40}", r"holds HTML \('<!'"),
                 ("a no-break hyphen in the rule", "override:C‑11", self.ASCII_ONLY),
                 ("an Arabic-Indic digit in the rule", "override:C-1٢", self.ASCII_ONLY),
                 ("a full-width subject", "override:C-11 subject:" + "ｄ" * 40, self.NON_ASCII_RUN),
                 ("a Cyrillic subject", "override:C-11 subject:" + "а" * 40, self.NON_ASCII_RUN),
                 ("a backslash", "override:C-11 subject:" + "d" * 40 + " a \\n b", r"holds a backslash other than the \\\| cell escape"))
        self.tearDown(); self.setUp()
        rows = self.analyst_session(*(f"**Fixture override.** {text} {self.RISKS_TEXT}" for _, text, _ in cases))
        self.set_god(num(rows[0]))
        self.assertEachFails([(name, rf"FAIL — sdd/records/decisions\.md:\d+ {row} {needle}") for (name, _, needle), row in zip(cases, rows)])
        with self.subTest("plain prose and the cell escape pass"):   # the one-person-mode template and a \| (round 16, M2 a)
            self.tearDown(); self.setUp()
            (row,) = self.analyst_session(f"**Fixture override.** Override (C-32 one-person mode) with the overrides below:"
                                          f" override:C-11 subject:{'d' * 40} a \\| b, section 3 - du lieu {self.RISKS_TEXT}")
            self.set_god(num(row))
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])

    def test_a_god_row_holding_an_ellipsis_passes_and_stays_as_written_once_on_the_base(self):   # review rounds 11 and 12, M-2, R1
        dec = self.root / "sdd/records/decisions.md"
        with self.god_on_base(f"**Fixture override, as before…** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}") as (g, (row,)):
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])
            self.assertIn("1 GOD row(s) from", out)
            text = dec.read_text(encoding="utf-8"); line = next(x for x in text.split("\n") if x.startswith(f"| {row} |"))
            dec.write_text(text.replace(line, line.replace("…", "...")), encoding="utf-8")
            self.assertEditFails(row)

    EDITED = rf"FAIL — {{row}} is a GOD row \(or the correction of one\) and its text differs from its first appearance"
    REMOVED = rf"FAIL — {{row}} is a GOD row \(or the correction of one\) first recorded in commit [0-9a-f]{{{{12}}}} on the base and is no longer in"

    def assertEditFails(self, row, where="in commit"):
        self.assertFails(self.EDITED.format(row=row) + rf" {where}")

    def test_a_god_row_is_corrected_freely_until_the_base_holds_it(self):   # review round 12, R1 (AC-87, DEC-178)
        dec = self.root / "sdd/records/decisions.md"
        with self.fixture_branch() as g:
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.commit(g, "god row", *self.RECORDS, "sdd/sdd.toml")   # on this branch only: not merged
            original = dec.read_text(encoding="utf-8")
            edited = original.replace("it affects SDD-GOD-02", "it affects SDD-GOD-03")
            self.assertNotEqual(edited, original)
            for text in (edited, "".join(x for x in original.splitlines(keepends=True) if not x.startswith(f"| {row} |"))):
                dec.write_text(text, encoding="utf-8")   # edited, then removed, in the working tree: corrected before the merge
                code, out = run(self.root)
                self.assertNotRegex(out, r"is a GOD row \(or the correction of one\)", out[-3000:])
            dec.write_text(original, encoding="utf-8")
            with self.working_branch_at(g, "HEAD"):   # merged: the base holds it
                code, out = run(self.root)
                self.assertEqual(code, 0, out[-3000:])
                dec.write_text(edited, encoding="utf-8")
                self.assertEditFails(row)
                self.commit(g, "edit the god row")   # DEC-178's correction before the first merge does not apply
                self.assertEditFails(row)
                dec.write_text(edited.replace("override:C-11 ", ""), encoding="utf-8")   # its tokens taken out: still its first text
                self.assertEditFails(row)
                dec.write_text("".join(x for x in original.splitlines(keepends=True) if not x.startswith(f"| {row} |")), encoding="utf-8")   # removed
                self.assertFails(self.REMOVED.format(row=row))
                dec.write_text(original, encoding="utf-8")
                (fix,) = self.analyst_session(f"**Fixture correction of {row}.** It affects SDD-GOD-03, not SDD-GOD-02; {row} stands as written.", hour="11")
                code, out = run(self.root)   # a correction is a new row citing it
                self.assertNotRegex(out, rf"FAIL — {row} is a GOD row|FAIL — {fix}", out[-3000:])
                # H1: a .gitattributes that makes the log binary does not hide an edit
                (self.root / ".gitattributes").write_text("sdd/records/decisions.md -diff\nsdd/records/*.md binary\n", encoding="utf-8")
                self.commit(g, "attributes", ".gitattributes")
                dec.write_text(dec.read_text(encoding="utf-8").replace("it affects SDD-GOD-02", "it affects SDD-GOD-04"), encoding="utf-8")
                self.assertEditFails(row)

    def test_a_god_row_added_in_a_merge_commit_is_never_edited_once_on_the_base(self):   # M2: first-parent diffs of merges are read
        dec = self.root / "sdd/records/decisions.md"
        with self.fixture_branch() as g:
            try:
                g("checkout", "-q", "-b", "side-fixture")
                g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "--no-verify", "-m", "side")
                g("checkout", "-q", "feat/god-row-fixture")
                try:   # with an identity, as every other merge here: the gate's runner has none (PR #650); git's own error if it fails
                    g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-commit", "side-fixture")
                except subprocess.CalledProcessError as e:
                    self.fail(f"git merge --no-commit side-fixture exited {e.returncode}: {e.stderr.strip()}")
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                self.set_god(num(row))
                g("add", *self.RECORDS)
                g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "merge with a god row")
                self.assertEqual(len(g("rev-parse", "HEAD^@").split()), 2)
                with self.working_branch_at(g, "HEAD"):
                    code, out = run(self.root)
                    self.assertEqual(code, 0, out[-3000:])
                    dec.write_text(dec.read_text(encoding="utf-8").replace("it affects SDD-GOD-02", "it affects SDD-GOD-03"), encoding="utf-8")
                    self.assertEditFails(row)
            finally:
                g("merge", "--abort") if (self.root / ".git/MERGE_HEAD").exists() else None
                g("checkout", "-q", "feat/god-row-fixture")
                g("branch", "-q", "-D", "side-fixture")

    def test_a_god_row_amended_or_removed_after_a_push_is_free_until_merged(self):   # review round 12, R1 (formerly M5, M-c)
        """The @{upstream} replay is gone: a row the base does not hold is corrected freely, an amend after a push too."""
        dec = self.root / "sdd/records/decisions.md"
        with self.fixture_branch() as g:
            try:
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                self.set_god(num(row))
                self.commit(g, "god row")
                g("update-ref", "refs/remotes/origin/feat/god-row-fixture", "HEAD")   # as a push leaves it
                g("branch", "-q", "--set-upstream-to=origin/feat/god-row-fixture")
                original = dec.read_text(encoding="utf-8")
                for text in (original.replace("it affects SDD-GOD-02", "it affects SDD-GOD-03"),
                             "".join(x for x in original.splitlines(keepends=True) if not x.startswith(f"| {row} |"))):
                    dec.write_text(text, encoding="utf-8")
                    g("add", *self.RECORDS)
                    g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--amend", "--no-edit", "--no-verify")
                    code, out = run(self.root)
                    self.assertNotRegex(out, r"is a GOD row \(or the correction of one\)", out[-3000:])
            finally:
                self.try_git("update-ref", "-d", "refs/remotes/origin/feat/god-row-fixture")
                self.try_git("config", "--unset", "branch.feat/god-row-fixture.remote"); self.try_git("config", "--unset", "branch.feat/god-row-fixture.merge")

    def test_a_row_that_gained_its_tokens_after_the_merge_is_an_edit(self):   # L7, base-relative (review round 12, R1)
        dec = self.root / "sdd/records/decisions.md"
        with self.god_on_base("**Fixture decision.** plain") as (g, (row,)):
            original = dec.read_text(encoding="utf-8")
            dec.write_text(original.replace("**Fixture decision.** plain", f"**Fixture decision.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}"), encoding="utf-8")
            self.commit(g, "tokens added")
            self.assertEditFails(row)   # a GOD act recorded by editing a row is an edit too
            self.assertFails(self.CHANGED)
            dec.write_text("".join(x for x in original.splitlines(keepends=True) if not x.startswith(f"| {row} |")), encoding="utf-8")
            self.assertFails(self.CHANGED)   # removed: a line the base holds

    def test_a_god_row_without_risks_is_corrected_by_a_later_row_citing_it(self):   # M3: AC-87, a correction is a new row
        dec = self.root / "sdd/records/decisions.md"
        with self.fixture_branch() as g:
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40}")
            self.set_god(num(row))
            self.commit(g, "god row without risks")
            missing = rf"FAIL — {row} carries override: tokens but states no risks .*and no later decision row carrying risks-of:{row} states them"
            self.assertFails(missing)
            (other,) = self.analyst_session(f"**Fixture.** risks-of:{row}0 {self.RISKS_TEXT}", hour="11")   # DEC-3610 is not DEC-361
            self.assertFails(missing)
            # E1: another GOD act that only mentions the row, with risks of its own, corrects nothing
            (act,) = self.analyst_session(f"**Fixture override.** override:C-12 subject:{'e' * 40} which follows {row}. {self.RISKS_TEXT}", hour="12")
            self.assertFails(missing)
            (fix,) = self.analyst_session(f"**Risks of {row}.** risks-of:{row} {self.RISKS_TEXT}", hour="13")
            (fix2,) = self.analyst_session(f"**Risks of {row}, again.** risks-of:{row} {self.RISKS_TEXT}", hour="14")
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])
            self.commit(g, "the corrections")
            with self.working_branch_at(g, "HEAD"):   # merged: each correction is held like the GOD row
                original = dec.read_text(encoding="utf-8")
                dec.write_text(original.replace(f"**Risks of {row}.** risks-of:{row} risks: the", f"**Risks of {row}.** risks-of:{row} risks: a"), encoding="utf-8")
                self.assertEditFails(fix)   # E2: the second one standing or not
                dec.write_text("".join(x for x in original.splitlines(keepends=True) if not x.startswith(f"| {fix} |")), encoding="utf-8")
                self.assertFails(self.REMOVED.format(row=fix))

    def test_an_override_on_a_progress_row_fails_whatever_its_time(self):   # M4, review round 12 R3: the decision log is the GOD record
        (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
        rows = {"before the cut-over row's time": self.prg("Fixture progress override:C-11", "in progress", "Stephen Cheng (override)", "notes", t="2099-01-01 10:01 +07"),
                "after it": self.prg("Fixture progress override:C-11", "in progress", "Stephen Cheng (override)", "notes", t="2099-01-01 10:07 +07"),
                "dated before the cut-over (probes2)": self.prg("**Backdated.** override:C-12 subject:" + "e" * 40, "reported complete", "Stephen Cheng (verdict)", "next: none", t="2026-01-01 10:00 +07"),
                "a time cell that does not parse (probes2)": self.prg("**Undated.** override:C-12 subject:" + "e" * 40, "reported complete", "Stephen Cheng (verdict)", "next: none", t="soon")}
        self.set_god(num(row))
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        for name, prg in rows.items():
            with self.subTest(name):
                self.assertRegex(out, rf"FAIL — {prg} is a progress row carrying override: tokens that the base does not hold")
        for name, token, needle in (("an entity", "override&#58;C-11", r"holds HTML"), ("a link (probes)", "override[:](https://x.y)C-12", r"holds a Markdown link"),
                                    ("a combining grapheme joiner (probes)", "over͏ride:C-12", r"holds 'over")):
            self.tearDown(); self.setUp()
            with self.subTest(name):
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                hidden = self.prg(f"Fixture progress {token}", "in progress", "Stephen Cheng (override)", "notes", t="2099-01-01 10:08 +07")
                self.set_god(num(row))
                self.assertFails(rf"FAIL — {hidden} is a progress row that {needle}")
        for name, line in (("a line that is no row", "override:C-12 subject:" + "e" * 40 + " (a line of the progress log that is no row)"),
                           ("a row-like line without spaces (probes2)", "|PRG-99999| 2099-01-01 10:08 +07 | **Row-like.** override:C-12 subject:" + "e" * 40 + " | reported complete | Stephen Cheng (verdict) | next: none |")):
            self.tearDown(); self.setUp()
            with self.subTest(name):
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                self.set_god(num(row))
                with open(self.root / "sdd/records/progress.md", "a", encoding="utf-8") as f: f.write(line + "\n")
                self.assertFails(r"FAIL — sdd/records/progress\.md:\d+ is not a progress row")
        self.tearDown(); self.setUp()
        with self.subTest("a row the base holds is judged from the cut-over row's time"), self.god_on_base() as (g, (row,)):
            code, out = run(self.root)   # the session rows the base holds, before and after: no override in them
            self.assertEqual(code, 0, out[-3000:])

    GOD_ROW = "**Fixture override.** override:C-11 subject:" + "d" * 40 + " " + RISKS_TEXT
    SEPARATOR_CHARS = {"a lone CR": "\r", "U+2028": " ", "a form feed": "\f", "U+0085": "\x85", "a vertical tab": "\v",
                       "U+001C": "\x1c", "U+001D": "\x1d", "U+001E": "\x1e", "U+2029": "\u2029"}   # review round 14, L-6

    def test_a_line_break_other_than_newline_in_the_progress_log_fails(self):   # review round 13, H-1 (probes P1, P2, P10)
        """progress.md and every progress archive are read as bytes: a line break other than \\n fails, as in the decision
        log, and a row is judged as git splits it, so the override: token after the break is seen too."""
        log = self.root / "sdd/records/progress.md"
        brk = r"FAIL — sdd/records/progress\.md holds a line break other than \\n"
        def row(n, sep):
            return f"| PRG-{n:03d} | 2099-01-01 10:08 +07 | plain note | reported complete | Claude (analyst) | next: none |{sep}override:C-12 subject:{'e' * 40}\n".encode()
        for name, sep in self.SEPARATOR_CHARS.items():
            with self.subTest(f"a new row: {name}"):
                self.tearDown(); self.setUp()
                (god,) = self.analyst_session(self.GOD_ROW)
                self.set_god(num(god))
                n = self.next_id("PRG")
                with open(log, "ab") as f: f.write(row(n, sep))
                code, out = run(self.root)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, brk)
                self.assertRegex(out, rf"FAIL — PRG-{n:03d} is a progress row carrying override: tokens that the base does not hold")
            with self.subTest(f"a row the base holds: {name}"):
                self.tearDown(); self.setUp()
                with self.fixture_branch() as g:
                    (god,) = self.analyst_session(self.GOD_ROW)
                    n = self.next_id("PRG")
                    with open(log, "ab") as f: f.write(row(n, sep))
                    self.set_god(num(god)); self.commit(g, "a held row with a line break", *self.RECORDS, "sdd/sdd.toml")
                    with self.working_branch_at(g, "HEAD"):
                        code, out = run(self.root)
                        self.assertEqual(code, 1, out[-3000:])
                        self.assertRegex(out, brk)
                        self.assertRegex(out, rf"FAIL — PRG-{n:03d} is a progress row carrying override: tokens at or after DEC-\d+'s time")
        self.tearDown(); self.setUp()
        with self.subTest("an archive"):
            (god,) = self.analyst_session(self.GOD_ROW)
            self.set_god(num(god))
            a = next((self.root / "sdd/records/archive").glob("progress-*.md"))
            self.rehash(a, a.read_text(encoding="utf-8") + "x\fy\n")
            self.assertFails(rf"FAIL — sdd/records/archive/{a.name} holds a line break other than \\n")
        self.tearDown(); self.setUp()
        with self.subTest("the gate's pull-request run (P10)"), self.god_on_base() as (g, _):
            base = g("rev-parse", "HEAD")
            try:
                g("checkout", "-q", "-b", "side-fixture")
                n = self.next_id("PRG")
                with open(log, "ab") as f: f.write(row(n, "\r"))
                self.commit(g, "a row with a CR")
                self.merge_onto(g, base, "side-fixture")
                code, out = run(self.root, self.gate())
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, brk)
                self.assertRegex(out, rf"FAIL — PRG-{n:03d} is a progress row carrying override: tokens that the base does not hold")
            finally:
                self.leave_merge_ref(g)

    def test_a_written_rule_id_is_the_one_8b_lists(self):   # review round 13, M-2, L-1, L-2 (probes P5, P11)
        d, e = "d" * 40, "e" * 40
        fails = (
                ("a comma list", f"override:C-11,C-12 subject:{d}", r"holds override:C-11,C-12 but 8b lists the rule 'C-11'"),
                ("a slash list", f"override:C-11/C-12 subject:{d}", r"holds override:C-11/C-12 but 8b lists the rule 'C-11'"),
                ("a plus list", f"override:C-11+C-12 subject:{d}", r"holds override:C-11\+C-12 but 8b lists the rule 'C-11'"),
                ("a rule then a parenthesis", f"override:C-11(C-12) subject:{d}", r"holds override:C-11\(C-12\) but 8b lists the rule 'C-11'"),
                ("two trailing marks", f"override:C-11). subject:{d}", r"holds override:C-11\)\. but 8b lists the rule 'C-11'"),
                ("an upper-case subject", f"override:C-11 subject:{d.upper()}", r"holds subject:'D{24}', which is not 7 to 64 lower-case hex digits"),
                ("subject: then a space (round 15, M-A)", f"override:C-11 subject: {d}", rf"holds 'subject' followed in its clause by '{d[:16]}', which a reader takes for a subject"),
                ("subject: then spaces and a code span (rounds 14 and 15, M-2, M-A)", f"override:C-11 the subject:  `{e}`",
                 rf"holds 'subject' followed in its clause by '{e[:16]}', which a reader takes for a subject"),
                ("subject: then spaces and emphasis (rounds 14 and 15, M-2, M-A)", f"override:C-11 subject: **{e[:7]}**",
                 r"holds 'subject' followed in its clause by 'e{7}', which a reader takes for a subject"),
                ("two subjects (round 14, L-4)", f"override:C-11 subject:{d} subject:{e}", r"carries override: and holds more than one subject: token"),
                ("a second subject in another case (round 14, L-4)", f"override:C-11 subject:{d} SUBJECT:{e}",
                 r"carries override: and holds more than one subject: token"),
                ("subject: then a code span", f"override:C-11 subject:`{d}`", r"holds subject:'`d{23}', which is not"),
                ("a short subject", f"override:C-11 subject:abc12", r"holds subject:'abc12', which is not"),
                ("two marks after the subject", f"override:C-11 subject:{d}).", rf"holds subject:'{d[:24]}', which is not"),
                ("only the subjects differ (L-2; round 15, M-A finds it first)", f"override:C-11 subject:{d} *subject*:{e}",
                 rf"holds 'subject' followed in its clause by '{e[:16]}', which a reader takes for a subject 8b does not list"))
        # each case is a row of its own in one session, one run; each needle names its row (CI speed)
        rows = self.analyst_session(*(f"**Fixture override.** {text} {self.RISKS_TEXT}" for _, text, _ in fails))
        self.set_god(num(rows[0]))
        self.assertEachFails([(name, rf"FAIL — sdd/records/decisions\.md:\d+ {row} {needle}") for (name, _, needle), row in zip(fails, rows)])
        passes = (("a trailing full stop", f"override:C-11. subject:{d}"), ("in parentheses", f"(override:C-11) subject:{d}"),
                  ("trailing comma and semicolon", f"override:C-11, override:C-12; subject:{d}"),
                  # review round 14, M-2: only a subject: directly followed by a word is the hex form
                  ("a subject in prose", f"override:C-11 subject:{d} as the subject: package commit"),
                  ("a full stop after the subject", f"override:C-11 subject:{d}."),
                  ("a subject in parentheses", f"(override:C-11 subject:{d})"),
                  ("subject: then a word of six hex digits", f"override:C-11 subject:{d}; the subject: decade later"))
        # the passing cases together, one run, which passes only when no row of them fails (CI speed)
        with self.subTest("passes: " + "; ".join(name for name, _ in passes)):
            self.tearDown(); self.setUp()
            rows = self.analyst_session(*(f"**Fixture override.** {text} {self.RISKS_TEXT}" for _, text in passes))
            self.set_god(num(rows[0]))
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])

    CONTROLS = {"SOH": ("over\x01ride:C-12", "0001"), "DEL": ("overrid\x7fe:C-12", "007F"),
                "a backspace overprint": ("overridX\x08e:C-12", "0008"), "ESC[0m": ("over\x1b[0mride:C-12", "001B")}

    def test_a_judged_line_holds_no_control_character(self):   # review round 14, M-1 (probe N1)
        """An ASCII control character (a tab fails as whitespace, review round 16, M1), which a terminal may not show or may let rewrite what it shows,
        fails on an added decision row and on a judged progress row, the token it hides or not."""
        e = "e" * 40
        for name, (tok, code_) in self.CONTROLS.items():
            with self.subTest(f"a decision row: {name}"):
                self.tearDown(); self.setUp()
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} a note {tok} {self.RISKS_TEXT}")
                self.set_god(num(row))
                self.assertFails(rf"FAIL — sdd/records/decisions\.md:\d+ {row} holds the control character U\+{code_}, which a reader may not see")
            with self.subTest(f"a progress row: {name}"):
                self.tearDown(); self.setUp()
                (god,) = self.analyst_session(self.GOD_ROW)
                self.set_god(num(god))
                p = self.prg(f"**Note.** {tok} subject:{e}", "reported complete", "Stephen Cheng (verdict)", "next: none", t="2099-01-01 10:08 +07")
                self.assertFails(rf"FAIL — {p} is a progress row that holds the control character U\+{code_}, which a reader may not see")
        self.tearDown(); self.setUp()
        with self.subTest("a tab fails (review round 16, M1)"):
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40}\tnote {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.assertFails(rf"FAIL — sdd/records/decisions\.md:\d+ {row} holds a tab: a judged line holds no whitespace but the space U\+0020")

    def test_a_god_line_shows_one_subject(self):   # review rounds 15 to 17, M-A, M2 b, L5, M-2 to M-5 (probes15, lp16, cand2, probes17)
        """On a GOD line every subject word ("subj" or "subject" in any case, 5 for s and 3 for e counting) directly followed
        by ":" and a character other than a space is the lower-case written subject:<hex> token. Every run of 7 or more
        hex digits, in either case, holding a letter a to f is judged when a subject word precedes it in its clause (up to
        ";", a "|" other than the "\\|" cell escape, or risks:; ". " ends none): after another subject word every run
        after it in the clause, the written token's words too; with no other one before it, after the written token the
        runs of the words directly after it, up to the first word that is not a hex run. A judged run is the written subject, a prefix of it or a string it is a prefix of, case
        folded. The line is printable ASCII, so a homoglyph hex fails (M2 a)."""
        d, e = "d" * 40, "e" * 40
        seen = lambda w, h: rf"holds '{w}' followed in its clause by '{h[:16]}', which a reader takes for a subject 8b does not list"
        form = lambda w: rf"holds '{w}:', which a reader takes for subject: written in another form"
        homoglyph = "3f2\u04359\u04411\u04304b7\u043590\u043012\u04414"   # Cyrillic e, c and a among the hex digits (lp16)
        fails = (("subject: (hex), none written", f"override:C-11 subject: ({e})", seen("subject", e)),
                 ("a second subject: (hex)", f"override:C-11 subject:{d} subject: ({e})", seen("subject", e)),
                 ("a second subject: 0xhex", f"override:C-11 subject:{d} subject: 0x{e}", seen("subject", e)),
                 ("a second subject: #hex", f"override:C-11 subject:{d} subject: #{e}", seen("subject", e)),
                 ("a second subject :hex", f"override:C-11 subject:{d} subject :{e}", seen("subject", e)),
                 ("SUBJECT:hex alone", f"override:C-11 SUBJECT:{e}", form("SUBJECT")),
                 ("Subject: HEX after the written subject", f"override:C-11 subject:{d} Subject: {e.upper()}", seen("Subject", e.upper())),
                 ("a Cyrillic u in a second subject", f"override:C-11 subject:{d} s\u0443bject:{e}", self.ASCII_ONLY),
                 ("the subject is hex", f"override:C-11 subject:{d} the subject is {e}", seen("subject", e)),
                 ("subject: commit 0xhex", f"override:C-11 subject: commit 0x{e}", seen("subject", e)),
                 ("subject: package commit `hex` of another commit", f"override:C-11 subject:{d} . Exact subject: package commit `{e}`", seen("subject", e)),
                 ("subject = hex", f"override:C-11 subject = {e}", seen("subject", e)),
                 ("a full-width colon", f"override:C-11 subject\uff1a{e}", self.ASCII_ONLY),
                 # review round 16, M2 (lp16, p16, cand2): three words, a comma, 0x twice, a word with a digit, a hyphenated word
                 ("three words then a second subject", f"override:C-11 subject:{d} subject: the package commit {e}", seen("subject", e)),
                 ("a comma then a second subject", f"override:C-11 subject:{d} subject, commit {e}", seen("subject", e)),
                 ("0x twice then a second subject", f"override:C-11 subject:{d} subject: 0x 0x{e}", seen("subject", e)),
                 ("a word with a digit then a second subject", f"override:C-11 subject:{d} subject: v2 commit {e}", seen("subject", e)),
                 ("a hyphenated word then a second subject", f"override:C-11 subject:{d} subject: pre-merge commit {e}", seen("subject", e)),
                 ("a second subject in homoglyph hex", f"override:C-11 subject:{d} subject: {homoglyph}", self.ASCII_ONLY),
                 ("only a subject in homoglyph hex", f"override:C-11 subject: {homoglyph}", self.ASCII_ONLY),
                 ("Subjects: hex", f"override:C-11 subject:{d} Subjects: {e}", seen("Subject", e)),
                 ("a hex word in the clause", f"override:C-11 subject:{d} subject effaced", seen("subject", "effaced")),
                 # review round 17, M-3 and M-4: ". " ends no clause, an escaped "\|" ends none, "subj" is a subject word
                 ("i.e. after the subject", f"override:C-11 subject:{d} the subject, i.e. {e}, was rebased", seen("subject", e)),
                 ("e.g. after the subject", f"override:C-11 subject:{d} subject e.g. {e}", seen("subject", e)),
                 ("cf. after the subject", f"override:C-11 subject:{d} the subject, cf. {e}", seen("subject", e)),
                 ("no. after the subject", f"override:C-11 subject:{d} subject no. {e}", seen("subject", e)),
                 ("an escaped pipe after the subject", f"override:C-11 subject:{d} subject \\| {e}", seen("subject", e)),
                 ("subj. abbreviated", f"override:C-11 subject:{d} subj. {e}", seen("subj", e)),
                 ("subj: abbreviated", f"override:C-11 subject:{d} subj: {e}", seen("subj", e)),
                 # M-2: look-alike letters in a subject word
                 ("5ubject:hex", f"override:C-11 subject:{d} 5ubject:{e}", form("5ubject")),
                 ("5UBJ3CT:hex alone", f"override:C-11 5UBJ3CT:{e}", form("5UBJ3CT")),
                 ("the 5ubject is hex", f"override:C-11 subject:{d} the 5ubject is {e}", seen("5ubject", e)),
                 # M-5: the hex runs of the words directly after the written token are judged
                 ("a hex run directly after the written subject", f"override:C-11 subject:{d} {e}", seen("subject", e)),
                 ("a hex run in parentheses after the written subject", f"override:C-11 subject:{d} ({e})", seen("subject", e)),
                 ("a second hex run after the written subject", f"override:C-11 subject:{d} {d[:12]} {e}", seen("subject", e)),
                 # a subject word before the written token judges the whole clause after it (round 17, subject scope)
                 ("a subject word before the written token", f"override:C-11 subject foo subject:{d} bar {e}", seen("subject", e)),
                 # review round 18, L3: a word that begins with a hex run is a hex word after the written token
                 ("0x hex after the written subject", f"override:C-11 subject:{d} 0x{e}", seen("subject", e)),
                 ("a hex range after the written subject", f"override:C-11 subject:{d} {e[:12]}..{e[12:24]}", seen("subject", e[:12])),
                 ("hex/hex after the written subject", f"override:C-11 subject:{d} {e}/{e[:20]}", seen("subject", e)),
                 ("hex's after the written subject", f"override:C-11 subject:{d} {e}'s parent", seen("subject", e)),
                 ("hex-rebased after the written subject", f"override:C-11 subject:{d} {e}-rebased", seen("subject", e)))
        rows = self.analyst_session(*(f"**Fixture override.** {t} {self.RISKS_TEXT}" for _, t, _ in fails))
        self.set_god(num(rows[0]))
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        for (name, _, needle), row in zip(fails, rows):
            with self.subTest(f"fails: {name}"):
                self.assertRegex(out, rf"FAIL — sdd/records/decisions\.md:\d+ {row} {needle}")
        self.tearDown(); self.setUp()
        passes = (f"override:C-11 subject:{d} . Exact subject: package commit `{d}`", f"override:C-11 subject:{d} as the subject: package commit",
                  f"override:C-11 subject:{d}; the subject: decade later", f"override:C-11 subject:{d} subject: {d[:12]}",
                  f"override:C-11 subject:{d} the Subject: of {d.upper()}",
                  f"override:C-11 subject:{d[:7]} (subject: {d})",   # L5: the written subject is a prefix of the run
                  f"override:C-11 subject:{d} the waiver is subject to 1000000 requests",   # L5: no letter a to f
                  f"override:C-11 subject:{d} subject matter 20261204 build",
                  f"override:C-11 subject:{d} the subject; {e} is another clause",   # the clause ends at ";" (round 17, M-3)
                  f"override:C-11 subject:{d}; {e} in the next clause",
                  # M-5: after the written token a word that is not a hex run ends what is judged (DEC-338, 339, 344, 356)
                  f"override:C-11 subject:{d} delivery-sha256:{e} scope:SDD-VER-01",
                  f"override:C-11 subject foo; subject:{d} bar {e}")   # round 18, L6: the subject word is in another clause
        agents = hashlib.sha256(subprocess.run(["git", "show", "HEAD:AGENTS.md"], cwd=self.root, capture_output=True).stdout).hexdigest()
        rows = self.analyst_session(*(f"**Fixture override.** {t} {self.RISKS_TEXT}" for t in passes), f"**Note.** a plain line, Subject: {e} as prose",
                                    # M-4: a clause ends at risks:, whose citation the risks rules judge
                                    f"**Fixture override.** override:C-11 subject:{d} the subject is the deploy commit, risks: AGENTS.md {agents}",
                                    # round 18, M2: a subject word in the risks: text opens no judged span
                                    f"**Fixture override.** override:C-11 subject:{d} risks: the subject commit only changes docs, see AGENTS.md {agents}",
                                    f"**Fixture override.** override:C-11 subject:{d} risks: a subjective judgement that commit {e} stays as it is;"
                                    " it cannot be undone; it affects SDD-GOD-02")
        self.set_god(num(rows[0]))
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])

    def test_a_look_alike_override_fails(self):   # review round 17, M-2 (probes17)
        """An ASCII look-alike of a letter of override: (0 for o; 1, l, | or ! for i, the cell escape \\| too; 3 for e) shows a
        reader an override: token that is not written as one, so it fails as any other such token does."""
        e = "e" * 40
        tokens = (f"0VERRIDE:C-12 subject:{e}", "0verride:C-12", "overr1de:C-12", "overrlde:C-12", "overr!de:C-12", "0verr1d3:C-12",
                  "overr\\|de:C-12", "OVERR\\|DE:C-12")   # review round 18, H1: GitHub shows the cell escape as "|"
        rows = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}",
                                    *(f"**Hidden.** {t} a note" for t in tokens))
        self.set_god(num(rows[0]))
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        for t, row in zip(tokens, rows[1:]):
            with self.subTest(t):
                self.assertRegex(out, rf"FAIL — sdd/records/decisions\.md:\d+ {row} holds {re.escape(repr(t.split(':')[0] + ':'))}, which a reader takes for override:")

    def test_the_subject_search_is_linear(self):   # review rounds 17 and 18, L-5, H2 (perf2, perf18): 4000 subject words
        """The line rules, taken from status.py's own source, judge a GOD line of "subject " repeated 4000 times well under a
        second, and so a line whose token view joins 4000 written tokens into one word, with and without 4000 hex words
        after it, and one whose token view writes a token in each of 4000 hex words: the clause ends are found once, the hex
        runs walked once, and a token's end and reach once per word, tokens sharing one word or one reach sharing them."""
        src = TOOL.read_text(encoding="utf-8").split("\n")
        def block(a, b):
            i = next(n for n, l in enumerate(src) if l.startswith(a)); j = next(n for n in range(i + 1, len(src)) if src[n].startswith(b))
            return "\n".join(src[i:j])
        import bisect, collections, time, unicodedata, records_grammar
        ns = {"re": re, "bisect": bisect, "collections": collections, "datetime": datetime, "unicodedata": unicodedata,
              "records_grammar": records_grammar}   # OVERRIDE comes from records_grammar.py (T-MERGE01-01)
        for a, b in (("def short(", "def num("), ("OVERRIDE = ", "def overrides("), ("DEC_START = re.compile", "def text_log(")):
            exec(block(a, b), ns)
        head = f"| DEC-371 | 2099-01-01 10:00 +07 | override:C-12 subject:{'d' * 40} "
        for name, body, passes in (("subject words", "subject " * 4000, True), ("tokens in one word", "subject*:" * 4000 + "x ", False),
                                   ("tokens in one word, then hex words", "subject*:" * 4000 + "x " + "1234567 " * 4000, False),
                                   # review round 18, H2: a token in each of 4000 hex words shares the reach found once
                                   ("a token in each of 4000 hex words", f"dddddddsubject*:{'d' * 40} " * 4000, False)):
            with self.subTest(name):
                start = time.perf_counter()
                why = ns["line_problem"](head + body + "| a | x |")
                took = time.perf_counter() - start
                if passes: self.assertIsNone(why)
                else: self.assertIsNotNone(why)
                self.assertLess(took, 0.25, f"line_problem took {took:.2f}s")

    def test_a_judged_line_holds_no_whitespace_but_the_space(self):   # review round 16, M1 (lp16, p16 test_a)
        """A judged line holds no whitespace but U+0020: a tab or any other Unicode space (category Zs) fails wherever it
        stands, inside override:, before or after its colon, inside a rule id or a subject, or on a plain added row. A
        blank line of spaces and tabs is not judged."""
        d, e = "d" * 40, "e" * 40
        spaces = {"NBSP": "\u00a0", "U+2000": "\u2000", "thin U+2009": "\u2009", "hair U+200A": "\u200a", "U+3000": "\u3000",
                  "NNBSP U+202F": "\u202f", "MMSP U+205F": "\u205f", "tab": "\t"}
        where = {"inside override": "over{s}ride:C-12 subject:" + d, "before the colon": "override{s}:C-12 subject:" + d,
                 "after the colon": "override:{s}C-12 subject:" + d, "inside a rule id C-1|2": "override:C-1{s}2 subject:" + d,
                 "inside a rule id C|-12": "override:C{s}-12 subject:" + d, "inside the subject": "override:C-12 subject:1234567{s}890abcd",
                 "in a second subject": "override:C-12 subject:" + d + " sub{s}ject:" + e, "on a plain row": "a plain note{s}here"}
        cases = [(f"{n} {w}", t.replace("{s}", c), c) for n, c in spaces.items() for w, t in where.items()]
        rows = self.analyst_session(*(f"**Fixture.** {t} {self.RISKS_TEXT}" for _, t, _ in cases))
        self.set_god(num(rows[0]))
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        for (name, _, c), row in zip(cases, rows):
            with self.subTest(name):
                what = "a tab" if c == "\t" else f"the whitespace character U\\+{ord(c):04X}"
                self.assertRegex(out, rf"FAIL — sdd/records/decisions\.md:\d+ {row} holds {what}: a judged line holds no whitespace but the space U\+0020")
        for name, text in (("a hair space in a rule id", "override:C-1\u200a2 subject:" + e), ("a thin space in a rule id", "override:C\u2009-12 subject:" + e),
                           ("a hair space in the subject's digits", "override:C-12 subject:1234567\u200a890abcd"), ("a tab in a rule id", "override:C-1\t2 subject:" + e)):
            self.tearDown(); self.setUp()
            with self.subTest(f"the base holding the key: {name} (p16)"), self.god_on_base():
                (row,) = self.analyst_session(f"**Second.** {text} {self.RISKS_TEXT}", hour="11")
                self.assertFails(rf"FAIL — sdd/records/decisions\.md:\d+ {row} holds (?:a tab|the whitespace character U\+[0-9A-F]{{4}}): a judged line")
        self.tearDown(); self.setUp()
        with self.subTest("a blank line of spaces and a tab, appended, is not judged"), self.god_on_base():
            self.append_dec("  \t ")
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])

    def test_a_god_line_is_printable_ascii(self):   # review round 16, M2 a and L4 (lp16)
        """A line on which the search for override: finds a match is written in printable ASCII only, so a quoted answer in
        Vietnamese, a section sign or an em dash fails there and passes on another line; a run of 8 or more non-ASCII
        characters that the search matches fails on any judged line, with its own message."""
        d = "d" * 40
        fails = (("a Vietnamese quote", f"override:C-11 subject:{d} \"Chap nhan\" - \u0111\u1ed3ng \u00fd", self.ASCII_ONLY),
                 ("a section sign", f"override:C-11 subject:{d} under \u00a7 3", self.ASCII_ONLY),
                 ("an arrow", f"override:C-11 subject:{d} a\u2192b", self.ASCII_ONLY),
                 ("a CJK quote on a GOD line", f"override:C-11 subject:{d} \u300c\u6211\u540c\u610f\u8fd9\u4e2a\u6539\u53d8\u7684\u7ed3\u679c\u300d", self.NON_ASCII_RUN),
                 ("a CJK run of 9 on a plain line", "plain note \u6211\u540c\u610f\u8fd9\u4e2a\u6539\u53d8\u7684\u7ed3", self.NON_ASCII_RUN),
                 ("an em dash run on a plain line", "a note " + "\u2014" * 9 + " end", self.NON_ASCII_RUN),
                 ("8 em dashes on a plain line (round 17, L-2)", "a note " + "\u2014" * 8 + " end", self.NON_ASCII_RUN),
                 ("8 non-ASCII letters and a colon", "a note " + "\u00e9" * 8 + ": end", self.NON_ASCII_RUN))
        rows = self.analyst_session(*(f"**Fixture.** {t} {self.RISKS_TEXT}" for _, t, _ in fails))
        self.set_god(num(rows[0]))
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        for (name, _, needle), row in zip(fails, rows):
            with self.subTest(f"fails: {name}"):
                self.assertRegex(out, rf"FAIL — sdd/records/decisions\.md:\d+ {row} {needle}")
        self.tearDown(); self.setUp()
        with self.subTest("the quote in a following plain row passes"):
            rows = self.analyst_session(f"**Fixture override.** override:C-11 subject:{d} the verdict, quoted in the next row {self.RISKS_TEXT}",
                                        "**Quote.** Stephen's words: \"Ch\u1ea5p nh\u1eadn, duy\u1ec7t\" \u00a7 3 \u2014 \u2192 seven \u00e9\u00e9\u00e9\u00e9\u00e9\u00e9\u00e9")
            self.set_god(num(rows[0]))
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])

    def test_an_added_row_is_dated_in_the_fixed_form_and_not_ahead(self):   # review round 16, L1 and L2 (p16 test_b)
        """From the cut-over line on an added row's time cell begins exactly "YYYY-MM-DD HH:MM +HH" or "-HH", an optional
        ":MM" after it, the zone directly after the time, and the row is dated no later than the run's time plus 24 hours."""
        e = "e" * 40
        # the rows of every case appended together after one base that holds the key, one run; each needle names its row's
        # line and number (CI speed)
        with self.god_on_base():
            fails = []
            for name, t in (("a zone read from 'PR-23'", "2098-12-31 20:00 PR-23"), ("'UTC'", "2099-01-01 11:05 UTC"),
                            ("no zone", "2099-01-01 11:05"), ("a zone after a word", "2099-01-01 11:05 at +07"),
                            ("no space before the zone", "2099-01-01 11:05+07"),
                            # review round 17, M-1: the hours 00 to 14, the minutes 00 to 59
                            ("a zone of +23", "2099-01-01 11:05 +23"), ("a zone of +1500", "2099-01-01 11:05 +1500"),
                            ("a zone of +07:60", "2099-01-01 11:05 +07:60"), ("a zone of three digits", "2099-01-01 11:05 +070")):
                n = self.next_id("DEC")
                k = self.append_dec(f"| DEC-{n:03d} | {t} | **Second.** override:C-12 subject:{e} {self.RISKS_TEXT} | Stephen Cheng (verdict); Claude (record, analyst) | x |")
                fails.append((f"fails: {name}", rf"FAIL — sdd/records/decisions\.md:{k}: DEC-{n:03d}'s time cell \('{re.escape(t)}'\) does not parse as"))
            self.assertEachFails(fails)
        # the rows of the cases below, appended together, one run; each check names its row's number (CI speed); the case
        # that needs another clock has its own run
        def dated(cases, env=None):
            self.tearDown(); self.setUp()
            with self.god_on_base():
                rows = []
                for name, t, ok in cases:
                    n = self.next_id("DEC")
                    self.append_dec(f"| DEC-{n:03d} | {t} | **Second.** a plain row | Stephen Cheng (verdict); Claude (record, analyst) | x |")
                    rows.append((name, n, ok))
                code, out = run(self.root, env)
                for name, n, ok in rows:
                    with self.subTest(name):
                        ahead = rf"FAIL — sdd/records/decisions\.md:\d+: DEC-{n:03d} is dated .*, later than .*, the time of this run, plus 24 hours"
                        if ok: self.assertNotRegex(out, ahead); self.assertNotRegex(out, rf"DEC-{n:03d}'s time cell")
                        else: self.assertRegex(out, ahead)
        dated((("+05:30, the minutes after a colon", "2099-01-01 06:00 +05:30", True),
               # review round 17, M-1: "+0700" is what date '+%Y-%m-%d %H:%M %z' prints
               ("+0700, a zone of four digits", "2099-01-01 11:05 +0700", True),
               ("+07:00", "2099-01-01 11:05 +07:00", True), ("+07", "2099-01-01 11:05 +07", True),
               ("-0030, west of UTC, an hour later", "2099-01-02 05:30 -0030", False),
               ("+0030 at the run's time plus 24 hours", "2099-01-02 05:30 +0030", True),
               ("a minute later", "2099-01-02 12:01 +07", False),
               ("the run's time plus 24 hours", "2099-01-02 12:00 +07", True)))
        dated((("2099 by the clock", "2099-01-01 11:05 +07", False),), {"SDD_CHECK_NOW": ""})
        self.tearDown(); self.setUp()
        with self.subTest("SDD_CHECK_NOW that is no time"), self.god_on_base():
            for v in ("tomorrow", "2099-01-01 12:00 +07 and more", "2099-01-01 12:00 +23", "2099-01-01 12:00"):   # round 17, L-1
                code, out = run(self.root, {"SDD_CHECK_NOW": v})
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — SDD_CHECK_NOW \({re.escape(repr(v))}\) is no time")
        with self.subTest("SDD_CHECK_NOW set is named in a warning (round 17, L-1)"):
            code, out = run(self.root)
            self.assertRegex(out, rf"WARNING: SDD_CHECK_NOW is set \({re.escape(repr(CLOCK))}\): the run's time")
            code, out = run(self.root, {"SDD_CHECK_NOW": ""})
            self.assertNotRegex(out, r"SDD_CHECK_NOW")

    def test_a_judged_line_holds_no_format_or_c1_control_character(self):   # review round 15, M-B and L-b (probes15 test_bidi, lp15)
        """A judged line holds no character of Unicode category Cc (a C1 CSI U+009B included) and none of
        category Cf: a right-to-left override (U+202E) or isolate (U+2067 to U+2069) that shows a reader a reordered
        override: token, or a right-to-left mark (U+200F) inside a rule id, fails."""
        d, e = "d" * 40, "e" * 40
        cases = (("U+202E reordering a token", f"override:C-11 subject:{d} a note \u202e21-C:edirrevo\u202c", "format character U\\+202E"),
                 ("U+2067 and U+2069 reordering a token", f"override:C-11 subject:{d} a note \u206721-C:edirrevo\u2069", "format character U\\+2067"),
                 ("U+200F inside a rule id", f"override:C-1\u200f1 subject:{d}", "format character U\\+200F"),
                 ("a C1 CSI U+009B", f"override:C-11 subject:{d} a note \x9b31m red", "control character U\\+009B"))
        rows = self.analyst_session(*(f"**Fixture override.** {t} {self.RISKS_TEXT}" for _, t, _ in cases))
        self.set_god(num(rows[0]))
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        for (name, _, what), row in zip(cases, rows):
            with self.subTest(f"a decision row: {name}"):
                self.assertRegex(out, rf"FAIL — sdd/records/decisions\.md:\d+ {row} holds the {what}, which a reader may not see")
        self.tearDown(); self.setUp()
        with self.subTest("an added plain row reordered by U+202E, the base holding the key"), self.god_on_base():
            n = self.next_id("DEC")
            k = self.append_dec(f"| DEC-{n:03d} | 2099-01-01 11:05 +07 | **Plain.** a note \u202e21-C:edirrevo\u202c subject:{e} | Stephen Cheng (verdict); Claude (record, analyst) | x |")
            self.assertFails(rf"FAIL — sdd/records/decisions\.md:{k} DEC-{n:03d} holds the format character U\+202E, which a reader may not see")
        self.tearDown(); self.setUp()
        with self.subTest("a progress row reordered by U+2067 and U+2069"):
            (god,) = self.analyst_session(self.GOD_ROW)
            self.set_god(num(god))
            p = self.prg(f"**Note.** \u2067:edirrevo\u2069C-12 subject:{e}", "reported complete", "Stephen Cheng (verdict)", "next: none", t="2099-01-01 10:08 +07")
            self.assertFails(rf"FAIL — {p} is a progress row that holds the format character U\+2067, which a reader may not see")

    def test_append_only_an_added_row_comes_last_and_is_dated(self):   # the append-only rule (review round 14, AO) and L-2 (probes N5, N7)
        """The append-only rule (AO): once the base holds the key the decision log is append-only: a row inserted among the
        rows the base holds fails, its number the highest or not (N5). An added row from the cut-over line on whose time cell does not parse fails,
        the cut-over row included, since the cut-over time is read from it (N7)."""
        with self.subTest("a row inserted mid-log (N5)"), self.god_on_base() as (g, rows):
            n = self.next_id("DEC")
            k = self.line_at(30, f"| DEC-{n:03d} | 2099-01-01 11:05 +07 | **Mid-log override.** override:C-12 subject:{'e' * 40} {self.RISKS_TEXT} | Stephen Cheng (verdict); Claude (record, analyst) | x |")
            self.assertFails(rf"FAIL — sdd/records/decisions\.md:{k}: DEC-{n:03d} is added before line \d+, which the base holds: once the base holds")
        self.tearDown(); self.setUp()
        with self.subTest("the cut-over row's time cell does not parse (N7)"), self.fixture_branch() as g:
            held = self.prg(f"**Late.** override:C-12 subject:{'e' * 40}", "reported complete", "Stephen Cheng (verdict)", "next: none", t="2099-01-01 10:08 +07")
            self.commit(g, "a held progress row carrying override:")
            with self.working_branch_at(g, "HEAD"):
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                dec = self.root / "sdd/records/decisions.md"
                dec.write_text(dec.read_text(encoding="utf-8").replace(f"| {row} | 2099-01-01 10:05 +07 |", f"| {row} | soon |"), encoding="utf-8")
                self.set_god(num(row))
                self.assertFails(rf"FAIL — sdd/records/decisions\.md:\d+: {row}'s time cell \('soon'\) does not parse")

    def test_append_only_a_blank_or_other_line_comes_last_too(self):   # the append-only rule, review round 15, AO and L-a (probes15 test_append)
        """Once the base holds the key every added line, a blank one too, comes after the last line (not blank) the base
        holds; a blank line is empty or holds only spaces and tabs, so a no-break space or a control character is no blank.
        A held row moved to the end fails as a changed line and as a row numbered below the cut-over."""
        dec = self.root / "sdd/records/decisions.md"
        for name, line, needle in (("an empty line mid-log", "", r"a blank line is added before line \d+, which the base holds"),
                                   ("spaces and a tab mid-log", "  \t", r"a blank line is added before line \d+, which the base holds"),
                                   ("a no-break space mid-log", "\u00a0", r"the line '\\xa0' is added before line \d+, which the base holds"),
                                   ("a unit separator mid-log", "\x1f", r"the line '\\x1f' is added before line \d+, which the base holds")):
            self.tearDown(); self.setUp()
            with self.subTest(name), self.god_on_base():
                k = self.line_at(20, line)
                self.assertFails(rf"FAIL — sdd/records/decisions\.md:{k}: {needle}: once the base holds")
        self.tearDown(); self.setUp()
        with self.subTest("an empty line between the table's header and its separator"), self.god_on_base():
            lines = dec.read_text(encoding="utf-8").split("\n")
            h = next(i for i, l in enumerate(lines) if re.match(r"\|\s*:?-{3,}", l))
            dec.write_text("\n".join(lines[:h] + [""] + lines[h:]), encoding="utf-8")
            self.assertFails(rf"FAIL — sdd/records/decisions\.md:{h + 1}: a blank line is added before line \d+, which the base holds")
        self.tearDown(); self.setUp()
        with self.subTest("a held row moved to the end"), self.god_on_base():
            lines = dec.read_text(encoding="utf-8").split("\n")
            k = next(i for i, l in enumerate(lines) if l.startswith("| DEC-")) + 20
            mv = lines.pop(k); end = max(i for i, l in enumerate(lines) if l.strip()) + 1; lines.insert(end, mv)
            dec.write_text("\n".join(lines), encoding="utf-8")
            self.assertFails(self.CHANGED)
        self.tearDown(); self.setUp()
        with self.subTest("an empty line appended after the rows passes"), self.god_on_base():
            with open(dec, "a", encoding="utf-8") as f: f.write("\n\n")
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])

    def test_an_added_row_is_dated_no_earlier_than_the_rows_before_it(self):   # review round 15, M-D (probes15 test_time)
        """From the cut-over line on an added row's time is no earlier than the latest time of any row before it in the
        file: a row dated 1970, or a former GOD holder's row backdated into the time the holding lasted, fails; a row dated
        2999 is dated ahead and fails (review round 16, L2), and were the run's time 2999 it passes this rule and every row
        added after it is then held to 2999."""
        late = "Stephen Cheng (verdict); Claude (record, analyst)"
        backdated = r"FAIL — sdd/records/decisions\.md:\d+: DEC-{n:03d} is dated {t}, earlier than {latest}, the latest time of a row before it"
        with self.subTest("a row dated 1970"), self.god_on_base():
            n = self.next_id("DEC")
            self.append_dec(f"| DEC-{n:03d} | 1970-01-01 00:00 +07 | **Second.** override:C-12 subject:{'e' * 40} {self.RISKS_TEXT} | {late} | x |")
            self.assertFails(backdated.format(n=n, t=r"1970-01-01 00:00 \+0700", latest=r"2099-01-01 10:05 \+0700"))
        self.tearDown(); self.setUp()
        with self.subTest("a row dated 2999, then a row of 2099 after it"), self.god_on_base():
            n = self.next_id("DEC")
            self.append_dec(f"| DEC-{n:03d} | 2999-12-31 23:59 +07 | **Second.** override:C-12 subject:{'e' * 40} {self.RISKS_TEXT} | {late} | x |")
            self.assertFails(rf"FAIL — sdd/records/decisions\.md:\d+: DEC-{n:03d} is dated 2999-12-31 23:59 \+0700, later than 2099-01-01 12:00 \+0700, the time of this run, plus 24 hours")
            at_2999 = {"SDD_CHECK_NOW": "2999-12-31 23:00 +07"}
            code, out = run(self.root, at_2999)
            self.assertNotRegex(out, r"is dated .*, (?:earlier|later) than")
            self.append_dec(f"| DEC-{n + 1:03d} | 2099-01-01 12:00 +07 | **Third.** a plain note | {late} | x |")
            code, out = run(self.root, at_2999)
            self.assertEqual(code, 1, out[-3000:])
            self.assertRegex(out, backdated.format(n=n + 1, t=r"2099-01-01 12:00 \+0700", latest=r"2999-12-31 23:59 \+0700"))
        self.tearDown(); self.setUp()
        cfg = self.root / "sdd/sdd.toml"
        cfg.write_text(cfg.read_text(encoding="utf-8") + '\n[[roles.former]]\nrole = "god"\nname = "Old Holder"\nuntil = "2026-01-01 00:00 +07"\n', encoding="utf-8")
        with self.subTest("a former holder's row backdated to 2025-12-31, added after rows of 2099"), self.god_on_base():
            n = self.next_id("DEC")
            self.append_dec(f"| DEC-{n:03d} | 2025-12-31 10:00 +07 | **Backdated.** override:C-12 subject:{'e' * 40} {self.RISKS_TEXT} | Old Holder (verdict); Claude (record, analyst) | x |")
            self.assertFails(backdated.format(n=n, t=r"2025-12-31 10:00 \+0700", latest=r"2099-01-01 10:05 \+0700"))

    def test_the_adopting_change_adds_no_override_before_the_cut_over_line(self):   # review round 15, L-c (round 12 probe 4)
        """While the base does not hold the key, an added or edited line before the cut-over line that carries override:
        fails: an earlier row (DEC-358 in round 12's probe) edited to carry override:C-12 and no risks is never judged for
        its risks, since it lies before the cut-over."""
        dec = self.root / "sdd/records/decisions.md"
        def edit_early_row():
            lines = dec.read_text(encoding="utf-8").split("\n")
            k = next((i for i, l in enumerate(lines) if l.startswith("| DEC-358 |")), None)
            if k is None: k = next(i for i, l in enumerate(lines) if l.startswith("| DEC-")) + 5
            cells = lines[k].split("|"); cells[3] = " override:C-12" + cells[3]; lines[k] = "|".join(cells)
            dec.write_text("\n".join(lines), encoding="utf-8")
            return k + 1, re.match(r"\| (DEC-\d+) \|", lines[k])[1]
        needle = r"FAIL — sdd/records/decisions\.md:{k} {i} carries override: and is added before the cut-over line \d+"
        with self.subTest("edited in the working tree"):
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            k, i = edit_early_row()
            self.assertFails(needle.format(k=k, i=i))
        self.tearDown(); self.setUp()
        with self.subTest("the same, committed on a branch"), self.fixture_branch() as g:
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            k, i = edit_early_row()
            self.commit(g, "an early row edited", *self.RECORDS, "sdd/sdd.toml")
            self.assertFails(needle.format(k=k, i=i))

    def test_a_shortcut_reference_link_hides_no_token(self):   # review round 13, M-3 (probes P12)
        """"over[ride]:C-12" with a "[ride]: url" definition shows a reader override:C-12: the token view drops "[" and "]",
        and the definition is an added progress line that is not blank and no row."""
        for keyed in (False, True):
            self.tearDown(); self.setUp()
            with self.subTest(f"the base holding the key: {keyed}"), (self.god_on_base() if keyed else contextlib.nullcontext()):
                if not keyed:
                    (god,) = self.analyst_session(self.GOD_ROW); self.set_god(num(god))
                n = self.next_id("PRG")
                with open(self.root / "sdd/records/progress.md", "a", encoding="utf-8") as f:
                    f.write(f"| PRG-{n:03d} | 2099-01-01 10:08 +07 | **Note.** over[ride]:C-12 subject:{'e' * 40} | reported complete | Stephen Cheng (verdict) | next: none |\n\n[ride]: https://example.com/x\n")
                code, out = run(self.root)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — PRG-{n:03d} is a progress row that shows a reader other override: tokens .*written none, seen \['C-12'\]")
                self.assertRegex(out, r"FAIL — sdd/records/progress\.md:\d+ is not a progress row \('\[ride\]: https")
        self.tearDown(); self.setUp()
        with self.subTest("a decision row"):
            row, hid = self.analyst_session(self.GOD_ROW, f"**Hidden.** over[ride]:C-12 subject:{'e' * 40}")
            self.set_god(num(row))
            self.assertFails(self.HIDING.format(row=hid))

    def test_an_archive_holds_only_moved_rows_and_its_header(self):   # review round 13, M-4 (probes P7)
        with self.god_on_base():
            a = self.root / "sdd/records/archive/progress-2026-10.md"; m = self.root / "sdd/records/archive/MANIFEST.md"
            p = self.root / "sdd/records/progress.md"
            old = hashlib.sha256(a.read_bytes()).hexdigest()
            a.write_bytes(a.read_bytes() + f"override:C-12 subject:{'e' * 40} (a line of the archive that is no row)\n".encode())
            new = hashlib.sha256(a.read_bytes()).hexdigest()
            for f in (m, p): f.write_text(f.read_text(encoding="utf-8").replace(old, new), encoding="utf-8")   # the custody rehashed
            self.assertFails(r"FAIL — sdd/records/archive/progress-2026-10\.md:\d+ \('override:C-12 .*'\) is a line the base does not hold and not one moved verbatim")
        self.tearDown(); self.setUp()
        with self.subTest("a month records_archive.py moves"), self.god_on_base():
            self.archive_records()
            code, out = run(self.root)
            self.assertNotRegex(out, r"is a line the base does not hold|is not a progress row", out[-3000:])

    def test_a_progress_row_the_base_holds_is_read_as_8b_reads_it(self):   # review round 13, L-3 and L-8
        """A progress row the base holds fails from the cut-over row's time on when it carries override: as 8b reads a
        progress row (archived PRG-086, PRG-089, PRG-134, PRG-561 mention the token in prose and pass)."""
        for name, subject, actor, fails in (("prose", "Fixture note: the `override:` token and record_override: a are prose", "Claude (analyst)", False),
                                            ("an override", f"**Late.** override:C-12 subject:{'e' * 40}", "Stephen Cheng (verdict)", True)):
            self.tearDown(); self.setUp()
            with self.subTest(name), self.fixture_branch() as g:
                (god,) = self.analyst_session(self.GOD_ROW)
                held = self.prg(subject, "reported complete", actor, "next: none", t="2099-01-01 10:08 +07")
                self.set_god(num(god)); self.commit(g, "held rows", *self.RECORDS, "sdd/sdd.toml")
                with self.working_branch_at(g, "HEAD"):
                    code, out = run(self.root)
                    (self.assertRegex if fails else self.assertNotRegex)(out, rf"FAIL — {held} is a progress row carrying override: tokens at or after DEC-\d+'s time")

    def test_moved_duplicated_or_whitespace_changed_base_lines_fail(self):   # review round 13, L-8 (probes P4)
        dec = self.root / "sdd/records/decisions.md"
        def line50(lines): return next(k for k, x in enumerate(lines) if x.startswith("| DEC-050 |"))
        def moved(ls): k = line50(ls); x = ls.pop(k); ls.insert(k + 3, x); return ls
        def dup_next(ls): k = line50(ls); ls.insert(k + 1, ls[k]); return ls
        def dup_end(ls): k = line50(ls); ls.insert(len(ls) - 1, ls[k]); return ls
        def trailing(ls): k = line50(ls); ls[k] += " "; return ls
        def blank(ls): k = next(k for k, x in enumerate(ls) if x == "" and k > 0); ls[k] = "  "; return ls
        for name, edit, needles in (("moved", moved, [self.CHANGED, r"DEC-050 is added below the cut-over"]),
                                    ("duplicated next to itself", dup_next, [r"decisions\.md:\d+: DEC-050 is added below the cut-over"]),
                                    ("duplicated at the end", dup_end, [r"decisions\.md:\d+: DEC-050 is added below the cut-over", r"DEC-050 does not follow"]),
                                    ("a trailing space", trailing, [self.CHANGED]),
                                    ("a blank line made spaces", blank, [self.CHANGED])):
            self.tearDown(); self.setUp()
            with self.subTest(name), self.god_on_base():
                dec.write_text("\n".join(edit(dec.read_text(encoding="utf-8").split("\n"))), encoding="utf-8")
                code, out = run(self.root)
                self.assertEqual(code, 1, out[-3000:])
                for nd in needles: self.assertRegex(out, nd)

    @contextlib.contextmanager
    def working_branch_at(self, g, rev):
        """origin's working branch (refs/remotes/origin/impl/first-wave) at `rev` for the block, as a merge leaves it; the
        base status.py judges GOD rows and the key against is its merge-base with HEAD."""
        with self.refs_at(g, {self.WK_REF: rev}): yield

    def test_the_god_key_once_set_is_never_switched_off(self):   # M1: one sdd.toml edit does not switch the check off
        cfg = self.root / "sdd/sdd.toml"
        with self.fixture_branch() as g, contextlib.ExitStack() as merged:
            start, adopted = g("rev-parse", "HEAD"), self.floor()
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row)); cut = self.floor() or num(row)
            self.commit(g, "god row and key", *self.RECORDS, "sdd/sdd.toml")
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])
            text = cfg.read_text(encoding="utf-8")
            if not adopted:   # H-2 (review round 3): until the working branch holds the key, the adoption's own value counts
                with self.working_branch_at(g, start):
                    cfg.write_text(text.replace(f"god_risks_from_dec = {cut}\n", f"god_risks_from_dec = {cut + 1}\n"), encoding="utf-8")
                    code, out = run(self.root)
                    self.assertNotIn("FAIL — configuration: enforcement.god_risks_from_dec", out)
                    cfg.write_text(text, encoding="utf-8")
            merged.enter_context(self.working_branch_at(g, "HEAD"))   # merged: the working branch's history holds the key
            for v in (0, cut + 1):
                with self.subTest(v=v):
                    cfg.write_text(text.replace(f"god_risks_from_dec = {cut}\n", f"god_risks_from_dec = {v}\n"), encoding="utf-8")
                    self.assertFails(rf"FAIL — configuration: enforcement.god_risks_from_dec = {v}, but commit [0-9a-f]{{12}} set it to {cut}")
            cfg.write_text(text.replace(f"god_risks_from_dec = {cut}\n", ""), encoding="utf-8")   # the key deleted reads as 0
            self.assertFails(rf"enforcement.god_risks_from_dec = 0, but commit [0-9a-f]{{12}} set it to {cut}")
            moved = self.root / "sdd/records/decisions-moved.md"
            try:
                moved.write_text((self.root / "sdd/records/decisions.md").read_text(encoding="utf-8"), encoding="utf-8")
                cfg.write_text(text.replace('decisions = "sdd/records/decisions.md"', 'decisions = "sdd/records/decisions-moved.md"'), encoding="utf-8")
                self.assertFails(r"FAIL — configuration: paths.decisions is sdd/records/decisions-moved.md, but it was sdd/records/decisions.md")
            finally:
                moved.unlink(missing_ok=True)

    def test_a_line_forked_before_a_merged_god_row_plants_no_first_appearance(self):   # review round 3, H-1
        """The working branch holds a GOD row; a branch forked before it appends the row's edited text (D1) and takes it out
        again (D2), merges the working branch and edits the row. Its first appearance is read from the working branch's
        first-parent history alone, on the branch and on a pull-request merge ref (a detached merge, the base its first
        parent) alike; the control without D1 and D2 fails the same way."""
        dec = self.root / "sdd/records/decisions.md"
        for decoy in (True, False):
            self.tearDown(); self.setUp()   # each case from the same records
            with self.subTest(decoy=decoy), self.fixture_branch() as g:
                try:
                    self.commit(g, "start", *self.RECORDS, "sdd/sdd.toml"); start = g("rev-parse", "HEAD")
                    (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                    self.set_god(num(row))
                    self.commit(g, "god row", *self.RECORDS, "sdd/sdd.toml"); god = g("rev-parse", "HEAD")
                    line = next(x for x in dec.read_text(encoding="utf-8").split("\n") if x.startswith(f"| {row} |"))
                    with self.working_branch_at(g, god):
                        g("checkout", "-q", "-b", "decoy-fixture", start)
                        if decoy:
                            before = dec.read_text(encoding="utf-8")
                            dec.write_text(before + line.replace("SDD-GOD-02", "SDD-GOD-03") + "\n", encoding="utf-8")
                            self.commit(g, "D1", "sdd/records/decisions.md")
                            dec.write_text(before, encoding="utf-8")
                            self.commit(g, "D2", "sdd/records/decisions.md")
                        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", god)
                        dec.write_text(dec.read_text(encoding="utf-8").replace("it affects SDD-GOD-02", "it affects SDD-GOD-03"), encoding="utf-8")
                        self.commit(g, "edit the god row", "sdd/records/decisions.md")
                        self.assertEditFails(row)
                        g("checkout", "-q", "--detach", god)   # the gate's merge ref: the base first, the branch second
                        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", "decoy-fixture")
                        self.assertEqual(g("rev-parse", "HEAD^1"), god)
                        self.assertEditFails(row)
                finally:
                    if (self.root / ".git/MERGE_HEAD").exists(): self.try_git("merge", "--abort")
                    g("checkout", "-q", "feat/god-row-fixture")
                    self.try_git("branch", "-q", "-D", "decoy-fixture")

    def test_a_side_line_cannot_raise_the_floor_of_the_god_key(self):   # review round 3, H-2
        """The working branch sets the key at a GOD row without risks; a branch forked before that sets it past the row
        (P1) and back (P2), merges the working branch and sets it past the row again. The floor is the working branch's
        own, so the higher value fails and the row is still judged; the control without P1 and P2 fails the same way."""
        cfg = self.root / "sdd/sdd.toml"
        for side in (True, False):
            self.tearDown(); self.setUp()   # each case from the same records
            with self.subTest(side=side), self.fixture_branch() as g:
                try:
                    self.commit(g, "start", *self.RECORDS, "sdd/sdd.toml"); start = g("rev-parse", "HEAD")
                    plain = cfg.read_text(encoding="utf-8")
                    (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40}")
                    self.set_god(num(row)); cut = self.floor() or num(row)
                    self.commit(g, "god row and key", *self.RECORDS, "sdd/sdd.toml"); key = g("rev-parse", "HEAD")
                    with self.working_branch_at(g, key):
                        g("checkout", "-q", "-b", "side-fixture", start)
                        if side:
                            self.set_enforcement(god_risks_from_dec=num(row) + 1)
                            self.commit(g, "P1", "sdd/sdd.toml")
                            cfg.write_text(plain, encoding="utf-8")
                            self.commit(g, "P2", "sdd/sdd.toml")
                        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", key)
                        self.set_enforcement(god_risks_from_dec=num(row) + 1)
                        code, out = run(self.root)
                        self.assertEqual(code, 1, out[-3000:])
                        self.assertRegex(out, rf"FAIL — configuration: enforcement.god_risks_from_dec = {num(row) + 1}, but commit {key[:12]} set it to {cut}")
                        self.assertIn(f"FAIL — {row} carries override: tokens but states no risks", out)
                finally:
                    if (self.root / ".git/MERGE_HEAD").exists(): self.try_git("merge", "--abort")
                    g("checkout", "-q", "feat/god-row-fixture")
                    self.try_git("branch", "-q", "-D", "side-fixture")

    def test_rows_before_the_cut_over_are_not_judged_in_a_repository_of_their_own(self):   # review round 3, M-2
        """Plan §6 row 87's other half, whatever the real configuration holds: in a fresh repository whose own history sets
        the key at a GOD row, an override row before it without risks is not reported, nor a progress override before its
        time; the row at the cut-over and a progress override after it are."""
        fresh = self.tmp / "fresh-god"; shutil.rmtree(fresh, ignore_errors=True)
        for rel in COPY:
            src, dst = self.root / rel, fresh / rel
            if src.is_dir(): shutil.copytree(src, dst)
            elif src.exists(): dst.parent.mkdir(parents=True, exist_ok=True); shutil.copy2(src, dst)
        cfg = fresh / "sdd/sdd.toml"
        cfg.write_text(re.sub(r"(?m)^god_risks_from_dec\s*=.*\n", "", cfg.read_text(encoding="utf-8")), encoding="utf-8")
        g = lambda *a: subprocess.run(["git", *a], cwd=fresh, capture_output=True, text=True, check=True).stdout.strip()
        g("init", "-q", "-b", "impl/first-wave")
        g("add", "-A"); g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "fresh")
        self.root = fresh   # the helpers write to the fresh repository
        try:
            (before,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'a' * 40}", hour="10")
            early = self.prg("Fixture progress override:C-11", "in progress", "Stephen Cheng (override)", "notes", t="2099-01-01 10:30 +07")
            (after,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'b' * 40}", hour="11")
            late = self.prg("Fixture progress override:C-11", "in progress", "Stephen Cheng (override)", "notes", t="2099-01-01 11:07 +07")
            self.set_enforcement(god_risks_from_dec=num(after))
            g("add", "-A"); g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "the key and the rows")
            self.assertEqual(self.floor(), num(after))   # the fresh repository's own floor
            code, out = run(fresh)
            self.assertEqual(code, 1, out[-3000:])
            self.assertIn(f"FAIL — {after} carries override: tokens but states no risks", out)
            self.assertIn(f"FAIL — {late} is a progress row carrying override: tokens at or after {after}'s time", out)
            self.assertNotIn(f"{before} carries override:", out)
            self.assertNotIn(f"FAIL — {early} is a progress row", out)
        finally:
            del self.root
            shutil.rmtree(fresh, ignore_errors=True)

    def test_every_spelling_of_override_needs_a_god_holder(self):   # review round 3, L-3
        for spelled in ("Override:C-12", "re-override:C-12", "OVERRIDE:C-12", "no-override:C-12"):
            with self.subTest(spelled=spelled):
                self.tearDown(); self.setUp()
                row = self.dec(f"**Fixture.** {spelled} subject:{'d' * 40}")   # signed by Tester, no GOD holder
                self.assertFails(rf"FAIL — {row} records override:C-12 but its author cell names no GOD holder")
        self.tearDown(); self.setUp()
        row = self.dec(f"**Fixture.** override: C-12 subject:{'d' * 40}")   # on a decision row any override: counts
        self.assertFails(rf"FAIL — {row} records override:C-12 but its author cell names no GOD holder")   # spaces skipped (round 4)
        self.tearDown(); self.setUp()
        row = self.dec(f"**Fixture.** override: (no rule) subject:{'d' * 40}")
        self.assertFails(rf"FAIL — {row} records override:\? but its author cell names no GOD holder")
        # a progress row: a rule directly after override:, or a constitution rule after spaces or quotes (review round 4)
        for spelled in ("Override:C-12", "override: C-12", "override: `C-12`", "override:'C-12'", 'OVERRIDE: "c-12"'):
            with self.subTest(progress=spelled):
                self.tearDown(); self.setUp()
                prg = self.prg(f"Fixture {spelled}", "in progress", "Tester", "notes")
                self.assertFails(rf"FAIL — {prg} records override:[Cc]-12 but its author cell names no GOD holder")
        self.tearDown(); self.setUp()
        prose = self.prg("Fixture: status.py lists the `override:` token, record_override: a subject", "in progress", "Tester", "notes")
        code, out = run(self.root)   # a progress row's prose mention, as archived rows have them, is no override
        self.assertNotIn(f"FAIL — {prose} records override", out)

    # H-1 (review round 2): a collision renumbered after both rows were committed, the way AGENTS.md has it done
    def collide(self, g):
        """main (the fixture branch) and two branches from it: B commits a plain row, A a GOD row, both under the next id;
        main merges A; B merges main, keeps A's row and renumbers its own to the id after; main merges B. Returns
        (A's id, B's new id)."""
        texts = lambda: {p: (self.root / p).read_text(encoding="utf-8") for p in self.RECORDS}
        write = lambda t: [(self.root / p).write_text(v, encoding="utf-8") for p, v in t.items()]
        self.commit(g, "main base"); base = texts()
        g("checkout", "-q", "-b", "b-fixture")
        (plain,) = self.analyst_session("**Fixture decision of B.** plain", hour="12"); tb = texts()
        self.commit(g, "B: plain row")
        g("checkout", "-q", "-b", "a-fixture", "feat/god-row-fixture")
        (god,) = self.analyst_session(f"**Fixture override of A.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}", hour="11"); ta = texts()
        self.assertEqual(plain, god)
        self.set_god(num(god))
        self.commit(g, "A: god row")
        g("checkout", "-q", "feat/god-row-fixture")
        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", "a-fixture")
        g("checkout", "-q", "b-fixture")
        merged = {}
        for p in self.RECORDS:   # A's file, then B's own lines with its ids moved past A's
            mine = tb[p][len(base[p]):]
            n_dec, n_prg = num(god) + 1, max(int(x) for x in re.findall(r"(?m)^\| PRG-(\d+) ", ta["sdd/records/progress.md"])) + 1
            mine = mine.replace(f"| {plain} |", f"| DEC-{n_dec:03d} |").replace(f"fixture {plain}\n", f"fixture DEC-{n_dec:03d}\n")
            for k, old in enumerate(re.findall(r"(?m)^\| (PRG-\d+) ", mine)): mine = mine.replace(f"| {old} |", f"| PRG-{n_prg + k:03d} |", 1)
            merged[p] = ta[p] + mine
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-commit", "feat/god-row-fixture"],
                       cwd=self.root, capture_output=True, text=True)   # conflicts in the three files, resolved below
        write(merged); g("add", *self.RECORDS)
        g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "B merges main, renumbers its row")
        g("checkout", "-q", "feat/god-row-fixture")
        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", "b-fixture")
        return god, f"DEC-{num(god) + 1:03d}"

    def drop_collision_branches(self, g):
        for b in ("a-fixture", "b-fixture"): self.try_git("branch", "-q", "-D", b)

    def test_a_collision_renumbered_after_commit_is_no_edit(self):
        dec = self.root / "sdd/records/decisions.md"
        with self.fixture_branch() as g:
            try:
                god, moved = self.collide(g)
                with self.working_branch_at(g, "HEAD"):   # the working branch holds both merges
                    code, out = run(self.root)
                    self.assertEqual(code, 0, out[-3000:])
                    self.assertIn(f"{moved} | 2099-01-01 12:05 +07 | **Fixture decision of B.** plain", dec.read_text(encoding="utf-8"))
                    dec.write_text(dec.read_text(encoding="utf-8").replace("it affects SDD-GOD-02", "it affects SDD-GOD-03"), encoding="utf-8")
                    self.assertEditFails(god)   # A's row is still held
            finally:
                self.drop_collision_branches(g)

    def test_a_god_row_renumbered_away_from_the_working_branch_is_an_edit(self):   # a row merged there stays under its id
        dec = self.root / "sdd/records/decisions.md"
        with self.fixture_branch() as g:
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.commit(g, "god row")
            with self.working_branch_at(g, "HEAD"):   # merged: the working branch holds it
                text = dec.read_text(encoding="utf-8")
                dec.write_text(text.replace(f"| {row} |", f"| DEC-{num(row) + 1:03d} |"), encoding="utf-8")
                self.assertFails(self.REMOVED.format(row=row))

    def test_a_collision_renumbered_by_a_rewrite_after_a_push_is_no_edit(self):   # the upstream variant of H-1, base-relative
        dec = self.root / "sdd/records/decisions.md"
        with self.fixture_branch() as g:
            try:
                self.commit(g, "main base")
                start = g("rev-parse", "HEAD")
                g("checkout", "-q", "-b", "b-fixture")
                (plain,) = self.analyst_session("**Fixture decision of B.** plain", hour="12")
                self.commit(g, "B: plain row")
                g("update-ref", "refs/remotes/origin/b-fixture", "HEAD")   # B pushed it
                g("branch", "-q", "--set-upstream-to=origin/b-fixture")
                g("checkout", "-q", "-b", "a-fixture", start)
                (god,) = self.analyst_session(f"**Fixture override of A.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}", hour="11")
                self.set_god(num(god))
                self.commit(g, "A: god row")
                a_rows = {p: (self.root / p).read_text(encoding="utf-8") for p in self.RECORDS}
                a = g("rev-parse", "HEAD")
                g("checkout", "-q", "b-fixture")
                g("reset", "-q", "a-fixture")   # B rebases onto A and renumbers its row: the pushed commit is rewritten
                n = num(god) + 1
                dec.write_text(a_rows["sdd/records/decisions.md"] + f"| DEC-{n:03d} | 2099-01-01 12:05 +07 | **Fixture decision of B.** plain | Stephen Cheng (verdict); Claude (record, analyst) | fixture |\n", encoding="utf-8")
                (self.root / "sdd/records/standing.md").write_text(a_rows["sdd/records/standing.md"] + f"\n- fixture DEC-{n:03d}\n", encoding="utf-8")
                (self.root / "sdd/records/progress.md").write_text(a_rows["sdd/records/progress.md"], encoding="utf-8")
                self.commit(g, "B rebased: its row renumbered")
                with self.working_branch_at(g, a):   # A is merged; B is not
                    code, out = run(self.root)
                    self.assertNotIn("is a GOD row (or the correction of one)", out)
                    dec.write_text(dec.read_text(encoding="utf-8").replace("it affects SDD-GOD-02", "it affects SDD-GOD-03"), encoding="utf-8")
                    self.assertEditFails(god)
            finally:
                self.try_git("checkout", "-q", "--", *self.RECORDS)   # tearDown restores them
                g("checkout", "-q", "feat/god-row-fixture")
                self.try_git("update-ref", "-d", "refs/remotes/origin/b-fixture")
                self.try_git("config", "--unset", "branch.b-fixture.remote"); self.try_git("config", "--unset", "branch.b-fixture.merge")
                self.drop_collision_branches(g)

    def test_a_statement_citing_a_file_with_a_wrong_digest_fails(self):   # L-a
        (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} risks: as sdd/sdd.toml {'0' * 64} states")
        self.set_god(num(row))
        self.assertFails(rf"FAIL — {row} carries override: tokens but names sdd/sdd.toml under risks: with SHA-256 0000000000000000…")

    def fake_git(self, refuse):
        """A git on PATH that fails the calls whose arguments include `refuse` and runs the real git otherwise."""
        real = shutil.which("git"); d = self.tmp / "fake-git"; d.mkdir(exist_ok=True)
        (d / "git").write_text(f'#!/bin/sh\ncase " $* " in *" {refuse} "*) exit 1;; esac\nexec "{real}" "$@"\n', encoding="utf-8")
        (d / "git").chmod(0o755)
        return {**os.environ, "SDD_ROOT": str(self.root), "SDD_CHECK_NOW": CLOCK, "PATH": f"{d}{os.pathsep}{os.environ.get('PATH', '')}"}

    def test_an_unreadable_configuration_history_fails(self):   # L-b
        for refuse, needle in (("--full-history", r"FAIL — the history of sdd/sdd.toml could not be read"),
                               ("--batch", r"FAIL — the versions of sdd/sdd.toml could not be read \(0 of \d+\)")):
            with self.subTest(refuse=refuse):
                r = subprocess.run([sys.executable, str(TOOL), "--check"], env=self.fake_git(refuse), capture_output=True, text=True, timeout=300)
                self.assertEqual(r.returncode, 1, (r.stdout + r.stderr)[-3000:])
                self.assertRegex(r.stdout, needle)

    def test_an_unreadable_history_fails(self):   # L1
        (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
        self.set_god(num(row))
        head = self.root / ".git/HEAD"; saved = head.read_text(encoding="utf-8")
        try:
            head.write_text("ref: refs/heads/no-such-branch-fixture\n", encoding="utf-8")   # git log has nothing to read
            self.assertFails(r"FAIL — the history of sdd/records/decisions.md could not be read")
        finally:
            head.write_text(saved, encoding="utf-8")

    def test_a_line_break_other_than_newline_in_the_decision_log_fails(self):   # L2; a lone CR too (review round 10, L-5)
        for brk in ("\u2028", "\r"):
            with self.subTest(repr(brk)):
                self.tearDown(); self.setUp()
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}{brk}more")
                self.set_god(num(row))
                self.assertFails(r"FAIL — sdd/records/decisions.md holds a line break other than \\n")
        with self.subTest("a CRLF inside a row"):   # one LF (review round 11, L-4): the rest of the row is no row
            self.tearDown(); self.setUp()
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}\r\nmore")
            self.set_god(num(row))
            self.assertFails(r"FAIL — sdd/records/decisions\.md:\d+ is not a decision row \('more")

    def test_a_decision_log_checked_out_with_crlf_passes(self):   # review round 11, L-4: core.autocrlf=true
        dec = self.root / "sdd/records/decisions.md"
        with self.fixture_branch() as g:
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.commit(g, "god row")
            dec.write_bytes(dec.read_bytes().replace(b"\r\n", b"\n").replace(b"\n", b"\r\n"))
            code, out = run(self.root)
            self.assertEqual(code, 0, out[-3000:])
            self.assertIn("1 GOD row(s) from", out)

    def test_agent_account_must_be_exempt_from_approval(self):   # C-37 v0.11 (DEC-342 answer 3 A)
        # no real value is pinned: the account is set in sdd.toml before the adoption (review round 2, M-b)
        cfg = self.root / "sdd/sdd.toml"; text = cfg.read_text(encoding="utf-8")
        text = re.sub(r"(?m)^agent_account\s*=.*\n", "", text)
        self.assertEqual(len(re.findall(r"(?m)^\[roles\]\n", text)), 1); self.assertEqual(len(re.findall(r"(?m)^approval_optional_authors = .*$", text)), 1)
        def config(account, exempt):
            t = re.sub(r"(?m)^approval_optional_authors = .*$", "approval_optional_authors = " + exempt, text)
            cfg.write_text(t.replace("\n[roles]\n", f'\n[roles]\nagent_account = "{account}"\n'), encoding="utf-8")
        config("", '["zintaen"]')
        code, out = run(self.root)   # empty: passes
        self.assertEqual(code, 0, out[-3000:])
        self.assertIn("agent sessions' GitHub account: (not set)", out)
        config("cyberos-agent", '["zintaen"]')
        self.assertFails(r"FAIL — configuration: roles.agent_account: cyberos-agent is not in review.approval_optional_authors")
        config("cyberos-agent", '["zintaen", "cyberos-agent"]')
        code, out = run(self.root)
        self.assertEqual(code, 0, out[-3000:])
        self.assertIn("agent sessions' GitHub account: cyberos-agent", out)

    def test_god_risks_cut_over_past_the_last_decision_row_fails(self):   # REC-AUDIT-004 F-066, as the other cut-overs
        self.set_enforcement(god_risks_from_dec=100000)
        self.assertFails(r"configuration: enforcement.god_risks_from_dec = 100000 lies past the last decision row .*so nothing is enforced")

    # Review round 4 (the reviewer's reproductions R1 to R8): the base GOD rows and the key are judged against comes from
    # the gate's merge ref, a push's HEAD or the base commit's own sdd.toml, never from the change's configuration (H-1);
    # git is given fully qualified refs (H-2); a missing working branch is never a silent fallback to HEAD (M-1); a cited
    # file is read at the row's first commit (M-2); a cited path is normalised (L-1, in the risks table above).
    WK_REF = "refs/remotes/origin/impl/first-wave"
    ALIASES = "(?: or main)?"   # implementation.branch_aliases while the working branch is renamed to main
    KEY0 = r"FAIL — configuration: enforcement\.god_risks_from_dec = 0, but commit [0-9a-f]{12} set it to"

    def gate(self, event="pull_request", base_ref="impl/first-wave", before=None, ref="refs/heads/impl/first-wave",
             default="impl/first-wave"):
        """The variables of the gate's run on this fixture: GitHub Actions on its own checkout. The event file holds
        repository.default_branch when `default` is given (review 6074616562, H2). A push run's event file holds
        github.event.before when `before` is given (a commit, or a literal value), and no before key otherwise (review
        round 13, M-1)."""
        env = {"GITHUB_ACTIONS": "true", "GITHUB_WORKSPACE": str(self.root), "GITHUB_EVENT_NAME": event, "GITHUB_BASE_REF": base_ref,
               "GITHUB_REF": ref}
        ev = self.tmp / f"event-{len(list(self.tmp.glob('event-*.json')))}.json"
        data = {} if default is None else {"repository": {"default_branch": default}}
        if event == "push" and before is not None:
            if not re.fullmatch(r"[0-9a-f]{40}|0+", before):
                before = subprocess.run(["git", "rev-parse", before], cwd=self.root, capture_output=True, text=True).stdout.strip()
            data["before"] = before
        ev.write_text(json.dumps(data), encoding="utf-8")
        env["GITHUB_EVENT_PATH"] = str(ev)
        return env

    def set_branch(self, name):
        """implementation.branch in the working tree's sdd.toml: the change's own configuration."""
        cfg = self.root / "sdd/sdd.toml"; t = cfg.read_text(encoding="utf-8")
        t2 = re.sub(r'(?m)^branch = "impl/first-wave"', f'branch = "{name}"', t, count=1)
        self.assertNotEqual(t2, t); cfg.write_text(t2, encoding="utf-8")

    @contextlib.contextmanager
    def refs_at(self, g, refs):
        """Fully qualified refs {ref: commit, or None to delete it} for the block, put back afterwards. After the rename to
        main, the copy holds the working branch at main. When `refs` names a ref of impl/first-wave, refs_at also deletes
        the ref of main of the same kind. It does not do this when `refs` names that ref of main. The block then has one
        ref of the working branch, as before the rename."""
        refs = {**{r[:-len("impl/first-wave")] + "main": None for r in refs if r in (self.WK_REF, "refs/heads/impl/first-wave")}, **refs}
        was = {r: subprocess.run(["git", "rev-parse", "-q", "--verify", r], cwd=self.root, capture_output=True, text=True).stdout.strip() for r in refs}
        try:
            for r, v in refs.items():
                if v is None: self.try_git("update-ref", "-d", r)
                else: g("update-ref", r, g("rev-parse", v))
            yield
        finally:
            for r, v in was.items():
                if v: g("update-ref", r, v)
                else: self.try_git("update-ref", "-d", r)

    def merge_ref(self, g):
        """start, then god (a GOD row and the key) on the fixture branch; decoy-fixture from start adds the row's edited
        text (D1) and takes it out (D2), merges god and edits the row; HEAD is left on the gate's merge ref of god and
        decoy-fixture (god its first parent). Returns (row, start, god, decoy-fixture's head)."""
        dec = self.root / "sdd/records/decisions.md"
        self.commit(g, "start", *self.RECORDS, "sdd/sdd.toml"); start = g("rev-parse", "HEAD")
        (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
        self.set_god(num(row))
        self.commit(g, "god row", *self.RECORDS, "sdd/sdd.toml"); god = g("rev-parse", "HEAD")
        line = next(x for x in dec.read_text(encoding="utf-8").split("\n") if x.startswith(f"| {row} |"))
        g("checkout", "-q", "-b", "decoy-fixture", start)
        before = dec.read_text(encoding="utf-8")
        dec.write_text(before + line.replace("SDD-GOD-02", "SDD-GOD-03") + "\n", encoding="utf-8")
        self.commit(g, "D1", "sdd/records/decisions.md")
        dec.write_text(before, encoding="utf-8")
        self.commit(g, "D2", "sdd/records/decisions.md")
        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", god)
        dec.write_text(dec.read_text(encoding="utf-8").replace("it affects SDD-GOD-02", "it affects SDD-GOD-03"), encoding="utf-8")
        self.commit(g, "edit the god row", "sdd/records/decisions.md"); head = g("rev-parse", "HEAD")
        g("checkout", "-q", "--detach", god)
        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", "decoy-fixture")
        self.assertEqual(g("rev-parse", "HEAD^1"), god)
        return row, start, god, head

    def leave_merge_ref(self, g):
        if (self.root / ".git/MERGE_HEAD").exists(): self.try_git("merge", "--abort")
        g("checkout", "-q", "-f", "feat/god-row-fixture")
        for b in ("decoy-fixture", "side-fixture"): self.try_git("branch", "-q", "-D", b)

    def assertFailsIn(self, needle, env):
        code, out = run(self.root, env)
        self.assertEqual(code, 1, out[-3000:])
        self.assertRegex(out, needle)

    def test_the_base_is_never_taken_from_the_change_s_own_configuration(self):   # H-1: R1, R2, R3, R5
        """On the gate's merge ref, with implementation.branch of the change left alone (R1), naming a stale branch (R2),
        the pull request's own head branch (R3) or no branch at all (R5): the edit of the merged GOD row fails, and so does
        the key set to 0, locally (the working branch read from the base commit's sdd.toml) and in the gate (the merge
        ref's first parent); a changed implementation.branch fails on its own."""
        for case, named in (("R1", None), ("R2", "stale-fixture"), ("R3", "decoy-fixture"), ("R5", "no-such-fixture")):
            self.tearDown(); self.setUp()   # each case from the same records
            with self.subTest(case=case), self.fixture_branch() as g:
                try:
                    row, start, god, head = self.merge_ref(g)
                    refs = {self.WK_REF: god, "refs/remotes/origin/stale-fixture": start, "refs/remotes/origin/decoy-fixture": head}
                    with self.refs_at(g, refs):
                        if named: self.set_branch(named)
                        for env in (None, self.gate()):
                            code, out = run(self.root, env)
                            self.assertEqual(code, 1, out[-3000:])
                            self.assertRegex(out, self.EDITED.format(row=row) + " in commit")
                            changed = (rf"FAIL — configuration: implementation\.branch names {re.escape(named or '')} here but impl/first-wave{self.ALIASES} as committed at"
                                       r" .* merged by an owner bypass and recorded by a decision row in an analyst session")   # round 8: this path keeps its advice
                            (self.assertRegex if named else self.assertNotRegex)(out, changed)
                        self.set_enforcement(god_risks_from_dec=0)   # the change switches the key off: the base's floor holds
                        for env in (None, self.gate()):
                            code, out = run(self.root, env)
                            self.assertRegex(out, self.KEY0)
                            self.assertRegex(out, self.EDITED.format(row=row) + " in commit")
                finally:
                    self.leave_merge_ref(g)

    def test_a_tag_of_the_working_branch_s_name_never_stands_in(self):   # H-2: R4
        with self.fixture_branch() as g:
            try:
                row, start, god, head = self.merge_ref(g)
                tags = ("refs/tags/origin/impl/first-wave", "refs/tags/impl/first-wave", "refs/tags/refs/remotes/origin/impl/first-wave")
                with self.refs_at(g, {self.WK_REF: god, **{t: start for t in tags}}):
                    for env in (None, self.gate()):
                        code, out = run(self.root, env)
                        self.assertRegex(out, self.EDITED.format(row=row) + " in commit")
                        self.assertNotIn("implementation.branch names", out)
                    self.set_enforcement(god_risks_from_dec=0)
                    for env in (None, self.gate()):
                        code, out = run(self.root, env)
                        self.assertRegex(out, self.KEY0)
            finally:
                self.leave_merge_ref(g)

    def test_without_the_working_branch_there_is_no_base(self):   # M-1: R6; review round 12, R1 point 2
        """A pull request adds a GOD row and, in a later commit, a row hiding an override token, a progress row carrying one
        dated after the cut-over, one with a time that does not parse and one dated in the past. With origin's working
        branch the added rows fail, locally and in the gate. With no ref of the working branch there is no base, never
        HEAD: a local run warns and still judges the decision log from the cut-over line and the progress rows dated after
        the cut-over or undated, not the past-dated one (history); the gate fails."""
        with self.fixture_branch() as g:
            try:
                (plain,) = self.analyst_session("**Fixture plain.** plain", hour="09")
                self.set_god(num(plain)); self.commit(g, "key", *self.RECORDS, "sdd/sdd.toml"); base = g("rev-parse", "HEAD")
                g("checkout", "-q", "-b", "decoy-fixture", base)
                (row, hid) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}",
                                                  f"**Hidden.** over*ride:C-12 subject:{'e' * 40}")
                late = self.prg("**Late.** override:C-12 subject:" + "e" * 40, "reported complete", "Stephen Cheng (verdict)", "next: none", t="2099-01-01 10:08 +07")
                undated = self.prg("**Undated.** override:C-12 subject:" + "e" * 40, "reported complete", "Stephen Cheng (verdict)", "next: none", t="soon")
                past = self.prg("**Past.** override:C-12 subject:" + "e" * 40, "reported complete", "Stephen Cheng (verdict)", "next: none", t="2026-01-01 10:00 +07")
                self.commit(g, "add the rows")
                g("checkout", "-q", "--detach", base)
                g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", "decoy-fixture")
                hiding = self.HIDING.format(row=hid)
                carried = r"FAIL — {} is a progress row carrying override: tokens that the base does not hold"
                with self.refs_at(g, {self.WK_REF: base, "refs/heads/impl/first-wave": None}):
                    for env in (None, self.gate()):
                        code, out = run(self.root, env)
                        self.assertRegex(out, hiding)
                        for p_ in (late, undated, past): self.assertRegex(out, carried.format(p_))
                        self.assertNotIn("shares a commit with HEAD", out)
                gone = (r"neither refs/remotes/origin/impl/first-wave nor refs/heads/impl/first-wave"
                        r"(?: nor refs/remotes/origin/main nor refs/heads/main)? shares a commit with HEAD: there is no base")
                with self.refs_at(g, {self.WK_REF: None, "refs/heads/impl/first-wave": None}):
                    code, out = run(self.root)
                    self.assertRegex(out, "WARNING: " + gone)
                    self.assertRegex(out, hiding)   # judged as added, never held by HEAD
                    for p_ in (late, undated): self.assertRegex(out, carried.format(p_))
                    self.assertNotRegex(out, carried.format(past))   # history before the cut-over
                    self.assertFailsIn("FAIL — " + gone, self.gate("workflow_dispatch"))
                    code, out = run(self.root, self.gate())   # the merge ref's first parent is the base, but it cannot be checked
                    self.assertRegex(out, r"FAIL — a pull-request run: refs/remotes/origin/impl/first-wave names no commit")
                    self.assertRegex(out, hiding)
            finally:
                self.leave_merge_ref(g)

    def test_the_gate_takes_its_base_from_the_event(self):   # H-1: a pull request's merge ref; round 13 M-1: a push's previous tip
        """A push run's base is github.event.before, which must lie on HEAD's first-parent line: a missing value, or one off
        that line, fails (an all-zero value, the branch's creation, is test_a_push_creating_the_branch's), and a push that adds a bad line fails (the lines it adds are judged). A tag's push adds
        no line: its base is HEAD. A pull-request run's base is the merge ref's first parent, origin's base branch tip."""
        with self.fixture_branch() as g:
            try:
                self.own_commit(g); prev = g("rev-parse", "HEAD")
                self.own_commit(g); tip = g("rev-parse", "HEAD")
                g("checkout", "-q", "-b", "side-fixture", tip); self.own_commit(g); side = g("rev-parse", "HEAD")
                g("checkout", "-q", "feat/god-row-fixture")
                with self.refs_at(g, {self.WK_REF: tip}):
                    code, out = run(self.root, self.gate("push", before=prev))   # the tip before the push, on HEAD's line
                    self.assertEqual(code, 0, out[-3000:])
                    code, out = run(self.root, self.gate("push", ref="refs/tags/sdd-v9.9.9"))   # a tag: HEAD, no before needed
                    self.assertEqual(code, 0, out[-3000:])
                    for name, before, needle in (
                            ("no before", None, r"github\.event\.before is missing in GITHUB_EVENT_PATH"),
                            ("a before off HEAD's first-parent line (a force push)", side,
                             rf"FAIL — a push run whose previous tip {side[:12]} \(github\.event\.before\) is not on HEAD's first-parent line")):
                        with self.subTest(name):
                            self.assertFailsIn(needle, self.gate("push", before=before))
                    self.assertFailsIn(r"FAIL — a pull-request run \(GITHUB_EVENT_NAME=pull_request\) whose HEAD is not the gate's merge ref", self.gate())
                    self.own_commit(g); ahead = g("rev-parse", "HEAD")   # a commit origin's working branch does not hold
                    g("checkout", "-q", "--detach", ahead)   # a merge whose first parent is not origin's base branch
                    g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", "side-fixture")
                    self.assertFailsIn(rf"FAIL — a pull-request run: the merge ref's first parent {ahead[:12]} is not refs/remotes/origin/impl/first-wave nor on its first-parent line", self.gate())
                    g("checkout", "-q", "--detach", tip)   # the merge ref proper: its first parent is the base branch's tip
                    g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", "side-fixture")
                    code, out = run(self.root, self.gate())
                    self.assertEqual(code, 0, out[-3000:])
                    self.assertFailsIn(r"FAIL — a pull-request run: refs/remotes/origin/no-such-fixture names no commit", self.gate(base_ref="no-such-fixture"))
            finally:
                self.leave_merge_ref(g)

    def set_aliases(self, *names):
        """implementation.branch_aliases in the working tree's sdd.toml: `names`, or no key when none is given."""
        cfg = self.root / "sdd/sdd.toml"; t = re.sub(r"(?m)^branch_aliases\s*=.*\n", "", cfg.read_text(encoding="utf-8"))
        line = f"branch_aliases = [{', '.join(json.dumps(n) for n in names)}]\n" if names else ""
        t2 = re.sub(r'(?m)^(branch = "[^"\n]*".*\n)', lambda m: m[1] + line, t, count=1)
        self.assertRegex(t2, r'(?m)^branch = "'); cfg.write_text(t2, encoding="utf-8")

    def name_branch(self, name):
        """implementation.branch in the working tree's sdd.toml, whatever it names now."""
        cfg = self.root / "sdd/sdd.toml"; t = cfg.read_text(encoding="utf-8")
        t2 = re.sub(r'(?m)^branch = "[^"\n]*"', f'branch = "{name}"', t, count=1)
        self.assertNotEqual(t2, t); cfg.write_text(t2, encoding="utf-8")

    def test_a_name_in_branch_aliases_is_the_working_branch(self):   # the rename of impl/first-wave to main, step 2
        """The working branch has the names of implementation.branch and implementation.branch_aliases, as the base's
        sdd.toml gives them. A gate run accepts only the name that its event gives as repository.default_branch (review
        6074616562, H2). A pull request into that name passes, also when only the alias's ref exists (after the rename on
        GitHub), and so do a push, a tag push and a local run. A pull request or a push into the other name fails, and so
        does a run whose event gives no default branch. A pull request into a name that the base does not list fails, and
        an alias that only the change adds does not count for its own run. A change may make an alias of the base its
        implementation.branch (the rename's last step); a name that the base does not list still fails."""
        into = r"FAIL — a pull-request run into {to}, but the working branch is {names} \(implementation\.branch as committed at the base"
        renamed = {self.WK_REF: None, "refs/heads/impl/first-wave": None}
        with self.fixture_branch() as g:
            try:
                # the alias is main-fixture, not main: the fixture is a copy of this repository, and a clone of it can
                # hold refs/remotes/origin/main after the rename, so the literal name would let this repository's own
                # refs decide the test
                self.set_aliases("main-fixture")
                self.commit(g, "the base lists an alias", "sdd/sdd.toml"); tip = g("rev-parse", "HEAD")
                g("checkout", "-q", "-b", "side-fixture", tip); self.own_commit(g)
                self.merge_onto(g, tip, "side-fixture")
                with self.subTest("before the rename: both names have a ref"), self.refs_at(g, {
                        self.WK_REF: tip, "refs/remotes/origin/main-fixture": tip, "refs/remotes/origin/other-fixture": tip}):
                    for to in ("impl/first-wave", "main-fixture"):
                        code, out = run(self.root, self.gate(base_ref=to, default=to))
                        self.assertEqual(code, 0, out[-3000:])
                    self.assertFailsIn(into.format(to="other-fixture", names="impl/first-wave"), self.gate(base_ref="other-fixture"))
                    code, out = run(self.root)   # a local run: both refs resolve, so it warns (review 6074616562, M2)
                    self.assertEqual(code, 0, out[-3000:])
                    self.assertIn("WARNING: the refs of more than one name of the working branch resolve here (refs/remotes/origin/impl/first-wave,"
                                  " refs/remotes/origin/main-fixture). This run uses refs/remotes/origin/impl/first-wave. If GitHub has"
                                  " renamed the branch, run git fetch --prune origin", out)
                with self.subTest("a pull request into the name that is not the default branch"), self.refs_at(g, {
                        self.WK_REF: tip, "refs/remotes/origin/main-fixture": tip}):
                    for to, default in (("main-fixture", "impl/first-wave"), ("impl/first-wave", "main-fixture")):
                        self.assertFailsIn(into.format(to=to, names=default), self.gate(base_ref=to, default=default))
                    for default in (None, "other-fixture"):
                        self.assertFailsIn(r"FAIL — a pull_request run, and the working branch has the names impl/first-wave and"
                                           rf" main-fixture \(.*repository\.default_branch as {default or '[(]none[)]'}\.",
                                           self.gate(default=default))
                    self.assertFailsIn(r"FAIL — a push run to refs/heads/main-fixture, but the working branch is impl/first-wave \(",
                                       self.gate("push", before=tip, ref="refs/heads/main-fixture"))
                    # review 6074616562 (M2): the run refuses the base before it reads the kit state, so a stale branch
                    # of the other name with the kit off does not make the check pass without checking
                    cur = g("rev-parse", "HEAD"); cfg = self.root / "sdd/sdd.toml"
                    g("checkout", "-q", "--detach", tip); cfg.write_text(cfg.read_text(encoding="utf-8") + "\n[kit]\noff = true\n", encoding="utf-8")
                    self.commit(g, "the kit off on the stale name", "sdd/sdd.toml"); off = g("rev-parse", "HEAD")
                    g("checkout", "-q", "-f", "--detach", cur)
                    with self.refs_at(g, {"refs/remotes/origin/main-fixture": off}):
                        code, out = run(self.root, self.gate(base_ref="main-fixture"))
                        self.assertEqual(code, 1, out[-3000:])
                        self.assertRegex(out, r"FAIL — a pull-request run into main-fixture, but the default branch in GITHUB_EVENT_PATH is"
                                              r" impl/first-wave\. The working branch has the names impl/first-wave and main-fixture\.")
                        for line in ("kit state read at", "kit off since"):   # review L-new-2: a refused run reads no kit state
                            self.assertNotIn(line, out)
                with self.subTest("the default branch's names count, when the change and the other name list one name (review L-r3-1)"):
                    # the change removes the alias from its own sdd.toml, and origin/main-fixture names a commit with one
                    # name and the kit off: only origin/impl/first-wave, the default branch, lists both names (L-new-1)
                    cur = g("rev-parse", "HEAD"); cfg = self.root / "sdd/sdd.toml"
                    g("checkout", "-q", "--detach", tip); self.set_aliases()
                    cfg.write_text(cfg.read_text(encoding="utf-8") + "\n[kit]\noff = true\n", encoding="utf-8")
                    self.commit(g, "one name and the kit off on the other name", "sdd/sdd.toml"); off1 = g("rev-parse", "HEAD")
                    g("checkout", "-q", "-f", "--detach", cur); self.set_aliases()
                    self.commit(g, "the change lists one name", "sdd/sdd.toml")
                    try:
                        with self.refs_at(g, {self.WK_REF: tip, "refs/remotes/origin/main-fixture": off1}):
                            code, out = run(self.root, self.gate(base_ref="main-fixture"))
                            self.assertEqual(code, 1, out[-3000:])
                            self.assertRegex(out, r"FAIL — a pull-request run into main-fixture, but the default branch in GITHUB_EVENT_PATH is"
                                                  r" impl/first-wave\. The working branch has the names impl/first-wave and main-fixture\.")
                            self.assertNotIn("kit off since", out)
                    finally:
                        g("checkout", "-q", "-f", "--detach", cur)
                with self.subTest("after the rename: only the alias has a ref"), self.refs_at(g, {**renamed, "refs/remotes/origin/main-fixture": tip}):
                    for env in (self.gate(base_ref="main-fixture", default="main-fixture"),
                                self.gate("push", before=tip, ref="refs/heads/main-fixture", default="main-fixture"), None):
                        code, out = run(self.root, env)
                        self.assertEqual(code, 0, out[-3000:])
                        self.assertNotIn("shares a commit with HEAD", out)
                    self.assertIn("kit state read at refs/remotes/origin/main-fixture", out)   # the local run, last
                with self.subTest("a tag push when only the alias has a ref"), self.refs_at(g, {   # review 6074616562, M3
                        **renamed, "refs/remotes/origin/main-fixture": "HEAD"}):
                    code, out = run(self.root, self.gate("push", ref="refs/tags/v0.0.0-fixture", default="main-fixture"))
                    self.assertEqual(code, 0, out[-3000:])
                    self.assertNotIn("shares a commit with HEAD", out)
                    self.assertFailsIn(r"FAIL — a push run, and the working branch has the names impl/first-wave and main-fixture",
                                       self.gate("push", ref="refs/tags/v0.0.0-fixture", default=None))
                g("checkout", "-q", "-f", "feat/god-row-fixture")
                with self.subTest("the change makes the alias its implementation.branch"):
                    self.name_branch("main-fixture"); self.set_aliases()
                    self.commit(g, "the rename's last step", "sdd/sdd.toml")
                    self.merge_onto(g, tip, "feat/god-row-fixture")
                    with self.refs_at(g, {**renamed, "refs/remotes/origin/main-fixture": tip}):
                        code, out = run(self.root, self.gate(base_ref="main-fixture", default="main-fixture"))
                        self.assertEqual(code, 0, out[-3000:])
                        self.assertNotIn("implementation.branch names", out)
                g("checkout", "-q", "-f", "feat/god-row-fixture")
                with self.subTest("the change names a branch that the base does not list"):
                    self.name_branch("other-fixture")
                    self.commit(g, "another name", "sdd/sdd.toml")
                    self.merge_onto(g, tip, "feat/god-row-fixture")
                    with self.refs_at(g, {self.WK_REF: tip, "refs/remotes/origin/other-fixture": tip}):
                        self.assertFailsIn(r"FAIL — configuration: implementation\.branch names other-fixture here but impl/first-wave or main-fixture"
                                           r" as committed at the base [0-9a-f]{12}", self.gate(base_ref="other-fixture"))
                g("checkout", "-q", "-f", "-B", "feat/god-row-fixture", tip)
                with self.subTest("an alias that only the change adds does not count for its own run"):
                    self.set_aliases(); self.commit(g, "the base lists no alias", "sdd/sdd.toml"); bare = g("rev-parse", "HEAD")
                    self.set_aliases("main-fixture"); self.commit(g, "the change adds an alias", "sdd/sdd.toml")
                    self.merge_onto(g, bare, "feat/god-row-fixture")
                    with self.refs_at(g, {self.WK_REF: bare, "refs/remotes/origin/main-fixture": bare}):
                        self.assertFailsIn(into.format(to="main-fixture", names="impl/first-wave"), self.gate(base_ref="main-fixture"))
                        code, out = run(self.root, self.gate())
                        self.assertEqual(code, 0, out[-3000:])
                        # review 6074616562 (M3): with one name too, a push run to another branch fails
                        self.assertFailsIn(r"FAIL — a push run to refs/heads/main-fixture, but the working branch is impl/first-wave \(",
                                           self.gate("push", before=bare, ref="refs/heads/main-fixture"))
                with self.subTest("a replayed push to the alias, the base lists one name (review M-new-2)"), self.refs_at(g, {
                        self.WK_REF: bare, "refs/remotes/origin/main-fixture": bare}):
                    # the replay sets GITHUB_REF to the name it reads (GOD_WK), so the push-ref check does not apply to it
                    env = self.gate("push", before=bare, ref="refs/heads/main-fixture", default="main-fixture")
                    nonce = "f" * 40; ev = Path(env["GITHUB_EVENT_PATH"])
                    ev.write_text(json.dumps({**json.loads(ev.read_text(encoding="utf-8")), "sdd_replay_nonce": nonce}), encoding="utf-8")
                    env.update(SDD_REPLAY_UNIT=nonce)
                    code, out = run(self.root, env)
                    self.assertIn("SDD_REPLAY_UNIT is set: this run is one replayed push", out)
                    self.assertNotIn("a push run to refs/heads/main-fixture", out)
                    self.assertEqual(code, 0, out[-3000:])
            finally:
                self.leave_merge_ref(g)

    def test_a_push_that_adds_a_bad_line_fails(self):   # review round 13, M-1 and L-8 (probes P3, P9, P9c)
        """Each push is judged against the tip before it, so what it adds fails as in a pull request: a line that is no row,
        an edit of the GOD row or of an older row the base holds, a progress row carrying override:."""
        dec, log = self.root / "sdd/records/decisions.md", self.root / "sdd/records/progress.md"
        with self.god_on_base() as (g, (row,)):
            kept = {f: f.read_text(encoding="utf-8") for f in (dec, log)}
            n = self.next_id("PRG")
            for name, f, edit, needle in (
                    ("a line that is no row, hiding a token", dec, lambda t: t + f"Note: over*ride:C-12 subject:{'e' * 40} (no row)\n",
                     r"FAIL — sdd/records/decisions\.md:\d+ is not a decision row \('Note: over"),
                    ("the GOD row edited", dec, lambda t: t.replace("it affects SDD-GOD-02", "it affects SDD-GOD-09"), self.EDITED.format(row=row)),
                    ("an older row edited", dec, lambda t: t.replace("| DEC-050 | ", "| DEC-050 | x ", 1), self.CHANGED),
                    ("a progress row carrying override:", log, lambda t: t + f"| PRG-{n:03d} | 2099-01-01 10:08 +07 | **Late.** override:C-12 subject:{'e' * 40} | reported complete | Stephen Cheng (verdict) | next: none |\n",
                     rf"FAIL — PRG-{n:03d} is a progress row carrying override: tokens that the base does not hold")):
                with self.subTest(name):
                    for f_, t in kept.items(): f_.write_text(t, encoding="utf-8")
                    self.commit(g, "the tip before the push"); prev = g("rev-parse", "HEAD")
                    self.assertNotEqual(edit(kept[f]), kept[f]); f.write_text(edit(kept[f]), encoding="utf-8")
                    self.commit(g, f"pushed: {name}")
                    with self.working_branch_at(g, "HEAD"):   # origin's working branch is the pushed tip
                        self.assertFailsIn(needle, self.gate("push", before=prev))

    def test_a_push_creating_the_branch(self):   # review round 14, departure 2 and L-5 (probes N9, N3d, N3e)
        """An all-zero github.event.before is the branch's creation: with the key 0 at HEAD and never set above 0 on HEAD's
        first-parent line the run warns and judges no GOD row (N9); otherwise it fails, never falling back to the
        merge-base. A before that is absent is "missing"; one that is no full lower-case object id is named so (L-5)."""
        zero = "0" * 40
        creating = r"a push run creating the branch \(github\.event\.before is all zero\)"
        with self.fixture_branch() as g:
            self.own_commit(g); prev = g("rev-parse", "HEAD")
            self.own_commit(g)
            with self.working_branch_at(g, "HEAD"):
                with self.subTest("the key 0, never set: warns, judges nothing (N9)"):
                    code, out = run(self.root, self.gate("push", before=zero))
                    self.assertEqual(code, 0, out[-3000:])
                    self.assertRegex(out, rf"WARNING: {creating}, with enforcement\.god_risks_from_dec 0 at HEAD")
                    self.assertNotIn("GOD rows (from", out)
                with self.subTest("an upper-case before (L-5)"):
                    env = self.gate("push", before=prev)
                    Path(env["GITHUB_EVENT_PATH"]).write_text(json.dumps({"before": prev.upper()}), encoding="utf-8")
                    self.assertFailsIn(rf"github\.event\.before is '{prev.upper()}', not a full lower-case object id in GITHUB_EVENT_PATH", env)
                with self.subTest("an event that is a list (L-5)"):
                    env = self.gate("push", before=prev)
                    Path(env["GITHUB_EVENT_PATH"]).write_text(json.dumps([prev]), encoding="utf-8")
                    self.assertFailsIn(r"github\.event\.before is missing in GITHUB_EVENT_PATH", env)
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row)); key = self.floor() or num(row)
            self.commit(g, "god row and the key", *self.RECORDS, "sdd/sdd.toml"); set_at = g("rev-parse", "HEAD")
            with self.working_branch_at(g, "HEAD"):
                with self.subTest("the key set at HEAD: fails"):
                    self.assertFailsIn(rf"FAIL — {creating}, but enforcement\.god_risks_from_dec is set to {key} by commit {set_at[:12]}", self.gate("push", before=zero))
            self.set_enforcement(god_risks_from_dec=0)
            self.commit(g, "the key back to 0", "sdd/sdd.toml")
            with self.working_branch_at(g, "HEAD"):
                with self.subTest("the key 0 at HEAD, set above 0 earlier on its line: fails"):
                    self.assertFailsIn(rf"FAIL — {creating}, but enforcement\.god_risks_from_dec is set to {key} by commit {set_at[:12]}", self.gate("push", before=zero))

    def test_a_run_a_person_starts_while_the_kit_is_off_passes_and_says_it_did_not_check(self):   # T-STATE02-07 (R13), AC-103
        """REQ-KITOFF-02: `status.py --check` that a person starts exits 0 while the kit is off and prints that it did not
        check. The decision log of the fixture holds a fault, so the same run fails with the kit on: exit 0 alone does not
        show that nothing was checked."""
        cfg, dec = self.root / "sdd/sdd.toml", self.root / "sdd/records/decisions.md"
        with self.commit_clock(), self.fixture_branch() as g:
            held = [x for x in dec.read_text(encoding="utf-8").split("\n") if x.startswith("| DEC-")]
            dec.write_text(dec.read_text(encoding="utf-8").replace(held[-1] + "\n", held[-1] + "\n" + held[-1] + "\n"), encoding="utf-8")
            with self.subTest("the kit on: the fault fails the run"), self.working_branch_at(g, "HEAD"):
                code, out = run(self.root)
                self.assertEqual(code, 1, out[-3000:]); self.assertIn("FAIL", out)
                self.assertNotIn("kit off since", out)
            cfg.write_text(cfg.read_text(encoding="utf-8") + "\n[kit]\noff = true\n", encoding="utf-8")
            self.commit(g, "the kit off", "sdd/sdd.toml"); off = g("rev-parse", "HEAD")
            with self.subTest("the kit off: the run passes and says so"), self.working_branch_at(g, "HEAD"):
                code, out = run(self.root)
                self.assertEqual(code, 0, out[-3000:]); self.assertNotIn("FAIL", out)
                self.assertRegex(out, rf"(?m)^kit off since {off[:12]}[0-9a-f]* .*: the check passes without checking$")
                self.assertNotIn("Repository", out)   # no section of the check ran

    def test_god_lines_merged_while_the_kit_was_off_are_judged_when_it_is_turned_on(self):   # review round 20, M-1 (offgap.py)
        """REQ-KITOFF-04: A adopts the key, B1 turns the kit off ([kit] off = true), B2 adds a GOD row holding a non-ASCII
        character while it is off (its own run passes without checking), C turns it on. The push of C (before = B2) and a
        pull request whose merge ref's first parent is B2 judge against A, the nearest commit of the base's first-parent
        line with the kit on, and fail on B2's row; with no such commit (the line begins at B1, or a shallow boundary there)
        the run fails closed, naming the reason. Review round 21: a commit inside the span with a configuration problem or
        without sdd.toml does not end it (M-1); a GOD row added and then edited or removed while off, and the key adopted
        while off and set back to 0, fail when the kit is turned on, since those rules read up to the unmoved base (H-1)."""
        cfg = self.root / "sdd/sdd.toml"
        bad = r"holds 'override:' and the non-ASCII character U\+00A7"
        moved = r"the kit is off at the base [0-9a-f]{12} \(judged against [0-9a-f]{12} and earlier\)"
        with self.commit_clock(), self.fixture_branch() as g:   # commits dated at the run's time (review round 24, L-3)
            start = g("rev-parse", "HEAD")
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.commit(g, "A: the key and a GOD row", *self.RECORDS, "sdd/sdd.toml"); a = g("rev-parse", "HEAD")
            on = cfg.read_text(encoding="utf-8")
            cfg.write_text(on + "\n[kit]\noff = true\n", encoding="utf-8")
            self.commit(g, "B1: the kit off", "sdd/sdd.toml"); b1 = g("rev-parse", "HEAD")
            self.analyst_session(f"**Fixture, § 7.** override:C-11 subject:{'e' * 40} {self.RISKS_TEXT}", hour="11")
            self.commit(g, "B2: a GOD row merged while the kit is off"); b2 = g("rev-parse", "HEAD")
            cfg.write_text(on, encoding="utf-8")
            self.commit(g, "C: the kit on", "sdd/sdd.toml"); c = g("rev-parse", "HEAD")
            with self.working_branch_at(g, c):
                with self.subTest("the push that turns the kit on (before = B2)"):
                    code, out = run(self.root, self.gate("push", before=b2))
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertRegex(out, bad); self.assertRegex(out, moved)
                    self.assertIn(f"judged against {a[:12]}", out)
                with self.subTest("a push from B1, where the kit is already off, to C (before = B1)"):
                    code, out = run(self.root, self.gate("push", before=b1))
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertRegex(out, bad); self.assertIn(f"judged against {a[:12]}", out)
                with self.subTest("a pull request whose merge ref's first parent is B2"):
                    g("checkout", "-q", "--detach", b2)
                    try:
                        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", c)
                        self.assertEqual(g("rev-parse", "HEAD^1"), b2)
                        code, out = run(self.root, self.gate("pull_request"))
                        self.assertEqual(code, 1, out[-3000:])
                        self.assertRegex(out, bad); self.assertIn(f"judged against {a[:12]}", out)
                    finally:
                        g("checkout", "-q", "-f", "feat/god-row-fixture")
                none = r"FAIL — the kit is off \(\[kit\] off = true in sdd/sdd\.toml\) at the base [0-9a-f]{12} .*no commit of its first-parent line has it on \("
                with self.subTest("no commit with the kit on: the line begins at B1"):
                    # the trees of B1, B2 and C as a history of their own. No replace ref can stand in for the root commit,
                    # because sdd_config.git_env() turns replace refs off for each git command
                    line = []
                    for rev in (b1, b2, c):
                        line.append(g("-c", "user.name=t", "-c", "user.email=t@t", "commit-tree", rev + "^{tree}",
                                      *(["-p", line[-1]] if line else []), "-m", "fixture"))
                    g("checkout", "-q", "--detach", line[-1])
                    try:
                        with self.working_branch_at(g, line[-1]):
                            self.assertFailsIn(none + rf"the kit is off at {line[0][:12]}, where its first-parent line begins",
                                               self.gate("push", before=line[1]))
                    finally:
                        g("checkout", "-q", "-f", "feat/god-row-fixture")
                with self.subTest("no commit with the kit on: a shallow boundary at B1"):
                    shallow = self.root / ".git/shallow"
                    was = shallow.read_text(encoding="utf-8") if shallow.exists() else None
                    shallow.write_text((was or "") + b1 + "\n", encoding="utf-8")
                    try:
                        self.assertFailsIn(none + rf"its first-parent line ends at the shallow boundary {b1[:12]}", self.gate("push", before=b2))
                    finally:
                        if was is None: shallow.unlink()
                        else: shallow.write_text(was, encoding="utf-8")
            def turned_on(before, *needles):   # C turns the kit on; the push of C (before = `before`) fails on each needle
                cfg.write_text(on, encoding="utf-8")
                self.commit(g, "C: the kit on", "sdd/sdd.toml")
                with self.working_branch_at(g, "HEAD"):
                    code, out = run(self.root, self.gate("push", before=before))
                    self.assertEqual(code, 1, out[-3000:])
                    for n_ in needles: self.assertRegex(out, n_)
            # review round 21, M-1: a commit inside the span with a configuration problem, or without sdd.toml, does not end
            # the span the kit was off: the base still moves back to A
            # review round 22, L-1: a file that does not parse is off only when its [kit] table sets off = true; a file that
            # parses is read by sdd_config.kit_off, so off = true under another table is on and ends the span
            for variant, text in (("[kit] off = true and a configuration problem", on + "\n[kit]\noff = true\n\n[nosuch]\nx = 1\n"),
                                  ("sdd.toml deleted", None),
                                  ("[kit] off = true in a file that does not parse", on + "\n[kit]\noff = true\n\n[broken\n"),
                                  ("off = true under another table: on", on + "\n[nosuch]\noff = true\n")):
                with self.subTest(f"B3 inside the span the kit was off: {variant}"):
                    g("reset", "-q", "--hard", b2)
                    if text is None:
                        g("rm", "-q", "sdd/sdd.toml"); g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "B3: sdd.toml deleted while off")
                    else:
                        cfg.write_text(text, encoding="utf-8")
                        self.commit(g, f"B3: {variant}", "sdd/sdd.toml")
                    b3 = g("rev-parse", "HEAD")
                    cfg.write_text(on + "\n[kit]\noff = true\n", encoding="utf-8")
                    self.commit(g, "B4: still off", "sdd/sdd.toml"); b4 = g("rev-parse", "HEAD")
                    # off = true under another table reads on at B3, a turn-on no run saw at a tip: since review round 24
                    # (M-1) it ends no span, so B2's row is judged all the same
                    turned_on(b4, bad, rf"judged against {b3[:12] if variant.endswith(': on') else a[:12]}")
            # review round 21, H-1: the edit, removal and floor rules read the history up to the unmoved base, so a break
            # made while the kit was off fails when it is turned on
            for case in ("edited", "removed"):
                with self.subTest(f"a GOD row added and then {case} while the kit was off"):
                    g("reset", "-q", "--hard", b1)
                    (row2,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'f' * 40} {self.RISKS_TEXT}", hour="11")
                    self.commit(g, "B2: a GOD row while off")
                    dec = self.root / "sdd/records/decisions.md"; lines = dec.read_text(encoding="utf-8").split("\n")
                    lines = ([x.replace("it affects SDD-GOD-02", "it affects SDD-GOD-03") if x.startswith(f"| {row2} |") else x for x in lines]
                             if case == "edited" else [x for x in lines if not x.startswith(f"| {row2} |")])
                    dec.write_text("\n".join(lines), encoding="utf-8")
                    self.commit(g, f"B3: the GOD row {case} while off", "sdd/records/decisions.md"); b3 = g("rev-parse", "HEAD")
                    turned_on(b3, self.EDITED.format(row=row2) if case == "edited" else
                              rf"FAIL — {row2} is a GOD row \(or the correction of one\) first recorded in commit [0-9a-f]{{12}} on the base and is no longer in")
            with self.subTest("the key adopted while the kit was off and set back to 0 before it is turned on"):
                g("reset", "-q", "--hard", start)
                for p_, s_ in self.saved.items(): (self.root / p_).write_text(s_, encoding="utf-8")   # the working tree setUp saw
                if not self.floor():   # the key not yet set where the fixture starts
                    on = cfg.read_text(encoding="utf-8")
                    cfg.write_text(on + "\n[kit]\noff = true\n", encoding="utf-8")
                    self.commit(g, "B1: the kit off", "sdd/sdd.toml")
                    (row3,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                    self.set_god(num(row3))
                    self.commit(g, "B2: the key adopted while off", *self.RECORDS, "sdd/sdd.toml")
                    self.set_enforcement(god_risks_from_dec=0)
                    self.commit(g, "B3: the key back to 0 while off", "sdd/sdd.toml"); b3 = g("rev-parse", "HEAD")
                    on = cfg.read_text(encoding="utf-8").replace("\n[kit]\noff = true\n", "")
                    turned_on(b3, self.KEY0)

    def test_god_rules_after_the_kit_was_off_judge_as_with_it_on(self):   # review round 22, M-1, M-2, L-2, L-3 (probe_r22.py)
        """When the kit is turned on, the lines merged while it was off are judged as each push would have been with the kit
        on: a key adopted inside the span makes the lines before the adoption history, so a row legal then passes (M-1),
        also for a project that adopted the kit while off, from a commit without sdd.toml (L-3); a plain row the log held
        with the key set and then edited or removed while off fails (M-2); a shallow boundary inside the span at a commit
        without sdd.toml fails closed (L-2)."""
        cfg, dec = self.root / "sdd/sdd.toml", self.root / "sdd/records/decisions.md"
        off = "\n[kit]\noff = true\n"
        def push_of_c(before):
            cfg.write_text(cfg.read_text(encoding="utf-8").replace(off, ""), encoding="utf-8")
            self.commit(g, "C: the kit on", "sdd/sdd.toml")
            with self.working_branch_at(g, "HEAD"):
                return run(self.root, self.gate("push", before=before))
        with self.commit_clock(), self.fixture_branch() as g:   # commits dated at the run's time (review round 24, L-3)
            start = g("rev-parse", "HEAD")
            for case in ("from a commit with sdd.toml (M-1)", "a project adopting the kit while off (L-3)"):
                with self.subTest(f"the key adopted while the kit was off, a row legal before it: passes, {case}"):
                    g("reset", "-q", "--hard", start)
                    for p_, s_ in self.saved.items(): (self.root / p_).write_text(s_, encoding="utf-8")   # the working tree setUp saw
                    if self.floor(): self.skipTest("the key is set where the fixture starts")
                    on = cfg.read_text(encoding="utf-8")
                    if "L-3" in case:
                        g("rm", "-q", "--cached", "sdd/sdd.toml"); g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "B0: no sdd.toml")
                    cfg.write_text(on + off, encoding="utf-8")
                    self.commit(g, "B1: the kit off", "sdd/sdd.toml")
                    (r1,) = self.analyst_session(f"**Fixture verdict.** override:C-11 subject:{'a' * 40} reason: fixture, key 0 then")
                    self.commit(g, "B2: an override row while the key is 0")
                    self.set_enforcement(god_risks_from_dec=num(r1) + 1)
                    self.commit(g, "B3: the key adopted, one past the last row", "sdd/sdd.toml"); b3 = g("rev-parse", "HEAD")
                    self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}", hour="11")
                    self.commit(g, "B4: a GOD row with risks"); b4 = g("rev-parse", "HEAD")
                    code, out = push_of_c(b4)
                    self.assertEqual(code, 0, "\n".join(x for x in out.splitlines() if x.startswith("FAIL")) or out[-3000:])
            with self.subTest("the key set by a commit touching only sdd.toml inside the span, a plain row then edited while off: fails"):
                # the security review of f1d47f194: the commit that set the key is not in the decision log's history, so
                # whether a commit's first parent held the key is decided from the unfiltered first-parent line
                g("reset", "-q", "--hard", start)
                for p_, s_ in self.saved.items(): (self.root / p_).write_text(s_, encoding="utf-8")   # the working tree setUp saw
                if self.floor(): self.skipTest("the key is set where the fixture starts")
                self.commit(g, "A: start", *self.RECORDS, "sdd/sdd.toml")
                on = cfg.read_text(encoding="utf-8")
                cfg.write_text(on + off, encoding="utf-8")
                self.commit(g, "B1: the kit off", "sdd/sdd.toml")
                self.set_enforcement(god_risks_from_dec=self.next_id("DEC"))
                self.commit(g, "B2: the key set, sdd.toml only", "sdd/sdd.toml")
                (r,) = self.analyst_session("**Fixture plain row.** a plain decision, no override", hour="11")
                self.commit(g, "B3: a plain row")
                dec.write_text(dec.read_text(encoding="utf-8").replace("a plain decision, no override", "a plain decision, rewritten"), encoding="utf-8")
                self.commit(g, "B4: the plain row edited", "sdd/records/decisions.md"); b4 = g("rev-parse", "HEAD")
                code, out = push_of_c(b4)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — commit {b4[:12]}, replayed \(the kit (?:off|on) there\): sdd/records/decisions\.md: line \d+ of the base [0-9a-f]{{12}} \('\| {r} \|.* is changed or removed")
            g("reset", "-q", "--hard", start)
            for p_, s_ in self.saved.items(): (self.root / p_).write_text(s_, encoding="utf-8")   # the working tree setUp saw
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row))
            self.commit(g, "A: the key and a GOD row", *self.RECORDS, "sdd/sdd.toml"); a = g("rev-parse", "HEAD")
            on = cfg.read_text(encoding="utf-8")
            cfg.write_text(on + off, encoding="utf-8")
            self.commit(g, "B1: the kit off", "sdd/sdd.toml"); b1 = g("rev-parse", "HEAD")
            for case in ("edited", "removed"):
                with self.subTest(f"a plain row added and then {case} while the kit was off: fails (M-2)"):
                    g("reset", "-q", "--hard", b1)
                    (r,) = self.analyst_session("**Fixture plain row.** a plain decision, no override", hour="11")
                    self.commit(g, "B2: a plain row")
                    lines = dec.read_text(encoding="utf-8").split("\n")
                    lines = ([x.replace("a plain decision, no override", "a plain decision, rewritten") for x in lines] if case == "edited"
                             else [x for x in lines if not x.startswith(f"| {r} |")])
                    dec.write_text("\n".join(lines), encoding="utf-8")
                    self.commit(g, f"B3: the plain row {case}", "sdd/records/decisions.md"); b3 = g("rev-parse", "HEAD")
                    code, out = push_of_c(b3)
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertRegex(out, rf"FAIL — commit {b3[:12]}, replayed \(the kit (?:off|on) there\): sdd/records/decisions\.md: line \d+ of the base [0-9a-f]{{12}} \('\| {r} \|.* is changed or removed")
            with self.subTest("a shallow boundary inside the span at a commit without sdd.toml: fails closed (L-2)"):
                g("reset", "-q", "--hard", b1)
                g("rm", "-q", "sdd/sdd.toml"); g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "B2: sdd.toml deleted while off")
                b2 = g("rev-parse", "HEAD")
                cfg.write_text(on + off, encoding="utf-8")
                self.commit(g, "B3: still off", "sdd/sdd.toml"); b3 = g("rev-parse", "HEAD")
                shallow = self.root / ".git/shallow"
                was = shallow.read_text(encoding="utf-8") if shallow.exists() else None
                shallow.write_text((was or "") + b2 + "\n", encoding="utf-8")
                try:
                    code, out = push_of_c(b3)
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertRegex(out, rf"no commit of its first-parent line has it on \(its first-parent line ends at the shallow boundary {b2[:12]}")
                finally:
                    if was is None: shallow.unlink()
                    else: shallow.write_text(was, encoding="utf-8")

    def test_god_off_span_commits_are_replayed_as_pushes(self):   # review round 23, H-1, L-1, L-2 (probe_r23.py)
        """Each commit merged while the kit was off is judged as its push would have been with the kit on: after a key set
        while off by a commit touching only sdd.toml, a backdated row DEC-0nnn or a line that is no row inserted mid-log
        fails the same rules, whether an off-span commit or the turn-on change adds it (H-1); with the key set before the
        span, a blank line inserted between rows added while off fails the append-only rule (L-1); in a shallow clone whose
        fetched line holds no sdd/sdd.toml, the failure says so (L-2)."""
        cfg, dec = self.root / "sdd/sdd.toml", self.root / "sdd/records/decisions.md"
        off = "\n[kit]\noff = true\n"
        def insert_mid(text):
            lines = dec.read_text(encoding="utf-8").split("\n")
            rows_ = [i for i, x in enumerate(lines) if x.startswith("| DEC-")]
            lines.insert(rows_[len(rows_) // 2] + 1, text); dec.write_text("\n".join(lines), encoding="utf-8")
        def push(before):
            with self.working_branch_at(g, "HEAD"):
                return run(self.root, self.gate("push", before=before))
        row = "| DEC-0050 | 2020-01-01 10:00 +07 | **Inserted.** a backdated plain decision slipped into history | Stephen | - |"
        with self.commit_clock(), self.fixture_branch() as g:   # commits dated at the run's time (review round 24, L-3)
            start = g("rev-parse", "HEAD")
            for what, needles in (("a backdated row DEC-0050", (r"DEC-0050 is added before line \d+, which the base holds", r"DEC-0050 is not written DEC-050",
                                                               r"DEC-0050 does not follow DEC-\d+", r"DEC-0050 is dated 2020-01-01 10:00 \+0700, earlier than")),
                                  ("a line that is no row", (r"the line 'junk text, no row' is added before line \d+", r"is not a decision row \('junk text, no row'\)"))):
                for where in ("an off-span commit", "the turn-on change"):
                    with self.subTest(f"{what} inserted mid-log after a key set while off, by {where}: fails (H-1)"):
                        g("reset", "-q", "--hard", start)
                        for p_, s_ in self.saved.items(): (self.root / p_).write_text(s_, encoding="utf-8")   # the working tree setUp saw
                        if self.floor(): self.skipTest("the key is set where the fixture starts")
                        self.commit(g, "A: start", *self.RECORDS, "sdd/sdd.toml")
                        on = cfg.read_text(encoding="utf-8")
                        cfg.write_text(on + off, encoding="utf-8"); self.commit(g, "B1: the kit off", "sdd/sdd.toml")
                        self.set_enforcement(god_risks_from_dec=self.next_id("DEC"))
                        self.commit(g, "B2: the key set, sdd.toml only", "sdd/sdd.toml"); prev = g("rev-parse", "HEAD")
                        text = row if "DEC" in what else "junk text, no row"
                        if where == "an off-span commit":
                            insert_mid(text); self.commit(g, "B3: a line inserted mid-log", "sdd/records/decisions.md"); prev = g("rev-parse", "HEAD")
                            pre = rf"FAIL — commit {prev[:12]}, replayed \(the kit (?:off|on) there\): sdd/records/decisions\.md:\d+"
                        else:
                            insert_mid(text); pre = r"FAIL — sdd/records/decisions\.md:\d+"
                        cfg.write_text(cfg.read_text(encoding="utf-8").replace(off, ""), encoding="utf-8")
                        self.commit(g, "C: the kit on", "sdd/sdd.toml", "sdd/records/decisions.md")
                        code, out = push(prev)
                        self.assertEqual(code, 1, out[-3000:])
                        for n_ in needles: self.assertRegex(out, pre + r"[: ].*" + n_)
            with self.subTest("a blank line inserted between rows added while off, the key set before the span: fails (L-1)"):
                g("reset", "-q", "--hard", start)
                for p_, s_ in self.saved.items(): (self.root / p_).write_text(s_, encoding="utf-8")   # the working tree setUp saw
                (row0,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                self.set_god(num(row0))
                self.commit(g, "A: the key and a GOD row", *self.RECORDS, "sdd/sdd.toml")
                on = cfg.read_text(encoding="utf-8")
                cfg.write_text(on + off, encoding="utf-8"); self.commit(g, "B1: the kit off", "sdd/sdd.toml")
                r1, _ = self.analyst_session("**Fixture plain row.** one", "**Fixture plain row.** two", hour="11")
                self.commit(g, "B2: two plain rows")
                lines = dec.read_text(encoding="utf-8").split("\n")
                lines.insert(next(i for i, x in enumerate(lines) if x.startswith(f"| {r1} |")) + 1, ""); dec.write_text("\n".join(lines), encoding="utf-8")
                self.commit(g, "B3: a blank line between them", "sdd/records/decisions.md"); b3 = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: the kit on", "sdd/sdd.toml")
                code, out = push(b3)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — commit {b3[:12]}, replayed \(the kit (?:off|on) there\): sdd/records/decisions\.md:\d+: a blank line is added before line \d+, which the base holds")
            with self.subTest("a shallow clone whose fetched line holds no sdd/sdd.toml: the failure says so (L-2)"):
                g("reset", "-q", "--hard", start)
                for p_, s_ in self.saved.items(): (self.root / p_).write_text(s_, encoding="utf-8")   # the working tree setUp saw
                self.commit(g, "A: start", *self.RECORDS, "sdd/sdd.toml")
                on = cfg.read_text(encoding="utf-8")
                g("rm", "-q", "sdd/sdd.toml"); g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--no-verify", "-m", "B1: no sdd.toml")
                b1 = g("rev-parse", "HEAD")
                self.own_commit(g); b2 = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: sdd.toml back", "sdd/sdd.toml")
                shallow = self.root / ".git/shallow"
                was = shallow.read_text(encoding="utf-8") if shallow.exists() else None
                shallow.write_text((was or "") + b1 + "\n", encoding="utf-8")
                try:
                    code, out = push(b2)
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertRegex(out, rf"FAIL — the kit is not on \(there is no sdd/sdd\.toml\) at the base {b2[:12]} .*no fetched commit of its first-parent line holds sdd/sdd\.toml, and the line ends at the shallow boundary {b1[:12]}")
                finally:
                    if was is None: shallow.unlink()
                    else: shallow.write_text(was, encoding="utf-8")

    def test_god_off_span_replay_survives_a_momentary_turn_on(self):   # review round 24, M-1, L-2, L-3, L-4 (probe_r24.py)
        """The replay starts at the commit that set the key: each commit with the kit off is its own push, each run of
        consecutive commits with the kit on one push, so a turn-on no run saw at a tip (C1 on and C2 off pushed together)
        ends no span (M-1); the key
        switched off inside the span and restored fails the floor (L-2); a row dated more than 24 hours after its commit
        fails though the run's time is later (L-3); commits changing none of the records are judged too (round 28, M1)."""
        cfg, dec = self.root / "sdd/sdd.toml", self.root / "sdd/records/decisions.md"
        off = "\n[kit]\noff = true\n"
        def push(before, env=None):
            with self.working_branch_at(g, "HEAD"):
                return run(self.root, {**self.gate("push", before=before), **(env or {})})
        with self.commit_clock(), self.fixture_branch() as g:
            (row0,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row0))
            self.commit(g, "A: the key and a GOD row", *self.RECORDS, "sdd/sdd.toml")
            on = cfg.read_text(encoding="utf-8"); keyed_cfg = on
            cfg.write_text(on + off, encoding="utf-8"); self.commit(g, "B1: the kit off", "sdd/sdd.toml"); b1 = g("rev-parse", "HEAD")
            with self.subTest("an R1 break while off, then C1 on and C2 off pushed together, then D on: fails (M-1)"):
                (r,) = self.analyst_session("**Fixture plain row.** a plain decision", hour="11")
                self.commit(g, "B2: a plain row")
                dec.write_text(dec.read_text(encoding="utf-8").replace("a plain decision", "a plain decision, edited"), encoding="utf-8")
                self.commit(g, "B3: the plain row edited", "sdd/records/decisions.md"); b3 = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C1: the kit on", "sdd/sdd.toml")
                cfg.write_text(on + off, encoding="utf-8"); self.commit(g, "C2: the kit off again", "sdd/sdd.toml"); c2 = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "D: the kit on", "sdd/sdd.toml")
                code, out = push(c2)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — commit {b3[:12]}, replayed \(the kit (?:off|on) there\): sdd/records/decisions\.md: line \d+ of the base [0-9a-f]{{12}} \('\| {r} \|.* is changed or removed")
            with self.subTest("the key switched off inside the span and restored before the turn-on: fails the floor (L-2), the batch read of sdd.toml failing too (round 29, low 2)"):
                g("reset", "-q", "--hard", b1)
                self.set_enforcement(god_risks_from_dec=0); self.commit(g, "B2: the key 0 while off", "sdd/sdd.toml"); b2 = g("rev-parse", "HEAD")
                cfg.write_text(keyed_cfg + off, encoding="utf-8"); self.commit(g, "B3: the key restored", "sdd/sdd.toml"); b3 = g("rev-parse", "HEAD")
                cfg.write_text(keyed_cfg, encoding="utf-8"); self.commit(g, "C: the kit on", "sdd/sdd.toml")
                # a git whose `cat-file --batch-check` fails when every spec it is given is sdd/sdd.toml at some commit, so the
                # walk's existence answers come from the one-by-one fallback and the later batch for the records succeeds
                real = shutil.which("git"); d = self.tmp / "fake-git-batch"; d.mkdir(exist_ok=True); marker = d / "batch-refused"
                (d / "git").write_text(f'#!/bin/sh\ncase " $* " in *" --batch-check "*)\n  in=$(cat)\n'
                                       f'  if ! printf "%s\\n" "$in" | grep -qv ":sdd/sdd.toml$"; then : > "{marker}"; exit 1; fi\n'
                                       f'  printf "%s\\n" "$in" | exec "{real}" "$@";;\nesac\nexec "{real}" "$@"\n', encoding="utf-8")
                (d / "git").chmod(0o755)
                for env_ in ({}, {"PATH": f"{d}{os.pathsep}{os.environ.get('PATH', '')}"}):
                    marker.unlink(missing_ok=True)
                    code, out = push(b3, env_)
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertRegex(out, rf"FAIL — commit {b2[:12]}, replayed \(the kit (?:off|on) there\): configuration: enforcement\.god_risks_from_dec = 0, but commit [0-9a-f]{{12}} set it to")
                    self.assertEqual(marker.exists(), bool(env_), "the fake git refused no batch read of sdd.toml")   # round 30, L1: the fallback was used
            with self.subTest("a row dated more than 24 hours after its commit, the run later still: fails (L-3)"):
                g("reset", "-q", "--hard", b1)
                self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-ahead owner tester due now", t="2099-01-03 10:00 +07")
                r = self.god_dec("**Fixture plain row.** dated ahead of its commit", t="2099-01-03 10:05 +07")
                self.prg("session:end — fixture", "reported complete", "Claude (analyst)", "resolves:fx-ahead next: none", t="2099-01-03 10:06 +07")
                self.commit(g, "B2: a row dated two days after its commit"); b2 = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: the kit on", "sdd/sdd.toml")
                code, out = push(b2, {"SDD_CHECK_NOW": "2099-01-05 10:00 +07"})
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — commit {b2[:12]}, replayed \(the kit (?:off|on) there\): sdd/records/decisions\.md:\d+: {r} is dated 2099-01-03 10:05 \+0700, later than 2099-01-01 05:00 \+0000, its last commit time, plus 24 hours")
            with self.subTest("commits changing only README.md are judged too, each its own push (round 28, M1)"):
                g("reset", "-q", "--hard", b1)
                for k_ in range(2):
                    with open(self.root / "README.md", "a", encoding="utf-8") as f: f.write(f"\nline {k_}\n")
                    self.commit(g, f"B: README only {k_}", "README.md")
                b = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: the kit on", "sdd/sdd.toml")
                code, out = push(b)
                self.assertEqual(code, 0, "\n".join(x for x in out.splitlines() if x.startswith("FAIL")) or out[-3000:])
                self.assertIn("4 push(es) since the key was set replayed, the kit off at the base", out)   # A, B1 and the two

    # the replay of a span the kit was off (review rounds 23 to 28): shared steps of the tests below
    OFF = "\n[kit]\noff = true\n"

    def rp_push(self, g, before, env=None, timeout=300):
        """The push run of the fixture's HEAD with github.event.before `before`: (exit code, output)."""
        with self.working_branch_at(g, "HEAD"):
            return run(self.root, {**self.gate("push", before=before), **(env or {})}, timeout)

    def rp_key(self, g, *texts):
        """Commit A: an analyst session with a GOD row (and `texts`), the key set at it; returns its rows."""
        rows = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}", *texts)
        self.set_god(num(rows[0])); self.commit(g, "A: the key and rows", *self.RECORDS, "sdd/sdd.toml")
        return rows

    def rp_off_on(self, g, on, at=None, env=None):
        """B turns the kit off, C on again: the replay's verdict, the push run of C from B."""
        cfg = self.root / "sdd/sdd.toml"
        with self.commit_clock(at) if at else contextlib.nullcontext():
            cfg.write_text(on + self.OFF, encoding="utf-8"); self.commit(g, "B: the kit off", "sdd/sdd.toml"); b = g("rev-parse", "HEAD")
            cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: the kit on", "sdd/sdd.toml")
        return self.rp_push(g, b, env)

    def rp_restart(self, g, start):
        """Back to the fixture branch's start, with the working tree setUp saw."""
        g("reset", "-q", "--hard", start)
        for p_, s_ in self.saved.items(): (self.root / p_).write_text(s_, encoding="utf-8")

    def rp_same(self, gate_, replay_, want):
        fails = lambda out: "\n".join(x for x in out.splitlines() if x.startswith("FAIL")) or out[-3000:]
        self.assertEqual((gate_[0], replay_[0]), (want, want), f"gate:\n{fails(gate_[1])}\nreplay:\n{fails(replay_[1])}")

    def test_god_off_span_replay_passes_what_the_gate_passes(self):   # review rounds 26 and 27: p1, p2, p3, f1, L3
        """A push the gate passes with the kit on passes its replay (REQ-KITOFF-07), each pair run on the same push: the run
        holding the key's commit is the adopting push, so a correction of a row it added (p1) and an edit of a row its base
        holds (L3) pass; an edit a later commit of the push restores passes (p2); a row dated within 24 hours of the push's
        last commit passes (p3); the floor is read at the push's tip, so [key 0, key restored] passes (f1)."""
        cfg, dec = self.root / "sdd/sdd.toml", self.root / "sdd/records/decisions.md"
        with self.commit_clock(), self.fixture_branch() as g:
            start = g("rev-parse", "HEAD")
            with self.subTest("p1 and L3: [A sets the key, P1 corrects a row A added and edits a row A's base holds]"):
                lines = dec.read_text(encoding="utf-8").split("\n"); k_ = next(i for i, x in enumerate(lines) if x.startswith("| DEC-"))
                self.rp_key(g, "**Fixture plain row.** a plain decision"); on = cfg.read_text(encoding="utf-8")
                lines = dec.read_text(encoding="utf-8").replace("a plain decision", "a plain decision, corrected").split("\n"); lines[k_] += " edited"
                dec.write_text("\n".join(lines), encoding="utf-8"); self.commit(g, "P1: corrected and edited", "sdd/records/decisions.md")
                self.rp_same(self.rp_push(g, start), self.rp_off_on(g, on), 0)
            with self.subTest("p2 and f1: [P1 edits a held row and sets the key 0, P2 restores both], after the key"):
                self.rp_restart(g, start)
                self.rp_key(g, "**Fixture plain row.** a plain decision"); a = g("rev-parse", "HEAD"); on = cfg.read_text(encoding="utf-8")
                held = dec.read_text(encoding="utf-8")
                zero = re.sub(r"(?m)^god_risks_from_dec\s*=.*$", "god_risks_from_dec = 0", on); self.assertNotEqual(zero, on)
                def p1_p2():
                    dec.write_text(held.replace("a plain decision", "a plain decision, edited"), encoding="utf-8"); cfg.write_text(zero, encoding="utf-8")
                    self.commit(g, "P1: a held row edited, key 0", "sdd/records/decisions.md", "sdd/sdd.toml")
                    dec.write_text(held, encoding="utf-8"); cfg.write_text(on, encoding="utf-8")
                    self.commit(g, "P2: both restored", "sdd/records/decisions.md", "sdd/sdd.toml")
                p1_p2(); gate_ = self.rp_push(g, a)
                g("reset", "-q", "--hard", a)   # the same push after an off commit, so its run is keyed and not the adopting push
                cfg.write_text(on + self.OFF, encoding="utf-8"); self.commit(g, "Q1: off", "sdd/sdd.toml")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "Q2: on", "sdd/sdd.toml")
                p1_p2()
                self.rp_same(gate_, self.rp_off_on(g, on), 0)
            with self.subTest("p3: a row dated 26 hours after its commit, within 24 hours of the push's last commit"):
                self.rp_restart(g, start)
                self.rp_key(g); a = g("rev-parse", "HEAD"); on = cfg.read_text(encoding="utf-8")
                self.prg("session:start — analyst session, fixture", "in progress", "Claude (analyst)", "pending:fx-d owner tester due now", t="2099-01-02 14:00 +07")
                self.god_dec("**Fixture plain row.** dated 26 h after its commit", t="2099-01-02 14:05 +07")
                self.prg("session:end — fixture", "reported complete", "Claude (analyst)", "resolves:fx-d next: none", t="2099-01-02 14:06 +07")
                self.commit(g, "P1: a row dated 26 h after its commit")
                with self.commit_clock("2099-01-01T20:00:00+07:00"):
                    with open(self.root / "README.md", "a", encoding="utf-8") as f: f.write("\nlater\n")
                    self.commit(g, "P2: README", "README.md")
                gate_ = self.rp_push(g, a, {"SDD_CHECK_NOW": "2099-01-01 21:00 +07"})
                self.rp_same(gate_, self.rp_off_on(g, on, "2099-01-03T20:00:00+07:00", {"SDD_CHECK_NOW": "2099-01-04 10:00 +07"}), 0)

    def test_god_off_span_replay_fails_what_the_gate_fails(self):   # review rounds 24 to 27; the gate's verdicts pinned elsewhere
        """A push the gate fails fails its replay, named by the push and with the gate's own message: a line that is no row
        in the run holding the key's commit; an off commit editing a held row (R1); [C1 on, C2 edits a row an off commit
        added] pushed with the next turn-off (round 24 security); paths.decisions moved by an off commit and restored by a
        later one (f2); a held progress row carrying override: at the adopting push (f3); a GOD row without risks that a
        later off commit corrects (f4)."""
        cfg, dec, prg = self.root / "sdd/sdd.toml", self.root / "sdd/records/decisions.md", self.root / "sdd/records/progress.md"
        off = self.OFF
        with self.commit_clock(), self.fixture_branch() as g:
            start = g("rev-parse", "HEAD")
            with self.subTest("a line that is no row in the run holding the key's commit; then an off commit's R1 break"):
                (row0, r) = self.rp_key(g, "**Fixture plain row.** a plain decision"); a = g("rev-parse", "HEAD"); on = cfg.read_text(encoding="utf-8")
                with open(dec, "a", encoding="utf-8") as f: f.write("not a decision row\n")
                self.commit(g, "P1: a line that is no row", "sdd/records/decisions.md"); p1 = g("rev-parse", "HEAD")
                cfg.write_text(on + off, encoding="utf-8"); self.commit(g, "B1: the kit off", "sdd/sdd.toml")
                dec.write_text(dec.read_text(encoding="utf-8").replace("a plain decision", "a plain decision, edited"), encoding="utf-8")
                self.commit(g, "B2: a held row edited, the kit off", "sdd/records/decisions.md"); b2 = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: the kit on", "sdd/sdd.toml")
                code, out = self.rp_push(g, b2)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — commits {a[:12]}\.\.{p1[:12]}, replayed as one push \(the kit on there\): sdd/records/decisions\.md:\d+ is not a decision row")
                self.assertRegex(out, rf"FAIL — commit {b2[:12]}, replayed \(the kit off there\): sdd/records/decisions\.md: line \d+ of the base [0-9a-f]{{12}} \('\| {r} \|.* is changed or removed")
            with self.subTest("round 24 security: [C1 on, C2 edits a row an off commit added], then C3 off"):
                self.rp_restart(g, start)
                self.rp_key(g); on = cfg.read_text(encoding="utf-8")
                cfg.write_text(on + off, encoding="utf-8"); self.commit(g, "B1: the kit off", "sdd/sdd.toml")
                (r,) = self.analyst_session("**Fixture plain row.** a plain decision", hour="11"); self.commit(g, "B2: a plain row while off")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C1: the kit on", "sdd/sdd.toml"); c1 = g("rev-parse", "HEAD")
                dec.write_text(dec.read_text(encoding="utf-8").replace("a plain decision", "a plain decision, edited"), encoding="utf-8")
                self.commit(g, "C2: the plain row edited", "sdd/records/decisions.md"); c2 = g("rev-parse", "HEAD")
                code, out = self.rp_off_on(g, on)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — commits {c1[:12]}\.\.{c2[:12]}, replayed as one push \(the kit on there\): sdd/records/decisions\.md: line \d+ of the base [0-9a-f]{{12}} \('\| {r} \|.* is changed or removed")
            with self.subTest("f2 and round 28 M1: an off commit edits AGENTS.md's generated block alone, another moves paths.decisions, a later one restores both"):
                self.rp_restart(g, start)
                agents = self.root / "AGENTS.md"; good_agents = agents.read_text(encoding="utf-8")
                bad_agents = good_agents.replace("- Live view: `python3", "- Live view (edited by hand): `python3", 1); self.assertNotEqual(bad_agents, good_agents)
                self.rp_key(g); on = cfg.read_text(encoding="utf-8")
                self.assertIn('decisions = "sdd/records/decisions.md"', on)
                moved = on.replace('decisions = "sdd/records/decisions.md"', 'decisions = "sdd/records/decisions2.md"')
                cfg.write_text(on + off, encoding="utf-8"); self.commit(g, "B1: off", "sdd/sdd.toml")
                agents.write_text(bad_agents, encoding="utf-8")
                self.commit(g, "B2: the generated block edited alone, no record changed, kit off", "AGENTS.md"); b2 = g("rev-parse", "HEAD")
                shutil.copy(dec, self.root / "sdd/records/decisions2.md"); cfg.write_text(moved + off, encoding="utf-8")
                self.commit(g, "B3: paths.decisions moved, kit off", "sdd/sdd.toml", "sdd/records/decisions2.md"); b3 = g("rev-parse", "HEAD")
                cfg.write_text(on + off, encoding="utf-8"); agents.write_text(good_agents, encoding="utf-8")
                self.commit(g, "B4: both restored, kit off", "sdd/sdd.toml", "AGENTS.md"); b4 = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: on", "sdd/sdd.toml")
                code, out = self.rp_push(g, b4)
                (self.root / "sdd/records/decisions2.md").unlink(missing_ok=True)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — commit {b3[:12]}, replayed \(the kit off there\): configuration: paths\.decisions is sdd/records/decisions2\.md, but it was sdd/records/decisions\.md")
                self.assertRegex(out, rf"FAIL — commit {b2[:12]}, replayed \(the kit off there\): .*AGENTS\.md")   # a commit changing no record is replayed too (M1)
            with self.subTest("f3 and f4: the adopting push's base holds a progress row carrying override:, and its GOD row has no risks"):
                self.rp_restart(g, start)
                bad = self.prg("fixture progress row override:C-11 here", "reported complete", "Claude (analyst)", "fixture", t="2099-01-01 09:30 +07")
                self.commit(g, "X: a progress row carrying override:, no key", "sdd/records/progress.md")
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} no statement here", hour="09")
                self.set_god(num(row)); self.commit(g, "A: key, a GOD row without risks", *self.RECORDS, "sdd/sdd.toml"); a = g("rev-parse", "HEAD")
                on = cfg.read_text(encoding="utf-8")
                cfg.write_text(on + off, encoding="utf-8")
                prg.write_text("".join(ln for ln in prg.read_text(encoding="utf-8").splitlines(True) if not ln.startswith(f"| {bad} |")), encoding="utf-8")
                self.analyst_session(f"**Fixture risks.** risks-of:{row} {self.RISKS_TEXT}", hour="11")
                self.commit(g, "B1: off, the row removed, risks-of", *self.RECORDS, "sdd/sdd.toml"); b1 = g("rev-parse", "HEAD")
                cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: on", "sdd/sdd.toml")
                code, out = self.rp_push(g, b1)
                self.assertEqual(code, 1, out[-3000:])
                who = rf"FAIL — commit {a[:12]}, replayed \(the kit on there\): "
                self.assertRegex(out, who + rf"{bad} is a progress row carrying override: tokens at or after DEC-\d+'s time")   # the gate's text (test at 2549)
                self.assertRegex(out, who + rf"{row} carries override: tokens but states no risks")   # the gate's text (test at 1355)

    def test_god_off_span_replay_fails_closed(self):   # review rounds 25 to 28: L-b, L2 (round 26), f5, p4, L3 and L5 (round 28)
        """The replay never passes what it cannot judge: a git call it needs that fails (a commit's time, the worktree, its
        checkout), a commit whose sdd.toml git cannot read (its blob, p4; the one-by-one fallback, f5), an inner run that
        does not complete; and a run told it is a replayed push without the replaying run's nonce fails."""
        cfg, dec = self.root / "sdd/sdd.toml", self.root / "sdd/records/decisions.md"
        with self.commit_clock(), self.fixture_branch() as g:
            self.rp_key(g, "**Fixture plain row.** a plain decision"); on = cfg.read_text(encoding="utf-8")
            cfg.write_text(on + self.OFF, encoding="utf-8")
            dec.write_text(dec.read_text(encoding="utf-8").replace("a plain decision", "a plain decision, edited"), encoding="utf-8")
            self.commit(g, "B1: off, a held row edited", "sdd/sdd.toml", "sdd/records/decisions.md"); b1 = g("rev-parse", "HEAD")
            cfg.write_text(on, encoding="utf-8"); self.commit(g, "C: on", "sdd/sdd.toml")
            for refuse, needle in (("--format=%H %ct", r"commits? [0-9a-f.]+, replayed[^:]*: its commit time cannot be read \(git show\)"),
                                   ("worktree add", r"the commits merged while the kit was off cannot be checked out \(git worktree add\)"),
                                   ("checkout -q --detach", r"commits? [0-9a-f.]+, replayed[^:]*: it cannot be checked out \(git checkout\)"),
                                   (f"blob {g('rev-parse', f'{b1}:sdd/sdd.toml')}", rf"the kit's state at commit [0-9a-f]{{12}} cannot be read \(git cannot read its sdd/sdd\.toml\)")):
                with self.subTest(f"a failed git call: {refuse}"):
                    code, out = self.rp_push(g, b1, {"PATH": self.fake_git(refuse)["PATH"]})
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertRegex(out, rf"FAIL — {needle}")
            real = shutil.which("git"); d = self.tmp / "fake-git-rp"; d.mkdir(exist_ok=True)
            with self.subTest("f5: the batch read and the one-by-one fallback cannot read the off commit's sdd.toml"):
                (d / "git").write_text(f'#!/bin/sh\ncase " $* " in *" --batch-check "*) exit 1;; *" -e {b1}:sdd/sdd.toml "*) exit 1;; esac\nexec "{real}" "$@"\n', encoding="utf-8")
                (d / "git").chmod(0o755)
                # with no batch read, this run starts one git process for each object: it took more than 300 s on a busy machine (PRG-4454)
                code, out = self.rp_push(g, b1, {"PATH": f"{d}{os.pathsep}{os.environ.get('PATH', '')}"}, timeout=900)
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, rf"FAIL — the kit's state at commit {b1[:12]} cannot be read")
            with self.subTest("an inner run that does not complete (killed by its first git call) fails, named by the push"):
                (d / "git").write_text(f'#!/bin/sh\ncase "$(pwd -P)" in *sdd-replay-*) case " $* " in *" checkout "*|*" worktree "*) ;; *) kill -9 $PPID; exit 1;; esac;; esac\nexec "{real}" "$@"\n', encoding="utf-8")
                code, out = self.rp_push(g, b1, {"PATH": f"{d}{os.pathsep}{os.environ.get('PATH', '')}"})
                self.assertEqual(code, 1, out[-3000:])
                self.assertRegex(out, r"FAIL — commits? [0-9a-f.]+, replayed[^:]*: the push check did not complete \(exit -9")
            with self.subTest("SDD_REPLAY_UNIT without the nonce of the event file, with another one, or with one under 32 characters: refused (L5)"):
                ev = self.tmp / "forged-event.json"; ev.write_text(json.dumps({"before": b1, "sdd_replay_nonce": "a" * 32}), encoding="utf-8")
                ev31 = self.tmp / "short-nonce-event.json"; ev31.write_text(json.dumps({"before": b1, "sdd_replay_nonce": "c" * 31}), encoding="utf-8")
                for env in ({"SDD_REPLAY_UNIT": "1"}, {"SDD_REPLAY_UNIT": "b" * 32, "GITHUB_EVENT_PATH": str(ev)},
                            {"SDD_REPLAY_UNIT": "c" * 31, "GITHUB_EVENT_PATH": str(ev31)}):   # the same nonce, one short (round 29, low 3)
                    code, out = run(self.root, env)
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertIn("FAIL — SDD_REPLAY_UNIT is set, but not to the nonce of the event file at GITHUB_EVENT_PATH", out)
            with self.subTest("a replayed push reads the kit state at HEAD and prints no 'kit state read at' note (god07-kitref-replay)"):
                ev = self.tmp / "replay-event.json"; ev.write_text(json.dumps({"before": b1, "sdd_replay_nonce": "d" * 32}), encoding="utf-8")
                for env in ({"SDD_REPLAY_UNIT": "d" * 32, "GITHUB_EVENT_PATH": str(ev)},   # a local run reads origin/<branch> otherwise
                            {"SDD_REPLAY_UNIT": "d" * 32, "GITHUB_EVENT_PATH": str(ev), "SDD_KIT_REF": b1}):   # b1 has the kit off
                    code, out = run(self.root, env)
                    self.assertIn("SDD_REPLAY_UNIT is set: this run is one replayed push", out)
                    self.assertNotIn("kit state read at", out); self.assertNotIn("kit off since", out)

    def test_a_recreated_working_branch(self):   # review round 15, M-C and known limit (5) (probes15 test_recreate)
        """A push creating the branch fails when a commit reachable from a tag or a remote-tracking ref sets the key above
        0, so a working branch deleted and recreated at a commit before the adoption is seen while such a ref holds the
        adoption. With no such ref (the plain case) it is judged as never adopted, known limit (5): deleting the working
        branch is a ruleset matter. A push from the old tip onto the recreated one is a force push and fails."""
        zero = "0" * 40
        creating = r"a push run creating the branch \(github\.event\.before is all zero\)"
        with self.fixture_branch() as g:
            start = g("rev-parse", "HEAD")
            (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
            self.set_god(num(row)); key = self.floor() or num(row)
            self.commit(g, "adopt", *self.RECORDS, "sdd/sdd.toml"); adopted = g("rev-parse", "HEAD")
            with self.working_branch_at(g, "HEAD"):
                with self.subTest("the adopted tip, a push from the start"):
                    code, out = run(self.root, self.gate("push", before=start))
                    self.assertEqual(code, 0, out[-3000:])
            g("reset", "-q", "--hard", start)   # the branch recreated at the start: a row lacking risks, the key 0
            self.tearDown(); self.setUp()
            self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} risks: none")
            self.set_enforcement(god_risks_from_dec=0)
            self.commit(g, "recreated", *self.RECORDS, "sdd/sdd.toml")
            with self.working_branch_at(g, "HEAD"):
                with self.subTest("the plain case: no ref holds the adoption (known limit 5)"):
                    code, out = run(self.root, self.gate("push", before=zero))
                    self.assertEqual(code, 0, out[-3000:])
                    self.assertRegex(out, rf"WARNING: {creating}, with enforcement\.god_risks_from_dec 0 at HEAD")
                with self.subTest("a push from the old tip: a force push"):
                    self.assertFailsIn(r"github\.event\.before\) is not on HEAD's first-parent line", self.gate("push", before=adopted))
                for ref in ("refs/tags/sdd-v9.9.9", "refs/remotes/origin/old-wave"):
                    with self.subTest(f"{ref} holds the adopted tip"), self.refs_at(g, {ref: adopted}):
                        self.assertFailsIn(rf"FAIL — {creating}, but enforcement\.god_risks_from_dec is set to {key} by commit"
                                           rf" {adopted[:12]}, reachable from a tag or a remote-tracking ref", self.gate("push", before=zero))

    def cite_agents(self, d):
        return f"**Fixture override.** override:C-11 subject:{'d' * 40} risks: the rule of AGENTS.md {d} is set aside for this subject"

    def merge_onto(self, g, onto, branch):
        """A --no-ff merge of `branch` onto `onto`, detached: the gate's merge ref, or the merge commit it lands as."""
        g("checkout", "-q", "--detach", onto)
        g("-c", "user.name=t", "-c", "user.email=t@t", "merge", "-q", "--no-ff", "--no-edit", branch)
        return g("rev-parse", "HEAD")

    def test_a_cited_file_is_read_where_the_row_first_appeared_or_will(self):   # round 4 M-2 (R7), round 5 H-2
        """A row the base holds reads its cited file where it first appeared on the base's line, so a later edit of the
        file on the working branch breaks neither the row nor a later, unrelated pull request. A row the base does not
        hold reads it at HEAD, the merge commit in the gate: the branch editing the file after the row (m2a) and the
        working branch editing it meanwhile (m2b) both fail on the merge ref, before the merge. A wrong digest fails."""
        agents = self.root / "AGENTS.md"; kept = agents.read_bytes()
        digest = hashlib.sha256(kept).hexdigest()
        mismatch = r"names AGENTS\.md under risks: with SHA-256 {d}…, but the file's is [0-9a-f]{{16}}… at {at}"
        def leave(g, branches=()):
            if (self.root / ".git/MERGE_HEAD").exists(): self.try_git("merge", "--abort")
            g("checkout", "-q", "-f", "feat/god-row-fixture")
            for b in branches: self.try_git("branch", "-q", "-D", b)
            agents.write_bytes(kept)
        try:
            with self.fixture_branch() as g:   # a correct merge, then the working branch edits the file
                try:
                    self.commit(g, "start", *self.RECORDS, "sdd/sdd.toml"); start = g("rev-parse", "HEAD")
                    (row,) = self.analyst_session(self.cite_agents(digest))
                    self.set_god(num(row)); self.commit(g, "god row", *self.RECORDS, "sdd/sdd.toml", "AGENTS.md")
                    code, out = run(self.root)
                    self.assertEqual(code, 0, out[-3000:])
                    self.assertIn("1 GOD row(s) from", out)
                    with self.refs_at(g, {self.WK_REF: start}):
                        m = self.merge_onto(g, start, "feat/god-row-fixture")
                        code, out = run(self.root, self.gate())
                        self.assertEqual(code, 0, out[-3000:])
                    with self.refs_at(g, {self.WK_REF: m}):
                        code, out = run(self.root, self.gate("push", before=start))
                        self.assertEqual(code, 0, out[-3000:])
                        agents.write_bytes(kept + b"\ntrunk line\n"); self.commit(g, "the working branch edits AGENTS.md", "AGENTS.md")
                        t2 = g("rev-parse", "HEAD")
                    with self.refs_at(g, {self.WK_REF: t2}):
                        code, out = run(self.root, self.gate("push", before=m))
                        self.assertEqual(code, 0, out[-3000:])
                        g("checkout", "-q", "-b", "next-fixture", t2); self.own_commit(g)
                        self.merge_onto(g, t2, "next-fixture")   # a later, unrelated pull request
                        code, out = run(self.root, self.gate())
                        self.assertEqual(code, 0, out[-3000:])
                        self.assertNotIn(f"{row} carries override:", out)
                finally:
                    leave(g, ("next-fixture",))
            self.tearDown(); self.setUp()
            with self.fixture_branch() as g:   # m2a: the branch edits the cited file after the row
                try:
                    self.commit(g, "start", *self.RECORDS, "sdd/sdd.toml"); start = g("rev-parse", "HEAD")
                    (row,) = self.analyst_session(self.cite_agents(digest))
                    self.set_god(num(row)); self.commit(g, "god row", *self.RECORDS, "sdd/sdd.toml", "AGENTS.md")
                    agents.write_bytes(kept + b"\nfixture line\n"); self.commit(g, "a later edit of AGENTS.md", "AGENTS.md")
                    with self.refs_at(g, {self.WK_REF: start}):
                        self.assertFails(rf"FAIL — {row} carries override: tokens but " + mismatch.format(d=digest[:16], at="HEAD"))
                        self.merge_onto(g, start, "feat/god-row-fixture")
                        self.assertFailsIn(rf"FAIL — {row} carries override: tokens but " + mismatch.format(d=digest[:16], at="HEAD"), self.gate())
                finally:
                    leave(g)
            self.tearDown(); self.setUp()
            with self.fixture_branch() as g:   # m2b: the working branch edits the cited file meanwhile
                try:
                    self.commit(g, "start", *self.RECORDS, "sdd/sdd.toml"); b0 = g("rev-parse", "HEAD")
                    g("checkout", "-q", "-b", "trunk-fixture", b0)
                    agents.write_bytes(kept + b"\ntrunk line\n"); self.commit(g, "the working branch edits AGENTS.md", "AGENTS.md")
                    b1 = g("rev-parse", "HEAD")
                    g("checkout", "-q", "-f", "feat/god-row-fixture"); agents.write_bytes(kept)
                    (row,) = self.analyst_session(self.cite_agents(digest))
                    self.set_god(num(row)); self.commit(g, "god row", *self.RECORDS, "sdd/sdd.toml")
                    with self.refs_at(g, {self.WK_REF: b1}):
                        code, out = run(self.root)   # the branch tip still holds the cited copy
                        self.assertNotIn(f"{row} carries override:", out)
                        self.merge_onto(g, b1, "feat/god-row-fixture")
                        self.assertFailsIn(rf"FAIL — {row} carries override: tokens but " + mismatch.format(d=digest[:16], at="HEAD"), self.gate())
                finally:
                    leave(g, ("trunk-fixture",))
            self.tearDown(); self.setUp()
            with self.fixture_branch() as g:   # a wrong digest
                (row,) = self.analyst_session(self.cite_agents("0" * 64))
                self.set_god(num(row)); self.commit(g, "god row", *self.RECORDS, "sdd/sdd.toml", "AGENTS.md")
                self.assertFails(rf"FAIL — {row} carries override: tokens but names AGENTS\.md under risks: with SHA-256 0000000000000000…, but the file's is {digest[:16]}… at HEAD")
        finally:
            agents.write_bytes(kept)

    def test_retarget_old_trunk_base(self):   # round 5 H-1
        """A pull request whose head is the working branch's tip plus the key set to 0 and a GOD row edited, merged onto an
        old commit of the working branch's line under another name: its base would hold no key and no row, so the run
        fails unless GITHUB_BASE_REF is the working branch the base names; into the working branch the key and the edit
        fail as usual."""
        dec = self.root / "sdd/records/decisions.md"
        retarget = (rf"FAIL — a pull-request run into old-fixture, but the working branch is impl/first-wave{self.ALIASES} \(implementation\.branch as"
                    r" committed at the base [0-9a-f]{12}\)")
        with self.fixture_branch() as g:
            try:
                self.commit(g, "start", *self.RECORDS, "sdd/sdd.toml"); t0 = g("rev-parse", "HEAD")
                (row,) = self.analyst_session(f"**Fixture override.** override:C-11 subject:{'d' * 40} {self.RISKS_TEXT}")
                self.set_god(num(row)); self.commit(g, "the working branch adopts the key with a GOD row", *self.RECORDS, "sdd/sdd.toml")
                t1 = g("rev-parse", "HEAD")
                self.set_enforcement(god_risks_from_dec=0)
                dec.write_text(dec.read_text(encoding="utf-8").replace("it affects SDD-GOD-02", "it affects SDD-GOD-03"), encoding="utf-8")
                self.commit(g, "key off, GOD row edited", *self.RECORDS, "sdd/sdd.toml")
                with self.refs_at(g, {self.WK_REF: t1, "refs/remotes/origin/old-fixture": t0}):
                    self.merge_onto(g, t0, "feat/god-row-fixture")
                    self.assertFailsIn(retarget, self.gate(base_ref="old-fixture"))
                    self.merge_onto(g, t1, "feat/god-row-fixture")
                    code, out = run(self.root, self.gate())
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertNotRegex(out, r"FAIL — a pull-request run into")
                    self.assertRegex(out, self.KEY0)
                    self.assertRegex(out, self.EDITED.format(row=row) + " in commit")
            finally:
                if (self.root / ".git/MERGE_HEAD").exists(): self.try_git("merge", "--abort")
                g("checkout", "-q", "-f", "feat/god-row-fixture")

    def test_on_a_base_without_sdd_toml_a_change_that_sets_the_key_fails_the_gate(self):   # rounds 6-9: H-1, M-1, L-6
        """A pull request into a branch whose tip holds no sdd/sdd.toml, the head naming that branch as the working one: the
        working branch and the key are the change's own. With no commit between the base and HEAD setting
        enforcement.god_risks_from_dec above 0 (the adopting pull request, the key 0 by default) every run warns; once a
        commit in that range sets it (a change from a line that set it, or an adoption that sets it: adopt with 0 and set
        the key in a later pull request) a gate run fails, naming the commit, and a local run warns."""
        cfg = self.root / "sdd/sdd.toml"; kept = cfg.read_bytes()
        nobase = r"FAIL — the base [0-9a-f]{12} holds no readable sdd/sdd\.toml"
        keyset = (r"FAIL — the base [0-9a-f]{12} holds no readable sdd/sdd\.toml, but commit ([0-9a-f]{12}) since it sets"
                  r" enforcement\.god_risks_from_dec = 7: the working branch old-fixture and the key, which GOD rows are judged"
                  r" by, are this change's own here \(implementation\.branch in this change's own sdd/sdd\.toml\), so a gate run"
                  r" cannot judge them; adopt with 0 and set the key in a later pull request")
        adopted = (r"WARNING: the base [0-9a-f]{12} holds no readable sdd/sdd\.toml: the working branch old-fixture is taken"
                   r" from this change's own configuration \(implementation\.branch in this change's own sdd/sdd\.toml\), and"
                   r" no commit since the base sets enforcement\.god_risks_from_dec above 0")
        with self.fixture_branch() as g:
            try:
                cfg.unlink(); self.commit(g, "a branch without sdd/sdd.toml", "sdd/sdd.toml"); b0 = g("rev-parse", "HEAD")
                cfg.write_bytes(kept); self.set_branch("old-fixture"); self.set_enforcement(god_risks_from_dec=0)
                self.commit(g, "the head names its target as the working branch", "sdd/sdd.toml")
                with self.refs_at(g, {"refs/remotes/origin/old-fixture": b0}):
                    self.merge_onto(g, b0, "feat/god-row-fixture")
                    for env in (self.gate(base_ref="old-fixture"), {}):   # the gate's run and a local run warn alike
                        code, out = run(self.root, env)
                        self.assertNotRegex(out, nobase); self.assertRegex(out, adopted)
                    g("checkout", "-q", "-f", "--detach", b0); self.own_commit(g)   # a push onto such a commit: its base holds none either
                    code, out = run(self.root, self.gate("push", base_ref="", before=b0))
                    self.assertNotRegex(out, nobase); self.assertRegex(out, r"WARNING: the base [0-9a-f]{12} holds no readable")
                    g("checkout", "-q", "-f", "feat/god-row-fixture")   # a commit in the range sets the key, the next one clears it
                    self.set_enforcement(god_risks_from_dec=7); self.commit(g, "the key set", "sdd/sdd.toml"); k = g("rev-parse", "HEAD")
                    self.set_enforcement(god_risks_from_dec=0); self.commit(g, "the key off", "sdd/sdd.toml")
                    self.merge_onto(g, b0, "feat/god-row-fixture")
                    code, out = run(self.root, self.gate(base_ref="old-fixture"))
                    self.assertEqual(code, 1, out[-3000:])
                    m = re.search(keyset, out); self.assertIsNotNone(m, out[-3000:]); self.assertEqual(m[1], k[:12])
                    self.assertNotRegex(out, r"holds no readable sdd/sdd\.toml, but .*owner bypass")   # round 8: no bypass advice there
                    code, out = run(self.root)   # a local run of the same merge warns
                    self.assertNotRegex(out, nobase); self.assertRegex(out, keyset.replace("FAIL —", "WARNING:"))
            finally:
                if (self.root / ".git/MERGE_HEAD").exists(): self.try_git("merge", "--abort")
                g("checkout", "-q", "-f", "feat/god-row-fixture"); cfg.write_bytes(kept)

    def test_the_gate_s_checkout_is_the_workspace_or_inside_it(self):   # round 6 L-3
        """ROOT at GITHUB_WORKSPACE or inside it is the gate's checkout; GitHub Actions elsewhere is a local run that says so."""
        notmerge = r"FAIL — a pull-request run \(GITHUB_EVENT_NAME=pull_request\) whose HEAD is not the gate's merge ref"
        local = r"WARNING: GITHUB_ACTIONS is true, but this repository \(.*\) is not at or inside GITHUB_WORKSPACE"
        elsewhere = Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, elsewhere, True)
        # The fixture clones the committed HEAD, which is a merge commit right after a branch merges its base; put a plain
        # commit on top so HEAD is no merge ref whatever the clone's source is, and take it off afterwards.
        g = lambda *a: subprocess.run(["git", *a], cwd=self.root, check=True, capture_output=True, text=True).stdout.strip()
        head = g("rev-parse", "HEAD")
        g("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-q", "--allow-empty", "--no-verify", "-m", "fixture work")
        self.addCleanup(g, "reset", "-q", "--soft", head)
        for ws, gate_run in ((self.root, True), (self.root.parent, True), (self.root / "sdd", False), (elsewhere, False)):
            with self.subTest(str(ws)):
                code, out = run(self.root, {**self.gate(), "GITHUB_WORKSPACE": str(ws)})
                if gate_run:   # HEAD is no merge ref: judged as the gate's pull-request run, it fails
                    self.assertRegex(out, notmerge); self.assertNotRegex(out, local)
                else:
                    self.assertNotRegex(out, notmerge); self.assertRegex(out, local)

class GodHolderRecords(unittest.TestCase):
    """AC-GRANT-02 (REQ-MERGE-06, plan §6 row GRANT-02; T-MERGE01-19) on a fixture project that sdd_init.py scaffolds:
    its [roles] god lists the approver "Kit Tester" and the holder "kit-agent". A row of the holder carries the plain
    label "kit-agent for Kit Tester" in its actor cell."""

    VALUES = {"name": "Kit Pilot", "owner": "Kit Tester", "approver": "Kit Tester", "evidence_reviewer": "Kit Reviewer",
              "god": "none", "approvers": "kit-tester,kit-reviewer", "exempt": "kit-tester", "branch": "main"}
    HOLDER = "kit-agent for Kit Tester"
    GRANT = "| DEC-001 | 2099-01-01 10:01 +0700 | **GOD granted.** god-grant:kit-agent | Kit Tester (decision); Claude (analyst, record) | f |"

    def setUp(self):
        sys.path.insert(0, str(TOOL.parent))
        import sdd_init
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-holder-"))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.root, _ = sdd_init.init(self.tmp / "pilot", self.VALUES, out=lambda *_: None)
        subprocess.run(["git", "init", "-q", "-b", "main"], cwd=self.root, check=True)
        self.set_god('["Kit Tester", "kit-agent"]')
        self.commit()

    def set_god(self, value):
        p = self.root / "sdd/sdd.toml"
        p.write_text(re.sub(r"(?m)^god = .*$", f"god = {value}", p.read_text(encoding="utf-8"), count=1), encoding="utf-8")

    def commit(self):
        g = lambda *a: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "commit.gpgsign=false", *a],
                                      cwd=self.root, capture_output=True, check=True)
        g("add", "-A"); g("commit", "-q", "--allow-empty", "-m", "fixture")

    def records(self, decisions, progress=(), session=True, docs=False):
        """Writes `decisions` and `progress` rows inside one analyst session (PRG-003 to the last row), each decision
        named in the standing register, and runs the check. With `docs`, the generated status blocks are written again
        first (they list the gate verdicts)."""
        prg = ["| PRG-003 | 2099-01-01 10:00 +0700 | session:start — analyst session: fixture | in progress | Claude (analyst) | f |"] if session else []
        prg += list(progress)
        prg += [f"| PRG-{len(prg) + 3:03d} | 2099-01-01 10:59 +0700 | session:end — fixture | reported complete | Claude (analyst) | next: none |"] if session else []
        with open(self.root / "sdd/records/decisions.md", "a", encoding="utf-8") as f: f.write("".join(r + "\n" for r in decisions))
        with open(self.root / "sdd/records/progress.md", "a", encoding="utf-8") as f: f.write("".join(r + "\n" for r in prg))
        with open(self.root / "sdd/records/standing.md", "a", encoding="utf-8") as f:
            f.write("".join(f"\n- fixture {re.match(r'[|] (DEC-[0-9]+)', r).group(1)}\n" for r in decisions))
        if docs:
            subprocess.run([sys.executable, str(TOOL.parent / "sdd_docs.py"), "--write"], env={**os.environ, "SDD_ROOT": str(self.root)},
                           check=True, capture_output=True)
        self.commit()
        return run(self.root)

    def holder_dec(self, n, text, minute=10):
        return f"| DEC-{n:03d} | 2099-01-01 10:{minute:02d} +0700 | {text} | {self.HOLDER} (analyst) | f |"

    def test_the_arrival_list_and_a_holders_rows(self):
        progress = [f"| PRG-004 | 2099-01-01 10:20 +0700 | holder work | reported complete | {self.HOLDER} (analyst) | f |",
                    "| PRG-005 | 2099-01-01 10:21 +0700 | other work | reported complete | Claude (analyst) | f |"]
        code, out = self.records([self.GRANT, self.holder_dec(2, "**A decision of the holder.**"),
                                  "| DEC-003 | 2099-01-01 10:30 +0700 | **Renewed.** god-renew:kit-agent | Kit Tester (decision); Claude (analyst, record) | f |",
                                  self.holder_dec(4, "**Another.** god-revoke:kit-agent", 40)], progress)
        self.assertEqual(code, 0, out[-3000:])   # the holder's own god-revoke: token is not read
        listed = re.search(r"kit-agent: granted by DEC-001 .*?\n((?:    .*\n)*)", out)
        self.assertTrue(listed, out[-3000:])   # the renewal does not restart the list
        self.assertEqual(re.findall(r"^    (\S+)", listed.group(1), re.M), ["DEC-002", "DEC-004", "PRG-004"])

    def test_the_arrival_list_goes_by_position(self):
        """Round 3, M-1: a back-dated row of the holder, or one whose time cannot be read, cannot shorten the list."""
        progress = [f"| PRG-004 | 2099-01-01 10:20 +0700 | other work | reported complete | Claude (analyst) | f |",
                    f"| PRG-005 | 2099-01-01 09:00 +0700 | back-dated holder work | reported complete | {self.HOLDER} (analyst) | f |",
                    f"| PRG-006 | soon | holder work with no time | reported complete | {self.HOLDER} (analyst) | f |"]
        code, out = self.records([self.GRANT, self.holder_dec(2, "**A back-dated decision of the holder.**", 0)
                                  .replace("2099-01-01 10:00", "2099-01-01 09:00")], progress)
        listed = re.search(r"kit-agent: granted by DEC-001 .*?\n((?:    .*\n)*)", out)
        self.assertTrue(listed, out[-3000:])
        self.assertEqual(re.findall(r"^    (\S+)", listed.group(1), re.M), ["DEC-002", "PRG-005", "PRG-006"])

    def test_with_no_progress_row_after_the_grant_every_holder_row_is_listed(self):
        """Round 3 security review, S-2: with no progress row dated at or after the grant, the list cannot place the
        progress rows, so it lists each progress row of the holder (fail closed)."""
        progress = [f"| PRG-003 | 2099-01-01 09:00 +0700 | holder work | reported complete | {self.HOLDER} (analyst) | f |",
                    "| PRG-004 | 2099-01-01 09:10 +0700 | other work | reported complete | Claude (analyst) | f |"]
        code, out = self.records([self.GRANT], progress, session=False)
        listed = re.search(r"kit-agent: granted by DEC-001 .*?\n((?:    .*\n)*)", out)
        self.assertTrue(listed, out[-3000:])
        self.assertEqual(re.findall(r"^    (\S+)", listed.group(1), re.M), ["PRG-003"])

    def listed(self, out):
        m = re.search(r"kit-agent: granted by DEC-001 .*?\n((?:    .*\n)*)", out)
        self.assertTrue(m, out[-3000:])
        return re.findall(r"^    (\S+)", m.group(1), re.M)

    def test_a_later_dated_row_cannot_move_the_anchor(self):
        """Round 3 security review of 08b10ac2e: the progress rows are placed by the number of progress rows at the
        commit before the event's commit, not by a stated time. A row with a later date, appended after a back-dated row
        of the holder, does not move that row out of the list."""
        self.records([self.GRANT], session=False)   # the grant's own commit; no progress row is dated after it
        code, out = self.records([], [f"| PRG-003 | 2099-01-01 09:00 +0700 | back-dated holder work | reported complete | {self.HOLDER} (analyst) | f |",
                                      "| PRG-004 | 2099-01-01 12:00 +0700 | later work | reported complete | Claude (analyst) | f |"], session=False)
        self.assertEqual(self.listed(out), ["PRG-003"])

    def test_a_later_dated_row_cannot_save_a_former_holders_row(self):
        self.revoke()
        self.records([self.GRANT], [f"| PRG-003 | 2099-01-01 10:05 +0700 | holder work | reported complete | {self.HOLDER} (analyst) | f |"], session=False)
        self.records(["| DEC-002 | 2099-01-01 10:30 +0700 | **Revoked.** god-revoke:kit-agent | Kit Tester (decision) | f |"], session=False)
        code, out = self.records([], [f"| PRG-004 | 2099-01-01 10:20 +0700 | back-dated holder work | reported complete | {self.HOLDER} (analyst) | f |",
                                      "| PRG-005 | 2099-01-01 11:30 +0700 | later work | reported complete | Claude (analyst) | f |"], session=False)
        self.assertEqual(code, 1, out[-3000:])
        self.assertIn("PRG-004 carries the label kit-agent for Kit Tester", out)
        self.assertNotIn("PRG-003 carries the label", out)   # written before the revocation's commit

    def test_an_end_by_non_renewal(self):
        """Coordinator decision on merge01-19-nonrenewal-revoke: an end by non-renewal has no god-revoke: row. The commit
        that moves the holder into [[roles.former]] places its rows: the rows before it count, the rows after it fail,
        whatever time they state."""
        override = f"**Set aside.** override:C-12 subject:{'d' * 40}"
        self.records([self.GRANT, self.holder_dec(2, override)],
                     [f"| PRG-004 | 2099-01-01 10:15 +0700 | holder work | reported complete | {self.HOLDER} (analyst) | f |"])
        self.revoke()   # the move into [[roles.former]], with until 10:30
        self.records([], ["| PRG-006 | 2099-01-01 10:59 +0700 | Grant DEC-001 not renewed at the monthly review | done | Claude (analyst) | f |"], session=False)
        code, out = self.records([], session=False)
        self.assertEqual(code, 0, out[-3000:])   # the rows before the move still count
        code, out = self.records([self.holder_dec(3, override, 20)],
                                 [f"| PRG-007 | 2099-01-01 10:20 +0700 | back-dated holder work | reported complete | {self.HOLDER} (analyst) | f |"], session=False)
        self.assertEqual(code, 1, out[-3000:])
        for late in ("DEC-003", "PRG-007"):
            self.assertIn(f"{late} carries the label kit-agent for Kit Tester, but kit-agent held roles.god only until", out)
        for old in ("DEC-002", "PRG-004"):
            self.assertNotIn(f"{old} carries the label", out)

    def test_a_move_git_cannot_place(self):
        """With no commit that moves the holder into [[roles.former]] (here the move is not committed), no row of the
        former holder counts (fail closed)."""
        self.records([self.GRANT, self.holder_dec(2, f"**Set aside.** override:C-12 subject:{'d' * 40}")])
        self.revoke(commit=False)
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        self.assertIn("DEC-002 carries the label kit-agent for Kit Tester", out)

    def regrant(self, second_entry):
        """A grant, an end by non-renewal, a new grant and a second end by non-renewal (review of 2d119b94e, H-1). The
        second end either moves the `until` of the one [[roles.former]] entry to 11:30, or, with `second_entry`, adds a
        second entry with that `until`."""
        p = self.root / "sdd/sdd.toml"
        self.records([self.GRANT], [f"| PRG-004 | 2099-01-01 10:15 +0700 | holder work 1 | reported complete | {self.HOLDER} (analyst) | f |"])
        self.revoke()   # the first end: until 10:30, in its own commit
        self.records([], ["| PRG-006 | 2099-01-01 10:40 +0700 | Grant DEC-001 not renewed | done | Claude (analyst) | f |"], session=False)
        self.set_god('["Kit Tester", "kit-agent"]')   # the new grant; the first [[roles.former]] entry stays
        code, out = self.records(["| DEC-002 | 2099-01-01 10:50 +0700 | **GOD granted again.** god-grant:kit-agent | Kit Tester (decision); Claude (analyst, record) | f |"],
                                 [f"| PRG-007 | 2099-01-01 10:55 +0700 | holder work 2 | reported complete | {self.HOLDER} (analyst) | f |"], session=False)
        self.assertEqual(code, 0, out[-3000:])
        self.set_god('["Kit Tester"]')   # the second end
        if second_entry:
            with open(p, "a", encoding="utf-8") as f: f.write('\n[[roles.former]]\nrole = "god"\nname = "kit-agent"\nuntil = "2099-01-01 11:30 +0700"\n')
        else:
            p.write_text(p.read_text(encoding="utf-8").replace("2099-01-01 10:30 +0700", "2099-01-01 11:30 +0700"), encoding="utf-8")
        self.commit()
        code, out = self.records([], ["| PRG-008 | 2099-01-01 11:40 +0700 | Grant DEC-002 not renewed | done | Claude (analyst) | f |"], session=False)
        self.assertEqual(code, 0, out[-3000:])   # the rows of both grants count: the end is the end of the latest grant
        code, out = self.records([], [f"| PRG-009 | 2099-01-01 11:00 +0700 | back-dated holder work | reported complete | {self.HOLDER} (analyst) | f |"], session=False)
        self.assertEqual(code, 1, out[-3000:])
        self.assertIn("PRG-009 carries the label kit-agent for Kit Tester", out)
        for old in ("PRG-004", "PRG-007"):
            self.assertNotIn(f"{old} carries the label", out)

    def test_a_regrant_then_a_second_end(self):
        self.regrant(second_entry=False)

    def test_a_regrant_with_a_second_former_entry(self):
        """A row counts when any [[roles.former]] entry of the name covers its time."""
        self.regrant(second_entry=True)

    def test_a_revoke_then_a_regrant_then_an_end_by_non_renewal(self):
        """Round-2 review of 36b54bd5a, L-11: a grant ends by its god-revoke: row, a new grant follows, and the new grant
        ends by non-renewal. The god-revoke: row is before the latest god-grant: row, so the move commit after the new
        grant places the end: the rows of both grants pass, and a later row fails. The failure names the latest `until`
        of the name (L-9)."""
        p = self.root / "sdd/sdd.toml"
        self.records([self.GRANT], [f"| PRG-004 | 2099-01-01 10:15 +0700 | holder work 1 | reported complete | {self.HOLDER} (analyst) | f |"])
        self.revoke(commit=False)   # the first end: a god-revoke: row, and the move with until 10:30
        self.records(["| DEC-002 | 2099-01-01 10:30 +0700 | **Revoked.** god-revoke:kit-agent | Kit Tester (decision); Claude (analyst, record) | f |"],
                     session=False)
        self.set_god('["Kit Tester", "kit-agent"]')   # the new grant; the first [[roles.former]] entry stays
        code, out = self.records(["| DEC-003 | 2099-01-01 10:50 +0700 | **GOD granted again.** god-grant:kit-agent | Kit Tester (decision); Claude (analyst, record) | f |"],
                                 [f"| PRG-006 | 2099-01-01 10:55 +0700 | holder work 2 | reported complete | {self.HOLDER} (analyst) | f |"], session=False)
        self.assertEqual(code, 0, out[-3000:])
        self.set_god('["Kit Tester"]')   # the end by non-renewal: a second entry with until 11:30
        with open(p, "a", encoding="utf-8") as f: f.write('\n[[roles.former]]\nrole = "god"\nname = "kit-agent"\nuntil = "2099-01-01 11:30 +0700"\n')
        self.commit()
        code, out = self.records([], ["| PRG-007 | 2099-01-01 11:40 +0700 | Grant DEC-003 not renewed | done | Claude (analyst) | f |"], session=False)
        self.assertEqual(code, 0, out[-3000:])   # PRG-004 and PRG-006 pass
        code, out = self.records([], [f"| PRG-008 | 2099-01-01 11:00 +0700 | back-dated holder work | reported complete | {self.HOLDER} (analyst) | f |"], session=False)
        self.assertEqual(code, 1, out[-3000:])
        self.assertIn("PRG-008 carries the label kit-agent for Kit Tester, but kit-agent held roles.god only until 2099-01-01 11:30 +0700", out)
        for old in ("PRG-004", "PRG-006"):
            self.assertNotIn(f"{old} carries the label", out)

    def test_a_move_with_a_name_in_another_case(self):
        """Review of 2d119b94e, L-6: the move commit writes the name in another case, and a later commit changes only the
        case. The search ignores the case, so the move commit is the end, and a row after it fails."""
        p = self.root / "sdd/sdd.toml"
        self.set_god('["Kit Tester", "KIT-AGENT"]')
        self.commit()
        self.records([self.GRANT], [f"| PRG-003 | 2099-01-01 10:15 +0700 | holder work | reported complete | {self.HOLDER} (analyst) | f |"], session=False)
        self.set_god('["Kit Tester"]')
        with open(p, "a", encoding="utf-8") as f: f.write('\n[[roles.former]]\nrole = "god"\nname = "Kit-Agent"\nuntil = "2099-01-01 10:30 +0700"\n')
        self.commit()   # the move, with the name in another case
        # no progress row before PRG-004 is dated after `until`, so only the move commit can place PRG-004
        self.records([], [f"| PRG-004 | 2099-01-01 10:20 +0700 | back-dated holder work | reported complete | {self.HOLDER} (analyst) | f |",
                          "| PRG-005 | 2099-01-01 11:00 +0700 | later work | reported complete | Claude (analyst) | f |"], session=False)
        p.write_text(p.read_text(encoding="utf-8").replace('name = "Kit-Agent"', 'name = "kit-agent"'), encoding="utf-8")
        self.commit()   # a change of the case only
        code, out = run(self.root)
        self.assertEqual(code, 1, out[-3000:])
        self.assertIn("PRG-004 carries the label kit-agent for Kit Tester", out)
        self.assertNotIn("PRG-003 carries the label", out)

    def test_with_no_commit_of_the_grant_every_holder_row_is_listed(self):
        """When git cannot place the grant row (here it is not committed), every progress row counts as after it."""
        self.records([], [f"| PRG-003 | 2099-01-01 09:00 +0700 | holder work | reported complete | {self.HOLDER} (analyst) | f |",
                          "| PRG-004 | 2099-01-01 12:00 +0700 | later work | reported complete | Claude (analyst) | f |"], session=False)
        with open(self.root / "sdd/records/decisions.md", "a", encoding="utf-8") as f: f.write(self.GRANT + "\n")
        with open(self.root / "sdd/records/standing.md", "a", encoding="utf-8") as f: f.write("\n- fixture DEC-001\n")
        self.assertEqual(self.listed(run(self.root)[1]), ["PRG-003"])

    def revoke(self, until="2099-01-01 10:30 +0700", commit=True):
        """Moves the holder to [[roles.former]] with `until` (M-2, round 3), in its own commit unless `commit` is False."""
        self.set_god('["Kit Tester"]')
        with open(self.root / "sdd/sdd.toml", "a", encoding="utf-8") as f:
            f.write(f'\n[[roles.former]]\nrole = "god"\nname = "kit-agent"\nuntil = "{until}"\n')
        if commit: self.commit()

    def test_a_former_holders_rows(self):
        """M-2 (owner decision, round 3): after the revocation, the rows the holder wrote while it held the role still
        count; a row after `until` fails."""
        body = "Agent review: 0 findings\n".encode()
        digest = hashlib.sha256(body).hexdigest()
        subject = "c" * 40
        verdict = (f"**Gate 1.** gate:1 verdict:approve subject:{subject[:8]} review: agent sdd-reviewer reviewed:{subject} "
                   f"sha256:{digest} findings: 0 high, 0 medium, 0 low")
        revoked = "| DEC-004 | 2099-01-01 10:30 +0700 | **Revoked.** god-revoke:kit-agent | Kit Tester (decision); Claude (analyst, record) | f |"
        old_rows = [self.GRANT, self.holder_dec(2, verdict), self.holder_dec(3, f"**Set aside.** override:C-12 subject:{'d' * 40}", 20), revoked]
        cases = {"old rows pass": (old_rows, None),
                 "a row after until": (old_rows + [self.holder_dec(5, f"**Late.** override:C-12 subject:{'d' * 40}", 40)], "DEC-005"),
                 "a verdict after until": (old_rows + [self.holder_dec(5, verdict, 40)], "DEC-005")}
        for name, (decs, late) in cases.items():
            with self.subTest(name):
                self.setUp(); self.revoke()
                report = self.root / "sdd/records/evidence/review.md"
                report.parent.mkdir(parents=True, exist_ok=True); report.write_bytes(body)
                code, out = self.records(decs, docs=True)
                self.assertNotIn("DEC-002 records a gate verdict", out)
                self.assertNotIn("DEC-003 records override:C-12 but its author cell names no GOD holder", out)
                self.assertNotIn("DEC-002 carries the label", out); self.assertNotIn("DEC-003 carries the label", out)
                if late is None:
                    self.assertEqual(code, 0, out[-3000:])
                else:
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertIn(f"{late} carries the label kit-agent for Kit Tester, but kit-agent held roles.god only until 2099-01-01 10:30 +0700", out)
        # round 3 security review, S-1: a row appended after the god-revoke: row fails, whatever time it states
        late_dec = self.holder_dec(5, f"**Back-dated.** override:C-12 subject:{'d' * 40}", 20)
        late_prg = [f"| PRG-004 | 2099-01-01 10:35 +0700 | other work | reported complete | Claude (analyst) | f |",
                    f"| PRG-005 | 2099-01-01 10:20 +0700 | back-dated holder work | reported complete | {self.HOLDER} (analyst) | f |"]
        for name, (decs, progress, late) in {"a back-dated decision row after the revoke row": (old_rows + [late_dec], [], "DEC-005"),
                                             "a back-dated progress row after the revocation": (old_rows, late_prg, "PRG-005")}.items():
            with self.subTest(name):
                self.setUp(); self.revoke()
                code, out = self.records(decs, late_prg if progress else (), docs=True)
                self.assertEqual(code, 1, out[-3000:])
                self.assertIn(f"{late} carries the label kit-agent for Kit Tester, but kit-agent held roles.god only until", out)
                self.assertNotIn("DEC-003 carries the label", out)
        # with no god-revoke: row, the move into [[roles.former]] places the rows: rows committed after it fail
        self.setUp(); self.revoke()
        code, out = self.records([self.GRANT, self.holder_dec(2, f"**Set aside.** override:C-12 subject:{'d' * 40}")])
        self.assertEqual(code, 1, out[-3000:]); self.assertIn("DEC-002 carries the label kit-agent for Kit Tester", out)
        # an until that cannot be read fails closed (sdd_config reports it too)
        self.setUp(); self.revoke("later")
        code, out = self.records([self.GRANT, self.holder_dec(2, f"**Set aside.** override:C-12 subject:{'d' * 40}"), revoked])
        self.assertEqual(code, 1, out[-3000:])

    def test_grant_tokens(self):
        cases = {"no grant": ([], "no decision row of the approver Kit Tester carries god-grant:kit-agent"),
                 "a holder's grant": ([self.holder_dec(1, "god-grant:kit-agent")], "carries god-grant:kit-agent"),
                 "revoked": ([self.GRANT, "| DEC-002 | 2099-01-01 10:10 +0700 | **Revoked.** god-revoke:kit-agent | Kit Tester (decision) | f |"],
                             "its latest grant token row DEC-002 is god-revoke:kit-agent"),
                 "another login": ([self.GRANT.replace("god-grant:kit-agent", "god-grant:kit-agent2")], "carries god-grant:kit-agent")}
        for name, (decs, needle) in cases.items():
            with self.subTest(name):
                self.setUp()
                code, out = self.records(decs)
                self.assertEqual(code, 1, out[-3000:]); self.assertIn(needle, out)
        self.setUp()
        code, out = self.records([self.GRANT.replace("god-grant:kit-agent", "god-grant:Kit-Agent"),
                                  "| DEC-002 | 2099-01-01 10:10 +0700 | **Revoked, then granted again.** god-revoke:kit-agent | Kit Tester (decision) | f |",
                                  "| DEC-003 | 2099-01-01 10:20 +0700 | **Granted.** god-grant:KIT-AGENT | Kit Tester (decision) | f |"])
        self.assertEqual(code, 0, out[-3000:])   # case ignored; the latest token row decides

    def test_a_holders_decision_row_outside_an_analyst_session(self):
        code, out = self.records([self.GRANT, self.holder_dec(2, "**x**")], session=False)
        self.assertEqual(code, 1, out[-3000:])
        self.assertIn("DEC-002 is a decision row of kit-agent for Kit Tester outside an analyst session (C-35, REQ-MERGE-06)", out)

    def test_a_holders_gate_verdict(self):
        body = "Agent review: 0 findings\n".encode()
        digest = hashlib.sha256(body).hexdigest()
        subject = "c" * 40
        good = f"gate:1 verdict:approve subject:{subject[:8]} review: agent sdd-reviewer reviewed:{subject} sha256:{digest} findings: 0 high, 0 medium, 0 low"
        cases = {"good": (good, None),
                 "no review": (f"gate:1 verdict:approve subject:{subject[:8]}", "without `review: <kind>"),
                 "another subject": (good.replace(f"reviewed:{subject}", f"reviewed:{'d' * 40}"), "without a review of its subject cccccccc"),
                 "a finding": (good.replace("0 low", "1 low"), "without a review with no finding (0 high, 0 medium, 1 low)"),
                 "no report": (good.replace(digest, "e" * 64), "without a report under sdd/records/evidence/ with SHA-256 eeeeeeeeeeee"),
                 "a short reviewed SHA": (good.replace(f"reviewed:{subject}", f"reviewed:{subject[:12]}"), "without `review: <kind>"),
                 "a kind with a space": (good.replace("agent sdd-reviewer", "agent sdd reviewer"), "without `review: <kind>")}
        for name, (text, needle) in cases.items():
            with self.subTest(name):
                self.setUp()
                report = self.root / "sdd/records/evidence/review.md"
                report.parent.mkdir(parents=True, exist_ok=True); report.write_bytes(body)
                code, out = self.records([self.GRANT, self.holder_dec(2, f"**Gate 1.** {text}")])
                if needle is None:
                    self.assertNotIn("records a gate verdict", out)
                else:
                    self.assertEqual(code, 1, out[-3000:])
                    self.assertIn(f"DEC-002 records a gate verdict of kit-agent for Kit Tester {needle}", out)

    def test_the_authorizer_of_a_main_push_is_the_approver_only(self):
        hashes = f"0001_init.sql SHA-256 {'a' * 64}, configuration digest SHA-256 {'b' * 64}"
        row = lambda actor: f"| PRG-004 | 2099-01-01 10:20 +0700 | Main migrated: {hashes} | reported complete | {actor} | main-schema:0001_init |"
        for actor, want in (("Kit Tester (authorization); Claude (push)", 0), ("kit-agent (authorization); Claude (push)", 1),
                            (f"{self.HOLDER} (authorization); Claude (push)", 1)):
            with self.subTest(actor):
                self.setUp()
                code, out = self.records([self.GRANT], [row(actor)])
                self.assertEqual(code, want, out[-3000:])
                if want: self.assertIn("PRG-004 records a main-database push (main-schema:) without who authorized it", out)

    def test_a_holders_override_reads_as_the_god_holders(self):
        code, out = self.records([self.GRANT, self.holder_dec(2, f"**Set aside.** override:C-12 subject:{'d' * 40}")])
        self.assertNotIn("names no GOD holder", out)
        self.setUp()
        code, out = self.records([self.GRANT, f"| DEC-002 | 2099-01-01 10:10 +0700 | **x** override:C-12 subject:{'d' * 40} | Claude for Kit Tester (analyst) | f |"])
        self.assertIn("DEC-002 records override:C-12 but its author cell names no GOD holder", out)

    def test_only_the_approver_listed_sees_no_change(self):
        self.set_god('["Kit Tester"]'); self.commit()
        code, out = self.records([self.holder_dec(1, "**Gate 1.** gate:1 verdict:approve subject:cccccccc")], session=False)
        self.assertNotIn("GOD holders other than the approver", out)
        self.assertIn("DEC-001 records a gate verdict not signed by the designated approver Kit Tester", out)
        self.assertNotIn("outside an analyst session (C-35, REQ-MERGE-06)", out)


def num(i): return int(re.search(r"(\d+)$", i).group(1))


def job_texts(wf):
    """{job id: its text} of a workflow, from each `  <id>:` line under jobs: to the next."""
    body = wf[wf.index("\njobs:\n") + 6:]
    heads = list(re.finditer(r"(?m)^  ([\w-]+):\n", body))
    return {m.group(1): body[m.start():heads[i + 1].start() if i + 1 < len(heads) else len(body)] for i, m in enumerate(heads)}


def step_text(text, name):
    """The step `- name: <name>…` of a job's text, to the next line indented no deeper than a step (the next step,
    a comment between jobs, the next job)."""
    i = text.index(f"- name: {name}")
    m = re.compile(r"\n(?! {7,}| *\n)").search(text, i)   # blank lines inside a run block belong to the step
    return text[i:m.start() if m else len(text)]


def scan_command(start, end):
    """The text of the secret-scan step from `start` to the end of `end`, with the YAML indentation removed."""
    wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
    step = step_text(wf, "Secret scan")
    script = "\n".join(l[10:] for l in step[step.index("run: |\n") + 7:].split("\n"))
    a = script.index(start)
    return script[a:script.index(end, a) + len(end)]


class RecordCells(unittest.TestCase):
    """REC-AUDIT-004 F-106: one record-table cell parser (sdd_config.cells), shared by every tool that reads the logs,
    so a row with an unescaped '|' reads the same everywhere: surplus cells of a DEC (5) or PRG (6) row are joined
    into its last cell, '\\|' stays a literal pipe."""
    TOOLS = Path(__file__).resolve().parent
    FIXTURE = ["| PRG-001 | 2026-01-01 10:00 +07 | a \\| b | done | Claude | notes |",
               "| DEC-033 | 2026-01-01 10:00 +07 | text | Stephen | x | y |",          # unescaped pipe: 6 cells, 5 expected
               "| PRG-002 | 2026-01-01 10:01 +07 | s | done | Claude | n | m | o |"]  # 8 cells, 6 expected
    WANT = [["PRG-001", "2026-01-01 10:00 +07", "a \\| b", "done", "Claude", "notes"],
            ["DEC-033", "2026-01-01 10:00 +07", "text", "Stephen", "x | y"],
            ["PRG-002", "2026-01-01 10:01 +07", "s", "done", "Claude", "n | m | o"]]

    @classmethod
    def setUpClass(cls):
        sys.path.insert(0, str(cls.TOOLS))

    def test_the_shared_parser(self):
        import sdd_config
        self.assertEqual([sdd_config.cells(l) for l in self.FIXTURE], self.WANT)
        self.assertEqual(sdd_config.cells("| a | b \\| c | d |"), ["a", "b \\| c", "d"])   # not a record row: no join
        self.assertEqual(sdd_config.cells("| PRG-003 | x | y |"), ["PRG-003", "x", "y"])   # too few: as read

    def test_each_tool_parses_the_fixture_identically(self):
        import sdd_docs, release_notes, sdd_view, archive_evidence
        from unittest import mock
        text = "\n".join(self.FIXTURE)
        notes = {**release_notes.table_rows(text, "PRG"), **release_notes.table_rows(text, "DEC")}
        self.assertEqual([notes[w[0]][0] for w in self.WANT], self.WANT)
        self.assertEqual([archive_evidence.cells(l) for l in self.FIXTURE], self.WANT)
        self.assertEqual([sdd_view.cells(l) for l in self.FIXTURE], [[c.replace("\\|", "|") for c in w] for w in self.WANT])   # shown unescaped
        with tempfile.TemporaryDirectory() as d:
            log = Path(d) / "log.md"; log.write_text(text + "\n", encoding="utf-8")
            with mock.patch.dict(sdd_docs.CFG["paths"], {"progress": str(log), "decisions": str(log)}):
                self.assertEqual(sdd_docs._rows("progress", "PRG") + sdd_docs._rows("decisions", "DEC"),
                                 [(w[0], self.FIXTURE[k]) for k, w in sorted(enumerate(self.WANT), key=lambda kw: kw[1][0][:3] != "PRG")])
        # status.py runs as a script: its rows() and the remote-session reader call the shared parser, and the split
        # pattern itself lives in sdd_config.py only (the audit's verification)
        self.assertGreaterEqual((self.TOOLS / "status.py").read_text(encoding="utf-8").count("sdd_config.cells("), 2)
        for p in sorted(self.TOOLS.glob("*.py")):
            if p.name != "sdd_config.py" and not p.name.startswith("test_"):
                self.assertNotIn('re.split(r"(?<!\\\\)\\|"', p.read_text(encoding="utf-8"), p.name)


class SecretScanCommands(unittest.TestCase):
    """The gate's message and UTF-16 commands, run as written in the workflow on a throw-away repository
    (V-L1 and V-L4, review 6064260444)."""
    ENV = {**os.environ, "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1", "GIT_AUTHOR_NAME": "T",
           "GIT_AUTHOR_EMAIL": "t@t", "GIT_COMMITTER_NAME": "T", "GIT_COMMITTER_EMAIL": "t@t"}

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-scan-")); self.repo = self.tmp / "r.git"
        subprocess.run(["git", "init", "-q", str(self.repo)], check=True, env=self.ENV)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def commit(self, rel, data, msg="fixture"):
        (self.repo / rel).write_bytes(data)
        subprocess.run(["git", "-C", str(self.repo), "add", "-A"], check=True, env=self.ENV)
        subprocess.run(["git", "-C", str(self.repo), "commit", "-q", "-m", msg], check=True, env=self.ENV)
        return subprocess.run(["git", "-C", str(self.repo), "rev-parse", "HEAD"], capture_output=True, text=True, env=self.ENV).stdout.strip()

    def bash(self, cmd, tip=""):
        return subprocess.run(["bash", "-c", "set -eo pipefail\n" + cmd], cwd=self.tmp, capture_output=True, text=True,
                              env={**self.ENV, "scan": str(self.tmp), "tip": tip}, timeout=120)

    def test_a_tar_header_in_a_message_does_not_switch_the_message_scan_off(self):
        exe = shutil.which("gitleaks")
        if not exe: self.skipTest("gitleaks not installed")
        os.symlink(exe, self.tmp / "gitleaks"); shutil.copy(REPO / ".github/gitleaks.toml", self.tmp / "gitleaks.toml")
        # the stream starts with the raw commit, "<id> commit <size>\ntree …\nauthor …\ncommitter …\n\n<message>",
        # 166 bytes before the message with fixed dates, so 91 bytes of padding put "ustar" at byte 257
        self.ENV = {**self.ENV, "GIT_AUTHOR_DATE": "1700000000 +0000", "GIT_COMMITTER_DATE": "1700000000 +0000"}
        self.commit("a.txt", b"fixture\n", "x" * 91 + "ustar\n\nleak " + "ghp" + "_" + "aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6")
        cmd = scan_command("{ printf '%0999d", "--ignore-gitleaks-allow")
        stream = self.bash(cmd.replace("printf '%0999d\\n' $(seq 101)", ":").split("} \\\n")[0] + "}")
        self.assertEqual(stream.stdout[257:262], "ustar", stream.stdout[:300])
        r = self.bash(cmd)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        version = subprocess.run([exe, "version"], capture_output=True, text=True).stdout.strip()
        if version == "8.30.1":   # the fixture really is one the sniff skips: without the prefix nothing is found
            # gitleaks looks at the bytes of its first read only. git writes the header of a commit alone, so under load the
            # first read of a pipe can end before byte 257: gitleaks then scans the stream and finds the 2 leaks. From a
            # file, the first read has all bytes
            bare = cmd.replace("printf '%0999d\\n' $(seq 101)", ":")
            self.assertEqual(bare.count("| ./gitleaks stdin"), 1)
            r = self.bash(bare.replace("| ./gitleaks stdin", '> "$scan/stream"; ./gitleaks stdin < "$scan/stream"'))
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertIn("no leaks found", r.stdout + r.stderr)

    def test_an_extra_commit_header_is_scanned(self):   # L2, review 6066329394
        exe = shutil.which("gitleaks")
        if not exe: self.skipTest("gitleaks not installed")
        os.symlink(exe, self.tmp / "gitleaks"); shutil.copy(REPO / ".github/gitleaks.toml", self.tmp / "gitleaks.toml")
        base = self.commit("a.txt", b"fixture\n")
        g = ["git", "-C", str(self.repo)]
        raw = subprocess.run(g + ["cat-file", "commit", base], capture_output=True, env=self.ENV, check=True).stdout
        head, _, msg = raw.partition(b"\n\n")
        token = "ghp" + "_" + "aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6"
        forged = head + f"\nx-note {token}".encode() + b"\n\n" + msg.replace(b"fixture", b"forged")
        sha = subprocess.run(g + ["hash-object", "-t", "commit", "-w", "--stdin"], input=forged, capture_output=True,
                             env=self.ENV, check=True).stdout.decode().strip()
        subprocess.run(g + ["update-ref", "HEAD", sha], check=True, env=self.ENV)
        cmd = scan_command("{ printf '%0999d", "--ignore-gitleaks-allow")
        r = self.bash(cmd)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)
        subprocess.run(g + ["update-ref", "HEAD", base], check=True, env=self.ENV)
        r = self.bash(cmd)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_a_message_in_another_encoding_is_scanned(self):   # L2-R, review 6078274992
        exe = shutil.which("gitleaks")
        if not exe: self.skipTest("gitleaks not installed")
        os.symlink(exe, self.tmp / "gitleaks"); shutil.copy(REPO / ".github/gitleaks.toml", self.tmp / "gitleaks.toml")
        base = self.commit("a.txt", b"fixture\n")
        g = ["git", "-C", str(self.repo)]
        head = subprocess.run(g + ["cat-file", "commit", base], capture_output=True, env=self.ENV, check=True).stdout.partition(b"\n\n")[0]
        token = "ghp" + "_" + "aB3dE6gH9jK2mN5pQ8sT1vW4yZ7bC0eF3hJ6"
        # two paragraphs: git re-encodes the whole object, so a one-paragraph message comes out as an empty %B
        # (T-1 of review 6083604295; the skip was this fixture, not iconv)
        forged = head + b"\nencoding IBM037\n\n" + f"note\n\nnote {token}\n".encode("cp037")
        sha = subprocess.run(g + ["hash-object", "-t", "commit", "-w", "--stdin"], input=forged, capture_output=True,
                             env=self.ENV, check=True).stdout.decode().strip()
        if token not in subprocess.run(g + ["log", "-1", "--format=%B", sha], capture_output=True, env=self.ENV).stdout.decode("utf-8", "replace"):
            self.skipTest("this git cannot re-encode IBM037 (iconv)")
        subprocess.run(g + ["update-ref", "HEAD", sha], check=True, env=self.ENV)
        r = self.bash(scan_command("{ printf '%0999d", "--ignore-gitleaks-allow"))
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr)

    def test_a_commit_message_in_another_encoding_is_refused(self):   # L2-R, review 6078274992
        cmd = scan_command('git -C "$scan/r.git" rev-list ${tip:+"${tip}.."}HEAD | git -C "$scan/r.git" cat-file --batch \\',
                           "sys.exit(1 if bad else 0)'")
        base = self.commit("a.txt", b"fixture\n")
        r = self.bash(cmd)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        g = ["git", "-C", str(self.repo)]
        head = subprocess.run(g + ["cat-file", "commit", base], capture_output=True, env=self.ENV, check=True).stdout.partition(b"\n\n")[0]
        ebcdic = "note ghp_x\n".encode("cp037")
        # (extra header lines, message bytes, expected exit, expected words); L2-R2 of 6083604295: the bytes decide, not
        # the header, so a missing header, one git does not honour or a second one cannot hide a non-UTF-8 message
        for extra, msg, code, words in ((b"encoding IBM037\n", ebcdic, 1, "not UTF-8"),
                                        (b"encoding X-NOT-AN-ENCODING\n", ebcdic, 1, "not UTF-8"),
                                        (b"encoding ISO-8859-1\n", b"note\n", 1, "encoding 'ISO-8859-1'"),
                                        (b"", ebcdic, 1, "not UTF-8"),
                                        (b"encoding  utf-8\n", ebcdic, 1, "not UTF-8"),
                                        (b"encoding UTF-8\r\n", ebcdic, 1, "not UTF-8"),
                                        (b"encoding UTF-8\nencoding IBM037\n", ebcdic, 1, "not UTF-8"),
                                        (b"encoding UTF-8\nencoding UTF-8\n", b"note\n", 1, "more than one"),
                                        (b"encoding UTF-8\n", b"note\n", 0, ""),
                                        (b"", b"note\n\nencoding IBM037\n", 0, "")):   # a body line is not a header
            with self.subTest(extra=extra, msg=msg):
                obj = head + b"\n" + extra + b"\n" + msg
                sha = subprocess.run(g + ["hash-object", "-t", "commit", "-w", "--stdin"], input=obj, capture_output=True,
                                     env=self.ENV, check=True).stdout.decode().strip()
                subprocess.run(g + ["update-ref", "HEAD", sha], check=True, env=self.ENV)
                r = self.bash(cmd)
                self.assertEqual(r.returncode, code, r.stdout + r.stderr); self.assertIn(words, r.stdout)

    def test_a_utf16_file_in_the_range_is_refused(self):
        cmd = scan_command('git -C "$scan/r.git" log --diff-merges=first-parent --no-renames', "sys.exit(1 if bad else 0)' \"$scan/r.git\"")
        base = self.commit("w.ps1", b"\xff\xfe" + "fixture\n".encode("utf-16-le"))
        r = self.bash(cmd)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr); self.assertIn("w.ps1: UTF-16", r.stdout)
        self.commit("a.txt", b"fixture\n")
        r = self.bash(cmd, tip=base)   # the UTF-16 file is below the range now
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.commit("w.ps1", b"\xfe\xff" + "fixture\n".encode("utf-16-be"))
        r = self.bash(cmd, tip=base)
        self.assertEqual(r.returncode, 1, r.stdout + r.stderr); self.assertIn("w.ps1: UTF-16", r.stdout)


class Precheck(unittest.TestCase):
    """REC-AUDIT-004 F-069: precheck.sh never reports a pass after skipping a scanner, refuses a scanner that cannot run
    or is not the gate's version, and runs the gate's steps."""
    PRE = REPO / "sdd/tools/precheck.sh"

    def run_pre(self, *args, **env):
        env = {**os.environ, "SDD_PRECHECK_PREFLIGHT_ONLY": "1", **env}   # never the whole rehearsal: it runs these tests
        return subprocess.run(["bash", str(self.PRE), *args], cwd=REPO, env=env, capture_output=True, text=True, timeout=60)

    def stub(self, d, name, body):
        p = Path(d) / name; p.write_text("#!/bin/sh\n" + body + "\n", encoding="utf-8"); p.chmod(0o755); return str(p)

    def test_a_missing_scanner_is_no_pass(self):
        r = self.run_pre("--skip-app", SEMGREP="no-such-semgrep-xyz", GITLEAKS="no-such-gitleaks-xyz")
        out = r.stdout + r.stderr
        self.assertEqual(r.returncode, 2, out[-2000:])
        self.assertIn("semgrep", out); self.assertIn("gitleaks", out); self.assertNotIn("precheck passed —", out)

    def test_a_scanner_that_cannot_run_or_is_another_version_fails(self):
        semgrep_pin, gitleaks_pin = self.pins()
        with tempfile.TemporaryDirectory() as d:
            broken = self.stub(d, "broken", "echo 'cannot start' >&2; exit 3")
            sem_ok, leaks_ok = self.stub(d, "sem", f"echo {semgrep_pin}"), self.stub(d, "leaks", f"echo v{gitleaks_pin}")
            for env, needle in (({"SEMGREP": broken, "GITLEAKS": leaks_ok}, "semgrep exists but cannot run"),
                                ({"SEMGREP": sem_ok, "GITLEAKS": broken}, "gitleaks exists but cannot run"),
                                ({"SEMGREP": self.stub(d, "old", "echo 1.0.0"), "GITLEAKS": leaks_ok}, f"not the gate's {semgrep_pin}")):
                r = self.run_pre("--skip-app", **env)
                self.assertEqual(r.returncode, 1, (env, r.stdout[-2000:], r.stderr[-2000:])); self.assertIn(needle, r.stdout + r.stderr)
            r = self.run_pre("--skip-app", SEMGREP=sem_ok, GITLEAKS=leaks_ok)   # the control: the gate's versions pass
            self.assertEqual(r.returncode, 0, r.stdout[-2000:] + r.stderr[-2000:]); self.assertIn("semgrep: yes, gitleaks: yes", r.stdout)
            r = self.run_pre("--skip-app", "--allow-partial", SEMGREP="no-such-semgrep-xyz", GITLEAKS=leaks_ok)
            self.assertEqual(r.returncode, 0, r.stdout[-2000:]); self.assertIn("semgrep: no, gitleaks: yes", r.stdout)

    def test_skip_app_is_a_partial_pass_and_an_empty_base_is_named(self):   # REC-AUDIT-005 tools-ci-2#0 and class 5
        pre = self.PRE.read_text(encoding="utf-8")
        tail = pre[pre.index('if [ "$SKIP_APP" != yes ]; then'):]   # the verdict block alone: the whole run is the rehearsal
        def verdict(skip_app, skipped=""):
            script = f'step() {{ echo "STEP $1"; }}\nSKIP_APP={skip_app}\nskipped=({skipped})\ncd() {{ return 0; }}\nenv() {{ return 0; }}\n' + tail
            return subprocess.run(["bash", "-c", script], capture_output=True, text=True, timeout=60).stdout
        out = verdict("yes")
        self.assertIn("precheck passed (partial: app typecheck and tests (--skip-app) not run here) - this is not a full rehearsal of the gate.", out)
        self.assertNotIn("should pass on GitHub too", out); self.assertNotIn("the gate will run", out)
        out = verdict("yes", '"semgrep"')
        self.assertIn("partial: semgrep,app typecheck and tests (--skip-app) not run here", out)
        out = verdict("no")   # the app step stubbed out: nothing skipped is the full pass
        self.assertIn("STEP app: typecheck + tests (PGlite)", out); self.assertIn("precheck passed - every step of the gate that runs here passed. The gate on GitHub can still fail on what it alone reads (no local session lock, the base branch).", out); self.assertNotIn("should pass on GitHub too", out)
        # governed paths (review round 1 L-11): run precheck.sh's own lines with no merge base. git finds none, and an
        # echo stub stands in for python3. The notice comes first, then governed_paths runs with the empty base.
        lines = pre[pre.index('names="$('):pre.index('python3 sdd/tools/governed_paths.py --base "$base"')]
        lines += 'python3 sdd/tools/governed_paths.py --base "$base"\n'
        stubs = ('python3() { if [ "$2" = branches ]; then echo work-branch; else echo "RAN python3 $*"; fi; }\n'
                 'git() { return 1; }\n')
        out = subprocess.run(["bash", "-c", stubs + lines], capture_output=True, text=True, timeout=60).stdout
        notice = ("notice: no merge base with origin/work-branch: checking every file of HEAD "
                  "(run git fetch origin work-branch to compare as the gate does)")
        self.assertIn(notice, out); self.assertIn("RAN python3 sdd/tools/governed_paths.py --base \n", out)
        self.assertLess(out.index(notice), out.index("RAN python3 sdd/tools/governed_paths.py"))
        stubs = stubs.replace("git() { return 1; }", "git() { echo abc123; }")   # the control: a merge base, no notice
        out = subprocess.run(["bash", "-c", stubs + lines], capture_output=True, text=True, timeout=60).stdout
        self.assertNotIn("notice:", out); self.assertIn("RAN python3 sdd/tools/governed_paths.py --base abc123", out)
        # two names (review 6074616562, H1 and M3): only the second name's ref resolves, as after the rename of
        # impl/first-wave to main on GitHub. The base is the merge-base with that ref, and no warning shows
        two = ('python3() { if [ "$2" = branches ]; then printf "work-branch\\nmain\\n"; else echo "RAN python3 $*"; fi; }\n'
               'git() { case "$*" in *refs/remotes/origin/main*) echo "base-of-$*" | tr " " _ ;; *) return 1 ;; esac; }\n')
        out = subprocess.run(["bash", "-c", two + lines], capture_output=True, text=True, timeout=60).stdout
        self.assertNotIn("notice:", out); self.assertNotIn("warning:", out)
        self.assertIn("RAN python3 sdd/tools/governed_paths.py --base base-of-merge-base_HEAD_refs/remotes/origin/main\n", out)
        # both refs resolve (a stale ref of the old name): the first name is used, and a warning names git fetch --prune
        both = two.replace("*refs/remotes/origin/main*)", "*refs/remotes/origin/*)")
        out = subprocess.run(["bash", "-c", both + lines], capture_output=True, text=True, timeout=60).stdout
        self.assertIn("This step uses origin/work-branch. If GitHub has renamed the branch, run git fetch --prune origin", out)
        self.assertIn("RAN python3 sdd/tools/governed_paths.py --base base-of-merge-base_HEAD_refs/remotes/origin/work-branch\n", out)

    def pins(self):
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        return re.search(r"SEMGREP_VERSION: (\S+)", wf).group(1), re.search(r"GITLEAKS_VERSION: (\S+)", wf).group(1)

    def test_setup_scanners_pins_gitleaks_for_every_platform_at_the_gates_version(self):   # #326 re-review L-1
        _, gitleaks_pin = self.pins()
        script = (REPO / "sdd/tools/setup_scanners.sh").read_text(encoding="utf-8")
        for plat in ("darwin_arm64", "darwin_x64", "linux_arm64"):
            self.assertRegex(script, rf'"{re.escape(gitleaks_pin)} {plat}"\) +echo [0-9a-f]{{64}} ;;', f"no pin for gitleaks {gitleaks_pin} on {plat}: raise it with the gate's version")
        self.assertIn('"$GITLEAKS_VERSION linux_x64") echo "$GATE_PIN" ;;', script)   # linux x64 is the gate's own pin

    def test_the_pinned_scanners_are_found_in_the_setup_cache(self):   # sdd/tools/setup_scanners.sh, DEC-168
        semgrep_pin, gitleaks_pin = self.pins()
        with tempfile.TemporaryDirectory() as d:
            sem = Path(d) / f"semgrep-{semgrep_pin}/bin"; sem.mkdir(parents=True)
            leaks = Path(d) / f"gitleaks-{gitleaks_pin}"; leaks.mkdir()
            (sem / "semgrep").write_text(f"#!/bin/sh\necho {semgrep_pin}\n"); (sem / "semgrep").chmod(0o755)
            (leaks / "gitleaks").write_text(f"#!/bin/sh\necho {gitleaks_pin}\n"); (leaks / "gitleaks").chmod(0o755)
            env = {k: v for k, v in os.environ.items() if k not in ("SEMGREP", "GITLEAKS")}
            r = subprocess.run(["bash", str(self.PRE), "--skip-app"], cwd=REPO, capture_output=True, text=True, timeout=60,
                               env={**env, "SDD_PRECHECK_PREFLIGHT_ONLY": "1", "SDD_TOOLS_CACHE": d, "PATH": "/usr/bin:/bin"})
            self.assertEqual(r.returncode, 0, r.stdout[-2000:] + r.stderr[-2000:]); self.assertIn("semgrep: yes, gitleaks: yes", r.stdout)
            r = subprocess.run(["bash", str(self.PRE), "--skip-app"], cwd=REPO, capture_output=True, text=True, timeout=60,
                               env={**env, "SDD_PRECHECK_PREFLIGHT_ONLY": "1", "SDD_TOOLS_CACHE": str(Path(d) / "none"), "PATH": "/usr/bin:/bin"})
            self.assertEqual(r.returncode, 2, r.stdout[-2000:]); self.assertIn("run sdd/tools/setup_scanners.sh once on this machine", r.stdout)

    def test_precheck_runs_the_gates_steps(self):
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        pre = self.PRE.read_text(encoding="utf-8")
        tests = lambda t, line: sorted({m for l in re.findall(line, t) for m in re.findall(r"sdd/tools/test_\w+\.py", l)})
        # the same tool tests: precheck's groups, and the gate's parts (CI speed, 2026-12-06)
        self.assertEqual(tests(pre, r"python3 -m unittest[^\n]*"), tests(wf, r"(?m)^ +tests_[ab]: [^\n]*"))
        # its groups run at once, and any group's failure fails the rehearsal (#318 review L4)
        groups = re.findall(r"(?m)^(?:SDD_TEST_SHARD=\S+ )?python3 -m unittest -q [^\n]*", pre)
        self.assertTrue(groups[-1].endswith(" || bad=1"), groups[-1])
        slices = sorted(re.match(r"SDD_TEST_SHARD=(\S+) ", g)[1] for g in groups if "sdd/tools/test_status.py" in g)
        self.assertEqual(slices, ["0/2", "1/2"])   # both halves of test_status.py, each once (review 3 L4)
        self.assertIn('for t in "$t1" "$t2" "$t3"; do wait "$t" || bad=1; done\nif [ -n "${bad:-}" ]; then echo "a tool-test group failed (output above)"; exit 1; fi\n', pre)
        self.assertEqual(len(groups), 4); self.assertEqual(sum(f"& t{i}=$!" in g for g in groups[:3] for i in (1, 2, 3)), 3)   # three in the background, one in front
        for step in ("governed_paths.py", "status.py --check", "sdd_docs.py --check", "archive_evidence.py verify",
                     "python3 -I sdd/tools/audit_exception.py", "npm run lint", "schema:check", "--config p/python app sdd/tools",
                     "-name '*.bak' -o -name '*.bak[0-9]*'"):
            self.assertIn(step, pre, step); self.assertIn(step, wf, step)
        self.assertIn("SEMGREP_VERSION", pre); self.assertIn("GITLEAKS_VERSION", pre)   # the pins come from the workflow




class DocsFacts(unittest.TestCase):   # CO-01, review 5538874549: DEC-148 writes "CONSTITUTION v0.7 - ADOPTED" with a hyphen
    def test_an_adoption_or_verdict_heading_counts_with_a_hyphen_as_with_an_em_dash(self):
        sys.path.insert(0, str(TOOL.parent))
        import sdd_docs
        from unittest import mock
        rows = [("DEC-001", "| DEC-001 | t | **CONSTITUTION v0.1 — ADOPTED.** | S | x |"),
                ("DEC-002", "| DEC-002 | t | **CONSTITUTION v0.2 - ADOPTED.** | S | x |"),
                ("DEC-003", "| DEC-003 | t | **GATE 1 - APPROVED.** " + "a" * 40 + " | S | x |")]
        with mock.patch.object(sdd_docs, "_rows", lambda name, prefix: rows if name == "decisions" else []):
            const, gates, *_ = sdd_docs.facts()
        self.assertEqual(const, ("0.2", "DEC-002"))
        self.assertEqual([g[:3] for g in gates], [("DEC-003", "1", "approved")])


# The gate and precheck name their test files; the archive tool's tests run with these (records-diet, DEC-155)
sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_records_archive import Archive  # noqa: E402,F401
from test_status_perf import BatchExists  # noqa: E402,F401  (status.py batched git lookups)


# The slowest tests, and the slice (of the gate's 24) that runs each one. The numbers balance the gate's eight processes,
# with the other test modules of each process counted. The time is processor seconds on one Mac, 2026-12-23. The last three
# entries and the slice of test_decision_numbers_... come from seven CI runs of 2026-12-24 and 2026-12-25 (their mean time
# there). The process of slice 3 also runs test_kit.py, so keep it below the others: test_kit.py grows.
SLOW = {
    "test_god_lines_merged_while_the_kit_was_off_are_judged_when_it_is_turned_on": 7,   # 325 s
    "test_god_off_span_replay_fails_closed": 9,   # 234 s
    "test_god_off_span_replay_survives_a_momentary_turn_on": 4,   # 205 s
    "test_god_rules_after_the_kit_was_off_judge_as_with_it_on": 0,   # 144 s
    "test_a_name_in_branch_aliases_is_the_working_branch": 6,   # 130 s
    "test_god_off_span_replay_fails_what_the_gate_fails": 3,   # 124 s
    "test_a_line_break_other_than_newline_in_the_progress_log_fails": 2,   # 122 s
    "test_god_off_span_commits_are_replayed_as_pushes": 9,   # 118 s
    "test_the_base_is_never_taken_from_the_change_s_own_configuration": 12,   # 100 s
    "test_god_off_span_replay_passes_what_the_gate_passes": 4,   # 98 s
    "test_decision_numbers_rise_through_the_added_rows": 3,   # 77 s
    "test_a_session_ending_off_the_working_branch_names_its_branch_or_pull_request": 3,   # 73 s
    "test_a_judged_line_holds_no_control_character": 10,   # 49 s on CI
    "test_the_god_key_once_set_is_never_switched_off": 15,   # 35 s on CI
    "test_without_the_working_branch_there_is_no_base": 3,   # 29 s on CI
}


def slice_of(test_id, n):
    """The slice of n that runs a test: the number in SLOW, or a checksum of the class and the name. So a new test moves no
    other test, and the module's path in the id (it changes with the command) has no effect."""
    name = ".".join(test_id.split(".")[-2:])
    return SLOW.get(name.split(".")[-1], zlib.crc32(name.encode())) % n


def slow_slice(seconds, limit=16):
    """The warning of a gate process that took more than `limit` of the job's 20 minutes, or "" (GitHub shows it on the run)."""
    if seconds <= limit * 60: return ""
    return (f"::warning::test_status.py: this process took {seconds / 60:.0f} of the job's 20 minutes. Find the slow tests in the "
            "--durations list of the same part of the tool-tests job, and give each a slice of a faster process in SLOW (sdd/tools/test_status.py)\n")


def shard(tests, spec):
    """The tests SDD_TEST_SHARD="<i>[,<j>…]/<n>" keeps: those whose slice of n (slice_of) is i (or j …). The gate
    runs this module in slices on a two-core runner; together they are every test once (ShardSplit). No spec: all."""
    if not spec: return tests
    m = re.fullmatch(r"(\d+(?:,\d+)*)/(\d+)", spec)
    keep, n = ({int(x) for x in m[1].split(",")}, int(m[2])) if m else (set(), 0)
    if not m or not n or any(k >= n for k in keep): raise ValueError(f"SDD_TEST_SHARD={spec!r} is not <i>[,<j>…]/<n> with each i below n")
    def flat(s):
        for t in s: yield from (flat(t) if isinstance(t, unittest.TestSuite) else [t])
    return unittest.TestSuite(t for t in sorted(flat(tests), key=lambda t: t.id()) if slice_of(t.id(), n) in keep)


def load_tests(loader, tests, pattern):
    spec = os.environ.get("SDD_TEST_SHARD", "")
    if spec: print(f"test_status.py: only the slice SDD_TEST_SHARD={spec}", file=sys.stderr)   # never silent (review 3 N2)
    if spec and os.environ.get("GITHUB_ACTIONS"):
        start = time.monotonic(); atexit.register(lambda: print(slow_slice(time.monotonic() - start), end="", flush=True))
    return shard(tests, spec)


def always_read(root):
    """{path: text} of the files that an agent reads in each session, without the generated status block of AGENTS.md. That
    block grows with each gate verdict, and nobody writes it by hand."""
    files = [root / "AGENTS.md", root / "CLAUDE.md", root / "docs/guide/agent.md", *sorted((root / ".claude/agents").glob("*.md"))]
    return {p.relative_to(root).as_posix(): re.sub(r"(?s)<!-- BEGIN GENERATED STATUS.*?<!-- END GENERATED STATUS -->", "", p.read_text(encoding="utf-8")) for p in files}


def repeated_sentences(texts, longer_than=60):
    """The sentences longer than `longer_than` characters that two or more of the texts hold: {sentence: [path, ...]}. A
    wrapped line is joined first, and a list marker is not part of a sentence."""
    found = {}
    for path, text in texts.items():
        text = re.sub(r"\n[ \t]+(?![ \t]|[-*] |\d+\. )", " ", text)
        for line in text.split("\n"):
            for s in re.split(r"(?<=[.!?;:])\s+", re.sub(r"^\s*(?:[-*]|\d+\.)\s+", "", line)):
                if len(s.strip()) > longer_than: found.setdefault(s.strip(), set()).add(path)
    return {s: sorted(p) for s, p in found.items() if len(p) > 1}


def dead_paths(texts, root):
    """The repository paths that the texts quote in backticks and that `root` does not hold: [(file, path), ...]. A path
    starts with a folder below. A path with a slot (`<name>`, YYYY) is no path. A `*` is a pattern that must find a file."""
    dead = []
    for name, text in texts.items():
        for quoted in re.findall(r"`([^`\n]+)`", text):
            for word in re.findall(r"(?<!\S)(?:sdd|docs|app|\.github|\.claude)/[^\s,;:'\"]*", quoted):
                word = word.rstrip("/.)")
                if re.search(r"[<>]|YYYY", word) or word in ABSENT_PATHS: continue
                if not (any(root.glob(word)) if "*" in word else (root / word).exists()): dead.append((name, word))
    return dead


# the quoted paths that a clone does not hold, each with the reason
ABSENT_PATHS = {".claude/settings.local.json",   # git-ignored: it holds the token of one machine
                "sdd/kit.py"}                    # only a project that installs the kit has it


class AlwaysReadText(unittest.TestCase):
    """The text that an agent reads in each session costs each session. So its size has a limit, each constraint is in one
    place, and each path that it quotes exists."""
    # bytes without the generated block, as they were before the agent rules of 2026-12-23. To raise the limit, change it in
    # the commit that adds the text, and give the reason in the message of that commit
    LIMIT = 64143

    def test_the_size_stays_under_the_limit(self):
        size = {p: len(t.encode("utf-8")) for p, t in always_read(REPO).items()}
        self.assertIn(".claude/agents/sdd-implementer.md", size)
        self.assertLessEqual(sum(size.values()), self.LIMIT, f"take text out, or raise LIMIT and give the reason: {size}")

    def test_no_sentence_is_in_two_files(self):
        self.assertEqual(repeated_sentences(always_read(REPO)), {}, "keep each sentence in one file, and name that file in the other")

    def test_each_quoted_path_exists(self):
        self.assertEqual(dead_paths(always_read(REPO), REPO), [])

    def test_the_detectors_on_fixtures(self):
        long = "A sentence that is longer than the limit of sixty characters, in two files."
        self.assertEqual(len(long[:60]), 60)
        texts = {"a": f"- {long} Short.\n", "b": "1. Another. " + long.replace("limit of", "limit\n  of") + "\n", "c": "Short.\n"}
        self.assertEqual(repeated_sentences(texts), {long: ["a", "b"]})   # the wrapped copy is found; the short one is not
        self.assertEqual(repeated_sentences({"a": f"{long} {long}\n", "c": "x" * 60 + "\n", "d": "x" * 60 + "\n"}), {})   # one file; 60 is not over 60
        self.assertEqual(len(repeated_sentences({"c": "x" * 61, "d": "x" * 61})), 1)
        with tempfile.TemporaryDirectory() as d:
            root = Path(d); (root / "docs/guide").mkdir(parents=True); (root / "docs/guide/a.md").write_text("x", encoding="utf-8")
            text = ("`docs/guide/a.md` `docs/guide/` `docs/**` `python3 docs/guide/a.md --check` `docs/<name>.md` `docs/YYYY.md` `impl/x` docs/none.md "
                    "`sdd/kit.py` `docs/gone.md` `docs/*.py` `run docs/old.sh now`")
            self.assertEqual(dead_paths({"f": text}, root), [("f", "docs/gone.md"), ("f", "docs/*.py"), ("f", "docs/old.sh")])
            for p, t in (("AGENTS.md", "one <!-- BEGIN GENERATED STATUS x -->long<!-- END GENERATED STATUS --> two"), ("CLAUDE.md", ""), ("docs/guide/agent.md", "")):
                (root / p).write_text(t, encoding="utf-8")
            self.assertEqual(always_read(root)["AGENTS.md"], "one  two")


class UnsetGodKey(unittest.TestCase):
    def test_the_key_leaves_a_small_history_and_no_other_file_is_read(self):
        """unset_god_key on a small repository: each commit from the first one that sets the key is written again without the
        key's line, with the same message and the same other files. The function reads no content of another file: its peak
        memory stays under the size of one large file, and the history holds three versions of that file."""
        size = 4_000_000
        with tempfile.TemporaryDirectory(prefix="sdd-unset-") as d:
            root = Path(d); (root / "sdd").mkdir()
            def g(*a): return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], cwd=root, capture_output=True, text=True, check=True).stdout.strip()
            g("init", "-q", "-b", "work")
            plain = '[implementation]\nbranch = "work"\n[enforcement]\n'; key = "god_risks_from_dec = 439\n"; other = "other = 1\n"
            def commit(n, config, message):
                (root / "sdd/sdd.toml").write_text(config, encoding="utf-8")
                (root / "large.txt").write_text(f"{n}\n" * (size // 2), encoding="ascii")
                g("add", "-A"); g("commit", "-q", "--no-verify", "--no-gpg-sign", "-m", message)
                return g("rev-parse", "HEAD")
            first = commit(1, plain, "before the key"); sets = commit(2, plain + key, "sets the key")
            g("branch", "aside", first)   # it holds no commit that sets the key
            blob = g("rev-parse", "HEAD:sdd/sdd.toml")
            last = commit(3, plain + key + other, f"a message that looks like a command\n\nM 100644 {blob} sdd/sdd.toml")
            g("update-ref", "refs/remotes/origin/work", sets)
            show = lambda rev: [g("show", "-s", "--format=%B%n%an %ae %ad %cn %ce %cd", rev), g("rev-parse", f"{rev}:large.txt")]
            was = [show(sets), show(last)]
            tracemalloc.start()
            try: ids = unset_god_key(root); peak = tracemalloc.get_traced_memory()[1]
            finally: tracemalloc.stop()
            self.assertLess(peak, size, "unset_god_key holds the content of files: export with --no-data")
            self.assertEqual(sorted(ids), sorted([sets, last]))
            self.assertEqual([g("rev-parse", r) for r in ("HEAD", "refs/heads/work", "refs/remotes/origin/work", f"{ids[sets]}^", "aside")],
                             [ids[last], ids[last], ids[sets], first, first])
            self.assertEqual([g("show", f"{ids[c]}:sdd/sdd.toml") + "\n" for c in (sets, last)], [plain, plain + other])
            self.assertEqual([show(ids[sets]), show(ids[last])], was)
            self.assertEqual(g("symbolic-ref", "HEAD"), "refs/heads/work")
            self.assertEqual(g("for-each-ref", "--format=%(refname)").split(), ["refs/heads/aside", "refs/heads/work", "refs/remotes/origin/work"])
            self.assertEqual(unset_god_key(root), {})   # no commit of a ref sets the key now


class CarryCommitIds(unittest.TestCase):
    def test_the_records_of_a_small_copy_get_the_new_ids(self):
        """carry_commit_ids on a small repository: the reports, the log and its archive name the new ids, in the working tree
        and in HEAD, and the digests of the archive stay true. Other text and an unknown id stay as they are."""
        with tempfile.TemporaryDirectory(prefix="sdd-carry-") as d:
            root = Path(d); rec = root / "sdd/records"
            def g(*a, **k): return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a], cwd=root, capture_output=True, text=True, check=True, **k).stdout.strip()
            g("init", "-q", "-b", "work")
            g("commit", "-q", "--allow-empty", "--no-gpg-sign", "-m", "old"); old = g("rev-parse", "HEAD")
            g("commit", "-q", "--allow-empty", "--no-gpg-sign", "-m", "new"); new = g("rev-parse", "HEAD")
            other = "f" * 9
            (rec / f"evidence/ci/{old}").mkdir(parents=True); (rec / "archive").mkdir()
            (rec / f"evidence/ci/{old}/vitest.json").write_text("{}", encoding="utf-8")
            (rec / f"evidence/staging/{old}").mkdir(parents=True); (rec / f"evidence/staging/{old}/vitest.json").write_text("{}", encoding="utf-8")
            digest = lambda t: hashlib.sha256(t.encode()).hexdigest()
            archived = lambda c: f"| PRG-001 | commit:{c[:9]} commit:{other} |\n"
            log = lambda c: f"| PRG-002 | commit:{c[:8]} commit:{c} {digest(archived(c))} and {old[:9]} in prose |\n"
            texts = lambda c: {"archive/progress-2026-12.md": archived(c), "archive/MANIFEST.md": f"| progress-2026-12.md | {digest(archived(c))} |\n",
                               "progress.md": log(c), "evidence/ci/MANIFEST.md": f"| `{c}` | yes | `{digest('{}')}` |\n"}
            for p, t in texts(old).items(): (rec / p).write_text(t, encoding="utf-8")
            g("add", "-A"); g("commit", "-q", "--no-gpg-sign", "-m", "records"); head = g("rev-parse", "HEAD")
            g("update-ref", "refs/remotes/origin/work", head)
            with open(rec / "progress.md", "a", encoding="utf-8") as f: f.write(f"| PRG-003 | commit:{head[:9]} |\n")   # not committed
            ids = {old: new, "e" * 40: head}
            ids[head] = head   # a rewritten commit that is HEAD gets the id that HEAD has at the end
            carry_commit_ids(root, ids)
            at = g("rev-parse", "HEAD"); self.assertNotEqual(at, head)
            self.assertEqual([g("rev-parse", r) for r in ("refs/heads/work", "refs/remotes/origin/work", "HEAD^")], [at, at, new])
            self.assertEqual(g("log", "-1", "--format=%s %an %ae %ad %cd", at), g("log", "-1", "--format=%s %an %ae %ad %cd", head))
            for p, t in texts(new).items():
                self.assertEqual(g("show", f"HEAD:sdd/records/{p}") + "\n", t, p)
                self.assertEqual((rec / p).read_text(encoding="utf-8"), t + (f"| PRG-003 | commit:{at[:9]} |\n" if p == "progress.md" else ""), p)
            for kind in ("ci", "staging"): self.assertEqual([p.name for p in (rec / "evidence" / kind).iterdir() if p.is_dir()], [new])
            self.assertEqual(g("ls-tree", "-r", "--name-only", "HEAD", "--", "sdd/records/evidence/staging"), f"sdd/records/evidence/staging/{new}/vitest.json")
            self.assertEqual(g("status", "--short"), "M sdd/records/progress.md")
            self.assertEqual(g("ls-tree", "-r", "--name-only", "HEAD", "--", "sdd/records/evidence/ci").split("\n"),
                             sorted(["sdd/records/evidence/ci/MANIFEST.md", f"sdd/records/evidence/ci/{new}/vitest.json"]))


class ShardSplit(unittest.TestCase):
    def test_the_gates_slices_are_every_test_once(self):
        # every test case class of the module, loaded without load_tests (which would apply this run's own slice)
        mod = sys.modules[__name__]; loader = unittest.TestLoader()   # not the default one, which -k filters
        whole = unittest.TestSuite(loader.loadTestsFromTestCase(c) for c in vars(mod).values()
                                   if isinstance(c, type) and issubclass(c, unittest.TestCase))
        ids = lambda spec: [t.id() for t in shard(whole, spec)]
        everything = sorted(ids("0/1")); self.assertGreater(len(everything), 100)
        # the gate's slices, as the tool-tests job's parts give them (CI speed, 2026-12-06)
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        gate, py310 = ([x for x in re.findall(r'(?m)^ +shard_[ab]: "([^"]*)"', job_texts(wf)[job]) if x] for job in ("tool-tests", "tools-py310"))
        self.assertGreater(len(gate), 1, gate); self.assertEqual(py310, gate)
        for slices in (gate, ["0/2", "1/2"]):   # the gate's slices, precheck's halves
            self.assertEqual(sorted(i for s in slices for i in ids(s)), everything, slices)   # every test, none twice
        for bad in ("1/1", "0/0", "x/2", "0,/2", "3/3", "0/2 "):
            with self.assertRaises(ValueError, msg=bad): shard(whole, bad)
        names = [i.split(".")[-1] for i in everything]
        self.assertEqual({t: names.count(t) for t in SLOW}, dict.fromkeys(SLOW, 1))   # a renamed test keeps its slice

    def test_the_parts_of_each_job_run_each_test_once(self):
        """The eight processes of a job, with every module that they name: no test is left out and no test runs two times. The
        test above reads the slices only; here a class that a second module imports counts too."""
        loader = unittest.TestLoader(); wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        with unittest.mock.patch.dict(os.environ), unittest.mock.patch.object(sys, "path", [str(Path(__file__).resolve().parent), *sys.path]):
            os.environ.pop("SDD_TEST_SHARD", None)   # this run's own slice
            for job in ("tool-tests", "tools-py310"):
                text = job_texts(wf)[job]; found, named = [], set()
                procs = list(zip(re.findall(r'(?m)^ +shard_[ab]: "([^"]*)"', text), re.findall(r"(?m)^ +tests_[ab]: (.*)", text)))
                self.assertEqual(len(procs), 8, job)
                for spec, files in procs:
                    for m in re.findall(r"sdd/tools/(test_\w+)\.py", files):
                        named.add(m); tests = loader.loadTestsFromName(m)
                        found += [t.id() for t in shard(tests, spec if m == "test_status" else "0/1")]
                want = [t.id() for m in named for t in shard(loader.loadTestsFromName(m), "0/1")]
                self.assertEqual(loader.errors, []); self.assertGreater(len(named), 8, job)
                self.assertEqual(sorted(found), sorted(set(want)), job)

    def test_a_slice_does_not_depend_on_the_other_tests(self):
        a_slow_one = next(iter(SLOW))
        for path in ("test_status", "sdd.tools.test_status", "__main__"):   # one number for each Python version and each command
            self.assertEqual(slice_of(f"{path}.StatusCheck.test_x", 24), 5)
            self.assertEqual(slice_of(f"{path}.StatusCheck.{a_slow_one}", 24), SLOW[a_slow_one])

    def test_a_process_near_the_time_limit_gives_a_warning(self):
        self.assertEqual(slow_slice(16 * 60), "")
        self.assertTrue(slow_slice(17 * 60).startswith("::warning::test_status.py: this process took 17 of the job's 20 minutes."))

if __name__ == "__main__":
    unittest.main()
