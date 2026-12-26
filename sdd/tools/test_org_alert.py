#!/usr/bin/env python3
"""Tests for org_alert.py (T-MERGE01-20; plan §31 "A GOD holder acting as Stephen" item 3). They replay a recorded read
of a made-up organization (fixtures/org-alert/read-1.json and read-2.json, in the shape of the GitHub REST answers) and
never call GitHub. A stub `gh` on PATH tests the one class that runs the real command.

  python3 -m unittest sdd/tools/test_org_alert.py
"""
import contextlib, io, json, os, signal, stat, subprocess, sys, tempfile, unittest, unittest.mock, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import org_alert as oa

FIX = HERE / "fixtures" / "org-alert"
ORG, REPO, WF, ART, BRANCH = "example-org", "example-org/alerts", ".github/workflows/org-alert.yml", "org-alert-last-read", "main"
READ_TOKEN, REPO_TOKEN = "read-token-0123456789abcdef", "repo-token-0123456789abcdef"
NOW = __import__("datetime").datetime(2026, 12, 13, 12, 0, tzinfo=__import__("datetime").timezone.utc)
CHANGES = [("ruleset-added", "org:102"), ("ruleset-removed", "site:301"), ("ruleset-hidden-change", ".github:201"), ("ruleset-changed", "org:101"),
           ("owner-added", "member-two"), ("member-added", "new-member"), ("member-removed", "member-three"),
           ("repository-added", "tools"), ("repository-visibility", "site")]


def recorded(name):
    return json.loads((FIX / f"{name}.json").read_text(encoding="utf-8"))["answers"]


class FakeApi:
    """The answers of a recorded read, by API path. A path with no answer is a read error, as a 404 is."""

    def __init__(self, answers=None, fail_on=None, fail_post_after=None):
        self.answers, self.posts, self.fail_on, self.fail_post_after = dict(answers or {}), [], fail_on, fail_post_after
        self.first = 1   # the number of the first issue it opens
        self.fail_comment = False
        self.calls = []      # each path it was asked for, in order
        self.later = None    # (n, answer): the repository answers this from its read number n on

    def _answer(self, path):
        self.calls.append(path)
        if self.later and path == f"repos/{REPO}" and self.calls.count(path) >= self.later[0]:
            if isinstance(self.later[1], Exception): raise self.later[1]
            return self.later[1]
        if self.fail_on and self.fail_on in path:
            raise oa.ReadError(f"gh api {path}: HTTP 401: Bad credentials (token {READ_TOKEN})")
        if path not in self.answers:
            raise oa.ReadError(f"gh api {path}: HTTP 404: Not Found")
        return self.answers[path]

    def get(self, path): return self._answer(path)
    def get_list(self, path, key=None):
        a = self._answer(path)
        return a[key] if key else a
    def get_bytes(self, path): return self._answer(path)

    def post(self, path, body):
        self.calls.append("POST " + path)
        if self.fail_comment and path.endswith("/comments"):
            raise oa.ReadError(f"gh api {path}: HTTP 403: Resource not accessible by integration")
        if self.fail_post_after is not None and len(self.posts) >= self.fail_post_after:
            raise oa.ReadError(f"gh api {path}: HTTP 403: Resource not accessible by integration")
        self.posts.append((path, body))
        return {"id": len(self.posts)} if path.endswith("/comments") else {"number": self.first + len(self.posts) - 1}


def state_zip(state, extra=None):
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w") as z:
        z.writestr(oa.STATE_FILE, json.dumps(state))
        if extra: z.writestr(extra, "x")
    return buf.getvalue()


OPEN = f"repos/{REPO}/issues?state=open&per_page=100"


PRIVATE = {"default_branch": BRANCH, "full_name": REPO, "private": True, "visibility": "private"}
PUBLIC = {**PRIVATE, "private": False, "visibility": "public"}


def repo_answers(artifacts=(), open_issues=()):
    """The repository side: its default branch, the artifacts and their runs, and the open issues. `artifacts` holds (id,
    run, zip bytes)."""
    a = {f"repos/{REPO}": PRIVATE,
         f"repos/{REPO}/actions/artifacts?name={ART}&per_page=100": {"artifacts": []}, OPEN: list(open_issues)}
    for i, (aid, run, data) in enumerate(artifacts):
        a[f"repos/{REPO}/actions/artifacts?name={ART}&per_page=100"]["artifacts"].append(
            {"id": aid, "name": ART, "expired": False, "created_at": f"2026-12-1{i}T00:00:00Z",
             "workflow_run": {"id": run["id"], "head_branch": run.get("head_branch")}})
        a[f"repos/{REPO}/actions/runs/{run['id']}"] = run
        a[f"repos/{REPO}/actions/artifacts/{aid}/zip"] = data
    return a


def good_run(rid, **over):
    r = {"id": rid, "path": WF, "head_branch": BRANCH, "event": "schedule", "conclusion": "success",
         "repository": {"full_name": REPO}}
    r.update(over)
    return r


