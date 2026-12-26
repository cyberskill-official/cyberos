#!/usr/bin/env python3
"""Tests for sdd_config.py's reading of the kit's off setting (T-KITOFF01-01; REQ-KITOFF-01, plan §23).

`sdd_config.kit_off()` is the one reader every tool calls (DEC-248): only `[kit] off = true` turns the kit off, a
missing key is on, any other value is a configuration problem and leaves the kit on, and off is never one of the pin's
keys. kit.py, which a project commits alone as sdd/kit.py, reads the key itself; these tests hold the two readers to
the same answers. Each case runs with tomllib (where it exists) and with the subset parser used on Python 3.10.

  python3 -m unittest sdd/tools/test_sdd_config.py
  SDD_FORCE_TOML_FALLBACK=1 python3 -m unittest sdd/tools/test_sdd_config.py   # as on Python 3.10 (no tomllib)

Python 3.10+, standard library only. Never touches the working repository's files.

The same file tests sdd_config.py's keys of constitution v0.11 (T-GOD02-07; AC-87, plan §6 row 87): `[roles] agent_account`,
empty or a GitHub login that `[review] approval_optional_authors` lists, and `[enforcement] god_risks_from_dec`, 0 (off)
by default, read with tomllib (where it exists) and with the subset parser. It also holds the configuration test for
CyberOS of revision v0.28 (T-MERGE01-05; REQ-MERGE-01): cyberskill-agent is an exempt author only when it is the agent
account.

Terminal holds each tool that a person runs to one rule: a letter that the terminal does not have is shown as an escape.
"""
import base64, copy, json, os, re, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import archive_evidence
import sdd_config
import kit

try:
    import tomllib
except ImportError:   # Python 3.10
    tomllib = None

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


