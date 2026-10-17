#!/usr/bin/env python3
"""Fixture tests for records_archive.py (DEC-155 (a), (d)): closed progress rows move verbatim into
sdd/records/archive/ with the file's SHA-256 in MANIFEST.md and one carry row listing what is open; every refusal
writes nothing; the standing register's change log moves the same way. Works in a temporary directory with a minimal
records layout, never on the working repository.

  python3 -m unittest sdd/tools/test_records_archive.py
"""
import contextlib, datetime, hashlib, io, os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import records_archive as ra

TZ = datetime.timezone(datetime.timedelta(hours=7))
NOW = datetime.datetime(2026, 10, 17, 14, 15, tzinfo=TZ)
ACTOR = "Claude (implementer per DEC-041)"
TABLE = "| ID | Time | Task / subject | Status | Reporter | Evidence and notes |\n|---|---|---|---|---|---|\n"
HEAD = "---\nid: REC-TEST\nkind: progress-log\n---\n\n# Progress log\n\nRules\n- fixture\n\n" + TABLE
DECISIONS = ("# Decisions\n\n| ID | Time | Decision | By | Source |\n|---|---|---|---|---|\n"
             "| DEC-001 | 2026-08-01 08:00 +07 | **Fixture.** pending:F | Tester | fixture |\n")
STANDING = ("# Standing register\n\n## 1. In force\n\n- DEC-001 fixture\n\n## Change log\n\n| Date | Change | By |\n|---|---|---|\n"
            "| 2026-08-01 | Register created | Tester |\n| 2026-09-01 | DEC-001 registered \\| noted | Tester |\n\n## Appendix\n\nkept\n")


def row(n, t, subject, notes="-"):
    return f"| PRG-{n:03d} | {t} | {subject} | reported complete | Tester | {notes} |"


ROWS = [row(1, "2026-08-01 09:00 +07", "session:start - fixture", "pending:A pending:B"),
        row(2, "2026-08-02 10:00 +07", "work with a literal \\| pipe", "resolves:A pending:D pending:G"),
        row(3, "2026-08-31 23:00 +07", "session:end - fixture", "next: more"),
        row(4, "2026-09-01 09:00 +07", "session:end - one-row session started 2026-09-01 08:00 +07", "resolves:B pending:C"),
        row(5, "2026-09-02 09:00 +07", "work", "resolves:D"),
        row(6, "2026-10-01 09:00 +07", "session:start - this month", "pending:E"),
        row(7, "2026-10-02 09:00 +07", "work", "-")]