class Read(unittest.TestCase):
    def test_the_recorded_read_gives_each_part(self):
        s = oa.read_org(FakeApi(recorded("read-1")), ORG, NOW)
        self.assertEqual(sorted(s["rulesets"]), [".github:201", "org:101", "site:301"])
        self.assertEqual(s["owners"], ["owner-one"])
        self.assertEqual(s["members"], ["member-three", "member-two", "owner-one"])
        self.assertEqual(s["repositories"], {".github": "private", "alerts": "private", "app": "private", "site": "public"})
        self.assertEqual(s["read_at"], "2026-12-13T12:00:00Z")
        r = s["rulesets"]["org:101"]
        self.assertEqual(set(r), {*oa.RULESET_FIELDS, "updated_at", "page", "repositories"})   # no node ids or current_user_can_bypass
        self.assertEqual((r["updated_at"], r["page"]), ("2026-12-01T00:00:00Z", "https://github.com/example-org/.github/rules/101"))
        self.assertEqual({k: v["repositories"] for k, v in s["rulesets"].items()}, {"org:101": [".github", "alerts", "app", "site"], ".github:201": [".github"], "site:301": ["site"]})
        self.assertEqual(oa.check_read(json.loads(json.dumps(s)), ORG.upper()), s)   # the org name: case ignored

    def test_a_bypass_list_that_the_token_cannot_see_is_not_an_empty_one(self):
        """GitHub leaves out bypass_actors for a token that cannot write the ruleset."""
        path = f"repos/{ORG}/.github/rulesets/201?includes_parents=true"
        def read(**over):
            a = recorded("read-1"); a[path] = {**a[path], **over}
            return oa.read_org(FakeApi(a), ORG)
        hidden, null, empty, one = read(), read(bypass_actors=None), read(bypass_actors=[]), read(bypass_actors=[{"actor_id": 1}])
        self.assertEqual(hidden["rulesets"][".github:201"]["bypass_actors"], "not visible with this token"); self.assertEqual(null["rulesets"], hidden["rulesets"])
        self.assertEqual(empty["rulesets"][".github:201"]["bypass_actors"], [])
        text = lambda s: next(x for x in oa.first_read(s)[0][2].split("\n") if ".github:201" in x)
        self.assertTrue(text(hidden).endswith("who may bypass it: not visible with this token"), text(hidden))
        self.assertTrue(text(empty).endswith("who may bypass it: nobody"), text(empty)); self.assertTrue(text(one).endswith("who may bypass it: 1 entry(s)"), text(one))
        for before, after in ((empty, one), (hidden, one), (one, hidden), (hidden, empty)):   # a visible list is compared; a list that comes or goes is told too
            [(code, _, detail)] = oa.compare(before, after)
            self.assertEqual(code, "ruleset-changed"); self.assertIn("changed in `bypass_actors`", detail)
        self.assertEqual(oa.compare(hidden, null), [])
        for bad in ("x", {}, 1):
            with self.subTest(bad=bad), self.assertRaisesRegex(oa.ReadError, "bad rules or bypass list"): read(bypass_actors=bad)

    def test_a_ruleset_is_read_once_through_the_first_repository_that_shows_it(self):
        api = FakeApi(recorded("read-1")); s = oa.read_org(api, ORG)
        reads = [c for c in api.calls if "/rulesets/" in c]
        self.assertEqual(reads, [f"repos/{ORG}/.github/rulesets/{i}?includes_parents=true" for i in (101, 201)] + [f"repos/{ORG}/site/rulesets/301?includes_parents=true"])
        self.assertEqual([c for c in api.calls if c.startswith(f"orgs/{ORG}/rulesets")], [])   # GitHub refuses this list to a read-only token
        self.assertEqual(len(s["rulesets"]), 3)
        a = recorded("read-1"); p = f"repos/{ORG}/app/rulesets?includes_parents=true&per_page=100"   # only one repository shows it, and it is an enterprise one
        a[p] = a[p] + [{"id": 900, "source_type": "Enterprise"}]; a[f"repos/{ORG}/app/rulesets/900?includes_parents=true"] = {**a[f"repos/{ORG}/.github/rulesets/101?includes_parents=true"], "id": 900}
        self.assertIn("enterprise:900", oa.read_org(FakeApi(a), ORG)["rulesets"])

    def test_bad_answers_fail_closed(self):
        rules, one = f"repos/{ORG}/.github/rulesets?includes_parents=true&per_page=100", f"repos/{ORG}/.github/rulesets/101?includes_parents=true"
        cases = [(f"orgs/{ORG}/members?role=all&per_page=100", {"message": "x"}, "members: the answer is not a list"),
                 (f"orgs/{ORG}/members?role=admin&per_page=100", [{"id": 1}], "owners: an item has no login"),
                 (f"orgs/{ORG}/repos?type=all&per_page=100", [{"name": "x"}], "repository x: no visibility"),
                 (rules, {"message": "x"}, r"repository \.github: the answer is not a list"),
                 (rules, [{"id": True, "source_type": "Repository"}], r"repository \.github: a ruleset has no id"),
                 (rules, [{"id": 5}], r"repository \.github: the ruleset 5 has no known source"),
                 (rules, [{"id": 5, "source_type": "Team"}], r"repository \.github: the ruleset 5 has no known source"),
                 (one, ["x"], "ruleset 101: the answer is not an object"),
                 *((one, {k: v for k, v in recorded("read-1")[one].items() if k != f}, f"ruleset 101: the answer has no '{f}'")
                   for f in ("id", "name", "enforcement", "rules", "updated_at")),
                 (one, {**recorded("read-1")[one], "updated_at": None}, "ruleset 101: the time of the last change is not a text"),
                 (one, {**recorded("read-1")[one], "rules": None}, "ruleset 101: bad rules or bypass list")]
        for path, value, msg in cases:
            with self.subTest(path=path):
                a = recorded("read-1"); a[path] = value
                with self.assertRaisesRegex(oa.ReadError, msg):
                    oa.read_org(FakeApi(a), ORG)
        a = recorded("read-1"); del a[f"repos/{ORG}/app/rulesets?includes_parents=true&per_page=100"]
        with self.assertRaisesRegex(oa.ReadError, "404"):
            oa.read_org(FakeApi(a), ORG)

    def test_a_last_read_of_another_kind_fails_closed(self):
        s = oa.read_org(FakeApi(recorded("read-1")), ORG)
        for bad in ({**s, "org": "other-org"}, {**s, "version": 2}, {**s, "rulesets": {"k": {}}}, {**s, "rulesets": {"k": {"repositories": [1]}}}, {**s, "owners": "x"}, {**s, "rulesets": {"k": 1}}, [], None):
            with self.subTest(bad=str(bad)[:40]), self.assertRaises(oa.ReadError):
                oa.check_read(bad, ORG)


