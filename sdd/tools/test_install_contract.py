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
import io, json, os, re, shlex, shutil, signal, subprocess, sys, tempfile, unittest, unittest.mock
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

    def test_undo_keeps_the_record_when_the_tree_after_removal_differs(self):
        root = self.repo("post", {"README.md": "# x\n"})
        self.setup_run("adopt", root, ADOPT)
        real = ic.tree_hash
        with unittest.mock.patch.object(ic, "tree_hash", lambda *a: real(*a) + "x"):
            with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "tree-differs-after-removal"); self.assertIn("the record stays", str(e.exception))
        self.assertTrue((root / ic.RECORD).is_file())

    def test_a_file_of_the_old_tree_ignored_after_setup_gives_tree_differs_after_removal(self):
        root = self.repo("ignored", {"README.md": "# x\n"})
        (root / "notes.txt").write_text("untracked, part of the old tree\n", encoding="utf-8")
        self.setup_run("adopt", root, ADOPT)
        (root / ".git/info/exclude").write_text("notes.txt\n", encoding="utf-8")   # the person ignores it after setup
        with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
        self.assertEqual(e.exception.code, "tree-differs-after-removal")
        self.assertIn("the setup's files are removed", str(e.exception)); self.assertNotIn("nothing is removed", str(e.exception))
        self.assertFalse((root / "sdd/sdd.toml").exists()); self.assertTrue((root / ic.RECORD).is_file())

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
                 '{"paths": ["a\\u0000b"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["."], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["./"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": [], "dirs": ["./."], "tree": null}': "bad-record",
                 '{"paths": ["vendor/lib/.git/HEAD"], "dirs": [], "tree": null}': "bad-record",
                 '{"paths": ["vendor/lib/.Git/HEAD"], "dirs": [], "tree": null}': "bad-record"}
        for text, code in cases.items():
            with self.subTest(record=text):
                (root / ic.RECORD).write_text(text + "\n", encoding="utf-8")
                with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
                self.assertEqual(e.exception.code, code)
                self.assertEqual([(root / n).exists() for n in "abc"], [True] * 3)
        self.assertTrue((root / ".git/HEAD").is_file() and (root / ".git/refs/tags").is_dir())
        self.assertTrue((root / "vendor/lib/.git/HEAD").is_file(), "a nested repository's .git stays")

    def test_a_record_without_digests_needs_force(self):
        # a setup that stopped before it wrote the digests: a listed file can be the person's own (review round 5 N4)
        root = self.repo("nodigest", {"README.md": "# x\n"})
        self.setup_run("adopt", root, ADOPT)
        rec = json.loads((root / ic.RECORD).read_text(encoding="utf-8")); rec["digests"] = {}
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
        self.assertEqual(ic.digests_of(root, ["absent.txt"]), {})
        # a FIFO the person puts there later counts as changed, also under a record with an empty digest
        (root / ".sdd").mkdir(); os.mkfifo(root / "absent.txt")
        for digests in ("{}", '{"absent.txt": ""}'):
            with self.subTest(digests=digests):
                (root / ic.RECORD).write_text('{"paths": ["absent.txt"], "dirs": [], "digests": ' + digests + ', "tree": null}\n', encoding="utf-8")
                with self.assertRaises(ic.Undone) as e: ic.undo(root, out=lambda *_: None)
                self.assertEqual(e.exception.code, "changed-since-setup"); self.assertTrue(os.path.lexists(root / "absent.txt"))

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
                self.assertIn(f"delete {root / ic.RECORD}", msg)
                r = subprocess.run(shlex.split(sdd_init.undo_command(root)), capture_output=True, text=True)   # as named
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertIn(f"tree restored: {tree}", r.stdout)
                self.assertEqual(snapshot(root), before)
                self.check_contract(mode, root, values, "brownfield" if files else "greenfield")

    def test_a_killed_setup_has_a_way_forward_too(self):   # INST-1: no digest is in the record
        root = self.repo("killed", {"README.md": "# x\n"}); before = snapshot(root)
        real = ic.write_record
        def first_only(r, rep, dirs, digests=None, now=None):
            if digests is None: return real(r, rep, dirs, digests, now)
        with unittest.mock.patch.object(ic, "write_record", first_only): self.cut("adopt", root, ADOPT)
        self.check_refused("adopt", root, ADOPT, "record-exists")
        self.assertIn("a listed file can be yours: look at each one first", self.refused_undo(root, "changed-since-setup"))
        ic.undo(root, force=True, out=lambda *_: None)
        self.assertEqual(snapshot(root), before)
        # the other way: the person removed the files by hand, so only the record is there
        self.cut("adopt", root, ADOPT); git(root, "clean", "-fdq", "-e", ".sdd")
        self.check_refused("adopt", root, ADOPT, "record-exists")
        ic.undo(root, out=lambda *_: None); self.assertEqual(snapshot(root), before)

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
        (svc / ic.RECORD).write_text(text, encoding="utf-8")
        (svc / "app.py").write_text("print(1)\n", encoding="utf-8")
        self.assertEqual(ic.undo(svc, out=lambda *_: None), tree); self.assertEqual(snapshot(svc), before)

    def test_a_record_of_a_later_kit_is_refused(self):
        root = self.repo("later"); (root / ".sdd").mkdir()
        for text in ('{"version": 3, "paths": [], "dirs": [], "tree": null}', '{"version": "2", "paths": [], "dirs": [], "tree": null}',
                     '{"version": 2, "paths": [], "dirs": [], "files": ["a"], "file_hashes": [], "tree": null}',
                     '{"version": 2, "paths": [], "dirs": [], "files": ["a"], "file_hashes": [1], "tree": null}'):
            with self.subTest(record=text):
                (root / ic.RECORD).write_text(text, encoding="utf-8"); self.refused_undo(root, "bad-record")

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
        step = str(e.exception).split("remaining step is: ")[1].splitlines()[0]
        self.assertEqual(subprocess.run(step, shell=True, capture_output=True).returncode, 0)
        self.assertIn("README.md", self.refused_undo(root, "changed-since-setup"))
        undo = str(e.exception).split("needs --force: ")[1]
        self.assertEqual(subprocess.run(shlex.split(undo), capture_output=True).returncode, 0)
        self.assertEqual(snapshot(root), before)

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
        self.assertEqual(subprocess.run(undo, shell=True, cwd=here).returncode, 0)
        self.assertFalse((root / ".sdd/kit").exists()); self.assertTrue((here / ".sdd/kit").is_dir())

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