class ConstitutionPath(unittest.TestCase):
    """[approved] paths names the constitution by its file name (T-AGT01-02; ADR-019 point 2, revision v0.45)."""
    def problems(self, paths, fallback=False):
        line = "paths = [" + ", ".join(f'"{p}"' for p in paths) + "]\n"
        cfg, _ = load_with(lambda t: re.sub(r"(?ms)^(\[approved\].*?)^paths = \[.*?\]\n", lambda m: m.group(1) + line, t, count=1), fallback)
        self.assertEqual(cfg["approved"]["paths"], list(paths))
        return [p for p in sdd_config.check_values(cfg)[0] if p.startswith("approved.paths")]

    def test_an_entry_with_the_file_name_is_right(self):
        for fallback in (False, True):
            for paths in (["docs/constitution.md"], ["sdd/specs", "sdd/constitution.md"], ["constitution.md"], ["a/b/Constitution.MD", "x"],
                          ["docs/con\u017ftitution.md"], ["docs/CON\u017fTITUTION.MD"]):   # the long s: Unicode case folding
                with self.subTest(paths=paths, fallback=fallback): self.assertEqual(self.problems(paths, fallback), [])

    def test_a_list_with_no_such_entry_is_a_problem(self):
        for paths in ([], ["docs", "sdd/specs"], ["docs/my-constitution.md"], ["docs/constitution.md.bak"], ["constitution.md/notes"],
                      ["docs/constitution"], ["docs\\constitution.md"]):
            with self.subTest(paths=paths):
                cfg = {**copy.deepcopy(sdd_config.CONFIG), "approved": {"paths": paths}}
                got = [p for p in sdd_config.check_values(cfg)[0] if p.startswith("approved.paths")]
                self.assertEqual(len(got), 1); self.assertIn("constitution.md", got[0])

    def test_an_entry_that_names_no_file_is_a_problem(self):   # ADR-019 point 2, revision v0.47 (T-V047-01)
        with tempfile.TemporaryDirectory() as d:
            root = Path(d) / "repo"; (root / "docs").mkdir(parents=True); (root / "a/constitution.md").mkdir(parents=True)
            (root / "docs/constitution.md").write_text("x\n"); (Path(d) / "constitution.md").write_text("outside\n")
            def got(*paths):
                cfg = {**copy.deepcopy(sdd_config.CONFIG), "approved": {"paths": list(paths)}}
                return [p for p in sdd_config.verify_paths(cfg, root) if p.startswith("approved.paths")]
            for paths in (["docs/constitution.md"], ["sdd/constitution.md", "sdd/specs", "docs/constitution.md"]):   # one correct entry is sufficient
                with self.subTest(right=paths): self.assertEqual(got(*paths), [])
            (root / "linkfile").mkdir(); (root / "linkfile/constitution.md").symlink_to("../docs/constitution.md"); (root / "linkdir").symlink_to("docs")
            # no such file, a folder, a file outside the repository (relative and absolute), another form of the path, a link, a link above
            for path in ("sdd/constitution.md", "a/constitution.md", "../constitution.md", (Path(d) / "constitution.md").as_posix(),
                         "./docs/constitution.md", "linkfile/constitution.md", "linkdir/constitution.md"):
                with self.subTest(wrong=path): self.assertEqual(len(got("docs", path)), 1); self.assertIn(path, got("docs", path)[0])
            both = got("sdd/constitution.md", "a/constitution.md"); self.assertEqual(len(both), 1); self.assertIn("(sdd/constitution.md, a/constitution.md)", both[0])
            self.assertEqual(got("docs", "sdd/specs"), [])   # check_values reports a list with no such name

    def test_verify_and_the_records_check_read_it(self):
        for tool, call in (("sdd_init.py", "sdd_config.verify_paths(cfg, root)"), ("status.py", "sdd_config.verify_paths(CFG, ROOT)")):
            self.assertIn(call, (HERE / tool).read_text(encoding="utf-8"), tool)
        self.assertEqual(sdd_config.verify_paths(sdd_config.CONFIG), [])

    def test_the_default_and_this_repository_are_right(self):
        for cfg in (sdd_config.CONFIG, {**copy.deepcopy(sdd_config.CONFIG), "approved": sdd_config.KIT_DEFAULTS["approved"]}):
            self.assertEqual([p for p in sdd_config.check_values(cfg)[0] if p.startswith("approved.paths")], [])


class GodKeys(unittest.TestCase):
    def test_defaults_are_off_and_empty(self):
        self.assertEqual(sdd_config.KIT_DEFAULTS["enforcement"]["god_risks_from_dec"], 0)
        self.assertEqual(sdd_config.KIT_DEFAULTS["enforcement"]["shortcut_paths"], [])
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
                                                    " account never approves, also when it is a holder of roles.god (C-37 v0.11;"
                                                    " Q29 A, DEC-503); remove it there"])
        holder = copy.deepcopy(approver); holder["roles"]["god"] = [holder["roles"]["approver"], "cyberos-agent"]
        self.assertEqual(agent_problems(holder), agent_problems(approver))   # Q29 A: the check stays for a holder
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


_PUB = bytes.fromhex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")   # RFC 8032 test 1
SIGNER = "ssh-ed25519 " + base64.b64encode(kit._sshstr(b"ssh-ed25519") + kit._sshstr(_PUB)).decode() + " sdd-kit"
PIN = {"package": "ghcr.io/kit-pilot/sdd-kit", "version": "1.2.3", "sha256": "a" * 64, "signer": SIGNER}
PIN_TOML = ('[project]\nname = "Pilot"\n\n[kit]\npackage = "{package}"\nversion = "{version}"\nsha256 = "{sha256}"\n'
            'signer = "{signer}"\n').format(**PIN)
PARSERS = ("0", "1") if tomllib is not None else ("1",)


CYBEROS_AGENT = "cyberskill-agent"


