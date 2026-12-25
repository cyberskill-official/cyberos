#!/usr/bin/env python3
"""Tests for release_names.py (T-VER01-01; plan §6 rows VER-01 and 79; AC-VER-01, AC-79): seeded tags, a fake UTC clock.

  python3 -m unittest sdd/tools/test_release_names.py
"""
import re, subprocess, sys, tempfile, unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import release_names
from release_names import name_problems, operator_line, shell_tag, shell_version

JAN = datetime(2027, 1, 15, 12, tzinfo=timezone.utc)
OLD = ["sdd-v1.0.0-candidate.1", "sdd-v1.0.0-candidate.3", "kit-v0.2.0", "kit-v0.1.0"]   # tags made before revision v0.23


class Names(unittest.TestCase):
    def ok(self, module, name, tags, at=JAN): self.assertEqual(name_problems(module, name, tags, at), [])

    def bad(self, module, name, tags, why, at=JAN):
        p = name_problems(module, name, tags, at)
        self.assertTrue(any(why in x for x in p), p)

    def test_each_refusal_begins_with_its_code(self):   # DEC-540 Q4, ver01-review-lows L-6
        cases = (("sdd", "2027.01.1", [], "bad_form"), ("sdd", "2025.1.1", [], "old_form"), ("sdd", "2027.13.1", [], "bad_month"),
                 ("kit", "2027.1.1-candidate.1", [], "no_candidates"), ("sdd", "2027.1.2", [], "wrong_build"),
                 ("sdd", "2027.2.1-candidate.2", ["sdd-v2027.1.1-candidate.1"], "wrong_name"), ("sdd", "2027.2.1", [], "wrong_month"),
                 ("sdd", "2027.1.1-candidate.2", [], "wrong_candidate"),
                 ("web", "2027.1.1", [], "unknown_module"))
        for module, name, tags, code in cases:
            with self.subTest(name=name, code=code):
                p = name_problems(module, name, tags, JAN)
                self.assertTrue(p and all(re.match(r"\[release:[a-z_]+\] ", x) for x in p), p)
                self.assertIn(f"[release:{code}] ", "\n".join(p))
        for bad, code in (("", "no_operator_line"), ("Operator action:", "no_operator_line")):
            with self.assertRaisesRegex(ValueError, re.escape(f"[release:{code}] ")): operator_line(bad)
        for tag, code in (("apps-v2027.1.1", "no_candidate"), ("apps-vx", "bad_form")):
            with self.assertRaisesRegex(ValueError, re.escape(f"[release:{code}] ")): shell_version(tag)
        with self.assertRaisesRegex(ValueError, re.escape("[release:no_shell_tag] ")): shell_tag([])

    def test_the_first_build_of_each_module_is_1_and_old_tags_are_ignored(self):
        self.ok("sdd", "2027.1.1-candidate.1", OLD)
        self.ok("sdd", "2027.1.1", OLD)
        self.ok("kit", "2027.1.1", OLD)
        self.ok("apps", "2027.1.1-candidate.1", OLD)
        self.bad("sdd", "2027.1.2-candidate.1", OLD, "BUILD must be 1")

    def test_leading_zero_and_month_out_of_range_are_refused(self):
        for name in ("2027.01.1", "2027.1.01", "02027.1.1", "2027.1.1-candidate.01", "2027.1.1-candidate.0", "2027.1.1-rc.1", "v2027.1.1"):
            self.bad("sdd", name, [], "is not YEAR.MONTH.BUILD")
        self.bad("sdd", "2027.0.1", [], "the month 0 is not 1 to 12")
        self.bad("sdd", "2027.13.1", [], "the month 13 is not 1 to 12")
        self.bad("kit", "0.3.0", [], "old X.Y.Z form")

    def test_the_month_is_the_build_month_in_utc(self):
        # 2027-02-01 03:00 in Saigon is still January in UTC (plan §20 residual risk)
        saigon = datetime(2027, 2, 1, 3, tzinfo=timezone(timedelta(hours=7)))
        self.ok("sdd", "2027.1.1-candidate.1", [], saigon)
        self.bad("sdd", "2027.2.1-candidate.1", [], "the build's month in UTC, 2027.1", saigon)
        self.bad("kit", "2026.12.1", [], "its first candidate", JAN)   # a kit-version committed in another month

    def test_build_is_one_above_the_newest_published_release(self):
        pub = ["sdd-v2027.1.1-candidate.2", "sdd-v2027.1.1", "sdd-v2027.1.2", *OLD]
        self.ok("sdd", "2027.1.3-candidate.1", pub)
        self.bad("sdd", "2027.1.2-candidate.1", pub, "BUILD must be 3")
        self.bad("sdd", "2027.1.4-candidate.1", pub, "BUILD must be 3")
        self.bad("sdd", "2027.1.0-candidate.1", [], "BUILD must be 1")

    def test_candidates_and_the_release_keep_the_first_candidates_name(self):
        pub = ["sdd-v2027.1.1-candidate.2", "sdd-v2027.1.1-candidate.3"]
        march = datetime(2027, 3, 2, tzinfo=timezone.utc)
        self.ok("sdd", "2027.1.1-candidate.4", pub, march)   # a later month keeps the first candidate's name
        self.ok("sdd", "2027.1.1", pub, march)
        self.bad("sdd", "2027.3.1", pub, "first published candidate is named 2027.1.1", march)
        self.bad("sdd", "2027.3.1-candidate.4", pub, "first published candidate is named 2027.1.1", march)

    def test_a_refused_tag_uses_up_no_number(self):
        # candidate.1 was refused or its run failed, so it is not in the published list: the owner deletes its tag and
        # pushes candidate.1 again (REQ-VER-04, AC-102); a refused release leaves the counter where it was
        self.ok("sdd", "2027.1.1-candidate.1", [])
        self.bad("sdd", "2027.1.1-candidate.2", [], "the candidate number must be 1, because build 1 has no published candidate")
        self.ok("sdd", "2027.1.2", ["sdd-v2027.1.1"])

    def test_a_candidate_number_is_exactly_one_above_the_newest_published_candidate(self):   # T-STATE02-07, AC-102, TOOL-10
        pub = ["sdd-v2027.1.1-candidate.1", "sdd-v2027.1.1", "sdd-v2027.1.2-candidate.1", "sdd-v2027.1.2-candidate.2", "apps-v2027.1.2-candidate.8"]
        self.ok("sdd", "2027.1.2-candidate.3", pub)
        for n in (1, 4, 7, 999999):
            self.bad("sdd", f"2027.1.2-candidate.{n}", pub, "[release:wrong_candidate] ")
        self.bad("sdd", "2027.1.2-candidate.4", pub, "must be 3, one above the newest published candidate of build 2 (candidate 2)")
        for module in ("sdd", "apps"):   # no published candidate: only number 1; the numbers compare as numbers, not as text
            self.ok(module, "2027.1.1-candidate.1", [])
            self.bad(module, "2027.1.1-candidate.7", [], "the candidate number must be 1")
            self.ok(module, "2027.1.1-candidate.11", [f"2027.1.1-candidate.{n}" for n in (9, 10)])
        self.ok("sdd", "2027.1.2-candidate.2", pub)   # a new run of the newest tag reads the same list
        self.ok("sdd", "2027.1.2", pub)   # a release has no candidate number
        # a refusal for another reason names no number that would mislead
        self.assertNotIn("wrong_candidate", "".join(name_problems("sdd", "2027.1.5-candidate.3", pub, JAN)))
        self.assertNotIn("wrong_candidate", "".join(name_problems("kit", "2027.1.1-candidate.3", [], JAN)))

    def test_the_list_is_per_module_and_ignores_the_name_itself(self):
        self.ok("kit", "2027.1.1", ["sdd-v2027.1.1", "sdd-v2027.1.2", "apps-v2027.1.1"])
        self.ok("sdd", "2027.1.2", ["sdd-v2027.1.1", "sdd-v2027.1.2"])   # a re-run of the same tag reads the same list
        self.ok("sdd", "2027.1.2", ["2027.1.1"])   # bare names read as the module's

    def test_the_kit_builds_no_candidates(self):
        self.bad("kit", "2027.1.1-candidate.1", [], "builds no candidates")


