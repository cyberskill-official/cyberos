#!/usr/bin/env python3
"""Kit tests (PLAN-RW-001 KIT-01; REC-AUDIT-002 F-13, acceptance: the unmodified tool passes on a second repository;
DEC-099: project values are asked for, never taken from CyberOS, and verified).

Each test scaffolds a fresh repository with sdd_init.py in a temporary directory, commits it with a throw-away
identity given on the commit command only, and runs this directory's status.py and sdd_docs.py against it through
SDD_ROOT, unmodified. A clean scaffold must pass; each seeded fault must fail. Never touches the working repository.

  python3 -m unittest sdd/tools/test_kit.py
  SDD_FORCE_TOML_FALLBACK=1 python3 -m unittest sdd/tools/test_kit.py   # as on Python 3.10 (no tomllib)

Python 3.10+, standard library only. TomlFallback checks the built-in TOML subset parser against tomllib (where
it exists) and re-runs this whole file and the repository's own records check with the parser forced.
"""
import contextlib, hashlib, io, os, re, shutil, subprocess, sys, tempfile, unittest, unittest.mock
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sdd_init
import sdd_config
# The gate and precheck.sh name their tool test files one by one, and adding test_kit_off.py there changes .github/ (the code owner's approval); until then its cases run here, in a file the gate already runs (T-KITOFF01 review round 2, M2).
from test_kit_off import *  # noqa: E402,F401,F403
# The same for test_sdd_config.py (T-KITOFF01 review round 3, M3; impl/sdd-god-02 adds this line too, T-GOD02-07 M6).
from test_sdd_config import *  # noqa: E402,F401,F403
# The same for test_notes.py (T-NOTE01-02): the gate names its test files one by one, and that list is under .github/.
from test_notes import Notes  # noqa: E402,F401
# The same for test_install_contract.py (T-INST01-01).
from test_install_contract import Contract  # noqa: E402,F401
# The same for test_update_workflow.py (T-ENT01-04).
from test_update_workflow import UpdateWorkflow  # noqa: E402,F401
# The same for test_ste_check.py (T-QUAL01-07).
from test_ste_check import Call, Compare, Runs, Section, Status  # noqa: E402,F401
try:
    import tomllib
except ImportError:   # Python 3.10: the tools read sdd.toml with sdd_config's subset parser
    tomllib = None

# the project values a scaffold is asked for (sdd_init.FIELDS); none comes from CyberOS
VALUES = {"name": "Kit Pilot", "owner": "Kit Tester", "approver": "Kit Tester", "evidence_reviewer": "Kit Reviewer",
          "god": "none", "approvers": "kit-tester,kit-reviewer", "exempt": "kit-tester", "branch": "main"}
QUIET = lambda *_: None   # sdd_init reports derived values; the tests check them instead
IDENTITY = ["-c", "user.name=kit-test", "-c", "user.email=kit@test.invalid", "-c", "commit.gpgsign=false"]
T0 = "2099-01-01 10:0{} +0700"   # fixture rows sit after the scaffold's own rows


def tool(name, root, *args, tools_dir=HERE):
    # a scaffold is a local run, also when these tests run in the gate: GitHub's variables would make status.py judge it as
    # a run outside the gate's checkout and read the kit at the gate's base branch (T-GOD02-07, CI of PR #650)
    env = {k: v for k, v in os.environ.items() if k != "SDD_ROOT" and not k.startswith("GITHUB_")}
    if root is not None: env["SDD_ROOT"] = str(root)
    r = subprocess.run([sys.executable, "-B", str(tools_dir / name), *args], env=env, capture_output=True, text=True, timeout=120)
    return r.returncode, r.stdout + r.stderr


def git(root, *args):
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, check=True).stdout.strip()


