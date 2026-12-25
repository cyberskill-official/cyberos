"""Tests for kit_release.py and the installed form of the kit end to end (DEC-105, DEC-107, DEC-108): the archive is
reproducible and holds only the kit; a release is verified before it is pushed and never replaced; and a release
pushed to a fake registry installs into a project, whose installed sdd_init.py scaffolds a new project that pins the
same release, commits no tools and passes its records check with the installed tools.

  python3 -m unittest sdd/tools/test_kit_release.py
"""
import hashlib, io, json, os, re, shutil, subprocess, sys, tarfile, tempfile, unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import kit, kit_release, sdd_config
from test_kit_install import Fake, keygen, sign, SSH_KEYGEN, TOKEN, REPO

GIT_ENV = {**os.environ, "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1", "GIT_AUTHOR_NAME": "Kit Tester",
           "GIT_AUTHOR_EMAIL": "kit@example.invalid", "GIT_COMMITTER_NAME": "Kit Tester", "GIT_COMMITTER_EMAIL": "kit@example.invalid"}


def names(archive):
    with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as t: return [m.name for m in t.getmembers()]


class Tracked(unittest.TestCase):
    """tracked() reads the files of a release from git in one process, with the bytes that one process for each file gives."""
    def setUp(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup); self.root = Path(d.name)
        self.git("init", "-q")
        for name, data in (("a/empty", b""), ("a/no-end", b"no line end"), ("a/lines", b"\n\nx blob 3\n\n"), ("a/bytes", bytes(range(256)) * 40),
                           ("a/tool.sh", b"#!/bin/sh\n"), ("a/a name", b"space"), ("a/chữ", "chữ".encode()), ("a/gone", b"old"), ("b/other", b"other")):
            p = self.root / name; p.parent.mkdir(exist_ok=True); p.write_bytes(data)
        (self.root / "a/tool.sh").chmod(0o755); self.commit()
        patch = mock.patch.object(kit_release, "ROOT", self.root); patch.start(); self.addCleanup(patch.stop)

    def git(self, *a, **k): return subprocess.run(["git", "-C", str(self.root), *a], capture_output=True, check=True, env=GIT_ENV, **k).stdout
    def commit(self): self.git("add", "-A"); self.git("-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false", "commit", "-q", "-m", "x")

    def one_by_one(self, paths, rev="HEAD"):
        out = {}
        for e in filter(None, self.git("ls-tree", "-r", "-z", rev, "--", *paths).split(b"\0")):
            meta, path = e.split(b"\t", 1); mode, _, obj = meta.split()
            out[path.decode()] = (self.git("cat-file", "blob", obj.decode()), mode == b"100755")
        return out

    def test_the_same_bytes_from_two_processes(self):
        run, calls = subprocess.run, []
        with mock.patch.object(kit_release.subprocess, "run", side_effect=lambda *a, **k: calls.append(a) or run(*a, **k)):
            got = kit_release.tracked(["a"])
        self.assertEqual(len(calls), 2)
        self.assertEqual(got, self.one_by_one(["a"])); self.assertEqual(list(got), list(self.one_by_one(["a"])))
        self.assertEqual(len(got), 8); self.assertTrue(got["a/tool.sh"][1]); self.assertFalse(got["a/lines"][1])
        # an edit that is not committed and a file that git does not track do not reach the result
        (self.root / "a/lines").write_bytes(b"edited"); (self.root / "a/new").write_bytes(b"new")
        self.assertEqual(kit_release.tracked(["a"]), got)

    def test_a_deleted_file_and_a_path_with_no_file(self):
        (self.root / "a/gone").unlink(); self.commit()
        self.assertNotIn("a/gone", kit_release.tracked(["a"])); self.assertEqual(kit_release.tracked(["a"], "HEAD~1")["a/gone"], (b"old", False))
        self.assertEqual(kit_release.tracked(["none"]), {})

    def test_a_link_is_refused(self):
        (self.root / "a/link").symlink_to("lines"); self.commit()
        with self.assertRaisesRegex(SystemExit, r"^a/link: not a regular file in git \(mode 120000\); a release holds regular files only$"): kit_release.tracked(["a"])

    def test_an_object_that_git_does_not_have_is_an_error(self):
        obj = self.git("rev-parse", "HEAD:a/lines").decode().strip(); (self.root / ".git/objects" / obj[:2] / obj[2:]).unlink()
        with self.assertRaises(subprocess.CalledProcessError) as e: kit_release.tracked(["a"])
        self.assertIn(b"a/lines: git cannot read", e.exception.stderr)

    def test_a_replaced_object_never_swaps_in_other_content(self):
        a, b = (self.git("rev-parse", f"HEAD:{n}").decode().strip() for n in ("a/lines", "a/no-end")); self.git("replace", a, b)
        self.assertEqual(kit_release.tracked(["a/lines"])["a/lines"][0], b"\n\nx blob 3\n\n")


