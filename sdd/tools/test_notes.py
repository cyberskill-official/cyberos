#!/usr/bin/env python3
"""Tests of sdd_note.py, the module-improvement notes in a repository (T-NOTE01-02; plan section 6 row NOTE-01, kit
part; AC-NOTE-01 with the kit).

Each test makes a fixture repository in a temporary directory. The fake secret is a low-entropy private-key block that
is built at run time, so this file holds no secret that a scan finds. A network double records every connection that
this Python process tries to make while it writes, previews and sends: there must be none. git and gitleaks run as child
processes, outside the double. The scan tests need gitleaks at the
version the kit pins (the gate puts it on PATH); without it they are skipped, and the refusal test runs.

  python3 -m unittest sdd/tools/test_notes.py
"""
import contextlib, io, json, os, re, shutil, socket, subprocess, sys, tempfile, unittest, unittest.mock, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import archive_evidence
import sdd_note

FAKE_KEY = "-----BEGIN " + "PRIVATE KEY-----\n" + ("A" * 64 + "\n") * 4 + "-----END " + "PRIVATE KEY-----"
RECORD_LINE = "The pilot keeps the invoice export on the old server until the audit closes."
PLAN_LINE = "A private plan line that the project wrote itself."
OWN_LINE = "    return the digest of every long line of the module's own file"
HAVE_GITLEAKS = archive_evidence.gitleaks_binary() is not None


def git(root, *args):
    return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@test.invalid", "-c", "commit.gpgsign=false", *args],
                          cwd=root, capture_output=True, text=True, check=True).stdout


@contextlib.contextmanager
def no_network(calls):
    """Record each connection the process tries; refuse it, so nothing can leave even if a call is made."""
    def refuse(*a, **k):
        calls.append(a[:2]); raise OSError("network blocked by the test double")
    with unittest.mock.patch.object(socket.socket, "connect", refuse), \
            unittest.mock.patch.object(socket, "create_connection", refuse), \
            unittest.mock.patch.object(urllib.request, "urlopen", refuse):
        yield


