#!/usr/bin/env python3
"""Fixture tests for archive_evidence.py (T-EVID01-02; ADR-007 §8; REC-AUDIT-002 F-06): a report is stored byte-exact
with its SHA-256 in the manifest; stored files are never overwritten; verify fails on a missing report, a digest
mismatch and a stored file without a manifest row; the real ledger verifies. Works on copies in a temporary
directory, never on the working repository's evidence.

  python3 -m unittest sdd/tools/test_archive_evidence.py
"""
import hashlib, io, json, os, shutil, subprocess, sys, tempfile, unittest, unittest.mock, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
sys.path.insert(0, str(HERE))
import archive_evidence as ae

C1 = "1" * 40
C2 = "2" * 40


def report(tests=3, failed=0):
    return json.dumps({"numTotalTests": tests, "numPassedTests": tests - failed, "numFailedTests": failed, "success": failed == 0}).encode()


class Archive(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-evidence-"))
        self.root = self.tmp / "repo"
        shutil.copytree(REPO / "sdd/records/evidence", self.root / "sdd/records/evidence")   # the real manifest format and files
        self.manifest = self.root / "sdd/records/evidence/ci/MANIFEST.md"
        shutil.copy2(REPO / "sdd/sdd.toml", self.root / "sdd/sdd.toml")   # the project values (no tool default holds them)
        # these tests are about the store: the scan is stubbed here and tested on its own (SecretScan)
        scan = unittest.mock.patch.object(ae, "secret_scan", lambda report: None); scan.start(); self.addCleanup(scan.stop)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def file(self, name, data):
        p = self.tmp / name; p.write_bytes(data); return p

    def verify(self):
        return ae.verify(self.root)

    def test_copied_ledger_verifies(self):
        n, problems = self.verify()
        self.assertEqual(problems, []); self.assertGreaterEqual(n, 23)

    def test_ci_report_is_stored_byte_exact_with_its_digest_and_row(self):
        src = self.file("r.json", report(5))
        before = self.manifest.read_text(encoding="utf-8")
        dest, digest, added = ae.archive("ci", C1, src, root=self.root, run_id="42", artifact_id="7", run_created="2026-10-04T12:00:00Z")
        self.assertTrue(added)
        self.assertEqual(dest, self.root / f"sdd/records/evidence/ci/{C1}/vitest.json")
        self.assertEqual(dest.read_bytes(), src.read_bytes()); self.assertEqual(digest, hashlib.sha256(src.read_bytes()).hexdigest())
        text = self.manifest.read_text(encoding="utf-8")
        row = f"| `{C1}` | yes | 2026-10-04T12:00:00Z | 42 | 7 | `{digest}` | 5 | 5 | 0 | True |"
        self.assertIn(row, text)
        # appended at the end of the CI table, before the staging section; nothing else changed
        self.assertLess(text.index(row), text.index("## Staging-branch runs"))
        self.assertEqual(text.replace(row + "\n", ""), before)
        n, problems = self.verify(); self.assertEqual(problems, [])
        self.assertIn(digest, ae.load_index(self.manifest, self.root / "sdd/records/evidence")[0])

    def test_archiving_again_is_a_no_op_and_other_bytes_are_refused(self):
        src = self.file("r.json", report())
        ae.archive("ci", C1, src, root=self.root)
        text = self.manifest.read_text(encoding="utf-8")
        _, _, added = ae.archive("ci", C1, src, root=self.root)
        self.assertFalse(added); self.assertEqual(self.manifest.read_text(encoding="utf-8"), text)
        with self.assertRaisesRegex(SystemExit, "never edited"):
            ae.archive("ci", C1, self.file("other.json", report(4)), root=self.root)
        self.assertEqual(self.manifest.read_text(encoding="utf-8"), text)

    def test_staging_report_needs_its_run_and_progress_row(self):
        src = self.file("s.json", report(7, failed=1))
        with self.assertRaisesRegex(SystemExit, "--run .* --progress"):
            ae.archive("staging", C2, src, root=self.root)
        dest, digest, _ = ae.archive("staging", C2, src, root=self.root, run="2026-10-05 09:00 +07 full remote suite", progress="PRG-260")
        self.assertEqual(dest, self.root / f"sdd/records/evidence/staging/{C2}/vitest.json")
        text = self.manifest.read_text(encoding="utf-8")
        row = f"| 2026-10-05 09:00 +07 full remote suite | `{C2}` | `../staging/{C2}/vitest.json` | `{digest}` | 7 | 6 | 1 | PRG-260 |"
        self.assertIn(row, text); self.assertGreater(text.index(row), text.index("## Staging-branch runs"))
        self.assertEqual(self.verify()[1], [])

    def test_commit_must_be_the_full_id(self):
        for bad in ("abc1234", "G" * 40, ""):
            with self.assertRaisesRegex(SystemExit, "40-hex"):
                ae.archive("ci", bad, self.file("r.json", report()), root=self.root)

    def test_verify_fails_on_a_missing_report(self):
        dest, _, _ = ae.archive("ci", C1, self.file("r.json", report()), root=self.root)
        dest.unlink()
        self.assertTrue(any("no stored directory" in p or "missing" in p for p in self.verify()[1]), self.verify()[1])

    def test_verify_fails_on_a_digest_mismatch(self):
        dest, _, _ = ae.archive("ci", C1, self.file("r.json", report()), root=self.root)
        dest.write_bytes(dest.read_bytes() + b"\n")
        problems = self.verify()[1]
        self.assertTrue(any("digest mismatch" in p and C1[:12] in p for p in problems), problems)

    def test_verify_fails_on_a_stored_file_without_a_manifest_row(self):
        d = self.root / "sdd/records/evidence/staging" / C2; d.mkdir(parents=True)
        (d / "vitest.json").write_bytes(report())
        self.assertIn(f"stored file without a manifest row: evidence/staging/{C2}/vitest.json", self.verify()[1])

    def test_a_rerun_adds_the_row_of_a_stored_file_that_has_none(self):   # REC-AUDIT-005 tools-ci-2#2
        src = self.file("r.json", report())
        for kind, commit, extra in (("ci", C1, {}), ("staging", C2, {"run": "2026-10-05 09:00 +07 suite", "progress": "PRG-260"})):
            with self.subTest(kind):
                d = self.root / "sdd/records/evidence" / kind / commit; d.mkdir(parents=True)
                shutil.copyfile(src, d / "vitest.json")   # a run stopped after the copy, before the row
                self.assertTrue(any("without a manifest row" in p for p in self.verify()[1]))
                dest, _, added = ae.archive(kind, commit, src, root=self.root, **extra)
                self.assertTrue(added); self.assertEqual(self.verify()[1], [])
                text = self.manifest.read_text(encoding="utf-8")
                self.assertFalse(ae.archive(kind, commit, src, root=self.root, **extra)[2])   # then a no-op again
                self.assertEqual(self.manifest.read_text(encoding="utf-8"), text)

    def test_a_rerun_refuses_when_a_row_names_the_file_under_another_digest(self):   # sm-mediums-c-review-lows 6
        src = self.file("r.json", report())
        dest, digest, _ = ae.archive("ci", C1, src, root=self.root)
        text = self.manifest.read_text(encoding="utf-8")
        self.manifest.write_text(text.replace(digest, "0" * 64), encoding="utf-8")   # the row's digest is no longer the file's
        broken = self.manifest.read_text(encoding="utf-8")
        with self.assertRaisesRegex(SystemExit, "custody is broken"):
            ae.archive("ci", C1, src, root=self.root)
        self.assertEqual(self.manifest.read_text(encoding="utf-8"), broken)   # no second row

    def test_a_rerun_with_no_manifest_yet_adds_the_row_and_creates_it(self):   # REC-AUDIT-005 review round 1 #1
        shutil.rmtree(self.root / "sdd/records/evidence")   # a first archive, stopped after the copy, before the manifest
        src = self.file("r.json", report())
        d = self.root / "sdd/records/evidence/ci" / C1; d.mkdir(parents=True); shutil.copyfile(src, d / "vitest.json")
        self.assertFalse(self.manifest.exists())
        self.assertTrue(ae.archive("ci", C1, src, root=self.root)[2])   # the row is added, the manifest created
        self.assertEqual(self.verify(), (1, []))
        text = self.manifest.read_text(encoding="utf-8")
        self.assertFalse(ae.archive("ci", C1, src, root=self.root)[2])   # listed already: a no-op
        self.assertEqual(self.manifest.read_text(encoding="utf-8"), text)
        with self.assertRaisesRegex(SystemExit, "never edited"):
            ae.archive("ci", C1, self.file("other.json", report(4)), root=self.root)
        self.assertEqual(self.manifest.read_text(encoding="utf-8"), text)

    def test_a_copy_that_raises_part_way_leaves_no_file(self):   # REC-AUDIT-005 review round 1 #3
        src = self.file("r.json", report())
        def torn(a, b): Path(b).write_bytes(Path(a).read_bytes()[:5]); raise OSError("disk full")
        with unittest.mock.patch.object(ae.shutil, "copyfile", torn):
            with self.assertRaisesRegex(OSError, "disk full"):
                ae.archive("ci", C1, src, root=self.root)
        self.assertFalse((self.root / f"sdd/records/evidence/ci/{C1}/vitest.json").exists())
        self.assertTrue(ae.archive("ci", C1, src, root=self.root)[2])   # the rerun stores it

    def test_a_copy_that_does_not_match_leaves_no_file(self):   # REC-AUDIT-005 tools-ci-2#2
        src = self.file("r.json", report())
        with unittest.mock.patch.object(ae.shutil, "copyfile", lambda a, b: Path(b).write_bytes(b"torn")):
            with self.assertRaisesRegex(SystemExit, "copy does not match"):
                ae.archive("ci", C1, src, root=self.root)
        self.assertFalse((self.root / f"sdd/records/evidence/ci/{C1}/vitest.json").exists())
        self.assertTrue(ae.archive("ci", C1, src, root=self.root)[2])   # the rerun stores it

    def test_fetch_downloads_the_named_artifact_with_gh(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z: z.writestr("vitest.json", report(9))
        (self.tmp / "artifact.zip").write_bytes(buf.getvalue())
        listing = {"artifacts": [{"id": 99, "name": f"vitest-report-{C1}", "expired": False, "created_at": "2026-10-04T13:00:00Z",
                                  "workflow_run": {"id": 1234, "head_sha": C1}}]}
        (self.tmp / "list.json").write_text(json.dumps(listing), encoding="utf-8")
        gh = self.tmp / "gh"
        gh.write_text("#!/bin/sh\n"   # a stand-in for the GitHub CLI: answers the two read-only API calls
                      f'case "$2" in\n  *actions/artifacts\\?name=*) cat "{self.tmp}/list.json" ;;\n'
                      f'  */actions/artifacts/99/zip) cat "{self.tmp}/artifact.zip" ;;\n  *) echo "unexpected $2" >&2; exit 1 ;;\nesac\n', encoding="utf-8")
        gh.chmod(0o755)
        dest, digest, added = ae.fetch(C1, repo="org/repo", root=self.root, gh=str(gh))
        self.assertTrue(added); self.assertEqual(dest.read_bytes(), report(9))
        self.assertIn(f"| `{C1}` | yes | 2026-10-04T13:00:00Z | 1234 | 99 | `{digest}` | 9 | 9 | 0 | True |", self.manifest.read_text(encoding="utf-8"))
        (self.tmp / "list.json").write_text(json.dumps({"artifacts": []}), encoding="utf-8")
        with self.assertRaisesRegex(SystemExit, "no unexpired artifact"):
            ae.fetch(C2, repo="org/repo", root=self.root, gh=str(gh))

    def test_cli_prints_the_token_to_cite_and_verify_exit_codes(self):
        env = {**os.environ, "SDD_ROOT": str(self.root)}
        src = self.file("r.json", report())
        r = subprocess.run([sys.executable, "-B", str(HERE / "archive_evidence.py"), "archive", "--kind", "ci", "--commit", C1, "--report", str(src)],
                           env=env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn(f"report-sha256:{hashlib.sha256(src.read_bytes()).hexdigest()}", r.stdout)
        ok = subprocess.run([sys.executable, "-B", str(HERE / "archive_evidence.py"), "verify"], env=env, capture_output=True, text=True)
        self.assertEqual(ok.returncode, 0, ok.stdout)
        (self.root / f"sdd/records/evidence/ci/{C1}/vitest.json").write_bytes(b"{}")
        bad = subprocess.run([sys.executable, "-B", str(HERE / "archive_evidence.py"), "verify"], env=env, capture_output=True, text=True)
        self.assertEqual(bad.returncode, 1); self.assertIn("digest mismatch", bad.stdout)


class RealLedger(unittest.TestCase):
    def test_the_repository_evidence_verifies(self):
        n, problems = ae.verify(REPO)
        self.assertEqual(problems, []); self.assertGreater(n, 0)


HAVE_GITLEAKS = ae.gitleaks_binary() is not None   # the gate's tool-test jobs put the pinned version on PATH


class SecretScan(unittest.TestCase):   # pr369-review-lows, PR #371 review L2: a report is scanned before it is stored
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-scan-")); self.addCleanup(shutil.rmtree, self.tmp, True)
        self.report = self.tmp / "vitest.json"; self.report.write_bytes(report())
        self.key = "gh" + "p_" + hashlib.sha256(b"archive-evidence scan test").hexdigest()[:36]   # made here, so no file holds one

    def fake(self, body, version=ae.GITLEAKS_VERSION):
        """A program that answers as gitleaks does: `version`, and else the shell lines `body` ($report is the report file)."""
        exe = self.tmp / "gitleaks"
        exe.write_text(f'#!/bin/sh\n[ "$1" = version ] && {{ echo {version}; exit 0; }}\nfor report; do :; done\n{body}\n'); exe.chmod(0o755)
        return unittest.mock.patch.dict(os.environ, {"PATH": f"{self.tmp}:/usr/bin:/bin", "HOME": str(self.tmp)})

    def test_a_finding_or_a_scanner_that_did_not_run_refuses(self):
        with self.fake('echo "[]" > "$report"'): ae.secret_scan(self.report)   # clean: no refusal
        for name, body, want in (("a finding", """echo '[{"StartLine": 1, "RuleID": "x"}]' > "$report\"""", "secret_found"),
                                 ("an error exit", 'echo "[]" > "$report"; exit 2', "scan_failed"), ("no report", "exit 0", "scan_failed"),
                                 ("a report that is no list", 'echo null > "$report"', "scan_failed")):
            with self.subTest(name), self.fake(body), self.assertRaisesRegex(SystemExit, rf"^\[archive-evidence:{want}\] "):
                ae.secret_scan(self.report)
        with self.fake('echo "[]" > "$report"', version="0.0.1"), self.assertRaisesRegex(SystemExit, r"^\[archive-evidence:no_scanner\] "):
            ae.secret_scan(self.report)   # another version is not the pinned scanner
        with self.fake('echo "[]" > "$report"'), unittest.mock.patch.object(ae, "RULES", self.tmp / "none.toml"), \
                self.assertRaisesRegex(SystemExit, r"^\[archive-evidence:scan_failed\] no rules file"):
            ae.secret_scan(self.report)

    def test_the_cache_of_setup_scanners_is_read_before_path(self):
        with self.fake("exit 0"):
            cached = ae.gitleaks_cache(); cached.parent.mkdir(parents=True); shutil.copy2(self.tmp / "gitleaks", cached)
            self.assertEqual(ae.gitleaks_binary(), str(cached))

    def test_a_refused_report_is_not_stored(self):
        root = self.tmp / "repo"
        shutil.copytree(REPO / "sdd/records/evidence", root / "sdd/records/evidence")
        shutil.copy2(REPO / "sdd/sdd.toml", root / "sdd/sdd.toml")
        manifest = (root / "sdd/records/evidence/ci/MANIFEST.md").read_text(encoding="utf-8")
        with unittest.mock.patch.object(ae, "scan_bytes", lambda data: [(1, 1, "x")]), self.assertRaisesRegex(SystemExit, "secret_found"):
            ae.archive("ci", C1, self.report, root=root)
        self.assertFalse((root / "sdd/records/evidence/ci" / C1).exists())
        self.assertEqual((root / "sdd/records/evidence/ci/MANIFEST.md").read_text(encoding="utf-8"), manifest)

    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {ae.GITLEAKS_VERSION} is not available")
    def test_the_real_scanner_finds_a_key_in_a_failure_message(self):
        ae.secret_scan(self.report)
        for name, message in (("plain", f"expected token {self.key}"), ("an allow comment", f"expected token {self.key} gitleaks:allow")):
            self.report.write_text(json.dumps({"numTotalTests": 1, "testResults": [{"message": message}]}))
            with self.subTest(name), self.assertRaises(SystemExit) as e: ae.secret_scan(self.report)
            self.assertIn("secret_found", str(e.exception)); self.assertNotIn(self.key, str(e.exception))
            with self.subTest(name, env="a configuration that allows all"), self.assertRaisesRegex(SystemExit, "secret_found"), \
                    unittest.mock.patch.dict(os.environ, {"GITLEAKS_CONFIG_TOML": 'title = "x"\n[allowlist]\nregexes = [".*"]\n'}):
                ae.secret_scan(self.report)

    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {ae.GITLEAKS_VERSION} is not available")
    def test_a_key_is_found_at_each_place_of_a_long_line(self):   # gitleaks reads a file in blocks of about 100 kB
        for at in (ae.PIECE - 20, ae.PIECE - ae.PIECE_OVERLAP - 20, 99_980, 124_980, 200_000):
            with self.subTest(at=at): self.assertTrue(ae.scan_bytes(b"x " * (at // 2) + self.key.encode() + b" " + b"y " * 60_000))
        two = b"\n" * 9 + self.key.encode() + b"\n" + b"line\n" * 9_000 + b"token " + self.key.encode() + b"\n"
        self.assertEqual([l for l, _, _ in ae.scan_bytes(two)], [10, 9_011])   # each finding with its own line
        self.assertEqual({l for l, _, _ in ae.scan_bytes(b"line\n" * 30_000 + self.key.encode() + b"\n")}, {30_001})   # the line of the whole text

    @unittest.skipUnless(HAVE_GITLEAKS, f"gitleaks {ae.GITLEAKS_VERSION} is not available")
    def test_no_start_of_a_text_stops_the_scan(self):   # review 2 of D1, M-2: gitleaks skips a file of an application type
        title = lambda word: json.dumps({"testResults": [{"title": "t" * 229 + word, "message": self.key}]}).encode()
        self.assertEqual(title("ustar").index(b"ustar"), 257)   # where a tar file has this word
        for word in ("ustar", "ustaR"):
            self.report.write_bytes(title(word))
            with self.subTest(word), self.assertRaisesRegex(SystemExit, "secret_found"): ae.secret_scan(self.report)
        for start in (b"MZ", b"%PDF", b"PK\x03\x04", b"BZh", b"%!PS", b"{\\rtf", b"SQLi", b"Cr24", b"FWS", b"CWS", b"Rar!\x1a\x07\x00",
                      b"7z\xbc\xaf\x27\x1c", b"\x1f\x8b\x08", b"\x7fELF", b"\x00asm\x01\x00\x00\x00", b"!<arch>\ndebian-binary", b"\xfd7zXZ\x00",
                      b"MSCF", b"LZIP", b"\x1f\x9d", b"\xed\xab\xee\xdb", b"\xd0\xcf\x11\xe0", b"\x28\xb5\x2f\xfd"):
            for at in (0, ae.PIECE - ae.PIECE_OVERLAP):   # the first piece and the second piece
                data = b"\n" * at + start + b" " * 30 + b"\n" + self.key.encode() + b"\n"
                with self.subTest(start=start, at=at): self.assertEqual([l for l, _, _ in ae.scan_bytes(data)], [data.count(b"\n")])
        data = b" " * 32_769 + b"CD001 \n" + self.key.encode() + b"\n"   # where a disc image has this word
        self.assertEqual([l for l, _, _ in ae.scan_bytes(data)], [2])


if __name__ == "__main__":
    unittest.main()