def agent_pairing(cfg):
    """The CyberOS rule of REQ-MERGE-01 (T-MERGE01-05): cyberskill-agent is in [review] approval_optional_authors only
    when [roles] agent_account is cyberskill-agent, so it is never exempt for a dangerous pull request. Logins compare
    casefolded. Returns a problem, or None."""
    exempt = CYBEROS_AGENT in {a.casefold() for a in cfg["review"]["approval_optional_authors"]}
    agent = cfg["roles"]["agent_account"].casefold() == CYBEROS_AGENT
    if exempt and not agent:
        return f"{CYBEROS_AGENT} is in review.approval_optional_authors, but roles.agent_account is not {CYBEROS_AGENT}"
    if agent and not exempt:
        return f"roles.agent_account is {CYBEROS_AGENT}, but review.approval_optional_authors does not list it"
    return None


class CyberOSAgentAccount(unittest.TestCase):
    """The configuration test for CyberOS (REQ-MERGE-01; T-MERGE01-05)."""

    def test_this_repository_sets_both_or_neither(self):
        for fallback in (False, True):
            with self.subTest(subset_reader=fallback), mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": "1" if fallback else "0"}):
                cfg, problems = sdd_config.load(REAL)
                self.assertFalse([p for p in problems if "defaults used" in p], problems)
                self.assertIsNone(agent_pairing(cfg))

    def test_the_rule_fails_either_one_alone(self):
        def exempt(*logins):   # the exempt list set whatever the repository sets it to (T-MERGE01-07 changes it)
            line = "approval_optional_authors = [" + ", ".join(f'"{l}"' for l in logins) + "]"
            return lambda t: re.sub(r"(?m)^approval_optional_authors = .*$", line, t, count=1)
        agent = lambda name: lambda t: in_section(t, "roles", f'agent_account = "{name}"')
        both = lambda f, g: lambda t: g(f(t))
        cases = {"neither": (exempt("zintaen"), None),
                 "both": (both(exempt("zintaen", CYBEROS_AGENT), agent(CYBEROS_AGENT)), None),
                 "both, other case": (both(exempt("zintaen", CYBEROS_AGENT), agent("CyberSkill-Agent")), None),
                 "exempt only": (exempt("zintaen", CYBEROS_AGENT), "is in review.approval_optional_authors"),
                 "agent only": (both(exempt("zintaen"), agent(CYBEROS_AGENT)), "does not list it")}
        for name, (edit, want) in cases.items():
            with self.subTest(name):
                cfg, _ = load_with(edit)
                got = agent_pairing(cfg)
                if want is None: self.assertIsNone(got)
                else: self.assertIn(want, got)


