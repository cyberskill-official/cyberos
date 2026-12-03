#!/usr/bin/env python3
"""Tests for sdd_config.py's reading of the kit's off setting (T-KITOFF01-01; REQ-KITOFF-01, plan §23).

`sdd_config.kit_off()` is the one reader every tool calls (DEC-248): only `[kit] off = true` turns the kit off, a
missing key is on, any other value is a configuration problem and leaves the kit on, and off is never one of the pin's
keys. kit.py, which a project commits alone as sdd/kit.py, reads the key itself; these tests hold the two readers to
the same answers. Each case runs with tomllib (where it exists) and with the subset parser used on Python 3.10.

  python3 -m unittest sdd/tools/test_sdd_config.py
  SDD_FORCE_TOML_FALLBACK=1 python3 -m unittest sdd/tools/test_sdd_config.py   # as on Python 3.10 (no tomllib)

Python 3.10+, standard library only. Never touches the working repository's files.
"""
import base64, os, shutil, sys, tempfile, unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sdd_config
import kit

try:
    import tomllib
except ImportError:   # Python 3.10
    tomllib = None

_PUB = bytes.fromhex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")   # RFC 8032 test 1
SIGNER = "ssh-ed25519 " + base64.b64encode(kit._sshstr(b"ssh-ed25519") + kit._sshstr(_PUB)).decode() + " sdd-kit"
PIN = {"package": "ghcr.io/kit-pilot/sdd-kit", "version": "1.2.3", "sha256": "a" * 64, "signer": SIGNER}
PIN_TOML = ('[project]\nname = "Pilot"\n\n[kit]\npackage = "{package}"\nversion = "{version}"\nsha256 = "{sha256}"\n'
            'signer = "{signer}"\n').format(**PIN)
PARSERS = ("0", "1") if tomllib is not None else ("1",)