class Kit(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-kit-"))
        self.root, _ = sdd_init.init(self.tmp / "pilot", VALUES, out=QUIET)
        git(self.root, "init", "-q", "-b", VALUES["branch"])   # the working branch it names, whatever git's default (a runner's is master)
        self.commit("sdd: scaffold")

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def commit(self, msg):
        git(self.root, "add", "-A")
        git(self.root, *IDENTITY, "commit", "-q", "-m", msg)
        return git(self.root, "rev-parse", "HEAD")

    def append(self, rel, text):
        with open(self.root / rel, "a", encoding="utf-8") as f: f.write(text)

    def edit(self, rel, old, new):
        p = self.root / rel; s = p.read_text(encoding="utf-8")
        self.assertIn(old, s); p.write_text(s.replace(old, new, 1), encoding="utf-8")

    def check(self, expect, *needles):
        code, out = tool("status.py", self.root, "--check")
        self.assertEqual(code, expect, out[-3000:])
        for n in needles: self.assertRegex(out, n)
        return out

    # (a) the unmodified tools pass on a fresh scaffold
    def test_scaffold_passes_unmodified_tools(self):
        self.check(0, r"0 failure\(s\)", r"SDD-CORE-01: no gate names this package")
        code, docs = tool("sdd_docs.py", self.root, "--check")
        self.assertEqual(code, 0, docs)

    def test_scaffold_copy_is_the_kit_and_passes_on_its_own(self):
        for name in sdd_init.TOOLS:
            self.assertEqual((self.root / "sdd/tools" / name).read_bytes(), (HERE / name).read_bytes(), name)
        for name in ("status.py", "sdd_docs.py"):
            code, out = tool(name, None, "--check", tools_dir=self.root / "sdd/tools")
            self.assertEqual(code, 0, out[-3000:])
        self.assertTrue((self.root / ".github/workflows/sdd-gate.yml").exists())
        self.assertTrue((self.root / "sdd/specs/kit-pilot/spec.md").exists())

    # (b) seeded faults fail
    def test_decision_missing_from_standing_register_fails(self):
        self.append("sdd/records/decisions.md", f"| DEC-001 | {T0.format(5)} | **Fixture decision.** | Kit Tester | fixture |\n")
        self.check(1, r"decisions not in the standing register .*DEC-001")

    def test_stale_generated_block_fails(self):
        self.edit("README.md", "- Gate 1 verdicts: none.", "- Gate 1 verdicts: STALE.")
        self.check(1, r"README\.md: generated status block is stale")
        code, out = tool("sdd_docs.py", self.root, "--check")
        self.assertEqual(code, 1, out)

    def test_unknown_config_key_fails(self):
        self.edit("sdd/sdd.toml", "[ids]\n", "[ids]\npakage_prefix = \"SDD\"\n")
        self.check(1, r"configuration: sdd\.toml: unknown key ids\.pakage_prefix")

    def test_gate_authorizes_packages_with_digits_and_drift_fails(self):
        self.append("sdd/tasks/tasks.md", "\n## 2. SDD-GATE2-01 — package id with a digit\n\n"
                    "| ID | Task | Depends on | Deciding check or evidence | Authority |\n|---|---|---|---|---|\n"
                    "| T-GATE201-01 | fixture task | — | fixture | A |\n")
        subject = self.commit("sdd: tasks for the fixture gate")
        self.append("sdd/records/progress.md",
                    f"| PRG-003 | {T0.format(0)} | session:start — analyst session, kit test | in progress | Kit Tester | fixture gate |\n")
        self.append("sdd/records/decisions.md",
                    f"| DEC-001 | {T0.format(5)} | **Gate 1 (fixture).** gate:1 verdict:approve subject:{subject} scope:SDD-CORE-01 | Kit Tester | fixture |\n")
        self.append("sdd/records/standing.md", "\nauthorized-packages: SDD-GATE2-01 — DEC-001\n\n- Gate 1 (fixture) — DEC-001\n")
        self.append("sdd/records/progress.md",
                    f"| PRG-004 | {T0.format(6)} | task:T-GATE201-01 — fixture | in progress | Kit Tester | fixture |\n"
                    f"| PRG-005 | {T0.format(7)} | session:end — kit test | reported complete | Kit Tester | next: none |\n")
        code, out = tool("sdd_docs.py", self.root, "--write")
        self.assertEqual(code, 0, out)
        self.check(0, r"SDD-GATE2-01: authorized by DEC-001", r"SDD-CORE-01: authorized by DEC-001",
                   r"in progress\s+T-GATE201-01", r"unchanged since Gate 1 \(" + subject[:8])
        self.append("sdd/constitution.md", "\n- **C-09** edited after approval.\n")
        self.check(1, r"approved content EDITED since Gate 1 \(" + subject[:8], r"sdd/constitution\.md")

    def test_frozen_baseline_custody(self):
        subject = b"The accepted subject.\n"
        digest = hashlib.sha256(subject).hexdigest()
        (self.root / "docs").mkdir()
        (self.root / "docs/baseline.md").write_bytes(
            f"---\nstatus: accepted\naccepted_subject_sha256: {digest}\naccepted_subject_bytes: {len(subject)}\n---\n\n".encode()
            + b"<!-- BEGIN ACCEPTED SUBJECT: BASELINE-KIT-001 v0.1 -->\n" + subject + b"<!-- END ACCEPTED SUBJECT: BASELINE-KIT-001 v0.1 -->\n")
        self.edit("sdd/sdd.toml", "baselines = []\n", "")
        self.append("sdd/sdd.toml", f'\n[[custody.baselines]]\nversion = "v0.1"\npath = "docs/baseline.md"\ntag = "baseline-v0.1-accepted"\n'
                    f'marker_id = "BASELINE-KIT-001"\nrequired = true\nsha256 = "{digest}"\nbytes = {len(subject)}\n')
        self.commit("docs: frozen baseline")
        self.check(0, r"baseline v0\.1 \(accepted\): frozen subject 22 bytes .* → OK")
        self.edit("sdd/sdd.toml", digest, "0" * 64)   # the pin catches a record whose frontmatter was edited too
        self.check(1, r"sdd/sdd\.toml pins 0000000000000000")
        self.edit("sdd/sdd.toml", "0" * 64, digest)
        self.edit("docs/baseline.md", "The accepted", "An edited")
        self.check(1, r"baseline v0\.1 .*MISMATCH; STOP AND REPORT")
        (self.root / "docs/baseline.md").unlink()
        self.check(1, r"docs/baseline\.md missing; STOP AND REPORT")

    def test_init_refuses_a_non_empty_directory(self):
        with self.assertRaises(SystemExit):
            sdd_init.init(self.root, VALUES, out=QUIET)

    # (c) project values: asked for, never taken from CyberOS, verified afterwards (DEC-099)
    def test_scaffold_holds_the_given_values_and_no_cyberos_value(self):
        cfg, problems = sdd_config.load(self.root / "sdd/sdd.toml")
        self.assertEqual(problems, [])
        self.assertEqual((cfg["roles"]["approver"], cfg["roles"]["evidence_reviewer"], cfg["roles"]["god"]), ("Kit Tester", "Kit Reviewer", []))
        self.assertEqual((cfg["review"]["approvers"], cfg["review"]["approval_optional_authors"]), (["kit-tester", "kit-reviewer"], ["kit-tester"]))
        text = (self.root / "sdd/sdd.toml").read_text(encoding="utf-8")
        for cyberos in ("Stephen", "zintaen", "cyberskill", "impl/first-wave", "CONST-SDD-001", "app/supabase"):
            self.assertNotIn(cyberos, text)
        self.check(0, r"designated approver: Kit Tester; evidence reviewer: Kit Reviewer", r"GOD role holders: none",
                   r"approvers \(GitHub\): kit-tester, kit-reviewer; exempt from approval: kit-tester")

    def test_missing_project_value_fails_instead_of_a_default(self):
        self.edit("sdd/sdd.toml", 'approver = "Kit Tester"\n', "")
        self.edit("sdd/sdd.toml", 'name = "Kit Pilot"\n', "")
        self.check(1, r"configuration: sdd\.toml: missing roles\.approver", r"configuration: sdd\.toml: missing project\.name")
        (self.root / "sdd/sdd.toml").unlink()
        self.check(1, r"configuration: sdd\.toml not found")

    def test_invalid_values_fail(self):
        self.edit("sdd/sdd.toml", 'approvers = ["kit-tester", "kit-reviewer"]', 'approvers = ["kit-reviewer", "bad login!"]')
        self.check(1, r"review\.approvers: 'bad login!' is not a GitHub login",
                   r"note: review\.approval_optional_authors: kit-tester is exempt from approval but is not in review\.approvers")
        self.edit("sdd/sdd.toml", 'approvers = ["kit-reviewer", "bad login!"]', 'approvers = ["kit-reviewer"]')
        self.edit("sdd/sdd.toml", 'approval_optional_authors = ["kit-tester"]', 'approval_optional_authors = []')
        self.check(1, r"kit-reviewer's own pull requests can never be approved")
        self.edit("sdd/sdd.toml", 'evidence_reviewer = "Kit Reviewer"', 'evidence_reviewer = ""')
        self.check(1, r"roles\.evidence_reviewer is empty")

    def test_gate_verdict_must_be_signed_by_the_approver(self):
        subject = git(self.root, "rev-parse", "HEAD")
        self.append("sdd/records/progress.md", f"| PRG-003 | {T0.format(0)} | session:start — analyst session, kit test | in progress | Kit Tester | fixture |\n")
        self.append("sdd/records/decisions.md", f"| DEC-001 | {T0.format(5)} | **Gate 1.** gate:1 verdict:approve subject:{subject} scope:SDD-CORE-01 | Somebody Else (verdict) | fixture |\n")
        self.append("sdd/records/standing.md", "\n- Gate 1 (fixture) — DEC-001\n")
        self.append("sdd/records/progress.md", f"| PRG-004 | {T0.format(7)} | session:end — kit test | reported complete | Kit Tester | next: none |\n")
        tool("sdd_docs.py", self.root, "--write")
        self.check(1, r"DEC-001 records a gate verdict not signed by the designated approver Kit Tester")
        self.edit("sdd/records/decisions.md", "Somebody Else (verdict)", "Kit Tester (verdict)")
        tool("sdd_docs.py", self.root, "--write")
        self.check(0)

    def test_override_must_be_recorded_by_a_god_holder(self):
        self.append("sdd/records/progress.md",
                    f"| PRG-003 | {T0.format(0)} | Fixture override:C-11 subject:{'a' * 12} | reported complete | Kit Tester | fixture |\n")
        self.check(1, r"PRG-003 records override:C-11 but its author cell names no GOD holder \(roles\.god: none\)")
        self.edit("sdd/sdd.toml", "god = []", 'god = ["Kit Tester"]')
        self.check(0, r"PRG-003 C-11 overridden by GOD")

    def test_init_without_values_names_what_is_missing(self):
        with self.assertRaises(SystemExit) as e:
            sdd_init.init(self.tmp / "bare", {"name": "Bare"}, out=QUIET)
        for need in ("--owner", "--approver", "--evidence-reviewer", "--god", "--approvers", "--exempt-authors"):
            self.assertIn(need, str(e.exception))

    def test_init_asks_and_re_asks_on_an_invalid_answer(self):
        answers = iter(["", "Ann", "Ann", "Bo", "none", "not a login!", "ann-x,bo-y", "none", "", "main", "none", "none"])
        asked = []
        def ask(q): asked.append(q); return next(answers)
        root, _ = sdd_init.init(self.tmp / "asked", {}, interactive=True, ask=ask, out=QUIET)
        cfg, problems = sdd_config.load(root / "sdd/sdd.toml")
        self.assertEqual(problems, [])
        self.assertEqual(cfg["project"]["name"], "asked")   # the offered default: the directory name
        self.assertEqual(cfg["review"]["approvers"], ["ann-x", "bo-y"])
        self.assertEqual(sum("approval counts" in q for q in asked), 2)   # asked again after the invalid login
        self.assertEqual(sum("Working branch" in q for q in asked), 2)   # no default branch in a directory without git (L4)
        self.assertEqual(cfg["implementation"]["branch"], "main")
        with self.assertRaises(SystemExit) as e:   # input ends: a message, not a traceback (nit 3)
            sdd_init.init(self.tmp / "eof", {}, interactive=True, ask=lambda q: (_ for _ in ()).throw(EOFError()), out=QUIET)
        self.assertIn("input ended before project.name", str(e.exception))

    # findings of the agent review on PR #271 (M1, L1-L4, nits 2 and 7)
    def verdict_by(self, who, t="2099-01-01 10:05 +0700"):
        subject = git(self.root, "rev-parse", "HEAD")
        self.append("sdd/records/progress.md", f"| PRG-003 | {T0.format(0)} | session:start — analyst session, kit test | in progress | Kit Tester | fixture |\n")
        self.append("sdd/records/decisions.md", f"| DEC-001 | {t} | **Gate 1.** gate:1 verdict:approve subject:{subject} scope:SDD-CORE-01 | {who} | fixture |\n")
        self.append("sdd/records/standing.md", "\n- Gate 1 (fixture) — DEC-001\n")
        self.append("sdd/records/progress.md", f"| PRG-004 | {T0.format(7)} | session:end — kit test | reported complete | Kit Tester | next: none |\n")
        tool("sdd_docs.py", self.root, "--write")

    def test_a_former_approver_keeps_their_verdicts_valid(self):   # M1
        self.verdict_by("Kit Tester (verdict); Claude (record, analyst)")
        self.check(0)
        self.edit("sdd/sdd.toml", 'approver = "Kit Tester"', 'approver = "Next Approver"')
        self.check(1, r"DEC-001 records a gate verdict not signed by the designated approver Next Approver")
        self.append("sdd/sdd.toml", '\n[[roles.former]]\nrole = "approver"\nname = "Kit Tester"\nuntil = "2099-01-01 10:05 +0700"\n')
        self.check(0, r"former approver: Kit Tester \(until 2099-01-01 10:05 \+0700\)")
        self.edit("sdd/sdd.toml", 'until = "2099-01-01 10:05 +0700"', 'until = "2099-01-01 10:04 +0700"')
        self.check(1, r"DEC-001 records a gate verdict not signed")   # the verdict is after their term ended
        self.edit("sdd/sdd.toml", 'until = "2099-01-01 10:04 +0700"', 'until = "yesterday"')
        self.check(1, r"roles\.former: until 'yesterday' is not")

    def test_signers_are_whole_names(self):   # L1
        self.verdict_by("Kit Tester (verdict); Claude (record, analyst)")
        self.edit("sdd/sdd.toml", 'approver = "Kit Tester"', 'approver = "Kit"')
        self.check(1, r"not signed by the designated approver Kit ")
        self.edit("sdd/sdd.toml", 'approver = "Kit"', 'approver = "analyst"')   # text inside the parentheses is no name
        self.check(1, r"not signed by the designated approver analyst ")
        self.assertEqual(sdd_config.signers("Stephen Cheng (verdict); Claude (record, analyst)"), ["stephen cheng", "claude"])

    def test_directory_answers_stay_inside_the_repository(self):   # L3
        for bad in ("../outside", "/abs/x", "a/../b"):
            with self.assertRaises(sdd_init.Invalid): sdd_init.parse("dir", bad)
        with self.assertRaises(sdd_init.Invalid): sdd_init.parse("dir", "nowhere", self.root)   # adopt/configure: must exist
        root, written = sdd_init.init(self.tmp / "withsrc", {**VALUES, "impl_dir": "src", "migrations": "src/db"}, out=QUIET)
        self.assertIn("src/.gitkeep", written); self.assertTrue((root / "src/db/.gitkeep").exists())
        self.assertEqual(sdd_init.verify(root, out=QUIET), 0)

    def test_branch_comes_from_git_or_is_asked(self):   # L4
        with self.assertRaises(SystemExit) as e:
            sdd_init.init(self.tmp / "nogit", {k: v for k, v in VALUES.items() if k != "branch"}, out=QUIET)
        self.assertIn("--branch", str(e.exception))
        d = self.tmp / "withgit"; d.mkdir(); git(d, "init", "-q", "-b", "trunk")
        lines = []
        root, _ = sdd_init.init(d, {k: v for k, v in VALUES.items() if k != "branch"}, out=lines.append)
        self.assertEqual(sdd_config.load(root / "sdd/sdd.toml")[0]["implementation"]["branch"], "trunk")
        self.assertTrue(any("the repository's current branch" in l for l in lines), lines)

    def test_a_scaffold_cut_short_names_its_way_out(self):   # REC-AUDIT-005 tools-ci-2#4
        real_run, real_create = subprocess.run, sdd_init.install_contract.create_file
        def docs_fails(args, *a, **kw):
            if any(str(x).endswith("sdd_docs.py") for x in args): return subprocess.CompletedProcess(args, 1, "", "boom")
            return real_run(args, *a, **kw)
        with unittest.mock.patch.object(sdd_init.subprocess, "run", docs_fails), self.assertRaises(SystemExit) as e:
            sdd_init.init(self.tmp / "nodocs", VALUES, out=QUIET)
        self.assertTrue((self.tmp / "nodocs/sdd/sdd.toml").is_file())   # every file is written; only the block is left
        self.assertIn(f"remaining step is: SDD_ROOT={(self.tmp / 'nodocs').resolve()} python3 {sdd_init.HERE / 'sdd_docs.py'} --write", str(e.exception))
        self.assertIn(f"needs --force: {sdd_init.undo_command((self.tmp / 'nodocs').resolve())} --force", str(e.exception))
        def create_fails(path, *a):
            if Path(path).name == "status.py": raise OSError("disk full")
            return real_create(path, *a)
        legacy = self.tmp / "legacy"; legacy.mkdir()
        values = {**VALUES, "impl_dir": "none", "migrations": "none", "legacy_tip": "none"}
        with unittest.mock.patch.object(sdd_init.install_contract, "create_file", create_fails), self.assertRaises(SystemExit) as e:
            sdd_init.adopt(legacy, values, out=QUIET)
        msg = str(e.exception)
        self.assertFalse((legacy / "sdd/sdd.toml").exists())   # the marker adopt refuses on is written last
        self.assertIn("OSError: disk full", msg); self.assertIn("\n  AGENTS.md\n", msg); self.assertNotIn("\n  sdd/tools/status.py\n", msg)
        self.assertIn(f"\nto recover: {sdd_init.undo_command(legacy.resolve())}, then run adopt again", msg)
        code, out = tool("sdd_init.py", None, "undo", str(legacy))   # the recovery it names works (T-INST01-01: the undo)
        self.assertEqual(code, 0, out); self.assertEqual(sorted(p.name for p in legacy.iterdir()), [])
        _, _, aside, _ = sdd_init.adopt(legacy, values, out=QUIET)
        self.assertEqual(aside, {}); self.assertEqual(sdd_init.verify(legacy, out=QUIET), 0)

    def test_adopt_never_writes_through_a_dangling_symlink(self):   # nit 2
        legacy = self.tmp / "linked"; legacy.mkdir()
        os.symlink(self.tmp / "elsewhere.md", legacy / "README.md")
        _, _, aside, _ = sdd_init.adopt(legacy, {**VALUES, "impl_dir": "none", "migrations": "none", "legacy_tip": "none"}, out=QUIET)
        self.assertEqual(aside.get("README.md"), "sdd/README.md")
        self.assertFalse((self.tmp / "elsewhere.md").exists())

    # findings of the follow-up review on PR #271 (6044508782: L-A, L-B, nits A-D)
    def test_former_tables_above_the_keys_name_the_cause(self):   # L-A
        self.edit("sdd/sdd.toml", 'approver = "Kit Tester"', '[[roles.former]]\nrole = "approver"\nname = "Old"\nuntil = "2099-01-01 10:00 +0700"\napprover = "Kit Tester"')
        self.check(1, r"probably written below a \[\[roles\.former\]\] header")
        text = (sdd_init.TEMPLATES / "sdd.toml").read_text(encoding="utf-8")
        self.assertLess(text.index("god = @@GOD@@"), text.index("#   [[roles.former]]"))   # the example comes after the keys

    def test_configure_sets_the_newer_keys_from_flags(self):   # L-B
        p = self.root / "sdd/sdd.toml"
        p.write_text(re.sub(r'\nschema_snapshot = [^\n]*', "", p.read_text(encoding="utf-8")).replace('package_prefix = "SDD"', ""), encoding="utf-8")
        self.check(1, r"missing implementation\.schema_snapshot", r"missing ids\.package_prefix")
        with contextlib.redirect_stdout(io.StringIO()) as said:   # nit 1, review 6051592185: keep the gate log quiet
            code = sdd_init.main(["configure", str(self.root), "--no-input", "--schema-snapshot", "none", "--package-prefix", "SDD"])
        self.assertEqual(code, 0, said.getvalue())
        self.commit("sdd: configure the newer keys")
        self.check(0)

    def test_until_must_be_a_real_time(self):   # nit A
        self.append("sdd/sdd.toml", '\n[[roles.former]]\nrole = "approver"\nname = "Old"\nuntil = "2026-13-45 25:99 +07"\n')
        self.check(1, r"roles\.former: until '2026-13-45 25:99 \+07' is not a valid")
        self.assertIsNone(sdd_config.parse_time("2026-02-30 10:00 +07"))
        self.assertEqual(str(sdd_config.parse_time("2026-10-06 01:25")), "2026-10-06 01:25:00+07:00")   # no offset: +07

    def test_a_recorder_is_never_taken_for_the_approver(self):   # nit B
        self.verdict_by("Kit Tester (verdict); Claude (record, analyst)")
        self.edit("sdd/sdd.toml", 'approver = "Kit Tester"', 'approver = "Claude"')
        self.check(1, r"not signed by the designated approver Claude ")

    def test_signers_parse_unusual_author_cells(self):   # nit C
        self.assertEqual(sdd_config.signers("Stephen Cheng (decision (by chat)); Claude (record)", signing_only=True), ["stephen cheng"])
        self.assertEqual(sdd_config.signers("Ann Lee / Bo  Chan (verdict)"), ["ann lee", "bo chan"])
        self.assertEqual(sdd_config.signers("Jo and Ann (approver)", signing_only=True), ["jo", "ann"])
        # M3, review 6051592185: separators inside a label never split the name; labels match as whole words
        self.assertEqual(sdd_config.signers("Stephen Cheng (verdict; in session); Claude (record)", signing_only=True), ["stephen cheng"])
        self.assertEqual(sdd_config.signers("Stephen Cheng (verdict/approve); Claude (record)"), ["stephen cheng", "claude"])
        self.assertEqual(sdd_config.signers("Claude (implementer per DEC-041; record)"), ["claude"])
        self.assertEqual(sdd_config.signers("Claude (implementer per DEC-041; record)", signing_only=True), [])
        self.assertEqual(sdd_config.signers("Stephen Cheng (Gate 1 approve); Claude (record)", signing_only=True), ["stephen cheng"])
        self.assertEqual(sdd_config.signers("Ann (approval in session), Bo (record)", signing_only=True), ["ann"])
        self.assertEqual(sdd_config.signers("Claude (record, not the approver)", signing_only=True), [])
        self.assertEqual(sdd_config.signers("Claude (good record)", signing_only=True), [])
        for cell in ("Stephen Cheng (Gate 2 accept); Claude (record, analyst)", "Stephen Cheng (Gate 2 reject)",
                     "Stephen Cheng (accepted in session)", "Stephen Cheng (signed)", "Stephen Cheng (approving)"):   # N-L4
            self.assertEqual(sdd_config.signers(cell, signing_only=True), ["stephen cheng"], cell)
        self.assertEqual(sdd_config.signers("Stephen Cheng (verdict", signing_only=True), ["stephen cheng"])   # nit 2: unclosed label
        self.assertEqual(sdd_config.signers("Stephen Cheng (no decision)", signing_only=True), [])
        for cell in ("Stephen Cheng (sign-in)", "Stephen Cheng (present, signed in)", "Demo (acceptance)"):   # nit 3, review 6054409610
            self.assertEqual(sdd_config.signers(cell, signing_only=True), [], cell)
        self.assertEqual(sdd_config.labelled("Stephen Cheng (authorization (DEC-066)); Claude (push)"),
                         [("stephen cheng", "authorization (DEC-066)"), ("claude", "push")])

    def test_a_gate_2_verdict_worded_accept_is_signed(self):   # N-L4, review 6053628761
        self.verdict_by("Kit Tester (verdict); Claude (record)")
        subject = git(self.root, "rev-parse", "HEAD")
        self.append("sdd/records/progress.md", f"| PRG-005 | {T0.format(8)} | session:start — analyst session, gate 2 | in progress | Kit Tester | fixture |\n")
        self.append("sdd/records/decisions.md", f"| DEC-002 | 2099-01-01 10:09 +0700 | **Gate 2.** gate:2 verdict:accept subject:{subject} | Kit Tester (Gate 2 accept); Claude (record, analyst) | fixture |\n")
        self.append("sdd/records/standing.md", "\n- Gate 2 (fixture) — DEC-002\n")
        self.append("sdd/records/progress.md", f"| PRG-006 | 2099-01-01 10:10 +0700 | session:end — gate 2 | reported complete | Kit Tester | next: none |\n")
        tool("sdd_docs.py", self.root, "--write")
        code, out = tool("status.py", self.root, "--check")
        self.assertIn("DEC-002 Gate 2 accept", out)
        self.assertNotIn("DEC-002 records a gate verdict not signed", out)

    def test_a_verdict_with_separators_in_its_label_is_signed(self):   # M3, review 6051592185
        self.verdict_by("Kit Tester (verdict; in session); Claude (record)")
        self.commit("records: gate 1")
        self.check(0)

    def test_paths_are_normalised_and_stay_inside(self):   # nit D
        self.assertEqual(sdd_init.parse("dir", "./src/"), "src")
        (self.root / "inside").mkdir(); os.symlink(self.tmp, self.root / "outside")
        self.assertEqual(sdd_init.parse("dir", "inside", self.root), "inside")
        with self.assertRaises(sdd_init.Invalid): sdd_init.parse("dir", "outside", self.root)
        with self.assertRaises(sdd_init.Invalid): sdd_init.parse("dir", ".")

    # process checks (closure ledger step 2): LSN-003, LSN-017, LSN-010, REC-AUDIT-001 F-11
    def test_an_untracked_strong_caveat_fails_until_a_row_takes_it(self):   # LSN-003
        self.append("sdd/records/progress.md", f"| PRG-003 | {T0.format(1)} | The export page returns 404 in this build | reported complete | Kit Tester | none |\n")
        self.check(1, r"PRG-003 states a caveat \('returns 404'\) that no item tracks")
        self.append("sdd/records/progress.md", f"| PRG-004 | {T0.format(2)} | Caveat taken over | in progress | Kit Tester | caveat:PRG-003 pending:export-404 owner Kit Tester due 2099-02-01 |\n")
        self.check(0)

    def test_caveat_tracking_rules(self):   # L2 and nit 4, review 6051592185
        log = "sdd/records/progress.md"
        self.append(log, f"| PRG-003 | {T0.format(1)} | The export page returns 404 | reported complete | Kit Tester | caveat:PRG-002 |\n")
        self.check(1, r"PRG-003 states a caveat")   # naming another row's caveat does not track this row's own
        self.append(log, f"| PRG-004 | {T0.format(2)} | Closed: the page is gone by design | reported complete | Kit Tester | caveat:PRG-003 |\n")
        self.check(0)   # caveat:<id> alone states it closed
        self.append(log, f"| PRG-005 | {T0.format(3)} | The import page returns 404 | in progress | Kit Tester | pending:import-404 owner Kit Tester due 2099-02-01 |\n")
        self.check(0)   # a pending: in the same row tracks it
        self.append(log, f"| PRG-006 | {T0.format(4)} | The help page returns 404; a pending: token follows later | in progress | Kit Tester | none |\n")
        self.check(1, r"PRG-006 states a caveat")   # the word in prose is not a token
        handled = __import__("re").findall(r"caveat:(PRG-\d+)\b", "caveat:PRG-1000 and caveat:PRG-100")
        self.assertEqual(handled, ["PRG-1000", "PRG-100"])

    def test_a_quoted_time_later_than_its_row_fails(self):   # LSN-017
        self.append("sdd/records/progress.md", f"| PRG-003 | {T0.format(1)} | Read back: merged 2099-01-01T05:00:00Z | reported complete | Kit Tester | none |\n")
        self.check(1, r"PRG-003 quotes 2099-01-01T05:00:00Z later than its own time")
        self.edit("sdd/records/progress.md", "merged 2099-01-01T05:00:00Z", "merged 2099-01-01T02:00:00Z, token expiring 2099-03-01 10:00 +07")
        self.check(0, r"no quoted time later than its row")

    def quoted(self, text, minute=1, hour="10"):
        """--check on a fixture row at 2099-01-01 <hour>:0<minute> +07 quoting text; returns the exit code and output."""
        p = self.root / "sdd/records/progress.md"; keep = p.read_text(encoding="utf-8")
        self.append("sdd/records/progress.md", f"| PRG-003 | 2099-01-01 {hour}:0{minute} +0700 | {text} | reported complete | Kit Tester | none |\n")
        try: return tool("status.py", self.root, "--check")
        finally: p.write_text(keep, encoding="utf-8")

    def test_quoted_times_without_a_date_or_in_iso_form(self):   # M1, L1, nit 4 (6051592185); N-M2, N-L1..N-L3 (6053628761)
        bad = ["Answer in session ≈ 10:58 +07 (Recommend A)",            # DEC-072's shape: a time with no date
               "Answer in session 2099-01-01 10:30",                      # local time, no offset: the row's
               "read back 2099-01-01T03:30:53+00:00",                     # ISO with an offset
               "read back 2099-01-01T03:30:53.250Z",                      # ISO with fractions
               "merged by zintaen 2099-01-01T05:00:00Z", "Read back from the API: 2099-01-01T05:00:00Z",
               "Answer in the next message 2099-01-01 11:00 +07",
               "Answer in session 09:40–10:20 +07", "Read back (LSN-023), 09:40-10:20 +07", "read 09:40 to 10:20 +07",   # range ends
               "Answer in session 09:55–10:03 +07",                       # DEC-075's shape
               "merged at 2099-01-01 03:30 UTC",                          # UTC as a word
               "valid 2099-01-09 10:00 +07; merged 2099-01-01T05:00:00Z",  # the marker sits in another clause
               "re-run due to a flake, passed 2099-01-01 10:30 +07",
               "token valid until 2099-01-01 11:00 +07; merged 2099-01-01 11:00 +07",   # the same text twice, judged each time
               "Answer in session ≈ 10:58 +07.", "Answer in session 09:55–10:20 +07.",       # P-M1: a full stop after the zone
               "read back 2099-01-01T03:30:53+00:00.", "read 2099-01-01 09:40–10:20",          # P-L5: the end takes the start's date
               "merged at 2099-01-01 03:30 utc", "merged 10:30+07 today",                     # P-L5: lower case, attached offset
               "valid 2099-01-09 10:00 +07, merged 2099-01-01T05:00:00Z",                     # nit 2: a comma ends the clause
               "expired 2099-01-01 10:30 +07", "scheduled run passed 2099-01-01 10:30 +07", "planned and merged 2099-01-01 10:30 +07",
               "Answer in session ≈ 10:58 +07: Recommend A",                   # Q-M2: a colon after the zone
               "read 2099-01-01 09:40-10:20",                                  # guard: a hyphen range's end is checked (Q-M1)
               "merged 2099-01-01 10:30 UTC +7",                               # guard: "UTC +h" is read (nit 4)
               "read 2098-12-31 23:50 -03:30"]                                 # guard: a real negative zone (nit a, review 6057732754)
        for text in bad:
            with self.subTest(text=text):
                code, out = self.quoted(text)
                self.assertEqual(code, 1, out[-1500:]); self.assertRegex(out, r"PRG-003 quotes .* later than its own time")
        good = ["drill set for 2099-01-12 09:00 +07", "token valid until 2099-02-01 10:00 +07", "future: 2099-01-02 09:00 +07",
                "the drill 2099-01-02 09:00 +07 (future)", "read 09:40–10:00 +07", "read 09:40-10:00 +07", "answer ≈ 09:58 +07",
                "answer 03:00 +00", "run 2099-01-01T02:59:59.5Z", "took 12:30 of runtime", "valid 09:00–12:00 +07",
                "the drill 10:40–11:30 +07 (future)",                          # nit 1: (future) after a range covers both ends
                "session 2099-01-01 09:40-10:00 +07", "gh api 2099-01-01 09:40-10:00.",   # Q-M1: no offset read from a hyphen range
                "merged 2099-01-01 03:30 UTC +7", "tokens expire 2099-02-01 10:00 +07", "grace lapsing 2099-02-01 10:00 +07",
                "the 03:30 UTCtime field",                                     # nit 4: not a zone
                "read 2099-01-01 09:40 -09:50",                                # nit 2, review 6056200062: a spaced range, not an offset
                "read 2098-12-31 23:00 -03:30",                                # guard: a real negative zone (nit a, review 6057732754)
                "merged 2099-01-01 09:50 GMT+7", "merged 09:50+07 today", "read 2099-01-01 09:40–09:59"]   # P-L5
        for text in good:
            with self.subTest(text=text):
                code, out = self.quoted(text)
                self.assertEqual(code, 0, out[-1500:]); self.assertIn("no quoted time later than its row", out)
        # near midnight a dateless time is the day closest to the row (N-L1)
        p = self.root / "sdd/records/progress.md"; keep = p.read_text(encoding="utf-8")
        for row_t, text, expect in (("2099-01-01 23:50 +0700", "Answer in session ≈ 00:20 +07", 1),
                                    ("2099-01-02 06:40 +0700", "read back 00:30Z", 1),
                                    ("2099-01-02 00:05 +0700", "Answer in session ≈ 23:58 +07", 0),
                                    ("2099-01-01 23:10 +0700", "Stephen answered in session ≈ 09:05 +07", 0),   # P-L2
                                    ("2099-01-02 10:01 +0700", "Stephen's run 2099-01-01 09:40–10:20 +07", 0),  # Q-L3: the end takes the start's date
                                    ("2099-01-02 00:10 +0700", "run 2099-01-01 23:40–00:20", 1)):               # Q-L3: … a day later past midnight
            with self.subTest(row=row_t, text=text):
                self.append("sdd/records/progress.md", f"| PRG-003 | {row_t} | {text} | reported complete | Kit Tester | none |\n")
                code, out = tool("status.py", self.root, "--check")
                p.write_text(keep, encoding="utf-8")
                self.assertEqual(code, expect, out[-1500:])

    def test_an_ambiguous_spaced_minus_says_how_to_write_a_range(self):   # nit b, review 6059142156
        code, out = self.quoted("read 2099-01-01 09:15 -09:45")
        self.assertEqual(code, 1, out[-1500:]); self.assertIn("if this is a range, write it 09:40-10:00", out)

    def test_init_refuses_a_short_commit_id_that_names_a_ref(self):   # nit a, review 6059142156
        first = git(self.root, "rev-parse", "HEAD")
        self.append("README.md", "\nsecond\n"); second = self.commit("second")
        git(self.root, *IDENTITY, "tag", "-a", "-m", "t", second[:7], first)   # a tag named like the second commit's short id
        with self.assertRaises(sdd_init.Invalid): sdd_init.parse("sha", second[:7], self.root)
        self.assertEqual(sdd_init.parse("sha", second, self.root), second)
        self.assertEqual(sdd_init.parse("sha", first[:9], self.root), first)   # a short id that names no ref resolves to its commit
        git(self.root, "update-ref", f"refs/remotes/{first[:8]}", second)   # nit b, review 6063180672: any ref namespace
        with self.assertRaises(sdd_init.Invalid): sdd_init.parse("sha", first[:8], self.root)

    def test_an_impossible_quoted_date_fails_with_its_row(self):   # P-L1, review 6054409610
        code, out = self.quoted("the ruleset was read 2099-02-30 10:00 +07")
        self.assertEqual(code, 1, out[-1500:]); self.assertIn("PRG-003 quotes an impossible date 2099-02-30 10:00 +07", out)
        self.assertNotIn("Traceback", out)

    def test_a_quoted_time_before_the_cut_over_is_reported_only(self):   # M1, review 6051592185
        self.edit("sdd/sdd.toml", "[enforcement]", "[enforcement]\nquoted_time_from_prg = 4")
        self.append("sdd/records/progress.md", f"| PRG-003 | {T0.format(1)} | Answer in session ≈ 10:58 +07 | reported complete | Kit Tester | none |\n")
        self.check(0, r"PRG-003 quotes 10:58 \+07 later than its own time .* \(historical, before the cut-over\)")

    def test_a_main_push_row_names_authorization_hashes_and_digest(self):   # LSN-010; L3 (6051592185), N-L5 (6053628761)
        log = "sdd/records/progress.md"
        self.append(log, f"| PRG-003 | {T0.format(1)} | Main migrated | reported complete | Kit Tester | main-schema:0001_init |\n")
        self.check(1, r"PRG-003 records a main-database push \(main-schema:\) without who authorized it .*; the configuration digest .*; a SHA-256 for each of its 1 migration file\(s\) not in the tree")
        self.edit(log, "| Main migrated | reported complete | Kit Tester |", f"| Main migrated: 0001_init.sql SHA-256 {'a' * 64}, configuration digest SHA-256 {'b' * 64} | reported complete | Kit Tester (authorization); Claude (push) |")
        self.check(0)
        # the words alone are not enough: two files, one hash, no digest value, nobody labelled as authorizing
        self.append(log, f"| PRG-004 | {T0.format(2)} | Main pushed 0002 and 0003 with no authorization recorded; digest not taken; 0002 SHA-256 {'c' * 64} | reported complete | Kit Tester | main-schema:0003_more |\n")
        self.check(1, r"PRG-004 .* without who authorized it .*; the configuration digest .*; a SHA-256 for each of its 2 migration file\(s\) not in the tree besides the digest \(1 found\)")

    def test_a_main_push_row_carries_the_real_migration_hashes(self):   # N-L5, review 6053628761
        mig = self.root / "db/migrations"; mig.mkdir(parents=True)
        (mig / "0001_init.sql").write_text("create table a ();\n", encoding="utf-8")
        real = hashlib.sha256((mig / "0001_init.sql").read_bytes()).hexdigest()
        self.edit("sdd/sdd.toml", 'migrations = ""', 'migrations = "db/migrations"')
        self.edit("sdd/sdd.toml", 'dir = ""', 'dir = "db"')
        log = "sdd/records/progress.md"
        self.append(log, f"| PRG-003 | {T0.format(1)} | Main migrated: plan file sha256 {'d' * 64}, configuration digest {'e' * 64} | reported complete | Kit Tester (no authorization); Claude (push) | main-schema:0001_init |\n")
        self.check(1, r"PRG-003 .* without who authorized it .*; the SHA-256 of migration\(s\) 0001 as they read in the tree")
        self.edit(log, f"plan file sha256 {'d' * 64}", f"0001_init.sql SHA-256 {real}")
        self.edit(log, "Kit Tester (no authorization)", "Kit Tester (authorization, push)")
        tool("sdd_docs.py", self.root, "--write")   # the generated block names the new migration
        self.commit("db: first migration")
        self.check(0)

    def test_an_agent_name_that_reads_as_a_retraction_does_not_authorize(self):   # nit A, review 6084721324
        import sdd_init
        toml = self.root / "sdd/sdd.toml"; keep_toml = toml.read_text(encoding="utf-8")
        log = self.root / "sdd/records/progress.md"; keep = log.read_text(encoding="utf-8")
        row = f"| PRG-003 | {T0.format(1)} | Main migrated: 0001_init.sql SHA-256 {'a' * 64}, configuration digest {'b' * 64} | reported complete | {{}} | main-schema:0001_init |\n"
        try:
            # status.py's HELD words still stop these; an inflected form ("Retracting") as an agent name is an accepted residual,
            # visible because a [roles] change needs [gate-change] (choices B and A, PRG-1013, PRG-1018; L-1 of review 6086357463)
            for name, expect in (("Retracted", 1), ("Voided", 1), ("Superseded", 1), ("Claude", 0),
                                 ("Retracting", 0)):   # the accepted residual, pinned (pr309-lows nit 3)
                cell = f"Kit Tester (authorization); {name} (record)"
                with self.subTest(cell=cell):
                    toml.write_text(sdd_init.set_keys(keep_toml, {"roles": {"agents": ["Claude", name]}}), encoding="utf-8")
                    self.append("sdd/records/progress.md", row.format(cell))
                    code, out = tool("status.py", self.root, "--check")
                    log.write_text(keep, encoding="utf-8")
                    self.assertEqual(code, expect, out[-1500:])
        finally:
            toml.write_text(keep_toml, encoding="utf-8"); log.write_text(keep, encoding="utf-8")

    def test_main_push_authorization_must_be_the_approvers_and_not_withheld(self):   # P-L4, review 6054409610
        log = "sdd/records/progress.md"
        row = f"| PRG-003 | {T0.format(1)} | Main migrated: 0001_init.sql SHA-256 {'a' * 64}, configuration digest {'b' * 64} | reported complete | {{}} | main-schema:0001_init |\n"
        p = self.root / log; keep = p.read_text(encoding="utf-8")
        for cell, expect in (("Kit Tester (without authorization); Claude (push)", 1), ("Kit Tester (authorization withheld)", 1),
                             ("Kit Tester (awaiting authorization)", 1), ("Claude (authorization, push); Kit Tester (record)", 1),
                             ("Random Person (authorization)", 1), ("Kit Tester (authorization, push)", 0),
                             ("Kit Tester (authorization requested)", 1), ("Kit Tester (authorization: none)", 1),   # Q-L2: an allow-list
                             ("Kit Tester (authorization to follow)", 1), ("Kit Tester (authorization, push (no dry run))", 1),   # T-L2: fails closed, an item outside the allow-list
                             ("Kit Tester (authorization in session, no screenshot)", 1), ("Kit Tester (record) (authorization)", 0),
                             # R-L2, review 6056200062: no item of the person's labels may withhold it
                             ("Kit Tester (authorization, withheld)", 1), ("Kit Tester (authorization, not given)", 1),
                             ("Kit Tester (authorization, pending)", 1), ("Kit Tester (authorization, push, refused)", 1),
                             ("Kit Tester (authorization (not given))", 1), ("Kit Tester (authorization) (withheld)", 1),
                             ("Kit Tester (authorization, requested)", 1), ("Kit Tester (authorization, none)", 1),
                             ("Kit Tester (authorization via screenshot)", 0), ("Kit Tester (authorization in chat)", 0),
                             ("Kit Tester (authorization per PRG-001)", 0), ("Kit Tester (push authorization)", 0),
                             # S-L1, review 6057732754: nested groups walked by depth, withholding words searched
                             ("Kit Tester (authorization (push) (withheld))", 1), ("Kit Tester (authorization (in session) (pending))", 1),
                             ("Kit Tester (authorization, not yet given)", 1), ("Kit Tester (authorization, push pending)", 1),
                             ("Kit Tester (authorization, withdrawn)", 1), ("Kit Tester (authorization, TBD)", 1),
                             # T-L2, review 6059142156: every item of the authorizing label is allowed, nothing trails it
                             ("Kit Tester (authorization, never given)", 1), ("Kit Tester (authorization, deferred)", 1),
                             ("Kit Tester (authorization, outstanding)", 1), ("Kit Tester (authorization, n/a)", 1),
                             ("Kit Tester (authorization) withheld", 1), ("Kit Tester (authorization, push, in session)", 0),
                             # U-L2, review 6063180672: no unlabelled part, the person's other labels only say "record"
                             ("Kit Tester (authorization), withheld", 1), ("Kit Tester (authorization); deferred", 1),
                             ("Kit Tester (authorization) / pending", 1), ("Kit Tester (authorization) (deferred)", 1),
                             ("Kit Tester (record) (authorization) (unconfirmed)", 1), ("Kit Tester (authorization); Kit Tester (deferred)", 1),
                             ("Kit Tester (authorization), Claude (push)", 0),
                             # V-L3, review 6064260444: every part is "Name (label) …" with nothing outside its labels,
                             # and no withholding word anywhere in the cell
                             ("Kit Tester (authorization), (not given)", 1), ("Kit Tester (authorization); (withdrawn)", 1),
                             ("Kit Tester (authorization) and (revoked)", 1), ("Kit Tester (authorization) / (pending)", 1),
                             ("Kit Tester (authorization) withheld (record)", 1), ("Kit Tester (authorization) not given (record)", 1),
                             ("Kit Tester (authorization) — revoked by Kit Tester at 10:05 (record)", 1),
                             ("Kit Tester (authorization), withheld (see chat)", 1), ("Kit Tester (authorization); not given (by Kit Tester)", 1),
                             ("Kit Tester (authorization); Kit (withdrawn)", 1), ("Kit Tester (authorization); Kit Tester. (withdrawn)", 1),
                             ("Kit Tester (authorization), Claude (push withheld by Kit Tester)", 1),
                             ("Kit Tester (authorization) (record)", 0), ("Kit Tester (record) (authorization)", 0),
                             ("Kit Tester (authorization, push); Claude (dry run and verification via Remote Control, record)", 0),
                             # nit d, review 6064260444: "per <ID>" cites a DEC or PRG row that exists
                             ("Kit Tester (authorization per DEC-999)", 1), ("Kit Tester (authorization, per PRG-999)", 1),
                             ("Kit Tester (authorization, per PRG-002)", 0),
                             # L1, review 6066329394: other people's labels are an allow-list too, a row may not cite
                             # itself, and an invisible character in the cell refuses it
                             ("Kit Tester (authorization); Claude (push retracted by Kit Tester)", 1),
                             ("Kit Tester (authorization); Claude (push voided)", 1), ("Kit Tester (authorization); Claude (push rolled back)", 1),
                             ("Kit Tester (authorization); Claude (push suspended)", 1), ("Kit Tester (authorization); Claude (push: no)", 1),
                             ("Kit Tester (authorization); Claude (push vetoed by Kit Tester)", 1),
                             ("Kit Tester (authorization); Claude (push w\u200bithheld)", 1), ("Kit Tester (authorization\u200b); Claude (push)", 1),
                             ("Kit Tester (authorization); \u200bClaude (push)", 1), ("Kit Tester (authorization); Claude (push)\u2060", 1),
                             ("Kit Tester (authorization, per PRG-003)", 1), ("Kit Tester (authorization per PRG-003)", 1),
                             ("Kit Tester (authorization); Claude (push (retracted))", 1), ("Kit Tester (authorization); Claude (record, voided)", 1),
                             ("Kit Tester (authorization); Claude (push)", 0), ("Kit Tester (authorization, push); Claude (record)", 0),
                             ("Kit Tester (authorization, push); Claude (dry run, verification, record)", 0),
                             ("Kit Tester (authorization); Claude (guard, dry run, push, verification via Remote Control, record)", 0),
                             ("Kit Tester (authorization); Claude (guard, dry run, push, verification, record)", 0),
                             # L1-R, review 6078274992: every name is a known person or an agent name, never prose
                             ("Kit Tester (authorization); Retracted by Kit Tester (record)", 1),
                             ("Kit Tester (authorization); Authorization voided (record)", 1),
                             ("Kit Tester (authorization); Superseded at 01:40 (record)", 1),
                             ("Kit Tester (authorization) / Kit Tester retracted this (record)", 1),
                             ("Kit Tester (authorization); Claude (record); W\u0456thheld (record)", 1),
                             ("Kit Tester (authorization); Codex (push, record)", 0),
                             # nit 2, review 6083604295: a spelling NFKC would change is not the approver's name
                             ("Kit Te\u017fter (authorization)", 1), ("Kit Tester (authorization); \uff23laude (record)", 1),
                             ("KIT TESTER (authorization)", 0)):
            with self.subTest(cell=cell):
                self.append(log, row.format(cell))
                code, out = tool("status.py", self.root, "--check")
                p.write_text(keep, encoding="utf-8")
                self.assertEqual(code, expect, out[-1500:])

    def test_a_negated_digest_is_not_a_digest(self):   # nit 2, review 6055432905; nit 3, review 6056200062
        log = "sdd/records/progress.md"
        row = f"| PRG-003 | {T0.format(1)} | Main migrated: 0001_init.sql SHA-256 {'a' * 64}; {{}} | reported complete | Kit Tester (authorization) | main-schema:0001_init |\n"
        p = self.root / log; keep = p.read_text(encoding="utf-8")
        for text, expect in ((f"digest not taken, plan {'b' * 64}", 1), (f"no digest {'b' * 64}", 1), (f"digest of nothing {'b' * 64}", 1),
                             (f"configuration digest `{'b' * 64}`", 0), (f"digest (SHA-256) {'b' * 64}", 0),
                             (f"configuration digest SHA-256 of app/config.toml at f9f95323, {'b' * 64}", 0),
                             (f"no configuration digest {'b' * 64}", 1), (f"without digest {'b' * 64}", 1),   # nit b, review 6057732754
                             (f"no-digest {'b' * 64}", 1), (f"digest of n/a {'b' * 64}", 1),
                             (f"never a digest {'b' * 64}", 1), (f"missing digest {'b' * 64}", 1)):   # nit c, review 6059142156
            with self.subTest(text=text):
                self.append(log, row.format(text))
                code, out = tool("status.py", self.root, "--check")
                p.write_text(keep, encoding="utf-8")
                self.assertEqual(code, expect, out[-1500:])

    def test_main_push_hashes_are_checked_per_file_and_numbers_are_unique(self):   # nit 4, review 6054409610
        mig = self.root / "db/migrations"; mig.mkdir(parents=True)
        (mig / "0001_init.sql").write_text("create table a ();\n", encoding="utf-8")
        self.edit("sdd/sdd.toml", 'migrations = ""', 'migrations = "db/migrations"')
        self.edit("sdd/sdd.toml", 'dir = ""', 'dir = "db"')
        log = "sdd/records/progress.md"
        self.append(log, f"| PRG-003 | {T0.format(1)} | Main pushed: 0000_base.sql SHA-256 {'c' * 64} | reported complete | Kit Tester (authorization) | main-schema:0000_base |\n")
        # 0001 is in the tree with a wrong hash, 0002 is not in the tree: the present file is still compared
        self.append(log, f"| PRG-004 | {T0.format(2)} | Main pushed: 0001 SHA-256 {'d' * 64}, 0002 SHA-256 {'e' * 64}, configuration digest {'f' * 64} | reported complete | Kit Tester (authorization) | main-schema:0002_two |\n")
        self.check(1, r"PRG-004 .* the SHA-256 of migration\(s\) 0001 as they read in the tree")
        (mig / "0001_again.sql").write_text("select 1;\n", encoding="utf-8")
        self.check(1, r"two migration files share the number 0001")

    def test_an_open_session_on_another_branch_is_reported(self):   # REC-AUDIT-001 F-11
        base = git(self.root, "rev-parse", "HEAD")
        now = __import__("datetime").datetime.now().astimezone().strftime("%Y-%m-%d %H:%M %z")
        self.append("sdd/records/progress.md", f"| PRG-003 | {now} | session:start — implementer session elsewhere | in progress | Kit Tester | fixture |\n")
        other = self.commit("records: a session on another branch")
        git(self.root, "update-ref", "refs/remotes/origin/elsewhere", other)
        git(self.root, "reset", "-q", "--hard", base)
        out = self.check(0, r"branch origin/elsewhere has an open session PRG-003 started 0\.\d h ago — POSSIBLY LIVE elsewhere")
        git(self.root, "update-ref", "refs/remotes/origin/elsewhere-too", other)   # nit 3: one warning per session row
        out = self.check(0, r"branch origin/elsewhere(-too)? and 1 other branch\(es\) has an open session PRG-003")
        self.assertEqual(out.count("has an open session PRG-003"), 1, out)
        git(self.root, "merge", "-q", "--ff-only", other)   # the row is on this branch too: nothing elsewhere
        self.assertNotIn("POSSIBLY LIVE elsewhere", self.check(0))

    def test_an_old_open_session_on_another_branch_is_not_reported(self):   # nit 3, review 6051592185
        base = git(self.root, "rev-parse", "HEAD")
        self.append("sdd/records/progress.md", f"| PRG-003 | {T0.format(1).replace('2099', '2020')} | session:start — implementer session long ago | in progress | Kit Tester | fixture |\n")
        other = self.commit("records: an old session elsewhere")
        git(self.root, "update-ref", "refs/remotes/origin/old", other)
        git(self.root, "reset", "-q", "--hard", base)
        self.assertNotIn("POSSIBLY LIVE elsewhere", self.check(0))

    def test_read_only_view_is_generated_and_escapes_the_records(self):   # DEC-102, kit-viewer
        self.append("sdd/records/decisions.md", f"| DEC-001 | {T0.format(5)} | **A <b>bold</b> decision.** <script>alert(1)</script> | Kit Tester | fixture |\n")
        self.append("sdd/records/standing.md", "\n- A <img src=x> decision — DEC-001\n")
        out = self.tmp / "view" / "index.html"
        code, log = tool("sdd_view.py", self.root, "--out", str(out), tools_dir=self.root / "sdd/tools")
        self.assertEqual(code, 0, log)
        page = out.read_text(encoding="utf-8")
        self.assertIn("<title>Kit Pilot — SDD view</title>", page)
        for section in ("Check summary", "Task board", "Open items", "Decisions (newest first)", "Standing register"):
            self.assertIn(section, page)
        self.assertNotIn("<script", page); self.assertNotIn("<img", page); self.assertNotIn("<b>bold", page)
        self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", page)
        self.assertIn("approver: Kit Tester", page)
        self.assertIn(".sdd-view/", (self.root / ".gitignore").read_text(encoding="utf-8"))

    def test_an_invalid_configuration_is_reported_not_a_traceback(self):   # kit-docs-audit 7
        good = (self.root / "sdd/sdd.toml").read_text(encoding="utf-8")
        for broken in ("[project\nname = 1\n", "[paths]\nspec = 3\n"):
            (self.root / "sdd/sdd.toml").write_text(broken, encoding="utf-8")
            code, out = tool("status.py", self.root, "--check")
            self.assertEqual(code, 1, out[-3000:])
            self.assertNotIn("Traceback", out)
            self.assertRegex(out, r"FAIL — configuration: sdd\.toml: (not valid TOML|outside the TOML subset|paths\.spec must be str)")
            self.assertIn("SDD-CORE-01: no gate names this package", out)   # the placeholder prefix holds for an unreadable file too
            self.assertIn("== Check summary ==", out)
            code, out = tool("sdd_docs.py", self.root, "--check")
            self.assertEqual(code, 1, out); self.assertNotIn("Traceback", out)
        # a path that names the repository root (an empty string) is not read as a file
        (self.root / "sdd/sdd.toml").write_text(re.sub(r"(?m)^targets = .*$", 'targets = ["", "README.md"]',
                                                       good.replace("[paths]\n", '[paths]\ndecisions = ""\n', 1)), encoding="utf-8")
        code, out = tool("status.py", self.root, "--check")
        self.assertEqual(code, 1, out[-3000:]); self.assertNotIn("Traceback", out)
        for name in ("sdd_docs.py", "sdd_view.py"):
            code, out = tool(name, self.root, *(["--check"] if name == "sdd_docs.py" else ["--out", str(self.tmp / "v.html")]))
            self.assertNotIn("Traceback", out)

    def test_read_only_view_of_a_clean_repository_passes(self):   # kit-docs-audit 1: no warning, no failure, still a summary
        code, out = tool("status.py", self.root)
        self.assertEqual(code, 0, out)
        self.assertNotIn("WARNING", out); self.assertNotIn("FAIL", out)
        self.assertIn("0 failure(s), 0 warning(s)", out)
        page = self.tmp / "view" / "index.html"
        code, log = tool("sdd_view.py", self.root, "--out", str(page), tools_dir=self.root / "sdd/tools")
        self.assertEqual(code, 0, log)
        self.assertIn('class="pill ok">0 failure(s)', page.read_text(encoding="utf-8"))
        self.assertNotIn("kit off since", page.read_text(encoding="utf-8"))   # the kit is on

    def test_the_view_and_verify_say_that_the_kit_is_off(self):   # audit KO-2
        lines = []; sdd_init.verify(self.root, out=lines.append)
        self.assertNotIn("kit off since", "\n".join(lines))
        self.append("sdd/sdd.toml", "\n[kit]" + PIN_TOML.split("[kit]", 1)[1] + OFF_LINE)
        off = self.commit("kit: off")
        page = self.tmp / "view" / "index.html"
        code, log = tool("sdd_view.py", self.root, "--out", str(page))
        self.assertEqual(code, 0, log)
        self.assertIn(f'<span class="pill warn">kit off since {off}', page.read_text(encoding="utf-8").split("<main>")[0])
        code, out = tool("sdd_init.py", self.root, "verify", str(self.root))
        self.assertRegex(out, rf"(?m)^  kit off since {off} \(read at HEAD\)$")
        self.append("README.md", "\nmore\n"); self.commit("more")   # verify says why the kit is on although the file sets off
        shallow = self.tmp / "shallow"; git(self.tmp, "clone", "-q", "--depth", "1", self.root.as_uri(), str(shallow))
        code, out = tool("sdd_init.py", shallow, "verify", str(shallow))
        self.assertNotIn("kit off since", out); self.assertRegex(out, r"(?m)^  note: kit: .*\(the clone is shallow")
        clone = self.tmp / "clone"; git(self.tmp, "clone", "-q", self.root.as_uri(), str(clone))   # the working branch decides, not this one
        git(clone, "checkout", "-q", "-b", "topic")
        cfg = clone / "sdd/sdd.toml"; cfg.write_text(cfg.read_text(encoding="utf-8").replace(OFF_LINE, ""), encoding="utf-8")
        git(clone, *IDENTITY, "commit", "-q", "-a", "-m", "kit: on here")
        code, out = tool("sdd_init.py", clone, "verify", str(clone))
        self.assertRegex(out, rf"(?m)^  kit off since {off} \(read at refs/remotes/origin/main\)$")

    def test_view_renders_markup_edges_and_fails_when_status_crashes(self):   # L6 and nit 2, review 6051592185
        import sdd_view
        self.assertEqual(sdd_view.inline("**a `b** c`"), "**a <code>b** c</code>")   # tags never overlap
        self.assertEqual(sdd_view.cells(r"| a \| b | c |"), ["a | b", "c"])
        tools = self.root / "sdd/tools"
        (tools / "status.py").write_text("raise SystemExit('boom')\n", encoding="utf-8")
        out = self.tmp / "view" / "index.html"
        code, log = tool("sdd_view.py", self.root, "--out", str(out), tools_dir=tools)
        self.assertEqual(code, 1, log)
        self.assertIn('class="pill fail">status.py failed', out.read_text(encoding="utf-8"))

    def test_get_refuses_an_invalid_value(self):   # M2, review 6051592185
        self.edit("sdd/sdd.toml", 'legacy_tip = ""', 'legacy_tip = "HEAD"')
        code, out = tool("sdd_config.py", self.root, "get", "repository.legacy_tip")
        self.assertEqual(code, 1, out); self.assertIn("is not a full 40-digit commit id", out)
        self.assertEqual(tool("sdd_config.py", self.root, "get", "project.name")[0], 0)   # other keys still read
        self.edit("sdd/sdd.toml", 'legacy_tip = "HEAD"', 'legacy_tip = "8ea47c6"')   # nit d, review 6057732754: a short id
        code, out = tool("sdd_config.py", self.root, "get", "repository.legacy_tip")
        self.assertEqual(code, 1, out); self.assertIn("is not a full 40-digit commit id", out)

    def test_legacy_tip_must_be_an_ancestor_of_head(self):   # N-M1, review 6053628761
        base = git(self.root, "rev-parse", "HEAD")
        self.append("README.md", "\nside\n"); side = self.commit("side commit")
        git(self.root, "reset", "-q", "--hard", base)
        self.edit("sdd/sdd.toml", 'legacy_tip = ""', f'legacy_tip = "{side}"')
        self.check(1, rf"repository\.legacy_tip {side} is not an ancestor of HEAD")
        self.edit("sdd/sdd.toml", f'legacy_tip = "{side}"', 'legacy_tip = "0123456789abcdef0123456789abcdef01234567"')
        self.check(1, r"repository\.legacy_tip 0123456789abcdef0123456789abcdef01234567 is not a commit in this repository")
        self.edit("sdd/sdd.toml", 'legacy_tip = "0123456789abcdef0123456789abcdef01234567"', f'legacy_tip = "{base}"')
        self.check(0)

    def test_a_schema_snapshot_outside_the_implementation_is_a_note(self):   # nit 4, review 6051592185
        cfg = {**sdd_config.CONFIG, "implementation": {**sdd_config.CONFIG["implementation"], "dir": "app", "schema_snapshot": "db/schema.sql"}}
        self.assertIn("implementation.schema_snapshot db/schema.sql lies outside implementation.dir", sdd_config.check_values(cfg)[1])

    def test_agent_names_are_one_capitalized_word_with_no_word_list(self):   # pr308-lows, Stephen's choice B (PRG-1013)
        def refused(name):
            cfg = {**sdd_config.CONFIG, "roles": {**sdd_config.CONFIG["roles"], "agents": [name]}}
            return [p for p in sdd_config.check_values(cfg)[0] if p.startswith("roles.agents:")]
        for name in ("Void", "Retire", "Recall", "Denigma", "Awaitility", "Unity", "Discord", "Claude", "Codex", "Cursor"):
            with self.subTest(name=name): self.assertEqual(refused(name), [])   # real tool names: no word list refuses them
        for name in ("claude", "Retracted by Stephen", "Kit Tester"):
            with self.subTest(name=name):
                self.assertEqual(refused(name), [f"roles.agents: {name!r} is not one word starting with a capital"])

    def test_package_prefix_is_a_project_value(self):   # nit 7
        self.edit("sdd/sdd.toml", 'package_prefix = "SDD"', "")
        self.check(1, r"missing ids\.package_prefix")

    def test_adopt_keeps_existing_files_and_passes(self):
        legacy = self.tmp / "legacy"; (legacy / "src").mkdir(parents=True)
        (legacy / "README.md").write_text("# Legacy\n", encoding="utf-8"); (legacy / "AGENTS.md").write_text("old\n", encoding="utf-8")
        (legacy / "src/a.py").write_text("x = 1\n", encoding="utf-8")
        git(legacy, "init", "-q"); git(legacy, "add", "-A"); git(legacy, *IDENTITY, "commit", "-q", "-m", "legacy")
        tip = git(legacy, "rev-parse", "HEAD")
        _, written, aside, _ = sdd_init.adopt(legacy, {**{k: v for k, v in VALUES.items() if k != "branch"}, "impl_dir": "src", "migrations": "none"}, out=QUIET)
        self.assertEqual((legacy / "README.md").read_text(encoding="utf-8"), "# Legacy\n")
        self.assertEqual((legacy / "AGENTS.md").read_text(encoding="utf-8"), "old\n")
        self.assertEqual(aside, {"AGENTS.md": "sdd/AGENTS.md", "README.md": "sdd/README.md"})
        cfg, problems = sdd_config.load(legacy / "sdd/sdd.toml")
        self.assertEqual((problems, cfg["repository"]["legacy_tip"], cfg["docs"]["targets"]), ([], tip, ["sdd/README.md", "sdd/AGENTS.md"]))
        git(legacy, "add", "-A"); git(legacy, *IDENTITY, "commit", "-q", "-m", "sdd: kit")
        code, out = tool("status.py", legacy, "--check"); self.assertEqual(code, 0, out[-3000:])
        with self.assertRaises(SystemExit): sdd_init.adopt(legacy, VALUES, out=QUIET)   # already adopted: configure, not adopt

    def test_the_whole_repository_may_be_the_implementation(self):   # DEC-115: gam's implementation is its root
        self.assertEqual(sdd_init.parse("dir_root", "."), "."); self.assertEqual(sdd_init.parse("dir_root", "./"), ".")
        self.assertEqual(sdd_init.parse("dir_root", "./src/"), "src")
        for bad in ("..", "/", "../x"):
            with self.assertRaises(sdd_init.Invalid): sdd_init.parse("dir_root", bad)
        with self.assertRaises(sdd_init.Invalid): sdd_init.parse("dir", ".")   # migrations stay a real directory
        with self.assertRaises(sdd_init.Invalid): sdd_init.parse("dir_root", "nowhere", self.root)
        legacy = self.tmp / "whole"; (legacy / "src").mkdir(parents=True)
        (legacy / "src/a.py").write_text("x = 1\n", encoding="utf-8")
        git(legacy, "init", "-q"); git(legacy, "add", "-A"); git(legacy, *IDENTITY, "commit", "-q", "-m", "legacy")
        sdd_init.adopt(legacy, {**{k: v for k, v in VALUES.items() if k != "branch"}, "impl_dir": ".", "migrations": "none"}, out=QUIET)
        cfg, problems = sdd_config.load(legacy / "sdd/sdd.toml")
        self.assertEqual((problems, cfg["implementation"]["dir"]), ([], "."))
        self.assertIn("- Implementation: the whole repository.", (legacy / "README.md").read_text(encoding="utf-8"))
        git(legacy, "add", "-A"); git(legacy, *IDENTITY, "commit", "-q", "-m", "sdd: kit")
        code, out = tool("status.py", legacy, "--check"); self.assertEqual(code, 0, out[-3000:])
        self.assertIn("the whole repository: implementation", out)
        code, out = tool("sdd_init.py", legacy, "verify"); self.assertEqual(code, 0, out[-2000:])

    def test_configure_fills_missing_keys_of_an_older_file(self):
        p = self.root / "sdd/sdd.toml"
        text = p.read_text(encoding="utf-8")
        text = re.sub(r"\n\[roles\].*?(?=\n\[docs\])", "", text, flags=re.S).replace('approvers = ["kit-tester", "kit-reviewer"]\n', "")
        p.write_text(text, encoding="utf-8")
        self.check(1, r"missing roles\.god", r"missing review\.approvers")
        with self.assertRaises(SystemExit): sdd_init.configure(self.root, {"approver": "Kit Tester"}, out=QUIET)
        keys = sdd_init.configure(self.root, {"approver": "Kit Tester", "evidence_reviewer": "Kit Reviewer", "god": "none",
                                              "approvers": "kit-tester,kit-reviewer"}, out=QUIET)
        self.assertEqual(sorted(keys), ["review.approvers", "roles.approver", "roles.evidence_reviewer", "roles.god"])
        self.commit("sdd: configure")
        self.check(0)
        self.assertEqual(sdd_init.verify(self.root, out=QUIET), 0)

    def test_names_with_quotes_stay_valid_toml(self):
        root, _ = sdd_init.init(self.tmp / "quoted", {**VALUES, "name": 'Acme "Q" Portal', "owner": 'Jo "J" Doe'}, out=QUIET)
        cfg, problems = sdd_config.load(root / "sdd/sdd.toml")
        self.assertEqual((problems, cfg["project"]["name"], cfg["project"]["owner"]), ([], 'Acme "Q" Portal', 'Jo "J" Doe'))

    def test_set_keys_inserts_inside_the_section_not_under_the_next_ones_comment(self):
        text = '[review]\napproval_optional_authors = []\n\n# comment of the next section\n[docs]\ntargets = []\n'
        out = sdd_init.set_keys(text, {"review": {"approvers": []}, "roles": {"god": []}})
        self.assertIn("approval_optional_authors = []\napprovers = []\n\n# comment of the next section\n[docs]", out)
        self.assertTrue(out.endswith("[roles]\ngod = []\n"))

    def test_verify_checks_logins_on_github_when_asked(self):
        class R:
            def __init__(self, code, out="", err=""): self.returncode, self.stdout, self.stderr = code, out, err
        def runner(args):
            if args[0] == "users/kit-reviewer": return R(1, err="gh: Not Found (HTTP 404)")
            if args[0].startswith("users/"): return R(0, "{}")
            return R(0, "none\n" if "kit-tester" in args[0] else "write\n")
        lines = []
        n = sdd_init.verify(self.root, github="acme/pilot", out=lines.append, runner=runner)
        self.assertEqual(n, 2, lines)
        self.assertTrue(any("kit-reviewer: no such GitHub account" in l for l in lines), lines)
        self.assertTrue(any("kit-tester has no access to acme/pilot" in l for l in lines), lines)


class PackageIds(unittest.TestCase):
    def test_ids_with_digits_parse(self):
        self.assertEqual(sdd_config.package_ids("SDD-GATE2-01, SDD-AI-PORT-01 (T-x); SDD-GUI-04 / SDD-XXX-nn", "SDD"),
                         ["SDD-GATE2-01", "SDD-AI-PORT-01", "SDD-GUI-04"])
        m = re.fullmatch(sdd_config.package_re("SDD"), "SDD-GATE2-01")
        self.assertEqual(m.groups(), ("GATE2", "01"))


SAMPLE = """# every construct of the subset
[project]
name = "Ünïcode \\"quoted\\" \\t\\u00e9\\U0001F600 # not a comment"  # a comment
owner=""
[ids]
n = -12
z = +0
on = true
off = false
list = [
  "a",   # comment inside an array
  "b",

]
ints = [1, 2, 3,]
empty = []
[a.b]
x = 1
[a]
y = 2
[[custody.baselines]]
version = "v0.1"
[[custody.baselines]]
version = "v0.2"
"""

OUTSIDE = {
    "inline table": 'a = {b = 1}\n',
    "literal string": "a = 'x'\n",
    "multi-line string": 'a = """x"""\n',
    "float": "a = 1.5\n",
    "underscore integer": "a = 1_000\n",
    "leading zero": "a = 01\n",
    "date": "a = 2026-10-04\n",
    "dotted key": "a.b = 1\n",
    "quoted key": '"a" = 1\n',
    "boolean in an array": "a = [true]\n",
    "nested array": "a = [[1]]\n",
    "duplicate key": "a = 1\na = 2\n",
    "table defined twice": "[a]\n[a]\n",
    "append to a static array": "[c]\nb = []\n[[c.b]]\n",
    "two values on a line": 'a = "x" b = 1\n',
    "unterminated string": 'a = "x\n',
    "unclosed array": "a = [1, 2\n",
    "invalid escape": 'a = "\\q"\n',
}


class TomlFallback(unittest.TestCase):
    FILES = [HERE.parent / "sdd.toml"]

    @unittest.skipIf(tomllib is None, "tomllib absent (Python 3.10): nothing to compare against")
    def test_subset_parser_matches_tomllib(self):
        tmp = Path(tempfile.mkdtemp(prefix="sdd-kit-"))
        try:
            root, _ = sdd_init.init(tmp / "toml", VALUES, out=QUIET)   # the template as written: placeholders filled
            for f in self.FILES + [root / "sdd/sdd.toml"]:
                self.assertTrue(f.exists(), f)
                text = f.read_text(encoding="utf-8")
                self.assertEqual(sdd_config.loads_subset(text), tomllib.loads(text), f)
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        self.assertEqual(sdd_config.loads_subset(SAMPLE), tomllib.loads(SAMPLE))

    def test_subset_parser_rejects_what_it_does_not_read(self):
        for what, text in OUTSIDE.items():
            with self.subTest(what):
                with self.assertRaises(sdd_config.TomlSubsetError):
                    sdd_config.loads_subset(text)
                if tomllib is not None and what not in ("inline table", "literal string", "multi-line string", "float",
                                                       "underscore integer", "date", "dotted key", "quoted key",
                                                       "boolean in an array", "nested array"):
                    with self.assertRaises(tomllib.TOMLDecodeError): tomllib.loads(text)   # invalid TOML, not only outside the subset

    # sdd_config picks the subset parser both under the flag and where tomllib is missing (3.10), so either way this
    # run already is the forced-fallback suite and the nested rerun would repeat it
    @unittest.skipIf(sdd_config.TOML_PARSER == "subset", "already running with the subset parser (flag set or no tomllib)")
    def test_kit_with_the_subset_parser(self):
        env = {**{k: v for k, v in os.environ.items() if k != "SDD_ROOT"}, "SDD_FORCE_TOML_FALLBACK": "1"}
        r = subprocess.run([sys.executable, "-B", "-c", "import sdd_config; print(sdd_config.TOML_PARSER)"], cwd=HERE,
                           env=env, capture_output=True, text=True)
        self.assertEqual(r.stdout.strip(), "subset", r.stderr)
        r = subprocess.run([sys.executable, "-B", "-m", "unittest", "-q", str(HERE / "test_kit.py")], cwd=HERE.parents[1],
                           env=env, capture_output=True, text=True, timeout=600)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:] + r.stderr[-3000:])

    # not skipped with the rerun above: on 3.10 this is the only status.py --check of the real records (#318 review L1)
    def test_records_check_with_the_subset_parser(self):
        env = {**{k: v for k, v in os.environ.items() if k != "SDD_ROOT"}, "SDD_FORCE_TOML_FALLBACK": "1"}
        r = subprocess.run([sys.executable, "-B", str(HERE / "status.py"), "--check"], env=env, capture_output=True, text=True, timeout=300)
        self.assertEqual(r.returncode, 0, r.stdout[-3000:])
        self.assertNotIn("configuration:", r.stdout)