class Compare(unittest.TestCase):
    def setUp(self):
        self.one = oa.read_org(FakeApi(recorded("read-1")), ORG)
        self.two = oa.read_org(FakeApi(recorded("read-2")), ORG)

    def test_one_issue_for_each_change(self):
        found = oa.compare(self.one, self.two)
        self.assertEqual([c for c, _, _ in found], [c for c, _ in CHANGES])
        for (code, title, detail), (want, name) in zip(found, CHANGES):
            self.assertTrue(title.startswith(f"org alert [{want}]: "), title)
            self.assertIn(name, title)
        changed = found[3][2]
        self.assertIn("changed in `rules`", changed); self.assertIn('"required_approving_review_count": 0', changed)
        self.assertNotIn("`updated_at`", changed)
        self.assertIn("cannot see who may bypass it", changed)   # a second change can hide behind the visible one
        self.assertIn("deleted, not active now, or it applies to no repository that the token can read", found[1][2])

    def test_a_change_that_the_token_cannot_see(self):
        [(code, title, detail)] = [f for f in oa.compare(self.one, self.two) if f[0] == "ruleset-hidden-change"]
        self.assertEqual(title, "org alert [ruleset-hidden-change]: ruleset .github:201 protect-dotgithub-main")
        for text in ("The ruleset `.github:201` changed at `2026-12-12T09:00:00Z`", "in a part that this token cannot see, for example who may bypass it",
                     "Look at the page of the ruleset: `https://github.com/example-org/.github/rules/201`", "or changed it and changed it back"):
            self.assertIn(text, detail)
        two = json.loads(json.dumps(self.two)); two["rulesets"][".github:201"]["page"] = ""
        self.assertIn("Look at the page of the ruleset.", next(d for c, _, d in oa.compare(self.one, two) if c == "ruleset-hidden-change"))
        two["rulesets"][".github:201"]["bypass_actors"] = []; self.one["rulesets"][".github:201"]["bypass_actors"] = []   # a list that is visible and equal
        self.assertNotIn("for example who may bypass it", next(d for c, _, d in oa.compare(self.one, two) if c == "ruleset-hidden-change"))

    def coverage(self, repositories, updated_at="2026-12-01T00:00:00Z", gone=()):
        """The issues of a second read where the organization ruleset 101 shows only on `repositories`."""
        a = recorded("read-1")
        repos = f"orgs/{ORG}/repos?type=all&per_page=100"; a[repos] = [r for r in a[repos] if r["name"] not in gone]
        for n in [r["name"] for r in a[repos]]:
            p = f"repos/{ORG}/{n}/rulesets"; a[p + "/101?includes_parents=true"]["updated_at"] = updated_at
            if n not in repositories: a[p + "?includes_parents=true&per_page=100"] = [r for r in a[p + "?includes_parents=true&per_page=100"] if r["id"] != 101]
        two = oa.read_org(FakeApi(a), ORG); self.assertEqual(two["rulesets"]["org:101"]["repositories"], list(repositories))
        return oa.compare(self.one, two), oa.compare(two, self.one)

    def test_a_ruleset_that_leaves_repositories_with_no_new_time(self):   # a changed property of a repository can do this
        [(code, title, detail)], [(back, _, again)] = self.coverage(["app"])
        self.assertEqual((code, back, title), ("ruleset-changed", "ruleset-changed", "org alert [ruleset-changed]: ruleset org:101 baseline-default-branch"))
        self.assertIn("The ruleset `org:101` changed in the repositories that it covers.", detail)
        self.assertIn("It does not cover these repositories now. The last read showed it on them:\n\n```text\n.github\nalerts\nsite\n```", detail)
        self.assertIn("It covers these repositories now. The last read did not show it on them:\n\n```text\n.github\nalerts\nsite\n```", again)
        self.assertNotIn("cannot see who may bypass", detail)   # no new time, so nothing hidden to look for

    def test_an_edit_that_takes_a_ruleset_off_one_repository(self):
        [(code, _, detail)], _ = self.coverage([".github", "alerts", "app"], "2026-12-12T09:00:00Z")
        self.assertEqual(code, "ruleset-changed"); self.assertIn("```text\nsite\n```", detail)
        self.assertIn("The token cannot see who may bypass it. That list can have a change too.", detail)

    def test_a_repository_that_is_new_or_gone_makes_no_issue_of_a_ruleset(self):
        gone, new = self.coverage([".github", "alerts", "app"], gone=["site"])
        self.assertEqual([c for c, _, _ in gone], ["ruleset-removed", "repository-removed"])   # its own ruleset 301, not 101
        self.assertEqual([c for c, _, _ in new], ["ruleset-added", "repository-added"])

    def test_a_ruleset_that_is_disabled_and_still_in_the_list(self):
        two = json.loads(json.dumps(self.one)); two["rulesets"]["org:101"]["enforcement"] = "disabled"
        [(code, _, detail)] = oa.compare(self.one, two)
        self.assertEqual(code, "ruleset-changed"); self.assertIn("changed in `enforcement`", detail); self.assertIn("```text\ndisabled\n```", detail)

    def test_no_change_no_issue(self):
        self.assertEqual(oa.compare(self.one, oa.read_org(FakeApi(recorded("read-1")), ORG, NOW)), [])

    def test_the_codes_are_the_declared_ones(self):
        # the state rule, clause 1: CODES is the one list; each issue the tool makes carries one of them, and the two
        # directions of the recorded read and the two run issues reach every code
        self.assertEqual(len(set(oa.CODES)), len(oa.CODES))
        seen = {c for c, _, _ in oa.compare(self.one, self.two) + oa.compare(self.two, self.one) + oa.first_read(self.one)}
        self.assertEqual(seen | {"read-failed"}, set(oa.CODES))
        with self.assertRaises(AssertionError):
            oa._title("ruleset-renamed", "x")

    def test_the_first_read_lists_what_it_read(self):
        [(code, title, detail)] = oa.first_read(self.one)
        self.assertEqual(code, "first-read")
        for text in ("Owners (1): `owner-one`", "Members (3): `member-three`, `member-two`, `owner-one`", "Repositories (4: 3 private, 1 public):",
                     "- `.github`, private", "- `alerts`, private", "- `app`, private", "- `site`, public", "`org:101`", "`baseline-default-branch`"):
            self.assertIn(text, detail)
        self.assertIn("Check that no repository and no member is missing", detail)
        for text in ("who may bypass it: not visible with this token", "The token cannot see who may bypass a ruleset",
                     "A ruleset that is not active may not be in it. A ruleset that applies to no repository of this list is not in it."):
            self.assertIn(text, detail)

    def test_names_cannot_break_out_or_mention(self):
        two = json.loads(json.dumps(self.two))
        two["rulesets"]["org:102"]["name"] = "x ``` @evil-person\n# heading"
        [(code, title, detail)] = [f for f in oa.compare(self.one, two) if f[0] == "ruleset-added"]
        self.assertNotIn("\n", title)
        fence = detail.split("\n", 3)[2]
        self.assertTrue(fence.startswith("````"), fence)   # longer than the ``` inside
        self.assertEqual(oa._code("a`b\nc @d"), "`a b c @d`")   # inline code: no mention, no new line

    def test_a_large_change_fits_in_one_issue(self):
        two = json.loads(json.dumps(self.two))
        big = [{"type": "x" * 50000}]
        for f in ("rules", "conditions", "bypass_actors", "target", "source"):
            two["rulesets"]["org:101"][f] = big
        one = json.loads(json.dumps(self.one)); names = [f"{i:03}" + "n" * 90 for i in range(900)]
        for s in (one, two): s["repositories"].update({n: "private" for n in names})
        one["rulesets"]["org:101"]["repositories"] = names
        for f in ("rules", "conditions", "bypass_actors", "target", "source"): one["rulesets"]["org:101"][f] = [{"type": "y" * 50000}]
        [(_, _, detail)] = [f for f in oa.compare(one, two) if f[0] == "ruleset-changed"]
        self.assertLessEqual(len(detail), oa.MAX_BODY); self.assertLess(len(oa.body(["zintaen"], detail, "x", "y")), 65536)
        self.assertLess(len(oa.body(["zintaen"], "y" * 100000, "x", "y")), 65536)


