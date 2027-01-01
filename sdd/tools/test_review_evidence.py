#!/usr/bin/env python3
"""Tests for review_evidence.verdict, decide and review_config (DEC-070, DEC-077, DEC-086, DEC-099)."""
import importlib.util, json, re, sys, unittest, unittest.mock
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
def with_exempt(toml_text, value):
    """The fixtures set the exempt list whatever the repository's own value is (T-MERGE01-07). They also remove
    [roles] agent_account, because the exempt list must hold a set agent account (sdd_config.check_values)."""
    lines = re.findall(r"^approval_optional_authors = .*$", toml_text, flags=re.M)
    if len(lines) != 1:
        raise ValueError(f"sdd.toml has {len(lines)} approval_optional_authors lines, expected 1")
    toml_text = re.sub(r"^agent_account = .*\n", "", toml_text, flags=re.M)
    return re.sub(r"^approval_optional_authors = .*$", f"approval_optional_authors = {value}", toml_text, flags=re.M)
REPO_TOML = Path(__file__).resolve().parents[1] / "sdd.toml"

H, OLD = "a" * 40, "b" * 40
def rv(login, state, body="", commit=H): return {"user": {"login": login}, "state": state, "body": body, "commit_id": commit}
GOOD = "Checked: compared MANIFEST rows 1-3 with the Actions runs"
OWN = lambda: []   # foreign_commits() found nothing: each commit is the author's signed commit (REQ-MERGE-02)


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
        passed, lines = decide([], "zintaen", H, ["zintaen"], commits=OWN); self.assertTrue(passed); self.assertIn("approval optional", lines[-1])

    def test_other_author_still_needs_an_approval(self):
        passed, _ = decide([], "dependabot[bot]", H, ["zintaen"]); self.assertFalse(passed)
        passed, _ = decide([rv("zintaen", "APPROVED")], "dependabot[bot]", H, ["zintaen"]); self.assertTrue(passed)

    def test_empty_list_restores_the_approval_rule(self):
        passed, _ = decide([], "zintaen", H, []); self.assertFalse(passed)

    def test_optional_author_still_reports_reviews_given(self):
        passed, lines = decide([rv("demo", "APPROVED", GOOD)], "zintaen", H, ["zintaen"])
        self.assertTrue(passed); self.assertTrue(any(l.startswith("ok: demo") for l in lines))

    def test_repository_configuration_lists_stephen(self):   # and the agent account (T-MERGE01-07)
        self.assertEqual(optional_authors(), ["zintaen", "cyberskill-agent"])

    def test_configuration_fails_closed(self):   # RV6-F3
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "sdd.toml"
            with self.assertRaisesRegex(review_evidence.ConfigUnreadable, "not found"):   # missing file: the check fails
                optional_authors(p)
            p.write_text("[review]\napproval_optional_authors = [\"zintaen\"\n", encoding="utf-8")
            with self.assertRaisesRegex(review_evidence.ConfigUnreadable, "not valid TOML|subset"):   # malformed TOML
                optional_authors(p)
            p.write_bytes(b"[review]\napproval_optional_authors = [\"zintaen\"] # \xff\n")
            with self.assertRaisesRegex(review_evidence.ConfigUnreadable, "utf-8"):   # not UTF-8
                optional_authors(p)
            full = with_exempt(REPO_TOML.read_text(encoding="utf-8"), '["zintaen"]')
            # a problem in [review] fails the check too (round 3, coordinator ruling): no list is dropped
            for name, text, problem in (
                    ("wrong type", "[review]\napproval_optional_authors = \"zintaen\"\n", "must be a list of strings"),
                    ("approvers missing", "[review]\napproval_optional_authors = []\n", "missing review.approvers"),
                    ("section absent", "[project]\nname = \"x\"\n", "missing review.approval_optional_authors"),
                    ("the only approver is not exempt", with_approvers(full, '["cyberskill-demo"]'),
                     "review.approvers: cyberskill-demo's own pull requests can never be approved")):
                with self.subTest(name):
                    p.write_text(text, encoding="utf-8")
                    with self.assertRaisesRegex(review_evidence.ConfigUnreadable, r"\[review\] has a problem.*" + re.escape(problem)):
                        optional_authors(p)
            p.write_text(full, encoding="utf-8")
            self.assertEqual(optional_authors(p), ["zintaen"])                         # complete file, explicit list
            p.write_text(with_approvers(full, '["zintaen", "cyberskill-demo"]'), encoding="utf-8")
            self.assertEqual(review_config(p), (["zintaen"], ["zintaen", "cyberskill-demo"]))

    def test_a_problem_outside_review_keeps_the_approvers(self):   # REC-AUDIT-004 F-137: fail closed, never wider
        import tempfile
        full = with_exempt(with_approvers(REPO_TOML.read_text(encoding="utf-8"), '["zintaen", "cyberskill-demo"]'), '["zintaen"]')
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "sdd.toml"
            for edit in (('constitution_id = "CONST-SDD-001"', 'constitution_id = "not-an-id"'),   # a bad value elsewhere
                         ('[docs]', '[docs]\nsurplus = 1'),                                        # an unknown key elsewhere
                         ('name = "CyberOS"\n', '')):                                               # a missing project value
                self.assertIn(edit[0], full)
                p.write_text(full.replace(*edit, 1), encoding="utf-8")
                self.assertEqual(review_config(p), ([], ["zintaen", "cyberskill-demo"]), edit)   # exemptions off, approvers kept
            # [review] itself is broken: the check fails, whatever the approvals, naming sdd_config's own problem
            # (round 3, coordinator ruling: a string list, a non-string entry, an unknown key, [review] not a table)
            no_table = "review = 1\n" + full.replace("\n[review]\n", "\n[review_was]\n", 1)
            for text, problem in ((full.replace('approvers = ["zintaen", "cyberskill-demo"]', 'approvers = ["not a login"]', 1), "review.approvers"),
                                  (full.replace('approvers = ["zintaen", "cyberskill-demo"]', 'approvers = "zintaen"', 1), "review.approvers must be a list of strings"),
                                  (full.replace('approvers = ["zintaen", "cyberskill-demo"]', 'approvers = ["zintaen", 1]', 1), "review.approvers must be a list of strings"),
                                  (full.replace('approval_optional_authors = ["zintaen"]', 'approval_optional_authors = "zintaen"', 1), "review.approval_optional_authors must be a list of strings"),
                                  (full.replace("\n[review]\n", "\n[review]\nsurplus = 1\n", 1), "unknown key review.surplus"),
                                  (no_table, "unknown section [review]")):
                with self.subTest(problem=problem):
                    self.assertNotEqual(text, full)
                    p.write_text(text, encoding="utf-8")
                    with self.assertRaisesRegex(review_evidence.ConfigUnreadable, r"\[review\] has a problem.*" + re.escape(problem)):
                        review_config(p)
            # a problem elsewhere that only echoes "review." is not one in [review] (review round 4, L1)
            p.write_text(full + '\n[[roles.former]]\nrole = "review.x"\nname = "X"\nuntil = "2026-01-01 00:00 +07"\n', encoding="utf-8")
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                self.assertEqual(review_evidence.review_config(p), ([], ["zintaen", "cyberskill-demo"]))
            self.assertIn("roles.former: role 'review.x' is not approver", out.getvalue())
            self.assertFalse(review_evidence.REVIEW_PROBLEM.search("roles.former: role 'review.x' is not approver, evidence_reviewer or god"))
            out = io.StringIO()
            p.write_text(full.replace('constitution_id = "CONST-SDD-001"', 'constitution_id = "not-an-id"'), encoding="utf-8")
            with contextlib.redirect_stdout(out): review_evidence.review_config(p)
            self.assertIn("docs.constitution_id", out.getvalue()); self.assertIn("approvers kept", out.getvalue())


class ReviewConfigFromHead(unittest.TestCase):
    """review_config reads sdd/sdd.toml as committed at HEAD, never the checked-out file (T-KITOFF01 review round 3,
    coordinator ruling): a working-tree-encoding line cannot drop the approvers or the exempt authors."""

    def setUp(self):
        import tempfile, shutil
        self.root = Path(tempfile.mkdtemp(prefix="sdd-review-config-"))
        self.addCleanup(shutil.rmtree, self.root, True)
        self.full = with_exempt(with_approvers(REPO_TOML.read_text(encoding="utf-8"), '["zintaen", "cyberskill-demo"]'), '["zintaen"]')
        self.git("init", "-q", "-b", "main")
        (self.root / "sdd").mkdir()
        (self.root / "sdd/sdd.toml").write_text(self.full, encoding="utf-8")
        self.git("add", "-A"); self.git("commit", "-q", "-m", "config")

    def git(self, *args):
        import subprocess
        return subprocess.run(["git", *IDENTITY, *args], cwd=self.root, capture_output=True, text=True, check=True).stdout

    def config(self):
        with unittest.mock.patch("sdd_config.CONFIG_FILE", self.root / "sdd/sdd.toml"), \
                contextlib.redirect_stdout(io.StringIO()):
            return review_evidence.review_config(root=self.root)

    def test_a_working_tree_encoding_cannot_drop_the_lists(self):
        import sdd_config
        (self.root / ".gitattributes").write_text("sdd/sdd.toml working-tree-encoding=UTF-16\n", encoding="utf-8")
        self.git("add", ".gitattributes"); self.git("commit", "-q", "-m", "attributes")
        (self.root / "sdd/sdd.toml").unlink(); self.git("checkout", "--", "sdd/sdd.toml")   # checked out again: UTF-16
        checked_out = (self.root / "sdd/sdd.toml").read_bytes()
        self.assertTrue(checked_out.startswith((b"\xff\xfe", b"\xfe\xff")), checked_out[:8])
        _, problems = sdd_config.load(self.root / "sdd/sdd.toml")   # the checked-out file reads as no configuration
        self.assertTrue(any("defaults used" in p for p in problems), problems)
        self.assertEqual(self.config(), (["zintaen"], ["zintaen", "cyberskill-demo"]))   # HEAD's blob: both lists

    def test_an_unreadable_blob_fails_the_check(self):
        import os
        for name, data in (("not UTF-8", self.full.encode() + b"# \xff\n"), ("not TOML", b"[review\n")):
            with self.subTest(name):
                (self.root / "sdd/sdd.toml").write_bytes(data)
                self.git("add", "-A"); self.git("commit", "-q", "-m", name)
                (self.root / "sdd/sdd.toml").write_text(self.full, encoding="utf-8")   # the working file is fine
                with self.assertRaises(review_evidence.ConfigUnreadable):
                    self.config()
                env = {"REPO": "o/r", "PR": "1", "AUTHOR": "someone", "HEAD": "0" * 40}
                out = io.StringIO()
                with unittest.mock.patch.dict(os.environ, env), unittest.mock.patch("sdd_config.ROOT", self.root), \
                        unittest.mock.patch("sdd_config.CONFIG_FILE", self.root / "sdd/sdd.toml"), \
                        unittest.mock.patch.object(review_evidence, "fetch_reviews", return_value=[rv("x", "APPROVED")]), \
                        contextlib.redirect_stdout(out):
                    self.assertEqual(review_evidence.main([]), 1)
                self.assertIn("cannot be read, or its [review] has a problem, so neither its approvers nor its exempt "
                              "authors are known", out.getvalue())

    def test_a_wrong_review_value_at_head_fails_the_check(self):   # round 3, coordinator ruling
        import os
        (self.root / "sdd/sdd.toml").write_text(self.full.replace('approvers = ["zintaen", "cyberskill-demo"]',
                                                                  'approvers = "zintaen"', 1), encoding="utf-8")
        self.git("add", "-A"); self.git("commit", "-q", "-m", "approvers as a string")
        with self.assertRaisesRegex(review_evidence.ConfigUnreadable, r"\[review\] has a problem.*review\.approvers must be a list"):
            self.config()
        env = {"REPO": "o/r", "PR": "1", "AUTHOR": "zintaen", "HEAD": "0" * 40}   # an exempt author, approved: still fails
        out = io.StringIO()
        with unittest.mock.patch.dict(os.environ, env), unittest.mock.patch("sdd_config.ROOT", self.root), \
                unittest.mock.patch("sdd_config.CONFIG_FILE", self.root / "sdd/sdd.toml"), \
                unittest.mock.patch.object(review_evidence, "fetch_reviews", return_value=[rv("cyberskill-demo", "APPROVED")]), \
                contextlib.redirect_stdout(out):
            self.assertEqual(review_evidence.main([]), 1)
        self.assertIn("review.approvers must be a list of strings", out.getvalue())
        self.assertIn("review-evidence: failed", out.getvalue())

    def test_a_base_with_sdd_toml_and_no_kit_py_decides_the_lists(self):   # review round 4, M2
        # the adoption step writes the pull request's kit.py and sdd.toml into the checkout when the base has no
        # sdd/kit.py; the base's committed sdd/sdd.toml still decides, so the pull request cannot widen its own lists
        self.assertFalse((self.root / "sdd/kit.py").exists())
        (self.root / "sdd/sdd.toml").write_text(
            with_approvers(self.full, '["someone"]').replace('approval_optional_authors = ["zintaen"]',
                                                             'approval_optional_authors = ["zintaen", "someone"]', 1),
            encoding="utf-8")
        self.assertEqual(self.config(), (["zintaen"], ["zintaen", "cyberskill-demo"]))

    def test_a_blob_git_cannot_read_is_never_taken_for_no_file(self):   # review round 4, L2
        import subprocess
        self.assertIsNone(review_evidence._blob(self.root, "HEAD", "sdd/none.toml"))   # readable, no such path
        with self.assertRaisesRegex(review_evidence.ConfigUnreadable, "git cannot read"):
            review_evidence._blob(self.root, "f" * 40, "sdd/sdd.toml")   # a revision git does not have
        with self.assertRaisesRegex(review_evidence.ConfigUnreadable, "git cannot read"):
            review_evidence._blob(self.root.parent / "no-such-repository", "HEAD", "sdd/sdd.toml")   # git cannot run there
        # the blob named in HEAD's tree is missing from the object store (a partial clone that cannot fetch it)
        oid = self.git("rev-parse", "HEAD:sdd/sdd.toml").strip()
        (self.root / ".git/objects" / oid[:2] / oid[2:]).unlink()
        with self.assertRaisesRegex(review_evidence.ConfigUnreadable, "git cannot read HEAD:sdd/sdd.toml"):
            review_evidence._blob(self.root, "HEAD", "sdd/sdd.toml")
        with self.assertRaises(review_evidence.ConfigUnreadable):   # never the working file in its place
            self.config()
        since, notes = review_evidence.kit_state("HEAD", self.root)
        self.assertIsNone(since); self.assertIn("git cannot read", notes[0])

    def test_with_no_blob_the_adopting_pull_requests_file_is_read(self):
        self.git("rm", "-q", "--cached", "sdd/sdd.toml"); self.git("commit", "-q", "-m", "no config at HEAD")
        self.assertEqual(self.config(), (["zintaen"], ["zintaen", "cyberskill-demo"]))   # the file written out
        (self.root / "sdd/sdd.toml").unlink()
        with self.assertRaisesRegex(review_evidence.ConfigUnreadable, "not found"):   # neither: the check fails
            self.config()


