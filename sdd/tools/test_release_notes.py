#!/usr/bin/env python3
"""Fixture tests for release_notes.py (T-QUAL01-05; REC-AUDIT-002 13.5): a seeded ledger yields exactly its bound
tasks and decisions; an unbound task is listed as unbound, never omitted. Runs against a throw-away git repository.

  python3 -m unittest sdd/tools/test_release_notes.py
"""
import hashlib, json, os, subprocess, sys, tempfile, shutil, unittest
from pathlib import Path

TOOL = Path(__file__).resolve().parent / "release_notes.py"
# The release-name tests (test_release_names.py) are named in precheck.sh and in the gate's tool-test lists themselves, so
# this file no longer imports them, and a run that names both files runs each test once (kitfollow-review-lows L-4).
sys.path.insert(0, str(Path(__file__).resolve().parent))
PRG_HEAD = "| ID | Time | Task / subject | Status | Reporter | Evidence and notes |\n|---|---|---|---|---|---|\n"
DEC_HEAD = "| ID | Time | Decision or event | Actor | Exact subject / evidence |\n|---|---|---|---|---|\n"
TASKS = """# Tasks

| ID | Task | Depends on | Deciding check | Judge | Files |
|---|---|---|---|---|---|
| T-AAA-01 | First seeded task | — | check | QA | Files: a |
| T-AAA-02 | Second seeded task, named by a commit but never bound | — | check | QA | Files: b |
| T-AAA-03 | Third seeded task, reported complete but never bound | — | check | QA | Files: c |
| T-AAA-04 | Fourth seeded task, bound to a commit before the range | — | check | QA | Files: d |
| T-AAA-05 | Fifth seeded task, bound together with another commit group | — | check | QA | Files: e |
"""


