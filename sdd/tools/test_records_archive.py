#!/usr/bin/env python3
"""Fixture tests for records_archive.py (DEC-155 (a), (d)): closed progress rows move verbatim into
sdd/records/archive/ with the file's SHA-256 in MANIFEST.md and one carry row listing what is open; every refusal
writes nothing; the standing register's change log moves the same way. Works in a temporary directory with a minimal
records layout, never on the working repository.

  python3 -m unittest sdd/tools/test_records_archive.py
"""
import contextlib, datetime, hashlib, io, os, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path
from unittest import mock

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
        row(4, "2026-09-01 09:00 +07", "session:end - implementer session, started 2026-09-01 08:00 +07: fixture", "resolves:B pending:C"),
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

    def test_a_month_without_session_markers_moves(self):   # a carry row alone in its month blocked every later month
        self.progress(ROWS[:3])
        self.move("2026-08", now=datetime.datetime(2026, 9, 1, 9, 0, tzinfo=TZ))   # carry row PRG-004, alone in 2026-09
        with open(self.root / "sdd/records/progress.md", "a", encoding="utf-8") as f:
            f.write(row(5, "2026-10-01 09:00 +07", "session:end - implementer session, started 2026-10-01 08:00 +07: work", "next: more") + "\n")
        self.move("2026-09")
        self.assertEqual(self.manifest()["progress-2026-09.md"][1:4], ["1", "PRG-004", "PRG-004"])

    def lock(self, text):
        (self.root / ".sdd").mkdir(exist_ok=True); (self.root / ".sdd/session.lock").write_text(text + "\n")

    def test_lock_of_a_session_open_across_the_month_end_or_malformed_refused(self):
        for started in ("2026-08-31 22:00 +07", "2026-07-30 09:00 +07"):
            self.lock(f"kind=implementer started={started} branch=b what=work")
            self.refused("progress", "--month", "2026-08", "--actor", ACTOR, needle=rf"session\.lock: a session started {started[:16]}, in or before 2026-08")
        for text in ("live", "kind=implementer started=2026-02-30 09:00 +07 branch=b what=impossible date"):
            self.lock(text)
            self.refused("progress", "--month", "2026-08", "--actor", ACTOR, needle=r"session\.lock is malformed")

    def test_lock_in_a_month_not_yet_ended_is_not_across_its_end(self):   # only the clock refuses
        self.progress(ROWS[6:])
        self.lock("kind=implementer started=2026-10-17 14:00 +07 branch=b what=work")
        self.refused("progress", "--month", "2026-10", "--actor", ACTOR,
                     needle=r"\Arefused: 2026-10 is not before the current month 2026-10 \(Asia/Saigon clock\): only a closed month moves\n\Z")

    def test_lock_started_after_the_month_is_the_moving_session(self):
        self.lock("kind=implementer started=2026-10-17 14:00 +07 branch=b what=archive August")
        self.move("2026-08")

    def test_a_write_that_alters_a_byte_fails_the_verification(self):   # the tool's own re-read after writing
        real = Path.write_bytes
        def altered(p, data): return real(p, data.replace(b"resolves:B", b"resolves:b") if p.name == "progress.md" else data)
        with mock.patch.object(Path, "write_bytes", altered): code, out = self.run_tool("progress", "--month", "2026-08", "--actor", ACTOR)
        self.assertEqual(code, 1, out)
        self.assertIn("FAIL — the archived rows and the live rows are not the rows there were before, in order", out)
        # the run puts back the files from before it and removes what it created (sm-mediums-c-review-lows 3, 5)
        self.assertIn("the files are as they were before this run", out)
        self.assertNotIn("git", out)
        self.assertFalse(self.arch.exists())

    def test_a_run_stopped_between_writes_names_the_path_it_could_not_restore(self):   # REC-AUDIT-005 tools-ci-2#1, review round 1 #2
        real = Path.write_bytes
        def failing(p, data):
            if p.name == "progress.md": raise OSError("disk full")   # the write of progress.md
            if p.name.startswith("progress.md.") and p.name.endswith(".restore"): real(p, data[:5]); raise OSError("disk full")   # its restore writes a part, then fails
            return real(p, data)
        with mock.patch.object(Path, "write_bytes", failing):
            code, out = self.run_tool("progress", "--month", "2026-08", "--actor", ACTOR)
        self.assertEqual(code, 1, out)
        self.assertIn("FAIL — stopped while writing sdd/records/progress.md (OSError: disk full)", out)
        self.assertIn("could not restore, check by hand: sdd/records/progress.md (OSError: disk full); the other files are as they were before this run", out)
        self.assertNotIn("git", out)
        # the files the run created are removed (MANIFEST.md too on a first archive)
        self.assertFalse((self.arch / "progress-2026-08.md").exists()); self.assertFalse((self.arch / "MANIFEST.md").exists())
        self.assertFalse(self.arch.exists())   # the folder the run created is removed too (sm-mediums-c-review-lows 5)
        self.assertEqual(list(self.arch.parent.glob("*.restore")), [])

    def test_a_restore_moves_each_file_in_place_and_goes_on_after_an_interrupt(self):   # sm-mediums-c-review-lows 1, 2
        self.move("2026-08")
        before = self.snapshot()
        live = self.root / "sdd/records/progress.md"; live.chmod(0o640)   # review round 4 F-1: the restore keeps the mode
        real, seen = Path.write_bytes, []
        def stop(p, data):
            if p.name == "progress.md": real(p, data[:10]); raise OSError("disk full")   # the run writes part of the live file and then fails
            # the restore of MANIFEST.md comes before progress.md. It writes a part of its temporary file and then stops.
            if p.name.startswith("MANIFEST.md.") and p.name.endswith(".restore"): seen.append(p); real(p, data[:5]); raise KeyboardInterrupt()
            return real(p, data)
        with mock.patch.object(Path, "write_bytes", stop):
            code, out = self.run_tool("progress", "--month", "2026-09", "--actor", ACTOR, now=NOW + datetime.timedelta(hours=1))
        self.assertEqual(code, 1, out); self.assertTrue(seen)
        self.assertEqual(list(self.arch.glob("*.restore")), [])   # the part of a temporary file is removed (review round 2 F-4)
        self.assertIn("could not restore, check by hand: sdd/records/archive/MANIFEST.md (KeyboardInterrupt: )", out)
        self.assertNotIn("sdd/records/progress.md (", out.split("could not restore")[1])   # the restore went on after the interrupt
        self.assertEqual(self.snapshot()["sdd/records/progress.md"], before["sdd/records/progress.md"])   # the cut file is whole again
        self.assertEqual(live.stat().st_mode & 0o777, 0o640)
        self.assertFalse((self.arch / "progress-2026-09.md").exists())

    def test_a_restore_keeps_a_file_that_was_there_before_the_run(self):   # review round 2 F-4, F-5; round 3 L-2
        foreign = self.root / "sdd/records/progress.md.restore"; foreign.write_bytes(b"not this run's")
        before = self.snapshot()["sdd/records/progress.md"]
        real = Path.write_bytes
        def failing(p, data):
            if p.name == "progress.md": real(p, data[:10]); raise OSError("disk full")
            return real(p, data)
        with mock.patch.object(Path, "write_bytes", failing): code, out = self.run_tool("progress", "--month", "2026-08", "--actor", ACTOR)
        self.assertEqual(code, 1, out)
        self.assertIn("the files are as they were before this run", out)
        self.assertEqual(foreign.read_bytes(), b"not this run's")
        self.assertEqual(self.snapshot()["sdd/records/progress.md"], before)

    def test_a_restore_stopped_after_a_whole_temporary_file_keeps_it_and_names_it(self):   # review round 2 F-5
        before = self.snapshot()["sdd/records/progress.md"]
        real, real_replace = Path.write_bytes, os.replace
        def failing(p, data):
            if p.name == "progress.md": raise OSError("disk full")
            return real(p, data)
        def stop(src, dst):
            if Path(dst).name == "progress.md": raise KeyboardInterrupt()
            return real_replace(src, dst)
        with mock.patch.object(Path, "write_bytes", failing), mock.patch.object(ra.os, "replace", stop):
            code, out = self.run_tool("progress", "--month", "2026-08", "--actor", ACTOR)
        self.assertEqual(code, 1, out)
        kept = list((self.root / "sdd/records").glob("progress.md.*.restore"))
        self.assertEqual(len(kept), 1)
        self.assertIn(f"sdd/records/progress.md (KeyboardInterrupt: ; the old bytes are in sdd/records/{kept[0].name})", out)
        self.assertEqual(kept[0].read_bytes(), before)

    @unittest.skipIf(hasattr(os, "geteuid") and os.geteuid() == 0, "root ignores file permissions")
    def test_a_restore_puts_back_a_read_only_file_with_its_mode(self):   # review round 5 M-1
        self.move("2026-08")
        manifest = self.arch / "MANIFEST.md"; manifest.chmod(0o444)
        before = self.snapshot()
        try:
            code, out = self.run_tool("progress", "--month", "2026-09", "--actor", ACTOR, now=NOW + datetime.timedelta(hours=1))
            self.assertEqual(code, 1, out)
            self.assertIn("FAIL — stopped while writing sdd/records/archive/MANIFEST.md (PermissionError", out)
            self.assertIn("the files are as they were before this run", out)
            self.assertEqual(self.snapshot(), before)
            self.assertEqual(manifest.stat().st_mode & 0o777, 0o444)
        finally:
            manifest.chmod(0o644)

    def test_a_second_interrupt_while_the_restore_checks_a_temporary_file_does_not_stop_the_other_paths(self):   # review round 5 L-3
        self.move("2026-08")
        before = self.snapshot()
        real_write, real_replace, real_read = Path.write_bytes, os.replace, Path.read_bytes
        def failing(p, data):
            if p.name == "progress.md": real_write(p, data[:10]); raise OSError("disk full")
            return real_write(p, data)
        def stop(src, dst):
            if Path(dst).name == "MANIFEST.md": raise KeyboardInterrupt()
            return real_replace(src, dst)
        def read(p):
            if p.name.endswith(".restore"): raise KeyboardInterrupt()
            return real_read(p)
        with mock.patch.object(Path, "write_bytes", failing), mock.patch.object(ra.os, "replace", stop), mock.patch.object(Path, "read_bytes", read):
            code, out = self.run_tool("progress", "--month", "2026-09", "--actor", ACTOR, now=NOW + datetime.timedelta(hours=1))
        self.assertEqual(code, 1, out)
        self.assertIn("sdd/records/archive/MANIFEST.md (KeyboardInterrupt: ; the old bytes may be in sdd/records/archive/MANIFEST.md.", out)
        self.assertEqual(self.snapshot()["sdd/records/progress.md"], before["sdd/records/progress.md"])   # the next path is restored

    def test_a_part_temporary_file_that_cannot_be_removed_is_named(self):   # review round 7 A-1
        real_write, real_unlink = Path.write_bytes, Path.unlink
        def failing(p, data):
            if p.name == "progress.md": raise OSError("disk full")
            if p.name.startswith("progress.md.") and p.name.endswith(".restore"): real_write(p, data[:5]); raise KeyboardInterrupt()
            return real_write(p, data)
        def unlink(p, missing_ok=False):
            if p.name.endswith(".restore"): raise PermissionError("not allowed")
            return real_unlink(p, missing_ok=missing_ok)
        with mock.patch.object(Path, "write_bytes", failing), mock.patch.object(Path, "unlink", unlink):
            code, out = self.run_tool("progress", "--month", "2026-08", "--actor", ACTOR)
        self.assertEqual(code, 1, out)
        self.assertRegex(out, r"sdd/records/progress\.md \(KeyboardInterrupt: ; sdd/records/progress\.md\.\S+\.restore holds a part of the old bytes or none\)")
        self.assertEqual(len(list((self.root / "sdd/records").glob("progress.md.*.restore"))), 1)   # the tool keeps the file (review round 8 A-L3)

    def test_a_relative_root_names_the_kept_temporary_file(self):   # review round 5 L-3 (round 4 F-6)
        real, real_replace = Path.write_bytes, os.replace
        def failing(p, data):
            if p.name == "progress.md": raise OSError("disk full")
            return real(p, data)
        def stop(src, dst):
            if Path(dst).name == "progress.md": raise KeyboardInterrupt()
            return real_replace(src, dst)
        cwd, out = os.getcwd(), io.StringIO()
        os.chdir(self.tmp)
        try:
            with mock.patch.object(Path, "write_bytes", failing), mock.patch.object(ra.os, "replace", stop), \
                    contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
                code = ra.main(["progress", "--month", "2026-08", "--actor", ACTOR], root=Path("repo"), now=NOW)
        finally:
            os.chdir(cwd)
        self.assertEqual(code, 1, out.getvalue())
        self.assertIn("; the old bytes are in sdd/records/progress.md.", out.getvalue())

    def test_an_interrupted_second_move_keeps_the_first_moves_uncommitted_rows(self):   # REC-AUDIT-005 review round 1 #2
        self.move("2026-08")   # not committed: git checkout would drop its MANIFEST.md row and carry row
        before = self.snapshot()
        real, calls = Path.write_bytes, []
        def once(p, data):
            if p.name == "progress.md" and not calls: calls.append(p); raise KeyboardInterrupt()
            return real(p, data)
        with mock.patch.object(Path, "write_bytes", once):
            code, out = self.run_tool("progress", "--month", "2026-09", "--actor", ACTOR, now=NOW + datetime.timedelta(hours=1))
        self.assertEqual(code, 1, out)
        self.assertIn("FAIL — stopped while writing sdd/records/progress.md (KeyboardInterrupt", out)
        self.assertIn("the files are as they were before this run", out)
        self.assertNotIn("git", out)
        self.assertEqual(self.snapshot(), before)
        self.assertEqual(list(self.manifest()), ["progress-2026-08.md"])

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

    def test_open_items_replay_in_time_order_and_list_in_first_mention(self):   # REC-AUDIT-005 tools-ci-1#3, as status.py
        dec = "| DEC-002 | 2026-08-05 08:00 +07 | **Fixture.** resolves:X pending:Y | Tester | fixture |"
        prg = [row(1, "2026-08-01 09:00 +07", "work", "pending:X resolves:Y"), row(2, "2026-08-06 09:00 +07", "work", "no-pending:Z")]
        self.assertEqual(ra.open_items([dec] + prg), ["Y"])   # X opened before the decision closed it; Y after its resolve
        self.assertEqual(ra.open_items([row(1, "unreadable", "work", "pending:P"), row(2, "2026-08-01 09:00 +07", "work", "resolves:P")]), ["P"])
        # REC-AUDIT-005 review round 1 #5: an unreadable time sorts at now, as status.py's (when(...) or NOW)
        late = [row(1, "unreadable", "work", "pending:P"), row(2, "2026-10-17 15:00 +07", "work", "resolves:P")]
        self.assertEqual(ra.open_items(late, NOW), [])   # now 14:15: the 15:00 resolve comes after it
        self.assertEqual(ra.open_items(late, NOW + datetime.timedelta(hours=2)), ["P"])   # now 16:15: the pending comes after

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