class Approvers(unittest.TestCase):   # DEC-099: only listed approvers count, an empty list counts any non-author
    def test_exempt_authors_compare_without_case(self):   # nit 1 of the review on PR #271
        passed, _ = decide([], "Zintaen", H, ["zintaen"], self.LIST, commits=OWN); self.assertTrue(passed)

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
        passed, _ = decide([], "zintaen", H, ["zintaen"], self.LIST, commits=OWN); self.assertTrue(passed)

    def test_repository_list_is_set_after_the_v08_gate(self):   # DEC-099, DEC-149: REV-SDD-008 section 2 step 2
        # T-MERGE01-07: cyberskill-agent is exempt and is the agent account; cyberskill-demo is no approver (DEC-362)
        self.assertEqual(review_config(), (["zintaen", "cyberskill-agent"], ["zintaen"]))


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

    def run_with_stub(self, runs, refused=(), view_once=(), kinds=None):
        """Run the step under bash -e with a stub gh; runs maps run id -> status, `refused` lists completed runs whose
        re-run the API refuses, `kinds` maps run id -> "required" (default "local"). Returns (exit code, re-run ids)."""
        import tempfile
        with tempfile.TemporaryDirectory() as t:
            return self._run(Path(t), runs, refused, view_once, kinds or {})

    def _run(self, d, runs, refused, view_once, kinds):
        import os, subprocess
        log = d / "reruns"
        listed = " ".join(f"'{i} {kinds.get(i, 'local')}'" for i in runs)   # one "<id> <kind>" line for each run
        (d / "gh").write_text("#!/bin/bash\n"   # the step calls the REST endpoints of each run (review round 12, L3)
            'case "$1 $2" in\n'
            f'  "api --paginate") printf "%s\\n" {listed} ;;\n'
            '  "api -X") id=${4#*/runs/}; case "${id%/rerun}" in ' + " ".join(f'{i}) {"exit 1" if st != "completed" or i in refused else "echo " + i + " >> " + str(log)} ;;' for i, st in runs.items()) + ' esac ;;\n'
            '  "api repos/"*) case "${2##*/}" in ' + " ".join(  # view_once: the status reads once, then the API fails
                (f'{i}) if [ -e {d}/viewed-{i} ]; then exit 1; fi; touch {d}/viewed-{i}; echo {st} ;;' if i in view_once
                 else f'{i}) echo {st} ;;') for i, st in runs.items()) + ' esac ;;\n'
            "  *) exit 2 ;;\n"
            "esac\n")
        (d / "gh").chmod(0o700)
        (d / "sleep").write_text("#!/bin/bash\n"); (d / "sleep").chmod(0o700)
        r = subprocess.run(["bash", "-e", "-c", self.rerun_script()], capture_output=True, text=True,
                           env={**os.environ, "PATH": f"{d}:{os.environ['PATH']}", "HEAD": "h" * 40})
        return r.returncode, (log.read_text().split() if log.exists() else [])

    def test_every_run_of_the_head_is_re_run(self):
        self.assertEqual(self.run_with_stub({"11": "completed", "10": "completed"}), (0, ["11", "10"]))

    def test_local_and_required_runs_are_re_run(self):   # T-MERGE01-15: the required workflow's runs have the same name
        self.assertEqual(self.run_with_stub({"21": "completed", "20": "completed"}, kinds={"21": "required"}), (0, ["21", "20"]))

    def test_the_lookup_selects_runs_named_review_evidence_by_name(self):   # T-MERGE01-15: by name, not by --workflow
        import json, shutil, subprocess
        if not shutil.which("jq"): self.skipTest("jq is not installed")
        script = self.rerun_script()
        self.assertNotIn("--workflow", script)
        self.assertIn("head_sha=$HEAD&event=pull_request", script)
        jq = re.search(r"--jq '([^']+)'", script)[1]
        runs = {"workflow_runs": [
            {"id": 1, "name": "review evidence", "workflow_url": "https://api.github.com/repos/o/r/actions/workflows/9"},
            {"id": 2, "name": "review evidence", "workflow_url": "https://api.github.com/repos/o/r/actions/required_workflows/5"},
            {"id": 3, "name": "review evidence (re-evaluate)", "workflow_url": "https://api.github.com/repos/o/r/actions/workflows/10"},
            {"id": 4, "name": "sdd gate", "workflow_url": "https://api.github.com/repos/o/r/actions/required_workflows/6"}]}
        out = subprocess.run(["jq", "-r", jq], input=json.dumps(runs), capture_output=True, text=True, check=True).stdout
        self.assertEqual(out.splitlines(), ["1 local", "2 required"])

    def test_a_run_still_going_does_not_stop_the_others(self):
        self.assertEqual(self.run_with_stub({"12": "completed", "11": "in_progress", "10": "completed"}), (0, ["12", "10"]))

    def test_a_refused_re_run_of_a_completed_run_fails_the_job(self):   # review 6075850186: not "still running"
        code, done = self.run_with_stub({"12": "completed", "11": "completed"}, refused=("12",))
        self.assertNotEqual(code, 0)

    def test_an_unreadable_status_after_a_refused_re_run_fails_the_job(self):   # review 6078274992, R4-1-R
        code, _ = self.run_with_stub({"12": "completed", "11": "completed"}, refused=("12",), view_once=("12",))
        self.assertNotEqual(code, 0)

    def test_a_failure_does_not_stop_the_other_runs(self):   # T-MERGE01-15 review round 12, L3: the job fails at the end
        self.assertEqual(self.run_with_stub({"12": "completed", "11": "completed"}, refused=("12",)), (1, ["11"]))
        self.assertEqual(self.run_with_stub({"12": "completed", "11": "completed"}, view_once=("12",), refused=("12",)), (1, ["11"]))

    def test_an_unreadable_status_before_the_re_run_fails_the_job(self):   # T-MERGE01-15 review round 12, H1: fail closed
        code, done = self.run_with_stub({"12": "gone", "11": "completed"}, view_once=("12",))
        self.assertEqual(done, ["11"])
        self.assertNotEqual(code, 0)

    def test_the_step_uses_the_rest_endpoints_of_the_run(self):   # T-MERGE01-15 review round 12, H1 and L3
        script = self.rerun_script()
        self.assertNotIn("gh run ", script)
        self.assertIn('gh api "repos/$GH_REPO/actions/runs/$id" --jq .status', script)
        self.assertIn('gh api -X POST "repos/$GH_REPO/actions/runs/$id/rerun"', script)

    def test_no_concurrency_group_cancels_a_re_run(self):
        for p in (".github/workflows/review-evidence.yml", "sdd/tools/templates/review-evidence-installed.yml"):
            text = (self.ROOT / p).read_text(encoding="utf-8")
            self.assertFalse(any(l.lstrip().startswith("concurrency:") for l in text.splitlines()), p)   # job level too
            self.assertIn("edited]", text)


IDENTITY = ["-c", "user.name=kit-test", "-c", "user.email=kit@test.invalid", "-c", "commit.gpgsign=false"]
OFF = "off = true\n"   # appended to the fixture's configuration, which ends with its [kit] table
# what git before 2.38 gives for `git merge-tree --write-tree <tip> <head>` (git 2.37.0, review round 11, M1)
OLD_GIT = (128, "", "fatal: unknown rev --write-tree\n")


