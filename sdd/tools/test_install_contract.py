#!/usr/bin/env python3
"""Tests of the install contract (T-INST01-01; plan section 6 row INST-01, AC-INST-01).

On a greenfield, a brownfield and a bluefield fixture repository, each in a temporary directory: the setup report is
shown before any write and lists every path with its action, every refusal and the undo; a run with a refusal writes
nothing; a run without one writes exactly the listed paths; the undo returns the tree to the hash taken before setup.
`sdd_init.py init` and `adopt` run as themselves; `kit.py install` runs as itself with only the fetch of the release
faked, because the registry and the signature are test_kit_install.py's. Last, kit.py's own copy of the report's form
is checked against install_contract.py.

  python3 -m unittest sdd/tools/test_install_contract.py
"""
import contextlib, io, json, os, re, shlex, shutil, signal, stat, subprocess, sys, tempfile, unittest, unittest.mock
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import install_contract as ic
import kit
import sdd_init

VALUES = {"name": "Contract Pilot", "owner": "Kit Tester", "approver": "Kit Tester", "evidence_reviewer": "Kit Reviewer",
          "god": "none", "approvers": "kit-tester,kit-reviewer", "exempt": "kit-tester", "branch": "main"}
ADOPT = {**VALUES, "impl_dir": "none", "migrations": "none", "legacy_tip": "none"}


def git(root, *args):
    return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@test.invalid", "-c", "commit.gpgsign=false", *args],
                          cwd=root, capture_output=True, text=True, check=True).stdout


def snapshot(root):
    """{path: bytes or link target} of every file under root, .git excepted: what a run may not change unseen."""
    out = {}
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if not (Path(dirpath) == Path(root) and d == ".git")]
        for name in filenames + [d for d in dirnames if Path(dirpath, d).is_symlink()]:
            p = Path(dirpath, name)
            out[p.relative_to(root).as_posix()] = os.readlink(p) if p.is_symlink() else p.read_bytes()
    return out


def run_printed(step, cwd=None):
    """Run a command that a message prints, with no shell. The command is one program with its words, and NAME=value words can come
    before it. Each word must have the quotes that shlex.quote gives: then a shell reads the same words, and a missing quote fails here."""
    words = shlex.split(step); env = {}
    while words and (m := re.fullmatch(r"([A-Z_]+)=(.*)", words[0], re.S)): env[m[1]] = m[2]; words.pop(0)
    exact = " ".join([f"{k}={shlex.quote(v)}" for k, v in env.items()] + [shlex.quote(w) for w in words])
    if step != exact: raise AssertionError(f"a shell can read this command in another way: {step}")
    return subprocess.run(words, capture_output=True, cwd=cwd, env={**os.environ, **env})


