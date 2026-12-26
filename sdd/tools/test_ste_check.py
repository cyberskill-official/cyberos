#!/usr/bin/env python3
"""Tests for ste_check.py (T-QUAL01-07): one of each kind of difference, an unchanged unit, a correct rewrite, the pairing file, the
section, the runs and the call that is not correct.

  python3 -m unittest sdd/tools/test_ste_check.py
"""
import ast, contextlib, io, re, subprocess, sys, tempfile, unittest, unittest.mock
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sdd_config, ste_check as sc

OLD = """## 4. The gates

**C-10.** Prior to Gate 1, the revision must be ready (D-004, REQ-GATE-02): three reviews, within 30 days, as `gate1_approve` checks.
The approver records gate:1 verdict:approved, see ADR-016 point 3.

- Each finding is dealt with; T-GATE1-02 is **done**.
- A record of DEC-083 is kept.

| 72 | AC-08 | It is in progress \\| waiting |
| GOD-05 | AC-89 | PRG-5004 |

```
run `x` 5
```
<!-- BEGIN MARK -->
The end.
"""
# the same meaning in other words: one paragraph became two, "three" became 3, and the lines wrap in another way
NEW = OLD.replace("Prior to Gate 1, the revision must be ready (D-004, REQ-GATE-02): three reviews,", "The revision is ready before Gate 1 (D-004, REQ-GATE-02). It has 3 reviews\nwithin 30 days,") \
    .replace(" within 30 days, as `gate1", "\n\nThe function `gate1").replace("_approve` checks.", "_approve` does this check.").replace("is dealt with;", "gets a repair;").replace("The end.", "This is the end.")


def faults(new, old=OLD):
    return sc.compare(old, new)[0]