@unittest.skipUnless(SSH_KEYGEN, "ssh-keygen is needed to sign test releases")
class Release(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.keys = tempfile.mkdtemp()
        cls.key, cls.pub = keygen(cls.keys, "release")
        cls.archive = kit_release.build_archive(cls.pub, "0.1.0")
        cls.sig = sign(cls.keys, cls.key, cls.archive)

    @classmethod
    def tearDownClass(cls): shutil.rmtree(cls.keys)

    def setUp(self):
        self.fake = Fake()
        self.reg = kit.Registry("ghcr.io/" + REPO, TOKEN, base_url=self.fake.url)
        self.tmp = Path(tempfile.mkdtemp())

    def tearDown(self):
        self.fake.close(); shutil.rmtree(self.tmp)
        self.assertEqual(self.fake.cdn_auth_seen, [], "an Authorization header followed a redirect")

    def test_the_archive_is_reproducible_and_holds_only_the_kit(self):
        self.assertEqual(kit_release.build_archive(self.pub, "0.1.0"), self.archive)
        got = names(self.archive)
        self.assertEqual(got, sorted(got))
        for need in ("sdd/tools/status.py", "sdd/tools/kit.py", "sdd/tools/sdd_init.py", "sdd/tools/kit-signer.pub", "sdd/tools/kit-version",
                     "sdd/tools/templates/sdd-gate.yml", "sdd/tools/templates/kit-update.yml",
                     ".github/workflows/review-evidence.yml", "docs/guide/kit.md"):
            self.assertIn(need, got)
        # kit-docs-audit 9: no test module; they scaffold from and compare against the kit's repository
        self.assertEqual([n for n in got if n.rsplit("/", 1)[-1].startswith("test_")], [])
        for n in got:   # never the kit repository's records, plans, specification or implementation (DEC-103)
            self.assertFalse(n.startswith(("sdd/records", "sdd/specs", "sdd/plan", "sdd/tasks", "app/", "/")) or ".." in n
                             or "__pycache__" in n or n.endswith("kit_release.py"), n)
        with tarfile.open(fileobj=io.BytesIO(self.archive), mode="r:gz") as t:
            self.assertEqual(t.extractfile("sdd/tools/kit-signer.pub").read().decode().strip(), self.pub)
            self.assertEqual(t.extractfile("sdd/tools/kit-version").read(), b"0.1.0\n")
            self.assertTrue(all(m.isfile() and m.mtime == 0 and m.uid == 0 for m in t.getmembers()))

    def test_each_text_of_the_kit_gives_the_name_spec_driven_delivery(self):   # DEC-331; kit-name-delivery
        def wrong(files): return [(n, m.group(0)) for n, data, _ in files
                                  for m in re.finditer(r"spec(?:ification)?[-_\s]*driven[-_\s]+\w+", data.decode("utf-8"), re.I)
                                  if m.group(0) != "Spec-Driven Delivery"]   # the rule of app/tests/name_scan.test.ts
        files = kit_release.members(self.pub, "0.1.0")
        self.assertEqual(wrong(files), [])
        named = [n for n, data, _ in files if b"Spec-Driven Delivery" in data]
        self.assertEqual([n for n in named if "/templates/" in n], ["sdd/tools/templates/AGENTS.md", "sdd/tools/templates/README.md"])
        for old in ("Spec-Driven Development", "spec driven\ndevelopment", "Specification-driven development", "Spec-driven delivery", "spec driven delivery"):
            self.assertEqual(wrong([("seeded.md", old.encode(), False)]), [("seeded.md", old)])

    def test_a_release_carries_the_configuration_of_the_notes_that_the_build_gets(self):   # T-NOTE01-03; REQ-NOTE-02, DEC-589
        member = "sdd/tools/note-release.json"
        self.assertNotIn(member, names(self.archive), "without --note-config the kit names no origin and no address")
        given = self.tmp / "notes.json"; given.write_text('{"address": "notes@example.com",\n "origins": {}}', encoding="utf-8")
        archive = kit_release.build_archive(self.pub, "0.1.0", None, kit_release.note_config(given))
        self.assertEqual(sorted(set(names(archive)) - set(names(self.archive))), [member])
        with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as t: self.assertEqual(json.loads(t.extractfile(member).read()), {"address": "notes@example.com"})
        # an installed kit: the send gives the export file and names the address of the release
        kit_release.publish(self.reg, "0.1.0", archive, sign(self.keys, self.key, archive), self.pub); self.fake.tags.append("0.1.0")
        a = self.tmp / "a"; a.mkdir()
        kit.install(a, {"package": "ghcr.io/" + REPO, "version": "0.1.0", "sha256": hashlib.sha256(archive).hexdigest(), "signer": self.pub}, registry=self.reg)
        r = subprocess.run([sys.executable, "-B", "-c", "import sys; sys.path.insert(0, sys.argv[1]); import sdd_note; print(sdd_note.release_config())", str(a / ".sdd/kit/sdd/tools")], capture_output=True, text=True)
        self.assertEqual(r.stdout.strip(), "{'origins': {}, 'address': 'notes@example.com'}", r.stderr)
        # a value that is not correct and a file in this repository are refused, and no refusal shows the value
        for raw in ('{"address": "notes at example.com"}', "{", '{"mail": "notes@example.com"}'):
            given.write_text(raw, encoding="utf-8")
            with self.subTest(raw), self.assertRaises(SystemExit) as c: kit_release.note_config(given)
            self.assertIn("--note-config", str(c.exception)); self.assertNotIn("example.com", str(c.exception))
        for bad, said in ((self.tmp / "none.json", "cannot be read"), (HERE / "kit-version", "in the repository")):
            with self.subTest(said), self.assertRaises(SystemExit) as c: kit_release.note_config(bad)
            self.assertIn(said, str(c.exception))

    def test_only_committed_files_reach_a_release(self):   # review 6066329394, nit c
        stray = HERE / "templates" / "untracked-probe.txt"
        try:
            stray.write_text("not committed\n")
            self.assertNotIn("sdd/tools/templates/untracked-probe.txt", names(kit_release.build_archive(self.pub, "0.1.0")))
        finally:
            stray.unlink()

    def test_the_signer_key_must_be_committed_and_replace_refs_are_ignored(self):   # review 6078274992, nit-c-R
        # REC-AUDIT-004 F-073: the key is committed here, so the refusal is tested in a clone whose last commit removes
        # it from git while the file stays in the working tree; the clone runs this tree's copy of the release tool
        clone = self.tmp / "clone"
        subprocess.run(["git", "clone", "-q", str(REPO_ROOT), str(clone)], env=GIT_ENV, check=True, capture_output=True)
        for name in ("kit_release.py", "kit.py", "sdd_init.py", "sdd_docs.py", "sdd_config.py", "release_names.py", "release_notes.py", "records_grammar.py"): shutil.copy2(HERE / name, clone / "sdd/tools" / name)
        key = clone / "sdd/tools/kit-signer.pub"
        if key.exists():
            subprocess.run(["git", "-C", str(clone), "rm", "-q", "--cached", "sdd/tools/kit-signer.pub"], env=GIT_ENV, check=True)
            subprocess.run(["git", "-C", str(clone), "commit", "-q", "-m", "fixture: the signer key leaves git"], env=GIT_ENV, check=True)
        key.write_text(self.pub + "\n")   # present in the working tree, not in git
        # the clone declares the next kit build in the build's month (T-VER01-02); no kit release in this form is published yet. The
        # clone's tool runs in its own process with its own clock: its now() is fixed, so a run at a month's end cannot read one
        # month here and the next there (ver01-review-lows N-4)
        tool = clone / "sdd/tools/kit_release.py"; text = tool.read_text(); clock = "    return datetime.now(timezone.utc)\n"
        self.assertEqual(text.count(clock), 1, "kit_release.now() changed: fix its replacement here")
        tool.write_text(text.replace(clock, "    return datetime(2027, 2, 1, 2, tzinfo=timezone.utc)\n"))
        version = "2027.2.1"
        (clone / "sdd/tools/kit-version").write_text(version + "\n")
        subprocess.run(["git", "-C", str(clone), "commit", "-q", "-am", "fixture: the next kit build"], env=GIT_ENV, check=True)
        (self.tmp / "published").write_text("kit-v0.2.0\n"); (self.tmp / "message").write_text("Operator action: none.\n")
        build = [sys.executable, str(clone / "sdd/tools/kit_release.py"), "build", "--version", version, "--out", str(self.tmp / "out"),
                 "--published", str(self.tmp / "published"), "--tag-message", str(self.tmp / "message"), "--notes-from", "HEAD~1"]   # the version the tree declares (F-129)
        r = subprocess.run(build, cwd=clone, env=GIT_ENV, capture_output=True, text=True, timeout=120)
        self.assertNotEqual(r.returncode, 0, r.stdout + r.stderr); self.assertIn("not committed", r.stdout + r.stderr)
        self.assertFalse((self.tmp / "out").exists() and any((self.tmp / "out").iterdir()))
        # the control: committed again, the same build succeeds, so the refusal above is the key's absence from git
        subprocess.run(["git", "-C", str(clone), "add", "sdd/tools/kit-signer.pub"], env=GIT_ENV, check=True)
        subprocess.run(["git", "-C", str(clone), "commit", "-q", "-m", "fixture: the signer key is committed"], env=GIT_ENV, check=True)
        r = subprocess.run(build, cwd=clone, env=GIT_ENV, capture_output=True, text=True, timeout=120)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn('"--no-replace-objects"', (HERE / "kit_release.py").read_text())

    def test_the_tree_declares_the_release_it_builds(self):   # audit4-F129: 0.2.0 is the release that accepts '.' (DEC-115, DEC-123; MINOR: PRG-808)
        self.assertEqual(kit_release.declared_version(), "0.2.0")   # sdd/tools/kit-version, as committed
        with self.assertRaisesRegex(SystemExit, r"--version 0\.1\.2 is not the version this tree declares \(sdd/tools/kit-version: 0\.2\.0\)"):
            kit_release.main(["build", "--version", "0.1.2", "--out", str(self.tmp), "--published", "x", "--tag-message", "x", "--notes-from", "HEAD"])
        self.assertEqual(list(self.tmp.iterdir()), [])

    def test_a_kit_release_is_named_by_its_build_month_and_the_next_build(self):   # T-VER01-02; plan §6 VER-01, 79
        pub = self.tmp / "published"; pub.write_text("kit-v0.2.0\nkit-v2027.1.1\nsdd-v2027.1.2\n")
        real = kit_release.now
        kit_release.now = lambda: datetime(2027, 2, 1, 2, tzinfo=timezone.utc)
        try:
            kit_release.name_refusal("2027.2.2", str(pub))   # the next kit build in the build's month
            for version, why in (("2027.1.2", "the build's month in UTC, 2027.2"),   # a kit-version committed in January
                                 ("2027.2.3", "BUILD must be 2"), ("2027.02.2", "is not YEAR.MONTH.BUILD"),
                                 ("2027.2.2-candidate.1", "builds no candidates"), ("0.3.0", "old X.Y.Z form")):
                with self.subTest(version=version), self.assertRaisesRegex(SystemExit, re.escape(why)):
                    kit_release.name_refusal(version, str(pub))
            # ver01-review-lows N-1: --at, the clock the workflow read once for the name check, replaces now()
            kit_release.name_refusal("2027.1.2", str(pub), "2027-01-31T23:59:59Z")
            with self.assertRaisesRegex(SystemExit, re.escape("[release:wrong_month]")):
                kit_release.name_refusal("2027.2.2", str(pub), "2027-01-31T23:59:59Z")
            for bad in ("2027-02-01T02:00:00", "not a time"):
                with self.subTest(at=bad), self.assertRaisesRegex(SystemExit, re.escape("[release:bad_at]")):
                    kit_release.name_refusal("2027.2.2", str(pub), bad)
        finally: kit_release.now = real

    def test_the_kit_release_carries_notes_beginning_with_the_operator_action_line(self):   # T-VER01-02, -03; plan §6 VER-02
        msg = self.tmp / "message"; msg.write_text("Operator action: after upgrading, run kit.py install again.\n\nWhy.\n")
        notes = kit_release.kit_notes("HEAD~1", "2027.1.1", str(msg))
        self.assertTrue(notes.startswith(b"Operator action: after upgrading, run kit.py install again.\n\n# Release note"), notes[:120])
        archive = kit_release.build_archive(self.pub, "2027.1.1", notes)
        with tarfile.open(fileobj=io.BytesIO(archive), mode="r:gz") as t:
            self.assertEqual(t.extractfile("release-notes.md").read(), notes)
        self.assertEqual(kit_release.build_archive(self.pub, "2027.1.1", notes), archive)   # still reproducible
        for bad in ("Release 2027.1.1\n", "Operator action:\n"):
            msg.write_text(bad)
            with self.subTest(bad=bad), self.assertRaisesRegex(SystemExit, "--tag-message"): kit_release.kit_notes("HEAD~1", "2027.1.1", str(msg))

    def test_the_first_release_creates_the_package(self):   # run 38022388249: tags/list is 404 before the first push
        self.fake.missing = True
        kit_release.publish(self.reg, "0.1.0", self.archive, self.sig, self.pub)
        self.assertIn("0.1.0", self.fake.manifests)
        self.fake.manifests.clear()   # missing again: install and update still refuse a package that does not exist
        with self.assertRaisesRegex(kit.KitError, "HTTP 404"):
            kit.Registry("ghcr.io/" + REPO, TOKEN, base_url=self.fake.url).list_tags()

    def test_a_release_is_verified_before_the_push_and_never_replaced(self):
        other, other_pub = keygen(self.tmp, "other")
        with self.assertRaises(kit.KitError):   # signed by another key than the pinned signer
            kit_release.publish(self.reg, "0.1.0", self.archive, sign(self.tmp, other, self.archive), self.pub)
        self.assertEqual(self.fake.manifests, {})
        kit_release.publish(self.reg, "0.1.0", self.archive, self.sig, self.pub, "abc")
        self.assertIn("0.1.0", self.fake.manifests)
        self.fake.tags.append("0.1.0")
        with self.assertRaisesRegex(kit.KitError, "already published"):
            kit_release.publish(self.reg, "0.1.0", self.archive, self.sig, self.pub)

    def test_a_version_the_registry_holds_is_refused_even_when_its_tag_list_omits_it(self):   # audit4-F127
        # a tag list can lag, be cut short or be paginated badly; the manifest under the tag is asked for directly
        kit_release.publish(self.reg, "0.1.0", self.archive, self.sig, self.pub)
        self.assertEqual(self.fake.tags, [])   # the stub's tag list does not show it
        first = self.fake.manifests["0.1.0"]
        with self.assertRaisesRegex(kit.KitError, "0.1.0 is already published"):
            kit_release.publish(self.reg, "0.1.0", self.archive, self.sig, self.pub, "another revision")
        self.assertEqual(self.fake.manifests["0.1.0"], first)   # never replaced
        self.assertTrue(self.reg.has_manifest("0.1.0")); self.assertFalse(self.reg.has_manifest("0.9.9"))

    def test_an_installed_release_scaffolds_a_project_that_installs_it(self):
        kit_release.publish(self.reg, "0.1.0", self.archive, self.sig, self.pub)
        self.fake.tags.append("0.1.0")
        digest = hashlib.sha256(self.archive).hexdigest()
        pin = {"package": "ghcr.io/" + REPO, "version": "0.1.0", "sha256": digest, "signer": self.pub}
        a = self.tmp / "a"; a.mkdir()
        kit.install(a, pin, registry=self.reg)
        installed = a / ".sdd/kit/sdd/tools"
        b = self.tmp / "b"
        r = subprocess.run([sys.executable, "-B", str(installed / "sdd_init.py"), "init", str(b), "--no-input",
                            "--name", "Pilot", "--owner", "Owner One", "--approver", "Owner One", "--evidence-reviewer",
                            "Reviewer Two", "--god", "none", "--approvers", "any", "--exempt-authors", "none",
                            "--branch", "main", "--impl-dir", "none", "--migrations", "none"],
                           capture_output=True, text=True, env={k: v for k, v in GIT_ENV.items() if k != "SDD_ROOT"})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        # kit-docs-audit 10: --help names the path of the copy that runs
        for name in ("sdd_init.py", "sdd_view.py", "archive_evidence.py"):
            h = subprocess.run([sys.executable, "-B", str(installed / name), "--help"], capture_output=True, text=True).stdout
            self.assertTrue(h.startswith(f"usage: python3 .sdd/kit/sdd/tools/{name}"), h[:200])
        h = subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), "--help"], capture_output=True, text=True).stdout
        self.assertTrue(h.startswith("usage: python3 sdd/tools/sdd_init.py"), h[:200])
        # kit-docs-audit 4: the closing line installs the kit before the records check and names both required checks
        nxt = r.stdout.strip().splitlines()[-1]
        # b is no git repository yet: the line starts with creating it (review 6095984543, L-1)
        self.assertTrue(nxt.startswith("next: git init -b main; python3 sdd/kit.py install "), nxt)
        self.assertLess(nxt.index("sdd/kit.py install"), nxt.index("python3 .sdd/kit/sdd/tools/status.py --check"))
        self.assertIn("both `gate` and `review-evidence` required checks", nxt)
        # kit-docs-audit 3: adopting a repository with its own .gitignore says to add .sdd/ to it
        c = self.tmp / "c"; c.mkdir(); (c / ".gitignore").write_text("node_modules/\n")
        r = subprocess.run([sys.executable, "-B", str(installed / "sdd_init.py"), "adopt", str(c), "--no-input",
                            "--name", "Adopted", "--owner", "Owner One", "--approver", "Owner One", "--evidence-reviewer",
                            "Reviewer Two", "--god", "none", "--approvers", "any", "--exempt-authors", "none",
                            "--branch", "main", "--impl-dir", "none", "--migrations", "none", "--legacy-tip", "none"],
                           capture_output=True, text=True, env={k: v for k, v in GIT_ENV.items() if k != "SDD_ROOT"})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("kept your .gitignore; the kit's version was not written (add .sdd/ to it before you commit, or "
                      "`git add -A` stages the installed kit; also .sdd-view/, __pycache__/ and *.pyc)", r.stdout)
        self.assertEqual((c / ".gitignore").read_text(), "node_modules/\n")
        # the release packs kit.py as committed (nit c), so compare with git's copy, not the working tree's
        self.assertEqual((b / "sdd/kit.py").read_bytes(), kit_release.tracked(["sdd/tools/kit.py"])["sdd/tools/kit.py"][0])
        self.assertFalse((b / "sdd/tools").exists(), "an installed project commits no tools")
        self.assertEqual(kit.read_pin(b / "sdd/sdd.toml"), pin)
        gate = (b / ".github/workflows/sdd-gate.yml").read_text()
        self.assertIn('git show "$BASE:sdd/kit.py"', gate)   # the base branch's pin and installer on a pull request
        self.assertIn("packages: read", gate)
        self.assertIn("python3 .sdd/kit/sdd/tools/status.py --check", gate)
        self.assertNotIn("Tool tests", gate)
        # the kit's state is read by the installed tools, so the install runs first (review round 1, L4)
        self.assertLess(gate.index("- name: Install the pinned SDD kit"), gate.index("- name: Kit state"))
        self.assertLess(gate.index("- name: Kit state"), gate.index("status.py --check"))
        # a pull request into another branch, retargeted later, keeps no green check (review 6066329394, M1)
        self.assertIn("branches: [main]\n    types: [opened, synchronize, reopened, edited]", gate)
        self.assertIn('test "$BASE_REF" = "main"', gate)
        self.assertNotIn("@@", gate)
        rev = (b / ".github/workflows/review-evidence.yml").read_text()
        self.assertIn("/sdd/kit.py", rev); self.assertIn("python3 .sdd/kit/sdd/tools/review_evidence.py", rev)
        # kit-docs-audit 5: the adopting pull request (no sdd/kit.py on its base) installs its own pin, after the base
        # checkout and before the install; every later one the base's
        self.assertLess(rev.index("ref: ${{ github.event.pull_request.base.ref }}"), rev.index('git show "$HEAD:sdd/kit.py"'))
        install = rev.index('python3 -I "$src/sdd/kit.py" install --root . --config "$src/sdd/sdd.toml"')
        self.assertLess(rev.index('git show "$HEAD:sdd/kit.py"'), install)
        # the base commit's installer and pin, copied with git show, never the checked-out files (review round 3, M1)
        self.assertLess(rev.index('git show "HEAD:sdd/kit.py" > "$src/sdd/kit.py"'), install)
        self.assertLess(rev.index('git show "HEAD:sdd/sdd.toml" > "$src/sdd/sdd.toml"'), install)
        self.assertNotIn("python3 -I sdd/kit.py install", rev)
        self.assertIn("::notice::the base branch has no sdd/kit.py", rev)
        for wf in (gate, rev):   # accurate headers, and no ids that only mean something in the kit's repository
            self.assertIn("both `gate` and `review-evidence`", wf)
            self.assertIn("SDD_KIT_TOKEN", wf.split("\nname:")[0])
            self.assertNotRegex(wf, r"DEC-\d|PRG-\d|review \d{6}|revision v\d")
        self.assertIn("the records check, the generated-docs check and the read-only view", gate)
        self.assertNotIn("reads secrets", gate); self.assertNotIn("tool tests.", gate.split("\nname:")[0])
        self.assertIn("branches: [main]", rev); self.assertIn("edited]", rev); self.assertIn('test "$BASE_REF" = "main"', rev)
        self.assertNotIn("@@", rev)
        upd = (b / ".github/workflows/kit-update.yml").read_text()
        self.assertIn("sdd-kit/$v", upd); self.assertNotIn("@@", upd)
        self.assertNotRegex(upd, r"DEC-\d|PRG-\d|review \d{6}|revision v\d")
        check, propose = upd.split("\n  propose:\n")   # review 6066329394 L3: no job holds both token and write access
        self.assertIn("permissions: {}", check)
        self.assertIn("      packages: read", check); self.assertNotIn("write", check.split("\n  check:\n")[1])
        self.assertIn("      contents: write", propose); self.assertNotIn("packages", propose)
        self.assertNotIn("SDD_KIT_TOKEN", propose); self.assertNotIn("kit.py update", propose)
        self.assertIn(".sdd/", (b / ".gitignore").read_text().splitlines())
        self.assertIn("python3 .sdd/kit/sdd/tools/status.py", (b / "AGENTS.md").read_text())
        # kit-docs-audit 8: before the install, the records check warns that the pinned kit is not installed
        env = {k: v for k, v in GIT_ENV.items() if k not in ("SDD_ROOT", "GITHUB_ACTIONS")}   # a local run, also in the gate (L-3)
        r = subprocess.run([sys.executable, "-B", str(HERE / "status.py"), "--check"], cwd=self.tmp, capture_output=True, text=True,
                           env={**env, "SDD_ROOT": str(b)})
        self.assertIn(f"WARNING: the installed kit (.sdd/kit) is missing, the pin is 0.1.0 (sha256 {digest[:12]}, ghcr.io/{REPO}):"
                      " run python3 sdd/kit.py install", r.stdout)
        # kit-docs-audit 2: the vendored copy pointed at the project agrees with the project's generated block
        self.assertIn("0 failure(s), 1 warning(s)", r.stdout)
        # the new project installs its pin and passes its records check with the installed tools
        kit.install(b, kit.read_pin(b / "sdd/sdd.toml"), registry=self.reg)
        for cmd in (["init", "-q", "-b", "main"], ["add", "-A"], ["commit", "-q", "-m", "sdd: kit"]):
            subprocess.run(["git", *cmd], cwd=b, check=True, env=GIT_ENV, capture_output=True)
        self.assertEqual(subprocess.run(["git", "status", "--porcelain", "--ignored", ".sdd"], cwd=b, env=GIT_ENV,
                                        capture_output=True, text=True).stdout.strip(), "!! .sdd/")
        for tool in (["status.py", "--check"], ["sdd_docs.py", "--check"], ["sdd_init.py", "verify"]):
            r = subprocess.run([sys.executable, "-B", str(b / ".sdd/kit/sdd/tools" / tool[0]), *tool[1:]], cwd=self.tmp,
                               capture_output=True, text=True, env=env)
            self.assertEqual(r.returncode, 0, f"{tool}: {r.stdout[-2000:]}{r.stderr}")
            self.assertNotIn("the installed kit (.sdd/kit)", r.stdout)
        # kit-docs-audit 8: an install of another release than the pin is a warning, not a failure
        rec = b / ".sdd/kit/.installed"
        rec.write_text(rec.read_text().replace('"version": "0.1.0"', '"version": "0.0.9"'))
        r = subprocess.run([sys.executable, "-B", str(b / ".sdd/kit/sdd/tools/status.py"), "--check"], cwd=self.tmp,
                           capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 0, r.stdout[-2000:])
        self.assertIn(f"WARNING: the installed kit (.sdd/kit) is 0.0.9 (sha256 {digest[:12]}, ghcr.io/{REPO}), the pin is 0.1.0", r.stdout)
        rec.write_text(rec.read_text().replace('"version": "0.0.9"', '"version": "0.1.0"'))
        # kit-docs-audit 2: every command the generated block and the messages name is where the tools are
        for doc in ("README.md", "AGENTS.md"):
            text = (b / doc).read_text()
            self.assertIn("written by .sdd/kit/sdd/tools/sdd_docs.py --write", text)
            self.assertIn("- Live view: `python3 .sdd/kit/sdd/tools/status.py`", text)
            self.assertNotIn("python3 sdd/tools/", text)
        readme = (b / "README.md").read_text()
        (b / "README.md").write_text(readme.replace("- Gate 1 verdicts: none.", "- Gate 1 verdicts: STALE."))
        toml = (b / "sdd/sdd.toml").read_text()
        (b / "sdd/sdd.toml").write_text(re.sub(r'(?m)^owner = .*\n', "", toml, count=1))
        with open(b / "sdd/records/progress.md", "a") as f:
            f.write(f"| PRG-003 | 2099-01-01 10:00 +0700 | fixture | in progress | Owner One | report-sha256:{'a' * 64} |\n")
        r = subprocess.run([sys.executable, "-B", str(b / ".sdd/kit/sdd/tools/status.py"), "--check"], cwd=self.tmp,
                           capture_output=True, text=True, env=env)
        self.assertEqual(r.returncode, 1, r.stdout[-3000:])
        for said in ("store it with python3 .sdd/kit/sdd/tools/archive_evidence.py",
                     "stale — run python3 .sdd/kit/sdd/tools/sdd_docs.py --write",
                     "missing project.owner — a project value with no default; set it (python3 .sdd/kit/sdd/tools/sdd_init.py configure)"):
            self.assertIn(said, r.stdout)
        self.assertNotIn("sdd/tools/", r.stdout.replace(".sdd/kit/sdd/tools/", "").replace("sdd/tools/**", ""))

    def test_only_the_release_job_holds_the_signing_key_through_its_environment(self):
        wf = HERE.parents[1] / ".github/workflows"
        flows = sorted([*wf.glob("*.yml"), *wf.glob("*.yaml")])
        users = [p.name for p in flows if "SDD_KIT_SIGNING_KEY" in p.read_text()]
        self.assertEqual(users, ["kit-release.yml"])
        # an environment secret reaches any job naming the environment, through toJSON(secrets) too (6074616562, nit a)
        env_users = [p.name for p in flows if "environment: kit-release" in p.read_text()]
        self.assertEqual(env_users, ["kit-release.yml"])
        rel = (wf / "kit-release.yml").read_text()
        self.assertIn("    environment: kit-release", rel)   # review 6066329394 H1: never a repository secret
        self.assertIn('tags: ["kit-v*"]', rel)
        rev = (wf / "review-evidence.yml").read_text()   # M1, mirrored in the kit's own approval check
        self.assertIn("branches: [impl/first-wave, main]", rev); self.assertIn("edited]", rev)
        self.assertIn('case "$BASE_REF" in impl/first-wave|main) ;;', rev); self.assertIn('test "$BASE_REF" = "$DEFAULT_BRANCH"', rev)

    def test_the_working_branch_checks_run_with_each_name(self):   # DEC-453, step 2: T-MERGE01-12 (review 6074616562, M3)
        """The review-evidence base check and the first-parent checks of kit-release.yml and sdd-release.yml run from
        their run: blocks in a fixture repository. Each name of the working branch passes as the default branch, also
        when only its own ref exists. The release checks run no code of the repository: they read the names as data from
        the sdd.toml of the tagged commit, after the first-parent check (review H-new-1). Another default branch,
        no default branch, a base that is not the default branch, no ref of the default branch, a commit that is not on
        that branch, or a tagged commit whose sdd.toml does not list the default branch fails."""
        wf = HERE.parents[1] / ".github/workflows"
        def block(path, name):
            lines = (wf / path).read_text(encoding="utf-8").splitlines()
            at = lines.index(f"      - name: {name}")
            run = next(i for i in range(at, len(lines)) if lines[i].strip().startswith("run:"))
            first = lines[run].split("run:", 1)[1].strip()
            if first != "|": return first + "\n"
            ind = len(lines[run]) - len(lines[run].lstrip()); body = []
            for line in lines[run + 1:]:
                if line.strip() and len(line) - len(line.lstrip()) <= ind: break
                body.append(line)
            pad = min(len(x) - len(x.lstrip()) for x in body if x.strip())
            return "\n".join(x[pad:] for x in body) + "\n"
        base = block("review-evidence.yml", "The base is the working branch (a pull request against another branch, retargeted later, keeps no green check)")
        for ref, default, code in (("impl/first-wave", "impl/first-wave", 0), ("main", "main", 0), ("main", "impl/first-wave", 1),
                                   ("impl/first-wave", "main", 1), ("other", "other", 1), ("main", "", 1), ("", "", 1)):
            r = subprocess.run(["bash", "-c", base], env={"PATH": os.environ["PATH"], "BASE_REF": ref, "DEFAULT_BRANCH": default},
                               capture_output=True, text=True)
            self.assertEqual(r.returncode, code, (ref, default, r.stdout, r.stderr))
        with tempfile.TemporaryDirectory() as d:
            g = lambda *a: subprocess.run(["git", "-C", d, *a], capture_output=True, text=True, check=True, env=GIT_ENV).stdout.strip()
            (Path(d) / "sdd").mkdir()
            toml = (HERE.parent / "sdd.toml").read_text(encoding="utf-8")
            self.assertRegex(toml, r'(?m)^branch = "impl/first-wave"'); self.assertRegex(toml, r'(?m)^branch_aliases = \["main"\]')
            one = re.sub(r"(?m)^branch_aliases\s*=.*\n", "", toml)
            (Path(d) / "sdd/sdd.toml").write_text(toml, encoding="utf-8")
            g("init", "-q"); g("add", "-A"); g("commit", "-q", "-m", "one"); first = g("rev-parse", "HEAD")
            g("tag", "kit-v0.0.1", first); g("tag", "sdd-v0.0.1", first)
            g("commit", "-q", "--allow-empty", "-m", "two"); two = g("rev-parse", "HEAD")
            (Path(d) / "sdd/sdd.toml").write_text(one, encoding="utf-8")   # the tagged commit lists one name only
            g("commit", "-q", "-am", "narrow"); narrow = g("rev-parse", "HEAD")
            g("checkout", "-q", "-b", "side", first); g("commit", "-q", "--allow-empty", "-m", "off"); off = g("rev-parse", "HEAD")
            names = ("impl/first-wave", "main", "other")
            for path, tag in (("kit-release.yml", "kit-v0.0.2"), ("sdd-release.yml", "sdd-v0.0.2")):
                script = block(path, "The tag names a version and a commit of the working branch")
                # no code of the repository runs in the step, and the names are read only after the first-parent check
                self.assertNotIn("sdd/tools/", script)
                self.assertLess(script.index("git rev-list --first-parent"), script.index('git show "$GITHUB_SHA:sdd/sdd.toml" | python3 -I -c'))
                end = script.index("\n", script.index("fi\n", script.index("grep -Fqx -- \"$DEFAULT_BRANCH\"")))
                script = script[:end + 1] + "echo CHECKED\n"
                for default, refs, sha, ok in (
                        ("impl/first-wave", ("impl/first-wave",), two, True), ("main", ("main",), two, True),
                        ("main", ("impl/first-wave", "main"), two, True), ("impl/first-wave", ("main",), two, False),
                        ("other", ("other",), two, False), ("", ("impl/first-wave", "main"), two, False),
                        ("main", ("main",), off, False), ("main", ("main",), narrow, False),
                        ("impl/first-wave", ("impl/first-wave",), narrow, True)):
                    with self.subTest(path, default=default, refs=refs, commit={two: "two", off: "off", narrow: "narrow"}[sha]):
                        g("checkout", "-q", "-f", "--detach", sha)   # the release workflow's checkout of the tagged commit
                        # the working tree lists both names: only the committed sdd.toml counts
                        (Path(d) / "sdd/sdd.toml").write_text(toml, encoding="utf-8")
                        for n in names:
                            if n in refs: g("update-ref", f"refs/remotes/origin/{n}", narrow)
                            else: subprocess.run(["git", "-C", d, "update-ref", "-d", f"refs/remotes/origin/{n}"], capture_output=True)
                        env = {"PATH": os.environ["PATH"], "HOME": d, "GITHUB_REF_NAME": tag, "GITHUB_SHA": sha,
                               "DEFAULT_BRANCH": default, "GITHUB_OUTPUT": str(Path(d) / "out")}
                        r = subprocess.run(["bash", "-c", script], cwd=d, env=env, capture_output=True, text=True)
                        self.assertEqual((r.returncode, "CHECKED" in r.stdout), (0, True) if ok else (1, False), (r.stdout, r.stderr))
                # pr493-review-lows L-1: a commit that the branch reaches only through a merge's second parent (a commit of
                # the merged branch, not the merge itself) is refused; the merge commit is taken
                g("checkout", "-q", "-f", "--detach", narrow); g("merge", "-q", "--no-ff", "--no-edit", off); merged = g("rev-parse", "HEAD")
                g("update-ref", "refs/remotes/origin/impl/first-wave", merged)   # narrow's sdd.toml names only this branch
                for sha, ok in ((off, False), (merged, True)):
                    with self.subTest(path, merge={off: "second parent", merged: "merge"}[sha]):
                        g("checkout", "-q", "-f", "--detach", sha)
                        env = {"PATH": os.environ["PATH"], "HOME": d, "GITHUB_REF_NAME": tag, "GITHUB_SHA": sha,
                               "DEFAULT_BRANCH": "impl/first-wave", "GITHUB_OUTPUT": str(Path(d) / "out")}
                        r = subprocess.run(["bash", "-c", script], cwd=d, env=env, capture_output=True, text=True)
                        self.assertEqual((r.returncode, "CHECKED" in r.stdout), (0, True) if ok else (1, False), (r.stdout, r.stderr))
                        if not ok: self.assertIn("is not on the first-parent line of impl/first-wave", r.stdout)

    def test_the_job_holding_the_signing_key_runs_no_repository_code(self):   # H-1, review 6086357463
        rel = (HERE.parents[1] / ".github/workflows/kit-release.yml").read_text()
        jobs = rel[rel.index("\njobs:\n"):]
        sign = jobs[jobs.index("\n  sign:\n"):jobs.index("\n  publish:\n")]
        self.assertIn("environment: kit-release", sign); self.assertIn("permissions: {}", sign)
        self.assertNotIn("actions/checkout", sign); self.assertNotIn("python3", sign); self.assertNotIn("sdd/tools", sign)
        self.assertIn("/usr/bin/ssh-keygen -Y sign", sign); self.assertIn("needs.build.outputs.sha256", sign)
        import re   # L-1 and nit 4, review 6087007709: no other action beside the key; a .sig from the artifact is never kept
        self.assertEqual(sorted(set(re.findall(r"uses: (\S+)", sign))), ["actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333",
                         "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9"])
        self.assertLess(sign.index('rm -f "$a.sig"'), sign.index("ssh-keygen -Y sign"))
        self.assertIn('"$a" </dev/null', sign)
        self.assertEqual(jobs.count("environment: kit-release"), 1)   # only sign
        self.assertEqual(rel.count("secrets.SDD_KIT_SIGNING_KEY"), 1)
        self.assertIn("permissions: {}\nconcurrency:", rel)   # nothing by default; each job names its own
        build = jobs[jobs.index("\n  build:\n"):jobs.index("\n  sign:\n")]
        self.assertNotIn("git fetch", build); self.assertIn("fetch-depth: 0", build)   # run 37976777960: no credentials to fetch
        # the full ref, so a tag named origin/<branch> cannot shadow the branch (review 6087815755, M-1); the branch is
        # the repository's default branch, and the tagged commit's sdd.toml lists it (DEC-453)
        self.assertIn('git rev-list --first-parent "refs/remotes/origin/$DEFAULT_BRANCH" | grep -Fx -- "$GITHUB_SHA" >/dev/null', build)
        self.assertIn("DEFAULT_BRANCH: ${{ github.event.repository.default_branch }}", build)
        self.assertIn('git show "$GITHUB_SHA:sdd/sdd.toml" | python3 -I -c', build)

    def test_the_tests_run_in_a_job_of_their_own_and_the_build_runs_no_test_code(self):   # DEC-471, batch 13 K1 A (PRG-2972)
        """A test file is an ordinary change (REQ-MERGE-01). So the kit tests run in the job test, on a hosted runner of
        their own. The job test declares no artifact, no output and no cache. The job build starts only after test
        passes. It makes its own checkout of the tagged commit, reads nothing from test and runs no test code. The job
        sign needs both jobs. An artifact of test can only stop the run, because sign and publish check the SHA-256."""
        rel = (HERE.parents[1] / ".github/workflows/kit-release.yml").read_text()
        jobs = rel[rel.index("\njobs:\n"):]
        self.assertEqual(re.findall(r"(?m)^  ([a-z]+):$", jobs), ["test", "build", "sign", "publish"])
        test = jobs[jobs.index("\n  test:\n"):jobs.index("\n  build:\n")]
        build = jobs[jobs.index("\n  build:\n"):jobs.index("\n  sign:\n")]
        sign = jobs[jobs.index("\n  sign:\n"):jobs.index("\n  publish:\n")]
        units = ("python3 -m unittest sdd/tools/test_kit_install.py sdd/tools/test_kit_release.py sdd/tools/test_kit.py"
                 " sdd/tools/test_status.py sdd/tools/test_release_names.py sdd/tools/test_release_notes.py")
        self.assertIn(units, test); self.assertIn("python3 sdd/tools/status.py --check", test)
        self.assertIn("    permissions:\n      contents: read\n    steps:", test)   # contents: read only. No step gets a token.
        self.assertIn("persist-credentials: false", test)
        for absent in ("upload-artifact", "actions/cache", "outputs:", "environment:", "secrets.", "github.token", "GITHUB_OUTPUT", "needs:"):
            self.assertNotIn(absent, test, absent)
        self.assertIn("\n    needs: test\n", build)
        for job in (test, build): self.assertIn("\n    runs-on: ubuntu-24.04\n", job)   # hosted: a fresh runner for each job
        for absent in ("download-artifact", "actions/cache", "needs.test"):
            self.assertNotIn(absent, build, absent)
        self.assertEqual(build.count("uses: actions/checkout@"), 1)   # a checkout of its own, on a new runner
        for absent in ("unittest", "test_", "status.py", "pytest"):
            self.assertNotIn(absent, build, absent)
        self.assertIn("\n    needs: [test, build]\n", sign)
        # No condition lets build or sign run after test fails. test cannot pass when a step fails.
        for job in (build, sign): self.assertNotRegex(job, r"(?m)^    if:", job[:40])
        self.assertNotIn("continue-on-error", test + build)
        self.assertEqual(rel.count("name: kit-archive\n"), 3)   # build uploads it. sign and publish download it.

    def test_the_kit_workflow_checks_name_and_tag_message_before_building_and_passes_them_on(self):   # T-VER01-02, -03
        rel = (HERE.parents[1] / ".github/workflows/kit-release.yml").read_text()
        jobs = rel[rel.index("\njobs:\n"):]
        build = jobs[jobs.index("\n  build:\n"):jobs.index("\n  sign:\n")]
        self.assertIn("      actions: read", build)
        self.assertIn('actions/workflows/kit-release.yml/runs?event=push&status=success"', build)
        check = ('python3 sdd/tools/release_names.py check --module kit --name "${GITHUB_REF_NAME#kit-v}" --published "$RUNNER_TEMP/published.txt"'
                 ' --message "$RUNNER_TEMP/tag-message.txt" --at "$AT"')
        self.assertIn(check, build); self.assertLess(build.index(check), build.index("kit_release.py build"))   # the name before the build
        step = build[build.rindex("      - name:", 0, build.index(check)):build.index(check)]   # L-9: no token beside the tagged commit's code
        for absent in ("GH_TOKEN", "github.token", "secrets."): self.assertNotIn(absent, step)
        self.assertIn("        env:\n          AT: ${{ steps.tag.outputs.at }}\n        run: |", step)   # the clock only
        # ver01-review-lows N-1: one clock, read once in the tag step, for the name check and the build
        self.assertEqual(build.count("date -u"), 1); self.assertIn('at=$(date -u +%Y-%m-%dT%H:%M:%SZ)', build)
        self.assertIn("AT: ${{ steps.tag.outputs.at }}", build[build.index("id: build"):])
        self.assertIn('git/ref/tags/$GITHUB_REF_NAME', build); self.assertIn("is not an annotated tag", build)
        self.assertIn('if [ "$target" != "commit $GITHUB_SHA" ]', build)
        cmd = build[build.index("kit_release.py build"):]
        for arg in ('--published "$RUNNER_TEMP/published.txt"', '--tag-message "$RUNNER_TEMP/tag-message.txt"', '--notes-from "$NOTES_FROM"', '--at "$AT"'):
            self.assertIn(arg, cmd)
        self.assertNotIn("github.token", jobs[jobs.index("\n  sign:\n"):jobs.index("\n  publish:\n")])
        # the notes start at the newest published kit-vX.Y.Z tag of either form on this history, run as the step runs it;
        # a stray or refused tag with a higher number, whose run did not succeed, never starts them (ver01-review-lows L-3)
        self.assertLess(build.index('> "$RUNNER_TEMP/published.txt"'), build.index("tags=$(git tag -l 'kit-v*'"))
        self.assertIn("NOTES_FROM: ${{ steps.notes.outputs.notes_from }}", build)
        script = build[build.index("tags=$(git tag -l 'kit-v*'"):build.index('          echo "notes_from=$from"')]
        repo = Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, repo)
        g = lambda *a: subprocess.run(["git", "-C", str(repo), *a], check=True, capture_output=True, text=True, env=GIT_ENV).stdout.strip()
        g("init", "-q"); g("commit", "-q", "--allow-empty", "-m", "a"); g("tag", "kit-v0.2.0"); g("tag", "kit-v2027.1.1-rc")
        g("commit", "-q", "--allow-empty", "-m", "b"); g("tag", "kit-v2027.1.1"); g("tag", "kit-v2027.1.9")
        g("commit", "-q", "--allow-empty", "-m", "c")
        tmp = repo / ".runner"; tmp.mkdir()
        for published, want in (("kit-v0.2.0\nkit-v2027.1.1\n", (0, "kit-v2027.1.1")), ("kit-v0.2.0\n", (0, "kit-v0.2.0")), ("", (1, "::error::no earlier published kit-vX.Y.Z release on this history to start the notes from"))):
            with self.subTest(published=published):
                (tmp / "published.txt").write_text(published)
                r = subprocess.run(["bash", "-euo", "pipefail", "-c", script + 'echo "$from"'], cwd=repo, capture_output=True, text=True,
                                   env={**os.environ, "GITHUB_SHA": g("rev-parse", "HEAD"), "RUNNER_TEMP": str(tmp)})
                self.assertEqual((r.returncode, r.stdout.strip()), want, r.stderr)

    def test_the_job_that_can_write_packages_runs_only_the_verified_release(self):   # audit4-F067
        root = HERE.parents[1]
        rel = (root / ".github/workflows/kit-release.yml").read_text()
        jobs = rel[rel.index("\njobs:\n"):]
        pub = jobs[jobs.index("\n  publish:\n"):]
        self.assertIn("      packages: write", pub)
        # no checkout of the repository's code: one data file, the signer key the release is verified against
        self.assertIn("sparse-checkout: sdd/tools/kit-signer.pub", pub); self.assertIn("sparse-checkout-cone-mode: false", pub)
        self.assertNotIn("kit_release.py", pub); self.assertNotIn("sdd/tools/kit.py push", pub)
        self.assertNotRegex(pub, r"(?m)^\s+python3 ")   # only /usr/bin/python3 -I, and only on the verified installer
        run = pub[pub.index("ssh-keygen -Y verify"):]
        self.assertIn("/usr/bin/ssh-keygen -Y verify", pub); self.assertIn("needs.build.outputs.sha256", pub)
        self.assertLess(pub.index("/usr/bin/ssh-keygen -Y verify"), pub.index("/usr/bin/tar -xzf"))
        self.assertLess(pub.index("/usr/bin/tar -xzf"), pub.index("/usr/bin/python3 -I"))
        self.assertIn("kit.publish_release(", run)
        # the read before each tag covers everything the key signs or runs beside, not only the workflow files
        for text in (rel, (root / "docs/guide/kit-maintainers.md").read_text()):
            self.assertIn("-- .github/workflows/ .github/gitleaks.toml sdd/tools/ docs/guide/kit.md`", text)

    def test_publish_release_lives_in_the_installer_the_signature_covers(self):   # audit4-F067
        other, _ = keygen(self.tmp, "other")
        with self.assertRaises(kit.KitError):
            kit.publish_release(self.reg, "0.1.0", self.archive, sign(self.tmp, other, self.archive), self.pub)
        digest = kit.publish_release(self.reg, "0.1.0", self.archive, self.sig, self.pub, revision="abc", source="https://example.invalid/kit")
        m = json.loads(self.fake.manifests["0.1.0"])
        self.assertEqual(digest, "sha256:" + hashlib.sha256(self.fake.manifests["0.1.0"]).hexdigest())
        self.assertEqual((m["annotations"]["org.opencontainers.image.version"], m["annotations"]["org.opencontainers.image.revision"]), ("0.1.0", "abc"))
        with self.assertRaisesRegex(kit.KitError, "already published"):
            kit.publish_release(self.reg, "0.1.0", self.archive, self.sig, self.pub)

    def test_a_concurrent_publish_that_replaces_the_tag_is_reported(self):   # review4-lows-rest-2: atomic kit publish
        # a manifest PUT under a tag overwrites; another publisher landing after the check is seen on the read-back
        real = self.reg.push_manifest
        def raced(tag, manifest):
            real(tag, manifest); self.fake.manifests[tag] = manifest.replace(b'"sdd-kit"', b'"other"')
        self.reg.push_manifest = raced
        with self.assertRaisesRegex(kit.KitError, "0.1.0 under the tag is not the manifest just pushed"):
            kit.publish_release(self.reg, "0.1.0", self.archive, self.sig, self.pub)

    def test_a_rerun_after_a_failed_read_back_ends_green_and_other_content_stays_refused(self):   # REC-AUDIT-006 TOOL-1
        # the PUT lands, then the read-back fails: the run is red although the registry holds the release
        real_get = self.reg.get_manifest
        def lost(ref): raise kit.KitError("GET manifest: HTTP 502")
        self.reg.get_manifest = lost
        with self.assertRaisesRegex(kit.KitError, "HTTP 502"):
            kit.publish_release(self.reg, "0.1.0", self.archive, self.sig, self.pub, revision="abc", source="s")
        first = self.fake.manifests["0.1.0"]
        self.reg.get_manifest = real_get
        pushed = []
        real_put = self.reg.push_manifest
        self.reg.push_manifest = lambda tag, m: (pushed.append(tag), real_put(tag, m))
        # a whole-workflow re-run rebuilds and re-signs: the bytes must not change (fixed archive, Ed25519 SSHSIG)
        self.assertEqual(kit_release.build_archive(self.pub, "0.1.0"), self.archive)
        self.assertEqual(sign(self.tmp, self.key, self.archive), self.sig)
        # the re-run of the same job: same archive, signature, revision and source -> the existing digest, no push
        for tags in ([], ["0.1.0"]):   # the tag list can lag behind the manifest or show it
            self.fake.tags[:] = tags
            with self.subTest(tags=tags):
                digest = kit.publish_release(self.reg, "0.1.0", self.archive, self.sig, self.pub, revision="abc", source="s")
                self.assertEqual(digest, "sha256:" + hashlib.sha256(first).hexdigest())
        self.assertEqual(pushed, []); self.assertEqual(self.fake.manifests["0.1.0"], first)
        # any difference is still a replacement and is refused, with nothing pushed
        other_archive = kit_release.build_archive(self.pub, "0.1.0", b"other notes\n")
        cases = {"revision": (self.archive, self.sig, "def", "s"), "source": (self.archive, self.sig, "abc", "t"),
                 "archive": (other_archive, sign(self.tmp, self.key, other_archive), "abc", "s")}
        for what, (a, s, rev, src) in cases.items():
            with self.subTest(differs=what), self.assertRaisesRegex(kit.KitError, "0.1.0 is already published with other content"):
                kit.publish_release(self.reg, "0.1.0", a, s, self.pub, revision=rev, source=src)
        self.assertEqual(pushed, []); self.assertEqual(self.fake.manifests["0.1.0"], first)
        # a tag the tag list shows but whose manifest the registry does not serve is refused as before
        self.fake.tags[:] = ["0.2.0"]
        with self.assertRaisesRegex(kit.KitError, "0.2.0 is already published: the tag list shows it, but the registry serves no manifest"):
            kit.publish_release(self.reg, "0.2.0", self.archive, self.sig, self.pub, revision="abc", source="s")
        self.assertNotIn("0.2.0", self.fake.manifests)

    def test_the_installer_sets_no_mode_wider_than_the_owner_needs_on_directories(self):
        import re
        src = (HERE / "kit.py").read_text()   # review 6066329394 B1: Semgrep insecure-file-permissions blocks the gate
        # the rule flags os.chmod/lchmod/fchmod with a mode from 0o650 up, constants followed: only file modes from the
        # archive (a variable) and 0o644 may be passed, and no directory is chmod-ed at all. This reads the call text only
        # (a variable set to 0o755 would pass it); the gate's Semgrep step is the check (6074616562, nit b)
        calls = re.findall(r"os\.l?f?chmod\(([^\n]*)\)", src)
        self.assertTrue(calls)
        for c in calls:
            self.assertTrue(c.endswith((", mode", ", 0o644")), c)
        self.assertEqual(kit.DIR_MODE, 0o700)

    def test_a_vendored_scaffold_judges_pull_requests_into_its_own_branch(self):
        b = self.tmp / "v"   # run from the kit's repository: the vendored form (review 6074616562, M-B)
        r = subprocess.run([sys.executable, "-B", str(HERE / "sdd_init.py"), "init", str(b), "--no-input",
                            "--name", "Vendored", "--owner", "Owner One", "--approver", "Owner One", "--evidence-reviewer",
                            "Reviewer Two", "--god", "none", "--approvers", "any", "--exempt-authors", "none",
                            "--branch", "main", "--impl-dir", "none", "--migrations", "none"],
                           capture_output=True, text=True, env={k: v for k, v in GIT_ENV.items() if k != "SDD_ROOT"})
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertTrue((b / "sdd/tools/status.py").exists())
        rev = (b / ".github/workflows/review-evidence.yml").read_text()
        self.assertIn("branches: [main]", rev); self.assertIn('case "$BASE_REF" in main) ;;', rev)
        self.assertNotIn("impl/first-wave", rev); self.assertNotIn("main|", rev); self.assertNotIn(", main]", rev)
        self.assertNotIn("DEFAULT_BRANCH", rev)   # a project's copy checks only its own branch (review M-new-1)
        gate = (b / ".github/workflows/sdd-gate.yml").read_text()
        self.assertIn("branches: [main]", gate)
        self.assertIn("vendored copy of the SDD kit", gate); self.assertIn("It reads no secret", gate)
        self.assertIn("Tool tests", gate); self.assertNotIn("SDD_KIT_TOKEN", gate)

    def test_a_kit_update_proposes_only_verified_files_on_a_fresh_branch(self):   # kit-docs-audit 6 and its security review
        import json   # no tomllib needed: the step reads [kit] as Python 3.10 can (audit4-F074)
        text = (HERE / "templates/kit-update.yml").read_text().replace("@@BRANCH@@", "main")
        step = text[text.index("      - name: Open the pull request"):]
        step = step[step.index("        run: |\n") + len("        run: |\n"):]
        # gh is a shell function standing in for the GitHub CLI: it logs each call; `pr list` prints $GH_PRS, and
        # `pr create` succeeds only when $GH_CREATE is ok
        script = ('gh() { echo "$*" >> "$GH_LOG"; case "$1 $2" in "pr list") printf "%s" "$GH_PRS" ;; '
                  '"pr create") [ "$GH_CREATE" = ok ] || { echo "GitHub Actions is not permitted to create or approve pull requests" >&2; return 1; } ;; esac; }\n'
                  + "\n".join(l[10:] for l in step.splitlines()) + "\n")
        g = lambda cwd, *a: subprocess.run(["git", *a], cwd=cwd, check=True, env=GIT_ENV, capture_output=True, text=True).stdout.strip()
        origin = self.tmp / "origin"; (origin / "sdd").mkdir(parents=True)
        g(origin, "init", "-q", "-b", "main")
        (origin / "sdd/sdd.toml").write_text('[kit]\nversion = "0.1.0"\n'); (origin / "sdd/kit.py").write_text("# 0.1.0\n")
        g(origin, "add", "-A"); g(origin, "commit", "-q", "-m", "base")
        sha = "ab" * 32
        temp = self.tmp / "runner"; (temp / "kit-update/sdd").mkdir(parents=True)
        verified = {"sdd/sdd.toml": f'[kit]\nversion = "0.2.0"\nsha256 = "{sha}"\n', "sdd/kit.py": "# 0.2.0, verified\n"}
        for rel, body in verified.items(): (temp / "kit-update" / rel).write_text(body)
        (temp / "kit-update/update.txt").write_text("0.2.0\n")
        prefix = f"sdd-kit/0.2.0-{sha[:12]}-"
        runs = iter(range(100, 200))
        def pr(num, state, ref, login="app/github-actions", cross=False, commits=1):
            return {"number": num, "state": state, "headRefName": ref, "author": {"login": login}, "isCrossRepository": cross,
                    "commits": [{}] * commits}
        def run(prs=(), create="ok", edit=None, run_id=None):
            work = self.tmp / "work"; shutil.rmtree(work, ignore_errors=True)
            g(self.tmp, "clone", "-q", "--branch", "main", origin.as_uri(), str(work))
            if edit: edit(work)
            log = self.tmp / "gh.log"; log.write_text("")
            env = {**GIT_ENV, "RUNNER_TEMP": str(temp), "GH_LOG": str(log), "GH_PRS": json.dumps(list(prs)), "GH_CREATE": create,
                   "GITHUB_RUN_ID": str(run_id or next(runs)), "GITHUB_RUN_ATTEMPT": "1"}
            r = subprocess.run(["bash", "-c", script], cwd=work, env=env, capture_output=True, text=True)
            return r.returncode, r.stdout + r.stderr, log.read_text()
        branches = lambda: sorted(b.strip(" *+") for b in g(origin, "branch", "--list", "sdd-kit/*").splitlines())
        # the pull request cannot be opened (the Actions setting is off): a clear failure, and no branch left behind
        code, out, calls = run(create="fail")
        self.assertEqual(code, 1, out)
        self.assertIn("::error::could not open the pull request for kit 0.2.0", out)
        self.assertNotIn("SDD_KIT_PR_TOKEN", out); self.assertIn("allow GitHub Actions to create pull requests", out)
        self.assertEqual(branches(), [])
        # someone else's branch and pull requests of the expected names neither stop the update nor are reused
        g(origin, "branch", "sdd-kit/0.2.0"); g(origin, "branch", prefix + "7-1")
        others = [pr(1, "OPEN", prefix + "7-1", login="mallory"), pr(2, "OPEN", "sdd-kit/0.2.0"),
                  pr(3, "OPEN", prefix + "8-1", cross=True), pr(4, "CLOSED", prefix + "9-1", login="mallory"),
                  pr(5, "OPEN", prefix + "7-1", commits=2)]
        code, out, calls = run(prs=others)
        self.assertEqual(code, 0, out)
        new = [b for b in branches() if b not in ("sdd-kit/0.2.0", prefix + "7-1")]
        self.assertEqual(len(new), 1, branches()); ours = new[0]
        self.assertTrue(ours.startswith(prefix) and ours.endswith("-1"), ours)
        self.assertIn(f"pr create --base main --head {ours}", calls)
        self.assertEqual(g(origin, "rev-parse", f"{ours}~1"), g(origin, "rev-parse", "main"))   # one commit on the working branch
        self.assertEqual(sorted(g(origin, "diff", "--name-only", "main", ours).splitlines()), ["sdd/kit.py", "sdd/sdd.toml"])
        for rel, body in verified.items(): self.assertEqual(g(origin, "show", f"{ours}:{rel}") + "\n", body)
        # our own open pull request holding exactly the verified files: nothing to do
        code, out, calls = run(prs=[pr(6, "OPEN", ours)])
        self.assertEqual(code, 0, out); self.assertIn("already proposes these verified files", out); self.assertNotIn("pr create", calls)
        # ... but not when its head was changed afterwards (another sdd/kit.py, or another file): a fresh branch again
        g(origin, "switch", "-q", ours); (origin / "sdd/kit.py").write_text("# not the verified installer\n")
        g(origin, "commit", "-q", "-a", "--amend", "-m", "sdd: kit 0.2.0"); g(origin, "switch", "-q", "main")
        code, out, calls = run(prs=[pr(6, "OPEN", ours)])
        self.assertEqual(code, 0, out); self.assertIn("no longer holds exactly the verified files", out); self.assertIn("pr create", calls)
        # a pull request of ours that was closed (declined): not proposed again
        code, out, calls = run(prs=[pr(7, "CLOSED", ours)])
        self.assertEqual(code, 0, out); self.assertIn("was closed: not proposed again", out); self.assertNotIn("pr create", calls)
        # only the workflow token's bot counts: a person's closed pull request of that name declines nothing (audit4-F071)
        code, out, calls = run(prs=[pr(7, "CLOSED", ours, login="kit-bot")])
        self.assertEqual(code, 0, out); self.assertIn("pr create", calls); self.assertNotIn("api user", calls)
        # still only the two files may change
        code, out, calls = run(edit=lambda w: (w / "README.md").write_text("changed\n"))
        self.assertEqual(code, 1, out); self.assertIn("::error::only sdd/sdd.toml and sdd/kit.py may change (README.md did)", out)
        self.assertNotIn("pr ", calls)
        # a branch pre-created at the exact name this run will use, even one a fast-forward would accept, is refused and
        # left alone (review 6095984543, L-4)
        g(origin, "branch", prefix + "555-1", "main")
        code, out, calls = run(run_id=555)
        self.assertNotEqual(code, 0, out); self.assertNotIn("pr create", calls)
        self.assertEqual(g(origin, "rev-parse", prefix + "555-1"), g(origin, "rev-parse", "main"))

    def test_the_kit_update_workflow_asks_for_no_personal_token(self):   # audit4-F071
        # a repository secret reaches every workflow any writer pushes on any branch: the template uses the job's own
        # token only, and nothing in the kit tells a project to store a personal access token for it
        upd = (HERE / "templates/kit-update.yml").read_text()
        self.assertNotIn("SDD_KIT_PR_TOKEN", upd)
        self.assertEqual(re.findall(r"secrets\.(\w+)", upd), ["SDD_KIT_TOKEN"])   # the registry's read token, in `check` only
        propose = upd.split("\n  propose:\n")[1]
        self.assertEqual(re.findall(r"GH_TOKEN: (.*)", propose), ["${{ github.token }}"])
        self.assertNotIn("secrets.", propose)
        self.assertNotIn("SDD_KIT_PR_TOKEN", (HERE.parents[1] / "docs/guide/kit.md").read_text())

    def test_scaffolded_workflows_carry_the_kit_version_and_verify_reports_drift(self):   # audit4-F132
        import sdd_init
        values = {"name": "Stamped", "owner": "Owner One", "approver": "Owner One", "evidence_reviewer": "Reviewer Two",
                  "god": "none", "approvers": "any", "exempt": "none", "branch": "main", "impl_dir": "none", "migrations": "none"}
        quiet = lambda *a: None
        rel = {"package": "ghcr.io/" + REPO, "version": "0.1.0", "sha256": "a" * 64, "signer": self.pub}
        b, _ = sdd_init.init(self.tmp / "installed", values, release=rel, out=quiet)
        flows = ("sdd-gate.yml", "review-evidence.yml", "review-evidence-rerun.yml", "kit-update.yml")
        for name in flows:   # every workflow the kit writes names the release it was written from, on its first line
            self.assertEqual((b / ".github/workflows" / name).read_text().split("\n", 1)[0],
                             "# sdd-kit-scaffold: 0.1.0 (the kit release this file was written from; sdd_init.py verify compares it with [kit])", name)
        said = []
        self.assertEqual(sdd_init.verify(b, out=said.append), 0, said)
        toml = b / "sdd/sdd.toml"   # an update moves the pin; the workflows keep the release they were written from
        toml.write_text(toml.read_text().replace('version = "0.1.0"', 'version = "0.2.0"'))
        said = []
        self.assertEqual(sdd_init.verify(b, out=said.append), len(flows), said)
        self.assertIn("  PROBLEM: .github/workflows/sdd-gate.yml was written by kit 0.1.0; the pinned kit is 0.2.0: compare it with "
                      "the templates of 0.2.0 (.sdd/kit/sdd/tools/templates/ after python3 sdd/kit.py install), apply what changed, "
                      "then set its first line to '# sdd-kit-scaffold: 0.2.0 …'", said)
        gate = b / ".github/workflows/sdd-gate.yml"
        gate.write_text(gate.read_text().split("\n", 1)[1])   # a file written before the stamp existed
        self.assertTrue(any(m.startswith(".github/workflows/sdd-gate.yml carries no kit stamp")
                            for m in sdd_config.scaffold_drift(sdd_config.load(toml)[0], b)))
        v, _ = sdd_init.init(self.tmp / "vendored", values, release=None, out=quiet)   # the source tree's declared release
        self.assertTrue((v / ".github/workflows/sdd-gate.yml").read_text().startswith("# sdd-kit-scaffold: 0.2.0 "))
        self.assertEqual(sdd_config.scaffold_drift(sdd_config.load(v / "sdd/sdd.toml")[0], v), [])   # no pin: nothing to compare

    def test_the_guides_print_the_committed_signer_fingerprint(self):   # audit4-F136: first contact compares it
        import base64
        line = (HERE / "kit-signer.pub").read_text().split()
        fp = "SHA256:" + base64.b64encode(hashlib.sha256(base64.b64decode(line[1])).digest()).decode().rstrip("=")
        for guide in ("kit.md", "kit-maintainers.md", "kit-signing-key.md"):   # the last: audit4-F128
            text = (HERE.parents[1] / "docs/guide" / guide).read_text()
            self.assertIn(f"`{fp}`", text, guide)
            if guide != "kit-signing-key.md": self.assertIn("second channel", text, guide)

    def test_no_bot_is_exempt_so_a_new_installer_needs_a_person(self):   # audit4-F131
        import copy
        cfg = copy.deepcopy(sdd_config.DEFAULTS)
        cfg["review"]["approval_optional_authors"] = ["owner-one", "github-actions[bot]"]
        bad = [p for p in sdd_config.check_values(cfg)[0] if "github-actions[bot]" in p]
        self.assertEqual(len(bad), 1, bad)
        self.assertIn("a bot cannot be exempt from approval", bad[0]); self.assertIn("kit-update", bad[0])
        cfg["review"]["approval_optional_authors"] = ["owner-one"]
        self.assertEqual([p for p in sdd_config.check_values(cfg)[0] if "bot" in p], [])
        # the scaffold's rules name the workflow's standing authorization, and that it never merges
        agents = (HERE / "templates/AGENTS.md").read_text()
        self.assertIn("`.github/workflows/kit-update.yml`", agents)
        self.assertIn("standing authorization", agents); self.assertIn("never merges", agents)

    def test_the_update_pull_request_step_runs_without_tomllib(self):   # audit4-F074: the kit promises Python 3.10
        shim = self.tmp / "py310"; shim.mkdir()   # python3 as on 3.10: no tomllib; handles -I, -c CODE, - (stdin) and FILE
        (shim / "python3").write_text(f"""#!{sys.executable} -I
import runpy, sys
class NoTomllib:
    def find_spec(self, name, path=None, target=None):
        if name == "tomllib": raise ModuleNotFoundError("No module named 'tomllib' (Python 3.10)")
sys.meta_path.insert(0, NoTomllib())
args = [a for a in sys.argv[1:] if a != "-I"]
if args[0] == "-c": sys.argv = ["-c", *args[2:]]; exec(compile(args[1], "<string>", "exec"), {{"__name__": "__main__"}})
elif args[0] == "-": sys.argv = ["-", *args[1:]]; exec(compile(sys.stdin.read(), "<stdin>", "exec"), {{"__name__": "__main__"}})
else: sys.argv = args; runpy.run_path(args[0], run_name="__main__")
""")
        (shim / "python3").chmod(0o700)
        self.assertNotEqual(subprocess.run([str(shim / "python3"), "-I", "-c", "import tomllib"], capture_output=True).returncode, 0)
        text = (HERE / "templates/kit-update.yml").read_text().replace("@@BRANCH@@", "main")
        step = text[text.index("      - name: Open the pull request"):]
        step = step[step.index("        run: |\n") + len("        run: |\n"):]
        script = ('gh() { echo "$*" >> "$GH_LOG"; case "$1 $2" in "pr list") printf "[]" ;; esac; }\n'
                  + "\n".join(l[10:] for l in step.splitlines()) + "\n")
        g = lambda cwd, *a: subprocess.run(["git", *a], cwd=cwd, check=True, env=GIT_ENV, capture_output=True, text=True).stdout.strip()
        origin = self.tmp / "origin"; (origin / "sdd").mkdir(parents=True)
        g(origin, "init", "-q", "-b", "main")
        (origin / "sdd/sdd.toml").write_text('[kit]\nversion = "0.1.0"\n'); (origin / "sdd/kit.py").write_text("# 0.1.0\n")
        g(origin, "add", "-A"); g(origin, "commit", "-q", "-m", "base")
        sha = "cd" * 32
        temp = self.tmp / "runner"; (temp / "kit-update/sdd").mkdir(parents=True)
        (temp / "kit-update/sdd/sdd.toml").write_text(f'[project]\nname = "x"\n\n[kit]  # pinned\npackage = "ghcr.io/o/sdd-kit"\n'
                                                      f'version = "0.2.0"\nsha256 = "{sha}"\nsigner = "ssh-ed25519 AAAA k"\n\n[docs]\nversion = "9.9.9"\n')
        (temp / "kit-update/sdd/kit.py").write_text("# 0.2.0\n"); (temp / "kit-update/update.txt").write_text("0.2.0\n")
        work = self.tmp / "work"; g(self.tmp, "clone", "-q", "--branch", "main", origin.as_uri(), str(work))
        log = self.tmp / "gh.log"; log.write_text("")
        env = {**GIT_ENV, "PATH": f"{shim}{os.pathsep}{os.environ['PATH']}", "RUNNER_TEMP": str(temp), "GH_LOG": str(log),
               "GITHUB_RUN_ID": "7", "GITHUB_RUN_ATTEMPT": "1"}
        r = subprocess.run(["bash", "-c", script], cwd=work, env=env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn(f"pr create --base main --head sdd-kit/0.2.0-{sha[:12]}-7-1", log.read_text())
        self.assertNotIn("tomllib", text)

    def test_the_adopting_pull_request_installs_its_own_pin(self):   # kit-docs-audit 5: run the fallback step for real
        text = (HERE / "templates/review-evidence-installed.yml").read_text()
        step = text[text.index("      - name: The pull request that adopts the kit"):]
        step = step[step.index("        run: |\n") + len("        run: |\n"):]
        script = "\n".join(l[10:] for l in step.split("\n      - name:")[0].splitlines()) + "\n"
        origin = self.tmp / "origin"; origin.mkdir()
        g = lambda cwd, *a: subprocess.run(["git", *a], cwd=cwd, check=True, env=GIT_ENV, capture_output=True, text=True).stdout.strip()
        g(origin, "init", "-q", "-b", "main"); (origin / "README.md").write_text("base\n")
        g(origin, "add", "-A"); g(origin, "commit", "-q", "-m", "base")
        g(origin, "switch", "-q", "-c", "adopt"); (origin / "sdd").mkdir()
        (origin / "sdd/kit.py").write_text("# the pull request's installer\n"); (origin / "sdd/sdd.toml").write_text("[kit]\n")
        g(origin, "add", "-A"); g(origin, "commit", "-q", "-m", "sdd: kit"); head = g(origin, "rev-parse", "HEAD")
        g(origin, "switch", "-q", "main")
        work = self.tmp / "work"
        g(self.tmp, "clone", "-q", "--branch", "main", origin.as_uri(), str(work))
        run = lambda: subprocess.run(["bash", "-c", script], cwd=work, env={**GIT_ENV, "HEAD": head}, capture_output=True, text=True)
        r = run()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
        self.assertIn("::notice::the base branch has no sdd/kit.py", r.stdout)
        self.assertEqual((work / "sdd/kit.py").read_text(), "# the pull request's installer\n")
        self.assertEqual((work / "sdd/sdd.toml").read_text(), "[kit]\n")
        (work / "sdd/kit.py").write_text("# the base branch's installer\n")   # a later pull request: the base's stays
        r = run()
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr); self.assertNotIn("::notice::", r.stdout)
        self.assertEqual((work / "sdd/kit.py").read_text(), "# the base branch's installer\n")

    def test_agent_names_are_one_word_each(self):   # nit 1, review 6083604295
        import copy
        cfg = copy.deepcopy(sdd_config.DEFAULTS)
        cfg["roles"]["agents"] = ["Claude", "Retracted by Stephen Cheng", "claude"]
        bad = [p for p in sdd_config.check_values(cfg)[0] if p.startswith("roles.agents")]
        self.assertEqual(len(bad), 2, bad)
        toml = self.tmp / "sdd.toml"
        toml.write_text('[roles]\nagents = ["Claude", 3]\n')
        self.assertIn("sdd.toml: roles.agents must be a list of strings", sdd_config.load(toml)[1])

    def test_a_symlinked_installer_is_a_problem(self):   # review 6095984543, L-2: CI reads it from git
        import copy
        root = self.tmp / "linked"; (root / "sdd").mkdir(parents=True)
        cfg = copy.deepcopy(sdd_config.DEFAULTS); cfg["kit"]["package"] = "ghcr.io/" + REPO
        (root / "real.py").write_text("# installer\n")
        os.symlink("../real.py", root / "sdd/kit.py")
        self.assertIn("kit: sdd/kit.py is a symbolic link; commit the installer itself (CI reads it from git)", sdd_config.verify_paths(cfg, root))
        (root / "sdd/kit.py").unlink(); (root / "sdd/kit.py").write_text("# installer\n")
        self.assertEqual([p for p in sdd_config.verify_paths(cfg, root) if p.startswith("kit")], [])

    def test_init_into_a_new_directory_starts_with_git_init(self):   # review 6095984543, L-1
        import sdd_init
        rel = {"package": "p", "version": "0.1.0", "sha256": "a" * 64, "signer": self.pub}
        self.assertTrue(sdd_init.next_steps(rel, self.tmp / "none", "main").startswith("next: git init -b main; python3 sdd/kit.py install"))
        (self.tmp / "repo/.git").mkdir(parents=True)
        self.assertTrue(sdd_init.next_steps(rel, self.tmp / "repo", "main").startswith("next: python3 sdd/kit.py install"))
        self.assertTrue(sdd_init.next_steps(None, self.tmp / "none", None).startswith("next: git init -b <working branch>; git add -A"))

    def test_a_kit_table_is_set_together_or_not_at_all(self):
        full = {"package": "ghcr.io/" + REPO, "version": "0.1.0", "sha256": "a" * 64, "signer": self.pub}
        self.assertEqual(sdd_config.kit_problems(full), [])
        self.assertEqual(sdd_config.kit_problems({k: "" for k in full}), [])
        self.assertTrue(any("kit.sha256 is empty" in p for p in sdd_config.kit_problems({**full, "sha256": ""})))
        self.assertTrue(any("kit.version" in p for p in sdd_config.kit_problems({**full, "version": "1.0"})))
        self.assertTrue(any("kit.signer" in p for p in sdd_config.kit_problems({**full, "signer": "ssh-rsa AAAA"})))


if __name__ == "__main__":
    unittest.main()