class KitOff(unittest.TestCase):
    """While the base branch sets [kit] off = true, review-evidence and status.py --check say "kit off since <commit>"
    and pass; review-evidence still applies the review rule, no author exempt, to a change of sdd/sdd.toml other than
    the off setting alone and to a change of sdd/kit.py or one of the three workflow files (proposal 35)."""

    def setUp(self):
        import tempfile, shutil
        self.tmp = Path(tempfile.mkdtemp(prefix="sdd-kitoff-rev-"))
        self.addCleanup(shutil.rmtree, self.tmp, True)
        self.root = self.tmp / "p"
        (self.root / "sdd").mkdir(parents=True)
        base = with_exempt(with_approvers(REPO_TOML.read_text(encoding="utf-8"), '["zintaen", "cyberskill-demo"]'), '["zintaen"]')
        # one name of the working branch: this fixture's own branch "main" is the pull requests' base, not an alias
        # (implementation.branch_aliases of the repository, DEC-453 step 2)
        base = re.sub(r"(?m)^branch_aliases\s*=.*\n", "", base)
        self.base_toml = base + '\n[kit]\npackage = ""\n'   # no pin, as in the kit's repository
        self.git("init", "-q", "-b", "main")
        self.write("sdd/sdd.toml", self.base_toml)
        self.write("sdd/kit.py", "# installer\n")
        for wf in ("sdd-gate.yml", "review-evidence.yml", "review-evidence-rerun.yml", "kit-update.yml"):
            self.write(f".github/workflows/{wf}", f"name: {wf}\n")
        self.write("README.md", "readme\n")
        self.commit("base")

    def git(self, *args):
        import subprocess
        return subprocess.run(["git", *IDENTITY, *args], cwd=self.root, capture_output=True, text=True, check=True).stdout.strip()

    def write(self, rel, text):
        (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
        (self.root / rel).write_text(text, encoding="utf-8")

    def commit(self, msg):
        self.git("add", "-A"); self.git("commit", "-q", "-m", msg)
        return self.git("rev-parse", "HEAD")

    def turn_off(self):   # a pull request merged into main: the merge commit turned the kit off
        self.git("checkout", "-q", "-b", "turn-off")
        self.write("sdd/sdd.toml", self.base_toml + OFF); self.commit("kit: off")
        self.git("checkout", "-q", "main")
        self.git("merge", "-q", "--no-ff", "-m", "merge turn-off", "turn-off")
        return self.git("rev-parse", "HEAD")

    def branch(self, name, edits):   # a pull request's head: edits {path: text or None (delete)}
        self.git("checkout", "-q", "-b", name, "main")
        for rel, text in edits.items():
            if text is None: (self.root / rel).unlink()
            else: self.write(rel, text)
        head = self.commit(name)
        self.git("checkout", "-q", "main")
        return head

    def state(self, ref="main"):
        with contextlib.redirect_stdout(io.StringIO()):
            return review_evidence.kit_state(ref, self.root)

    def test_state_is_read_from_the_base_and_names_the_merge(self):
        self.assertEqual(self.state(), (None, []))
        merge = self.turn_off()
        self.assertEqual(self.state(), (merge, []))
        # the pull request that turns it on again is judged with the base's state (REQ-KITOFF-04)
        head = self.branch("turn-on", {"sdd/sdd.toml": self.base_toml})
        self.assertEqual(self.state("main"), (merge, []))
        self.assertEqual(self.state(head), (None, []))
        import subprocess, os
        r = subprocess.run([sys.executable, "-B", str(Path(review_evidence.__file__)), "--kit-state", "--ref", "main"],
                           env={**os.environ, "SDD_ROOT": str(self.root)}, capture_output=True, text=True)
        self.assertEqual((r.returncode, r.stdout.strip()), (0, f"off since {merge}"), r.stderr)

    def test_any_doubt_is_on(self):
        self.write("sdd/sdd.toml", self.base_toml + "off = false\n"); self.commit("off = false")
        self.assertEqual(self.state()[0], None)   # a refused value was never set
        self.write("sdd/sdd.toml", self.base_toml.replace('constitution_id = "CONST-SDD-001"', 'constitution_id = "x"') + OFF)
        self.commit("off with a configuration problem")
        since, notes = self.state()
        self.assertIsNone(since); self.assertIn("has a problem", notes[0])
        self.write("sdd/sdd.toml", self.base_toml + OFF); self.commit("off")
        self.assertIsNotNone(self.state()[0])
        for bad in ("--output=x", "", "no-such-ref"):   # never an option, never an unreadable revision
            self.assertIsNone(self.state(bad)[0], bad)
        shallow = self.tmp / "shallow"   # a shallow clone hides the commit that set it: on
        import subprocess
        subprocess.run(["git", "clone", "-q", "--depth=1", self.root.as_uri(), str(shallow)], check=True, capture_output=True)
        since, notes = review_evidence.kit_state("HEAD", shallow)
        self.assertIsNone(since); self.assertIn("shallow", notes[0])
        with unittest.mock.patch.dict(sys.modules, {"kit": None}):   # kit.py not beside the tool (a vendored copy)
            since, notes = self.state()
        self.assertIsNone(since); self.assertIn("was not found", notes[0])

    def test_guarded_changes(self):
        self.turn_off()
        cases = {
            "readme": ({"README.md": "x\n"}, []),
            "only off removed": ({"sdd/sdd.toml": self.base_toml}, []),
            "comment only": ({"sdd/sdd.toml": self.base_toml.replace("[review]", "[review]\n# note", 1) + OFF}, ["sdd/sdd.toml"]),
            "review value": ({"sdd/sdd.toml": with_approvers(self.base_toml, '["zintaen", "someone"]') + OFF}, ["sdd/sdd.toml"]),
            "enforcement value": ({"sdd/sdd.toml": self.base_toml.replace("live_session_hours = 6", "live_session_hours = 9", 1) + OFF}, ["sdd/sdd.toml"]),
            "roles value": ({"sdd/sdd.toml": self.base_toml.replace('approver = "Stephen Cheng"', 'approver = "Someone Else"', 1) + OFF}, ["sdd/sdd.toml"]),
            "pin key": ({"sdd/sdd.toml": self.base_toml.replace('package = ""', 'package = "ghcr.io/o/sdd-kit"', 1) + OFF}, ["sdd/sdd.toml"]),
            "off and a key": ({"sdd/sdd.toml": with_approvers(self.base_toml, '["zintaen", "someone"]')}, ["sdd/sdd.toml"]),
            "installer": ({"sdd/kit.py": "# changed\n"}, ["sdd/kit.py"]),
            "gate": ({".github/workflows/sdd-gate.yml": "x\n"}, [".github/workflows/sdd-gate.yml"]),
            "review workflow deleted": ({".github/workflows/review-evidence.yml": None}, [".github/workflows/review-evidence.yml"]),
            "update workflow": ({".github/workflows/kit-update.yml": "x\n"}, [".github/workflows/kit-update.yml"]),
            # every workflow file, not only the four the kit writes (kit-off-workflow-gap, T-MERGE01-03)
            "rerun workflow": ({".github/workflows/review-evidence-rerun.yml": "x\n"}, [".github/workflows/review-evidence-rerun.yml"]),
            "new workflow": ({".github/workflows/extra.yaml": "x\n"}, [".github/workflows/extra.yaml"]),
            "nested workflow file": ({".github/workflows/sub/x.yml": "x\n"}, [".github/workflows/sub/x.yml"]),
            "other .github file": ({".github/dependabot.yml": "x\n"}, []),   # not a workflow: the review rule while on
        }
        for name, (edits, want) in cases.items():
            with self.subTest(name):
                head = self.branch(name.replace(" ", "-"), edits)
                self.assertEqual(review_evidence.guarded_changes("main", head, self.root), want)
        self.assertIsNone(review_evidence.guarded_changes("main", "f" * 40, self.root))   # an unknown head: cannot tell
        # deleting sdd/sdd.toml is refused, approved or not: the next run would find no file (review round 5, L2)
        head = self.branch("deleted-config", {"sdd/sdd.toml": None})
        with self.assertRaisesRegex(review_evidence.ReviewRefused, "this pull request deletes sdd/sdd.toml"):
            review_evidence.guarded_changes("main", head, self.root)
        self.assertEqual(review_evidence.review_refusal(self.base_toml + OFF, None), "this pull request deletes sdd/sdd.toml")
        self.assertIsNone(review_evidence.review_refusal(None, None))
        self.assertIsNone(review_evidence.review_refusal(with_approvers(self.base_toml, '"zintaen"'), None))   # base refused
        self.assertIsNone(review_evidence.guarded_changes("main", "--output=x", self.root))

    def test_only_off_changed(self):
        import os
        base = '[project]\nname = "x"\n\n[kit]\npackage = ""\n'
        for force in ("0", "1"):
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                only = review_evidence.only_off_changed
                self.assertTrue(only(base + "off = true\n", base))
                self.assertTrue(only(base, base + "off = true   # off\n"))
                self.assertFalse(only(base + "off = true\n", base.replace('"x"', '"y"')))
                self.assertFalse(only(base, base + "# a comment\n"))
                # audit KO-4: a revert of the turn-off gives back a file with no final newline
                for end in ("\n", "\r\n"):
                    lf = base.replace("\n", end); bare = lf[:-len(end)]
                    self.assertTrue(only(lf + "off = true" + end, bare)); self.assertTrue(only(bare, lf + "off = true" + end))
                    self.assertFalse(only(lf, bare)); self.assertFalse(only(bare, lf))   # the off setting does not change
                    self.assertFalse(only(lf + "off = true" + end, bare[:-1]))
                    self.assertFalse(only(lf + "off = true" + end, lf + end + end))
                self.assertFalse(only(base, None))
                self.assertFalse(only(base, base + "off = [\n"))   # unreadable
                # [project] off is no [kit] setting
                self.assertFalse(only(base, base.replace('name = "x"\n', 'name = "x"\noff = true\n')))
        # review round 1, H1: a change of the off line to any other value or form is a change of the configuration
        on = base + "off = true\n"
        for force in ("0", "1"):
            for value in ("false", '"no"', '"true"', "1", "[]", "{ a = 1 }", "true\noff = true"):
                with self.subTest(force=force, value=value), \
                        unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                    self.assertFalse(review_evidence.only_off_changed(on, base + f"off = {value}\n"))
                    self.assertFalse(review_evidence.only_off_changed(base + f"off = {value}\n", base))
            with self.subTest(force=force, form="quoted"), \
                    unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                self.assertFalse(review_evidence.only_off_changed(on, base + '"off" = true\n'))
        # a line that only looks like the setting, inside a multi-line string of another table, is a change
        a = '[kit]\npackage = ""\n[docs]\nnote = """\n[kit]\noff = 1\n"""\n'
        self.assertFalse(review_evidence.only_off_changed(a, a.replace("off = 1\n", "")))

    def criss_cross(self):
        """A criss-cross history in which the pull request rolls sdd/kit.py back without showing it against one of its
        two merge bases: main changes the installer (X); side, from before X, merges X but keeps the old installer
        (S1); main merges side's earlier commit (M1). Merging S1 into M1 lands the old installer."""
        self.git("checkout", "-q", "-b", "side")
        self.write("README.md", "side\n"); y = self.commit("Y")
        self.git("checkout", "-q", "main")
        self.write("sdd/kit.py", "# installer v2\n"); x = self.commit("X")
        self.git("checkout", "-q", "side")
        self.git("merge", "-q", "--no-ff", "--no-commit", x)
        self.write("sdd/kit.py", "# installer\n")   # the old installer, kept in the merge
        s1 = self.commit("S1: merge X, keep the old installer")
        self.git("checkout", "-q", "main")
        self.git("merge", "-q", "--no-ff", "-m", "M1", y)
        return s1

    def test_a_criss_cross_merge_cannot_hide_a_guarded_change(self):   # review round 1, H2
        head = self.criss_cross()
        self.assertEqual(len(self.git("merge-base", "--all", "main", head).split()), 2)
        self.assertEqual(review_evidence.guarded_changes("main", head, self.root), ["sdd/kit.py"])
        real = review_evidence._git_rc   # a git without merge-tree --write-tree: every merge base is asked
        def old_git(root, *args):
            return OLD_GIT if args[:2] == ("merge-tree", "--write-tree") else real(root, *args)
        with unittest.mock.patch.object(review_evidence, "_git_rc", old_git):
            self.assertEqual(review_evidence.guarded_changes("main", head, self.root), ["sdd/kit.py"])
            self.assertEqual(review_evidence.guarded_changes("main", self.branch("plain", {"README.md": "y\n"}), self.root), [])

    def test_a_conflict_means_the_rule_applies(self):
        a = self.branch("one", {"README.md": "one\n"})
        self.write("README.md", "main\n"); self.commit("main moves")
        self.assertIsNone(review_evidence.guarded_changes("main", a, self.root))

    def test_only_an_unknown_rev_write_tree_takes_the_fallback(self):   # review round 10, L2; round 11, M1
        # git before 2.38 reads --write-tree as a revision and exits 128 with `unknown rev --write-tree`; any other
        # failure (a 128 with another message, such as a failed lazy fetch, a 129, a 2) is no old git: it cannot
        # tell, so the rule applies and the refusals are not judged
        head = self.branch("installer", {"sdd/kit.py": "# installer v2\n"})
        real = review_evidence._git_rc
        cases = ((OLD_GIT, ["sdd/kit.py"]),
                 ((128, "", "  fatal: unknown rev --write-tree  \n\n"), ["sdd/kit.py"]),
                 ((128, "", "warning: ignoring broken ref refs/x\nfatal: unknown rev --write-tree\n"), ["sdd/kit.py"]),
                 # kitoff-r12-l1: the old-git line first and another failure after it is no old git
                 ((128, "", "fatal: unknown rev --write-tree\nfatal: could not fetch 0123abcd from promisor remote\n"), None),
                 ((128, "", "fatal: unknown rev --write-tree-x\n"), None),
                 ((128, "", "fatal: could not fetch 0123abcd from promisor remote\n"), None),
                 ((128, "", ""), None),
                 ((129, "", "usage: git merge-tree [--write-tree] [<options>] <branch1> <branch2>\n"), None),
                 ((129, "", "fatal: unknown rev --write-tree\n"), None),
                 ((2, "", ""), None))
        for result, expected in cases:
            failing = lambda root, *a, r=result: r if a[:2] == ("merge-tree", "--write-tree") else real(root, *a)
            with self.subTest(result=result), unittest.mock.patch.object(review_evidence, "_git_rc", failing):
                self.assertEqual(review_evidence.guarded_changes("main", head, self.root), expected)

    def test_kit_py_and_kit_state_differ_only_toward_writing_nothing(self):   # review round 1, M1
        # kit.py stands alone (the update job has nothing else) and judges only [kit]; kit_state loads the whole
        # configuration. Same history, both deciders: they agree except where the rest of the file has a problem,
        # where kit.py reads off (the update job writes nothing) and kit_state reads on (the checks run in full).
        import kit
        merge = self.turn_off()
        self.assertEqual((kit.state(self.root, self.root / "sdd/sdd.toml", "main"), self.state()[0]),
                         (f"off since {merge}", merge))
        broken = self.base_toml.replace('constitution_id = "CONST-SDD-001"', 'constitution_id = "x"') + OFF
        self.write("sdd/sdd.toml", broken); self.commit("a problem outside [kit]")
        self.assertEqual(kit.state(self.root, self.root / "sdd/sdd.toml", "main"), f"off since {merge}")
        self.assertIsNone(self.state()[0])
        for text in (self.base_toml + "off = false\n", self.base_toml + '"off" = true\n', self.base_toml):
            with self.subTest(text=text[-16:]):
                self.write("sdd/sdd.toml", text); self.commit("kit")
                try:
                    theirs = kit.state(self.root, self.root / "sdd/sdd.toml", "main")
                except kit.KitError:
                    theirs = "on"
                self.assertEqual((theirs, self.state()[0]), ("on", None))

    def test_judge_while_off(self):
        since = "c" * 40
        approve = [rv("cyberskill-demo", "APPROVED")]
        LIST = ["zintaen", "cyberskill-demo"]
        def no_reviews(): raise AssertionError("reviews asked while nothing guarded changed")
        passed, lines = review_evidence.judge(since, "someone", H, ["zintaen"], LIST, no_reviews, lambda: [])
        self.assertTrue(passed); self.assertIn(f"kit off since {since}", lines[-1])
        for author in ("zintaen", "someone"):   # an exempt and a non-exempt author
            for guarded in (lambda: ["sdd/sdd.toml"], lambda: None):
                with self.subTest(author=author, guarded=guarded()):
                    passed, lines = review_evidence.judge(since, author, H, ["zintaen"], LIST, lambda: [], guarded)
                    self.assertFalse(passed); self.assertIn("no author exempt", lines[0]); self.assertIn(f"kit off since {since}", lines[0])
                    passed, _ = review_evidence.judge(since, author, H, ["zintaen"], LIST, lambda: approve, guarded)
                    self.assertTrue(passed)
        # a change of any workflow file while off needs the approval, for every author (T-MERGE01-03)
        self.turn_off()
        head = self.branch("any-workflow", {".github/workflows/extra.yml": "x\n"})
        for author in ("zintaen", "someone", "cyberskill-agent"):
            with self.subTest(author=author, change="a workflow"):
                args = (since, author, head, ["zintaen", "cyberskill-agent"], LIST)
                guarded = lambda: review_evidence.guarded_changes("main", head, self.root)
                passed, lines = review_evidence.judge(*args, lambda: [], guarded, "cyberskill-agent", lambda: [])
                self.assertFalse(passed); self.assertIn("changes .github/workflows/extra.yml", lines[0])
                approve_head = [rv("cyberskill-demo", "APPROVED", commit=head)]
                self.assertTrue(review_evidence.judge(*args, lambda: approve_head, guarded, "cyberskill-agent", lambda: [])[0])
        # on: the rule as it stands, exemptions included
        self.assertTrue(review_evidence.judge(None, "zintaen", H, ["zintaen"], LIST, lambda: [], lambda: [], commits=OWN)[0])
        self.assertFalse(review_evidence.judge(None, "someone", H, ["zintaen"], LIST, lambda: [], lambda: [])[0])

    def test_a_pin_or_off_setting_kit_py_refuses_fails_whatever_the_approvals(self):   # review round 2, M1
        # on a base that installs the kit, merging an sdd/sdd.toml kit.py refuses would stop every later run of both
        # checks at `kit.py install`, the repairing pull request's included: no approval lets it through
        import json, os
        pin = json.loads((Path(review_evidence.__file__).parent / "fixtures/kit-off/project.json").read_text())["pin"]
        self.base_toml = REPO_TOML.read_text(encoding="utf-8") + "\n[kit]\n" + "".join(f'{k} = "{v}"\n' for k, v in pin.items())
        self.write("sdd/sdd.toml", self.base_toml); self.commit("pin")
        since = self.turn_off()
        off = self.base_toml + OFF
        refused = {"off = false": off.replace(OFF, "off = false\n"), "quoted off": off.replace(OFF, '"off" = true\n'),
                   "two off lines": off + OFF, "broken pin": off.replace(pin["sha256"], "xyz"),
                   "pin key removed": off.replace(f'version = "{pin["version"]}"\n', ""),
                   "unknown key": off + 'mirror = "x"\n', "deleted": None}
        allowed = {"turn on": (self.base_toml, []), "readme": (None, []),
                   "review value": (with_approvers(self.base_toml, '["zintaen", "someone"]') + OFF, ["sdd/sdd.toml"]),
                   "new pin": (off.replace(f'version = "{pin["version"]}"', 'version = "1.2.4"'), ["sdd/sdd.toml"])}
        heads = {name: self.branch("refused-" + name.replace(" ", "-").replace('"', ""), {"sdd/sdd.toml": text})
                 for name, text in refused.items()}
        heads.update({name: self.branch("allowed-" + name.replace(" ", "-"),
                                        {"README.md": "x\n"} if text is None else {"sdd/sdd.toml": text})
                      for name, (text, _) in allowed.items()})
        approve = [rv("cyberskill-demo", "APPROVED")]
        for force in ("0", "1"):
            with unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                for name in refused:
                    with self.subTest(force=force, case=name):
                        guarded = lambda: review_evidence.guarded_changes("main", heads[name], self.root)
                        with self.assertRaises(review_evidence.ConfigRefused):
                            guarded()
                        for author in ("zintaen", "someone"):
                            passed, lines = review_evidence.judge(since, author, H, ["zintaen"], [], lambda: approve, guarded)
                            self.assertFalse(passed)
                            self.assertIn("kit.py refuses sdd/sdd.toml", lines[0])
                            self.assertIn("would stop at `kit.py install`", lines[-1])
                            self.assertNotIn(str(self.tmp), "\n".join(lines))   # sdd/sdd.toml, not a temporary file
                for name, (_, want) in allowed.items():
                    with self.subTest(force=force, case=name):
                        self.assertEqual(review_evidence.guarded_changes("main", heads[name], self.root), want)
        # a base with no pin kit.py accepts (the kit's own repository installs nothing): judged as before
        self.assertIsNone(review_evidence.pin_refusal('[kit]\npackage = ""\n', '[kit]\npackage = ""\noff = false\n'))
        self.assertIsNone(review_evidence.pin_refusal(None, "x"))

    def test_a_review_value_review_config_refuses_fails_whatever_the_approvals(self):   # review round 4, M1
        # after such a merge every run of review-evidence fails on the base's [review], the repairing pull request's
        # included: refused here as kit.py's refusals are, whatever the approvals
        import os
        since = self.turn_off()
        off = self.base_toml + OFF
        full = '["zintaen", "cyberskill-demo"]'
        refused = {"approvers a string": (with_approvers(off, '"zintaen"'), "review.approvers must be a list of strings"),
                   "the only approver not exempt": (with_approvers(off, '["someone"]'), "can never be approved"),
                   "unknown key": (off.replace("\n[review]\n", "\n[review]\nsurplus = 1\n", 1), "unknown key review.surplus"),
                   "approvers missing": (re.sub(r"(?m)^approvers = .*\n", "", off), "missing review.approvers"),
                   "turned on too": (with_approvers(self.base_toml, '"zintaen"'), "review.approvers must be a list")}
        heads = {name: self.branch("review-" + name.replace(" ", "-"), {"sdd/sdd.toml": text})
                 for name, (text, _) in refused.items()}
        self.assertIn(f"approvers = {full}", off)
        approve = [rv("cyberskill-demo", "APPROVED"), rv("zintaen", "APPROVED")]
        for force in ("0", "1"):
            with unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                for name, (_, problem) in refused.items():
                    with self.subTest(force=force, case=name):
                        guarded = lambda: review_evidence.guarded_changes("main", heads[name], self.root)
                        with self.assertRaisesRegex(review_evidence.ReviewRefused, r"\[review\] has a problem.*" + re.escape(problem)):
                            guarded()
                        for author in ("zintaen", "someone"):
                            passed, lines = review_evidence.judge(since, author, H, ["zintaen"], ["zintaen", "cyberskill-demo"],
                                                                  lambda: approve, guarded)
                            self.assertFalse(passed)
                            self.assertIn("review-evidence refuses sdd/sdd.toml", lines[0]); self.assertIn(problem, lines[0])
                            self.assertIn("every run of review-evidence", lines[-1])
                            self.assertNotIn(str(self.tmp), "\n".join(lines))
        # a base whose own [review] is refused is not judged here: review_config fails that run before anything else
        self.assertIsNone(review_evidence.review_refusal(with_approvers(off, '"zintaen"'), with_approvers(off, '"x"')))
        self.assertIsNone(review_evidence.review_refusal(None, with_approvers(off, '"zintaen"')))   # adoption: no base
        # valid TOML the subset reader cannot read: without tomllib it is refused, approved or not, since review_config
        # on that interpreter could not read it as the base on the next run (review round 4, ruling on M1: fail closed)
        literal = off.replace('name = "CyberOS"', "name = 'CyberOS'", 1)   # a literal string: valid TOML, not the subset
        self.assertNotEqual(literal, off)
        head = self.branch("literal-string", {"sdd/sdd.toml": literal})
        guarded = lambda: review_evidence.guarded_changes("main", head, self.root)
        with unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": "1"}):
            self.assertIn("outside the TOML subset read without tomllib", review_evidence.review_refusal(off, literal))
            with self.assertRaisesRegex(review_evidence.ReviewRefused, "outside the TOML subset"):
                guarded()
            for author in ("zintaen", "someone"):
                passed, lines = review_evidence.judge(since, author, H, ["zintaen"], ["zintaen", "cyberskill-demo"],
                                                      lambda: approve, guarded)
                self.assertFalse(passed); self.assertIn("review-evidence refuses sdd/sdd.toml", lines[0])
        if importlib.util.find_spec("tomllib"):   # with tomllib the same file reads, and only needs the approval
            with unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": "0"}):
                self.assertIsNone(review_evidence.review_refusal(off, literal))
                self.assertEqual(guarded(), ["sdd/sdd.toml"])

    def test_a_config_object_git_cannot_fetch_fails_and_asks_for_a_re_run(self):   # review round 5, M1
        # the workflow's checkout is a blob:none partial clone: when the lazy fetch of the pull request's sdd/sdd.toml
        # fails, neither refusal can be judged, so the check fails whatever the approvals and asks for a re-run
        import os, shutil, subprocess
        since = self.turn_off()
        head = self.branch("breaks-review", {"sdd/sdd.toml": with_approvers(self.base_toml, '"zintaen"') + OFF})
        self.git("config", "uploadpack.allowFilter", "true"); self.git("config", "uploadpack.allowAnySHA1InWant", "true")
        clone = self.tmp / "clone"
        subprocess.run(["git", *IDENTITY, "clone", "-q", "--filter=blob:none", "--no-checkout", "file://" + str(self.root),
                        str(clone)], check=True, capture_output=True)
        run = lambda *a: subprocess.run(["git", *IDENTITY, "-C", str(clone), *a], check=True, capture_output=True)
        run("sparse-checkout", "set", "--no-cone", "/sdd/kit.py", "/sdd/sdd.toml"); run("checkout", "-q", "main")
        run("fetch", "--no-tags", "-q", "origin", head)
        gone = self.tmp / "gone"
        shutil.move(str(self.root), str(gone))   # the lazy fetch now fails
        try:
            guarded = lambda: review_evidence.guarded_changes("HEAD", head, clone)
            with self.assertRaisesRegex(review_evidence.ConfigUnfetched,
                                        r"cannot read sdd/sdd\.toml to judge this pull request: .*; re-run"):
                guarded()
            approve = [rv("cyberskill-demo", "APPROVED", commit=head), rv("zintaen", "APPROVED", commit=head)]
            for author in ("zintaen", "someone"):
                passed, lines = review_evidence.judge(since, author, head, ["zintaen"], ["zintaen", "cyberskill-demo"],
                                                      lambda: approve, guarded)
                self.assertFalse(passed)
                self.assertIn("cannot read sdd/sdd.toml to judge this pull request", lines[0])
                self.assertIn("re-run this check", lines[-1])
            # a revision git cannot read is still "cannot tell" (the rule applies), not this failure
            self.assertIsNone(review_evidence.guarded_changes("HEAD", "f" * 40, clone))
        finally:
            shutil.move(str(gone), str(self.root))
        with self.assertRaises(review_evidence.ReviewRefused):   # fetched once origin is back: judged, and refused
            review_evidence.guarded_changes("HEAD", head, clone)

    def test_without_merge_tree_the_base_tip_decides_the_refusals(self):   # review round 5, L1
        # git before 2.38: the changed paths come from each merge base, but the refusals compare with the base tip's
        # file, the one the next run reads, never with a merge base's
        broken = with_approvers(self.base_toml, '"zintaen"') + OFF
        self.write("sdd/sdd.toml", broken); self.commit("broken at the merge base")
        head = self.branch("adds-surplus", {"sdd/sdd.toml": broken.replace("\n[review]\n", "\n[review]\nsurplus = 1\n", 1)})
        self.write("sdd/sdd.toml", self.base_toml + OFF); self.commit("base repaired")
        real = review_evidence._git_rc
        fallback = lambda root, *a: OLD_GIT if a[:2] == ("merge-tree", "--write-tree") else real(root, *a)
        for name, patch in (("merge-tree", real), ("fallback", fallback)):
            with self.subTest(name), unittest.mock.patch.object(review_evidence, "_git_rc", patch):
                with self.assertRaisesRegex(review_evidence.ReviewRefused, r"unknown key review\.surplus"):
                    review_evidence.guarded_changes("main", head, self.root)

    def entry_commit(self, parent, entries, remove=()):
        """A commit on `parent` whose tree differs in index entries only, made with a separate index and no checkout (a
        symlink holding a whole file as its target cannot be checked out): entries [(mode, oid, path)]."""
        import os, subprocess
        env = {**os.environ, "GIT_INDEX_FILE": str(self.tmp / "entry-index")}
        g = lambda *a: subprocess.run(["git", *IDENTITY, *a], cwd=self.root, env=env, capture_output=True, text=True,
                                      check=True).stdout.strip()
        g("read-tree", parent)
        for path in remove:
            g("update-index", "--force-remove", path)
        for mode, oid, path in entries:
            g("update-index", "--add", "--cacheinfo", f"{mode},{oid},{path}")
        return g("commit-tree", g("write-tree"), "-p", parent, "-m", "entries")

    def fallbacks(self):
        """(name, _git_rc) for the merge-tree path and for a git without merge-tree --write-tree (before 2.38)."""
        real = review_evidence._git_rc
        return (("merge-tree", real),
                ("fallback", lambda root, *a: OLD_GIT if a[:2] == ("merge-tree", "--write-tree") else real(root, *a)))

    def test_a_symlink_directory_or_submodule_at_sdd_toml_is_refused(self):   # review round 6, H1 and L1
        # a symlink holding the file's exact bytes as its target, a directory, or a submodule at sdd/sdd.toml: refused
        # whatever the approvals, read from the tree entry before any blob, so a directory or a submodule is never
        # "cannot read, re-run"
        since = self.turn_off()
        blob = self.git("rev-parse", "main:sdd/sdd.toml")
        cases = {"symlink, the same bytes": ([("120000", blob, "sdd/sdd.toml")], (), "mode 120000 blob"),
                 "directory": ([("100644", blob, "sdd/sdd.toml/x")], ("sdd/sdd.toml",), "mode 040000 tree"),
                 "submodule": ([("160000", "1" * 40, "sdd/sdd.toml")], (), "mode 160000 commit")}
        approve = [rv("cyberskill-demo", "APPROVED"), rv("zintaen", "APPROVED")]
        for name, (entries, remove, kind) in cases.items():
            head = self.entry_commit("main", entries, remove)
            for path, patch in self.fallbacks():
                with self.subTest(name, path=path), unittest.mock.patch.object(review_evidence, "_git_rc", patch):
                    guarded = lambda: review_evidence.guarded_changes("main", head, self.root)
                    with self.assertRaisesRegex(review_evidence.NotRegular,
                                                "sdd/sdd.toml is not a regular file \\(" + re.escape(kind)):
                        guarded()
                    for author in ("zintaen", "someone"):
                        passed, lines = review_evidence.judge(since, author, head, ["zintaen"], ["zintaen", "cyberskill-demo"],
                                                              lambda: approve, guarded)
                        self.assertFalse(passed)
                        self.assertIn("sdd/sdd.toml is not a regular file", lines[0])
                        self.assertIn("make it a regular file", lines[-1])
                        self.assertNotIn("re-run", "\n".join(lines))

    def test_a_tree_entry_git_cannot_list_fails_and_asks_for_a_re_run(self):   # review round 7, L1
        # `git ls-tree` fails (an error or a timeout) on revisions git reads: it is "cannot read, re-run" whatever the
        # approvals, never "git cannot tell", which an approval passes, so a symlink cannot slip through that way
        since = self.turn_off()
        blob = self.git("rev-parse", "main:sdd/sdd.toml")
        heads = {"symlink": self.entry_commit("main", [("120000", blob, "sdd/sdd.toml")]),
                 "regular file": self.branch("adds-a-comment", {"sdd/sdd.toml": self.base_toml + OFF + "# note\n"})}
        real = review_evidence._git_bytes
        no_ls_tree = lambda root, *a: None if a[:1] == ("ls-tree",) else real(root, *a)
        approve = [rv("cyberskill-demo", "APPROVED"), rv("zintaen", "APPROVED")]
        for name, head in heads.items():
            for path, patch in self.fallbacks():
                with self.subTest(name, path=path), unittest.mock.patch.object(review_evidence, "_git_rc", patch), \
                        unittest.mock.patch.object(review_evidence, "_git_bytes", no_ls_tree):
                    guarded = lambda: review_evidence.guarded_changes("main", head, self.root)
                    with self.assertRaisesRegex(review_evidence.ConfigUnfetched,
                                                r"cannot read sdd/sdd\.toml to judge this pull request: "
                                                r"git cannot list sdd/sdd\.toml in .*; re-run"):
                        guarded()
                    for author in ("zintaen", "someone"):
                        passed, lines = review_evidence.judge(since, author, head, ["zintaen"], ["zintaen", "cyberskill-demo"],
                                                              lambda: approve, guarded)
                        self.assertFalse(passed)
                        self.assertIn("re-run this check", lines[-1])
                        self.assertNotIn("git cannot tell", "\n".join(lines))
            with self.subTest(name, unpatched=True):   # git lists it again: judged as usual
                if name == "symlink":
                    with self.assertRaises(review_evidence.NotRegular):
                        review_evidence.guarded_changes("main", head, self.root)
                else:
                    self.assertEqual(review_evidence.guarded_changes("main", head, self.root), ["sdd/sdd.toml"])
        with unittest.mock.patch.object(review_evidence, "_git_bytes", no_ls_tree):   # a revision git cannot read
            self.assertIsNone(review_evidence.guarded_changes("main", "f" * 40, self.root))
            # _entry itself (guarded_changes stops before it on such a revision): ConfigUnreadable, never the
            # BlobUnreadable that asks for a re-run (review round 8, L2)
            with self.assertRaises(review_evidence.ConfigUnreadable) as caught:
                review_evidence._entry(self.root, "f" * 40, "sdd/sdd.toml")
            self.assertNotIsInstance(caught.exception, review_evidence.BlobUnreadable)

    def test_a_mode_change_of_sdd_toml_needs_the_approval(self):   # review round 6, H1
        # the exec bit set, or cleared again, with the same bytes: a change of sdd/sdd.toml other than the off setting
        since = self.turn_off()
        blob = self.git("rev-parse", "main:sdd/sdd.toml")
        exec_on = self.entry_commit("main", [("100755", blob, "sdd/sdd.toml")])
        self.git("merge", "-q", "--ff-only", exec_on)   # a base whose sdd/sdd.toml has the exec bit set
        exec_off = self.entry_commit("main", [("100644", blob, "sdd/sdd.toml")])
        (self.tmp / "on.toml").write_text(self.base_toml, encoding="utf-8")
        on_blob = self.git("hash-object", "-w", str(self.tmp / "on.toml"))
        off_too = self.entry_commit("main", [("100644", on_blob, "sdd/sdd.toml")])   # exec bit cleared, kit turned on
        for path, patch in self.fallbacks():
            with self.subTest(path=path), unittest.mock.patch.object(review_evidence, "_git_rc", patch):
                self.assertEqual(review_evidence.guarded_changes(f"{exec_on}~1", exec_on, self.root), ["sdd/sdd.toml"])
                for head in (exec_off, off_too):
                    self.assertEqual(review_evidence.guarded_changes("main", head, self.root), ["sdd/sdd.toml"])
                    guarded = lambda: review_evidence.guarded_changes("main", head, self.root)
                    self.assertFalse(review_evidence.judge(since, "zintaen", head, ["zintaen"], [], lambda: [], guarded)[0])
                    approve = [rv("cyberskill-demo", "APPROVED", commit=head)]
                    self.assertTrue(review_evidence.judge(since, "zintaen", head, ["zintaen"], [], lambda: approve, guarded)[0])

    def test_bytes_that_are_not_utf8_are_judged_as_install_reads_them(self):   # review round 3, H1 and L3
        # git's output was decoded leniently and written back as UTF-8, while `kit.py install` decodes the committed
        # file strictly: a pull request changing only the off line's comment to an invalid byte passed with no
        # approval, and every later run then stopped at install. The blobs are now judged as bytes.
        import json, os, kit
        pin = json.loads((Path(review_evidence.__file__).parent / "fixtures/kit-off/project.json").read_text())["pin"]
        self.base_toml = REPO_TOML.read_text(encoding="utf-8") + "\n[kit]\n" + "".join(f'{k} = "{v}"\n' for k, v in pin.items())
        self.write("sdd/sdd.toml", self.base_toml); self.commit("pin")
        since = self.turn_off()
        off = (self.base_toml + OFF).encode()
        cases = {"in the off line's comment": off.replace(OFF.encode(), b"off = true # \xff\n"),
                 "in another comment": off + b"# \xff\n",
                 "in the off line's comment, turning on": self.base_toml.encode() + b"# \xff\n"}
        heads = {}
        for name, data in cases.items():
            self.git("checkout", "-q", "-b", "bytes-" + name.replace(" ", "-").replace("'", "").replace(",", ""), "main")
            (self.root / "sdd/sdd.toml").write_bytes(data)
            heads[name] = self.commit(name)
            self.git("checkout", "-q", "main")
        approve = [rv("cyberskill-demo", "APPROVED")]
        for force in ("0", "1"):
            with unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                for name, data in cases.items():
                    with self.subTest(force=force, case=name):
                        self.assertFalse(review_evidence.only_off_changed(off, data))   # a change, never "only off"
                        self.assertIn("utf-8", review_evidence.pin_refusal(off, data))
                        guarded = lambda: review_evidence.guarded_changes("main", heads[name], self.root)
                        with self.assertRaises(review_evidence.ConfigRefused):
                            guarded()
                        passed, lines = review_evidence.judge(since, "someone", H, [], [], lambda: approve, guarded)
                        self.assertFalse(passed); self.assertIn("kit.py refuses sdd/sdd.toml", lines[0])
                        # L3: such a commit is never read as off, by kit.py --ref or by kit_state
                        with self.assertRaisesRegex(kit.KitError, "not UTF-8"):
                            kit.state(self.root, self.root / "sdd/sdd.toml", heads[name])
                        self.assertIsNone(self.state(heads[name])[0])

    def test_a_line_separator_in_the_off_line_is_tomls_to_judge(self):   # review round 3, M2
        # with tomllib, U+2028 in a comment is TOML and no line break: turning on by removing that off line changes
        # only the off setting; the fallback readers refuse the character, so the change counts as one
        import importlib.util, os
        base = '[project]\nname = "x"\n\n[kit]\npackage = ""\n'
        on = base
        off = base + "off = true   # a\u2028b\n"
        for force in ("0", "1"):
            tomllib = force == "0" and importlib.util.find_spec("tomllib") is not None   # Python 3.10 has none
            with self.subTest(force=force), unittest.mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
                self.assertEqual(review_evidence.only_off_changed(off, on), tomllib)
                self.assertEqual(review_evidence.only_off_changed(off.encode(), on.encode()), tomllib)
                # a [kit] off line hidden after U+2028 in another table's comment is no line: the texts differ
                hidden = base.replace('name = "x"\n', 'name = "x"  # \u2028off = true\n')
                self.assertFalse(review_evidence.only_off_changed(hidden, on))

    def test_main_reads_the_base_checkout(self):
        import os
        merge = self.turn_off()
        heads = {"readme": self.branch("pr-readme", {"README.md": "x\n"}),
                 "installer": self.branch("pr-kit", {"sdd/kit.py": "# changed\n"})}
        env = {"REPO": "o/r", "PR": "1", "AUTHOR": "zintaen"}
        for name, want in (("readme", 0), ("installer", 1)):
            with self.subTest(name), unittest.mock.patch.dict(os.environ, {**env, "HEAD": heads[name]}), \
                    unittest.mock.patch.object(review_evidence, "fetch_reviews", return_value=[]), \
                    unittest.mock.patch.object(review_evidence, "fetch_commits", return_value=[commit(heads[name], "zintaen")]), \
                    unittest.mock.patch.object(review_evidence, "event_commits", return_value=1), \
                    unittest.mock.patch.object(review_evidence, "review_roles", return_value=(["zintaen"], [], "", [])), \
                    unittest.mock.patch("sdd_config.ROOT", self.root):
                out = io.StringIO()
                with contextlib.redirect_stdout(out): code = review_evidence.main([])
                self.assertEqual(code, want, out.getvalue()); self.assertIn(f"kit off since {merge}", out.getvalue())

    def test_status_check_passes_while_off(self):
        import os, subprocess
        status = Path(review_evidence.__file__).with_name("status.py")
        env = {**os.environ, "SDD_ROOT": str(self.root)}
        for k in ("SDD_KIT_REF", "GITHUB_BASE_REF"): env.pop(k, None)
        r = subprocess.run([sys.executable, "-B", str(status), "--check"], env=env, capture_output=True, text=True, timeout=300)
        self.assertEqual(r.returncode, 1, r.stdout[-2000:])   # on: the fixture has no records, the check fails
        merge = self.turn_off()
        r = subprocess.run([sys.executable, "-B", str(status), "--check"], env=env, capture_output=True, text=True, timeout=300)
        self.assertEqual(r.returncode, 0, r.stdout[-2000:] + r.stderr[-2000:])
        self.assertIn(f"kit off since {merge}", r.stdout)
        head = self.branch("turn-on", {"sdd/sdd.toml": self.base_toml})   # checked out, judged with the base's state
        self.git("checkout", "-q", head)
        self.git("update-ref", "refs/remotes/origin/main", "main")   # a pull-request run's remote base branch
        for ref_env, want in (({"SDD_KIT_REF": "main"}, 0), ({"GITHUB_BASE_REF": "main"}, 0), ({}, 1)):
            with self.subTest(ref_env):   # HEAD (the turning-on head) is on; the base is off
                r = subprocess.run([sys.executable, "-B", str(status), "--check"], env={**env, **ref_env},
                                   capture_output=True, text=True, timeout=300)
                self.assertEqual(r.returncode, want, r.stdout[-2000:])
                self.assertEqual(f"kit off since {merge}" in r.stdout, want == 0)

    def test_a_local_status_check_reads_the_remote_working_branch(self):   # REC-AUDIT-006 TOOL-2, REQ-KITOFF-04
        import os, subprocess
        status = Path(review_evidence.__file__).with_name("status.py")
        env = {**os.environ, "SDD_ROOT": str(self.root)}
        for k in ("SDD_KIT_REF", "GITHUB_BASE_REF", "GITHUB_ACTIONS"): env.pop(k, None)
        import sdd_config
        working = sdd_config.loads_subset(self.base_toml)["implementation"]["branch"]
        self.assertTrue(working)
        remote = f"refs/remotes/origin/{working}"
        def check(extra=None):
            return subprocess.run([sys.executable, "-B", str(status), "--check"], env={**env, **(extra or {})},
                                  capture_output=True, text=True, timeout=300)
        def kit_state():   # kit.py state gives the answer of status.py in the same clone (audit KO-3)
            r = subprocess.run([sys.executable, "-B", str(status.with_name("kit.py")), "state", "--root", str(self.root)],
                               env=env, capture_output=True, text=True, timeout=120)
            self.assertEqual(r.returncode, 0, r.stderr)
            return r.stdout.strip(), r.stderr
        on_main = self.git("rev-parse", "main")   # the base before the kit is turned off
        merge = self.turn_off()   # main holds the merge that turned the kit off
        self.git("checkout", "-q", "main")
        # no remote working branch: HEAD is read (off here), and the line says why
        r = check()
        self.assertEqual(r.returncode, 0, r.stdout[-2000:])
        self.assertIn(f"kit state read at HEAD: {remote} does not resolve here", r.stdout)
        theirs, said = kit_state()
        self.assertEqual(theirs, f"off since {merge}"); self.assertIn(f"kit state read at HEAD: {remote} does not resolve here", said)
        # two names (DEC-453 step 2): the message names each ref and a fetch of each name
        cfg = self.root / "sdd/sdd.toml"; kept = cfg.read_text(encoding="utf-8")
        cfg.write_text(re.sub(r'(?m)^(branch = "[^"\n]*".*\n)', r'\1branch_aliases = ["main-fixture"]\n', kept, count=1), encoding="utf-8")
        r = check()
        cfg.write_text(kept, encoding="utf-8")
        self.assertIn(f"kit state read at HEAD: {remote} and refs/remotes/origin/main-fixture do not resolve here", r.stdout)
        self.assertIn(f"run git fetch origin {working} or git fetch origin main-fixture, for the name that origin holds", r.stdout)
        # the remote working branch is still on: the local check reads it and checks everything (the fixture fails)
        self.git("update-ref", remote, on_main)
        r = check()
        self.assertEqual(r.returncode, 1, r.stdout[-2000:])
        self.assertNotIn("kit off since", r.stdout)
        self.assertEqual(r.stdout.count("kit state read at"), 1); self.assertIn(f"kit state read at {remote}\n", r.stdout)
        theirs, said = kit_state()
        self.assertEqual(theirs, "on"); self.assertIn(f"kit state read at {remote} ", said)
        r = check({"GITHUB_ACTIONS": "false"})   # only "true" is CI (review round 1 L-3): this is still a local run
        self.assertEqual(r.returncode, 1, r.stdout[-2000:]); self.assertIn(f"kit state read at {remote}\n", r.stdout)
        # in CI a push run reads what it pushed (HEAD), and an explicit SDD_KIT_REF wins over everything; neither prints the line
        for extra in ({"GITHUB_ACTIONS": "true"}, {"SDD_KIT_REF": "main"}):
            with self.subTest(extra):
                r = check(extra)
                self.assertEqual(r.returncode, 0, r.stdout[-2000:]); self.assertIn(f"kit off since {merge}", r.stdout)
                self.assertNotIn("kit state read at", r.stdout)
        # once the off line is on the remote working branch, the local check reads off too
        self.git("update-ref", remote, merge)
        r = check()
        self.assertEqual(r.returncode, 0, r.stdout[-2000:]); self.assertIn(f"kit off since {merge} ([kit] off = true in sdd/sdd.toml on {remote})", r.stdout)
        self.assertEqual(kit_state()[0], f"off since {merge}")


class KitOffWorkflows(unittest.TestCase):
    """The three workflow templates read the kit's state from the base branch with its whole history."""
    T = Path(__file__).resolve().parent / "templates"

    def test_templates(self):
        gate = (self.T / "sdd-gate.yml").read_text(encoding="utf-8")
        self.assertIn('review_evidence.py --kit-state --ref "$ref"', gate)
        # the base branch's tip when the run starts (a re-run reads the current state), never the event's base.sha
        self.assertIn('ref="refs/remotes/origin/$BASE_REF"', gate); self.assertNotIn("base.sha", gate)
        self.assertIn('echo "SDD_KIT_REF=$ref" >> "$GITHUB_ENV"', gate)
        self.assertLess(gate.index("id: kit"), gate.index("status.py --check"))
        self.assertIn("fetch-depth: 0", gate)
        self.assertIn("if: steps.kit.outputs.off != 'true'\n        run: python3 @@TOOLS@@/sdd_docs.py --check", gate)
        # the installed form drops the tool tests with this pattern (sdd_init.py): name and run stay adjacent
        self.assertRegex(gate, r"      - name: Tool tests[^\n]*\n        run: test \"\$\{\{ steps.kit.outputs.off \}\}\" = true \|\| ")
        rev = (self.T / "review-evidence-installed.yml").read_text(encoding="utf-8")
        self.assertIn("fetch-depth: 0", rev); self.assertNotIn("--depth=1", rev)
        self.assertIn("re-run\n# review-evidence and the gate on every open pull request", rev)
        self.assertLess(rev.index('git fetch --no-tags -q origin "$HEAD"'), rev.index("run: python3 .sdd/kit/sdd/tools/review_evidence.py"))
        upd = (self.T / "kit-update.yml").read_text(encoding="utf-8")
        check = upd.split("\n  propose:\n")[0]
        self.assertIn("fetch-depth: 0", check); self.assertIn("sdd/kit.py state --root . --ref HEAD", check)
        self.assertLess(check.index("id: kit"), check.index("id: up"))
        self.assertIn("id: up\n        if: steps.kit.outputs.off != 'true'", check)



# --- the agent account (REQ-MERGE-01, AC-MERGE-01, plan §6 row MERGE-01; T-MERGE01-02) -----------------------------------
AGENT = "cyberskill-agent"
STEPHEN = ["zintaen"]   # [review] approvers once Demo has left: Stephen's approval
EXEMPT = ["zintaen", AGENT]


class AgentAccount(unittest.TestCase):
    """The agent account's exemption does not cover a dangerous pull request; "cannot tell" fails closed; the
    exceptions hold while the kit is off. Each test names the dangerous kind it covers."""

    def judge(self, author, reviews, dangerous, since=None, guarded=lambda: [], commits=OWN):
        with contextlib.redirect_stdout(io.StringIO()):
            return review_evidence.judge(since, author, H, EXEMPT, STEPHEN, lambda: reviews, guarded, AGENT, dangerous, commits)

    def test_each_kind_by_the_agent_needs_stephens_approval(self):
        import governed_paths
        for kind in governed_paths.DANGER_KINDS:
            with self.subTest(kind=kind):
                found = lambda: [(kind, "a path")]
                passed, lines = self.judge(AGENT, [], found)
                self.assertFalse(passed); self.assertIn(f"dangerous change ({kind}): a path", lines)
                self.assertIn("waiting for an approval on the head commit, by one of zintaen", lines[-1])
                self.assertTrue(self.judge(AGENT, [rv("zintaen", "APPROVED")], found)[0])
                self.assertFalse(self.judge(AGENT, [rv("zintaen", "APPROVED", commit=OLD)], found)[0])   # not on the head
                self.assertFalse(self.judge(AGENT, [rv("someone", "APPROVED")], found)[0])   # not a listed approver
                self.assertFalse(self.judge(AGENT, [rv(AGENT, "APPROVED")], found)[0])   # never its own

    def test_the_agents_ordinary_change_passes_with_none(self):
        passed, lines = self.judge(AGENT, [], lambda: [])
        self.assertTrue(passed, lines); self.assertIn("approval optional for cyberskill-agent", lines[-1])
        self.assertTrue(self.judge("CyberSkill-Agent", [], lambda: [])[0])   # logins compare casefolded

    def test_another_exempt_author_keeps_u57_b(self):   # zintaen turns the kit off with no approval
        def never(): raise AssertionError("dangerous_changes asked for an author who is not the agent account")
        passed, lines = self.judge("zintaen", [], never)
        self.assertTrue(passed, lines)

    def test_an_author_who_is_not_exempt_does_not_change(self):
        def never(): raise AssertionError("dangerous_changes asked for an author who is not exempt")
        self.assertFalse(self.judge("someone", [], never)[0])
        self.assertTrue(self.judge("someone", [rv("zintaen", "APPROVED")], never)[0])

    def test_an_agent_account_that_is_not_exempt_is_judged_as_any_author(self):
        with contextlib.redirect_stdout(io.StringIO()):
            passed, _ = review_evidence.judge(None, AGENT, H, ["zintaen"], STEPHEN, lambda: [], lambda: [], AGENT, lambda: [])
        self.assertFalse(passed)

    def test_no_agent_account_set_asks_nothing(self):
        def never(): raise AssertionError("asked with no agent account")
        with contextlib.redirect_stdout(io.StringIO()):
            passed, _ = review_evidence.judge(None, AGENT, H, EXEMPT, STEPHEN, lambda: [], lambda: [], "", never, OWN)
        self.assertTrue(passed)

    def test_cannot_tell_fails_closed(self):
        def exits(): raise SystemExit("governed paths: git diff failed; failing closed")
        def breaks(): raise RuntimeError("boom")
        def missing(): raise review_evidence.CannotTell(review_evidence.GP_MISSING)
        for dangerous in (exits, breaks, missing, None):
            with self.subTest(dangerous=dangerous):
                passed, lines = self.judge(AGENT, [], dangerous)
                self.assertFalse(passed, lines)
                self.assertTrue(any("needs an approval" in l for l in lines), lines)
                self.assertTrue(self.judge(AGENT, [rv("zintaen", "APPROVED")], dangerous)[0])

    def test_a_missing_governed_paths_is_one_log_line(self):
        with unittest.mock.patch.dict(sys.modules, {"governed_paths": None}):
            with self.assertRaises(review_evidence.CannotTell) as e:
                review_evidence.dangerous_changes("HEAD", H)
            passed, lines = self.judge(AGENT, [], lambda: review_evidence.dangerous_changes("HEAD", H))
        self.assertEqual(str(e.exception), "review-evidence: governed_paths.py is not installed, so a pull request by the agent account needs an approval")
        self.assertFalse(passed); self.assertEqual(lines.count(review_evidence.GP_MISSING), 1)

    def test_while_the_kit_is_off(self):
        since = "c" * 40
        found = lambda: [("records", "sdd/records/decisions.md: + a decision row")]
        passed, lines = self.judge(AGENT, [], found, since)
        self.assertFalse(passed, lines); self.assertIn("exemption hold while the kit is off", lines[0])
        self.assertTrue(self.judge(AGENT, [rv("zintaen", "APPROVED")], found, since)[0])
        self.assertFalse(self.judge(AGENT, [], lambda: None.x, since)[0])   # cannot tell, while off too
        passed, lines = self.judge(AGENT, [], lambda: [], since)   # an ordinary change while off
        self.assertTrue(passed, lines); self.assertIn(f"kit off since {since}", lines[-1])
        def never(): raise AssertionError("asked for another author while off")
        self.assertTrue(self.judge("zintaen", [], never, since)[0])
        self.assertTrue(self.judge("someone", [], never, since)[0])


class AgentAccountOnGit(unittest.TestCase):
    """AC-MERGE-01 on a fixture project with git: each kind of dangerous change by the agent account fails without
    Stephen's approval and passes with it, through the real governed_paths.dangerous_changes()."""

    EDITS = {
        "gate-rule": {".github/workflows/x.yml": "on: push\n"},
        "github": {".github/dependabot.yml": "version: 2\n"},
        "config": {"sdd/sdd.toml": None},   # filled in setUp: the base's text and a comment
        "tool": {"sdd/tools/status.py": "x = 1\n"},
        "approved-text": {"sdd/tasks/tasks.md": "# changed\n"},
        "records": {"sdd/records/decisions.md": "| DEC-001 | t | **d** | w | Stephen Cheng |\n"},
        "discipline": {".claude/agents/x.md": "x\n"},
        "gate-input": {"app/package.json": "{}\n"},
        "nosem": {"app/a.ts": "x  // nosemgrep\n"},
        "grant-migration": {"app/supabase/migrations/0002_b.sql": "drop function who_grants;\n"},
        "grant-file": {"app/src/app/api/v1/requests/route.ts": "export {}\n"},
        "guard-file": {"app/src/db/server.ts": "export {}\n"},
        "security-test": {"app/tests/privileges.test.ts": "export {}\n"},
        "access-rule": {"app/supabase/migrations/0002_b.sql": "drop policy p on t;\n"},
        "installer-file": {"app/installer/apply.mjs": "export {}\n"},
    }

    def setUp(self):
        import tempfile, shutil, subprocess
        self.root = Path(tempfile.mkdtemp(prefix="sdd-agent-"))
        self.addCleanup(shutil.rmtree, self.root, True)
        self.run_git = lambda *a: subprocess.run(["git", *IDENTITY, *a], cwd=self.root, capture_output=True, text=True, check=True).stdout.strip()
        self.toml = ('[implementation]\ndir = "app"\nmigrations = "app/supabase/migrations"\n\n[roles]\napprover = "Stephen Cheng"\n'
                     f'agent_account = "{AGENT}"\n')
        self.run_git("init", "-q", "-b", "main")
        for rel, text in {"sdd/sdd.toml": self.toml, "sdd/tasks/tasks.md": "# t\n", "app/a.ts": "x\n",
                          "sdd/records/decisions.md": "| ID |\n"}.items():
            (self.root / rel).parent.mkdir(parents=True, exist_ok=True); (self.root / rel).write_text(text, encoding="utf-8")
        self.run_git("add", "-A"); self.run_git("commit", "-q", "-m", "base")

    def head(self, edits):
        self.run_git("checkout", "-q", "-B", "pr", "main")
        for rel, text in edits.items():
            p = self.root / rel; p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(self.toml + "# c\n" if text is None else text, encoding="utf-8")
        self.run_git("add", "-A"); self.run_git("commit", "-q", "-m", "pr")
        head = self.run_git("rev-parse", "HEAD"); self.run_git("checkout", "-q", "main")
        return head

    def test_each_kind(self):
        import governed_paths
        # the kind "kept" needs a holder in [roles] god of the base: GodHolderOnGit covers it
        self.assertEqual(set(self.EDITS) | {governed_paths.KEPT}, set(governed_paths.DANGER_KINDS))
        for kind, edits in self.EDITS.items():
            with self.subTest(kind=kind):
                head = self.head(edits)
                dangerous = lambda: review_evidence.dangerous_changes("main", head, self.root)
                self.assertIn(kind, {k for k, _ in dangerous()})
                with contextlib.redirect_stdout(io.StringIO()):
                    no = review_evidence.judge(None, AGENT, head, EXEMPT, STEPHEN, lambda: [], lambda: [], AGENT, dangerous)
                    yes = review_evidence.judge(None, AGENT, head, EXEMPT, STEPHEN, lambda: [rv("zintaen", "APPROVED", commit=head)],
                                                lambda: [], AGENT, dangerous)
                self.assertFalse(no[0], no[1]); self.assertTrue(yes[0], yes[1])

    def test_an_ordinary_change_and_cannot_tell(self):
        head = self.head({"app/b.ts": "export {}\n"})
        dangerous = lambda: review_evidence.dangerous_changes("main", head, self.root)
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertTrue(review_evidence.judge(None, AGENT, head, EXEMPT, STEPHEN, lambda: [], lambda: [], AGENT, dangerous, OWN)[0])
            unknown = lambda: review_evidence.dangerous_changes("main", "f" * 40, self.root)   # git cannot read the head
            passed, lines = review_evidence.judge(None, AGENT, "f" * 40, EXEMPT, STEPHEN, lambda: [], lambda: [], AGENT, unknown)
        self.assertFalse(passed); self.assertTrue(any("cannot tell" in l for l in lines), lines)



# --- a GOD holder (REQ-MERGE-05, REQ-MERGE-06, AC-GRANT-01, plan §6 row GRANT-01; T-MERGE01-19) -------------------------
HOLDERS = [AGENT]   # [roles] god lists the agent account besides the approver


def comment(login, line, *more, edited=False):
    """One entry of the issue comments API: the fields holder_review() reads. An edited comment has an updated_at that
    is not its created_at."""
    return {"user": {"login": login}, "body": "\n".join((line,) + more), "created_at": "2099-01-01T10:00:00Z",
            "updated_at": "2099-01-01T10:05:00Z" if edited else "2099-01-01T10:00:00Z"}


def review_line(sha=H, high=0, medium=0, low=0):
    return f"Independent agent review (not human) - head {sha}: {high} high, {medium} medium, {low} low"


class GodHolder(unittest.TestCase):
    """AC-GRANT-01 with a fake code host: the dangerous pull request of the agent account while it is a holder of
    [roles] god passes on the independent-review comment of its head commit, and fails in each other case."""

    FOUND = staticmethod(lambda: [("tool", "sdd/tools/status.py"), ("gate-rule", "sdd/tools/status.py modified")])

    def judge(self, comments, dangerous=None, reviews=(), since=None, guarded=lambda: [], commits=OWN, author=AGENT,
              holders=HOLDERS):
        with contextlib.redirect_stdout(io.StringIO()):
            return review_evidence.judge(since, author, H, EXEMPT, STEPHEN, lambda: list(reviews), guarded, AGENT,
                                         dangerous or self.FOUND, commits, holders, lambda: list(comments))

    def test_the_comment_on_the_head_passes(self):
        passed, lines = self.judge([comment(AGENT, review_line(), "", "Findings: none.")])
        self.assertTrue(passed, lines)
        self.assertTrue(any("takes the place of the approval" in l for l in lines), lines)
        self.assertIn("dangerous change (tool): sdd/tools/status.py", lines)
        self.assertTrue(self.judge([comment("CyberSkill-Agent", review_line() + "  ")])[0])   # logins casefolded, spaces stripped

    def test_each_failing_comment(self):
        cases = {"no comment": [],
                 "an earlier commit": [comment(AGENT, review_line(OLD))],
                 "a finding": [comment(AGENT, review_line(low=1))],
                 "a medium": [comment(AGENT, review_line(medium=2))],
                 "another account": [comment("zintaen", review_line())],
                 "not the form": [comment(AGENT, "Agent review — not a human review, not an approval"),
                                  comment(AGENT, "independent agent review (not human) - head " + H + ": 0 high, 0 medium, 0 low"),
                                  comment(AGENT, "**" + review_line() + "**"), comment(AGENT, "x", review_line())],
                 "a short SHA": [comment(AGENT, review_line(H[:12]))],
                 "a later finding": [comment(AGENT, review_line()), comment(AGENT, review_line(high=1))],
                 "a later earlier commit": [comment(AGENT, review_line()), comment(AGENT, review_line(OLD))]}
        for name, comments in cases.items():
            with self.subTest(name):
                passed, lines = self.judge(comments)
                self.assertFalse(passed, lines)
                self.assertIn("waiting for an approval on the head commit, by one of zintaen", lines[-1])
                self.assertTrue(self.judge(comments, reviews=[rv("zintaen", "APPROVED")])[0])   # the approval still counts
        # a comment not in the form, after a good one, does not hide it (only comments of the form count)
        self.assertTrue(self.judge([comment(AGENT, review_line()), comment(AGENT, "thanks"), comment("zintaen", review_line(low=1))])[0])

    def test_an_edited_comment(self):
        """An edit can change a finding to 0, or take a finding comment out of the form; GitHub keeps the comment's
        created_at and changes its updated_at (round 3, H-1)."""
        no_times = comment(AGENT, review_line()); del no_times["updated_at"]
        cases = {"the comment edited": [comment(AGENT, review_line(), edited=True)],
                 "a later finding edited out of the form": [comment(AGENT, review_line()), comment(AGENT, "thanks", edited=True)],
                 "a later finding edited to 0": [comment(AGENT, review_line()), comment(AGENT, review_line(), edited=True)],
                 "no updated_at": [no_times]}
        for name, comments in cases.items():
            with self.subTest(name):
                passed, lines = self.judge(comments)
                self.assertFalse(passed, lines)
                self.assertTrue(any("was edited after it was posted" in l and "post a new independent-review comment" in l
                                    for l in lines), lines)
                self.assertTrue(self.judge(comments, reviews=[rv("zintaen", "APPROVED")])[0])   # the approval still counts
        # a new comment after the edited one decides; an edited comment by another account is not read
        self.assertTrue(self.judge([comment(AGENT, review_line(high=1), edited=True), comment(AGENT, review_line())])[0])
        self.assertTrue(self.judge([comment(AGENT, review_line()), comment("zintaen", "x", edited=True)])[0])

    def test_the_comments_cannot_be_read(self):
        def fails(): raise subprocess.CalledProcessError(1, "gh")
        import subprocess
        with contextlib.redirect_stdout(io.StringIO()):
            passed, lines = review_evidence.judge(None, AGENT, H, EXEMPT, STEPHEN, lambda: [], lambda: [], AGENT, self.FOUND,
                                                  OWN, HOLDERS, fails)
            self.assertFalse(passed, lines); self.assertTrue(any("cannot read the independent-review comment" in l for l in lines))
            self.assertFalse(review_evidence.judge(None, AGENT, H, EXEMPT, STEPHEN, lambda: [], lambda: [], AGENT, self.FOUND,
                                                   OWN, HOLDERS, None)[0])
        self.assertFalse(self.judge([None, "x", {"user": None, "body": review_line()}])[0])

    def test_cannot_tell_whether_a_kept_row_is_carried(self):
        def exits(): raise SystemExit("governed paths: git diff failed; failing closed")
        for dangerous in (exits, lambda: None.x):
            with self.subTest(dangerous=dangerous):
                passed, lines = self.judge([comment(AGENT, review_line())], dangerous)
                self.assertFalse(passed, lines); self.assertTrue(any("needs an approval" in l for l in lines), lines)
                self.assertTrue(self.judge([], dangerous, [rv("zintaen", "APPROVED")])[0])

    def test_a_commit_that_is_not_the_holders(self):
        foreign = lambda: ["aaaaaaaa: another committer (zintaen)"]
        passed, lines = self.judge([comment(AGENT, review_line())], commits=foreign)
        self.assertFalse(passed, lines); self.assertTrue(any("REQ-MERGE-02" in l for l in lines), lines)
        self.assertTrue(self.judge([comment(AGENT, review_line())], commits=foreign, reviews=[rv("zintaen", "APPROVED")])[0])

    def test_a_kept_change_needs_the_approvers_approval(self):
        for detail in ("sdd/sdd.toml: any change of it is kept for the approver (Q30 A, DEC-503)",
                       "sdd/records/decisions.md: + a decision row: | DEC-001 | t | d | Stephen Cheng | e |"):
            with self.subTest(detail):
                found = lambda: [("config", "sdd/sdd.toml"), ("kept", detail)]
                passed, lines = self.judge([comment(AGENT, review_line())], found)
                self.assertFalse(passed, lines)
                self.assertTrue(any("kept for the approver" in l for l in lines), lines)
                self.assertTrue(self.judge([comment(AGENT, review_line())], found, [rv("zintaen", "APPROVED")])[0])
                self.assertFalse(self.judge([], found, [rv("zintaen", "APPROVED", commit=OLD)])[0])   # on the head only
                self.assertFalse(self.judge([], found, [rv(AGENT, "APPROVED")])[0])   # never the holder's own

    def test_while_the_kit_is_off(self):
        since = "c" * 40
        passed, lines = self.judge([comment(AGENT, review_line())], since=since)   # nothing guarded: the comment counts
        self.assertTrue(passed, lines); self.assertTrue(any("takes the place of the approval" in l for l in lines), lines)
        for guarded in (["sdd/kit.py"], [".github/workflows/x.yml"], None):
            with self.subTest(guarded=guarded):   # a guarded change: the comment does not count
                passed, lines = self.judge([comment(AGENT, review_line())], since=since, guarded=lambda: guarded)
                self.assertFalse(passed, lines)
                self.assertTrue(self.judge([], since=since, guarded=lambda: guarded, reviews=[rv("zintaen", "APPROVED")])[0])
        self.assertFalse(self.judge([], since=since)[0])

    def test_another_holder_account_follows_the_ordinary_rule(self):   # Q28 A, DEC-503
        def never(): raise AssertionError("asked for an author who is not the agent account")
        with contextlib.redirect_stdout(io.StringIO()):
            passed, _ = review_evidence.judge(None, "someone", H, EXEMPT + ["someone"], STEPHEN, lambda: [], lambda: [], AGENT,
                                              never, OWN, HOLDERS + ["someone"], lambda: [comment("someone", review_line())])
        self.assertTrue(passed)   # an exempt author who is not the agent account: U-57 B, as before
        self.assertFalse(self.judge([comment("someone", review_line())], author="someone")[0])   # not exempt

    def test_without_the_grant_ac_merge_01_holds(self):
        for holders in ([], ["Stephen Cheng"], ["someone"]):
            with self.subTest(holders=holders):
                passed, lines = self.judge([comment(AGENT, review_line())], holders=holders)
                self.assertFalse(passed, lines); self.assertIn("needs Stephen's approval on its head commit", lines[-2])
        self.assertTrue(self.judge([], lambda: [], holders=[])[0])   # an ordinary change still passes with none

    def test_the_kinds_agree(self):
        import governed_paths
        self.assertFalse(hasattr(review_evidence, "KEPT"))   # declared once, in governed_paths
        found = lambda: [(governed_paths.KEPT, "sdd/sdd.toml: any change of it is kept for the approver (Q30 A, DEC-503)")]
        with unittest.mock.patch.dict(sys.modules, {"governed_paths": None}):   # missing: fail closed
            passed, lines = self.judge([comment(AGENT, review_line())], lambda: [("tool", "x")])
        self.assertFalse(passed, lines); self.assertIn(review_evidence.GP_MISSING, lines)
        self.assertFalse(self.judge([comment(AGENT, review_line())], found)[0])


class GodHolderOnGit(unittest.TestCase):
    """AC-GRANT-01 through the real governed_paths.dangerous_changes(): with the agent account in [roles] god of the
    base, a dangerous pull request passes on the comment; one that changes sdd/sdd.toml or carries a kept row needs the
    approver's approval."""

    def setUp(self):
        import tempfile, shutil, subprocess
        self.root = Path(tempfile.mkdtemp(prefix="sdd-holder-"))
        self.addCleanup(shutil.rmtree, self.root, True)
        self.run_git = lambda *a: subprocess.run(["git", *IDENTITY, *a], cwd=self.root, capture_output=True, text=True, check=True).stdout.strip()
        self.toml = ('[implementation]\ndir = "app"\nmigrations = "app/supabase/migrations"\n\n[roles]\napprover = "Stephen Cheng"\n'
                     f'god = ["Stephen Cheng", "{AGENT}"]\nagent_account = "{AGENT}"\n')
        self.decisions = "| ID | Time | Decision | Actor | Evidence |\n"
        self.run_git("init", "-q", "-b", "main")
        for rel, text in {"sdd/sdd.toml": self.toml, "app/a.ts": "x\n", "sdd/records/decisions.md": self.decisions}.items():
            (self.root / rel).parent.mkdir(parents=True, exist_ok=True); (self.root / rel).write_text(text, encoding="utf-8")
        self.run_git("add", "-A"); self.run_git("commit", "-q", "-m", "base")

    def head(self, edits):
        self.run_git("checkout", "-q", "-B", "pr", "main")
        for rel, text in edits.items():
            p = self.root / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text, encoding="utf-8")
        self.run_git("add", "-A"); self.run_git("commit", "-q", "-m", "pr")
        head = self.run_git("rev-parse", "HEAD"); self.run_git("checkout", "-q", "main")
        return head

    def judge(self, head, reviews=(), comments=()):
        dangerous = lambda: review_evidence.dangerous_changes("main", head, self.root)
        with contextlib.redirect_stdout(io.StringIO()):
            return review_evidence.judge(None, AGENT, head, EXEMPT, STEPHEN, lambda: list(reviews), lambda: [], AGENT, dangerous,
                                         OWN, HOLDERS, lambda: list(comments))

    def test_a_tool_change_passes_on_the_comment(self):
        head = self.head({"sdd/tools/status.py": "x = 1\n"})
        self.assertFalse(self.judge(head)[0])
        passed, lines = self.judge(head, comments=[comment(AGENT, review_line(head))])
        self.assertTrue(passed, lines)
        self.assertFalse(self.judge(head, comments=[comment(AGENT, review_line(head, low=1))])[0])

    def test_kept_changes_need_the_approver(self):
        rel = "sdd/records/decisions.md"
        for name, edits in (("config", {"sdd/sdd.toml": self.toml + "# c\n"}),
                            ("approver's row", {rel: self.decisions + "| DEC-001 | t | **d** | Stephen Cheng | e |\n"})):
            with self.subTest(name):
                head = self.head(edits)
                passed, lines = self.judge(head, comments=[comment(AGENT, review_line(head))])
                self.assertFalse(passed, lines); self.assertTrue(any("dangerous change (kept)" in l for l in lines), lines)
                self.assertTrue(self.judge(head, [rv("zintaen", "APPROVED", commit=head)])[0])
        head = self.head({rel: self.decisions + "| DEC-001 | t | **d** | cyberskill-agent for Stephen Cheng (analyst) | e |\n"})
        passed, lines = self.judge(head, comments=[comment(AGENT, review_line(head))])   # the holder's row is not kept
        self.assertTrue(passed, lines)