class GodHolder(unittest.TestCase):
    """A holder of [roles] god other than the approver, and its plain label "<holder> for <approver>" (REQ-MERGE-06,
    AC-GRANT-02, plan §6 row GRANT-02; T-MERGE01-19)."""

    def test_holders_are_the_god_entries_other_than_the_approver(self):
        roles = {"approver": "Stephen Cheng", "god": ["Stephen Cheng"]}
        self.assertEqual(sdd_config.holders(roles), [])   # a project that lists only its approver: no holder
        roles["god"] = [" stephen  cheng ", "cyberskill-agent", "", 7]
        self.assertEqual(sdd_config.holders(roles), ["cyberskill-agent"])
        self.assertEqual(sdd_config.holders({"approver": "", "god": ["Ann"]}), ["Ann"])
        self.assertEqual(sdd_config.holders({"approver": "Ann", "god": "Ann"}), [])   # not a list: nobody
        self.assertEqual(sdd_config.holders(sdd_config.CONFIG["roles"]), [])   # this repository: no holder before the grant

    def test_the_plain_label(self):
        names = ["cyberskill-agent"]
        for cell, want in (("cyberskill-agent for Stephen Cheng", "cyberskill-agent"),
                           ("CyberSkill-Agent  for  stephen cheng (analyst)", "cyberskill-agent"),
                           ("Claude (record); cyberskill-agent for Stephen Cheng (verdict)", "cyberskill-agent"),
                           ("cyberskill-agent (analyst)", None), ("Stephen Cheng", None),
                           ("cyberskill-agent-2 for Stephen Cheng", None), ("x-cyberskill-agent for Stephen Cheng", None),
                           ("cyberskill-agent for Stephen Chenga", None), ("cyberskill-agent for Ann", None)):
            with self.subTest(cell=cell):
                self.assertEqual(sdd_config.holder_label(cell, "Stephen Cheng", names), want)
        self.assertIsNone(sdd_config.holder_label("cyberskill-agent for Stephen Cheng", "", names))
        self.assertIsNone(sdd_config.holder_label("cyberskill-agent for Stephen Cheng", "Stephen Cheng", []))

    def test_the_approver_with_no_holder_label(self):
        names = ["cyberskill-agent"]
        for cell, want in (("Stephen Cheng", True), ("Stephen Cheng (verdict); Claude (record)", True),
                           ("cyberskill-agent for Stephen Cheng", False), ("cyberskill-agent for Stephen Cheng (analyst)", False),
                           ("Stephen Cheng; cyberskill-agent for Stephen Cheng", True), ("Claude for Stephen Cheng", True),
                           ("Claude (analyst)", False), ("Stephen Chengs", False), ("", False),
                           # the status check's reading (signers() drops the text in parentheses): review of T-MERGE01-19, H-1
                           ("Stephen(verdict)Cheng", True), ("Stephen)Cheng", True), ("Stephen() Cheng", True),
                           ("cyberskill-agent for Stephen Cheng; Stephen(x)Cheng", True)):
            with self.subTest(cell=cell):
                self.assertEqual(sdd_config.names_approver_unlabelled(cell, "Stephen Cheng", names), want)
        self.assertFalse(sdd_config.names_approver_unlabelled("Stephen Cheng", "", names))


def without_aliases(text):
    return re.sub(r"(?m)^branch_aliases\s*=.*\n", "", text)


def branch_problems(cfg):
    return [p for p in sdd_config.check_values(cfg)[0] if p.startswith("implementation.branch")]