class KitOffReader(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-config-"))
        self.toml = self.tmp / "sdd.toml"

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def load(self, text, force):
        self.toml.write_text(text, encoding="utf-8")
        with mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
            cfg, problems = sdd_config.load(self.toml)
        return cfg, [p for p in problems if "kit" in p]

    def test_off_true_turns_the_kit_off_and_is_not_a_pin_key(self):
        for force in PARSERS:
            with self.subTest(force=force):
                cfg, problems = self.load(PIN_TOML + "off = true\n", force)
                self.assertEqual(problems, [])
                self.assertTrue(sdd_config.kit_off(cfg))
                self.assertEqual(sdd_config.kit_problems(cfg["kit"]), [])   # the pin is complete without off
                # off alone, with no pin (all empty as in the kit's own repository): not a half-set pin
                cfg, problems = self.load("[kit]\noff = true\n", force)
                self.assertEqual(problems, [])
                self.assertTrue(sdd_config.kit_off(cfg))
                self.assertEqual(sdd_config.kit_problems(cfg["kit"]), [])

    def test_a_missing_key_is_on(self):
        for force in PARSERS:
            for text in (PIN_TOML, '[project]\nname = "x"\n'):
                with self.subTest(force=force, text=text[-20:]):
                    cfg, problems = self.load(text, force)
                    self.assertEqual(problems, [])
                    self.assertFalse(sdd_config.kit_off(cfg))
        self.assertFalse(sdd_config.kit_off(sdd_config.DEFAULTS))

    def test_any_other_value_is_a_problem_and_the_kit_stays_on(self):
        for force in PARSERS:
            for value, needle in (("false", "kit.off must be true (remove the key to turn the kit on), got false"),
                                  ('"true"', "kit.off must be bool"), ("1", "kit.off must be bool")):
                with self.subTest(force=force, value=value):
                    cfg, problems = self.load(PIN_TOML + f"off = {value}\n", force)
                    self.assertTrue(any(needle in p for p in problems), problems)
                    self.assertFalse(sdd_config.kit_off(cfg))

    def test_kit_problems_ignores_off_and_still_wants_the_pin_whole(self):
        self.assertEqual(sdd_config.kit_problems({**PIN, "off": True}), [])
        self.assertEqual(sdd_config.kit_problems({**{k: "" for k in PIN}, "off": True}), [])
        half = sdd_config.kit_problems({**PIN, "sha256": "", "off": True})
        self.assertEqual(half, ["kit.sha256 is empty — [kit] is set together or not at all"])

    def test_this_repository_does_not_set_it(self):   # D-064, REQ-KITOFF-06: CyberOS never uses the setting
        self.assertFalse(sdd_config.kit_off())
        text = (HERE.parent / "sdd.toml").read_text(encoding="utf-8")
        loads = tomllib.loads if tomllib is not None else sdd_config.loads_subset
        self.assertNotIn("off", loads(text).get("kit", {}))

    def test_kit_py_and_sdd_config_agree(self):
        # kit.py stands alone in a project, so it reads the key itself: the same texts give the same answer there
        cases = [PIN_TOML, PIN_TOML + "off = true\n", PIN_TOML + "off = true   # comment\n", PIN_TOML + "off = false\n",
                 PIN_TOML + 'off = "true"\n', PIN_TOML + "off = 1\n", "[kit]\noff = true\n", '[project]\nname = "x"\n']
        for force in PARSERS:
            for text in cases:
                with self.subTest(force=force, text=text[-24:]):
                    cfg, problems = self.load(text, force)
                    mine = None if problems else sdd_config.kit_off(cfg)
                    with mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                        try:
                            theirs = kit.kit_off(self.toml)
                        except kit.KitError:
                            theirs = None
                    self.assertEqual(mine, theirs)

    def test_only_the_bare_line_under_kit_is_the_setting(self):   # review round 1, L1 and L2
        # any other way of writing it is refused by both readers (or not read at all), so the kit stays on, and
        # removing the one bare line is the whole of turning it on again
        cases = {
            "dotted key": 'kit.off = true\n[project]\nname = "x"\n',
            "inline table": 'kit = { off = true }\n[project]\nname = "x"\n',
            "quoted key": '[kit]\n"off" = true\n',
            "single-quoted key": "[kit]\n'off' = true\n",
            "lookalike in a multi-line string": '[project]\nname = """x\n[kit]\noff = true\n"""\n',
            "off with a multi-line string elsewhere": '[kit]\noff = true\n[project]\nname = """x"""\n',
            "two bare lines": "[kit]\noff = true\noff = true\n",
        }
        for force in PARSERS:
            for name, text in cases.items():
                with self.subTest(force=force, case=name):
                    self.toml.write_text(text, encoding="utf-8")
                    with mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                        cfg, problems = sdd_config.load(self.toml)
                        self.assertFalse(sdd_config.kit_off(cfg))
                        refused = [p for p in problems if "kit" in p or "TOML" in p]   # not the missing project values
                        mine = None if refused else sdd_config.kit_off(cfg)
                        try:
                            theirs = kit.kit_off(self.toml)
                        except kit.KitError:
                            theirs = None
                    self.assertIn(mine, (None, False))
                    self.assertEqual(mine, theirs)
        for force in PARSERS:   # the accepted form, with a comment, beside the pin
            with self.subTest(force=force), mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                self.toml.write_text(PIN_TOML + "  off   =   true   # the kit is off\n", encoding="utf-8")
                self.assertTrue(kit.kit_off(self.toml))
                cfg, problems = sdd_config.load(self.toml)
                self.assertEqual([p for p in problems if "kit" in p], []); self.assertTrue(sdd_config.kit_off(cfg))


    def read_both(self, data, force):
        """(kit.py's answer, sdd_config's answer) for the bytes `data`: "off", "on" or "refused"."""
        self.toml.write_bytes(data)
        with mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
            try:
                kit.read_pin(self.toml)
                theirs = "off" if kit.kit_off(self.toml) else "on"
            except kit.KitError:
                theirs = "refused"
            cfg, problems = sdd_config.load(self.toml)
        problems = [p for p in problems if "kit" in p or "TOML" in p or "subset" in p]
        mine = "refused" if problems else ("off" if sdd_config.kit_off(cfg) else "on")
        if mine == "refused":
            self.assertFalse(sdd_config.kit_off(cfg))   # a refused file never reads off
        return theirs, mine

    def test_a_line_separator_in_a_string_or_comment_is_tomls_to_judge(self):   # review round 3, M2
        # tomllib takes U+0085, U+2028 and U+2029 in a string or a comment, and so does every line reader beside it
        # (they split on "\n" alone, as TOML does); the 3.10 fallback readers refuse them, as they cannot judge them
        for c in "\x85\u2028\u2029":
            cases = {"in a string": PIN_TOML.replace('name = "Pilot"', f'name = "Pi{c}lot"'),
                     "in a comment": PIN_TOML.replace("[kit]", f"# a{c}[kit] off = true\n[kit]", 1),
                     "in the off line's comment": PIN_TOML + f"off = true   # a{c}b\n"}
            for name, text in cases.items():
                want = "off" if "off line" in name else "on"
                for force in PARSERS:
                    with self.subTest(char=hex(ord(c)), case=name, force=force):
                        got = self.read_both(text.encode(), force)
                        self.assertEqual(got, (want, want) if force == "0" else ("refused", "refused"))
            raw = (PIN_TOML + f"# x{c}version = \"0.0.1\"\n").encode()   # update rewrites the real line only
            self.assertEqual(kit.rewrite_pin(raw, "1.2.4", "b" * 64),
                             raw.replace(b'version = "1.2.3"', b'version = "1.2.4"').replace(b"a" * 64, b"b" * 64))

    def test_a_control_character_or_byte_order_mark_is_refused_by_both_readers(self):   # review round 3, L1
        # tomllib refuses a control character (but tab) or DEL anywhere, and a byte order mark before the first key;
        # the fallback readers refuse the same, and a byte order mark anywhere
        cases = {"NUL in the off line's comment": (PIN_TOML + "off = true # \x00\n").encode(),
                 "DEL in the off line's comment": (PIN_TOML + "off = true # \x7f\n").encode(),
                 "U+0001 in a comment": ("# \x01\n" + PIN_TOML + "off = true\n").encode(),
                 "byte order mark first": b"\xef\xbb\xbf" + (PIN_TOML + "off = true\n").encode()}
        for force in PARSERS:
            for name, data in cases.items():
                with self.subTest(case=name, force=force):
                    self.assertEqual(self.read_both(data, force), ("refused", "refused"))
        bom = (PIN_TOML + "off = true # \ufeff\n").encode()   # in a comment: TOML takes it, the fallback does not
        for force in PARSERS:
            with self.subTest(case="byte order mark in a comment", force=force):
                self.assertEqual(self.read_both(bom, force), ("off", "off") if force == "0" else ("refused", "refused"))


if __name__ == "__main__":
    unittest.main()
