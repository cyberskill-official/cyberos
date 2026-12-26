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
import contextlib, hashlib, io, json, os, re, shutil, socket, subprocess, sys, tempfile, unittest, unittest.mock, urllib.parse, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import archive_evidence
import sdd_note

FAKE_KEY = "-----BEGIN " + "PRIVATE KEY-----\n" + ("A" * 64 + "\n") * 4 + "-----END " + "PRIVATE KEY-----"
RECORD_LINE = "The pilot keeps the invoice export on the old server until the audit closes."
PLAN_LINE = "A private plan line that the project wrote itself."
OWN_LINE = "    return the digest of every long line of the module's own file"
ORIGIN = "https://code.example.com/origin/modules"   # fictitious values: the real ones stand in no repository (REQ-NOTE-02)
ADDRESS = "notes@example.com"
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
        self.config({"origins": {"sdd": ORIGIN, "evolve": ORIGIN}, "address": ADDRESS})

    def tearDown(self):
        self.net.__exit__(None, None, None)
        shutil.rmtree(self.root, ignore_errors=True)

    def config(self, value):
        """The release configuration that the tool reads in this test; None: a release without one."""
        read = (lambda: {"origins": {}, "address": None}) if value is None else (lambda: sdd_note.read_config(json.dumps(value)))
        p = unittest.mock.patch.object(sdd_note, "release_config", read); p.start(); self.addCleanup(p.stop)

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
        self.assertTrue(url.startswith(ORIGIN + "/issues/new?"), url)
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
        modes = {n: (self.root / n).stat().st_mode for n in (*shut, "listed")}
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
            for n, mode in modes.items(): os.chmod(self.root / n, mode)

    def test_the_characters_that_can_hide_text(self):   # M-1: the tests of the application read the same file
        cases = json.loads((HERE.parents[1] / "app/tests/support/note_hiding_cases.json").read_text(encoding="utf-8"))
        self.assertGreater(len(cases), 40)
        for c in cases:
            with self.subTest(c["name"]):
                self.assertEqual(list(dict.fromkeys(p for _, p in sdd_note.hiding_characters(c["text"]))), c["characters"])

    def test_a_note_with_a_character_that_hides_text_is_refused(self):   # M-1
        path = self.note(problem="A short one Acme pays\nand more", by="Kit Tester")
        text = path.read_text(encoding="utf-8")
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            for old, new, said in (("Acme pays", "\x1b[8mAcme pays\x1b[28m", "line 11 U+001B"), ("Acme", "\u202eAcme", "line 11 U+202E"), ("Acme", "Ac\u2028me\u2029", "line 11 U+2028, line 11 U+2029"),
                                   ("Kit Tester", "Kit\bTester", "line 6 U+0008"), ("and more", "and\u2066 more\U000e0041", "line 12 U+2066, line 12 U+E0041")):
                with self.subTest(said):
                    path.write_text(text.replace(old, new), encoding="utf-8")
                    _, out, err = self.send(path)
                    self.assertEqual((err.code, out), ("malformed", ""), "the preview is not shown"); self.assertTrue(str(err).endswith(": " + said), ascii(str(err)))
                    self.assertNotIn("Acme", str(err))
            path.write_text(text.replace("and more", "".join(map(chr, range(0x0e, 0x1c)))), encoding="utf-8")
            self.assertTrue(str(self.send(path)[2]).endswith("line 12 U+0017, and 4 more"))
        for k in ("place", "by", "problem", "proposal", "evidence"):
            with self.subTest(k), self.assertRaises(sdd_note.Refused) as c: self.note(**{k: "Acme\x9b8m"})
            self.assertEqual(c.exception.code, "bad-value"); self.assertTrue(str(c.exception).endswith(f"{k}: remove each character that can hide text: line 1 U+009B"))
        self.assertEqual([p.name for p in path.parent.iterdir()], ["sdd-1.md"])

    def test_a_link_that_leads_out_of_the_project_is_named(self):   # M-2
        line = "A line that only a file behind a link holds."
        out_dir = self.root.parent / f"{self.root.name}-shared"; self.addCleanup(shutil.rmtree, out_dir); (out_dir / ".git").mkdir(parents=True)
        (out_dir / "a.md").write_text(line, encoding="utf-8")
        for name, target in (("shared", out_dir), ("plan.md", out_dir / "a.md"), ("gone.md", out_dir / "gone.md"), ("chain.md", self.root / "plan.md"),
                             ("in", self.root / "docs"), ("in.md", "docs/plan.md"), ("node_modules", out_dir)): os.symlink(target, self.root / name)
        self.put(".sdd/kit/x.md", "x"); os.symlink(out_dir, self.root / ".sdd/kit/own")
        os.symlink(out_dir, self.root / "sdd/records/notes")
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            other = out_dir / "sdd-1.md"; other.write_text(sdd_note.render_note(1, {k: "1" if k == "version" else "sdd" for k in (*sdd_note.FIELDS, "proposal", "evidence")} | {"problem": line}), encoding="utf-8")
            pv, out, err = self.send(other)
        self.assertIsNone(err, out); self.assertEqual(pv["flags"], [])
        self.assertEqual(pv["unread"], [f"{n} (a link)" for n in ("chain.md", "gone.md", "plan.md", "shared")])
        self.assertIn("\n    shared (a link)\n", out); self.assertIn("a link to a place that the rule does not read", out)
        (self.root / "sdd/tools/sdd_note.py").unlink(); shutil.rmtree(self.root / ".sdd/kit"); os.symlink(out_dir, self.root / ".sdd/kit")   # the kit itself and its installer are links
        os.symlink(out_dir / "a.md", self.root / "sdd/kit.py")
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []): self.assertEqual(self.send(other)[0]["unread"], pv["unread"])

    def test_a_link_into_a_place_that_is_left_out_is_named(self):
        line = "A line that only a left-out place holds."
        path = self.note(problem=line)
        self.put("nested/.git/HEAD", "x"); self.put("nested/deep/plan.md", line); self.put("node_modules/p/a.md", line); self.put("docs/.hidden/a.md", "x")
        for name, target in (("plan.md", "nested/deep/plan.md"), ("specs", "nested"), ("dep", "node_modules/p"), ("last.md", "sdd/records/notes/sdd-1.md"),
                             ("read", "docs/.hidden"), ("up", ".")): os.symlink(self.root / target, self.root / name)
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []): pv = sdd_note.preview(self.root, [path])
        self.assertEqual((pv["flags"], pv["unread"]), ([], [f"{n} (a link)" for n in ("dep", "last.md", "plan.md", "specs")]))

    def test_the_preview_counts_the_characters_that_draw_nothing(self):
        def lines(problem):
            with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []): _, out, err = self.send(self.note(problem=problem))
            self.assertIsNone(err); return [l for l in out.splitlines() if "nothing: " in l]
        self.assertEqual(lines("A plain note \u2713"), [])
        self.assertEqual(lines("I \u2764\ufe0f it"), ["  note: 1 character in this text draws nothing: U+FE0F (1)"])
        self.assertEqual(lines("a\u2060b\ufe0fc\u2060"), ["  note: 3 characters in this text draw nothing: U+2060 (2), U+FE0F (1)"])
        self.assertRegex(lines("x" + "".join(chr(0xe0100 + n) for n in range(12)))[0], r"nothing: (U\+E010\d \(1\), ){10}and 2 more code point\(s\)$")
        for a, b in ((0xfe00, 0xfe0f), (0xe0100, 0xe01ef), (0x2060, 0x2064), (0xfff9, 0xfffb), (0x200b, 0x200f), (0xfff0, 0xfff8), (0xe0080, 0xe0fff), (0xfeff, 0xfeff), (0xad, 0xad)):
            for c in (a, b):
                with self.subTest(f"{c:04X}"): self.assertEqual(sdd_note.unseen_characters(chr(c)), [(f"U+{c:04X}", 1)])
        for c in range(0x110000):   # no character is in the two lists
            if sdd_note.UNSEEN.match(chr(c)): self.assertIsNone(sdd_note.HIDING.match(chr(c)), hex(c))
        self.assertEqual(sdd_note.unseen_characters("Ti\u1ebfng Vi\u1ec7t \u00a0\u2028\u2029\u3000\ufffc\ufffd\t\n"), [])

    def test_the_characters_that_draw_nothing_are_those_of_the_application(self):   # the tests of the application read the same file
        d = json.loads((HERE.parents[1] / "app/tests/support/note_unseen_cases.json").read_text(encoding="utf-8"))
        ranges = [(int(a, 16), int(b, 16)) for a, b in d["ranges"]]
        self.assertEqual([c for c in range(0x110000) if sdd_note.UNSEEN.fullmatch(chr(c))], [c for a, b in ranges for c in range(a, b + 1)])
        self.assertGreater(len(d["cases"]), 60)
        for c in d["cases"]:
            with self.subTest(c["name"]):
                self.assertEqual(sdd_note.without_unseen(c["text"]), c["without"])
                self.assertEqual(sdd_note.unseen_characters(c["text"]), [tuple(x) for x in c["counts"]])

    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {archive_evidence.GITLEAKS_VERSION} is not available")
    def test_a_key_that_such_a_character_splits_is_flagged(self):
        d = json.loads((HERE.parents[1] / "app/tests/support/note_unseen_cases.json").read_text(encoding="utf-8"))
        self.assertGreater(len(d["key_splits"]), 5)
        for c in d["key_splits"]:
            with self.subTest(c):
                key = FAKE_KEY[:c["at"]] + chr(int(c["character"][2:], 16)) + FAKE_KEY[c["at"]:]
                _, out, err = self.send(self.note(evidence=f"The log shows:\n{key}"))
                self.assertEqual(err.code, "flagged"); self.assertRegex(out, r"(?m)^\[line \d+ hidden: secret:"); self.assertNotIn("A" * 64, out)

    def test_the_secret_scan_reads_the_text_in_the_two_forms(self):
        seen = []
        def scan(data): seen.append(data.decode()); return [(1, 1, "as-written")] if "\u200b" in data.decode() else [(2, 2, "without")]
        with unittest.mock.patch.object(archive_evidence, "scan_bytes", scan):
            self.assertEqual(sdd_note.secret_flags("a\u200bb\nc"), [(1, 1, "as-written"), (2, 2, "without")])
            self.assertEqual(seen, ["a\u200bb\nc", "ab\nc"]); seen.clear()
            sdd_note.secret_flags("a plain text"); self.assertEqual(seen, ["a plain text"], "one text is scanned one time")

    def test_a_project_line_that_such_a_character_splits_is_flagged(self):
        split = PLAN_LINE.replace("plan", "pl\u200ban")
        self.assertEqual([c for _, c in self.flags(self.note(problem=split))], ["project-content"])
        self.assertEqual({c for _, c in self.flags(self.note(place=split))}, {"project-content"})
        line = "A line that the project file holds in parts."
        self.put("docs/split.md", line.replace("holds", "ho\u2060lds") + "\n")
        self.assertEqual([c for _, c in self.flags(self.note(problem=line))], ["project-content"])
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []): pv = sdd_note.preview(self.root, [self.note(problem="I \u2764\ufe0f it")])
        self.assertIn("I \u2764\ufe0f it", pv["text"], "the text that is sent keeps the character")

    def test_a_refusal_does_not_print_a_value_that_no_scan_read(self):   # L-3
        value = "Not-For-The+Log"
        path = self.note(); text = path.read_text(encoding="utf-8")
        for old, new, said in (("module: sdd", f"module: {value}", "module"), ("version: 0.2.0", f"version: {value}!", "version")):
            path.write_text(text.replace(old, new), encoding="utf-8"); err = self.send(path)[2]
            self.assertEqual(err.code, "malformed"); self.assertIn(said, str(err)); self.assertNotIn(value, str(err))
        path.write_text(text, encoding="utf-8")
        err = self.send(path, self.note(version=value))[2]
        self.assertEqual(err.code, "mixed-modules"); self.assertIn("note 2", str(err)); self.assertNotIn(value, str(err))
        for k in ("module", "version"):
            with self.assertRaises(sdd_note.Refused) as c: self.note(**{k: value + "!"})
            self.assertIn(k, str(c.exception)); self.assertNotIn(value, str(c.exception))

    def test_a_failure_of_the_disk_or_of_a_text_is_a_refusal(self):   # L-4
        path = self.note()
        with unittest.mock.patch.object(archive_evidence, "scan_bytes", side_effect=OSError(27, "File too large")):
            err = self.send(path)[2]
        self.assertEqual(err.code, "scan-unavailable"); self.assertIn("File too large", str(err))
        for k in ("place", "by", "problem", "proposal", "evidence"):
            with self.subTest(k), self.assertRaises(sdd_note.Refused) as c: self.note(**{k: "a\udce9"})
            self.assertEqual(c.exception.code, "bad-value"); self.assertIn(f"{k}: a byte is not UTF-8", str(c.exception))
        full = unittest.mock.MagicMock(); full.__enter__.return_value.write.side_effect = OSError(28, "No space left on device")
        for name, how in (("fdopen", {"return_value": full}), ("open", {"side_effect": PermissionError(13, "Permission denied")})):
            with self.subTest(name), unittest.mock.patch.object(sdd_note.os, name, **how), self.assertRaises(sdd_note.Refused) as c: self.note()
            self.assertEqual(c.exception.code, "note-not-written")
        self.assertEqual([p.name for p in path.parent.iterdir()], ["sdd-1.md"], "a write that fails leaves no file")
        shutil.rmtree(path.parent); self.put("sdd/records/notes", "a file")
        with self.assertRaises(sdd_note.Refused) as c: self.note()
        self.assertEqual(c.exception.code, "note-not-written")

    def test_an_empty_value_is_not_a_missing_value(self):   # L-5
        path = self.note()
        for v in ("", " "):
            _, out, err = self.send(path, export=v)
            self.assertEqual((err.code, out), ("bad-value", "")); self.assertIn("--export", str(err))
            err = io.StringIO()
            with contextlib.redirect_stderr(err): self.assertEqual(sdd_note.main(["send", str(path), "--root", v]), 1)
            self.assertIn("[note:bad-value]", err.getvalue()); self.assertIn("--root", err.getvalue())
        with unittest.mock.patch.object(sdd_note, "_kit_version", lambda: "9.9.9"):
            with self.assertRaises(sdd_note.Refused) as c: self.note(version="")
            self.assertEqual(c.exception.code, "bad-value"); self.assertIn("version: 9.9.9\n", self.note(version=None).read_text(encoding="utf-8"))

    def test_a_carriage_return_in_a_value_ends_a_line(self):
        self.assertIn("one\ntwo\nthree\n", self.note(problem="one\r\ntwo\rthree").read_text(encoding="utf-8"))
        for kw in ({"place": "a\rb"}, {"by": "a\rb"}, {"problem": "x\r## Problem"}):
            with self.subTest(kw), self.assertRaises(sdd_note.Refused) as c: self.note(**kw)
            self.assertEqual(c.exception.code, "bad-value")

    def test_the_modules_own_files_are_not_project_files(self):   # L-6
        line = "A line that the kit and a project file hold."
        self.put(".sdd/kit/x.md", line); self.put("docs/x.md", line); self.put(".sdd/kit/shut/a.md", line)
        shut = self.root / ".sdd/kit/shut"; mode = shut.stat().st_mode; os.chmod(shut, 0)
        try:
            with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []): pv = sdd_note.preview(self.root, [self.note(problem=line)])
        finally: os.chmod(shut, mode)
        self.assertEqual((pv["flags"], pv["unread"]), ([], []))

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
        # each character that only str.splitlines() reads as an end of a line is refused in a note: the refusal is off here
        off = unittest.mock.patch.object(sdd_note, "HIDING", re.compile("(?!)")); off.start(); self.addCleanup(off.stop)
        path = self.note(problem=f"one\u2028two\u2029three\n{PLAN_LINE}")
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
        self.assertTrue(out[-3].endswith(f"Send the file by email to {ADDRESS}."), out[-3])
        export = self.root.parent / f"{self.root.name}-way.txt"; self.addCleanup(export.unlink, missing_ok=True)
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            self.assertEqual(self.send(self.note(), export=export)[1].splitlines()[-1], f"Send the file by email to {ADDRESS}.")

    ASK = "This release names no email address for notes. Ask the operator of your installation where to send the file."

    def test_with_no_origin_the_send_gives_the_export_file_and_the_address(self):   # T-NOTE01-03, DEC-589
        path = self.note()
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            for config, last in (({"address": ADDRESS}, f"Send the file by email to {ADDRESS}."), ({"origins": {"evolve": ORIGIN}, "address": ADDRESS}, f"Send the file by email to {ADDRESS}."),
                                 ({}, self.ASK), (None, self.ASK)):
                with self.subTest(config):
                    self.config(config)
                    pv, out, err = self.send(path); self.assertIsNone(err, out)
                    self.assertNotIn("http", out); self.assertIn("names no origin repository", out)
                    lines = out.splitlines(); self.assertEqual(lines[-1], last)
                    (file,) = path.parent.glob("*.txt"); self.assertRegex(file.name, r"^sdd-[0-9a-f]{12}\.txt$")
                    self.assertIn(f"export file written: {file}", lines[-2])
                    self.assertEqual(file.read_text(encoding="utf-8"), pv["text"])
                    # the same send again: the file is there, and it is not project content
                    _, out, err = self.send(path); self.assertIsNone(err, out)
                    self.assertIn(f"the export file is there already, with this text: {file}", out); self.assertEqual(out.splitlines()[-1], last)
                    self.assertEqual(len(list(path.parent.glob("*.txt"))), 1); file.unlink()
            # another text gets another file, and a file with another content is not replaced
            self.config(None); self.send(path); path.write_text(path.read_text(encoding="utf-8").replace("twice", "two times"), encoding="utf-8")
            self.send(path); files = sorted(path.parent.glob("*.txt")); self.assertEqual(len(files), 2)
            for f in files: f.write_text("mine", encoding="utf-8")
            self.assertEqual(self.send(path)[2].code, "export-exists"); self.assertEqual({f.read_text(encoding="utf-8") for f in files}, {"mine"})
            for f in files: f.unlink()
            # --export names another place, and a flag stops the file
            named = self.root.parent / f"{self.root.name}-named.txt"; self.addCleanup(named.unlink, missing_ok=True)
            self.assertIsNone(self.send(path, export=named)[2]); self.assertEqual(list(path.parent.glob("*.txt")), []); self.assertTrue(named.is_file())
            self.assertEqual(self.send(self.note(problem=PLAN_LINE))[2].code, "flagged"); self.assertEqual(list(path.parent.glob("*.txt")), [])
        self.assertEqual(self.calls, [], "the tool made a request")

    def test_the_name_of_the_export_file_holds_nothing_of_the_note_files_name(self):   # the name goes out with the file (T-NOTE01-03)
        path = self.note(); renamed = path.with_name("Example Client merger plan.md"); path.rename(renamed); self.config({"address": ADDRESS})
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []):
            pv, out, err = self.send(renamed)
        self.assertIsNone(err, out)
        (file,) = renamed.parent.glob("*.txt")
        self.assertEqual(file.name, f"sdd-{hashlib.sha256(pv['text'].encode('utf-8')).hexdigest()[:12]}.txt")

    def test_the_default_export_leaves_no_way_out_of_the_repository(self):
        out_dir = Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, out_dir, ignore_errors=True)
        path = self.note(); moved = self.root / "a.md"; moved.write_text(path.read_text(encoding="utf-8"), encoding="utf-8")
        shutil.rmtree(path.parent); os.symlink(out_dir, path.parent); self.config(None)
        with unittest.mock.patch.object(sdd_note, "secret_flags", lambda t: []), unittest.mock.patch.object(sdd_note, "content_digests", lambda *a: (set(), set(), [])):
            self.assertEqual(self.send(moved)[2].code, "path-through-link")
        self.assertEqual(list(out_dir.iterdir()), [])

    def test_the_release_configuration_is_read_beside_the_tool_and_checked(self):   # T-NOTE01-03
        good = {"origins": {"sdd": ORIGIN}, "address": ADDRESS}
        self.assertEqual(sdd_note.read_config(json.dumps(good)), good)
        self.assertEqual(sdd_note.read_config("{}"), {"origins": {}, "address": None})
        bad = ["", "[]", "null", '{"origin": {}}', '{"origins": []}', '{"origins": {"SDD": "https://code.example.com/x"}}', '{"address": ["notes@example.com"]}']
        bad += [json.dumps({"origins": {"sdd": o}}) for o in ("http://code.example.com/x", "https://code.example.com", "https://code.example.com/", ORIGIN + "/", ORIGIN + "?a=1", ORIGIN + "#a",
                                                              "https://u:p@code.example.com/x", "javascript:alert(1)", ORIGIN + "\n", "https://code.example.com/x y", 1, None)]
        for raw in bad:
            with self.subTest(raw), self.assertRaises(ValueError) as c: sdd_note.read_config(raw)
            self.assertNotIn("example.com", str(c.exception), "a refusal does not show the value")
        unittest.mock.patch.stopall()   # from here the tool reads its real place
        for raw, code in ((b'{"address": "notes"}', "release-config"), (b"\xff", "release-config")):
            (self.root / "c.json").write_bytes(raw)
            with self.assertRaises(sdd_note.Refused) as c: sdd_note.release_config(self.root / "c.json")
            self.assertEqual(c.exception.code, code)
        self.assertEqual(sdd_note.release_config(self.root / "none.json"), {"origins": {}, "address": None})
        with unittest.mock.patch.object(sdd_note, "HERE", self.root):
            (self.root / sdd_note.CONFIG).write_text(json.dumps(good), encoding="utf-8"); self.assertEqual(sdd_note.release_config(), good)
            (self.root / sdd_note.CONFIG).write_text("{", encoding="utf-8")
            _, out, err = self.send(self.note(), export=self.root / "x.txt")
            self.assertEqual((err.code, out), ("release-config", ""), "refused before the preview, which the person would read for nothing"); self.assertFalse((self.root / "x.txt").exists())

    def test_one_email_address_as_the_application_reads_it(self):
        cases = json.loads((HERE.parents[1] / "app/tests/support/note_address_cases.json").read_text(encoding="utf-8"))
        for a in cases["accepted"]:
            with self.subTest(a): self.assertEqual(sdd_note.read_config(json.dumps({"address": a}))["address"], a)
        for a in cases["refused"]:
            with self.subTest(a), self.assertRaises(ValueError): sdd_note.read_config(json.dumps({"address": a}))

    def test_the_repository_holds_no_release_configuration(self):   # REQ-NOTE-02: the address is a value of the release
        root = HERE.parents[1]
        self.assertEqual([f for f in git(root, "ls-files").splitlines() if f.endswith(sdd_note.CONFIG)], [])
        self.assertFalse(hasattr(sdd_note, "ORIGINS"))
        self.assertNotRegex((HERE / "sdd_note.py").read_text(encoding="utf-8"), r"https://github\.com|[a-z]@[a-z]")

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

    def test_malformed_and_mixed_refuse(self):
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
        gate = (HERE.parents[1] / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.assertEqual(set(re.findall(r"GITLEAKS_VERSION: *([0-9.]+)", gate)), {archive_evidence.GITLEAKS_VERSION})
        self.assertEqual(archive_evidence.RULES, HERE.parents[1] / kit_release.RULES, "the scan reads the rules the release ships")
        import hashlib
        self.assertEqual(hashlib.sha256(archive_evidence.RULES.read_bytes()).hexdigest(), archive_evidence.RULES_SHA256)
        self.assertIn("sdd_note.py", __import__("sdd_init").TOOLS, "the release ships sdd_note.py")


if __name__ == "__main__":
    unittest.main(defaultTest=["Notes"])