def commit(sha, committer, verified=True, author=None):
    """One entry of the pull request commits API: the fields foreign_commits() reads."""
    return {"sha": sha, "commit": {"verification": {"verified": verified}},
            "committer": None if committer is None else {"login": committer},
            "author": {"login": author or committer}}


class ForeignCommits(unittest.TestCase):
    """AC-MERGE-02 (REQ-MERGE-02, T-MERGE01-11): an exempt author's exemption covers a pull request only when each
    commit is that author's signed commit; anything foreign_commits() cannot tell needs an approval too."""

    SHAS = ["1" * 40, "2" * 40, H]   # H, the run's head commit, is the last

    def listing(self, *commits):
        return lambda: list(commits)

    def found(self, commits, author="zintaen", expected=None, head=H):
        return review_evidence.foreign_commits(author, head, len(commits) if expected is None else expected,
                                               self.listing(*commits))

    def judge(self, author, commits, reviews=(), since=None, expected=None, guarded=lambda: []):
        check = lambda: review_evidence.foreign_commits(author, H, len(commits) if expected is None else expected,
                                                        self.listing(*commits))
        with contextlib.redirect_stdout(io.StringIO()):
            return review_evidence.judge(since, author, H, EXEMPT, STEPHEN, lambda: list(reviews), guarded, AGENT,
                                         lambda: [], check)

    def own(self, author="zintaen"):
        return [commit(s, author) for s in self.SHAS]

    def test_only_the_authors_signed_commits_pass_with_no_approval(self):
        for author in ("zintaen", AGENT):   # an exempt person and the agent account alike
            with self.subTest(author=author):
                self.assertEqual(self.found(self.own(author), author), [])
                passed, lines = self.judge(author, self.own(author))
                self.assertTrue(passed, lines); self.assertIn("approval optional", lines[-1])
        self.assertEqual(self.found([commit(H, "Zintaen")]), [])   # logins compare casefolded

    def test_a_commit_by_another_login_needs_stephens_approval(self):
        commits = self.own()[:2] + [commit(H, "someone")]
        self.assertEqual(self.found(commits), [f"{H[:8]}: another committer (someone)"])
        passed, lines = self.judge("zintaen", commits)
        self.assertFalse(passed, lines); self.assertTrue(any("REQ-MERGE-02" in l for l in lines), lines)
        self.assertIn("can approve this pull request", lines[-1])   # STEPHEN lists only zintaen: nobody else can approve
        self.assertFalse(self.judge("zintaen", commits, [rv("zintaen", "APPROVED")])[0])   # never the author's own
        passed, lines = self.judge(AGENT, [commit(s, "zintaen") for s in self.SHAS], [rv("zintaen", "APPROVED")])
        self.assertTrue(passed, lines)   # the agent's pull request with Stephen's commits: Stephen's approval
        self.assertFalse(self.judge(AGENT, [commit(s, "zintaen") for s in self.SHAS], [rv("zintaen", "APPROVED", commit=OLD)])[0])

    def test_an_unsigned_commit_with_the_authors_login_needs_an_approval(self):
        commits = self.own(AGENT)[:2] + [commit(H, AGENT, verified=False)]
        self.assertEqual(self.found(commits, AGENT), [f"{H[:8]}: no signature ({AGENT})"])
        self.assertFalse(self.judge(AGENT, commits)[0])
        self.assertTrue(self.judge(AGENT, commits, [rv("zintaen", "APPROVED")])[0])
        for verification in ({"verified": "true"}, {}, None):   # only the JSON value true is a signature
            entry = commit(H, AGENT); entry["commit"]["verification"] = verification
            self.assertEqual(self.found([entry], AGENT), [f"{H[:8]}: no signature ({AGENT})"])

    def test_web_flow_follows_the_probe_record(self):
        web = commit(H, "web-flow", author="zintaen")
        with unittest.mock.patch.object(review_evidence, "WEB_FLOW_PROBE", None):   # before the record
            self.assertIn("the probe of T-MERGE01-10 (d) is not recorded", self.found([web])[0])
            self.assertFalse(self.judge("zintaen", [web])[0])
            self.assertFalse(self.judge("zintaen", [web], [rv(AGENT, "APPROVED")])[0])   # not a listed approver
        with unittest.mock.patch.object(review_evidence, "WEB_FLOW_PROBE", ("PRG-0000", False)):   # an API commit naming another author is not signed
            self.assertEqual(self.found([web]), [])
            self.assertTrue(self.judge("zintaen", [web])[0])
            self.assertEqual(self.found([commit(H, "web-flow", author="someone")]), [f"{H[:8]}: another author (someone), committed by web-flow"])
            self.assertEqual(self.found([commit(H, "web-flow", verified=False, author="zintaen")]),
                             [f"{H[:8]}: no signature (zintaen, committed by web-flow)"])
            nobody = commit(H, "web-flow"); nobody["author"] = None
            self.assertIn("its author has no login", self.found([nobody])[0])
        with unittest.mock.patch.object(review_evidence, "WEB_FLOW_PROBE", ("PRG-0000", True)):   # it is signed: cannot tell
            self.assertIn("GitHub signs an API commit that names another author (PRG-0000)", self.found([web])[0])
            self.assertFalse(self.judge("zintaen", [web])[0])

    def test_what_cannot_be_told_fails_closed(self):
        def broken(): raise RuntimeError("gh: HTTP 502")
        no_login = commit(H, None)
        cases = {
            "a commit with no login": (lambda: self.found([no_login]), "its committer has no login"),
            "an API failure": (lambda: review_evidence.foreign_commits("zintaen", H, 1, broken), "could not be listed"),
            "an exit of the listing": (lambda: review_evidence.foreign_commits("zintaen", H, 1, lambda: sys.exit(1)), "could not be listed"),
            "not a list": (lambda: review_evidence.foreign_commits("zintaen", H, 1, lambda: {"sha": H}), "not a list"),
            "250 commits": (lambda: self.found([commit(f"{i:040x}", "zintaen") for i in range(249)] + [commit(H, "zintaen")]), "250 at most"),
            "a count that is not pull_request.commits": (lambda: self.found(self.own(), expected=4), "pull_request.commits is 4"),
            "no count in the event": (lambda: review_evidence.foreign_commits("zintaen", H, None, self.listing(*self.own())), "pull_request.commits is None"),
            "a last commit that is not the head": (lambda: self.found(self.own(), head="9" * 40), "not the run's head commit 99999999"),
            "no commit at all": (lambda: review_evidence.foreign_commits("zintaen", H, 0, lambda: []), "last listed commit is none"),
        }
        for name, (run, text) in cases.items():
            with self.subTest(name):
                lines = run()
                self.assertTrue(lines and any(text in l for l in lines), lines)
                self.assertTrue(all("cannot tell" in l for l in lines), lines)
        # each fails without an approval and passes with Stephen's, through decide()
        for found in (lambda: ["cannot tell: x"], lambda: None.x, None):
            with self.subTest(check=found):
                with contextlib.redirect_stdout(io.StringIO()):
                    passed, lines = review_evidence.judge(None, "zintaen", H, EXEMPT, STEPHEN, lambda: [], lambda: [], AGENT, None, found)
                    self.assertFalse(passed, lines); self.assertTrue(any("cannot tell" in l for l in lines), lines)
                    passed, _ = review_evidence.judge(None, AGENT, H, EXEMPT, STEPHEN, lambda: [rv("zintaen", "APPROVED")], lambda: [], AGENT, lambda: [], found)
                    self.assertTrue(passed)

    def test_an_author_who_is_not_exempt_is_never_asked(self):
        def never(): raise AssertionError("commits asked for an author who is not exempt")
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertFalse(review_evidence.judge(None, "someone", H, EXEMPT, STEPHEN, lambda: [], lambda: [], AGENT, never, never)[0])
            self.assertTrue(review_evidence.judge(None, "someone", H, EXEMPT, STEPHEN, lambda: [rv("zintaen", "APPROVED")], lambda: [], AGENT, never, never)[0])
            self.assertTrue(review_evidence.judge("c" * 40, "someone", H, EXEMPT, STEPHEN, lambda: [], lambda: [], AGENT, never, never)[0])

    def test_the_same_while_the_kit_is_off(self):
        since = "c" * 40
        for author in ("zintaen", AGENT):
            with self.subTest(author=author):
                passed, lines = self.judge(author, self.own(author), since=since)
                self.assertTrue(passed, lines); self.assertIn(f"kit off since {since}", lines[-1])
                foreign = self.own(author)[:2] + [commit(H, "someone")]
                passed, lines = self.judge(author, foreign, since=since)
                self.assertFalse(passed, lines); self.assertIn("exemption hold while the kit is off", lines[0])
                self.assertTrue(any("another committer (someone)" in l for l in lines), lines)
                # Stephen's approval: it counts on the agent's pull request, never on his own (the author's)
                self.assertEqual(self.judge(author, foreign, [rv("zintaen", "APPROVED")], since=since)[0], author == AGENT)
                unsigned = self.own(author)[:2] + [commit(H, author, verified=False)]
                self.assertFalse(self.judge(author, unsigned, since=since)[0])
                self.assertFalse(self.judge(author, self.own(author), since=since, expected=2)[0])   # cannot tell, while off too
        # a guarded change while off needs an approval from every author, its commits whatever they are
        passed, lines = self.judge("zintaen", self.own(), since=since, guarded=lambda: ["sdd/sdd.toml"])
        self.assertFalse(passed, lines); self.assertIn("no author exempt", lines[0])

    def test_with_no_other_approver_the_log_names_the_way_out(self):   # review round 1, L4
        commits = self.own()[:2] + [commit(H, "someone")]
        with contextlib.redirect_stdout(io.StringIO()):
            passed, lines = review_evidence.judge(None, "zintaen", H, EXEMPT, ["zintaen"], lambda: [], lambda: [], AGENT,
                                                  lambda: [], lambda: review_evidence.foreign_commits("zintaen", H, 3, self.listing(*commits)))
        self.assertFalse(passed)
        self.assertTrue(any("Commit the work again, signed, on a new branch" in l for l in lines), lines)
        self.assertIn("no account in [review] approvers other than zintaen can approve", lines[-1])   # round 2, N2
        self.assertFalse(any("waiting for an approval" in l for l in lines), lines)
        passed, lines = self.judge("zintaen", commits)   # STEPHEN lists only zintaen too
        self.assertTrue(any("Commit the work again" in l for l in lines), lines)
        passed, lines = self.judge(AGENT, [commit(s, "zintaen") for s in self.SHAS])   # the agent: Stephen can approve
        self.assertTrue(any("needs an approval on its head commit" in l for l in lines), lines)
        self.assertFalse(any("Commit the work again" in l for l in lines), lines)

    def test_the_workflow_directory_is_declared_alike(self):   # review round 1, L3
        import governed_paths
        self.assertEqual(review_evidence.GUARDED_DIR, governed_paths.WORKFLOWS)

    def test_fetch_commits_reads_every_page(self):
        out = "\n".join(json.dumps(c) for c in self.own()) + "\n"
        with unittest.mock.patch.object(review_evidence.subprocess, "run",
                                        return_value=unittest.mock.Mock(stdout=out)) as run:
            self.assertEqual(review_evidence.fetch_commits("o/r", "7"), self.own())
        self.assertEqual(run.call_args.args[0],
                         ["gh", "api", "--paginate", "repos/o/r/pulls/7/commits?per_page=100", "--jq", ".[]"])
        self.assertTrue(run.call_args.kwargs["check"])

    def test_event_commits_reads_the_event(self):
        import tempfile, os
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "event.json"
            for body, want in (({"pull_request": {"commits": 3}}, 3), ({"pull_request": {"commits": True}}, None),
                               ({"pull_request": {"commits": "3"}}, None), ({"pull_request": {}}, None), ([], None)):
                with self.subTest(body=body):
                    path.write_text(json.dumps(body), encoding="utf-8")
                    with unittest.mock.patch.dict(os.environ, {"GITHUB_EVENT_PATH": str(path)}):
                        self.assertEqual(review_evidence.event_commits(), want)
            path.write_text("{", encoding="utf-8")
            with unittest.mock.patch.dict(os.environ, {"GITHUB_EVENT_PATH": str(path)}):
                self.assertIsNone(review_evidence.event_commits())
            with unittest.mock.patch.dict(os.environ, {"GITHUB_EVENT_PATH": str(Path(d) / "none.json")}):
                self.assertIsNone(review_evidence.event_commits())


