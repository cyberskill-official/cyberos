#!/usr/bin/env python3
"""Tests for audit_exception.py's filter (PRG-2094): the excepted advisory passes, any other high fails, the advisory
reaching the production tree fails, a patch fails, the expiry fails. Synthetic audit JSON, no npm.

  python3 -m unittest sdd/tools/test_audit_exception.py
"""
import contextlib, datetime, io, json, os, sys, unittest, unittest.mock
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audit_exception as ae

ADV = {"name": "picomatch", "url": f"https://github.com/advisories/{ae.ADVISORY}", "severity": "high", "range": ae.RANGE}
DAY = ae.EXPIRES


def full(**extra):
    v = {"picomatch": {"severity": "high", "via": [dict(ADV)], "fixAvailable": {"name": "vitest", "isSemVerMajor": True}},
         "tinyglobby": {"severity": "high", "via": ["fdir", "picomatch"], "fixAvailable": True},
         "fdir": {"severity": "high", "via": ["picomatch"]},
         "vitest": {"severity": "high", "via": ["picomatch", "tinyglobby"]}}
    v.update(extra)
    return {"auditReportVersion": 2, "vulnerabilities": v}


CLEAN = {"auditReportVersion": 2, "vulnerabilities": {}}


class AuditException(unittest.TestCase):
    def test_excepted_advisory_passes(self):
        fails, excepted = ae.judge(full(), CLEAN, "4.0.7", DAY)
        self.assertEqual(fails, [])
        self.assertEqual(excepted, ["fdir", "picomatch", "tinyglobby", "vitest"])

    def test_other_high_fails(self):
        other = {"severity": "high", "via": [{"name": "x", "url": "https://github.com/advisories/GHSA-aaaa-aaaa-aaaa"}]}
        fails, _ = ae.judge(full(x=other), CLEAN, "4.0.7", DAY)
        self.assertTrue(any(f.startswith("x (high)") for f in fails))

    def test_mixed_chain_fails(self):   # a package reached by the advisory and by another high one is not excepted
        fails, _ = ae.judge(full(y={"severity": "critical", "via": ["picomatch", "x"]},
                                 x={"severity": "moderate", "via": [{"name": "x", "url": "u/GHSA-bbbb"}]}), CLEAN, "4.0.7", DAY)
        self.assertTrue(any(f.startswith("y (critical)") for f in fails))

    def test_production_reach_fails(self):
        fails, _ = ae.judge(full(), {"auditReportVersion": 2, "vulnerabilities": {"picomatch": {"severity": "high", "via": [ADV]}}}, "4.0.7", DAY)
        self.assertTrue(any("production tree" in f for f in fails))
        moderate = {"auditReportVersion": 2, "vulnerabilities": {"tinyglobby": {"severity": "moderate", "via": ["picomatch"]}}}
        self.assertTrue(any("production tree" in f for f in ae.judge(full(), moderate, "4.0.7", DAY)[0]))

    def test_patch_fails(self):
        changed = full(); changed["vulnerabilities"]["picomatch"]["via"][0]["range"] = "<4.0.8"
        self.assertTrue(ae.judge(changed, CLEAN, "4.0.7", DAY)[0])
        fixable = full(); fixable["vulnerabilities"]["picomatch"]["fixAvailable"] = True
        self.assertTrue(ae.judge(fixable, CLEAN, "4.0.7", DAY)[0])
        fixable["vulnerabilities"]["picomatch"]["fixAvailable"] = {"name": "vite", "version": "9.9.9", "isSemVerMajor": False}
        self.assertTrue(ae.judge(fixable, CLEAN, "4.0.7", DAY)[0])
        self.assertTrue(ae.judge(full(), CLEAN, "not-a-version", DAY)[0])
        self.assertTrue(ae.judge(full(), CLEAN, "4.0.8", DAY)[0])
        self.assertTrue(ae.judge(full(), CLEAN, None, DAY)[0])

    def test_expired_fails(self):
        fails, _ = ae.judge(full(), CLEAN, "4.0.7", DAY + datetime.timedelta(days=1))
        self.assertTrue(any("expired" in f for f in fails))

    def test_renewed_to_2027_02_16_with_the_same_conditions(self):   # Stephen's renewal, batch 13 E1 B, DEC-472, in the same form as REC-AUDIT-006 TOOL-5
        self.assertEqual(ae.EXPIRES, datetime.date(2027, 2, 16))
        self.assertEqual((ae.ADVISORY, ae.PACKAGE, ae.RANGE, ae.FAIL_AT), ("GHSA-fc5q-39xc-vjpf", "picomatch", "<=4.0.7", ("high", "critical")))
        self.assertEqual(ae.judge(full(), CLEAN, "4.0.7", datetime.date(2027, 1, 18))[0], [])   # the day after the old expiry passes
        self.assertTrue(any("expired" in f for f in ae.judge(full(), CLEAN, "4.0.7", datetime.date(2027, 2, 17))[0]))   # the day after the new expiry fails

    def test_expiry_warning_covers_the_last_seven_days_only(self):
        day = datetime.timedelta(days=1)
        self.assertIsNone(ae.expiry_warning(DAY - 8 * day))
        for left in range(0, 8):
            with self.subTest(left=left):
                w = ae.expiry_warning(DAY - left * day)
                self.assertIn(f"expires on {DAY} ({left} day{'' if left == 1 else 's'} left)", w)
                self.assertIn(f"before the gate fails on {DAY + day}", w)
        self.assertIsNone(ae.expiry_warning(DAY + day))   # after expiry judge() fails; no warning on top

    def run_main(self, today, ci, actions=None):
        def npm(app, *args):
            return "4.0.7\n" if args[0] == "view" else json.dumps(full() if "--omit=dev" not in args else CLEAN)
        env = {k: v for k, v in os.environ.items() if k != "GITHUB_ACTIONS"}
        if ci: env["GITHUB_ACTIONS"] = "true"
        if actions is not None: env["GITHUB_ACTIONS"] = actions
        out = io.StringIO()
        with unittest.mock.patch.object(ae, "npm", npm), unittest.mock.patch.object(ae, "utc_today", return_value=today), \
                unittest.mock.patch.dict(os.environ, env, clear=True), contextlib.redirect_stdout(out):
            code = ae.main()
        return code, out.getvalue()

    def test_main_prints_the_expiry_warning_in_the_last_week(self):
        code, out = self.run_main(DAY - datetime.timedelta(days=8), ci=True)
        self.assertEqual(code, 0, out); self.assertNotIn("expires soon", out); self.assertNotIn("WARNING", out)
        code, out = self.run_main(DAY - datetime.timedelta(days=7), ci=True)
        self.assertEqual(code, 0, out)   # a warning only: the run still passes
        self.assertIn(f"::warning title=Dependency audit exception expires soon::the exception for {ae.ADVISORY} expires on {DAY} (7 days left)", out)
        code, out = self.run_main(DAY, ci=False)
        self.assertEqual(code, 0, out); self.assertIn(f"WARNING the exception for {ae.ADVISORY} expires on {DAY} (0 days left)", out)
        code, out = self.run_main(DAY, ci=False, actions="false")   # review round 2 L2-7: "false" is a local run
        self.assertEqual(code, 0, out); self.assertNotIn("::warning", out)
        self.assertIn(f"WARNING the exception for {ae.ADVISORY} expires on {DAY} (0 days left)", out)
        code, out = self.run_main(DAY + datetime.timedelta(days=1), ci=False)
        self.assertEqual(code, 1, out); self.assertIn("expired", out); self.assertNotIn("WARNING", out)

    def test_main_fails_with_a_fail_line_on_an_answer_that_is_not_json_or_no_registry(self):   # audit-picomatch-exception-lows
        def npm(app, *args):
            return "" if args[0] == "view" else "npm ERR! network"
        out = io.StringIO()
        with unittest.mock.patch.object(ae, "npm", npm), unittest.mock.patch.object(ae, "utc_today", return_value=DAY - datetime.timedelta(days=30)), \
                contextlib.redirect_stdout(out):
            code = ae.main()
        self.assertEqual(code, 1, out.getvalue())
        self.assertIn("FAIL npm audit gave no version 2 report: {'error': 'npm audit gave no JSON: npm ERR! network'}", out.getvalue())
        fails, _ = ae.judge(full(), CLEAN, None, DAY - datetime.timedelta(days=30))
        self.assertIn("the registry could not be read", " ".join(fails)); self.assertNotIn("a patched version may exist", " ".join(fails))

    def test_advisory_elsewhere_is_not_excepted(self):   # the advisory counts only in the picomatch entry itself
        fails, _ = ae.judge(full(evil={"severity": "critical", "via": [dict(ADV)]}), CLEAN, "4.0.7", DAY)
        self.assertTrue(any(f.startswith("evil (critical)") for f in fails))

    def test_unexpected_report_fails(self):
        for bad in ({"error": {"code": "ENOLOCK"}}, {}, [], {"auditReportVersion": 1, "advisories": {"1": {"severity": "critical"}}}):
            self.assertTrue(ae.judge(bad, CLEAN, "4.0.7", DAY)[0], bad)
            self.assertTrue(ae.judge(full(), bad, "4.0.7", DAY)[0], bad)


if __name__ == "__main__":
    unittest.main()
