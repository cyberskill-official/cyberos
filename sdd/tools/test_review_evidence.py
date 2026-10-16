#!/usr/bin/env python3
"""Tests for review_evidence.verdict, decide and review_config (DEC-070, DEC-077, DEC-086, DEC-099)."""
import re, sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import contextlib, io
import review_evidence
def quiet(f):   # review_config explains a refused configuration on stdout; keep the test log readable (nit 4, PR #271)
    def g(*a):
        with contextlib.redirect_stdout(io.StringIO()): return f(*a)
    return g
optional_authors, review_config = quiet(review_evidence.optional_authors), quiet(review_evidence.review_config)
from review_evidence import decide, verdict


def with_approvers(toml_text, value):   # the fixtures set the list whatever the repository's own value is (REV-SDD-008 step 2)
    lines = re.findall(r"^approvers = .*$", toml_text, flags=re.M)
    if len(lines) != 1:   # agent review 6199187322 AR-03: refuse a missing or duplicated line, and not by assert (-O)
        raise ValueError(f"sdd.toml has {len(lines)} approvers lines, expected 1")
    return re.sub(r"^approvers = .*$", f"approvers = {value}", toml_text, flags=re.M)
REPO_TOML = Path(__file__).resolve().parents[1] / "sdd.toml"

H, OLD = "a" * 40, "b" * 40
def rv(login, state, body="", commit=H): return {"user": {"login": login}, "state": state, "body": body, "commit_id": commit}
GOOD = "Checked: compared MANIFEST rows 1-3 with the Actions runs"


class Verdict(unittest.TestCase):
    def test_approval_with_checked_line_passes(self):
        ok, _ = verdict([rv("demo", "APPROVED", GOOD)], "stephen", H); self.assertEqual(ok[0][0], "demo")

    def test_message_is_optional(self):  # DEC-077
        for body in ("", "LGTM", "Checked: ok"):
            ok, _ = verdict([rv("demo", "APPROVED", body)], "stephen", H); self.assertTrue(ok, body)

    def test_markdown_bold_label_is_accepted(self):
        ok, _ = verdict([rv("demo", "APPROVED", "**Checked:** read the script, only SELECTs inside a read-only transaction")], "stephen", H); self.assertTrue(ok)

    def test_author_cannot_satisfy_it(self):
        ok, _ = verdict([rv("stephen", "APPROVED", GOOD)], "stephen", H); self.assertFalse(ok)

    def test_approval_on_an_older_commit_does_not_count(self):
        ok, why = verdict([rv("demo", "APPROVED", GOOD, OLD)], "stephen", H); self.assertFalse(ok); self.assertIn("head commit", why[0])

    def test_latest_decision_wins(self):
        ok, _ = verdict([rv("demo", "APPROVED", GOOD), rv("demo", "CHANGES_REQUESTED", "Checked: found a bug in the query")], "stephen", H)
        self.assertFalse(ok)
        ok, _ = verdict([rv("demo", "CHANGES_REQUESTED", "x"), rv("demo", "APPROVED", GOOD)], "stephen", H); self.assertTrue(ok)

    def test_dismissed_approval_does_not_count(self):
        ok, _ = verdict([rv("demo", "APPROVED", GOOD), rv("demo", "DISMISSED", GOOD)], "stephen", H); self.assertFalse(ok)

    def test_unfilled_template_does_not_count(self):
        body = "Terminal output:\n```text\n<paste my actual output>\n```\nChecked: Seven subject artifacts at `<full commit>`, hashes against PRG-238"
        ok, why = verdict([rv("demo", "APPROVED", body)], "stephen", H); self.assertFalse(ok); self.assertIn("placeholder", why[0])

    def test_html_tags_and_tokens_are_not_placeholders(self):
        body = "<details><summary>hashes</summary>all match</details>\n<a href=\"x\">run</a> commit:<sha> for:<T-ID>\n" + GOOD
        ok, _ = verdict([rv("demo", "APPROVED", body)], "stephen", H); self.assertTrue(ok)

    def test_plain_comments_do_not_change_the_decision(self):
        ok, _ = verdict([rv("demo", "APPROVED", GOOD), rv("demo", "COMMENTED", "nit")], "stephen", H); self.assertTrue(ok)


