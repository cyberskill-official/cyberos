#!/usr/bin/env python3
"""Tests for org_alert.py (T-MERGE01-20; plan §31 "A GOD holder acting as Stephen" item 3). They replay a recorded read
of a made-up organization (fixtures/org-alert/read-1.json and read-2.json, in the shape of the GitHub REST answers) and
never call GitHub. A stub `gh` on PATH tests the one class that runs the real command.

  python3 -m unittest sdd/tools/test_org_alert.py
"""
import contextlib, io, json, os, stat, sys, tempfile, unittest, unittest.mock, zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import org_alert as oa

FIX = HERE / "fixtures" / "org-alert"
ORG, REPO, WF, ART, BRANCH = "example-org", "example-org/alerts", ".github/workflows/org-alert.yml", "org-alert-last-read", "main"
READ_TOKEN, REPO_TOKEN = "read-token-0123456789abcdef", "repo-token-0123456789abcdef"
NOW = __import__("datetime").datetime(2026, 12, 13, 12, 0, tzinfo=__import__("datetime").timezone.utc)
CHANGES = [("ruleset-added", "org:102"), ("ruleset-removed", "site:301"), ("ruleset-changed", "org:101"),
           ("owner-added", "member-two"), ("member-added", "new-member"), ("member-removed", "member-three"),
           ("repository-added", "tools"), ("repository-visibility", "site")]


def recorded(name):
    return json.loads((FIX / f"{name}.json").read_text(encoding="utf-8"))["answers"]


class FakeApi:
    """The answers of a recorded read, by API path. A path with no answer is a read error, as a 404 is."""

    def __init__(self, answers=None, fail_on=None, fail_post_after=None):
        self.answers, self.posts, self.fail_on, self.fail_post_after = dict(answers or {}), [], fail_on, fail_post_after
        self.first = 1   # the number of the first issue it opens

    def _answer(self, path):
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