class Archive(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-records-archive-"))
        self.root = self.tmp / "repo"
        rec = self.root / "sdd/records"; rec.mkdir(parents=True)
        (self.root / "sdd/sdd.toml").write_text('[paths]\nprogress = "sdd/records/progress.md"\nstanding = "sdd/records/standing.md"\n'
                                                'decisions = "sdd/records/decisions.md"\n', encoding="utf-8")
        (rec / "decisions.md").write_text(DECISIONS, encoding="utf-8")
        (rec / "standing.md").write_text(STANDING, encoding="utf-8")
        self.progress(ROWS)
        self.arch = rec / "archive"

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def progress(self, rows):
        (self.root / "sdd/records/progress.md").write_bytes((HEAD + "".join(r + "\n" for r in rows)).encode())

    def read(self, rel): return (self.root / rel).read_bytes().decode()

    def snapshot(self):
        return {p.relative_to(self.root).as_posix(): p.read_bytes() for p in sorted(self.root.rglob("*")) if p.is_file()}

    def run_tool(self, *argv, now=NOW):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out): code = ra.main(list(argv), root=self.root, now=now)
        return code, out.getvalue()

    def move(self, month, now=NOW):
        code, out = self.run_tool("progress", "--month", month, "--actor", ACTOR, now=now)
        self.assertEqual(code, 0, out)
        return out

    def refused(self, *argv, needle, now=NOW):
        before = self.snapshot()
        code, out = self.run_tool(*argv, now=now)
        self.assertEqual(code, 2, out)
        self.assertRegex(out, needle)
        self.assertEqual(self.snapshot(), before, "a refusal wrote something")

    def manifest(self):
        lines = self.read("sdd/records/archive/MANIFEST.md").split("\n")
        return {c[0]: c for l in lines if l.startswith("| ") and not l.startswith("| File ") for c in [ra.sdd_config.cells(l)]}

    def test_dry_run_writes_nothing(self):   # through the command line and SDD_ROOT, on the real clock
        before = self.snapshot()
        for argv in (["progress", "--month", "2026-08", "--actor", ACTOR, "--dry-run"], ["standing-changelog", "--month", "2026-10", "--dry-run"]):
            r = subprocess.run([sys.executable, "-B", str(HERE / "records_archive.py"), *argv], capture_output=True, text=True,
                               env={**os.environ, "SDD_ROOT": str(self.root)}, timeout=60)
            self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
            self.assertIn("dry run", r.stdout)
        self.assertEqual(self.snapshot(), before)
        self.assertFalse(self.arch.exists())

    def test_current_and_future_month_refused(self):
        self.progress(ROWS[5:])   # only October rows: they are the first rows, so only the clock refuses
        self.refused("progress", "--month", "2026-10", "--actor", ACTOR, needle=r"not before the current month 2026-10")
        self.refused("progress", "--month", "2026-11", "--actor", ACTOR, needle=r"not before the current month")

    def test_open_session_at_month_end_refused(self):
        self.progress(ROWS[:2] + [row(3, "2026-08-31 23:00 +07", "work, no end marker")] + ROWS[3:])
        self.refused("progress", "--month", "2026-08", "--actor", ACTOR, needle=r"last session marker of 2026-08 is PRG-001's session:start")

    def test_lock_refused(self):
        (self.root / ".sdd").mkdir(); (self.root / ".sdd/session.lock").write_text("live\n")
        self.refused("progress", "--month", "2026-08", "--actor", ACTOR, needle=r"\.sdd/session\.lock exists")

    def test_month_not_first_and_existing_archive_refused(self):
        self.refused("progress", "--month", "2026-09", "--actor", ACTOR, needle=r"PRG-001 \(2026-08\) comes before")
        self.arch.mkdir(); (self.arch / "progress-2026-08.md").write_text("x\n")
        self.refused("progress", "--month", "2026-08", "--actor", ACTOR, needle=r"progress-2026-08\.md already exists")
        self.refused("progress", "--month", "2026-8", "--actor", ACTOR, needle=r"YYYY-MM")
        self.refused("progress", "--month", "2026-08", "--actor", "a | b", needle=r"--actor")

    def test_round_trip_preserves_bytes_and_order(self):
        original = self.read("sdd/records/progress.md")
        out = self.move("2026-08")
        self.assertIn("verified", out)
        text = self.read("sdd/records/archive/progress-2026-08.md")
        lines = text.split("\n")
        self.assertEqual(lines[:2], ["# Progress archive 2026-08", ""])
        for need in ("moved verbatim from sdd/records/progress.md", "DEC-155", "MANIFEST.md"): self.assertIn(need, lines[2])
        self.assertEqual(lines[3], "")
        self.assertEqual(text, "\n".join(lines[:4]) + "\n" + TABLE + "".join(r + "\n" for r in ROWS[:3]))
        after = self.read("sdd/records/progress.md")
        self.assertTrue(after.startswith(HEAD + "".join(r + "\n" for r in ROWS[3:])), after)
        self.assertEqual(after.count("\n"), original.count("\n") - 3 + 1)
        moved = [l for l in text.split("\n") if l.startswith("| PRG-")]
        kept = [l for l in after.split("\n") if l.startswith("| PRG-")][:-1]
        self.assertEqual(moved + kept, ROWS)

    def test_manifest_hash_matches_file(self):
        self.move("2026-08")
        m = self.read("sdd/records/archive/MANIFEST.md").split("\n")
        self.assertEqual(m[0], "# Records archive manifest"); self.assertEqual(m[1], ""); self.assertEqual(m[3], "")
        self.assertEqual(m[4:6], ["| File | Rows | First | Last | SHA-256 | Moved |", "|---|---|---|---|---|---|"])
        digest = hashlib.sha256((self.arch / "progress-2026-08.md").read_bytes()).hexdigest()
        self.assertEqual(self.manifest()["progress-2026-08.md"], ["progress-2026-08.md", "3", "PRG-001", "PRG-003", digest, "2026-10-17 14:15 +07"])

    def test_carry_row_lists_open_items_and_has_the_next_id(self):
        self.move("2026-08")
        digest = self.manifest()["progress-2026-08.md"][4]
        carry = self.read("sdd/records/progress.md").rstrip("\n").split("\n")[-1]
        self.assertEqual(carry, f"| PRG-008 | 2026-10-17 14:15 +07 | archive: PRG-001 to PRG-003 moved verbatim to "
                                f"sdd/records/archive/progress-2026-08.md (SHA-256 {digest}, DEC-155) | reported complete | {ACTOR} | open: F, G, C, E |")

    def test_second_month_appends_to_the_manifest_and_counts_earlier_archives(self):
        self.move("2026-08")
        with open(self.root / "sdd/records/progress.md", "a", encoding="utf-8") as f: f.write(row(9, "2026-10-17 15:00 +07", "work", "pending:H") + "\n")
        self.move("2026-09", now=NOW + datetime.timedelta(hours=1))
        m = self.read("sdd/records/archive/MANIFEST.md")
        self.assertEqual(m.count("# Records archive manifest"), 1)
        self.assertEqual(list(self.manifest()), ["progress-2026-08.md", "progress-2026-09.md"])
        self.assertEqual(self.manifest()["progress-2026-09.md"][1:4], ["2", "PRG-004", "PRG-005"])
        carry = self.read("sdd/records/progress.md").rstrip("\n").split("\n")[-1]
        self.assertTrue(carry.startswith("| PRG-010 | 2026-10-17 15:15 +07 | archive: PRG-004 to PRG-005 moved verbatim"), carry)
        self.assertTrue(carry.endswith("| open: F, G, C, E, H |"), carry)   # G was opened in the August archive
        kept = [l for l in self.read("sdd/records/progress.md").split("\n") if l.startswith("| PRG-")]
        self.assertEqual([l.split(" | ")[0] for l in kept], ["| PRG-006", "| PRG-007", "| PRG-008", "| PRG-009", "| PRG-010"])

    def test_standing_changelog_move(self):
        code, out = self.run_tool("standing-changelog", "--month", "2026-10")
        self.assertEqual(code, 0, out)
        text = self.read("sdd/records/archive/standing-changelog-2026-10.md")
        lines = text.split("\n")
        self.assertEqual(lines[:2], ["# Standing register change log, archived 2026-10", ""])
        for need in ("verbatim", "DEC-155", "MANIFEST.md"): self.assertIn(need, lines[2])
        self.assertEqual(text, "\n".join(lines[:4]) + "\n" + STANDING.split("## Change log\n\n")[1].split("\n\n## Appendix")[0] + "\n")
        self.assertEqual(self.read("sdd/records/standing.md"), STANDING.split("## Change log")[0] + "## Change log\n\nArchived to "
                         "sdd/records/archive/standing-changelog-2026-10.md (DEC-155); later changes are in git history.\n\n## Appendix\n\nkept\n")
        digest = hashlib.sha256(text.encode()).hexdigest()
        self.assertEqual(self.manifest()["standing-changelog-2026-10.md"], ["standing-changelog-2026-10.md", "2", "-", "-", digest, "2026-10-17 14:15 +07"])
        self.refused("standing-changelog", "--month", "2026-10", needle=r"already exists")


if __name__ == "__main__":
    unittest.main()