class WorkflowPlainScalars(unittest.TestCase):
    """GitHub rejects a workflow if a plain-scalar value holds ": ". YAML reads a mapping there. Then the check never
    reports. The gate parses no YAML, so this test looks for this one error in each workflow and each workflow template,
    and in the gate step that sdd_init writes. It finds only a plain value on a key line. It does not find every YAML
    error."""
    ROOT = Path(__file__).resolve().parents[2]
    KEY = re.compile(r"^(\s*(?:-\s+)?)[A-Za-z0-9_.-]+:(?:\s+(.*))?$")

    def bad_lines(self, text):
        bad, block = [], None   # block: the column of the key that opened a block scalar
        for n, line in enumerate(text.splitlines(), 1):
            indent = len(line) - len(line.lstrip())
            if block is not None and (not line.strip() or indent > block):
                continue
            block = None
            if line.lstrip().startswith("#"):
                continue
            m = self.KEY.match(line)
            if not m or not m.group(2):
                continue
            v = m.group(2)
            if v[0] in "|>":
                block = len(m.group(1)); continue
            if v[0] in "'\"[{&*!#":
                continue
            v = v.split(" #", 1)[0].rstrip()
            if ": " in v or v.endswith(":"):
                bad.append(n)
        return bad

    def test_the_checker_finds_the_error(self):
        self.assertEqual(self.bad_lines('      - run: git fetch || echo "::warning::no $HEAD: approval"\n'), [1])
        self.assertEqual(self.bad_lines('      - run: |\n          echo "a: b"\n        env:\n          A: x\n'), [])
        self.assertEqual(self.bad_lines('      - run: npm run check   # stale: rerun\n'), [])
        self.assertEqual(self.bad_lines('      - run: |\n          echo x\n        if: a: b\n'), [3])   # a sibling key

    def test_no_workflow_has_the_error(self):
        paths = sorted((self.ROOT / ".github/workflows").glob("*.yml")) + sorted((self.ROOT / "sdd/tools/templates").glob("*.yml"))
        self.assertTrue(paths)
        for p in paths:
            self.assertEqual(self.bad_lines(p.read_text(encoding="utf-8")), [], str(p.relative_to(self.ROOT)))
        import sdd_init
        self.assertEqual(self.bad_lines(sdd_init.KIT_STEP), [], "sdd_init.KIT_STEP")


if __name__ == "__main__":
    unittest.main()