class Compare(unittest.TestCase):
    def differs(self, a, b, *words):
        self.assertIn(a, OLD); got = "\n".join(faults(OLD.replace(a, b, 1)))
        for w in words: self.assertIn(w, got)

    def test_an_unchanged_unit_and_a_correct_rewrite_pass(self):
        self.assertEqual(faults(OLD), []); self.assertNotEqual(NEW, OLD); self.assertEqual(faults(NEW), [])

    def test_an_identifier(self):
        for a, b in (("C-10", "C-11"), ("D-004, ", ""), ("REQ-GATE-02", "REQ-GATE-03"), ("AC-08", "AC-09"), ("T-GATE1-02", "T-GATE1-03"), ("DEC-083", "DEC-084"), ("PRG-5004", "PRG-5005"),
                     ("ADR-016 point 3", "ADR-016 point 4"), ("ADR-016 point 3", "ADR-016 in 3 points")):
            with self.subTest(a=a, b=b): self.differs(a, b, "identifier: missing " + a.rstrip(", "))

    def test_the_order_of_the_identifiers(self):
        self.differs("D-004, REQ-GATE-02", "REQ-GATE-02, D-004", "identifier: another order, C-10, D-004, REQ-GATE-02, ADR-016 point 3 became C-10, REQ-GATE-02, D-004")

    def test_a_plan_row_id(self):
        self.differs("| 72 |", "| 73 |", "start of the row: missing | 72 |; added | 73 |")
        self.differs("| GOD-05 |", "| The row |", "start of the row: missing | GOD-05 |")

    def test_the_marks_that_a_tool_reads(self):
        self.differs("## 4.", "### 4.", "mark of the heading: missing ## ; added ### "); self.differs("## 4.", " ## 4.", "mark of the heading")
        self.assertEqual(faults("| Discard a proposal | S |", "| A discard of a proposal | S |"), []); self.assertEqual(faults("| Discard a proposal | S |", "|Discard a proposal | S |"), ["group 2 (Discard a proposal), start of the row: missing |; added | "])
        for a, b in (("ROSTER", "LIST"), ("CONST-adopt", "Const adopted")):
            with self.subTest(a=a): self.assertIn(f"start of the row: missing | {a} |", faults(f"| {a} | S |", f"| {b} | S |")[0])
        for b in ("|72|", "| 72|", " | 72 |"):
            with self.subTest(b=b): self.differs("| 72 |", b, "start of the row: missing | 72 |; added " + b)
        self.differs("- A record", "* A record", "mark of the list item"); self.differs("- A record", "  - A record", "mark of the list item")

    def test_a_cell_is_compared_with_the_cell_at_its_place(self):
        self.assertEqual(faults("| x | 5 | C-01 |", "| x | C-01 | 5 |"), ["group 2 (x), cell 2, identifier: missing C-01", "group 2 (x), cell 2, number: missing 01; added 5", "group 2 (x), cell 3, identifier: added C-01", "group 2 (x), cell 3, number: missing 5; added 01"])

    def test_the_cells_of_a_row(self):
        self.differs("in progress \\| waiting", "in progress | waiting", "count of cells: missing 3; added 4")

    def test_a_backtick_literal(self):
        self.differs("`gate1_approve`", "`gate1_accept`", "backtick literal: missing gate1_approve; added gate1_accept")
        self.differs("`gate1_approve`", "gate1_approve", "backtick literal: missing gate1_approve")

    def test_a_code_block_and_a_comment(self):
        self.differs("run `x` 5", "run  `x` 5", "code block"); self.differs("BEGIN MARK", "BEGIN THE MARK", "HTML comment: missing <!-- BEGIN MARK -->")

    def test_a_number(self):
        self.differs("30 days", "31 days", "number: missing 30; added 31"); self.differs("three reviews", "reviews", "number: missing 3")
        self.differs("Prior", "Two times prior", "number: added 2")
        self.assertEqual(faults("| 24a | v0.48, 1,500 and 12:30 |", "| 24a | v0.48, 1,500 and 12:31 |"), ["group 2 (24a), cell 2, number: missing 12:31; added 12:30"])

    def test_the_counts(self):
        self.differs("- A record of DEC-083 is kept.", "A record of DEC-083 is kept.", "the count of list items: 2 became 1")
        self.differs("| GOD-05 | AC-89 | PRG-5004 |\n", "", "the count of table rows: 2 became 1", "the unit, identifier: missing GOD-05, AC-89, PRG-5004")
        self.differs("The end.", "### The end\n", "the count of headings: 1 became 2"); self.differs("```\nrun `x` 5\n```", "", "the count of code blocks: 1 became 0")

    def test_the_order_of_the_structure(self):
        a, b = "- A record of DEC-083 is kept.\n\n| 72 | AC-08 | It is in progress \\| waiting |\n", "| 72 | AC-08 | It is in progress \\| waiting |\n- A record of DEC-083 is kept.\n"
        self.differs(a, b, "the order of the headings, table rows, list items and code blocks")

    def test_a_token_and_a_status_word(self):
        self.differs("verdict:approved", "verdict:accepted", "token: missing verdict:approved; added verdict:accepted"); self.differs("gate:1 verdict", "Gate 1 verdict", "token: missing gate:1")
        self.differs("**done**", "complete", "status word: missing **done"); self.differs("in progress", "running", "status word: missing in progress")

    def test_a_difference_is_found_in_its_own_group(self):   # the same words in the unit, at another task
        self.assertEqual(len(faults("| T-A-01 | blocked |\n| T-A-02 | in progress |", "| T-A-01 | in progress |\n| T-A-02 | blocked |")), 2)

    def test_the_words_come_from_the_tools(self):
        source = "".join((HERE / f).read_text(encoding="utf-8") for f in ("status.py", "records_grammar.py")).replace("\\", "")
        for w in sc.STATUS_WORDS:
            with self.subTest(w=w): self.assertIn(w, source)
        used = re.search(r'^TASK_STATUS = re\.compile\(r"\(([^)]+)\)', (HERE / "status.py").read_text(encoding="utf-8"), re.M).group(1).split("|")
        self.assertLessEqual(set(used), set(sc.STATUS_WORDS))


class Section(unittest.TestCase):
    TEXT = "# T\n\n## 5. A\na\n### 5.1 B\nb\n```\n## 5. no heading\n```\n## 6. C\nc\n"

    def test_a_section_ends_at_the_next_heading_of_its_level(self):
        self.assertEqual(sc.section(self.TEXT, "## 5."), "## 5. A\na\n### 5.1 B\nb\n```\n## 5. no heading\n```"); self.assertEqual(sc.section(self.TEXT, "## 6."), "## 6. C\nc\n")

    def test_no_section_and_two_sections_are_refused(self):
        for start in ("## 7.", "##"):
            with self.subTest(start=start), self.assertRaises(sc.Usage): sc.section(self.TEXT, start)