class Run(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(self.tmp, ignore_errors=True))
        self.env = unittest.mock.patch.dict(os.environ, {oa.READ_TOKEN_ENV: READ_TOKEN, oa.REPO_TOKEN_ENV: REPO_TOKEN,
                                                         "GITHUB_RUN_ID": "777", "GITHUB_OUTPUT": str(self.tmp / "output"), "GITHUB_SERVER_URL": "https://github.com"})
        self.env.start(); self.addCleanup(self.env.stop)

    def main(self, repo, org, ref=BRANCH):
        apis, self.tokens = {REPO_TOKEN: repo, READ_TOKEN: org}, []   # the tokens that the run used, in order
        def make_api(token):
            self.tokens.append(token)
            return apis[token]
        log = []
        code = oa.main(["--org", ORG, "--repo", REPO, "--ref", ref, "--workflow", WF, "--artifact", ART,
                        "--notify", "zintaen", "--out", str(self.tmp / "out")], make_api=make_api, log=log.append)
        return code, "\n".join(log)

    def saved(self):
        p = self.tmp / "out" / oa.STATE_FILE
        return json.loads(p.read_text()) if p.exists() else None

    def output(self):
        p = self.tmp / "output"
        return p.read_text() if p.exists() else ""

    def nothing(self, repo, org, calls=(f"repos/{REPO}",)):
        """The run used the job token only, asked for `calls` only, and left no read and no output."""
        self.assertEqual(self.tokens, [REPO_TOKEN]); self.assertEqual(org.calls, [])
        self.assertEqual(repo.calls, list(calls)); self.assertEqual(repo.posts, [])
        self.assertIsNone(self.saved()); self.assertEqual(self.output(), "")

    # revision v0.43, item M (DEC-577): while the repository of the alert is public, the run reads, writes and uploads nothing
    def test_a_public_repository_ends_the_run_with_one_log_line(self):
        for ref, token in ((BRANCH, READ_TOKEN), ("feature", READ_TOKEN), (BRANCH, "")):   # also with no read token yet
            os.environ[oa.READ_TOKEN_ENV] = token
            repo, org = FakeApi({**repo_answers(), f"repos/{REPO}": PUBLIC}), FakeApi(recorded("read-1"))
            with self.subTest(ref=ref, token=bool(token)):
                self.assertEqual(self.main(repo, org, ref=ref), (0, "the repository is public: the alert reads nothing"))
                self.nothing(repo, org)

    def test_a_visibility_that_is_not_known_fails_and_does_nothing(self):
        def meta(**over): return {k: v for k, v in {**PRIVATE, **over}.items() if v != "absent"}
        cases = [meta(visibility="internal"), meta(private=False, visibility="internal"), meta(private="absent"), meta(visibility="absent"),
                 meta(private="true"), meta(private=1), meta(private=None), meta(visibility=None), meta(visibility=["private"]), meta(visibility="PRIVATE"),
                 meta(private=False), meta(visibility="public"), meta(private=0, visibility="public"), [], None, "x"]
        for m in cases:
            repo, org = FakeApi({**repo_answers(), f"repos/{REPO}": m}), FakeApi(recorded("read-1"))
            with self.subTest(meta=m):
                code, log = self.main(repo, org)
                self.assertEqual(code, 1, log); self.nothing(repo, org)
                self.assertTrue(log.startswith("::error::") and "\n" not in log, log)
                self.assertNotIn(oa.PUBLIC_LINE, log)

    def test_a_failed_read_of_the_repository_opens_nothing(self):
        for error in (oa.ReadError(f"gh api repos/{REPO}: HTTP 404 {REPO_TOKEN} secret-client"), ValueError("secret-client")):
            repo, org = FakeApi(repo_answers()), FakeApi(recorded("read-1")); repo.later = (1, error)
            with self.subTest(error=type(error).__name__):
                code, log = self.main(repo, org)
                self.assertEqual(code, 1); self.nothing(repo, org)
                self.assertEqual(log.count("\n"), 0, log); self.assertNotIn("secret-client", log); self.assertNotIn(REPO_TOKEN, log)

    def test_only_a_good_run_tells_the_workflow_to_upload(self):
        repo = FakeApi(repo_answers())
        self.assertEqual(self.main(repo, FakeApi(recorded("read-1")))[0], 0)
        self.assertEqual(self.output(), "read=true\n"); self.assertIsNotNone(self.saved())
        self.assertEqual(repo.calls[0], f"repos/{REPO}"); self.assertEqual(repo.calls.count(f"repos/{REPO}"), 3)   # first, before the issue, before the end
        (self.tmp / "output").unlink(); (self.tmp / "out" / oa.STATE_FILE).unlink()
        self.assertEqual(self.main(FakeApi(repo_answers()), FakeApi(recorded("read-1"), fail_on="/members"))[0], 1)
        self.assertEqual(self.output(), "")

    def test_a_repository_that_becomes_public_during_the_run_stops_it(self):
        one = oa.read_org(FakeApi(recorded("read-1")), ORG)
        for later, posts in ((2, 0), (4, 2), (2 + len(CHANGES), len(CHANGES))):   # before the first, the third issue; before the read is kept
            for name, answer in (("public", PUBLIC), ("unknown", {}), ("failed", oa.ReadError("HTTP 502"))):
                repo = FakeApi(repo_answers([(55, good_run(900), state_zip(one))])); repo.later = (later, answer)
                with self.subTest(read=later, answer=name):
                    code, log = self.main(repo, FakeApi(recorded("read-2")))
                    self.assertEqual(code, 1, log); self.assertEqual(len(repo.posts), posts)   # no read-failed issue either
                    self.assertIn("::error::", log); self.assertIsNone(self.saved()); self.assertEqual(self.output(), "")
                    if name == "public": self.assertIn("became public during the run", log); self.assertIn("delete or move", log)

    def test_a_read_that_fails_after_the_repository_became_public_opens_nothing(self):
        title = oa._title("read-failed", f"the run could not read or compare {ORG}")
        for issues in ([], [{"number": 7, "title": title, "body": "", "user": {"login": oa.BOT}}]):
            repo = FakeApi(repo_answers(open_issues=issues)); repo.later = (2, PUBLIC)
            code, log = self.main(repo, FakeApi(recorded("read-1"), fail_on="/members"))
            self.assertEqual((code, repo.posts), (1, []), log); self.assertNotIn(OPEN, repo.calls)
        # it becomes public between that check and the comment or the issue
        repo = FakeApi(repo_answers(open_issues=issues)); repo.later = (3, PUBLIC)
        code, log = self.main(repo, FakeApi(recorded("read-1"), fail_on="/members"))
        self.assertEqual((code, repo.posts), (1, []), log)

    def test_the_first_read_after_the_repository_becomes_private(self):
        repo, org = FakeApi({**repo_answers(), f"repos/{REPO}": PUBLIC}), FakeApi(recorded("read-1"))
        self.assertEqual(self.main(repo, org)[0], 0)
        repo = FakeApi(repo_answers())   # the public runs kept no artifact: the base read
        self.assertEqual(self.main(repo, org)[0], 0)
        self.assertEqual([b["title"].split("]")[0] for _, b in repo.posts], ["org alert [first-read"])
        base = self.saved()   # public again for a time: the run compares with the read of the earlier private time
        repo = FakeApi(repo_answers([(55, good_run(900), state_zip(base))]))
        self.assertEqual(self.main(repo, FakeApi(recorded("read-2")))[0], 0); self.assertEqual(len(repo.posts), len(CHANGES))

    def test_no_log_line_names_a_repository_a_member_or_a_ruleset(self):
        one = oa.read_org(FakeApi(recorded("read-1")), ORG); last = [(55, good_run(900), state_zip(one))]
        names = ["site", "tools", "member-two", "member-three", "new-member", "owner-one", "baseline", "app", "secret-client"]
        paths = [f"orgs/{ORG}/repos?type=all&per_page=100", f"repos/{ORG}/site/rulesets?includes_parents=true&per_page=100"]
        def run(repo, org, want):
            code, log = self.main(repo, org); self.assertEqual(code, want, log)
            for n in names: self.assertNotIn(n, log.replace(str(self.tmp), ""))
            return log
        run(FakeApi(repo_answers(last)), FakeApi(recorded("read-2")), 0)
        for p in paths:
            log = run(FakeApi(repo_answers(last)), FakeApi(recorded("read-1"), fail_on=p), 1); self.assertIn("issue #1: the read failed", log)
        a = recorded("read-1"); a[paths[0]] += [{"name": "secret-client"}]; run(FakeApi(repo_answers(last)), FakeApi(a), 1)
        a = recorded("read-1"); del a[f"repos/{ORG}/.github/rulesets/201?includes_parents=true"]["rules"]; run(FakeApi(repo_answers(last)), FakeApi(a), 1)
        for n in (0, 2): run(FakeApi(repo_answers(last), fail_post_after=n), FakeApi(recorded("read-2")), 1)
        run(FakeApi(repo_answers([(56, good_run(901, head_branch="secret-client"), b"")])), FakeApi(recorded("read-1")), 0)
        class Odd(FakeApi):
            def get_list(self, path, key=None): raise ValueError("secret-client")
        run(FakeApi(repo_answers(last)), Odd(), 1)
        # the warnings of a failed read: the list of the open issues, the comment, the new issue
        class Fails(FakeApi):
            def __init__(self, at, **k): super().__init__(repo_answers(open_issues=k.get("issues", ()))); self.at = at
            def get_list(self, path, key=None):
                if "list" in self.at and path == OPEN: raise oa.ReadError("secret-client")
                return super().get_list(path, key)
            def post(self, path, body):
                if ("comment" if path.endswith("/comments") else "issue") in self.at: raise oa.ReadError("secret-client")
                return super().post(path, body)
        known = [{"number": 7, "title": oa._title("read-failed", f"the run could not read or compare {ORG}"), "body": "", "user": {"login": oa.BOT}}]
        for at, text in ((("list",), "could not list the open issues"), (("comment",), "could not comment on issue #7"),
                         (("issue", "comment"), "could not open the read-failed issue either")):
            self.assertIn(text, run(Fails(at, issues=known), FakeApi(recorded("read-1"), fail_on="/members"), 1))

    def test_a_read_token_that_lacks_a_right_fails(self):
        """GitHub gives such a token only the public repositories, with no error: the read would say that each private
        repository is gone."""
        listing = f"orgs/{ORG}/repos?type=all&per_page=100"
        for name, path, items in (("private repositories", listing, [r for r in recorded("read-1")[listing] if not r["private"]]),
                                  ("owners", f"orgs/{ORG}/members?role=admin&per_page=100", [])):
            repo = FakeApi(repo_answers()); org = FakeApi({**recorded("read-1"), path: items})
            with self.subTest(right=name):
                code, log = self.main(repo, org)
                self.assertEqual(code, 1, log); self.assertIn("ORG_ALERT_READ_TOKEN", log); self.assertIsNone(self.saved())
                self.assertEqual([b["title"].split("]")[0] for _, b in repo.posts], ["org alert [read-failed"])

    def test_the_read_token_proves_its_member_right(self):
        """Without the Members right, GitHub can list the public members only, with no error. The membership of the first
        owner shows its role only to a token that has the right."""
        path = f"orgs/{ORG}/memberships/owner-one"
        for answer in ("absent", {"state": "active"}, {"role": "member"}, {"role": None}, [], None):
            a = recorded("read-1"); a[path] = answer
            if answer == "absent": del a[path]
            repo, org = FakeApi(repo_answers()), FakeApi(a)
            with self.subTest(answer=answer):
                code, log = self.main(repo, org)
                self.assertEqual(code, 1, log); self.assertIsNone(self.saved()); self.assertNotIn("owner-one", log)
                self.assertEqual([b["title"].split("]")[0] for _, b in repo.posts], ["org alert [read-failed"])
                if answer != "absent": self.assertIn("ORG_ALERT_READ_TOKEN", log)
        repo, org = FakeApi(repo_answers()), FakeApi(recorded("read-1"))
        self.assertEqual(self.main(repo, org)[0], 0); self.assertEqual(org.calls.count(path), 1); self.assertNotIn(path, repo.calls)

    def test_first_run_then_a_run_with_changes(self):
        repo = FakeApi(repo_answers())
        code, log = self.main(repo, FakeApi(recorded("read-1")))
        self.assertEqual(code, 0, log)
        [(path, issue)] = repo.posts
        self.assertEqual(path, f"repos/{REPO}/issues")
        self.assertTrue(issue["title"].startswith("org alert [first-read]: "))
        self.assertTrue(issue["body"].startswith("@zintaen "))
        self.assertIn("compared with no earlier read", issue["body"])
        self.assertIn("https://github.com/example-org/alerts/actions/runs/777", issue["body"])
        first = self.saved()
        self.assertEqual(first["owners"], ["owner-one"])
        (self.tmp / "out" / oa.STATE_FILE).unlink()

        repo = FakeApi(repo_answers([(55, good_run(900), state_zip(first))]))
        code, log = self.main(repo, FakeApi(recorded("read-2")))
        self.assertEqual(code, 0, log)
        self.assertEqual([b["title"].split("]")[0] + "]" for _, b in repo.posts], [f"org alert [{c}]" for c, _ in CHANGES])
        for _, b in repo.posts:
            self.assertEqual(b["body"].count("@"), 1, b["body"])   # only Stephen is named; logins stay in code
            self.assertIn(f"compared with the last read {first['read_at']} (run 900)", b["body"])
        self.assertEqual(self.saved()["members"], ["member-two", "new-member", "owner-one"])
        self.assertIn("last read: artifact 55 of run 900", log)

    def test_an_artifact_of_another_run_is_not_the_last_read(self):
        one = oa.read_org(FakeApi(recorded("read-1")), ORG)
        fake = json.loads(json.dumps(oa.read_org(FakeApi(recorded("read-2")), ORG)))   # would hide every change
        for over in ({"head_branch": "evil"}, {"path": ".github/workflows/other.yml"}, {"event": "pull_request"},
                     {"conclusion": "failure"}, {"repository": {"full_name": "other/repo"}}):
            with self.subTest(over=over):
                repo = FakeApi(repo_answers([(55, good_run(900), state_zip(one)), (56, good_run(901, **over), state_zip(fake))]))
                code, log = self.main(repo, FakeApi(recorded("read-2")))
                self.assertEqual(code, 0, log)
                self.assertIn("artifact 56 of run 901: not a good run", log)
                self.assertEqual(len(repo.posts), len(CHANGES))
                (self.tmp / "out" / oa.STATE_FILE).unlink()

    def test_a_read_error_opens_an_issue_fails_and_keeps_no_read(self):
        repo = FakeApi(repo_answers())
        code, log = self.main(repo, FakeApi(recorded("read-1"), fail_on="/members"))
        self.assertEqual(code, 1)
        [(_, issue)] = repo.posts
        self.assertTrue(issue["title"].startswith("org alert [read-failed]: "))
        self.assertIn("HTTP 401", issue["body"])
        for text in (issue["body"], issue["title"], log):
            self.assertNotIn(READ_TOKEN, text)
            self.assertNotIn(REPO_TOKEN, text)
        self.assertIn("[token]", issue["body"])
        self.assertIsNone(self.saved())

    def issue(self, number, post, **over):
        """An open issue as GitHub lists it, from a post of FakeApi: by BOT unless `over` says otherwise."""
        return {"number": number, "title": post["title"], "body": post["body"], "user": {"login": oa.BOT}, **over}

    def test_a_change_made_undone_and_made_again_opens_issues_each_time(self):
        """Round-2 review of 36b54bd5a, H-2: a change is made, undone and made again. Each of the three runs opens its
        issues, also while the issues of the earlier runs are open by BOT with the same title and detail (duplicates,
        never silence)."""
        one = oa.read_org(FakeApi(recorded("read-1")), ORG)
        last, open_issues, counts = one, [], []
        for k, (rid, read) in enumerate(((900, "read-2"), (901, "read-1"), (902, "read-2"))):
            repo = FakeApi(repo_answers([(55 + k, good_run(rid), state_zip(last))], open_issues))
            repo.first = 100 * (k + 1)
            code, log = self.main(repo, FakeApi(recorded(read)))
            self.assertEqual(code, 0, log)
            counts.append(len(repo.posts))
            open_issues += [self.issue(repo.first + n, b) for n, (_, b) in enumerate(repo.posts)]
            last = self.saved(); (self.tmp / "out" / oa.STATE_FILE).unlink()
            self.assertNotIn("opened", last)
        self.assertEqual(counts, [len(CHANGES)] * 3)

    def test_with_no_last_read_each_issue_opens(self):
        """With no last read (no artifact), the run opens each issue, an open issue of BOT with the same title and body
        included: it fails toward an alert, never toward silence."""
        first = FakeApi(repo_answers())
        self.assertEqual(self.main(first, FakeApi(recorded("read-1")))[0], 0)
        (self.tmp / "out" / oa.STATE_FILE).unlink()
        repo = FakeApi(repo_answers(open_issues=[self.issue(1, first.posts[0][1])]))
        code, log = self.main(repo, FakeApi(recorded("read-1")))
        self.assertEqual(code, 0, log)
        self.assertEqual([b["title"] for _, b in repo.posts], [first.posts[0][1]["title"]])

    def test_an_open_read_failed_issue_of_the_bot_gets_a_comment(self):
        title = oa._title("read-failed", f"the run could not read or compare {ORG}")
        repo = FakeApi(repo_answers(open_issues=[{"number": 6, "title": title, "body": "", "user": {"login": "someone"}},
                                                 {"number": 7, "title": title, "body": "earlier", "user": {"login": oa.BOT}},
                                                 {"number": 8, "title": "org alert [owner-added]: owner x", "body": "", "user": {"login": oa.BOT}}]))
        code, log = self.main(repo, FakeApi(recorded("read-1"), fail_on="/members"))
        self.assertEqual(code, 1)
        [(path, text)] = repo.posts
        self.assertEqual(path, f"repos/{REPO}/issues/7/comments")
        self.assertEqual(set(text), {"body"})
        self.assertIn("HTTP 401", text["body"])
        self.assertNotIn(READ_TOKEN, text["body"] + log)
        self.assertIn("issue #7: the read failed again (a comment)", log)
        with self.subTest("the comment fails: a new issue"):   # round-2 review of 36b54bd5a, L-12
            repo = FakeApi(repo_answers(open_issues=[{"number": 7, "title": title, "body": "", "user": {"login": oa.BOT}}]))
            repo.fail_comment = True
            code, log = self.main(repo, FakeApi(recorded("read-1"), fail_on="/members"))
            self.assertEqual(code, 1)
            self.assertEqual([p for p, _ in repo.posts], [f"repos/{REPO}/issues"])
            self.assertIn("could not comment on issue #7", log)
        with self.subTest("a look-alike by another author does not get the comment"):
            repo = FakeApi(repo_answers(open_issues=[{"number": 6, "title": title, "body": "", "user": {"login": "someone"}}]))
            code, log = self.main(repo, FakeApi(recorded("read-1"), fail_on="/members"))
            self.assertEqual(code, 1)
            self.assertEqual([p for p, _ in repo.posts], [f"repos/{REPO}/issues"])
        with self.subTest("the list of open issues fails"):
            repo = FakeApi(repo_answers())
            del repo.answers[OPEN]
            code, log = self.main(repo, FakeApi(recorded("read-1"), fail_on="/members"))
            self.assertEqual(code, 1)
            self.assertEqual([p for p, _ in repo.posts], [f"repos/{REPO}/issues"])   # a new issue, as before
            self.assertIn("could not list the open issues", log)

    def test_a_failed_issue_keeps_no_read(self):
        one = oa.read_org(FakeApi(recorded("read-1")), ORG)
        repo = FakeApi(repo_answers([(55, good_run(900), state_zip(one))]), fail_post_after=3)
        code, log = self.main(repo, FakeApi(recorded("read-2")))
        self.assertEqual(code, 1)
        self.assertEqual(len(repo.posts), 3)   # the read-failed issue could not be opened either
        self.assertIn("could not open the read-failed issue either", log)
        self.assertIsNone(self.saved())

    def test_a_bad_last_read_fails_closed(self):
        one = oa.read_org(FakeApi(recorded("read-1")), ORG)
        for data in (state_zip(one, extra="other.txt"), b"not a zip", state_zip({**one, "org": "other-org"})):
            with self.subTest(data=data[:10]):
                repo = FakeApi(repo_answers([(55, good_run(900), data)]))
                code, log = self.main(repo, FakeApi(recorded("read-2")))
                self.assertEqual(code, 1, log)
                self.assertEqual([b["title"].split("]")[0] for _, b in repo.posts], ["org alert [read-failed"])
                self.assertIsNone(self.saved())

    def test_a_missing_read_token_fails_closed(self):
        os.environ[oa.READ_TOKEN_ENV] = ""
        repo = FakeApi(repo_answers())
        code, log = self.main(repo, FakeApi(recorded("read-1")))
        self.assertEqual(code, 1)
        self.assertIn("ORG_ALERT_READ_TOKEN is empty", repo.posts[0][1]["body"])

    def test_a_run_off_the_default_branch_reads_nothing(self):
        repo = FakeApi(repo_answers())
        code, log = self.main(repo, FakeApi(recorded("read-1")), ref="feature")
        self.assertEqual(code, 2)
        self.assertEqual(repo.posts, [])
        self.assertIsNone(self.saved())

    def test_bad_arguments(self):
        for args in (["--notify", "@bad"], ["--org", "a/b"], ["--workflow", "../x.yml"]):
            argv = {"--org": ORG, "--repo": REPO, "--ref": BRANCH, "--workflow": WF, "--artifact": ART, "--notify": "zintaen", "--out": "o"}
            argv[args[0]] = args[1]
            with self.subTest(args=args), contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as e:
                oa.parse([x for kv in argv.items() for x in kv])
            self.assertEqual(e.exception.code, 2)


