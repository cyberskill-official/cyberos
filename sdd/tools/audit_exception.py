#!/usr/bin/env python3
"""Dependency audit with one named, expiring exception (PRG-2094, audit-picomatch-exception).

Runs npm audit on app/package-lock.json and fails on every high or critical finding, except the findings that flow
only from ADVISORY in PACKAGE, as the audit's `via` chains show. The exception holds only while all of these do:
  - the production tree (npm audit --omit=dev) has no high or critical finding at all, so PACKAGE and everything
    depending on it stays dev tooling;
  - no patched version exists: the advisory's range is still RANGE, npm offers no non-breaking fix for PACKAGE, and
    the registry's latest PACKAGE is inside RANGE;
  - today (UTC) is on or before EXPIRES.
Every run prints the excepted advisory. From WARN_DAYS days before EXPIRES, every run also prints a warning that the
exception expires soon (REC-AUDIT-006 TOOL-5). Thus Stephen decides the renewal before the gate fails. The four
constants below are the one place where the exception lives. When the advisory is fixed, delete the four constants
and this script. The gate step then goes back to plain npm audit.

  python3 sdd/tools/audit_exception.py          (from the repository root; the gate's audit step)
"""
import datetime, json, os, subprocess, sys
from pathlib import Path

ADVISORY = "GHSA-fc5q-39xc-vjpf"   # picomatch ReDoS, high, no patched version (Stephen's choice A, PRG-2094)
PACKAGE = "picomatch"
RANGE = "<=4.0.7"                  # the vulnerable range when excepted; a changed range means a patch, re-review
EXPIRES = datetime.date(2027, 2, 16)   # renewed 30 days from 2027-01-17, same conditions (Stephen, batch 13 E1 B, DEC-472; the conditions of DEC-413)
WARN_DAYS = 7                          # the warning starts EXPIRES - WARN_DAYS (UTC), the last week of the exception
FAIL_AT = ("high", "critical")


def version(v):
    try: return tuple(int(x) for x in v.split("-")[0].split("+")[0].split("."))
    except (AttributeError, ValueError): return None


def judge(full, prod, latest, today):
    """(failures, excepted names) for the full and --omit=dev audit JSON, the registry's latest PACKAGE, the date."""
    for name, a in (("npm audit", full), ("npm audit --omit=dev", prod)):   # fail closed on anything but report v2
        if not isinstance(a, dict) or "error" in a or a.get("auditReportVersion") != 2 or not isinstance(a.get("vulnerabilities"), dict):
            return [f"{name} gave no version 2 report: {str(a)[:300]}"], []
    fails, vulns = [], full["vulnerabilities"]
    ours = lambda via: isinstance(via, dict) and via.get("url") == f"https://github.com/advisories/{ADVISORY}" and via.get("name") == PACKAGE
    excepted, grew = set(), True
    while grew:   # excepted: PACKAGE's entry whose via is the advisory only, then entries whose every via is excepted
        grew = False
        for name, v in vulns.items():
            if name not in excepted and v.get("via") and all((name == PACKAGE and ours(x)) or (isinstance(x, str) and x in excepted) for x in v["via"]):
                excepted.add(name); grew = True
    for name, v in sorted(vulns.items()):
        if v.get("severity") in FAIL_AT and name not in excepted:
            fails.append(f"{name} ({v['severity']}): via {', '.join(x if isinstance(x, str) else x.get('url', '?') for x in v.get('via', []))}")
    prod_v = prod["vulnerabilities"]
    prod_hits = sorted(n for n, v in prod_v.items() if v.get("severity") in FAIL_AT or n in excepted or n == PACKAGE)
    if prod_hits: fails.append(f"production tree (--omit=dev) has {', '.join(prod_hits)}: the exception covers dev tooling only")
    ranges = {x.get("range") for x in vulns.get(PACKAGE, {}).get("via", []) if ours(x)}
    if ranges and ranges != {RANGE}: fails.append(f"{ADVISORY} range is now {sorted(ranges)}, not {RANGE}: a patch may exist, re-review")
    fix = vulns.get(PACKAGE, {}).get("fixAvailable")   # PACKAGE's own entry only: npm marks vite fixable today with no patch
    if fix is True or (isinstance(fix, dict) and not fix.get("isSemVerMajor")):
        fails.append(f"npm offers a non-breaking fix for {PACKAGE} ({fix}): apply it (npm audit fix)")
    last = version(RANGE.lstrip("<="))
    if latest is None:   # npm view gave nothing (offline, or the registry failed): say so, not "a patch may exist"
        fails.append(f"the registry could not be read (npm view {PACKAGE} version gave no answer; offline?): whether a patch exists is unknown")
    elif version(latest) is None or version(latest) > last:
        fails.append(f"registry's latest {PACKAGE} is {latest!r}, outside {RANGE}: a patched version may exist, re-review")
    if today > EXPIRES: fails.append(f"the exception for {ADVISORY} expired: its last day was {EXPIRES}")
    return fails, sorted(excepted)


def expiry_warning(today):
    """The warning text for the last WARN_DAYS days up to EXPIRES, else None (after EXPIRES judge() fails instead)."""
    left = (EXPIRES - today).days
    if 0 <= left <= WARN_DAYS:
        return (f"the exception for {ADVISORY} expires on {EXPIRES} ({left} day{'' if left == 1 else 's'} left): renew it "
                f"with a reason, or remove it, before the gate fails on {EXPIRES + datetime.timedelta(days=1)}")
    return None


def utc_today():
    return datetime.datetime.now(datetime.timezone.utc).date()


def npm(app, *args):
    return subprocess.run(["npm", *args], cwd=app, capture_output=True, text=True).stdout


def main():
    app = Path(__file__).resolve().parents[2] / "app"
    def audit(*extra):
        # an answer that is not JSON is a failed report with a FAIL line, never a traceback (audit-picomatch-exception-lows)
        text = npm(app, "audit", "--package-lock-only", "--json", *extra)
        try: return json.loads(text or '{"error": "no output"}')
        except json.JSONDecodeError: return {"error": "npm audit gave no JSON: " + text[:200]}
    latest = npm(app, "view", PACKAGE, "version").strip() or None
    today = utc_today()
    fails, excepted = judge(audit(), audit("--omit=dev"), latest, today)
    note = f"EXCEPTED {ADVISORY} ({PACKAGE} {RANGE}, dev tooling only; PRG-2094), expires {EXPIRES}: {len(excepted)} findings ({', '.join(excepted) or 'none now'})"
    ci = os.environ.get("GITHUB_ACTIONS") == "true"   # a CI run only when GitHub sets it so (review round 2 L2-7)
    print(f"::warning title=Dependency audit exception::{note}" if ci else note)
    soon = expiry_warning(today)
    if soon: print(f"::warning title=Dependency audit exception expires soon::{soon}" if ci else f"WARNING {soon}")
    for f in fails: print(f"FAIL {f}")
    print("dependency audit: " + ("failed" if fails else "passed (high and critical, one named exception)"))
    return 1 if fails else 0


if __name__ == "__main__":
    sys.exit(main())