class WorkingBranchNames(unittest.TestCase):   # the rename of impl/first-wave to main, step 2
    """implementation.branch_aliases: other names of the working branch. working_branches() reads the two keys together,
    implementation.branch first; both readers read the key the same way."""

    def test_the_default_is_no_alias(self):
        self.assertEqual(sdd_config.KIT_DEFAULTS["implementation"]["branch_aliases"], [])
        for fallback in (False, True):
            cfg, problems = load_with(without_aliases, fallback)
            self.assertEqual(problems, [])
            self.assertEqual(sdd_config.working_branches(cfg["implementation"]), ["impl/first-wave"])

    def test_the_names_are_the_branch_then_each_alias(self):
        for fallback in (False, True):
            cfg, problems = load_with(lambda t: in_section(without_aliases(t), "implementation", 'branch_aliases = ["main", "trunk"]'), fallback)
            self.assertEqual(problems, [])
            self.assertEqual(sdd_config.working_branches(cfg["implementation"]), ["impl/first-wave", "main", "trunk"])
            self.assertEqual(branch_problems(cfg), [])
        w = sdd_config.working_branches
        self.assertEqual(w({"branch": "", "branch_aliases": ["main"]}), [])
        self.assertEqual(w({"branch": "a", "branch_aliases": ["a", "", "b", "b", 3]}), ["a", "b"])
        self.assertEqual(w({"branch": "a"}), ["a"])
        self.assertEqual(w({"branch": "a", "branch_aliases": "main"}), ["a"])
        self.assertEqual(w(None), [])

    def test_this_repository_accepts_both_names_while_it_renames(self):
        cfg, problems = sdd_config.load(REAL)
        names = sdd_config.working_branches(cfg["implementation"])
        self.assertEqual(names[0], cfg["implementation"]["branch"])
        self.assertTrue(set(names) <= {"impl/first-wave", "main"}, names)
        self.assertIn("main", names)

    def test_bad_aliases_are_problems(self):
        for line, needle in (('branch_aliases = "main"', "implementation.branch_aliases must be a list of strings"),):
            cfg, problems = load_with(lambda t: in_section(without_aliases(t), "implementation", line))
            self.assertTrue(any(needle in p for p in problems), problems)
        base = copy.deepcopy(sdd_config.load(REAL)[0])
        for aliases, branch, needle in (
                (["bad name"], "impl/first-wave", "implementation.branch_aliases: 'bad name' is not a valid branch name"),
                (["a..b"], "impl/first-wave", "is not a valid branch name"),
                (["x.lock"], "impl/first-wave", "is not a valid branch name"),
                (["main"], "", "implementation.branch_aliases is set but implementation.branch is empty"),
                (["impl/first-wave"], "impl/first-wave", "names implementation.branch 'impl/first-wave' again"),
                (["main", "main"], "impl/first-wave", "implementation.branch_aliases names a branch twice")):
            with self.subTest(aliases=aliases, branch=branch):
                cfg = copy.deepcopy(base); cfg["implementation"].update(branch=branch, branch_aliases=aliases)
                self.assertTrue(any(needle in p for p in branch_problems(cfg)), branch_problems(cfg))

    def test_a_project_s_review_evidence_names_only_its_own_branch(self):   # sdd_init.own_branch
        import sdd_init
        names = ["impl/first-wave", "main"]
        both = ('    branches: [impl/first-wave, main]\n'
                '        run: case "$BASE_REF" in impl/first-wave|main) ;; *) echo "::error::base is $BASE_REF, not impl/first-wave or main"; exit 1 ;; esac\n'
                '# protect-impl-first-wave; refs/remotes/origin/impl/first-wave; the domain remains\n')
        self.assertEqual(sdd_init.own_branch(both, names, "develop"),
                         '    branches: [develop]\n'
                         '        run: case "$BASE_REF" in develop) ;; *) echo "::error::base is $BASE_REF, not develop"; exit 1 ;; esac\n'
                         '# protect-impl-first-wave; refs/remotes/origin/develop; the domain remains\n')
        one = 'branches: [impl/first-wave]\nrun: test "$BASE_REF" = "impl/first-wave"\n'
        for given in (["impl/first-wave"], names):   # one name: as before the aliases, a plain replacement
            self.assertEqual(sdd_init.own_branch(one, given, "develop"), one.replace("impl/first-wave", "develop"))
        self.assertEqual(sdd_init.own_branch(one, [], "develop"), one)
        # only whole names (review 6074616562, L1): main inside maintainer, main-fixture or /main stays
        text = 'branches: [main]\n# the maintainer; main-fixture; docs/main; refs/remotes/origin/main\n'
        self.assertEqual(sdd_init.own_branch(text, ["main"], "develop"),
                         'branches: [develop]\n# the maintainer; main-fixture; docs/main; refs/remotes/origin/develop\n')
        real = (sdd_config.ROOT / ".github/workflows/review-evidence.yml").read_text(encoding="utf-8")
        out = sdd_init.own_branch(real, sdd_config.working_branches(sdd_config.load(REAL)[0]["implementation"]), "develop")
        self.assertNotIn("impl/first-wave", out); self.assertNotRegex(out, r"(?<![\w-])main(?![\w-])")
        self.assertIn("develop", out)
        self.assertNotIn("DEFAULT_BRANCH", out)   # review M-new-1: the project's copy checks only its own branch
        # the lines of the default-branch check go out of the copy, and the check by name stays (review M-new-1)
        rev = ('        env:\n          BASE_REF: ${{ github.base_ref }}\n          DEFAULT_BRANCH: ${{ github.event.repository.default_branch }}\n'
               '        run: |\n          case "$BASE_REF" in impl/first-wave|main) ;; *) echo "::error::base is $BASE_REF"; exit 1 ;; esac\n'
               '          test "$BASE_REF" = "$DEFAULT_BRANCH" || { echo "::error::not the default branch"; exit 1; }\n')
        self.assertEqual(sdd_init.own_branch(rev, names, "develop"),
                         '        env:\n          BASE_REF: ${{ github.base_ref }}\n'
                         '        run: |\n          case "$BASE_REF" in develop) ;; *) echo "::error::base is $BASE_REF"; exit 1 ;; esac\n')

    def test_the_command_prints_the_names_one_for_each_line(self):
        import subprocess
        r = subprocess.run([sys.executable, str(Path(sdd_config.__file__)), "branches"], capture_output=True, text=True,
                           env={**os.environ, "SDD_ROOT": str(sdd_config.ROOT)})
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(r.stdout.split(), sdd_config.working_branches(sdd_config.load(REAL)[0]["implementation"]))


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