def repo_answers(artifacts=(), open_issues=()):
    """The repository side: its default branch, the artifacts and their runs, and the open issues. `artifacts` holds (id,
    run, zip bytes)."""
    a = {f"repos/{REPO}": {"default_branch": BRANCH, "full_name": REPO},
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
        self.assertEqual(s["repositories"], {".github": "private", "app": "private", "site": "public"})
        self.assertEqual(s["read_at"], "2026-12-13T12:00:00Z")
        r = s["rulesets"]["org:101"]
        self.assertEqual(set(r), set(oa.RULESET_FIELDS))   # no times, links, node ids or current_user_can_bypass
        self.assertEqual(r["bypass_actors"], [{"actor_id": 1, "actor_type": "OrganizationAdmin", "bypass_mode": "always"}])
        self.assertEqual(oa.check_read(json.loads(json.dumps(s)), ORG.upper()), s)   # the org name: case ignored

    def test_a_ruleset_without_its_bypass_list_fails_closed(self):
        a = recorded("read-1")
        del a[f"repos/{ORG}/.github/rulesets/201"]["bypass_actors"]
        with self.assertRaisesRegex(oa.ReadError, r"repository \.github ruleset 201: the answer has no 'bypass_actors'.*Administration read"):
            oa.read_org(FakeApi(a), ORG)

    def test_bad_answers_fail_closed(self):
        cases = [(f"orgs/{ORG}/members?role=all&per_page=100", {"message": "x"}, "members: the answer is not a list"),
                 (f"orgs/{ORG}/members?role=admin&per_page=100", [{"id": 1}], "owners: an item has no login"),
                 (f"orgs/{ORG}/repos?type=all&per_page=100", [{"name": "x"}], "repository x: no visibility"),
                 (f"orgs/{ORG}/rulesets?per_page=100", [{"id": True}], "organization: a ruleset has no id"),
                 (f"orgs/{ORG}/rulesets/101", ["x"], "ruleset 101: the answer is not an object")]
        for path, value, msg in cases:
            with self.subTest(path=path):
                a = recorded("read-1"); a[path] = value
                with self.assertRaisesRegex(oa.ReadError, msg):
                    oa.read_org(FakeApi(a), ORG)
        a = recorded("read-1"); del a[f"repos/{ORG}/app/rulesets?includes_parents=false&per_page=100"]
        with self.assertRaisesRegex(oa.ReadError, "404"):
            oa.read_org(FakeApi(a), ORG)

    def test_a_last_read_of_another_kind_fails_closed(self):
        s = oa.read_org(FakeApi(recorded("read-1")), ORG)
        for bad in ({**s, "org": "other-org"}, {**s, "version": 2}, {**s, "owners": "x"}, {**s, "rulesets": {"k": 1}}, [], None):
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
        changed = found[2][2]
        self.assertIn("`bypass_actors`", changed)
        self.assertIn('"actor_type": "Integration"', changed)
        self.assertNotIn("updated_at", changed)   # 201 changed only in its times: no issue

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
        for text in ("`owner-one`", "Members: 3", "Repositories: 3 (2 private, 1 public)", "`org:101`", "`baseline-default-branch`"):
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
        [(_, _, detail)] = [f for f in oa.compare(self.one, two) if f[0] == "ruleset-changed"]
        self.assertLess(len(oa.body(["zintaen"], detail, "x", "y")), 65536)
        self.assertLess(len(oa.body(["zintaen"], "y" * 100000, "x", "y")), 65536)


class Run(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.addCleanup(lambda: __import__("shutil").rmtree(self.tmp, ignore_errors=True))
        self.env = unittest.mock.patch.dict(os.environ, {oa.READ_TOKEN_ENV: READ_TOKEN, oa.REPO_TOKEN_ENV: REPO_TOKEN,
                                                         "GITHUB_RUN_ID": "777", "GITHUB_SERVER_URL": "https://github.com"})
        self.env.start(); self.addCleanup(self.env.stop)

    def main(self, repo, org, ref=BRANCH):
        apis = {REPO_TOKEN: repo, READ_TOKEN: org}
        log = []
        code = oa.main(["--org", ORG, "--repo", REPO, "--ref", ref, "--workflow", WF, "--artifact", ART,
                        "--notify", "zintaen", "--out", str(self.tmp / "out")], make_api=lambda t: apis[t], log=log.append)
        return code, "\n".join(log)

    def saved(self):
        p = self.tmp / "out" / oa.STATE_FILE
        return json.loads(p.read_text()) if p.exists() else None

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

    def test_an_open_own_issue_for_the_same_change_is_not_opened_again(self):
        """Review of 2d119b94e, M-1, and its security review: a run that finds a change again opens no second issue when
        the issue that a good run opened for it is open, by BOT, with the same title, detail and body. A look-alike issue
        by another author, an edited issue, a pull request, or an issue the last read does not list does not stop it."""
        one = oa.read_org(FakeApi(recorded("read-1")), ORG)
        first = FakeApi(repo_answers([(55, good_run(900), state_zip(one))]))
        self.assertEqual(self.main(first, FakeApi(recorded("read-2")))[0], 0)
        posts = [b for _, b in first.posts]
        opened = self.saved()["opened"]
        self.assertEqual([(o["number"], o["title"]) for o in opened], [(k + 1, b["title"]) for k, b in enumerate(posts)])
        (self.tmp / "out" / oa.STATE_FILE).unlink()
        open_issues = [self.issue(1, posts[0]),                                              # own, not edited: stops
                       self.issue(2, posts[1], body=posts[1]["body"] + "\nedited"),         # edited
                       self.issue(3, posts[2], user={"login": "someone"}),                   # another author
                       self.issue(4, posts[3], pull_request={}),                              # a pull request
                       self.issue(50, posts[4], user={"login": "someone"}),                  # a look-alike, not listed
                       self.issue(51, posts[5])]                                              # by BOT, not listed
        repo = FakeApi(repo_answers([(55, good_run(900), state_zip({**one, "opened": opened}))], open_issues))
        repo.first = 100
        code, log = self.main(repo, FakeApi(recorded("read-2")))
        self.assertEqual(code, 0, log)
        self.assertEqual([b["title"] for _, b in repo.posts], [b["title"] for b in posts[1:]])
        self.assertIn("issue #1 is open for the same change", log)
        self.assertEqual([o["number"] for o in self.saved()["opened"]], [1] + list(range(100, 100 + len(posts) - 1)))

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
        for data in (state_zip(one, extra="other.txt"), b"not a zip", state_zip({**one, "org": "other-org"}),
                     state_zip({**one, "opened": [{"number": "1", "title": "t", "sha256": "x"}]})):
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
        self.assertNotIn(REPO_TOKEN, str(e.exception))


if __name__ == "__main__":
    unittest.main()