class Notes(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="sdd-notes-"))
        git(self.root, "init", "-q", "-b", "main")
        self.put("sdd/records/decisions.md", f"| DEC-001 | 2099-01-01 10:00 +0700 | {RECORD_LINE} | Kit Tester | fixture |\n")
        self.put("sdd/tools/helper.py", f"def f():\n{OWN_LINE}\n")
        self.put("sdd/tools/sdd_note.py", "# the kit's own tools are here\n")
        self.put("docs/plan.md", "# Plan\n\nA private plan line that the project wrote itself.\n")
        git(self.root, "add", "-A"); git(self.root, "commit", "-q", "-m", "fixture")
        self.calls = []
        self.net = no_network(self.calls); self.net.__enter__()

    def tearDown(self):
        self.net.__exit__(None, None, None)
        shutil.rmtree(self.root, ignore_errors=True)

    def put(self, rel, text):
        p = self.root / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text, encoding="utf-8")

    def note(self, **kw):
        args = dict(place="sdd/tools/status.py", problem="The check reads the rows twice.", proposal="Read them once.",
                    evidence="A run on 9000 rows takes twice as long.", module="sdd", version="0.2.0", by="Kit Tester")
        args.update(kw)
        return sdd_note.write(self.root, **args)

    def send(self, *paths, export=None):
        lines = []
        try:
            pv = sdd_note.send(self.root, [str(p) for p in paths], export=export, out=lines.append)
            return pv, "\n".join(lines), None
        except sdd_note.Refused as e:
            return None, "\n".join(lines), e

    # AC-NOTE-01, the kit part: flags, refusal, edit, the exact text in the address and in the export file, no request
    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {archive_evidence.GITLEAKS_VERSION} is not available")
    def test_ac_note_01_flag_refuse_edit_send(self):
        path = self.note(problem=f"The decision row says:\n{RECORD_LINE}", evidence=f"The log shows:\n{FAKE_KEY}")
        self.assertEqual(path, self.root / "sdd/records/notes/sdd-1.md")
        export = self.root.parent / f"{self.root.name}-export.txt"
        pv, out, err = self.send(path, export=export)
        self.assertIsNotNone(err); self.assertEqual(err.code, "flagged")
        self.assertTrue(str(err).startswith("[note:flagged]"), str(err))
        codes = {c for _, c, _ in sdd_note.preview(self.root, [path])["flags"]}
        self.assertIn("project-content", codes)
        self.assertTrue(any(c.startswith("secret:") for c in codes), codes)
        self.assertRegex(out, r"flag: line \d+: secret:")
        self.assertRegex(out, r"flag: line \d+: project-content")
        self.assertFalse(export.exists(), "a refused send wrote the export file")
        self.assertNotIn("issues/new", out)
        # the person edits the note until nothing is flagged
        text = path.read_text(encoding="utf-8").replace(RECORD_LINE, "The decision row names an older export path.")
        path.write_text(text.replace(FAKE_KEY, "(a key block, removed)"), encoding="utf-8")
        pv, out, err = self.send(path, export=export)
        self.assertIsNone(err, out)
        self.assertEqual(pv["flags"], [])
        self.assertEqual(export.read_text(encoding="utf-8"), pv["text"], "the export file holds exactly the previewed text")
        self.assertIn(pv["text"].rstrip("\n"), out)
        export.unlink()
        pv2, out, err = self.send(path)
        self.assertIsNone(err, out)
        url = out.splitlines()[-1]
        self.assertTrue(url.startswith(sdd_note.ORIGINS["sdd"] + "/issues/new?"), url)
        q = urllib.parse.parse_qs(urllib.parse.urlsplit(url).query)
        self.assertEqual(sdd_note.preview_text(q["title"][0], q["body"][0]), pv2["text"], "the prefilled issue holds exactly the previewed text")
        self.assertNotIn("Kit Tester", pv2["text"], "the writer's name is not sent")
        _, out, err = self.send(self.note(evidence=FAKE_KEY))
        self.assertEqual(err.code, "flagged"); self.assertRegex(out, r"(?m)^\[line \d+ hidden: secret:")
        for part in ("A" * 64, "PRIVATE KEY"): self.assertNotIn(part, out, "a refused preview hides the lines the secret scan flags")
        self.assertEqual(self.calls, [], "no request leaves the installation while writing, previewing and sending")

    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {archive_evidence.GITLEAKS_VERSION} is not available")
    def test_scan_ignores_allow_comments_and_configuration(self):
        cfg = self.root.parent / f"{self.root.name}-gitleaks.toml"
        cfg.write_text('title = "nothing"\n[[rules]]\nid = "none"\nregex = "x^"\n', encoding="utf-8")
        path = self.note(evidence=FAKE_KEY.replace("PRIVATE KEY-----\n", "PRIVATE KEY----- gitleaks:allow\n", 1))
        with unittest.mock.patch.dict(os.environ, {"GITLEAKS_CONFIG": str(cfg)}):
            flags = sdd_note.preview(self.root, [path])["flags"]
        cfg.unlink()
        self.assertTrue(any(c.startswith("secret:") for _, c, _ in flags), flags)

    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {archive_evidence.GITLEAKS_VERSION} is not available")
    def test_own_lines_short_lines_and_other_notes_are_not_project_content(self):
        other = self.note(problem=f"An older note quotes a line:\n{OWN_LINE}\nA line only notes hold, long enough to count.")
        path = self.note(problem=f"{OWN_LINE}\nA line only notes hold, long enough to count.\n# Plan")
        self.assertEqual(other.name, "sdd-1.md"); self.assertEqual(path.name, "sdd-2.md")
        self.assertEqual(sdd_note.preview(self.root, [path])["flags"], [])
        path2 = self.note(problem="A private plan line that the project wrote itself.")
        flags = sdd_note.preview(self.root, [path2])["flags"]
        self.assertEqual([c for _, c, _ in flags], ["project-content"])
        # an untracked file that git does not ignore is project content too
        self.put("docs/draft.md", "An untracked draft line that nobody committed yet.\n")
        path3 = self.note(problem="An untracked draft line that nobody committed yet.")
        self.assertEqual([c for _, c, _ in sdd_note.preview(self.root, [path3])["flags"]], ["project-content"])

    def flags(self, *paths):
        """The (line, code) flags of the preview, without the secret scan."""
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            return [(n, c) for n, c, _ in sdd_note.preview(self.root, paths)["flags"]]

    def test_the_compared_lines_are_those_of_the_application(self):   # NO-1: the tests of the application read the same file
        cases = json.loads((HERE.parents[1] / "app/tests/support/note_line_cases.json").read_text(encoding="utf-8"))
        self.assertGreater(len(cases), 50)
        for c in cases:
            with self.subTest(c["name"]): self.assertEqual(sdd_note.compared_lines(c["text"]), c["lines"])

    def test_a_line_behind_a_mark_is_flagged_in_each_direction(self):   # NO-1
        for mark in ("- ", "> ", "1. ", "# ", "> - "):
            with self.subTest(mark, side="the note has the mark"):
                self.assertEqual([c for _, c in self.flags(self.note(problem=mark + PLAN_LINE))], ["project-content"])
            with self.subTest(mark, side="the file has the mark"):
                line = f"A listed line of the project behind {mark!r}."
                self.put("docs/list.md", mark + line + "\n")
                self.assertEqual([c for _, c in self.flags(self.note(problem=line))], ["project-content"])
        self.assertEqual({c for _, c in self.flags(self.note(place="- " + PLAN_LINE))}, {"project-content"})

    def test_a_file_that_the_rule_does_not_read_is_counted_and_named(self):   # NO-7, NO-14
        line = "A line that only one other file holds."
        for name, data in (("le.txt", b"\xff\xfe" + line.encode("utf-16-le")), ("be.txt", b"\xfe\xff" + line.encode("utf-16-be")),
                           ("mark.txt", b"\xef\xbb\xbf" + line.encode()), ("cr.txt", f"first\r{line}\rlast".encode())):
            with self.subTest(name):
                p = self.root / name; p.write_bytes(data)
                self.assertEqual([c for _, c in self.flags(self.note(problem=line))], ["project-content"]); p.unlink()
        path, unread = self.note(), {"big.txt": b"x" * (sdd_note.FILE_MAX + 1), "latin.txt": "caf\u00e9".encode("latin-1"), "bare.txt": line.encode("utf-16-le"),
                                     "bare-be.txt": line.encode("utf-16-be"), "bad.txt": b"\xff\xfea", "u32.txt": b"\xff\xfe\0\0" + b"a\0\0\0"}
        for name, data in unread.items(): (self.root / name).write_bytes(data)
        shut = ["shut.txt", "shut", "new\nline.txt"]
        self.put("shut.txt", line); self.put("shut/a.md", line); self.put("new\nline.txt", line); self.put("listed/b.md", line)
        (self.root / "bin.dat").write_bytes(bytes(range(256)) * 4)
        for n in shut: os.chmod(self.root / n, 0)
        os.chmod(self.root / "listed", 0o400)   # its names can be read, its files cannot
        try:
            with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
                pv, out, err = self.send(path)
                if os.geteuid() == 0: self.skipTest("root opens each file")
                self.assertEqual(pv["unread"], sorted([*unread, "listed/b.md", "shut/", "shut.txt", "new\nline.txt"]))
                self.assertIn("did not read 10 file(s) or folder(s)", out); self.assertNotIn("bin.dat", out)
                for n in (*unread, "listed/b.md", "shut/", "shut.txt", "'new\\nline.txt'"): self.assertIn(f"\n    {n}\n", out)
                with unittest.mock.patch.object(sdd_note, "NAMES_MAX", 2):
                    self.assertIn("\n    and 8 more\n", self.send(path)[1])
        finally:
            for n in (*shut, "listed"): os.chmod(self.root / n, 0o700)

    def test_an_installed_kit_is_the_modules_own(self):   # NO-14: the fixture has only the form of the kit's own repository
        (self.root / "sdd/tools/sdd_note.py").unlink()
        for rel in (".sdd/kit/sdd/tools/x.py", "sdd/kit.py"):
            with self.subTest(rel):
                line = f"A line that only {rel} of the installed kit holds."
                self.put(rel, line + "\n"); self.assertEqual(self.flags(self.note(problem=line)), [])
        (self.root / ".sdd/kit/latin.txt").write_bytes(b"\xe9")
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            self.assertEqual(sdd_note.preview(self.root, [self.note()])["unread"], [])
        self.assertEqual([c for _, c in self.flags(self.note(problem=OWN_LINE))], ["project-content"], "sdd/tools/ is the project's here")

    def test_a_flag_names_the_line_that_the_preview_shows(self):   # NO-8 c
        path = self.note(problem=f"one\u2028two\x0cthree\u0085four\n{PLAN_LINE}")
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            text = sdd_note.preview(self.root, [path])["text"]
        self.assertEqual(self.flags(path), [(text.split("\n").index(PLAN_LINE) + 1, "project-content")])

    def test_a_note_that_is_named_two_times_is_refused(self):   # NO-8 b
        a = self.note(); link = self.root / "other-name.md"; os.symlink(a, link)
        for b in (a, a.parent / ".." / "notes" / a.name, link):
            with self.subTest(b): self.assertEqual(self.send(a, b)[2].code, "repeated-note")

    def test_an_export_that_cannot_be_written_is_refused(self):   # NO-8 a
        a = self.note()
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            for p in (self.root / "missing/x.txt", self.root / "docs/plan.md/x.txt"):
                with self.subTest(p):
                    err = self.send(a, export=p)[2]
                    self.assertEqual(err.code, "export-not-written"); self.assertIn(str(p), str(err))
            full = self.root / "full.txt"
            with unittest.mock.patch.object(sdd_note.os, "fdopen", side_effect=OSError(28, "No space left on device")):
                self.assertIn("No space left", str(self.send(a, export=full)[2]))
            self.assertFalse(full.exists(), "no part of the text stays")

    def test_the_address_comes_with_the_way_out(self):   # NO-3: a private origin repository gives "page not found"
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            out = self.send(self.note())[1].splitlines()
        self.assertRegex(out[-3], r"page is not found.*--export FILE"); self.assertIn("/issues/new?", out[-1])

    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {archive_evidence.GITLEAKS_VERSION} is not available")
    def test_gate_rules_find_what_the_default_rules_miss(self):
        # .github/gitleaks.toml removes the default allow-list keyed on the variable name (V-L2); the scan uses it
        path = self.note(evidence="csrf" + "_token = " + '"' + "Hn4Kp9Lw2Qx7Rt5Vz3" + '"')
        self.assertTrue(any(c.startswith("secret:") for _, c, _ in sdd_note.preview(self.root, [path])["flags"]))

    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {archive_evidence.GITLEAKS_VERSION} is not available")
    def test_ignored_files_and_the_place_are_checked(self):
        self.put(".gitignore", "local/\n")
        self.put("local/export.csv", "An ignored export line that holds project content too.\n")
        a = self.note(problem="An ignored export line that holds project content too.")
        self.assertEqual([c for _, c, _ in sdd_note.preview(self.root, [a])["flags"]], ["project-content"])
        b = self.note(place=RECORD_LINE)
        self.assertIn("project-content", {c for _, c, _ in sdd_note.preview(self.root, [b])["flags"]})

    def test_rules_that_are_not_the_pinned_file_refuse(self):
        other = self.root.parent / f"{self.root.name}-rules.toml"
        other.write_text('title = "a project file"\n', encoding="utf-8")
        try:
            with unittest.mock.patch.object(archive_evidence, "RULES", other), unittest.mock.patch.object(archive_evidence, "gitleaks_binary", lambda: "gitleaks"):
                with self.assertRaises(sdd_note.Refused) as c: sdd_note.secret_flags("text")
            self.assertEqual(c.exception.code, "scan-unavailable"); self.assertIn("not the rules file", str(c.exception))
        finally:
            other.unlink()

    def test_worktrees_nested_repositories_and_other_notes_are_left_out(self):
        line = "A line that only a nested repository and a worktree note hold."
        self.put("nested/.git/HEAD", "ref: refs/heads/main\n"); self.put("nested/a.md", line + "\n")
        self.put("wt/.git", "gitdir: /elsewhere\n"); self.put("wt/sdd/records/notes/sdd-1.md", line + "\n")
        self.put("copy/sdd/records/notes/sdd-4.md", line + "\n")
        self.put("bin.dat", "x\0y\n")
        path = self.note(problem=line)
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            pv = sdd_note.preview(self.root, [path])
        self.assertEqual(pv["flags"], []); self.assertEqual(pv["unread"], [], "a binary file is not counted")

    def test_write_refuses_a_linked_notes_directory(self):
        outside = self.root.parent / f"{self.root.name}-outside"; outside.mkdir()
        try:
            os.symlink(outside, self.root / "sdd/records/notes")
            with self.assertRaises(sdd_note.Refused) as c: self.note()
            self.assertEqual(c.exception.code, "path-through-link"); self.assertEqual(list(outside.iterdir()), [])
        finally:
            shutil.rmtree(outside)

    def test_scan_unavailable_refuses(self):
        path = self.note()
        with unittest.mock.patch.object(archive_evidence, "gitleaks_binary", lambda: None):
            pv, out, err = self.send(path, export=self.root / "x.txt")
        self.assertEqual(err.code, "scan-unavailable")
        self.assertFalse((self.root / "x.txt").exists())

    def test_numbering_is_per_module_and_never_reuses_a_number(self):
        self.assertEqual(self.note().name, "sdd-1.md")
        self.assertEqual(self.note(module="evolve").name, "evolve-1.md")
        (self.root / "sdd/records/notes/sdd-7.md").write_text("taken\n", encoding="utf-8")
        self.assertEqual(self.note().name, "sdd-8.md")

    def test_write_refuses_bad_values(self):
        for kw in ({"module": "SDD"}, {"module": "sdd-x"}, {"version": "1 0"}, {"place": "a\nb"}, {"problem": " "},
                   {"evidence": "x\n## Problem\ny"}):
            with self.subTest(kw=kw), self.assertRaises(sdd_note.Refused) as c:
                self.note(**kw)
            self.assertEqual(c.exception.code, "bad-value")
        self.assertFalse((self.root / "sdd/records/notes").exists() and any((self.root / "sdd/records/notes").iterdir()))

    def test_note_round_trips(self):
        path = self.note(problem="line one\n\nline three")
        n = sdd_note.parse_note(path.read_text(encoding="utf-8"))
        self.assertEqual((n["module"], n["version"], n["place"], n["problem"]), ("sdd", "0.2.0", "sdd/tools/status.py", "line one\n\nline three"))
        self.assertRegex(n["written_at"], r"^\d{4}-\d\d-\d\d \d\d:\d\d [+-]\d{4}$")

    def test_malformed_mixed_and_no_origin_refuse(self):
        bad = self.root / "sdd/records/notes/bad.md"; bad.parent.mkdir(parents=True, exist_ok=True)
        bad.write_text("# Something else\n", encoding="utf-8")
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            self.assertEqual(self.send(bad)[2].code, "malformed")
            bad.write_text(self.note().read_text(encoding="utf-8").replace("version: 0.2.0", "version: 1 0"), encoding="utf-8")
            self.assertEqual(self.send(bad)[2].code, "malformed")
            bad.write_text("# Module-improvement note sdd-9\n\nmodule: sdd\nversion: 1\nplace: x\n\n## Problem\n\np\n", encoding="utf-8")
            self.assertEqual(self.send(bad)[2].code, "malformed")
            a, b = self.note(), self.note(version="0.3.0")
            self.assertEqual(self.send(a, b)[2].code, "mixed-modules")
            c = self.note(module="other")
            self.assertEqual(self.send(c)[2].code, "no-origin")
            self.assertIsNone(self.send(c, export=self.root.parent / f"{self.root.name}-c.txt")[2])
            (self.root.parent / f"{self.root.name}-c.txt").unlink()
            d = self.note(problem="x" * 9000)
            self.assertEqual(self.send(d)[2].code, "too-long")
            (self.root / "e.txt").write_text("", encoding="utf-8")
            self.assertEqual(self.send(a, export=self.root / "e.txt")[2].code, "export-exists")
            self.assertEqual((self.root / "e.txt").read_text(encoding="utf-8"), "")

    def test_batch_is_one_text_in_one_address(self):
        a, b = self.note(), self.note(place="sdd/tools/kit.py")
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            pv, out, err = self.send(a, b)
        self.assertIsNone(err, out)
        self.assertIn("Note 1 of 2", pv["text"]); self.assertIn("Note 2 of 2", pv["text"])
        self.assertEqual(pv["title"], "Module-improvement notes: sdd 0.2.0 (2 notes)")
        self.assertEqual(sum(1 for l in out.splitlines() if "/issues/new?" in l), 1)

    def test_cli_exit_codes_and_refusal_code_first(self):
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()) as o, contextlib.redirect_stderr(err):
            self.assertEqual(sdd_note.main(["write", "--root", str(self.root), "--place", "p", "--problem", "x",
                                            "--proposal", "y", "--evidence", "z", "--version", "0.2.0"]), 0)
        self.assertIn("written: sdd/records/notes/sdd-1.md", o.getvalue())
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err), \
                unittest.mock.patch.object(archive_evidence, "gitleaks_binary", lambda: None):
            self.assertEqual(sdd_note.main(["send", "--root", str(self.root), str(self.root / "sdd/records/notes/sdd-1.md")]), 1)
        self.assertTrue(err.getvalue().startswith("[note:scan-unavailable]"), err.getvalue())

    def test_a_note_leaves_the_records_check_of_a_kit_project_unchanged(self):
        import sdd_init
        values = {"name": "Note Pilot", "owner": "Kit Tester", "approver": "Kit Tester", "evidence_reviewer": "Kit Reviewer",
                  "god": "none", "approvers": "kit-tester,kit-reviewer", "exempt": "kit-tester", "branch": "main"}
        proj, _ = sdd_init.init(self.root.parent / f"{self.root.name}-kit", values, out=lambda *_: None)
        try:
            git(proj, "init", "-q", "-b", "main"); git(proj, "add", "-A"); git(proj, "commit", "-q", "-m", "scaffold")
            sdd_note.write(proj, "sdd/tools/status.py", "p", "q", "e", version="0.2.0")
            git(proj, "add", "-A"); git(proj, "commit", "-q", "-m", "a note")
            env = {k: v for k, v in os.environ.items() if not k.startswith("GITHUB_")}
            env["SDD_ROOT"] = str(proj)
            r = subprocess.run([sys.executable, "-B", str(proj / "sdd/tools/status.py"), "--check"], env=env, capture_output=True, text=True, timeout=300)
            self.assertEqual(r.returncode, 0, (r.stdout + r.stderr)[-3000:])
            self.assertTrue((proj / "sdd/tools/sdd_note.py").is_file(), "the vendored copy carries sdd_note.py")
        finally:
            shutil.rmtree(proj, ignore_errors=True)

    def test_the_guide_and_the_template_name_the_notes(self):   # NO-12
        guide = (HERE.parents[1] / "docs/guide/kit.md").read_text(encoding="utf-8").split("### Module-improvement notes")[1].split("\n## ")[0]
        for code in sdd_note.REFUSALS: self.assertIn(f"`{code}`", guide)
        self.assertIn("sdd_note.py write", (HERE / "templates/AGENTS.md").read_text(encoding="utf-8"))

    def test_declarations_agree_with_the_kit(self):
        import kit_release
        self.assertEqual(sdd_note.ORIGINS["sdd"], kit_release.SOURCE)
        gate = (HERE.parents[1] / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.assertEqual(set(re.findall(r"GITLEAKS_VERSION: *([0-9.]+)", gate)), {archive_evidence.GITLEAKS_VERSION})
        self.assertEqual(archive_evidence.RULES, HERE.parents[1] / kit_release.RULES, "the scan reads the rules the release ships")
        import hashlib
        self.assertEqual(hashlib.sha256(archive_evidence.RULES.read_bytes()).hexdigest(), archive_evidence.RULES_SHA256)
        self.assertIn("sdd_note.py", __import__("sdd_init").TOOLS, "the release ships sdd_note.py")


if __name__ == "__main__":
    unittest.main(defaultTest=["Notes"])