class OperatorLine(unittest.TestCase):
    def test_the_first_line_must_begin_with_operator_action(self):
        self.assertEqual(operator_line("Operator action: none; no migration.\n\nmore"), "Operator action: none; no migration.")
        for msg in ("", "Release 2027.1.1\nOperator action: none", "Operator action:", "operator action: none", "Operator action:   \n"):
            with self.assertRaises(ValueError): operator_line(msg)


class Shells(unittest.TestCase):   # T-VER01-04: the one parse of a shell tag
    def test_the_version_drops_the_candidate_suffix_and_the_build_field_is_build_dot_n(self):
        self.assertEqual(shell_version("apps-v2027.1.3-candidate.2"), ("2027.1.3", "3.2"))
        for bad in ("apps-v2027.1.3", "apps-v2027.01.3-candidate.2", "sdd-v2027.1.3-candidate.2", "apps-v0.1.0-candidate.1"):
            with self.assertRaises(ValueError): shell_version(bad)

    def test_the_docstring_says_how_a_candidate_is_pushed_again(self):   # T-STATE02-07 (R14)
        doc = " ".join(release_names.__doc__.split())
        shell = doc[doc.index("release_names.py shell-tag"):doc.index("release_names.py shell-version")]
        for text in (doc[doc.index("The checks (name_problems)"):], shell):
            self.assertIn("a refused candidate again under the number that the check expects", text)
            self.assertIn("again under the same number", text)
        self.assertNotIn("is retried as the next candidate number", doc)

    def test_a_retried_candidate_on_the_same_commit_is_the_one_taken(self):
        self.assertEqual(shell_tag(["apps-v2027.1.3-candidate.1", "apps-v2027.1.3-candidate.10", "apps-v2027.1.2", "kit-v2027.1.9-candidate.99"]),
                         "apps-v2027.1.3-candidate.10")
        with self.assertRaises(ValueError): shell_tag(["apps-v2027.1.3", "sdd-v2027.1.3-candidate.1"])


