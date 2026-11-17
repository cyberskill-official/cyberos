#!/usr/bin/env python3
"""Tests for audit_exception.py's filter (PRG-2094): the excepted advisory passes, any other high fails, the advisory
reaching the production tree fails, a patch fails, the expiry fails. Synthetic audit JSON, no npm.

  python3 -m unittest sdd/tools/test_audit_exception.py
"""
import datetime, sys, unittest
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

    def test_advisory_elsewhere_is_not_excepted(self):   # the advisory counts only in the picomatch entry itself
        fails, _ = ae.judge(full(evil={"severity": "critical", "via": [dict(ADV)]}), CLEAN, "4.0.7", DAY)
        self.assertTrue(any(f.startswith("evil (critical)") for f in fails))

    def test_unexpected_report_fails(self):
        for bad in ({"error": {"code": "ENOLOCK"}}, {}, [], {"auditReportVersion": 1, "advisories": {"1": {"severity": "critical"}}}):
            self.assertTrue(ae.judge(bad, CLEAN, "4.0.7", DAY)[0], bad)
            self.assertTrue(ae.judge(full(), bad, "4.0.7", DAY)[0], bad)


if __name__ == "__main__":
    unittest.main()