class ReleaseNotes(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="sdd-release-"))
        r = cls.root = cls.tmp / "repo"
        r.mkdir()
        cls.git("init", "-q", "-b", "main")
        (r / "sdd/records").mkdir(parents=True); (r / "sdd/tasks").mkdir(parents=True)
        (r / "app/supabase/migrations").mkdir(parents=True)
        (r / "sdd/tasks/tasks.md").write_text(TASKS)
        shutil.copy2(Path(__file__).resolve().parents[1] / "sdd.toml", r / "sdd/sdd.toml")   # project values: no tool default holds them
        (r / "sdd/records/progress.md").write_text(PRG_HEAD + "| PRG-001 | 2026-10-01 10:00 +07 | session:start | in progress | x | start |\n")
        (r / "sdd/records/decisions.md").write_text(DEC_HEAD + "| DEC-001 | 2026-10-01 10:00 +07 | **Old decision** before the range | S | x |\n")
        (r / "app/supabase/migrations/0001_old.sql").write_text("create table t (id int);\n")
        (r / "a.txt").write_text("pre\n")
        cls.commit("app: T-AAA-04 before the range")
        cls.pre = cls.head()
        cls.base = cls.pre
        (r / "a.txt").write_text("one\n"); cls.commit("app: T-AAA-01 first task"); cls.c1 = cls.head()
        (r / "b.txt").write_text("two\n"); cls.commit("app: T-AAA-02 second task"); cls.c2 = cls.head()
        (r / "e.txt").write_text("five\n"); cls.commit("app: T-AAA-05 fifth task"); cls.c5 = cls.head()
        (r / "app/supabase/migrations/0002_new.sql").write_text("create table u (id int);\n"); cls.commit("app: migration 0002")
        cls.c_mig = cls.head()
        with open(r / "sdd/records/progress.md", "a") as f:
            f.write(f"| PRG-002 | 2026-10-02 10:00 +07 | task:T-AAA-01 — first | reported complete | x | files: a.txt deviations: none docs: none |\n")
            f.write(f"| PRG-003 | 2026-10-02 10:05 +07 | task:T-AAA-03 — third | reported complete | x | files: c.txt deviations: none docs: none |\n")
            f.write(f"| PRG-004 | 2026-10-02 10:10 +07 | Binding | reported complete | x | commit:{cls.c1[:8]} for:T-AAA-01 "
                    f"commit:{cls.pre[:8]} for:T-AAA-04 commit:{cls.c_mig[:10]} commit:{cls.c5} for:T-AAA-05 resolves:item-1 |\n")
        with open(r / "sdd/records/decisions.md", "a") as f:
            f.write("| DEC-002 | 2026-10-02 11:00 +07 | **Gate 1 approved** for the seeded package. gate:1 verdict:approve "
                    f"subject:{cls.c1} scope:SDD-AAA-01 resolves:item-2 | S | x |\n")
            f.write("| DEC-003 | 2026-10-02 12:00 +07 (per a@a.test) | **Seeded person a@a.test approved the seeded choice** | Seeded Person | "
                    "seeded evidence |\n")
        cls.commit("records: seeded rows")
        cls.end = cls.head()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    @classmethod
    def git(cls, *args):
        return subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.test", *args], cwd=cls.root,
                              capture_output=True, text=True, check=True).stdout.strip()

    @classmethod
    def commit(cls, msg):
        cls.git("add", "-A"); cls.git("commit", "-q", "-m", msg)

    @classmethod
    def head(cls):
        return cls.git("rev-parse", "HEAD")

    def run_tool(self, *args):
        r = subprocess.run([sys.executable, str(TOOL), *args], env={**os.environ, "SDD_ROOT": str(self.root)},
                           capture_output=True, text=True, timeout=60)
        self.assertEqual(r.returncode, 0, r.stderr)
        return r.stdout

    def facts(self, *args):
        return json.loads(self.run_tool(*args, "--json"))

    def test_seeded_ledger_yields_exactly_its_bound_tasks_and_decisions(self):
        f = self.facts(f"{self.base}..{self.end}")
        self.assertEqual(f["bound"], {"T-AAA-01": [self.c1], "T-AAA-05": [self.c_mig, self.c5]})
        self.assertEqual(f["decisions"], ["DEC-002", "DEC-003"])
        self.assertEqual(f["migrations"], ["app/supabase/migrations/0002_new.sql"])
        self.assertEqual(f["closed"], ["DEC-002", "PRG-004"])   # the row that closes each item, never its name (DEC-603)

    def test_unbound_task_is_listed_never_omitted(self):
        f = self.facts(f"{self.base}..{self.end}")
        self.assertEqual(f["unbound"], ["T-AAA-02", "T-AAA-03"])   # named by a commit / reported complete, not bound
        note = self.run_tool(f"{self.base}..{self.end}")
        self.assertIn(f"| Task | Named by commits | Completion row added in range |\n|---|---|---|\n| T-AAA-02 | `{self.c2[:8]}` | — |\n| T-AAA-03 | — | PRG-003 |\n", note)

    def test_commit_outside_the_range_is_not_listed(self):
        f = self.facts(f"{self.base}..{self.end}")
        self.assertNotIn("T-AAA-04", f["bound"])
        self.assertNotIn("T-AAA-04", f["unbound"])
        self.assertNotIn("DEC-001", f["decisions"])

    def test_note_carries_ids_and_rows_and_no_text_of_its_own(self):
        note = self.run_tool(f"{self.base}..{self.end}")
        self.assertIn(f"| Task | Commits | Binding row | Completion row |\n|---|---|---|---|\n| T-AAA-01 | `{self.c1[:8]}` | PRG-004 | PRG-002 |\n"
                      f"| T-AAA-05 | `{self.c_mig[:8]}`, `{self.c5[:8]}` | PRG-004 | — |\n", note)
        self.assertIn("## Open items closed in the range (2)\n\n- DEC-002\n- PRG-004\n", note)
        self.assertIn("\n- DEC-002 (2026-10-02 11:00 +07)\n- DEC-003 (2026-10-02 12:00 +07)\n", note)

    def test_no_title_subject_or_item_name_is_printed(self):   # DEC-603: each of these texts can name a person
        self.git("checkout", "-q", "-b", "names")
        try:
            (self.root / "n.txt").write_text("n\n"); self.commit("app: T-AAA-01 for Minh Demo"); c = self.head()
            with open(self.root / "sdd/tasks/tasks.md", "a") as f: f.write("| T-AAA-09 | The request of Minh Demo | — | check | QA | Files: n |\n")
            with open(self.root / "sdd/records/progress.md", "a") as f:
                f.write(f"| PRG-005 | 2026-10-03 10:00 +07 | Binding for Minh Demo | reported complete | Minh Demo | commit:{c} for:T-AAA-01,T-AAA-09 "
                        "resolves:minh-demo-ask resolves:minh-demo-call |\n")
                f.write(f"| PRG-6 (Minh Demo) | 2026-10-03 10:05 +07 | task:T-AAA-09 task:T-AAA-01 | reported complete | x | commit:{c} for:T-AAA-09 |\n")
                f.write(f"| PRG-7 (Minh Demo) | 2026-10-03 10:06 +07 | task:T-AAA-03 third | reported complete | x | resolves:minh-demo-end |\n")
            self.commit("records: the items of Minh Demo; T-AAA-02")
            at = f"{self.end}..{self.head()}"
            note, facts = self.run_tool(at), self.run_tool(at, "--json")
            for text in (note, facts):
                for word in ("minh", "demo", "request", "seeded"): self.assertNotIn(word, text.lower())
            bad = "(an id that is not DEC-nnn or PRG-nnn)"
            self.assertIn(f"| T-AAA-09 | `{c[:8]}`, `{c[:8]}` | PRG-005, {bad} | {bad} |\n", note)   # a malformed row id in each column
            self.assertIn(f"| T-AAA-03 | — | {bad} |\n", note)
            self.assertIn(f"## Open items closed in the range (3)\n\n- PRG-005 (2 items)\n- {bad}\n", note)
            self.assertEqual(json.loads(facts)["closed"], ["PRG-005", "PRG-005", bad])
        finally:
            self.git("reset", "-q", "--hard"); self.git("checkout", "-q", "main"); self.git("branch", "-q", "-D", "names")

    def test_decisions_by_id_and_time_only(self):   # DEC-246: no title, address, name or other text of a decision row,
        # nor the text after a time cell's timestamp (DEC-003 hides an address there)
        note = self.run_tool(f"{self.base}..{self.end}")
        for text in ("a@a.test", "Seeded", "seeded choice", "Gate 1 approved", "gate:1", "verdict:", "SDD-AAA-01"):
            self.assertNotIn(text, note)

    def test_a_decision_id_that_is_not_dec_nnn_is_not_printed(self):   # pr496-review-lows L-2: the DEC_ID guard of the decisions list
        self.git("checkout", "-q", "-b", "bad-id")
        try:
            with open(self.root / "sdd/records/decisions.md", "a") as f:
                f.write("| DEC-9 (per x@y.z) | 2026-10-03 11:00 +07 | **A row with a bad id** | S | resolves:bad-id-item |\n")
                f.write("| PRG-5 | 2026-10-03 11:05 +07 | **A row id that fits PRG-nnn, not DEC-nnn** | S | - |\n")
            self.commit("records: a row with a bad id")
            note = self.run_tool(f"{self.base}..{self.head()}")
            self.assertIn("- (an id that is not DEC-nnn) (2026-10-03 11:00 +07)\n", note)
            # the closed-items section and the JSON facts are guarded too (pr496-review-lows L-1)
            self.assertIn("\n- (an id that is not DEC-nnn or PRG-nnn)\n", note); self.assertNotIn("bad-id-item", note)
            self.assertNotIn("x@y.z", note)
            self.assertNotIn("x@y.z", self.run_tool(f"{self.base}..{self.head()}", "--json"))
            # the list and its JSON print one answer for each bad id (review round 2 F-3)
            self.assertNotIn("- PRG-5 (", note)
            shown = json.loads(self.run_tool(f"{self.base}..{self.head()}", "--json"))["decisions"]
            self.assertEqual(shown[-1], "(an id that is not DEC-nnn)"); self.assertNotIn("PRG-5", shown)
        finally:
            self.git("checkout", "-q", "main"); self.git("branch", "-q", "-D", "bad-id")

    def test_gate_range_uses_the_verdict_subjects(self):
        with open(self.root / "sdd/records/decisions.md", "a") as f:
            f.write(f"| DEC-004 | 2026-10-03 11:00 +07 | **Gate 1 again** gate:1 verdict:approve subject:{self.end} | S | x |\n")
        try:
            f = self.facts("--gates", "DEC-002", "DEC-004")
            self.assertEqual(sorted(f["bound"]), ["T-AAA-05"])   # c1 is the start subject, excluded
        finally:
            self.git("checkout", "-q", "--", "sdd/records/decisions.md")

    def test_bindings_in_an_archived_month_are_read(self):   # DEC-155 (a): archived rows precede progress.md's, at every revision
        want = self.facts(f"{self.base}..{self.end}")
        log, arch = self.root / "sdd/records/progress.md", self.root / "sdd/records/archive"
        moved = PRG_HEAD + "".join(l + "\n" for l in log.read_text().splitlines() if l.startswith("| PRG-"))
        arch.mkdir()
        (arch / "progress-2026-10.md").write_text(moved)
        (arch / "MANIFEST.md").write_text("| File | Rows | First | Last | SHA-256 | Moved |\n|---|---|---|---|---|---|\n"
                                          f"| progress-2026-10.md | 4 | PRG-001 | PRG-004 | {hashlib.sha256(moved.encode()).hexdigest()} | x |\n")
        log.write_text(PRG_HEAD + "| PRG-005 | 2026-11-01 09:00 +07 | archive: progress-2026-10.md | reported complete | x | open: none |\n")
        try:
            self.commit("records: archive 2026-10"); archived = self.head()
            for args in ((f"{self.base}..{self.end}",), (f"{self.base}..{self.end}", "--ledger", archived), (f"{self.base}..{archived}",)):
                with self.subTest(args=args):
                    self.assertEqual(self.facts(*args), want)
        finally:
            self.git("reset", "-q", "--hard", self.end)

    def test_a_release_note_begins_with_the_operator_action_line_of_the_tag_message(self):   # T-VER01-03, plan §6 VER-02
        msg = self.tmp / "tag-message"
        msg.write_text("Operator action: none before or after upgrading; no migration in this build.\n\nMore words.\n")
        note = self.run_tool(f"{self.base}..{self.end}", "--tag-message", str(msg))
        self.assertTrue(note.startswith("Operator action: none before or after upgrading; no migration in this build.\n\n# Release note"), note[:200])
        self.assertNotIn("More words", note)
        self.assertTrue(self.run_tool(f"{self.base}..{self.end}").startswith("# Release note"))   # no tag message, no line
        for bad in ("Release 2027.1.1\nOperator action: none\n", "Operator action:\n", ""):
            msg.write_text(bad)
            r = subprocess.run([sys.executable, str(TOOL), f"{self.base}..{self.end}", "--tag-message", str(msg)],
                               env={**os.environ, "SDD_ROOT": str(self.root)}, capture_output=True, text=True, timeout=60)
            self.assertNotEqual(r.returncode, 0); self.assertIn("Operator action:", r.stderr)

    def test_the_tested_set_names_the_kit_it_contains_and_the_shell_release_it_was_tested_with(self):   # T-MOD01-07, plan §6 MOD-06
        tools = self.root / "sdd/tools"; tools.mkdir(parents=True, exist_ok=True)
        (tools / "kit-version").write_text("2027.1.1\n")
        self.commit("kit: version"); x = self.head()
        side = self.git("commit-tree", f"{x}^{{tree}}", "-p", x, "-m", "a commit the release does not contain")
        tags = {"apps-v2027.1.1": self.c1,                 # a shell release on a commit the release contains: the one named
                "apps-v2026.12.1": self.c2,                # an older shell release, contained
                "apps-v2027.1.2-candidate.1": x,           # a candidate, never a release
                "apps-v0.9.0": x,                          # the old form, which release_names reads and ignores
                "apps-v2027.1.2": side,                    # a newer release on a commit the release does not contain
                "kit-v2027.2.1": x}                        # another module's tag
        try:
            for i, (t, c) in enumerate(tags.items()):
                self.git("tag", *(("-a", "-m", "Operator action: none.") if i % 2 else ()), t, c)
            f = self.facts(f"{self.base}..{x}", "--tested-set")
            self.assertEqual(f["tested"], {"kit": "2027.1.1", "shells": "apps-v2027.1.1"})
            note = self.run_tool(f"{self.base}..{x}", "--tested-set")
            self.assertIn(f"## Tested set\n\n- Kit it contains: `sdd-kit 2027.1.1` (sdd/tools/kit-version at `{x[:12]}`).\n"
                          f"- Shells it was tested with: `apps-v2027.1.1`, the newest shell release tag on a commit `{x[:12]}` contains.\n", note)
            for t in ("apps-v2027.1.2", "candidate", "apps-v0.9.0", "kit-v2027.2.1"): self.assertNotIn(t, note)
            # read at <to>: before the kit file and before any shell release, each part says none
            f = self.facts(f"{self.pre}..{self.pre}", "--tested-set")
            self.assertEqual(f["tested"], {"kit": None, "shells": None})
            note = self.run_tool(f"{self.pre}..{self.pre}", "--tested-set")
            self.assertIn("- Kit it contains: none (sdd/tools/kit-version is not at", note)
            self.assertIn("- Shells it was tested with: none (no shell release tag apps-vYEAR.MONTH.BUILD on a commit", note)
            # without the option the note and its facts are as before
            self.assertNotIn("tested", self.facts(f"{self.base}..{x}"))
            self.assertNotIn("Tested set", self.run_tool(f"{self.base}..{x}"))
        finally:
            for t in tags: self.git("tag", "-d", t)
            self.git("reset", "-q", "--hard", self.end)

    def test_closed_items_use_the_status_tools_one_grammar(self):   # REC-AUDIT-005 class 5: one open-item grammar
        import re, records_archive, records_grammar
        tools = Path(__file__).resolve().parent
        self.assertIs(records_archive.TOKEN, records_grammar.OPEN_ITEM_TOKEN)
        self.assertIn("TOKEN = records_grammar.OPEN_ITEM_TOKEN", (tools / "status.py").read_text(encoding="utf-8"))   # status.py runs its check on import
        self.assertNotRegex((tools / "release_notes.py").read_text(encoding="utf-8"), r're\.\w+\(r"resolves:')   # no grammar of its own
        with open(self.root / "sdd/records/progress.md", "a") as f:
            for n, token in enumerate(("xresolves:fx-a", "no-resolves:fx-b", "resolves:fx-c.", "resolves:fx-d_", "resolves:v1.2.x"), 5):
                f.write(f"| PRG-00{n} | 2026-10-03 10:00 +07 | Grammar row | reported complete | x | {token} |\n")
        self.commit("records: grammar row")
        try:
            got = self.facts(f"{self.end}..{self.head()}")["closed"]
            # a token glued to a word or a hyphen closes nothing; a trailing dot ends the id; underscores and dotted ids stay
            self.assertEqual(got, ["PRG-007", "PRG-008", "PRG-009"])
            line = "xresolves:fx-a no-resolves:fx-b resolves:fx-c. resolves:fx-d_ resolves:v1.2.x"
            self.assertEqual([m.group(2) for m in records_grammar.OPEN_ITEM_TOKEN.finditer(line) if m.group(1) == "resolves"], ["fx-c", "fx-d_", "v1.2.x"])
        finally:
            self.git("reset", "-q", "--hard", self.end)

    def test_gate_rows_use_one_declared_grammar(self):   # REC-AUDIT-006 review round 2 L2-2
        import records_grammar
        tools = Path(__file__).resolve().parent
        self.assertEqual(records_grammar.GATE1_APPROVED, ("approve", "approved"))
        for name in ("status.py", "sdd_docs.py", "release_notes.py"):   # status.py runs its check on import, so read the text
            text = (tools / name).read_text(encoding="utf-8")
            self.assertIn("records_grammar.GATE_VERDICT.search(", text, name)
            self.assertNotIn(r"verdict:\w+\s+subject:", text, name)   # no private copy of the whole row grammar
        m = records_grammar.GATE_VERDICT.search("x gate:1 verdict:approve subject:abcdef1 scope:SDD-A,SDD-B y")
        self.assertEqual(m.groups(), ("1", "approve", "abcdef1", "SDD-A,SDD-B"))
        self.assertEqual(records_grammar.GATE_VERDICT.search("gate:2 verdict:reject subject:" + "a" * 40).groups(), ("2", "reject", "a" * 40, None))
        self.assertIsNone(records_grammar.GATE_VERDICT.search("gate:3 verdict:approve subject:abcdef1"))
        self.assertIsNone(records_grammar.GATE_VERDICT.search("GATE 1 - APPROVED"))

    def test_empty_range(self):
        f = self.facts(f"{self.end}..{self.end}")
        self.assertEqual((f["bound"], f["unbound"], f["decisions"], f["migrations"], f["closed"]), ({}, [], [], [], []))


if __name__ == "__main__":
    unittest.main()