class Cli(unittest.TestCase):
    def run_check(self, name, published, message, at="2027-01-15T12:00:00Z"):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "p").write_text("\n".join(published) + "\n"); (Path(d) / "m").write_text(message)
            return subprocess.run([sys.executable, str(HERE / "release_names.py"), "check", "--module", "sdd", "--name", name,
                                   "--published", str(Path(d) / "p"), "--message", str(Path(d) / "m"), "--at", at],
                                  capture_output=True, text=True)

    def test_check_passes_a_good_name_and_message_and_names_every_problem(self):
        r = self.run_check("2027.1.1-candidate.1", OLD, "Operator action: none.\n")
        self.assertEqual(r.returncode, 0, r.stderr)
        r = self.run_check("2027.01.2", [], "no line")
        self.assertEqual(r.returncode, 1)
        self.assertIn("is not YEAR.MONTH.BUILD", r.stderr); self.assertIn("Operator action:", r.stderr)

    def test_check_help_prints_the_command_that_makes_the_published_list(self):   # EV1-06
        r = subprocess.run([sys.executable, str(HERE / "release_names.py"), "check", "--help"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn('gh api --paginate "repos/OWNER/REPO/actions/workflows/sdd-release.yml/runs?event=push&status=success"', r.stdout)
        self.assertIn("> published.txt", r.stdout)

    def test_shell_version_prints_the_settings_after_the_name_check(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "p").write_text("apps-v2027.1.2\n")
            run = lambda tag, at: subprocess.run([sys.executable, str(HERE / "release_names.py"), "shell-version", "--tag", tag,
                                                  "--published", str(Path(d) / "p"), "--at", at], capture_output=True, text=True)
            (Path(d) / "p").write_text("apps-v2027.1.2\napps-v2027.1.3-candidate.1\n")
            r = run("apps-v2027.1.3-candidate.2", "2027-01-20T00:00:00Z")
            self.assertEqual((r.returncode, r.stdout.strip()), (0, "MARKETING_VERSION=2027.1.3 CURRENT_PROJECT_VERSION=3.2"), r.stderr)
            (Path(d) / "p").write_text("apps-v2027.1.2\n")
            r = run("apps-v2027.1.3-candidate.2", "2027-01-20T00:00:00Z")   # the shells take the same number check (AC-102)
            self.assertEqual((r.returncode, r.stdout), (1, "")); self.assertIn("[release:wrong_candidate] ", r.stderr)
            r = run("apps-v2027.1.3-candidate.1", "2027-02-01T00:00:00Z")
            self.assertEqual(r.returncode, 1); self.assertIn("the build's month in UTC, 2027.2", r.stderr)


if __name__ == "__main__":
    unittest.main()