def said_by_status(changed, *others):
    """The output of status.py --check with these lines of git diff --name-status, made by the code of status.py itself: its fail(), its
    message about an edited approved file and its summary."""
    tree = ast.parse((HERE / "status.py").read_text(encoding="utf-8")); found = {}
    for n in ast.walk(tree):
        if isinstance(n, ast.FunctionDef) and n.name == "fail": found["fail"] = n
        elif isinstance(n, ast.Call) and getattr(n.func, "id", "") == "fail" and sc.UNTIL_GATE1 in ast.unparse(n): found["edited"] = ast.Expr(n)
        elif isinstance(n, ast.For) and ast.unparse(n.iter) == "FAILS" and "FAIL:" in ast.unparse(n): found["summary"] = n
    space = {"FAILS": [], "pkg": "4031acbdb75", "changed": changed, "sdd_config": sdd_config, "LIVING_PATHS": ["sdd/records"]}; out = io.StringIO()
    def run(*nodes): exec(compile(ast.fix_missing_locations(ast.Module(body=list(nodes), type_ignores=[])), "status.py", "exec"), space)
    with contextlib.redirect_stdout(out):
        run(found["fail"])
        if changed: run(found["edited"])
        for o in others: space["fail"](o)
        run(found["summary"])
    return out.getvalue()


class Status(unittest.TestCase):
    def test_only_the_failure_that_waits_for_gate_1_is_expected(self):
        waits = "M\ta.md\nR090\tb.md\tc.md\n"; units = {"a.md", "b.md", "c.md"}
        self.assertEqual(sc.status_problems(1, said_by_status(waits), units), ([], ["a.md", "b.md", "c.md"])); self.assertEqual(sc.status_problems(0, said_by_status(""), units), ([], []))
        self.assertEqual(sc.status_problems(1, said_by_status(waits, "PRG ids have a gap\nx\ty"), units), (["FAIL: PRG ids have a gap"], ["a.md", "b.md", "c.md"])); self.assertEqual(len(sc.status_problems(1, "Traceback", units)[0]), 1)
        bad, edited = sc.status_problems(1, said_by_status(waits), {"a.md"}); self.assertEqual(edited, ["a.md"]); self.assertEqual([b.split(": ")[1].split(". ")[0] for b in bad], ["b.md", "c.md"])
        self.assertEqual(len(sc.status_problems(1, f"  FAIL: {sc.UNTIL_GATE1} (4031acbd):\n", units)[0]), 1)