# --- the kit's off setting (T-KITOFF01-01; REQ-KITOFF-01, -02, -07; plan §23) ------------------------------------------
import base64, json
import kit

# RFC 8032 test 1 public key: a point of full order, so kit.parse_signer accepts it
_PUB = bytes.fromhex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")
SIGNER = "ssh-ed25519 " + base64.b64encode(kit._sshstr(b"ssh-ed25519") + kit._sshstr(_PUB)).decode() + " sdd-kit"
PIN = {"package": "ghcr.io/kit-pilot/sdd-kit", "version": "1.2.3", "sha256": "a" * 64, "signer": SIGNER}
PIN_TOML = ('# project config\n[project]\nname = "Pilot"\n\n[kit]\npackage = "{package}"\nversion = "{version}"\n'
            'sha256 = "{sha256}"\nsigner = "{signer}"\n').format(**PIN)
OFF_LINE = "off = true   # the kit is off\n"
# refused anywhere without tomllib (round 3, M2 and L1): what str.splitlines breaks a line on and TOML does not, what
# tomllib refuses in a comment (a control character, DEL), and a byte order mark; tomllib takes U+0085, U+2028, U+2029
# and U+FEFF in a comment or a string (test_sdd_config.py)
FALLBACK_CHARS = "\v\f\x1c\x1d\x1e\x85\u2028\u2029" + "\x00\x01\x08\x1f\x7f\ufeff"