class Terminal(unittest.TestCase):
    """tools-terminal-letters: a tool never stops with a UnicodeEncodeError on a terminal that does not have each letter.
    sdd_config.show_each_letter() is the one helper. records_grammar.py is not here: it prints nothing."""

    def setUp(self):
        import sdd_init
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-term-")); self.addCleanup(shutil.rmtree, self.tmp, True)
        self.root, _ = sdd_init.init(self.tmp / "p", {"name": "\u0110\u00f4ng", "owner": "O", "approver": "O", "evidence_reviewer": "R", "god": "none",
                                                      "approvers": "o,r", "exempt": "o", "branch": "main"}, out=lambda *_: None)
        for a in (["init", "-q", "-b", "main"], ["add", "-A"], ["commit", "-q", "-m", "one"], ["commit", "-q", "--allow-empty", "-m", "two"]):
            subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "commit.gpgsign=false", *a], cwd=self.root, check=True, capture_output=True)

    def run_(self, name, *args, encoding="ascii"):
        env = {k: v for k, v in os.environ.items() if not k.startswith(("GITHUB_", "SDD_KIT", "PYTHONUTF8"))}
        r = subprocess.run([sys.executable, "-B", str(HERE / name), *args], cwd=self.root, capture_output=True, timeout=300,
                           env={**env, "SDD_ROOT": str(self.root), "PYTHONIOENCODING": encoding})
        return r.returncode, r.stdout.decode(encoding), r.stderr.decode(encoding)

    def test_each_tool_shows_an_escape_and_does_not_stop(self):
        msg = self.tmp / "msg"; msg.write_text("no line\n", encoding="utf-8")
        none = self.tmp / "none"; none.write_text("", encoding="utf-8")
        page = self.tmp / "\u0111.html"
        stored = self.root / "sdd/records/evidence/ci/x/v.json"; stored.parent.mkdir(parents=True); stored.write_text("{}", encoding="utf-8")
        cases = {"status.py": ([], 0, "\\u2014"), "sdd_docs.py": ([], 0, "\\u2014"),
                 "sdd_config.py": (["get", "project.name"], 0, "\\u0110\\xf4ng"),
                 "sdd_init.py": (["verify", str(self.root)], 0, "\\u0110"), "sdd_view.py": (["--out", str(page)], 0, "\\u0111.html"),
                 "release_notes.py": (["HEAD~1..HEAD"], 0, "\\u2014"), "archive_evidence.py": (["verify"], 1, "FAIL \\u2014"),
                 "release_names.py": (["check", "--module", "kit", "--name", "2026.1.1", "--published", str(none), "--message", str(msg)], 1, "\\u2026")}
        for name, (args, code, shown) in cases.items():
            with self.subTest(name):
                got, out, err = self.run_(name, *args)
                self.assertNotIn("UnicodeEncodeError", err); self.assertEqual(got, code, out[-500:] + err[-500:])
                self.assertIn(shown, out + err)
        text = page.read_text(encoding="utf-8")   # a file keeps the real letters, also those that status.py printed
        self.assertIn("\u0110\u00f4ng \u2014 SDD view", text); self.assertNotIn("\\u2014", text); self.assertNotIn("\\u0110", text)

    def test_the_check_of_a_review_shows_an_escape(self):
        (self.root / "sdd/sdd.toml").write_text("[review\n", encoding="utf-8")   # the check stops here, before it asks GitHub
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "commit.gpgsign=false", "commit", "-qam", "broken"],
                       cwd=self.root, check=True, capture_output=True)
        with mock.patch.dict(os.environ, {"REPO": "o/r", "PR": "1", "AUTHOR": "o", "HEAD": "0" * 40}):
            code, out, err = self.run_("review_evidence.py")
        self.assertEqual((code, err), (1, "")); self.assertIn("review-evidence: failed \\u2014 sdd/sdd.toml", out)

    def test_the_check_of_the_governed_paths_shows_an_escape(self):
        (self.root / "t\u1ec7p.txt").write_text("x\n", encoding="utf-8")
        for a in (["add", "-A"], ["commit", "-q", "-m", "three"]):
            subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t.invalid", "-c", "commit.gpgsign=false", *a], cwd=self.root, check=True, capture_output=True)
        code, out, err = self.run_("governed_paths.py", "--base", "HEAD~1")
        self.assertEqual((code, err), (1, ""), out); self.assertIn("not governed: t\\u1ec7p.txt", out)

    def test_a_move_of_records_ends_well_with_such_a_path(self):   # the print came after the write
        cfg, old, new = self.root / "sdd/sdd.toml", "sdd/records/progress.md", "sdd/records/ti\u1ebfn.md"
        text = cfg.read_text(encoding="utf-8"); self.assertEqual(text.count(f'progress = "{old}"'), 1)
        cfg.write_text(text.replace(f'progress = "{old}"', f'progress = "{new}"'), encoding="utf-8")
        rows = (self.root / old).read_text(encoding="utf-8").rstrip("\n").split("\n")
        rows.insert(next(i for i, r in enumerate(rows) if r.startswith("| PRG-001 ")), "| PRG-000 | 2020-01-02 10:00 +07 | an old row | done | A | - |")
        (self.root / old).rename(self.root / new); (self.root / new).write_text("\n".join(rows) + "\n", encoding="utf-8")
        code, out, err = self.run_("records_archive.py", "progress", "--month", "2020-01", "--actor", "a")
        self.assertEqual((code, err), (0, ""), out); self.assertIn("written and verified", out); self.assertIn("ti\\u1ebfn.md", out)

    @unittest.skipUnless(archive_evidence.gitleaks_binary(), "gitleaks is not available")
    def test_the_preview_of_a_note_shows_an_escape(self):
        code, out, err = self.run_("sdd_note.py", "write", "--place", "a", "--problem", "L\u1ed7i", "--proposal", "b", "--evidence", "c")
        self.assertEqual((code, err), (0, ""), out)
        code, out, err = self.run_("sdd_note.py", "send", "sdd/records/notes/sdd-1.md")
        self.assertEqual((code, err), (0, ""), out); self.assertIn("L\\u1ed7i", out)

    def test_the_printed_configuration_stays_json(self):
        for encoding in ("ascii", "latin-1", "utf-8"):
            with self.subTest(encoding):
                code, out, err = self.run_("sdd_config.py", encoding=encoding)
                self.assertEqual((code, err), (0, "")); self.assertEqual(json.loads(out)["project"]["name"], "\u0110\u00f4ng")
                self.assertEqual("\u0110" in out, encoding == "utf-8")


if __name__ == "__main__":
    unittest.main()