class Decide(unittest.TestCase):   # DEC-086: approval optional for the configured authors only
    def test_optional_author_passes_without_any_review(self):
        passed, lines = decide([], "zintaen", H, ["zintaen"]); self.assertTrue(passed); self.assertIn("approval optional", lines[-1])

    def test_other_author_still_needs_an_approval(self):
        passed, _ = decide([], "dependabot[bot]", H, ["zintaen"]); self.assertFalse(passed)
        passed, _ = decide([rv("zintaen", "APPROVED")], "dependabot[bot]", H, ["zintaen"]); self.assertTrue(passed)

    def test_empty_list_restores_the_approval_rule(self):
        passed, _ = decide([], "zintaen", H, []); self.assertFalse(passed)

    def test_optional_author_still_reports_reviews_given(self):
        passed, lines = decide([rv("demo", "APPROVED", GOOD)], "zintaen", H, ["zintaen"])
        self.assertTrue(passed); self.assertTrue(any(l.startswith("ok: demo") for l in lines))

    def test_repository_configuration_lists_stephen(self):
        self.assertEqual(optional_authors(), ["zintaen"])

    def test_configuration_fails_closed(self):   # RV6-F3
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "sdd.toml"
            self.assertEqual(optional_authors(p), [])                                  # missing file
            p.write_text("[review]\napproval_optional_authors = [\"zintaen\"\n", encoding="utf-8")
            self.assertEqual(optional_authors(p), [])                                  # malformed TOML
            p.write_text("[review]\napproval_optional_authors = \"zintaen\"\n", encoding="utf-8")
            self.assertEqual(optional_authors(p), [])                                  # wrong type
            p.write_text("[review]\napproval_optional_authors = []\n", encoding="utf-8")
            self.assertEqual(optional_authors(p), [])                                  # explicitly empty
            p.write_text("[project]\nname = \"x\"\n", encoding="utf-8")
            self.assertEqual(optional_authors(p), [])                                  # section absent
            p.write_text("[review]\napproval_optional_authors = [\"zintaen\"]\n", encoding="utf-8")
            self.assertEqual(optional_authors(p), [])                                  # incomplete file (project values missing)
            full = REPO_TOML.read_text(encoding="utf-8")
            p.write_text(full, encoding="utf-8")
            self.assertEqual(optional_authors(p), ["zintaen"])                         # complete file, explicit list
            p.write_text(with_approvers(full, '["cyberskill-demo"]'), encoding="utf-8")
            self.assertEqual(review_config(p), ([], []))                               # invalid: the exempt author is not an approver
            p.write_text(with_approvers(full, '["zintaen", "cyberskill-demo"]'), encoding="utf-8")
            self.assertEqual(review_config(p), (["zintaen"], ["zintaen", "cyberskill-demo"]))

    def test_a_problem_outside_review_keeps_the_approvers(self):   # REC-AUDIT-004 F-137: fail closed, never wider
        import tempfile
        full = with_approvers(REPO_TOML.read_text(encoding="utf-8"), '["zintaen", "cyberskill-demo"]')
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "sdd.toml"
            for edit in (('constitution_id = "CONST-SDD-001"', 'constitution_id = "not-an-id"'),   # a bad value elsewhere
                         ('[docs]', '[docs]\nsurplus = 1'),                                        # an unknown key elsewhere
                         ('name = "CyberOS"\n', '')):                                               # a missing project value
                self.assertIn(edit[0], full)
                p.write_text(full.replace(*edit, 1), encoding="utf-8")
                self.assertEqual(review_config(p), ([], ["zintaen", "cyberskill-demo"]), edit)   # exemptions off, approvers kept
            for edit in (('approvers = ["zintaen", "cyberskill-demo"]', 'approvers = ["not a login"]'),
                         ('approvers = ["zintaen", "cyberskill-demo"]', 'approvers = "zintaen"')):
                p.write_text(full.replace(*edit, 1), encoding="utf-8")
                self.assertEqual(review_config(p), ([], []), edit)   # [review] itself is broken: nothing to keep
            out = io.StringIO()
            p.write_text(full.replace('constitution_id = "CONST-SDD-001"', 'constitution_id = "not-an-id"'), encoding="utf-8")
            with contextlib.redirect_stdout(out): review_evidence.review_config(p)
            self.assertIn("docs.constitution_id", out.getvalue()); self.assertIn("approvers kept", out.getvalue())


class Approvers(unittest.TestCase):   # DEC-099: only listed approvers count, an empty list counts any non-author
    def test_exempt_authors_compare_without_case(self):   # nit 1 of the review on PR #271
        passed, _ = decide([], "Zintaen", H, ["zintaen"], self.LIST); self.assertTrue(passed)

    LIST = ["zintaen", "cyberskill-demo"]

    def test_listed_approver_counts(self):
        passed, _ = decide([rv("cyberskill-demo", "APPROVED")], "dependabot[bot]", H, ["zintaen"], self.LIST); self.assertTrue(passed)
        passed, _ = decide([rv("Zintaen", "APPROVED")], "dependabot[bot]", H, ["zintaen"], self.LIST); self.assertTrue(passed)   # logins are case-insensitive

    def test_unlisted_approver_does_not_count(self):
        passed, lines = decide([rv("new-member", "APPROVED", GOOD)], "dependabot[bot]", H, ["zintaen"], self.LIST)
        self.assertFalse(passed); self.assertTrue(any("not in [review] approvers" in l for l in lines))
        self.assertIn("by one of zintaen, cyberskill-demo", lines[-1])

    def test_empty_list_counts_any_non_author(self):
        passed, _ = decide([rv("new-member", "APPROVED")], "dependabot[bot]", H, ["zintaen"], []); self.assertTrue(passed)

    def test_the_author_never_counts_even_when_listed(self):
        passed, _ = decide([rv("cyberskill-demo", "APPROVED")], "cyberskill-demo", H, ["zintaen"], self.LIST); self.assertFalse(passed)

    def test_exempt_author_passes_whatever_the_list(self):
        passed, _ = decide([], "zintaen", H, ["zintaen"], self.LIST); self.assertTrue(passed)

    def test_repository_list_is_set_after_the_v08_gate(self):   # DEC-099, DEC-149: REV-SDD-008 section 2 step 2
        self.assertEqual(review_config(), (["zintaen"], ["zintaen", "cyberskill-demo"]))