class KitOff(unittest.TestCase):
    """kit.py accepts [kit] off beside the pin and never as a pin key; `state` names the commit that turned it off;
    `update` writes nothing while off. Each reading test runs with tomllib and with the 3.10 fallback reader."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-kitoff-"))
        self.root = self.tmp / "p"
        (self.root / "sdd").mkdir(parents=True)
        self.toml = self.root / "sdd/sdd.toml"
        # a local run, also when these tests run in CI: the variables that select the revision are removed
        env = unittest.mock.patch.dict(os.environ)
        env.start(); self.addCleanup(env.stop)
        for k in ("SDD_KIT_REF", "GITHUB_BASE_REF", "GITHUB_ACTIONS"): os.environ.pop(k, None)

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def parsers(self):
        return ("0", "1") if tomllib is not None else ("1",)

    def write(self, text):
        self.toml.write_text(text, encoding="utf-8")

    def commit(self, msg, root=None):
        root = root or self.root
        git(root, "add", "-A")
        git(root, *IDENTITY, "commit", "-q", "-m", msg)
        return git(root, "rev-parse", "HEAD")

    def init_repo(self):
        git(self.root, "init", "-q", "-b", "main")
        self.write(PIN_TOML)
        return self.commit("kit: pin")

    def main_(self, *args):
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = kit.main(list(args))
        return code, out.getvalue() + err.getvalue()

    def state_(self, *args, root=None):
        """(exit code, stdout, stderr) of `kit.py state`."""
        out, err = io.StringIO(), io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            code = kit.main(["state", "--root", str(root or self.root), *args])
        return code, out.getvalue().strip(), err.getvalue().strip()

    def test_off_sits_beside_the_pin_and_is_never_a_pin_key(self):
        self.write(PIN_TOML + OFF_LINE)
        for force in self.parsers():
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                self.assertEqual(kit.read_pin(self.toml), PIN)   # no "off" key: the pin is the same four keys
                self.assertTrue(kit.kit_off(self.toml))
        self.write(PIN_TOML)
        for force in self.parsers():
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                self.assertFalse(kit.kit_off(self.toml))   # a missing key is on
        self.write("[project]\nname = \"x\"\n")
        self.assertFalse(kit.kit_off(self.toml))   # no [kit] table at all (the kit's own repository): on

    def test_any_other_off_value_is_refused_by_both_readers(self):
        for value in ("false", '"true"', "1", "[true]"):
            self.write(PIN_TOML + f"off = {value}\n")
            for force in self.parsers():
                with self.subTest(value=value, force=force), \
                        unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                    with self.assertRaises(kit.KitError) as e:
                        kit.kit_off(self.toml)
                    self.assertIn("[kit]", str(e.exception))
                    with self.assertRaises(kit.KitError):
                        kit.read_pin(self.toml)   # install and update refuse it too
        self.write(PIN_TOML + "of = true\n")   # an unknown key stays refused; bool lines do not widen the table
        for force in self.parsers():
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                with self.assertRaisesRegex(kit.KitError, "unknown key in \\[kit\\]: of"):
                    kit.read_pin(self.toml)
        self.write(PIN_TOML + "off = true\noff = true\n")
        for force in self.parsers():
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                with self.assertRaises(kit.KitError):
                    kit.kit_off(self.toml)
        self.write(PIN_TOML.replace('version = "1.2.3"', "version = true"))   # a pin key is still a string
        for force in self.parsers():
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                with self.assertRaisesRegex(kit.KitError, "version must be set to a string"):
                    kit.read_pin(self.toml)

    def test_the_fallback_reader_refuses_a_triple_quote_only_where_it_matters(self):   # review round 2, L1
        # Python 3.10 has no tomllib: a triple quote in a comment or inside a one-line string opens nothing, and a
        # multi-line string elsewhere is refused only when a [kit] header or an off key follows it
        read = {"comment": "# don't write ''' or \"\"\" here\n" + PIN_TOML,
                "one-line string": PIN_TOML.replace('name = "Pilot"', 'name = "a\'\'\'b"  # x """'),
                "literal string": PIN_TOML.replace('name = "Pilot"', "name = 'a\"\"\"b'"),
                "multi-line string after [kit]": PIN_TOML + '\n[docs]\nnote = """\nx = 1\n"""\n'}
        refused = {"[kit] after a multi-line string": '[docs]\nnote = """\nnothing\n"""\n' + PIN_TOML,
                   "lookalike [kit] inside one": '[docs]\nnote = """\n[kit]\noff = true\n"""\n',
                   "off key after one": PIN_TOML.replace("[kit]", '[docs]\nnote = """x"""\n[kit]', 1) + OFF_LINE,
                   "multi-line string inside [kit]": PIN_TOML + 'note = """\nx"""\n'}
        with unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": "1"}):
            for name, text in read.items():
                with self.subTest(name):
                    self.write(text)
                    self.assertEqual(kit.read_pin(self.toml), PIN)
                    self.assertFalse(kit.kit_off(self.toml))
            for name, text in refused.items():
                with self.subTest(name):
                    self.write(text)
                    with self.assertRaises(kit.KitError):
                        kit.kit_off(self.toml)
            self.write("# a ''' comment\n" + PIN_TOML + OFF_LINE)   # off with a triple quote anywhere: still refused
            with self.assertRaisesRegex(kit.KitError, "no multi-line string"):
                kit.kit_off(self.toml)
            # review round 2, security review; round 3, M2 and L1: without tomllib, the characters str.splitlines
            # breaks a line on (TOML does not) and those tomllib refuses (a control character, a byte order mark) are
            # refused anywhere, so no off key can hide in or around a multi-line string with one
            for c in FALLBACK_CHARS:
                for name, text in {"in a comment": "# a" + c + "off = true\n" + PIN_TOML,
                                   "around a multi-line string": '[docs]\nnote = """x' + c + '"""' + c + "[kit]" + c + "off = true\n" + PIN_TOML.replace("[kit]", "[kit2]"),
                                   "inside a multi-line string": '[docs]\nnote = """' + c + '[kit]\noff = true\n"""\n',
                                   "after the pin": PIN_TOML + "# x" + c + OFF_LINE}.items():
                    with self.subTest(char=hex(ord(c)), case=name):
                        self.write(text)
                        with self.assertRaisesRegex(kit.KitError, "U\\+%04X" % ord(c)):
                            kit.kit_off(self.toml)
            self.write(PIN_TOML.replace("\n", "\r\n"))   # CRLF lines are lines
            self.assertEqual(kit.read_pin(self.toml), PIN)
        # a carriage return outside "\r\n" is no TOML newline either: refused by kit.py and by sdd_config with both
        # parsers (tomllib refuses it; without tomllib, kit.py's _fallback_refusals and sdd_config's subset parser)
        bare_cr = {"before an off key": PIN_TOML + "# note\roff = true\n",
                   "in a comment before [kit]": PIN_TOML.replace("[kit]", "# x\r[kit]", 1),
                   "around a multi-line string": '[docs]\nnote = """x\r"""\r[kit]\roff = true\n'}
        for force in self.parsers():
            for name, text in bare_cr.items():
                with self.subTest(force=force, case=name), \
                        unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                    self.write(text)
                    with self.assertRaisesRegex(kit.KitError, "U\\+000D" if force == "1" else ""):
                        kit.kit_off(self.toml)
                    cfg, problems = sdd_config.load(self.toml)
                    self.assertFalse(sdd_config.kit_off(cfg))
                    self.assertTrue([p for p in problems if "U+000D" in p or "TOML" in p or "invalid character" in p], problems)
        for c in FALLBACK_CHARS + "\r":   # sdd_config's subset parser refuses the same characters
            with self.assertRaises(sdd_config.TomlSubsetError):
                sdd_config.loads_subset(PIN_TOML + "# x" + c + OFF_LINE)
        self.assertEqual(kit._FALLBACK_REFUSED.pattern, sdd_config.FALLBACK_REFUSED.pattern)
        self.assertFalse(kit._opens_triple('x = "a\\"\'\'\'"'))   # an escaped quote keeps the string open
        self.assertTrue(kit._opens_triple("x = '''"))

    def test_rewrite_pin_leaves_the_off_line_alone(self):
        raw = (PIN_TOML + OFF_LINE).encode()
        out = kit.rewrite_pin(raw, "1.2.4", "b" * 64).decode()
        self.assertIn(OFF_LINE, out)
        self.assertEqual(out, (PIN_TOML + OFF_LINE).replace("1.2.3", "1.2.4").replace("a" * 64, "b" * 64))

    def test_update_writes_nothing_while_off(self):
        self.write(PIN_TOML + OFF_LINE)
        installer = self.root / "sdd/kit.py"
        installer.write_bytes(b"# the committed installer\n")
        before = {p: p.read_bytes() for p in (self.toml, installer)}
        listing = sorted(p.relative_to(self.root) for p in self.root.rglob("*"))
        registry = unittest.mock.Mock(side_effect=AssertionError("a registry was asked while the kit is off"))
        registry.list_tags.side_effect = AssertionError("a registry was asked while the kit is off")
        for force in self.parsers():
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}), \
                    unittest.mock.patch.object(kit, "make_registry", side_effect=AssertionError("registry made")):
                msg = kit.update(self.toml, kit.read_pin(self.toml), registry, installer)
                self.assertIn("the kit is off, update writes nothing", msg)
                code, out = self.main_("update", "--root", str(self.root))
                self.assertEqual(code, 0, out)
                self.assertIn("update writes nothing", out)
        self.assertEqual({p: p.read_bytes() for p in before}, before)   # the pin and the installer, byte for byte
        self.assertEqual(sorted(p.relative_to(self.root) for p in self.root.rglob("*")), listing)   # no file added

    def test_state_on_and_off_names_the_merge_that_turned_it_off(self):
        self.init_repo()
        self.assertEqual(kit.state(self.root, self.toml), "on")
        git(self.root, "checkout", "-q", "-b", "turn-off")
        self.write(PIN_TOML + OFF_LINE)
        side = self.commit("kit: off")
        git(self.root, "checkout", "-q", "main")
        (self.root / "README.md").write_text("main moved on\n")
        self.commit("docs: readme")
        git(self.root, *IDENTITY, "merge", "-q", "--no-ff", "-m", "merge turn-off", "turn-off")
        merge = git(self.root, "rev-parse", "HEAD")
        for force in self.parsers():
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                # on the base branch's first-parent history the merge set the key, not the side commit
                self.assertEqual(kit.state(self.root, self.toml), f"off since {merge}")
                self.assertNotEqual(merge, side)
        # a later change of another line keeps the same commit; the state's output on the command line is the same
        self.write(PIN_TOML.replace('name = "Pilot"', 'name = "Pilot 2"') + OFF_LINE)
        self.commit("project: rename")
        code, out, err = self.state_()
        self.assertEqual((code, out), (0, f"off since {merge}"))
        self.assertIn("kit state read at HEAD: implementation.branch is not set", err)
        # turned on, then off again directly on main: the newest setting commit is named
        self.write(PIN_TOML)
        self.commit("kit: on")
        self.assertEqual(kit.state(self.root, self.toml), "on")
        self.write(PIN_TOML + OFF_LINE)
        again = self.commit("kit: off again")
        self.assertEqual(kit.state(self.root, self.toml), f"off since {again}")

    def test_state_reads_the_ref_it_is_given(self):
        self.init_repo()
        self.write(PIN_TOML + OFF_LINE)
        off = self.commit("kit: off")
        git(self.root, "checkout", "-q", "-b", "turn-on")
        self.write(PIN_TOML)
        self.commit("kit: on")
        # the pull request that turns it on is judged with the base's state (REQ-KITOFF-04)
        self.assertEqual(kit.state(self.root, self.toml), "on")
        self.assertEqual(kit.state(self.root, self.toml, "main"), f"off since {off}")
        self.assertEqual(self.state_("--ref", "main"), (0, f"off since {off}", "kit state read at main"))
        code, out = self.main_("state", "--root", str(self.root), "--ref", "no-such-ref")
        self.assertEqual(code, 1, out)
        self.assertIn("cannot read sdd/sdd.toml at no-such-ref", out)

    def test_a_ref_that_looks_like_an_option_is_refused(self):   # review round 1: never handed to git as an option
        self.init_repo()
        for ref in ("--output=x", "-p", "", "a b"):
            with self.subTest(ref=ref):
                with self.assertRaisesRegex(kit.KitError, "is not a revision"):
                    kit.state(self.root, self.toml, ref)
                with self.assertRaisesRegex(kit.KitError, "is not a revision"):
                    kit.off_since(self.root, self.toml, ref)
        self.assertFalse((self.root / "x").exists())

    def test_an_uncommitted_off_after_an_on_commit_names_no_older_commit(self):   # review round 1, M2
        self.init_repo()
        self.write(PIN_TOML + OFF_LINE)
        self.commit("kit: off")
        self.write(PIN_TOML)
        self.commit("kit: on")
        self.write(PIN_TOML + OFF_LINE)   # off again, not committed: the newest committed state is on
        with self.assertRaisesRegex(kit.KitError, "is the change not committed yet"):
            kit.state(self.root, self.toml)
        self.assertEqual(self.state_()[:2], (0, "on"))   # the command reads a commit, not the working file (KO-3)

    def test_state_refuses_what_it_cannot_decide(self):
        self.init_repo()
        self.write(PIN_TOML + OFF_LINE)   # off in the working file, in no commit
        with self.assertRaisesRegex(kit.KitError, r"no commit on the first-parent history of HEAD sets \[kit\] off"):
            kit.state(self.root, self.toml)
        self.assertEqual(self.state_()[:2], (0, "on"))
        self.write(PIN_TOML + "off = false\n")   # a refused value is never read as on or off
        self.commit("kit: a refused value")
        code, out, err = self.state_()
        self.assertEqual((code, out), (1, ""))
        self.assertIn("off must be true", err)
        self.write(PIN_TOML + OFF_LINE)
        (self.root / "README.md").write_text("one more commit, so the shallow clone cuts the history\n")
        self.commit("docs: readme")
        shallow = self.tmp / "shallow"
        git(self.tmp, "clone", "-q", "--depth", "1", self.root.as_uri(), str(shallow))
        code, out = self.main_("state", "--root", str(shallow))
        self.assertEqual(code, 1, out)
        self.assertIn("shallow", out)   # its oldest commit would look like the one that set the key
        nogit = self.tmp / "nogit"
        (nogit / "sdd").mkdir(parents=True)
        (nogit / "sdd/sdd.toml").write_text(PIN_TOML + OFF_LINE)
        code, out = self.main_("state", "--root", str(nogit))
        self.assertEqual(code, 1, out)
        self.assertIn("not a git repository", out)
        code, out = self.main_("state", "--root", str(nogit), "--config", str(nogit / "sdd/sdd.toml"))
        self.assertEqual(code, 1, out)
        (nogit / "sdd/sdd.toml").write_text(PIN_TOML)
        code, out, err = self.state_(root=nogit)   # on needs no history
        self.assertEqual((code, out), (0, "on"))
        self.assertEqual(err, "kit state read in the working file: git cannot read a commit here")
        self.init_repo()   # a folder of another user: git refuses it, and it does have commits
        # git reads safe.directory from four places, and a runner of GitHub sets it to * in the system file: each place is off here
        with unittest.mock.patch.dict(os.environ, {"GIT_TEST_ASSUME_DIFFERENT_OWNER": "1", "GIT_CONFIG_GLOBAL": os.devnull, "GIT_CONFIG_NOSYSTEM": "1",
                                                   "GIT_CONFIG_COUNT": "0", "GIT_CONFIG_PARAMETERS": ""}):
            self.assertIn("git cannot read a commit here", self.state_()[2])

    WITH_BRANCH = PIN_TOML.replace("[kit]", '[implementation]\nbranch = "main"\n\n[kit]')

    def test_state_reads_the_remote_working_branch(self):   # audit KO-3, REQ-KITOFF-04
        git(self.root, "init", "-q", "-b", "main")
        self.write(self.WITH_BRANCH); on = self.commit("kit: pin")
        remote = "refs/remotes/origin/main"
        git(self.root, "checkout", "-q", "-b", "turn-off")
        self.write(self.WITH_BRANCH + OFF_LINE); off = self.commit("kit: off")
        for force in self.parsers():
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                # no remote, or a remote that was not fetched: HEAD is read, and the line says why and what to do
                git(self.root, "update-ref", "-d", remote)
                code, out, err = self.state_()
                self.assertEqual((code, out), (0, f"off since {off}"))
                self.assertIn(f"kit state read at HEAD: {remote} does not resolve here", err)
                self.assertIn("run git fetch origin main", err)
                # an off line on the branch alone does not switch the kit off
                git(self.root, "update-ref", remote, on)
                code, out, err = self.state_()
                self.assertEqual((code, out), (0, "on"))
                self.assertEqual(err, f"kit state read at {remote} (commit {on[:12]}, as this clone last fetched it)")
                self.assertEqual(self.state_("--ref", "HEAD")[:2], (0, f"off since {off}"))
                # the base is off and the branch is older
                git(self.root, "update-ref", remote, off); git(self.root, "checkout", "-q", "main")
                self.assertEqual(self.state_()[:2], (0, f"off since {off}"))
                # the same choice as status.py: SDD_KIT_REF, then the base of a pull-request run, then HEAD in CI
                for env, want in (({"SDD_KIT_REF": "HEAD"}, "on"), ({"GITHUB_BASE_REF": "main"}, f"off since {off}"),
                                  ({"GITHUB_ACTIONS": "true"}, "on"), ({"GITHUB_ACTIONS": "false"}, f"off since {off}"),
                                  ({"GITHUB_ACTIONS": "true", "GITHUB_BASE_REF": "main"}, f"off since {off}")):   # a real pull-request run sets both
                    with self.subTest(env), unittest.mock.patch.dict(os.environ, env):
                        self.assertEqual(self.state_()[:2], (0, want))
                git(self.root, "checkout", "-q", "turn-off")
        # a base that holds no configuration yet (the pull request that adopts the kit) is on
        git(self.root, "checkout", "-q", "--orphan", "empty"); git(self.root, "rm", "-rfq", "--cached", ".")
        git(self.root, *IDENTITY, "commit", "-q", "--allow-empty", "-m", "no kit")
        git(self.root, "update-ref", remote, "HEAD")
        self.assertEqual(self.state_()[:2], (0, "on"))

    def test_state_refuses_a_file_whose_object_is_missing(self):   # "on" here would hide an off line that git cannot read
        self.init_repo()
        oid = git(self.root, "rev-parse", "HEAD:sdd/sdd.toml")
        (self.root / ".git/objects" / oid[:2] / oid[2:]).unlink()
        for ref in ([], ["--ref", "HEAD"]):
            with self.subTest(ref=ref):
                code, out, err = self.state_(*ref)
                self.assertEqual((code, out), (1, "")); self.assertIn("cannot read sdd/sdd.toml at HEAD", err)

    def test_kit_reads_the_working_branch_names_as_sdd_config_does(self):   # audit KO-3: kit.py stands alone
        for body in ('branch = "main"', 'branch = "a/b"  # why "x"\nbranch_aliases = ["main", "main", "", "a/b", "c"]', 'dir = "app"',
                     'branch = ""\nbranch_aliases = ["x"]', 'branch = "a"\nbranch_aliases = [\n  "b",  # one\n  "c",\n]\ndir = "x"',
                     'branch = "a"\nbranch_aliases = []', 'x = [\n  "[b]",  # ]\n  "#",\n]\nbranch = "a"', 'branch="a"\nbranch_aliases=["b"]#x'):
            self.write(PIN_TOML.replace("[kit]", f'[implementation]\n{body}\n\n[kit]') + '\n[other]\nbranch = "no"\n')
            for force in self.parsers():
                with self.subTest(body=body, force=force), \
                        unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                    want = sdd_config.working_branches(sdd_config.loads(self.toml.read_text(encoding="utf-8"))["implementation"])
                    self.assertEqual(kit.working_names(self.toml), want)
        # a form that the 3.10 reader does not take is refused, never read as "not set"
        with unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": "1"}):
            for text in ("[implementation]\nbranch = 'main'\n", '[implementation]\n"branch" = "main"\n', 'implementation.branch = "main"\n',
                         'implementation = { branch = "main" }\n', '[implementation]\nbranch = "a"\nbranch_aliases = ["b", 1]\n',
                         '[implementation]\nbranch = "a"\nbranch_aliases = ["b"\n', '[a]\nx = """\n[implementation]\n"""\n',
                         '["implementation"]\nbranch = "a"\n', "[a, b]\nx = 1\n", '[implementation]\nbranch = "a"\n[b]\n[implementation]\nbranch = "c"\n',
                         '[implementation]\nbranch = "a"\nbranch = "b"\n', '[implementation]\nbranch = "a"\nbranch_aliases = []\nbranch_aliases = ["b"]\n',
                         '[implementation]\nx = [\n  [1]\n]\nbranch = "a"\n', '[implementation]\nx = [\n  ["a"]\n]\nbranch = "a"\n', '[[implementation]\nbranch = "a"\n',
                         '[implementation]\nbranch = "a"\n[b]\n[implementation]\ny = 1\n', '[[implementation]]\nbranch = "a"\n'):
                with self.subTest(text=text):
                    self.write(text)
                    with self.assertRaisesRegex(kit.KitError, "--ref"): kit.working_names(self.toml)
                    if '"b", 1' not in text and "[[implementation]]" not in text:   # the reader of the installed kit refuses it too
                        with self.assertRaises(sdd_config.TomlSubsetError): sdd_config.loads(text)
        self.write("[implementation\n")
        with self.assertRaisesRegex(kit.KitError, "sdd.toml"): kit.working_names(self.toml)

    def test_a_signed_commit_is_found_with_log_show_signature_on(self):   # audit KO-9
        key = self.tmp / "key"
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key)], check=True, capture_output=True)
        self.init_repo()
        self.write(PIN_TOML + OFF_LINE)
        git(self.root, "add", "-A")
        git(self.root, "-c", "user.name=kit-test", "-c", "user.email=kit@test.invalid", "-c", "gpg.format=ssh",
            "-c", f"user.signingkey={key}", "commit", "-q", "-S", "-m", "kit: off, signed")
        off = git(self.root, "rev-parse", "HEAD")
        git(self.root, "config", "log.showSignature", "true"); git(self.root, "config", "gpg.format", "ssh")
        self.assertNotEqual(git(self.root, "log", "-1", "--format=%H"), off)   # git prints the signature before the id here
        self.assertEqual(kit.state(self.root, self.toml, "HEAD"), f"off since {off}")

    def test_a_root_commit_that_sets_it_is_named(self):
        git(self.root, "init", "-q", "-b", "main")
        self.write(PIN_TOML + OFF_LINE)
        first = self.commit("kit: off from the start")
        self.assertEqual(kit.state(self.root, self.toml), f"off since {first}")



