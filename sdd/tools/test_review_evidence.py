#!/usr/bin/env python3
"""Tests for review_evidence.verdict (DEC-070)."""
import sys, unittest
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from review_evidence import verdict

H, OLD = "a" * 40, "b" * 40
def rv(login, state, body="", commit=H): return {"user": {"login": login}, "state": state, "body": body, "commit_id": commit}
GOOD = "Checked: compared MANIFEST rows 1-3 with the Actions runs"


class Verdict(unittest.TestCase):
    def test_approval_with_checked_line_passes(self):
        ok, _ = verdict([rv("demo", "APPROVED", GOOD)], "stephen", H); self.assertEqual(ok[0][0], "demo")

    def test_lgtm_does_not_count(self):
        ok, why = verdict([rv("demo", "APPROVED", "LGTM")], "stephen", H); self.assertFalse(ok); self.assertIn("Checked", why[0])

    def test_too_short_checked_line(self):
        ok, _ = verdict([rv("demo", "APPROVED", "Checked: ok")], "stephen", H); self.assertFalse(ok)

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


if __name__ == "__main__":
    unittest.main()