class Call(unittest.TestCase):
    HEAD = "---\nid: X-1\nversion: v0.1\nderives_from: DEC-460, REQ-GOD-05\n---\n"

    def setUp(self):
        d = tempfile.TemporaryDirectory(); self.addCleanup(d.cleanup); self.root = Path(d.name)
        git = lambda *a: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.test", "-c", "commit.gpgsign=false", *a], cwd=self.root, check=True, capture_output=True)
        git("init", "-q"); (self.root / "t.md").write_text(self.HEAD + OLD, encoding="utf-8"); git("add", "."); git("commit", "-qm", "t")
        for p in (unittest.mock.patch.object(sc, "ROOT", self.root), unittest.mock.patch.object(sc, "runs", self.runs)): p.start(); self.addCleanup(p.stop)
        self.failed, self.edited = [], []

    def runs(self, units):
        self.units = units; return iter([("status.py --check", [], self.edited), ("a test", self.failed, [])])

    def call(self, new, *args, path="t.md", base="HEAD"):
        if new is not None: (self.root / "t.md").write_text(new, encoding="utf-8")
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out): code = sc.main([path, "--base", base, "--pairs", str(self.root / "pairs.md"), *args])
        return code, out.getvalue()

    def test_the_result_and_the_pairing_file(self):
        code, out = self.call(self.HEAD.replace("v0.1", "v0.2") + NEW)
        self.assertEqual(code, 0, out); self.assertIn("ok: a test", out)
        pairs = (self.root / "pairs.md").read_text(encoding="utf-8")
        self.assertIn("The tool found no difference.", pairs); self.assertIn(sc.NOT_SEEN, pairs)
        self.assertIn("## frontmatter version (a new version changes it)\n\n| Old | New |\n|---|---|\n| version: v0.1 | version: v0.2 |", pairs)
        self.assertIn("C-10 (prose)\n\n| Old | New |\n|---|---|\n| **C-10.** Prior to Gate 1", pairs); self.assertIn(" | **C-10.** The revision is ready before Gate 1", pairs)
        self.assertIn("72 (row)\n\nNo change.\n\n| Old and new |\n|---|\n| \\| 72 \\| AC-08 \\| It is in progress \\| waiting \\| |", pairs)
        for text in (OLD, NEW): self.assertIn(sc.hashlib.sha256(text.encode()).hexdigest(), pairs)

    def test_each_paragraph_has_its_own_pair(self):
        old = "a C-01 b\n\nc 5\nd\n\n| 1 | 2 |\n"; _, pairs = sc.compare(old, old.replace("d\n", "e\n"))
        self.assertEqual([p[0] for p in pairs], ["1.1. C-01", "1.2. C-01", "2. 1"]); self.assertEqual(pairs[1][2:], ("c 5 d", "c 5 e"))
        self.assertEqual([p[0] for p in sc.compare(old, old.replace("c 5\nd", "c 5\n\nd"))[1]], ["1. C-01", "2. 1"])

    def test_a_difference_and_a_failed_run_fail(self):
        code, out = self.call(self.HEAD + OLD.replace("30", "31")); self.assertEqual(code, 1); self.assertIn("FAIL: group 3 (C-10), number: missing 30; added 31", out)
        self.failed = ["it ended with 1"]; code, out = self.call(self.HEAD + OLD); self.assertEqual(code, 1); self.assertIn("FAIL: a test\n    it ended with 1", out)
        code, out = self.call(self.HEAD + OLD, "--compare-only"); self.assertEqual(code, 0); self.assertIn("the other checks did not run", out); self.assertNotIn("a test", out)
        code, out = self.call(self.HEAD.replace("version", "edition") + OLD, "--compare-only"); self.assertEqual(code, 1); self.assertIn("the keys of the frontmatter", out)

    def test_an_identifier_of_the_frontmatter(self):
        for a, b, said in (("X-1", "X-2", "frontmatter id, identifier: missing X-1; added X-2"), ("DEC-460", "DEC-461", "frontmatter derives_from, identifier: missing DEC-460; added DEC-461"),
                           ("DEC-460, REQ-GOD-05", "DEC-460,\n  REQ-GOD-06", "frontmatter derives_from, identifier: missing REQ-GOD-05; added REQ-GOD-06")):
            with self.subTest(b=b):
                code, out = self.call(self.HEAD.replace(a, b) + OLD, "--compare-only"); self.assertEqual(code, 1); self.assertIn("FAIL: " + said, out)
                self.assertIn(b.split("\n")[0], (self.root / "pairs.md").read_text(encoding="utf-8"))

    def test_the_units_of_the_revision_wait_for_gate_1(self):
        self.edited = ["t.md"]; code, out = self.call(self.HEAD + OLD, "--with", "u.md"); self.assertEqual(code, 0, out); self.assertEqual(self.units, {"t.md", "u.md"})
        self.assertIn("waits for Gate 1: status.py --check\n    changed since Gate 1, as expected: t.md", out); self.assertNotIn("ok: status.py", out)

    def test_a_section_tells_of_a_change_outside_it(self):
        code, out = self.call(self.HEAD + OLD + "\n## 5. New\n5\n", "--section", "## 4.", "--compare-only"); self.assertEqual(code, 0, out); self.assertIn("NOTE: the file also changed outside this section.", out)
        code, out = self.call(self.HEAD + OLD, "--section", "## 4.", "--compare-only"); self.assertEqual(code, 0, out); self.assertNotIn("NOTE", out)

    def test_a_call_that_is_not_correct_ends_with_2_and_writes_nothing(self):
        for kw in ({"base": "nothing"}, {"path": "no.md"}, {"path": "../t.md"}, {"path": "/t.md"}):
            with self.subTest(kw=kw): self.assertEqual(self.call(None, **kw)[0], 2)
        self.assertEqual(self.call(None, "--section", "## 9.")[0], 2); self.assertFalse((self.root / "pairs.md").exists())


class Runs(unittest.TestCase):
    def test_each_command_runs_and_its_result_counts(self):
        seen = []
        def run(cmd, cwd=None, **kw): seen.append((cmd[-1], str(cwd))); return subprocess.CompletedProcess(cmd, 1 if "sdd_docs.py" in cmd[1] else 0, stdout="stale\n")
        with unittest.mock.patch.object(sc.subprocess, "run", run): got = {n: b for n, b, _ in sc.runs({"t.md"})}
        self.assertEqual(got, {"status.py --check": [], "sdd_docs.py --check": ["it ended with 1", "stale"], **{n: [] for n, _, _ in sc.READERS}}); self.assertEqual(len(seen), 4)
        with unittest.mock.patch.object(sc.subprocess, "run", unittest.mock.Mock(side_effect=OSError("no npx"))): self.assertTrue(all("no npx" in p[0] for _, p, _ in sc.runs(set())))

    def test_the_readers_exist_and_read_an_approved_file(self):
        paths = [p for p in sdd_config.CONFIG["approved"]["paths"]]
        for name, cmd, cwd in sc.READERS:
            with self.subTest(name=name):
                text = (sdd_config.ROOT / name).read_text(encoding="utf-8"); self.assertTrue(any(p in text for p in paths)); self.assertTrue((sdd_config.ROOT / cwd / cmd[-1]).is_file())


if __name__ == "__main__": unittest.main()
