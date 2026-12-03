#!/usr/bin/env python3
"""Tests for sdd_config.py's keys of constitution v0.11 (T-GOD02-07; AC-87, plan §6 row 87): `[roles] agent_account`,
empty or a GitHub login that `[review] approval_optional_authors` lists, and `[enforcement] god_risks_from_dec`, 0 (off)
by default. Read with tomllib and with the subset parser used without it (Python 3.10).

  python3 -m unittest sdd/tools/test_sdd_config.py
"""
import copy, os, re, sys, tempfile, unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sdd_config  # noqa: E402

REAL = sdd_config.ROOT / "sdd/sdd.toml"


def load_with(edit, fallback=False):
    """(config, problems) of the repository's sdd.toml, without the two keys whatever it sets them to (the setup and the
    adoption set them; review round 2, M-b), with `edit` applied to its text, read by tomllib or the subset parser."""
    text = re.sub(r"(?m)^(?:agent_account|god_risks_from_dec)\s*=.*\n", "", REAL.read_text(encoding="utf-8"))
    with tempfile.TemporaryDirectory() as d:
        p = Path(d) / "sdd.toml"; p.write_text(edit(text), encoding="utf-8")
        with mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": "1" if fallback else "0"}):
            return sdd_config.load(p)


def in_section(text, section, line):
    """`line` added as the first key of [section]."""
    assert text.count(f"\n[{section}]\n") == 1, section
    return text.replace(f"\n[{section}]\n", f"\n[{section}]\n{line}\n")


def agent_problems(cfg):
    return [p for p in sdd_config.check_values(cfg)[0] if p.startswith("roles.agent_account")]


class GodKeys(unittest.TestCase):
    def test_defaults_are_off_and_empty(self):
        self.assertEqual(sdd_config.KIT_DEFAULTS["enforcement"]["god_risks_from_dec"], 0)
        self.assertEqual(sdd_config.KIT_DEFAULTS["roles"]["agent_account"], "")
        for fallback in (False, True):
            with self.subTest(fallback=fallback):
                cfg, problems = load_with(lambda t: t, fallback)
                self.assertEqual(problems, [])   # neither key is a required project value
                self.assertEqual(cfg["enforcement"]["god_risks_from_dec"], 0)
                self.assertEqual(cfg["roles"]["agent_account"], "")

    def test_both_keys_are_read(self):
        for fallback in (False, True):
            with self.subTest(fallback=fallback):
                cfg, problems = load_with(lambda t: in_section(in_section(t, "enforcement", "god_risks_from_dec = 361"),
                                                               "roles", 'agent_account = "cyberos-agent"'), fallback)
                self.assertEqual(problems, [])
                self.assertEqual(cfg["enforcement"]["god_risks_from_dec"], 361)
                self.assertEqual(cfg["roles"]["agent_account"], "cyberos-agent")

    def test_mistyped_values_are_problems(self):
        for edit, needle in ((lambda t: in_section(t, "enforcement", 'god_risks_from_dec = "361"'), "enforcement.god_risks_from_dec must be int"),
                             (lambda t: in_section(t, "roles", "agent_account = 1"), "roles.agent_account must be str"),
                             (lambda t: in_section(t, "roles", 'agent_account = ["cyberos-agent"]'), "roles.agent_account must be str")):
            for fallback in (False, True):
                with self.subTest(needle=needle, fallback=fallback):
                    cfg, problems = load_with(edit, fallback)
                    self.assertTrue(any(needle in p for p in problems), problems)
                    self.assertEqual(cfg["enforcement"]["god_risks_from_dec"], 0)   # the default stands
                    self.assertEqual(cfg["roles"]["agent_account"], "")

    def test_agent_account_empty_or_a_login_exempt_from_approval(self):
        base = copy.deepcopy(sdd_config.CONFIG)
        base["roles"]["agent_account"] = ""; base["review"]["approval_optional_authors"] = ["zintaen"]
        self.assertEqual(agent_problems(base), [])   # empty passes
        unlisted = copy.deepcopy(base); unlisted["roles"]["agent_account"] = "cyberos-agent"
        self.assertEqual(agent_problems(unlisted), ["roles.agent_account: cyberos-agent is not in review.approval_optional_authors"
                                                    " — list it there (C-37 v0.11) or leave agent_account empty"])
        listed = copy.deepcopy(unlisted); listed["review"]["approval_optional_authors"] = ["zintaen", "CyberOS-Agent"]
        self.assertEqual(agent_problems(listed), [])   # GitHub logins are compared without case
        approver = copy.deepcopy(listed); approver["review"]["approvers"] = ["zintaen", "cyberskill-demo", "cyberos-agent"]
        self.assertEqual(agent_problems(approver), ["roles.agent_account: cyberos-agent is in review.approvers — an agent session's"
                                                    " account never approves (C-37 v0.11); remove it there"])
        nobody = copy.deepcopy(listed); nobody["review"]["approvers"] = []   # review round 3, L-4: any non-author would approve
        self.assertEqual(agent_problems(nobody), ["roles.agent_account: cyberos-agent is set but review.approvers is empty, so an approval"
                                                  " by any account other than the author counts, the agent's included (C-37 v0.11); list the approvers"])
        unset = copy.deepcopy(nobody); unset["roles"]["agent_account"] = ""
        self.assertEqual(agent_problems(unset), [])   # without an agent account an empty list stays a note
        for bad in ("cyberos agent", "-cyberos", "cyberos--agent", " cyberos-agent", "a" * 40, "zintaen@example.invalid"):
            with self.subTest(bad=bad):
                cfg = copy.deepcopy(listed); cfg["roles"]["agent_account"] = bad
                cfg["review"]["approval_optional_authors"] = ["zintaen", bad]   # listed or not, it is no login
                self.assertTrue(any(re.match(r"roles\.agent_account: .* is not a GitHub login$", p) for p in agent_problems(cfg)), agent_problems(cfg))


if __name__ == "__main__":
    unittest.main()