class GhCommand(unittest.TestCase):
    """The one class that runs `gh`, against a stub on PATH: the token goes in GH_TOKEN only, and an error that echoes
    the token shows "[token]"."""

    def setUp(self):
        self.bin = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(self.bin, ignore_errors=True))
        stub = self.bin / "gh"
        stub.write_text("#!/bin/sh\n"
                        'echo "{\\"token\\": \\"$GH_TOKEN\\", \\"read\\": \\"${ORG_ALERT_READ_TOKEN:-none}\\", \\"args\\": \\"$*\\"}"\n'
                        'case "$*" in *fail*) echo "HTTP 401: Bad credentials $GH_TOKEN" >&2; exit 1;; esac\n')
        stub.chmod(stub.stat().st_mode | stat.S_IXUSR)
        self.env = unittest.mock.patch.dict(os.environ, {"PATH": f"{self.bin}{os.pathsep}{os.environ.get('PATH', '')}",
                                                         oa.READ_TOKEN_ENV: READ_TOKEN})
        self.env.start(); self.addCleanup(self.env.stop)

    def test_the_token_goes_in_gh_token_only(self):
        got = oa.Gh(REPO_TOKEN, pause=0).get("repos/x/y")
        self.assertEqual(got["token"], REPO_TOKEN)
        self.assertEqual(got["read"], "none")   # the other token does not reach the command
        self.assertEqual(got["args"], "api repos/x/y")

    def test_an_error_shows_no_token(self):
        with self.assertRaises(oa.ReadError) as e:
            oa.Gh(REPO_TOKEN, pause=0).get("repos/fail")
        self.assertIn("HTTP 401: Bad credentials [token]", str(e.exception))
        self.assertEqual(e.exception.plain, "gh api ended with HTTP 401")   # the log text: no path and no text of GitHub
        self.assertNotIn(REPO_TOKEN, str(e.exception))

    def test_a_long_error_that_is_cut_shows_no_part_of_the_token(self):
        for tail in (485, 495, 499, 2000):   # the cut keeps 500 characters: it can fall inside the token
            (self.bin / "gh").write_text(f"#!/bin/sh\nprintf '%s%0{tail}d' \"$GH_TOKEN\" 0 >&2; exit 1\n")
            with self.subTest(tail=tail), self.assertRaises(oa.ReadError) as e:
                oa.Gh(REPO_TOKEN, pause=0).get("repos/x/y")
            self.assertNotIn("abcdef", str(e.exception)); self.assertLess(len(str(e.exception)), 540)

    def test_a_stopped_run_prints_one_line_with_no_name(self):
        """A stop comes while the tool handles a failed read: Python would print both errors, with the name of the private
        repository in them."""
        (self.bin / "gh").write_text(f"""#!/bin/sh
case "$*" in
  "api repos/{REPO}") echo '{json.dumps(PRIVATE)}';;
  *issues*) kill -INT $PPID; sleep 5;;
  *) echo "HTTP 404 secret-client" >&2; exit 1;;
esac
""")
        r = subprocess.run([sys.executable, "-B", str(HERE / "org_alert.py"), "--org", ORG, "--repo", REPO, "--ref", BRANCH, "--workflow", WF,
                            "--artifact", ART, "--notify", "zintaen", "--out", str(self.bin / "out")], capture_output=True, text=True,
                           env={**os.environ, oa.REPO_TOKEN_ENV: REPO_TOKEN}, timeout=60,
                           # a shell script starts a process with "&" so that it ignores SIGINT, and a child keeps that
                           preexec_fn=lambda: signal.signal(signal.SIGINT, signal.SIG_DFL))
        self.assertEqual(r.returncode, 130, r.stdout + r.stderr); self.assertEqual(r.stderr, "")
        self.assertEqual(r.stdout.splitlines()[-1], "::error::a signal stopped the run: it kept no read"); self.assertNotIn("secret-client", r.stdout)


if __name__ == "__main__":
    unittest.main()