class Contract(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-contract-"))

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def repo(self, name, files=None):
        root = self.tmp / name; root.mkdir()
        git(root, "init", "-q", "-b", "main")
        for rel, text in (files or {}).items():
            p = root / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text, encoding="utf-8")
        if files: git(root, "add", "-A"); git(root, "commit", "-q", "-m", "fixture")
        return root.resolve()

    def setup_run(self, mode, root, values):
        """Run init or adopt; return (report text, the snapshot at the moment the report was shown, written)."""
        seen = {}
        def out(line):
            if str(line).startswith("setup report:"): seen["report"], seen["snap"] = str(line), snapshot(root)
        _, written, _, _ = sdd_init.scaffold(root, mode, values, out=out)
        return seen["report"], seen["snap"], written

    def listed(self, report):
        rows = [l.split() for l in report.splitlines() if l.startswith("  ") and not l.startswith("  [")]
        return {r[1]: r[0] for r in rows}

    def check_contract(self, mode, root, values, case):
        before, tree = snapshot(root), ic.tree_hash(root)
        self.assertEqual(ic.detect_case(root), case)
        report, at_report, written = self.setup_run(mode, root, values)
        self.assertEqual(at_report, before, "the report is shown before any write")
        self.assertIn(f"(case: {case})", report); self.assertIn(f"tree before setup: {tree}", report)
        self.assertIn("refusals: none", report); self.assertIn(f"undo: {sdd_init.undo_command(root)}", report)
        listed = self.listed(report)
        self.assertTrue(set(listed.values()) <= set(ic.ACTIONS), listed)
        after = snapshot(root)
        changed = {p for p in after if before.get(p) != after[p]} | {p for p in before if p not in after}
        self.assertEqual(changed, {p for p, a in listed.items() if a != "leave"}, "the run writes exactly the listed paths")
        for p, a in listed.items():
            if a == "leave": self.assertEqual(after.get(p), before.get(p), p)
        self.assertEqual(set(written) | {ic.RECORD}, changed)
        lines = []
        self.assertEqual(ic.undo(root, out=lines.append), tree)
        self.assertEqual(snapshot(root), before, "the undo returns the tree to the one before setup")
        self.assertIn(f"tree restored: {tree}", lines)
        return listed

    def check_refused(self, mode, root, values, code):
        before = snapshot(root)
        with self.assertRaises(SystemExit) as e:
            sdd_init.scaffold(root, mode, values, out=lambda *_: None)
        msg = str(e.exception)
        self.assertTrue(msg.startswith("setup report:"), msg)
        self.assertIn(f"[setup:{code}]", msg); self.assertIn("nothing is written", msg)
        self.assertEqual(snapshot(root), before, "a run with a refusal writes nothing")
        return msg

    # AC-INST-01, greenfield
    def test_greenfield_init(self):
        root = self.repo("green")
        listed = self.check_contract("init", root, VALUES, "greenfield")
        self.assertEqual(set(listed.values()), {"create"})
        self.assertIn("sdd/sdd.toml", listed); self.assertIn(ic.RECORD, listed)
        self.assertEqual(ic.detect_case(root), "greenfield", "after the undo the case is the one before setup")

    # AC-INST-01, brownfield
    def test_brownfield_adopt(self):
        root = self.repo("brown", {"README.md": "# Legacy\n", ".gitignore": "node_modules/\n", "src/app.py": "print(1)\n"})
        listed = self.check_contract("adopt", root, ADOPT, "brownfield")
        self.assertEqual(listed["README.md"], "leave"); self.assertEqual(listed[".gitignore"], "leave")
        self.assertEqual(listed["sdd/README.md"], "create")
        self.check_refused("init", root, VALUES, "not-empty")

    # AC-INST-01, bluefield: both setups refuse and write nothing; kit.py install writes only the listed .sdd/kit/
    def test_bluefield(self):
        root = self.repo("blue", {"sdd/sdd.toml": "[project]\nname = \"old\"\n", "README.md": "# Old\n"})
        self.assertEqual(ic.detect_case(root), "bluefield")
        self.check_refused("adopt", root, ADOPT, "set-up-already")
        self.check_refused("init", root, VALUES, "not-empty")
        r = subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), "adopt", str(root), "--no-input"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 1); self.assertIn("[setup:set-up-already]", r.stderr)
        before, tree = snapshot(root), ic.tree_hash(root)
        seen = []
        entries = [("sdd/tools/kit-version", False, b"0.9.0\n", 0o644)]
        pin = {"package": "ghcr.io/x/y", "version": "0.9.0", "sha256": "0" * 64, "signer": "s"}
        with unittest.mock.patch.object(kit, "_fetch", lambda *a: (b"archive", "0" * 64, entries)):
            res = kit.install(root, pin, registry=object(), report=lambda t: seen.append((t, snapshot(root))))
        self.assertIn("installed in .sdd/kit", res)
        text, at = seen[0]
        self.assertEqual(at, before, "kit.py shows its report before any write")
        self.assertIn("(case: bluefield)", text); self.assertIn("  create  .sdd/kit/", text); self.assertIn(f"undo: rm -r {root}/.sdd/kit", text)
        new = set(snapshot(root)) - set(before)
        self.assertTrue(new and all(p.startswith(".sdd/kit/") for p in new), new)
        self.assertEqual(ic.tree_hash(root), tree, "the tree does not change: .sdd/ is outside it")

    def test_kit_install_refusal_writes_nothing(self):
        root = self.repo("unsafe", {"sdd/sdd.toml": "[project]\n"})
        (root / ".sdd").write_text("a file\n", encoding="utf-8")
        before, seen = snapshot(root), []
        with unittest.mock.patch.object(kit, "_fetch", lambda *a: (b"a", "0" * 64, [])), self.assertRaises(kit.KitError) as e:
            kit.install(root, {"package": "p/q", "version": "1.0.0", "sha256": "0" * 64, "signer": "s"}, registry=object(), report=seen.append)
        self.assertIn("[setup:kit-dir-unsafe]", str(e.exception)); self.assertIn("nothing is written", seen[0])
        self.assertEqual(snapshot(root), before)

    def test_path_refusals_write_nothing(self):
        root = self.repo("blocked", {"README.md": "# x\n", ".github": "a file, not a directory\n"})
        self.check_refused("adopt", root, ADOPT, "path-blocked")
        root2 = self.repo("linked", {"README.md": "# x\n"})
        (self.tmp / "elsewhere").mkdir(); os.symlink(self.tmp / "elsewhere", root2 / "sdd")
        self.check_refused("adopt", root2, ADOPT, "path-through-link")
        self.assertEqual(list((self.tmp / "elsewhere").iterdir()), [], "nothing is written through the link")

    def test_undo_refusals(self):
        root = self.repo("undo")
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "no-record")
        self.setup_run("init", root, VALUES)
        (root / "sdd/constitution.md").write_text("edited after setup\n", encoding="utf-8")
        snap = snapshot(root)
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "changed-since-setup"); self.assertIn("sdd/constitution.md", str(e.exception))
        self.assertEqual(snapshot(root), snap, "a refused undo removes nothing")
        r = subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), "undo", str(root)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 1); self.assertTrue(r.stderr.startswith("[setup:changed-since-setup]"), r.stderr)
        r = subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), "undo", str(root), "--force"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(snapshot(root), {})

    def test_a_linked_record_is_refused_and_the_target_outside_stays_unchanged(self):
        outside = self.tmp / "outside"; outside.mkdir()
        victim = outside / "setup.json"; victim.write_text("outside\n", encoding="utf-8")
        cases = {".sdd": lambda r: os.symlink(outside, r / ".sdd"),
                 ".sdd/setup.json": lambda r: ((r / ".sdd").mkdir(), os.symlink(victim, r / ".sdd/setup.json"))}
        for i, (link, make) in enumerate(cases.items()):
            with self.subTest(link=link):
                root = self.repo(f"linkrec{i}", {"README.md": "# x\n"}); make(root)
                msg = self.check_refused("adopt", root, ADOPT, "path-through-link")
                self.assertIn(link, msg)
                with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
                self.assertEqual(e.exception.code, "path-through-link")
                self.assertEqual(sorted(p.name for p in outside.iterdir()), ["setup.json"])
                self.assertEqual(victim.read_text(encoding="utf-8"), "outside\n")
        # a planted .sdd/setup.json.tmp link is never followed: the record is written through a new temporary file
        root = self.repo("linktmp", {"README.md": "# x\n"})
        (root / ".sdd").mkdir(); os.symlink(victim, root / ".sdd/setup.json.tmp")
        self.check_contract("adopt", root, ADOPT, "brownfield")
        self.assertEqual(victim.read_text(encoding="utf-8"), "outside\n")
        self.assertTrue((root / ".sdd/setup.json.tmp").is_symlink())
        # a record whose paths leave the repository is refused, and nothing is removed
        root = self.repo("badrec")
        (root / ".sdd").mkdir()
        (root / ic.RECORD).write_text('{"paths": ["../outside/setup.json"], "dirs": [], "tree": null}\n', encoding="utf-8")
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "bad-record"); self.assertTrue(victim.exists())
        (root / ic.RECORD).write_text('{"paths": [], "dirs": [], "files": ["/etc/hosts"], "tree": "sha256:0"}\n', encoding="utf-8")
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "bad-record")

    def test_undo_after_commit_and_a_refused_undo_keeps_its_record(self):
        root = self.repo("staged", {"README.md": "# x\n"})
        tree = ic.tree_hash(root)
        self.setup_run("adopt", root, ADOPT)
        git(root, "add", "-A"); git(root, "commit", "-q", "-m", "sdd: kit")   # the guide's next step
        self.assertEqual(ic.undo(root, out=lambda *_: None), tree, "the undo works after the person commits")
        self.setup_run("adopt", root, ADOPT)
        (root / "extra.txt").write_text("a file the person added after setup\n", encoding="utf-8")
        snap = snapshot(root)
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "tree-differs")
        self.assertEqual(snapshot(root), snap, "a refused undo removes nothing and keeps its record")
        (root / "extra.txt").unlink()
        self.assertEqual(ic.undo(root, out=lambda *_: None), tree)

    def test_undo_finds_files_that_the_new_gitignore_hides(self):
        # a brownfield repository with untracked __pycache__ files and no .gitignore (review N2)
        root = self.repo("pycache", {"README.md": "# x\n", "src/app.py": "print(1)\n"})
        (root / "src/__pycache__").mkdir(); (root / "src/__pycache__/app.cpython-312.pyc").write_bytes(b"\x00compiled")
        tree = ic.tree_hash(root)
        self.assertIn("src/__pycache__/app.cpython-312.pyc", ic.tree_files(root))
        listed = self.check_contract("adopt", root, ADOPT, "brownfield")
        self.assertEqual(listed.get(".gitignore"), "create")
        self.assertEqual(ic.tree_hash(root), tree)
        # a file of the tree before setup that is now gone, and hidden from git, still gives tree-differs
        self.setup_run("adopt", root, ADOPT)
        self.assertNotIn("src/__pycache__/app.cpython-312.pyc", ic.tree_files(root), "the setup's .gitignore hides it")
        (root / "src/__pycache__/app.cpython-312.pyc").unlink()
        snap = snapshot(root)
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "tree-differs"); self.assertEqual(snapshot(root), snap)

    def test_a_file_that_only_the_kit_s_gitignore_hides_stops_the_undo_before_the_removal(self):   # second review, M-2
        top = self.repo("viewtop", {"README.md": "# x\n"}); mono = self.repo("viewmono", {"svc/app.py": "print(1)\n"})
        for root in (top, mono / "svc"):
            with self.subTest(root=root.name):
                before = snapshot(root); self.setup_run("adopt", root, ADOPT)
                view = [sys.executable, "-B", str(HERE / "sdd_view.py")]   # the usual case: the read-only view of the kit
                subprocess.run(view, env={**os.environ, "SDD_ROOT": str(root)}, capture_output=True, check=True)
                self.assertNotIn(".sdd-view/index.html", ic.tree_files(root), "git does not show it now")
                for force in (False, True): msg = self.refused_undo(root, "tree-differs", force)
                for part in ("not in the tree before setup: .sdd-view/index.html", "hides these files from git: .sdd-view/index.html", "Usually a tool made them after the setup",
                             "sdd_view.py makes .sdd-view/", "does not delete them", "move them away or delete them"): self.assertIn(part, msg)
                shutil.rmtree(root / ".sdd-view"); ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_a_file_that_another_rule_hides_too_does_not_stop_the_undo(self):   # M-2: only the .gitignore of the setup counts
        mono = self.repo("rules", {".gitignore": "*.pyc\n", "svc/app.py": "print(1)\n"}); svc = mono / "svc"
        for i, hide in enumerate((".git/info/exclude", ".git/own", "ex/own", None)):   # the exclude file, the user's own excludes file (full and relative path), a .gitignore above
            root = self.repo(f"rules{i}", {"README.md": "# x\n"}) if hide else svc
            if hide: (root / hide).parent.mkdir(exist_ok=True); (root / hide).write_text("__pycache__/\n", encoding="utf-8")
            if i == 1: git(root, "config", "core.excludesFile", str(root / hide))
            if i == 2: git(root, "add", "-A"); git(root, "commit", "-q", "-m", "own"); git(root, "config", "core.excludesFile", hide)   # third review, L-1
            with self.subTest(rule=hide):
                (root / "src/__pycache__").mkdir(parents=True); (root / "src/__pycache__/own.pyc").write_bytes(b"1")   # before the setup
                before = snapshot(root); self.setup_run("adopt", root, ADOPT)
                self.assertEqual(ic.hidden_files(root, [".gitignore"]), set())
                (root / ".sdd-view").mkdir(); (root / ".sdd-view/i").write_text("x", encoding="utf-8")
                self.assertEqual(ic.hidden_files(root, [".gitignore"]), {".sdd-view/i"}); shutil.rmtree(root / ".sdd-view")
                ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_an_undo_refuses_when_git_cannot_answer(self):   # third review, L-2
        root = self.repo("gitfail", {"README.md": "# x\n"}); before = snapshot(root); self.setup_run("adopt", root, ADOPT)
        (root / "src/__pycache__").mkdir(parents=True); (root / "src/__pycache__/m.pyc").write_bytes(b"1"); real = subprocess.run
        for part in ("--absolute-git-dir", "-i", "-v", "config", "--no-index"):   # each question of hidden_files
            def run(args, *a, **kw):
                return subprocess.CompletedProcess(args, 128, b"", b"fatal: broken") if part in args else real(args, *a, **kw)
            with self.subTest(question=part), unittest.mock.patch.object(ic.subprocess, "run", run):
                self.assertIn("run the undo again: fatal: broken", self.refused_undo(root, "git-failed"))
        shutil.rmtree(root / "src"); names = [":z.pyc", ":(x)y.pyc"]   # git reads such a name as a pattern
        for n in names: (root / n).write_bytes(b"1")
        self.assertEqual(ic.hidden_files(root, [".gitignore"]), set(names)); self.refused_undo(root, "tree-differs")
        for n in names: (root / n).unlink()
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_the_undo_works_with_a_git_before_2_18(self):   # fourth review: such a git has no --type and ends with 129
        root = self.repo("oldgit", {"README.md": "# x\n"}); home = self.tmp / "oldgit-home"; home.mkdir(); (home / "own").write_text("own.pyc\n", encoding="utf-8")
        git(root, "config", "core.excludesFile", "~/own"); (root / "own.pyc").write_bytes(b"1")
        old = self.tmp / "oldgit-bin"; old.mkdir(); (old / "git").write_text(
            f'#!/bin/sh\nfor a in "$@"; do case "$a" in --type|--type=*) echo "error: unknown option" >&2; exit 129;; esac; done\nexec {shlex.quote(shutil.which("git"))} "$@"\n', encoding="utf-8")
        (old / "git").chmod(0o755)
        with unittest.mock.patch.dict(os.environ, {"PATH": f"{old}{os.pathsep}{os.environ['PATH']}", "HOME": str(home)}):
            self.assertEqual(subprocess.run(["git", "config", "--type=path", "--get", "x.y"], capture_output=True).returncode, 129)
            before = snapshot(root); self.setup_run("adopt", root, ADOPT)
            (root / ".sdd-view").mkdir(); (root / ".sdd-view/own.pyc").write_bytes(b"1")   # the user's own rule hides it too, so the undo must not name it
            self.assertEqual(ic.hidden_files(root, [".gitignore"]), set()); shutil.rmtree(root / ".sdd-view")
            ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_a_name_that_the_terminal_cannot_show_is_no_error(self):   # third review, section 6
        root = (self.tmp / "D\u1ef1").resolve(); root.mkdir(); env = {**os.environ, "PYTHONIOENCODING": "latin-1"}
        flags = [f"--{ {'impl_dir': 'impl-dir', 'legacy_tip': 'legacy-tip', 'exempt': 'exempt-authors'}.get(k, k.replace('_', '-'))}={v}" for k, v in {**ADOPT, "name": "D\u1ef1 \u00e1n"}.items()]
        run = lambda *a: subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), *a], capture_output=True, env=env)
        for args, text in ((("adopt", str(root), "--no-input", *flags), b"project: D\\u1ef1 \xe1n"), (("verify", str(root)), b"D\\u1ef1"),
                           (("configure", str(root), "--no-input"), b"D\\u1ef1"), (("undo", str(root)), b"tree restored")):
            r = run(*args)
            with self.subTest(command=args[0]): self.assertEqual(r.returncode, 0, r.stderr); self.assertIn(text, r.stdout); self.assertNotIn(b"Error", r.stderr)
        r = run("undo", str(root)); self.assertEqual(r.returncode, 1); self.assertIn(b"[setup:no-record]", r.stderr)
        self.assertEqual(list(root.iterdir()), [])

    def test_sdd_docs_on_a_terminal_that_cannot_show_each_letter(self):   # it stopped with a UnicodeEncodeError (lows batch L-B)
        root = self.repo("docsterm", {"a.txt": "a\n"}); self.setup_run("adopt", root, ADOPT)
        run = lambda *a: subprocess.run([sys.executable, "-B", str(HERE / "sdd_docs.py"), *a], capture_output=True, text=True, encoding="latin-1",
                                        env={**os.environ, "SDD_ROOT": str(root), "PYTHONIOENCODING": "latin-1"})
        r = run(); self.assertEqual((r.returncode, r.stderr), (0, "")); self.assertIn("BEGIN GENERATED STATUS \\u2014 written by", r.stdout)
        r = run("--check"); self.assertEqual((r.returncode, r.stdout, r.stderr), (0, "", ""))
        text = (root / "README.md").read_text(encoding="utf-8"); (root / "README.md").write_text(text.replace("- CI:", "- ci:"), encoding="utf-8")
        r = run("--check"); self.assertEqual((r.returncode, r.stderr), (1, "")); self.assertIn("README.md: generated status block is stale \\u2014 run", r.stdout)
        r = run("--write"); self.assertEqual((r.returncode, r.stderr), (0, ""))
        self.assertEqual((root / "README.md").read_text(encoding="utf-8"), text, "the file keeps the real letters")

    def test_a_file_that_comes_during_the_undo_gives_after_removal(self):   # only a change during the undo gives this code
        root = self.repo("post", {"README.md": "# x\n"}); before = snapshot(root)
        self.setup_run("adopt", root, ADOPT); late = root / "late.txt"
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda line: late.write_text("x", encoding="utf-8"))
        self.assertEqual(e.exception.code, "tree-differs-after-removal"); self.assertIn("the record stays", str(e.exception))
        self.assertIn("not in the tree before setup: late.txt", str(e.exception))
        self.assertTrue((root / ic.RECORD).is_file()); self.assertFalse((root / "sdd/sdd.toml").exists())
        late.unlink(); ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    @unittest.skipIf(os.geteuid() == 0, "root removes each file")
    def test_a_path_that_cannot_be_removed_is_refused_before_the_removal(self):   # the principle of M-2
        root = self.repo("locked-dir", {"README.md": "# x\n"}); before = snapshot(root); self.setup_run("adopt", root, ADOPT)
        for d, named, right in (("sdd/records", "sdd/records/decisions.md", 0o500), (".", "AGENTS.md", 0o500), (".sdd", ic.RECORD, 0o500),
                                ("sdd/records", "run the undo again: sdd/records", 0o300)):   # third review, L-4: the undo cannot see that it is empty
            mode = (root / d).stat().st_mode
            with self.subTest(d=d, right=oct(right)):
                (root / d).chmod(right)
                try: self.assertIn(named, self.refused_undo(root, "cannot-remove"))
                finally: (root / d).chmod(mode)
        for flag in (stat.UF_IMMUTABLE, stat.UF_APPEND) if hasattr(os, "chflags") else ():   # a file that is locked in the Finder, an append-only file (L-3)
            os.chflags(root / "CLAUDE.md", flag)
            try: self.assertIn("run the undo again: CLAUDE.md", self.refused_undo(root, "cannot-remove"))
            finally: os.chflags(root / "CLAUDE.md", 0)
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_an_edit_during_the_setup_is_never_taken_for_its_content(self):   # second review, M-1
        real_create, real_step = ic.create_file, sdd_init.docs_step
        for name, when in (("AGENTS.md", "after sdd.toml"), ("README.md", "before the block"), ("README.md", "after the block"), ("AGENTS.md", "failed")):
            with self.subTest(file=name, when=when):
                root = self.repo("edit-" + when.replace(" ", "-"), {"a.txt": "a\n"}); before = snapshot(root)
                def edit():
                    with open(root / name, "a", encoding="utf-8") as f: f.write("MY OWN NOTES\n")
                def create(path, *a):
                    real_create(path, *a)
                    if when == "after sdd.toml" and Path(path).name == "sdd.toml": edit()
                def step(target, flag=None):
                    if when == "before the block" and flag == "--write": edit()
                    if when == "failed" and flag == "--write": edit(); return subprocess.CompletedProcess([], 1, "", "boom")
                    r = real_step(target, flag)
                    if when == "after the block" and flag == "--write": edit()
                    return r
                with unittest.mock.patch.object(ic, "create_file", create), unittest.mock.patch.object(sdd_init, "docs_step", step):
                    try: sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
                    except SystemExit as e: self.assertEqual(when, "failed", e)
                self.assertIn(f"pass --force to remove it all the same: {name}", self.refused_undo(root, "changed-since-setup"))
                self.assertIn("MY OWN NOTES", (root / name).read_text(encoding="utf-8"))
                ic.undo(root, force=True, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_the_block_in_memory_is_the_block_that_the_tool_writes(self):   # M-1: or each undo would need --force
        for mode, files, values in (("adopt", {"README.md": "# x\n", ".github/workflows/own.yml": "on: push\n"}, ADOPT), ("init", {}, {**VALUES, "name": "D\u1ef1 \u00e1n"})):
            root = self.repo(f"block-{mode}", files); self.setup_run(mode, root, values)
            rec = json.loads((root / ic.RECORD).read_text(encoding="utf-8"))
            self.assertTrue(rec["finished"]); self.assertEqual(rec["planned"], {})
            for rel, digest in rec["digests"].items(): self.assertEqual(ic.file_entry(root, rel)[1], digest, rel)

    def test_a_file_of_the_old_tree_ignored_after_setup_does_not_stop_the_undo(self):   # M-1
        root = self.repo("ignored", {"README.md": "# x\n"})
        (root / "notes.txt").write_text("untracked, part of the old tree\n", encoding="utf-8")
        before, tree = snapshot(root), ic.tree_hash(root)
        self.setup_run("adopt", root, ADOPT)
        (root / ".git/info/exclude").write_text("notes.txt\n", encoding="utf-8")   # the person ignores it after setup
        self.assertEqual(ic.undo(root, out=lambda *_: None), tree); self.assertEqual(snapshot(root), before)

    def test_adopt_then_git_init_then_undo_in_a_plain_directory(self):   # M-1
        root = (self.tmp / "nogit").resolve(); (root / "node_modules").mkdir(parents=True)
        (root / ".gitignore").write_text("node_modules/\n", encoding="utf-8"); (root / "node_modules/d.js").write_text("1\n", encoding="utf-8")
        before = snapshot(root); self.setup_run("adopt", root, ADOPT)
        git(root, "init", "-q", "-b", "main"); git(root, "add", "-A"); git(root, "commit", "-q", "-m", "sdd: kit")
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_a_record_of_the_wrong_form_is_refused_and_nothing_is_removed(self):
        root = self.repo("form")
        for n in "abc": (root / n).write_text(n, encoding="utf-8")
        (root / ".sdd").mkdir(); os.symlink("/etc", root / "lnk")
        (root / "vendor/lib/.git").mkdir(parents=True); (root / "vendor/lib/.git/HEAD").write_text("ref\n", encoding="utf-8")
        cases = {"[]": "bad-record", '{"paths": "abc", "dirs": [], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": "x", "tree": null}': "bad-record", '{"paths": [], "dirs": [], "files": "abc", "tree": null}': "bad-record",
                 '{"paths": [], "dirs": [], "files": ["../x"], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": [], "files": [""], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": [], "files": [3], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": [], "files": ["lnk/hosts"], "tree": "sha256:0"}': "path-through-link",
                 '{"paths": [".git/HEAD"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": [".GIT/HEAD"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": [".git"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": [".git/refs/tags"], "tree": null}': "bad-record",
                 '{"paths": [".sdd/kit/x"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["a/x"], "dirs": [], "tree": null}': "path-blocked",
                 '{"paths": [], "dirs": [], "digests": [], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": [], "tree": 3}': "bad-record",
                 '{"paths": [], "dirs": [], "files": [{}], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": [], "planned": [], "tree": null}': "bad-record",
                 '{"version": 2, "paths": ["a"], "dirs": [], "digests": {"a": [1]}, "planned": {"a": {}}, "tree": null}': "changed-since-setup",
                 '{"paths": ["' + "a" * 5000 + '"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["\\ud800"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["a"': "bad-record", "[" * 200000: "bad-record",
                 '{"paths": ["a\\u0000b"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["."], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["./"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": ["./."], "tree": null}': "bad-record",
                 '{"paths": ["vendor/lib/.git/HEAD"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["vendor/lib/.Git/HEAD"], "dirs": [], "tree": null}': "bad-record"}
        for text, code in cases.items():
            with self.subTest(record=text[:60]):
                (root / ic.RECORD).write_text(text + "\n", encoding="utf-8")
                with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
                self.assertEqual(e.exception.code, code)
                self.assertEqual([(root / n).exists() for n in "abc"], [True] * 3)
        self.assertTrue((root / ".git/HEAD").is_file() and (root / ".git/refs/tags").is_dir())
        self.assertTrue((root / "vendor/lib/.git/HEAD").is_file(), "a nested repository's .git stays")

    def test_a_record_without_digests_needs_force(self):
        # a record of an earlier kit, whose setup stopped before it wrote the digests: a listed file can be the person's own
        # (review round 5 N4)
        root = self.repo("nodigest", {"README.md": "# x\n"})
        self.setup_run("adopt", root, ADOPT)
        rec = json.loads((root / ic.RECORD).read_text(encoding="utf-8")); rec["digests"] = {}; rec["version"] = 1
        (root / ic.RECORD).write_text(json.dumps(rec), encoding="utf-8")
        snap = snapshot(root)
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "changed-since-setup"); self.assertEqual(snapshot(root), snap)
        ic.undo(root, force=True, out=lambda *_: None)
        self.assertEqual(sorted(snapshot(root)), ["README.md"])

    def test_undo_in_a_plain_directory_that_holds_a_nested_repository(self):
        # outside git, the tree before setup holds vendor/lib/.git/...: the undo reads it and must not refuse it
        root = (self.tmp / "plain").resolve(); root.mkdir()
        (root / "README.md").write_text("# x\n", encoding="utf-8")
        nested = root / "vendor/lib"; nested.mkdir(parents=True); git(nested, "init", "-q", "-b", "main")
        (nested / "lib.py").write_text("x = 1\n", encoding="utf-8")
        before, tree = snapshot(root), ic.tree_hash(root)
        self.assertTrue(any("/.git/" in p for p in ic.tree_files(root)), "the walk records the nested .git")
        self.setup_run("adopt", root, ADOPT)
        r = subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), "undo", str(root)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertEqual(snapshot(root), before); self.assertEqual(ic.tree_hash(root), tree)

    def test_a_path_the_setup_did_not_write_has_no_digest(self):
        root = self.repo("nowrite")
        # a FIFO the person puts there later counts as changed, also under a record with an empty digest
        (root / ".sdd").mkdir(); os.mkfifo(root / "absent.txt")
        for digests in ("{}", '{"absent.txt": ""}'):
            with self.subTest(digests=digests):
                (root / ic.RECORD).write_text('{"paths": ["absent.txt"], "dirs": [], "digests": ' + digests + ', "tree": null}\n', encoding="utf-8")
                with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
                self.assertEqual(e.exception.code, "changed-since-setup"); self.assertTrue(os.path.lexists(root / "absent.txt"))
        # in a record of this kit it is no file of the setup: the undo keeps it, with --force too
        (root / ic.RECORD).write_text('{"version": 2, "paths": ["absent.txt"], "dirs": [], "planned": {"absent.txt": "0"}, "tree": null}\n', encoding="utf-8")
        ic.undo(root, force=True, out=lambda *_: None); self.assertTrue(os.path.lexists(root / "absent.txt"))

    def test_a_sdd_file_is_path_blocked(self):
        root = self.repo("sddfile", {"README.md": "# x\n"})
        (root / ".sdd").write_text("a file\n", encoding="utf-8")
        self.check_refused("adopt", root, ADOPT, "path-blocked")
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "path-blocked")

    def test_undo_refuses_a_directory_in_place_of_a_written_file(self):
        root = self.repo("dirrec")
        self.setup_run("init", root, VALUES)
        (root / "CLAUDE.md").unlink(); (root / "CLAUDE.md").mkdir()
        with self.assertRaises(ic.Undone) as e: ic.undo(root, force=True, out=lambda *_: None)
        self.assertEqual(e.exception.code, "bad-record")

    def test_kit_install_already_installed_prints_one_line(self):
        root = self.repo("kitleave", {"sdd/sdd.toml": "x\n"})
        seen = []
        with unittest.mock.patch.object(kit, "installed_matches", lambda *a: True):
            kit.install(root, {"package": "p/q", "version": "1.0.0", "sha256": "0" * 64, "signer": "s"}, registry=object(), report=seen.append)
        self.assertEqual(seen, [f"setup: {kit.KIT_DIR}/ already holds the pinned release; nothing is written"])

    def test_kit_copy_of_the_form_agrees(self):
        self.assertEqual(kit.SETUP_ACTIONS, ic.ACTIONS)
        for code, text in kit.SETUP_REFUSALS.items(): self.assertEqual(ic.REFUSALS[code], text)
        roots = [self.repo("g"), self.repo("b", {"a.txt": "a\n"}), self.repo("u", {"sdd/sdd.toml": "x\n"})]
        for root in roots:
            self.assertEqual(kit.setup_case(root), ic.detect_case(root))
            for action in ic.ACTIONS:
                self.assertEqual(kit.setup_report(root, action, []),
                                 ic.render("kit.py install", root, ic.detect_case(root), None,
                                           [(".sdd/kit/", action, "the pinned release, git-ignored")], [], kit.setup_undo(root)))
            refusals = [("kit-dir-unsafe", str(root / ".sdd"))]
            self.assertEqual(kit.setup_report(root, "create", refusals),
                             ic.render("kit.py install", root, ic.detect_case(root), None, [], refusals, kit.setup_undo(root)))

    # --- the state audit of SDD-INST-01 (INST-1, INST-3 to INST-11) ---
    def cut(self, mode, root, values, at="sdd/plan/plan.md", error=KeyboardInterrupt):
        """Run a setup that stops at the write of `at`; return its message."""
        real = ic.create_file
        def create(path, *a):
            if Path(path) == Path(root) / at: raise error("cut")
            return real(path, *a)
        with unittest.mock.patch.object(ic, "create_file", create), self.assertRaises(SystemExit) as e:
            sdd_init.scaffold(root, mode, values, out=lambda *_: None)
        return str(e.exception)

    def refused_undo(self, root, code, force=False):
        snap = snapshot(root)
        with self.assertRaises(ic.Undone) as e: ic.undo(root, force=force, out=lambda *_: None)
        self.assertEqual(e.exception.code, code)
        self.assertEqual(snapshot(root), snap, "a refused undo removes nothing")
        return str(e.exception)

    def test_a_setup_over_the_record_of_a_cut_one_is_refused_and_the_way_out_works(self):   # INST-1
        for mode, files, values in (("adopt", {"README.md": "# x\n"}, ADOPT), ("init", {}, VALUES)):
            with self.subTest(mode=mode):
                root = self.repo(f"cut-{mode}", files)
                before, tree = snapshot(root), ic.tree_hash(root)
                self.cut(mode, root, values)
                self.assertGreater(len(snapshot(root)), len(before))
                with self.assertRaises(SystemExit) as e:   # the refusal comes before any question
                    sdd_init.scaffold(root, mode, {}, interactive=True, ask=lambda q: self.fail(f"asked: {q}"), out=lambda *_: None)
                self.assertIn("[setup:record-exists]", str(e.exception))
                msg = self.check_refused(mode, root, values, "record-exists")
                self.assertIn(f"run the undo, `{sdd_init.undo_command(root)}`, then run {mode} again", msg)
                self.assertIn(f"delete {root / ic.RECORD}, then run adopt.", msg)
                r = subprocess.run(shlex.split(sdd_init.undo_command(root)), capture_output=True, text=True)   # as named
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertIn(f"tree restored: {tree}", r.stdout)
                self.assertEqual(snapshot(root), before)
                self.check_contract(mode, root, values, "brownfield" if files else "greenfield")

    def kill(self, mode, root, values, at):
        """Run a setup in its own process; the process kills itself just before the write of `at`, or before its last step."""
        code = """import os, sys, signal, subprocess
sys.path.insert(0, sys.argv[1])
import install_contract as ic, sdd_init
root, at = sys.argv[3], sys.argv[4]
die = lambda: os.kill(os.getpid(), signal.SIGKILL)
real, run = ic.create_file, subprocess.run
def create(path, *a):
    if str(path) == os.path.join(root, at): die()
    return real(path, *a)
def docs(args, *a, **kw):
    if at == "last step" and str(args[2]).endswith("sdd_docs.py"): die()
    r = run(args, *a, **kw)
    if at == "after the last step" and args[-1] == "--write": die()
    return r
ic.create_file, sdd_init.subprocess.run = create, docs
sdd_init.scaffold(root, sys.argv[2], eval(sys.argv[5]), out=lambda *_: None)"""
        r = subprocess.run([sys.executable, "-B", "-c", code, str(HERE), mode, str(root), at, repr(values)], capture_output=True, text=True)
        self.assertEqual(r.returncode, -signal.SIGKILL, r.stderr)

    def test_a_killed_setup_is_undone_without_force(self):   # INST-1, H-1: a kill between a write and the record
        for mode, files, values in (("adopt", {"README.md": "# x\n"}, ADOPT), ("init", {}, VALUES)):
            for at in ("sdd/plan/plan.md", "sdd/sdd.toml"):
                with self.subTest(mode=mode, at=at):
                    root = self.repo(f"kill-{mode}-{at[-4:]}", files); before = snapshot(root)
                    self.kill(mode, root, values, at)
                    self.assertGreater(len(snapshot(root)), len(before) + 1)
                    self.check_refused(mode, root, values, "record-exists")
                    ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        # a file of the person at a path that the killed setup did not reach is never removed
        root = self.repo("kill-own", {"README.md": "# x\n"}); before = snapshot(root)
        self.kill("adopt", root, ADOPT, "AGENTS.md")
        (root / "AGENTS.md").write_text("mine\n", encoding="utf-8")
        for force in (False, True):
            self.assertIn("the setup did not write, or did not finish, AGENTS.md", self.refused_undo(root, "tree-differs", force))
        (root / "AGENTS.md").unlink(); ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        # second review, L-7: with exactly the planned content it counts as the setup's file, and the guide says so
        whole = self.repo("kill-same", {"README.md": "# x\n"}); self.setup_run("adopt", whole, ADOPT)
        self.kill("adopt", root, ADOPT, "CLAUDE.md"); (root / "CLAUDE.md").write_bytes((whole / "CLAUDE.md").read_bytes())
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        self.assertIn("A file with exactly the content that the setup planned counts as a file of the setup.", (HERE.parents[1] / "docs/guide/kit.md").read_text(encoding="utf-8"))
        # the other way: the person removed the files by hand, so only the record is there
        self.kill("adopt", root, ADOPT, "AGENTS.md"); git(root, "clean", "-fdq", "-e", ".sdd")
        self.check_refused("adopt", root, ADOPT, "record-exists")
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_a_setup_killed_before_its_last_step_names_the_record(self):   # L-3
        for mode, files, values in (("adopt", {"src.txt": "x\n"}, ADOPT), ("init", {}, VALUES)):
            with self.subTest(mode=mode):
                root = self.repo(f"last-{mode}", files); before = snapshot(root)
                self.kill(mode, root, values, "last step")
                msg = self.check_refused(mode, root, values, "record-exists")
                self.assertIn(sdd_init.undo_command(root), msg)
                ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
                self.kill(mode, root, values, "last step")   # the other way: the last step, as the refusal gives it
                step = self.check_refused(mode, root, values, "record-exists").split("do its last step, `")[1].split("`")[0]
                self.assertEqual(run_printed(step).returncode, 0)
                self.assertEqual(sdd_init.verify(root, out=lambda *_: None), 0)
                self.check_refused("adopt", root, ADOPT, "set-up-already")   # second review, L-4: the step is done, its check passes
                self.assertIn("README.md", self.refused_undo(root, "changed-since-setup"))   # a person did the step, not the setup
                ic.undo(root, force=True, out=lambda *_: None); self.assertEqual(snapshot(root), before)
                self.kill(mode, root, values, "after the last step")   # the files have the new block, the record is of before
                self.check_refused("adopt", root, ADOPT, "set-up-already")
                ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        self.setup_run("adopt", self.repo("whole", {"a.txt": "a\n"}), ADOPT)   # a finished setup is still set-up-already
        self.check_refused("adopt", self.tmp / "whole", ADOPT, "set-up-already")

    def test_the_printed_commands_work_with_a_path_that_needs_quotes(self):
        root = self.repo("it's $HOME; a dir", {"src.txt": "x\n"}); before = snapshot(root); bare, quoted = str(root), shlex.quote(str(root))
        self.kill("adopt", root, ADOPT, "last step")
        step = self.check_refused("adopt", root, ADOPT, "record-exists").split("do its last step, `")[1].split("`")[0]
        undo = sdd_init.undo_command(root) + " --force"
        for command in (step, undo):
            self.assertIn(quoted, command)
            for wrong in (bare, f'"{bare}"'):   # no quotes, and quotes in which a shell still reads $HOME
                with self.assertRaises((AssertionError, ValueError)): run_printed(command.replace(quoted, wrong))
        self.assertEqual(run_printed(step).returncode, 0); self.assertEqual(sdd_init.verify(root, out=lambda *_: None), 0)
        self.assertEqual(run_printed(undo).returncode, 0); self.assertEqual(snapshot(root), before)

    def test_a_half_sdd_toml_gets_no_last_step(self):   # second review, L-3
        for mode, files, values in (("adopt", {"src.txt": "x\n"}, ADOPT), ("init", {}, VALUES)):
            with self.subTest(mode=mode):
                root = self.repo(f"half-{mode}", files); before = snapshot(root)
                self.kill(mode, root, values, "last step"); toml = root / "sdd/sdd.toml"; whole = toml.read_text(encoding="utf-8")
                toml.write_text(whole[: len(whole) // 2], encoding="utf-8")   # as a kill in the write leaves it
                msg = self.check_refused(mode, root, values, "record-exists")
                self.assertNotIn("do its last step", msg); self.assertIn("does not show that sdd/sdd.toml is complete", msg)
                self.assertIn(f"run the undo, `{sdd_init.undo_command(root)}`", msg)
                record = msg.split("as they are, delete ")[1].split(",")[0]; step = msg.split("passes, then run `")[1].split("`")[0]
                rec = Path(record).read_bytes(); Path(record).unlink(); toml.write_text(whole, encoding="utf-8")   # the other way ends too
                self.assertEqual(sdd_init.verify(root, out=lambda *_: None), 0)
                self.assertEqual(run_printed(step).returncode, 0)
                self.assertEqual(sdd_init.docs_step(root, "--check").returncode, 0)
                Path(record).write_bytes(rec); toml.write_text(whole[: len(whole) // 2], encoding="utf-8")
                self.assertIn("sdd/sdd.toml", self.refused_undo(root, "tree-differs" if not json.loads(rec)["digests"] else "changed-since-setup"))
                ic.undo(root, force=True, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_a_stop_just_after_a_write_counts_the_file(self):   # second review, L-5
        root = self.repo("just", {"README.md": "# x\n"}); before = snapshot(root); real = ic.create_file
        def create(path, *a):
            real(path, *a)
            if Path(path).name == "CLAUDE.md": raise KeyboardInterrupt
        with unittest.mock.patch.object(ic, "create_file", create), self.assertRaises(SystemExit) as e:
            sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        self.assertIn("\n  CLAUDE.md\n", str(e.exception))
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        # but a person's file that stopped the setup stays the person's, also with the content of the kit
        def theirs(path, data, *a):
            if Path(path).name == "CLAUDE.md": Path(path).write_bytes(data)
            real(path, data, *a)
        with unittest.mock.patch.object(ic, "create_file", theirs), self.assertRaises(SystemExit): sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        for force in (False, True): self.assertIn("CLAUDE.md", self.refused_undo(root, "tree-differs", force))

    def test_the_undo_from_the_repository_s_own_tools_makes_no_bytecode(self):   # second review, L-2
        root = self.repo("vendored", {".gitignore": "own/\n"}); before = snapshot(root); self.setup_run("adopt", root, ADOPT)
        env = {k: v for k, v in os.environ.items() if k not in ("PYTHONDONTWRITEBYTECODE", "PYTHONPYCACHEPREFIX", "SDD_ROOT")}
        r = subprocess.run([sys.executable, str(root / "sdd/tools/sdd_init.py"), "undo", str(root)], capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertEqual(snapshot(root), before)

    def test_an_undo_that_the_system_stops_says_what_is_true(self):   # second review, L-6, L-8
        root = self.repo("oserror", {"README.md": "# x\n"}); before = snapshot(root); real = Path.rmdir
        def undo(name):
            def rmdir(p):
                if p.name == name: raise OSError(16, "Resource busy")
                return real(p)
            out, err = io.StringIO(), io.StringIO()
            with unittest.mock.patch.object(Path, "rmdir", rmdir), contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
                code = sdd_init.main(["undo", str(root)])
            return code, out.getvalue(), err.getvalue()
        self.setup_run("adopt", root, ADOPT); code, _, err = undo("records")
        self.assertEqual(code, 1); self.assertIn("the setup record stays: fix the cause, then run the undo again", err)
        self.assertTrue((root / ic.RECORD).is_file())
        code, out, err = undo(".sdd")   # the record is gone, so this is no failure
        self.assertEqual((code, err), (0, "")); self.assertIn("the empty directory .sdd stays", out); self.assertIn("tree restored", out)
        self.assertEqual(snapshot(root), before); self.check_contract("adopt", root, ADOPT, "brownfield")
        self.setup_run("adopt", root, ADOPT)
        def late(line):
            if line.startswith("tree restored"): raise BrokenPipeError(32, "Broken pipe")
        err = io.StringIO(); undo_ = ic.undo
        with unittest.mock.patch.object(ic, "undo", lambda r, f: undo_(r, f, out=late)), contextlib.redirect_stderr(err): code = sdd_init.main(["undo", str(root)])
        self.assertEqual(code, 1); self.assertIn("the setup record is gone", err.getvalue()); self.assertNotIn("record stays", err.getvalue())

    def test_the_record_of_a_stopped_setup_names_only_its_own_files(self):   # H-1
        root = self.repo("stash", {"README.md": "# x\n"}); before = snapshot(root)
        mine = {".gitignore": "mine\n", ".github/workflows/sdd-gate.yml": "name: mine\n"}
        real = ic.create_file
        def create(path, *a):   # the files of the person come while the setup writes, as with `git stash pop`
            for rel, text in mine.items():
                p = root / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text, encoding="utf-8")
            return real(path, *a)
        with unittest.mock.patch.object(ic, "create_file", create), self.assertRaises(SystemExit) as e:
            sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        so_far = str(e.exception).split("written so far:\n")[1].split("\nto recover")[0].split()
        self.assertNotIn(".gitignore", so_far)   # L-11
        rec = json.loads((root / ic.RECORD).read_text(encoding="utf-8"))
        self.assertEqual(sorted(rec["paths"]), sorted(so_far + [ic.RECORD])); self.assertEqual(sorted(rec["digests"]), sorted(so_far))
        (self.tmp / "aside").write_bytes((root / ".gitignore").read_bytes()); (root / ".gitignore").unlink()   # as the message says
        for force in (False, True):
            self.assertIn(".github/workflows/sdd-gate.yml", self.refused_undo(root, "tree-differs", force))
        (root / ".github/workflows/sdd-gate.yml").unlink()
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        # the setup stops at AGENTS.md, and later the person writes that file, or writes over nothing that is the setup's
        self.cut("adopt", root, ADOPT, at="AGENTS.md", error=OSError)
        self.assertNotIn("AGENTS.md", json.loads((root / ic.RECORD).read_text(encoding="utf-8"))["paths"])
        (root / "AGENTS.md").write_text("mine\n", encoding="utf-8")
        for force in (False, True): self.assertIn("AGENTS.md", self.refused_undo(root, "tree-differs", force))
        (root / "AGENTS.md").unlink(); ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        # a person's edit while the setup runs is not taken for what the setup wrote
        def edit(path, *a):
            if Path(path).name == "plan.md": (root / "sdd/constitution.md").write_text("edited\n", encoding="utf-8")
            if Path(path).name == "AGENTS.md": raise OSError("cut")
            return real(path, *a)
        with unittest.mock.patch.object(ic, "create_file", edit), self.assertRaises(SystemExit): sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        self.assertIn("sdd/constitution.md", self.refused_undo(root, "changed-since-setup"))

    def test_a_stop_before_the_first_file_says_run_it_again(self):   # L-2
        root = self.repo("full", {"README.md": "# x\n"}); before = snapshot(root)
        def full(*a, **kw): raise OSError(28, "No space left on device")
        with unittest.mock.patch.object(ic.tempfile, "mkstemp", full), self.assertRaises(SystemExit) as e:
            sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        self.assertIn("no file is written. Fix the cause, then run adopt again", str(e.exception)); self.assertNotIn("undo", str(e.exception))
        self.assertEqual(snapshot(root), before); self.assertFalse((root / ".sdd").exists())
        self.check_contract("adopt", root, ADOPT, "brownfield")

    def test_a_write_that_stops_leaves_no_part_of_a_file_and_a_copy_keeps_its_mode(self):   # H-1, L-11
        src = self.tmp / "src.sh"; src.write_text("#!/bin/sh\n", encoding="utf-8"); src.chmod(0o744)
        ic.create_file(self.tmp / "copy.sh", src.read_bytes(), src)
        self.assertEqual((self.tmp / "copy.sh").stat().st_mode, src.stat().st_mode)
        with unittest.mock.patch.object(ic.shutil, "copystat", side_effect=OSError("cut")), self.assertRaises(OSError):
            ic.create_file(self.tmp / "part.sh", b"x", src)
        self.assertFalse((self.tmp / "part.sh").exists())
        def renamed(*a):   # second review, L-1: an editor renames its file over the path, then the write stops
            (self.tmp / "own").write_text("mine\n", encoding="utf-8"); os.replace(self.tmp / "own", self.tmp / "part.sh"); raise OSError("cut")
        with unittest.mock.patch.object(ic.shutil, "copystat", renamed), self.assertRaises(OSError): ic.create_file(self.tmp / "part.sh", b"x", src)
        self.assertEqual((self.tmp / "part.sh").read_text(encoding="utf-8"), "mine\n")
        with unittest.mock.patch.object(ic.shutil, "copystat", lambda s, p: (os.unlink(p), 1 / 0)), self.assertRaises(ZeroDivisionError):
            ic.create_file(self.tmp / "gone.sh", b"x", src)   # the file is gone already: the first error is the one that shows

    def test_an_undo_that_stops_in_its_last_steps_can_run_again(self):   # L-5
        root = self.repo("undocut"); self.setup_run("init", root, VALUES)
        real = Path.rmdir; seen = []
        def rmdir(p):
            seen.append(p)
            if len(seen) == 3: raise KeyboardInterrupt
            return real(p)
        with unittest.mock.patch.object(Path, "rmdir", rmdir), self.assertRaises(KeyboardInterrupt): ic.undo(root, out=lambda *_: None)
        self.assertTrue((root / ic.RECORD).is_file())
        ic.undo(root, out=lambda *_: None)
        self.assertEqual([p.name for p in root.iterdir()], [".git"]); self.check_contract("init", root, VALUES, "greenfield")

    def test_the_named_directories_are_ones_that_the_undo_can_remove(self):   # L-6
        root = self.repo("dirs")
        for d in (".git/x", ".sdd/x", "sub/.git", "sub/.GIT/y"):
            for mode, r in (("init", None), ("adopt", root)):
                if r: (root / d).mkdir(parents=True, exist_ok=True)
                with self.subTest(d=d, mode=mode), self.assertRaises(sdd_init.Invalid): sdd_init.parse("dir", d, r)
        for d in ("README.md", "sdd/plan/plan.md/x"):
            new = self.repo("dirs-" + d.replace("/", "-"))
            self.check_refused("init", new, {**VALUES, "impl_dir": d}, "path-blocked")
        self.check_contract("init", new, {**VALUES, "impl_dir": "src", "migrations": "src/db"}, "greenfield")

    def test_a_directory_whose_name_differs_only_in_case(self):   # L-7: one directory on this disk, two on others
        root = self.repo("case", {"SDD/own.txt": "x\n"})
        before, tree = snapshot(root), ic.tree_hash(root)
        self.setup_run("adopt", root, ADOPT); git(root, "add", "-A"); git(root, "commit", "-q", "-m", "sdd: kit")
        self.assertEqual(ic.undo(root, out=lambda *_: None), tree); self.assertEqual(snapshot(root), before)
        self.check_contract_undo_only("init", self.repo("case2"), {**VALUES, "impl_dir": "SDD"})

    def check_contract_undo_only(self, mode, root, values):
        before = snapshot(root); self.setup_run(mode, root, values)
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    @unittest.skipIf(os.geteuid() == 0, "root reads each file")
    def test_a_file_that_cannot_be_read_is_a_refusal(self):   # L-10
        root = self.repo("secret", {"README.md": "# x\n"}); p = root / "locked.txt"; p.write_text("x\n", encoding="utf-8"); p.chmod(0)
        try:
            with self.assertRaises(SystemExit) as e: sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
            self.assertIn("[setup:cannot-read]", str(e.exception)); self.assertIn("run the command again: locked.txt", str(e.exception))
            self.assertFalse((root / ".sdd").exists())
            p.chmod(0o600); self.setup_run("adopt", root, ADOPT); p.chmod(0)
            r = subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), "undo", str(root)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1); self.assertTrue(r.stderr.startswith("[setup:cannot-read]"), r.stderr)
            p.chmod(0o600); ic.undo(root, out=lambda *_: None)
            root.chmod(0)
            with self.assertRaises(SystemExit) as e: sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
            self.assertIn("[setup:cannot-read]", str(e.exception))
        finally: root.chmod(0o700)

    def test_the_advice_of_each_refusal_ends(self):   # M-1: no refusal sends a person round in a circle
        done = set()
        def setup(mode, root, values, code):
            done.add(code); return self.check_refused(mode, root, values, code)
        def undo(root, code, force=False):
            done.add(code); return self.refused_undo(root, code, force)
        adopt = lambda root: sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        init = lambda root: sdd_init.scaffold(root, "init", VALUES, out=lambda *_: None)
        go = lambda root: ic.undo(root, out=lambda *_: None)
        away = lambda p: os.rename(p, self.tmp / f"away-{len(list(self.tmp.iterdir()))}")
        new = lambda name, files=None: self.repo("adv-" + name, {"README.md": "# x\n"} if files is None else files)
        # a setup
        f = (self.tmp / "afile").resolve(); f.write_text("x", encoding="utf-8")
        setup("init", f, VALUES, "not-a-directory"); away(f); setup("adopt", f, ADOPT, "not-a-directory"); init(f)
        r = new("full"); setup("init", r, VALUES, "not-empty"); adopt(r)
        setup("adopt", r, ADOPT, "set-up-already"); self.assertEqual(sdd_init.verify(r, out=lambda *_: None), 0)
        r = new("nostatus", {"README.md": "a", "AGENTS.md": "a", "sdd/README.md": "a", "sdd/AGENTS.md": "a"})
        setup("adopt", r, ADOPT, "no-status-block"); away(r / "sdd/AGENTS.md"); adopt(r)
        r = new("blocked", {".github": "a"}); setup("adopt", r, ADOPT, "path-blocked"); away(r / ".github"); adopt(r)
        r = new("linked"); os.symlink(self.tmp, r / "sdd"); setup("adopt", r, ADOPT, "path-through-link"); away(r / "sdd"); adopt(r)
        for i, make in enumerate((lambda p: p.write_text("a", encoding="utf-8"), lambda p: os.symlink(self.tmp, p))):
            r = new(f"dotsdd{i}"); make(r / ".sdd"); setup("adopt", r, ADOPT, ("path-blocked", "path-through-link")[i])
            undo(r, ("path-blocked", "path-through-link")[i]); away(r / ".sdd"); undo(r, "no-record"); adopt(r)
        r = new("kitdir"); (r / ".sdd").write_text("a", encoding="utf-8"); done.add("kit-dir-unsafe")
        pin = {"package": "p/q", "version": "1.0.0", "sha256": "0" * 64, "signer": "s"}
        run = lambda: kit.install(r, pin, registry=object(), report=lambda *_: None)
        with unittest.mock.patch.object(kit, "_fetch", lambda *a: (b"a", "0" * 64, [("x", False, b"x", 0o644)])):
            with self.assertRaises(kit.KitError): run()
            away(r / ".sdd"); run()
        if ic.fcntl is not None:
            r = new("lock")
            with ic.setup_lock(r): setup("adopt", r, ADOPT, "setup-running"); undo(r, "setup-running")
            adopt(r)
        r = new("read"); (r / "x").write_text("x", encoding="utf-8")
        with unittest.mock.patch.object(ic, "_file_entry", side_effect=PermissionError()): setup("adopt", r, ADOPT, "cannot-read")
        away(r / "x"); adopt(r)
        # the record of a stopped setup: both ways of the text, for init and for adopt
        for mode, files, values in (("adopt", {"README.md": "# x\n"}, ADOPT), ("init", {}, VALUES)):
            r = new(f"cut-{mode}", files); self.cut(mode, r, values); setup(mode, r, values, "record-exists")
            go(r); self.cut(mode, r, values); setup(mode, r, values, "record-exists"); (r / ic.RECORD).unlink(); adopt(r)
            self.assertEqual(sdd_init.verify(r, out=lambda *_: None), 0)
        # an undo: repair, and also the way out for a tree that the person wants to keep
        r = new("changed"); adopt(r); (r / "CLAUDE.md").write_text("x", encoding="utf-8"); undo(r, "changed-since-setup")
        ic.undo(r, force=True, out=lambda *_: None); undo(r, "no-record"); adopt(r)
        def keep(root, code):
            msg = undo(root, code); path = msg.split("To keep the tree as it is, delete ")[1].split(";")[0]
            Path(path).unlink(); undo(root, "no-record")
            try: adopt(root)
            except SystemExit as e: self.assertIn("[setup:set-up-already]", str(e))   # a whole setup: it stays, and verify passes
            self.assertEqual(sdd_init.verify(root, out=lambda *_: None), 0)
        for whole in (True, False):
            r = new(f"differs{whole}"); adopt(r) if whole else self.cut("adopt", r, ADOPT)
            (r / "new.txt").write_text("x", encoding="utf-8"); undo(r, "tree-differs"); away(r / "new.txt"); go(r)
            adopt(r) if whole else self.cut("adopt", r, ADOPT); (r / "README.md").write_text("my work\n", encoding="utf-8"); keep(r, "tree-differs")
            r = new(f"bad{whole}"); adopt(r) if whole else self.cut("adopt", r, ADOPT)
            (r / ic.RECORD).write_text("{", encoding="utf-8"); keep(r, "bad-record")
        r = new("dirat"); adopt(r); (r / "CLAUDE.md").unlink(); (r / "CLAUDE.md").mkdir(); undo(r, "bad-record"); away(r / "CLAUDE.md"); go(r)
        r = new("undolink"); adopt(r); os.rename(r / "sdd", self.tmp / "sddmoved"); os.symlink(self.tmp / "sddmoved", r / "sdd")
        undo(r, "path-through-link"); away(r / "sdd"); go(r)
        r = new("undoblock"); adopt(r); shutil.rmtree(r / "sdd"); (r / "sdd").write_text("x", encoding="utf-8"); undo(r, "path-blocked"); away(r / "sdd"); go(r)
        r = new("remove"); adopt(r)
        with unittest.mock.patch.object(ic.os, "access", lambda p, m: False): undo(r, "cannot-remove")
        go(r)
        r = new("git"); adopt(r)
        def broken(*a, **kw): raise ic.Undone("git-failed", "fatal: broken")
        with unittest.mock.patch.object(ic, "hidden_files", broken): undo(r, "git-failed")
        go(r)
        done.add("tree-differs-after-removal")   # its advice is followed in test_a_file_that_comes_during_the_undo_gives_after_removal
        self.assertEqual(sorted(set(ic.REFUSALS) - done), [], "a new refusal needs its advice tried here")

    def mono(self, name):
        top = self.repo(name, {".gitignore": "node_modules/\nignored/\n", "svc/app.py": "print(1)\n"})
        svc = top / "svc"
        (svc / "node_modules").mkdir(); (svc / "node_modules/dep.js").write_text("1\n", encoding="utf-8")
        return top, svc

    def test_below_the_top_of_a_work_tree_ignored_files_are_not_in_the_tree(self):   # INST-3
        top, svc = self.mono("mono")
        (svc / "new.txt").write_text("untracked\n", encoding="utf-8")
        self.assertEqual(ic.tree_files(svc), ["app.py", "new.txt"])
        tree = ic.tree_hash(svc)
        self.setup_run("adopt", svc, ADOPT)
        (svc / "node_modules/dep.js").write_text("a build changed it\n", encoding="utf-8")
        self.assertEqual(ic.undo(svc, out=lambda *_: None), tree)
        self.assertEqual(sorted(snapshot(svc)), ["app.py", "new.txt", "node_modules/dep.js"])
        # git cannot list the files of a directory that it ignores: the tree is every file, so the undo still guards them
        inside = top / "ignored/job"; inside.mkdir(parents=True); (inside / "a.txt").write_text("a\n", encoding="utf-8")
        self.assertEqual(ic.tree_files(inside), ["a.txt"])
        self.check_contract("adopt", inside, ADOPT, "brownfield")

    def old_record(self, root):
        """Give the record of root the form that the kit wrote before version 2."""
        rec = json.loads((root / ic.RECORD).read_text(encoding="utf-8"))
        rec["files"] = ic.tree_files(root, 1) if not rec["files"] else rec["files"]
        for k in ("version", "file_hashes"): rec.pop(k)
        (root / ic.RECORD).write_text(json.dumps(rec, indent=1, sort_keys=True) + "\n", encoding="utf-8")

    def test_the_undo_reads_the_record_of_an_earlier_kit(self):
        root = self.repo("oldtop", {"README.md": "# x\n"}); before = snapshot(root)
        self.setup_run("adopt", root, ADOPT); self.old_record(root)
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        # below the top of a work tree, the earlier kit counted git-ignored files; its record is read by its own rule
        _, svc = self.mono("oldmono"); before = snapshot(svc)
        files = ic.tree_files(svc, 1); tree = ic.tree_hash(svc, 1)
        self.assertEqual(files, ["app.py", "node_modules/dep.js"]); self.assertNotEqual(tree, ic.tree_hash(svc))
        self.setup_run("adopt", svc, ADOPT)
        rec = json.loads((svc / ic.RECORD).read_text(encoding="utf-8")); rec.update(files=files, tree=tree)
        (svc / ic.RECORD).write_text(json.dumps(rec), encoding="utf-8"); self.old_record(svc)
        (svc / "more.txt").write_text("added\n", encoding="utf-8")
        self.assertIn("not in the tree before setup: more.txt", self.refused_undo(svc, "tree-differs"))
        (svc / "more.txt").unlink(); (svc / "app.py").write_text("print(2)\n", encoding="utf-8")
        self.assertIn("the record does not say which file differs", self.refused_undo(svc, "tree-differs"))
        text = (svc / ic.RECORD).read_text(encoding="utf-8"); rec = json.loads(text); rec.pop("files")   # the first form of all
        (svc / ic.RECORD).write_text(json.dumps(rec), encoding="utf-8")
        self.assertIn("the record does not say which file differs", self.refused_undo(svc, "tree-differs"))
        (svc / "app.py").write_text("print(1)\n", encoding="utf-8")
        self.assertEqual(ic.undo(svc, out=lambda *_: None), tree, "with no path list, only the old rule finds the old tree")
        self.setup_run("adopt", svc, ADOPT)
        rec = json.loads((svc / ic.RECORD).read_text(encoding="utf-8")); rec.update(files=files, tree=tree)
        (svc / ic.RECORD).write_text(json.dumps(rec), encoding="utf-8"); self.old_record(svc)
        self.assertEqual(ic.undo(svc, out=lambda *_: None), tree); self.assertEqual(snapshot(svc), before)

    def test_a_record_of_a_later_kit_is_refused(self):
        root = self.repo("later"); (root / ".sdd").mkdir()
        for text in ('{"version": 3, "paths": [], "dirs": [], "tree": null}', '{"version": "2", "paths": [], "dirs": [], "tree": null}',
                     '{"version": 2, "paths": [], "dirs": [], "files": ["a"], "file_hashes": [], "tree": null}',
                     '{"version": 2, "paths": [], "dirs": [], "files": ["a"], "file_hashes": [1], "tree": null}'):
            with self.subTest(record=text):
                (root / ic.RECORD).write_text(text, encoding="utf-8"); self.refused_undo(root, "bad-record")

    real_run = staticmethod(subprocess.run)

    def docs_run(self, effect):
        real = subprocess.run
        def run(args, *a, **kw):
            return effect(args) if any(str(x).endswith("sdd_docs.py") for x in args) else real(args, *a, **kw)
        return unittest.mock.patch.object(sdd_init.subprocess, "run", run)

    def test_a_stop_in_the_status_block_step_names_the_undo(self):   # INST-4
        root = self.repo("docs", {"src.txt": "x\n"}); before = snapshot(root)
        def interrupt(args): raise KeyboardInterrupt
        with self.docs_run(interrupt), self.assertRaises(SystemExit) as e: sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        self.assertIn(f"to recover: {sdd_init.undo_command(root)}", str(e.exception))
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before, "the digests are recorded: no --force")
        # the step fails: the message gives it, and it tells the undo after it to use --force
        with self.docs_run(lambda args: subprocess.CompletedProcess(args, 1, "", "boom")), self.assertRaises(SystemExit) as e:
            sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        self.check_refused("adopt", root, ADOPT, "record-exists")   # second review, L-8: this setup is not finished
        step = str(e.exception).split("remaining step is: ")[1].splitlines()[0]
        self.assertEqual(run_printed(step).returncode, 0)
        self.assertIn("README.md", self.refused_undo(root, "changed-since-setup"))
        undo = str(e.exception).split("needs --force: ")[1]
        self.assertEqual(subprocess.run(shlex.split(undo), capture_output=True).returncode, 0)
        self.assertEqual(snapshot(root), before)
        def late(args):   # Ctrl-C just after the write of the block: the record knows the new content too
            r = self.real_run(args, capture_output=True, text=True, env={**os.environ, "SDD_ROOT": str(root)})
            if args[-1] == "--write": raise KeyboardInterrupt
            return r
        with self.docs_run(late), self.assertRaises(SystemExit) as e: sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        self.assertIn("to recover", str(e.exception)); ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)
        # only the write of the block fails: the record knows the files after the step, so the undo needs no --force
        fail = lambda args: subprocess.CompletedProcess(args, 1, "", "boom") if args[-1] == "--write" else self.real_run(args, capture_output=True, text=True, env={**os.environ, "SDD_ROOT": str(root)})
        with self.docs_run(fail), self.assertRaises(SystemExit) as e: sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
        self.assertNotIn("--force", str(e.exception)); self.check_refused("adopt", root, ADOPT, "record-exists")
        self.assertEqual(run_printed(str(e.exception).split("remaining step is: ")[1]).returncode, 0)
        self.check_refused("adopt", root, ADOPT, "set-up-already")
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    def test_the_tree_is_read_after_the_questions(self):   # INST-5
        root = self.repo("prompt", {"README.md": "# x\n"})
        def ask(q):
            (root / "saved.txt").write_text("saved while a person answers\n", encoding="utf-8")
            return ADOPT["owner"]
        lines = []
        sdd_init.scaffold(root, "adopt", {k: v for k, v in ADOPT.items() if k != "owner"}, interactive=True, ask=ask, out=lines.append)
        self.assertTrue((root / "saved.txt").exists(), "the question was asked")
        tree = ic.undo(root, out=lambda *_: None)
        self.assertTrue(any(f"tree before setup: {tree}" in str(l) for l in lines)); self.assertEqual(ic.tree_hash(root), tree)

    def test_a_setup_that_finished_during_the_questions_is_seen(self):   # INST-6
        for name, full, code in (("other-done", True, "set-up-already"), ("other-cut", False, "record-exists")):
            with self.subTest(other=name):
                root = self.repo(name, {"README.md": "# x\n"}); snaps = []
                def ask(q):
                    if full: self.setup_run("adopt", root, ADOPT)
                    else: self.cut("adopt", root, ADOPT)
                    snaps.append(snapshot(root)); return ADOPT["owner"]
                with self.assertRaises(SystemExit) as e:
                    sdd_init.scaffold(root, "adopt", {k: v for k, v in ADOPT.items() if k != "owner"}, interactive=True, ask=ask, out=lambda *_: None)
                self.assertIn(f"[setup:{code}]", str(e.exception)); self.assertEqual(snapshot(root), snaps[0])

    def test_a_file_that_appears_after_the_report_is_never_overwritten(self):   # INST-6
        outside = self.tmp / "outside.md"
        for name in ("file", "link"):
            with self.subTest(what=name):
                root = self.repo(f"race-{name}", {"README.md": "# x\n"}); before = snapshot(root)
                p = root / "sdd/plan/plan.md"; real = ic.create_file
                def create(path, *a):
                    if Path(path) == p: p.write_text("theirs\n", encoding="utf-8") if name == "file" else os.symlink(outside, p)
                    return real(path, *a)
                with unittest.mock.patch.object(ic, "create_file", create), self.assertRaises(SystemExit) as e:
                    sdd_init.scaffold(root, "adopt", ADOPT, out=lambda *_: None)
                self.assertIn("sdd/plan/plan.md appeared after the report; it is not changed", str(e.exception))
                self.assertFalse(outside.exists(), "nothing is written through a link")
                for force in (False, True):   # not even --force removes a file that the setup did not write
                    self.assertIn("not in the tree before setup: sdd/plan/plan.md", self.refused_undo(root, "tree-differs", force))
                p.unlink(); ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

    @unittest.skipIf(ic.fcntl is None, "no flock on this system")
    def test_the_lock_stops_a_second_run_and_dies_with_its_process(self):   # INST-6
        root = self.repo("locked", {"README.md": "# x\n"}); self.setup_run("adopt", root, ADOPT)
        other = self.repo("locked2", {"README.md": "# x\n"}); before = snapshot(other)
        code = "import sys, time; sys.path.insert(0, sys.argv[1]); import install_contract as ic\n" \
               "with ic.setup_lock(sys.argv[2]), ic.setup_lock(sys.argv[3]): print('held', flush=True); time.sleep(600)"
        holder = subprocess.Popen([sys.executable, "-B", "-c", code, str(HERE), str(root), str(other)], stdout=subprocess.PIPE, text=True)
        try:
            self.assertEqual(holder.stdout.readline().strip(), "held")
            self.refused_undo(root, "setup-running"); self.refused_undo(root, "setup-running", force=True)
            self.check_refused("adopt", other, ADOPT, "setup-running")
            r = subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), "undo", str(root)], capture_output=True, text=True)
            self.assertEqual(r.returncode, 1); self.assertTrue(r.stderr.startswith("[setup:setup-running]"), r.stderr)
            holder.send_signal(signal.SIGSTOP)   # a suspended process keeps the lock, and the guide says so (L-8)
            self.refused_undo(root, "setup-running")
            self.assertIn("A suspended process (Ctrl-Z) keeps it", (HERE.parents[1] / "docs/guide/kit.md").read_text(encoding="utf-8"))
        finally: holder.send_signal(signal.SIGKILL); holder.wait(); holder.stdout.close()
        ic.undo(root, out=lambda *_: None)   # the killed process holds nothing, and no lock file is left
        self.assertEqual(sorted(snapshot(root)), ["README.md"]); self.assertEqual(snapshot(other), before)
        self.check_contract("adopt", other, ADOPT, "brownfield")

    def test_two_runs_that_make_the_same_new_directory(self):   # INST-6: the directory is made after the report
        root = (self.tmp / "both").resolve(); seen = []
        def out(line):   # the other run comes between the report and the first write of this one
            if str(line).startswith("setup report:") and not seen:
                seen.append(1); sdd_init.scaffold(root, "init", VALUES, out=lambda *_: None); seen.append(snapshot(root))
        with self.assertRaises(SystemExit) as e: sdd_init.scaffold(root, "init", VALUES, out=out)
        self.assertIn("[setup:not-empty]", str(e.exception)); self.assertEqual(snapshot(root), seen[1])

    def test_kit_undo_names_the_kit_of_the_root(self):   # INST-7: the command is run from another directory
        root = self.repo("with space", {"sdd/sdd.toml": "x\n"}); here = self.repo("here", {"a.txt": "a\n"})
        for r in (root, here): (r / ".sdd/kit").mkdir(parents=True)
        undo = kit.setup_report(root, "change", []).split("undo: ")[1]
        self.assertEqual(run_printed(undo, cwd=here).returncode, 0)
        self.assertFalse((root / ".sdd/kit").exists()); self.assertTrue((here / ".sdd/kit").is_dir())

    def test_the_text_on_the_lock(self):   # L-9, L-12
        root = self.repo("kitlock", {"sdd/sdd.toml": "x\n"})
        with ic.setup_lock(root), unittest.mock.patch.object(kit, "_fetch", lambda *a: (b"a", "0" * 64, [("x", False, b"x", 0o644)])):
            kit.install(root, {"package": "p/q", "version": "1.0.0", "sha256": "0" * 64, "signer": "s"}, registry=object(), report=lambda *_: None)
        half = self.repo("halftext"); self.cut("init", half, VALUES)   # second review, L-9: the sentences of each refusal
        msgs = [sdd_init.first_refusals(half, "init", "brownfield")[0][1], sdd_init.first_refusals(half, "init", "bluefield")[0][1]]
        for sentence in re.split(r"[.:]\s", ". ".join(re.sub(r"`[^`]*`|/\S+", "x", m) for m in msgs)): self.assertLessEqual(len(sentence.split()), 25, sentence)
        guide = (HERE.parents[1] / "docs/guide/kit.md").read_text(encoding="utf-8")
        undo = guide[guide.index("- `python3 <tools>/sdd_init.py undo <repo>` removes"): guide.index("- `kit.py install` writes only")]
        for sentence in re.split(r"[.:]\s", re.sub(r"`[^`]*`", "x", undo)): self.assertLessEqual(len(sentence.split()), 25, sentence)
        text = ic.__doc__.split("\n\n")[4]
        self.assertIn("`kit.py install` takes no lock", text)
        for part in (text, sdd_init.first_refusals.__doc__):
            for sentence in re.split(r"[.:]\s", part): self.assertLessEqual(len(sentence.split()), 25, sentence)

    def test_the_guide_lists_each_refusal_code(self):   # INST-10, both directions
        guide = HERE.parents[1] / "docs/guide/kit.md"
        listed = set(re.findall(r"^\s*- `\[setup:([a-z-]+)\]`:", guide.read_text(encoding="utf-8"), re.M))
        self.assertEqual(sorted(set(ic.REFUSALS) - listed), [], "each code of REFUSALS is in the guide")
        self.assertEqual(sorted(listed - set(ic.REFUSALS)), [], "each code of the guide is in REFUSALS")

    def test_tree_differs_names_the_paths(self):   # INST-11, outside git
        root = (self.tmp / "plain11").resolve(); root.mkdir()
        for n in ("a.txt", "b.txt"): (root / n).write_text(n, encoding="utf-8")
        self.setup_run("adopt", root, ADOPT)
        (root / "a.txt").write_text("other", encoding="utf-8"); (root / "b.txt").unlink()
        for i in range(12): (root / f"n{i:02}.txt").write_text("n", encoding="utf-8")
        msg = self.refused_undo(root, "tree-differs")
        self.assertIn("not in the tree before setup: n00.txt, ", msg); self.assertIn("n09.txt and 2 more; not in the tree now: b.txt; changed: a.txt", msg)

    def test_the_release_ships_the_contract(self):
        self.assertIn("install_contract.py", sdd_init.TOOLS)


if __name__ == "__main__":
    unittest.main(defaultTest=["Contract"])