class ReleaseShipsGovernedPaths(unittest.TestCase):
    """The kit ships governed_paths.py (REQ-MERGE-01: an installed project decides "dangerous change"; T-MERGE01-04), and
    each module of sdd/tools that it and review_evidence.py import, so the release can run the check."""

    def test_the_release_holds_governed_paths_and_its_imports(self):
        import ast, kit_release
        self.assertIn("governed_paths.py", sdd_init.TOOLS)
        signer = (HERE / sdd_init.SIGNER).read_text(encoding="utf-8").strip()
        names = {m[0] for m in kit_release.members(signer, "9.9.9")}
        self.assertIn("sdd/tools/governed_paths.py", names)
        for tool in ("governed_paths.py", "review_evidence.py"):
            tree = ast.parse((HERE / tool).read_text(encoding="utf-8"))
            mods = {a.name for n in ast.walk(tree) if isinstance(n, ast.Import) for a in n.names}
            for m in sorted(m for m in mods if (HERE / f"{m}.py").is_file()):
                with self.subTest(tool=tool, imports=m):
                    shipped = f"sdd/tools/{m}.py" in names or (m == "kit" and f"sdd/tools/{sdd_init.INSTALLER}" in names)
                    self.assertTrue(shipped, f"{tool} imports {m}, which the release does not ship")

    def test_the_kit_documents_set_the_agent_account_and_the_exempt_authors_together(self):
        guide = (HERE.parents[1] / "docs/guide/kit.md").read_text(encoding="utf-8")
        self.assertIn("Set this key and `review.approval_optional_authors` together, in one pull request", guide)
        self.assertIn("Set `roles.agent_account` and `review.approval_optional_authors` together (section 6)", guide)


if __name__ == "__main__":
    unittest.main()