class Bots(unittest.TestCase):   # H-1, review 6086357463
    def test_a_bot_approval_is_no_approval(self):
        for user in ({"login": "github-actions[bot]", "type": "Bot"}, {"login": "some-app", "type": "Bot"}, {"login": "x[bot]"}):
            with self.subTest(user=user):
                self.assertFalse(decide([{"user": user, "state": "APPROVED", "body": GOOD, "commit_id": H}], "writer", H, [], [])[0])
        self.assertTrue(decide([rv("demo", "APPROVED", GOOD)], "writer", H, [], [])[0])   # a person's approval still counts
        bot = {"user": {"login": "github-actions[bot]", "type": "Bot"}, "state": "APPROVED", "body": GOOD, "commit_id": H}
        self.assertTrue(decide([rv("demo", "APPROVED", GOOD), bot], "writer", H, [], [])[0])   # nor does a bot's undo it


class Workflows(unittest.TestCase):
    """The approval check's workflows (reviews 6074616562 M-A and 6075231955 findings 1 and 3)."""
    ROOT = Path(__file__).resolve().parents[2]

    def rerun_script(self):
        wf = (self.ROOT / ".github/workflows/review-evidence-rerun.yml").read_text(encoding="utf-8")
        body = wf[wf.index("        run: |\n") + len("        run: |\n"):]
        return "\n".join(l[10:] for l in body.splitlines())

    def run_with_stub(self, runs, refused=(), view_once=()):
        """Run the step under bash -e with a stub gh; runs maps run id -> status, `refused` lists completed runs whose
        re-run the API refuses. Returns (exit code, re-run ids)."""
        import tempfile
        with tempfile.TemporaryDirectory() as t:
            return self._run(Path(t), runs, refused, view_once)

    def _run(self, d, runs, refused, view_once):
        import os, subprocess
        log = d / "reruns"
        (d / "gh").write_text("#!/bin/bash\n"
            'case "$1 $2" in\n'
            f'  "run list") printf "%s\\n" {" ".join(runs)} ;;\n'
            '  "run view") case "$3" in ' + " ".join(  # view_once: the status reads once, then the API fails
                (f'{i}) if [ -e {d}/viewed-{i} ]; then exit 1; fi; touch {d}/viewed-{i}; echo {st} ;;' if i in view_once
                 else f'{i}) echo {st} ;;') for i, st in runs.items()) + ' esac ;;\n'
            f'  "run rerun") case "$3" in ' + " ".join(f'{i}) {"exit 1" if st != "completed" or i in refused else "echo $3 >> " + str(log)} ;;' for i, st in runs.items()) + ' esac ;;\n'
            "esac\n")
        (d / "gh").chmod(0o700)
        (d / "sleep").write_text("#!/bin/bash\n"); (d / "sleep").chmod(0o700)
        r = subprocess.run(["bash", "-e", "-c", self.rerun_script()], capture_output=True, text=True,
                           env={**os.environ, "PATH": f"{d}:{os.environ['PATH']}", "HEAD": "h" * 40})
        return r.returncode, (log.read_text().split() if log.exists() else [])

    def test_every_run_of_the_head_is_re_run(self):
        self.assertEqual(self.run_with_stub({"11": "completed", "10": "completed"}), (0, ["11", "10"]))

    def test_a_run_still_going_does_not_stop_the_others(self):
        self.assertEqual(self.run_with_stub({"12": "completed", "11": "in_progress", "10": "completed"}), (0, ["12", "10"]))

    def test_a_refused_re_run_of_a_completed_run_fails_the_job(self):   # review 6075850186: not "still running"
        code, done = self.run_with_stub({"12": "completed", "11": "completed"}, refused=("12",))
        self.assertNotEqual(code, 0)

    def test_an_unreadable_status_after_a_refused_re_run_fails_the_job(self):   # review 6078274992, R4-1-R
        code, _ = self.run_with_stub({"12": "completed", "11": "completed"}, refused=("12",), view_once=("12",))
        self.assertNotEqual(code, 0)

    def test_no_concurrency_group_cancels_a_re_run(self):
        for p in (".github/workflows/review-evidence.yml", "sdd/tools/templates/review-evidence-installed.yml"):
            text = (self.ROOT / p).read_text(encoding="utf-8")
            self.assertFalse(any(l.lstrip().startswith("concurrency:") for l in text.splitlines()), p)   # job level too
            self.assertIn("edited]", text)


if __name__ == "__main__":
    unittest.main()
