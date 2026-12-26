"""Tests of the kit's scheduled update workflow (T-ENT01-04; spec REQ-UPD-01, AC-UPD-01; plan section 6 row UPD-01).

The run steps of sdd/tools/templates/kit-update.yml run as they are, on a fixture repository, against a registry test
double. Only two programs are doubles: `gh` records each call, and `python3 -I sdd/kit.py update` asks the test registry
in place of the public one. The tests show that a newer release makes one pull request that changes the pin and the
installer, that nothing is merged or installed, that the job is silent when no release is newer, and that a wrong, large
or false answer of the registry opens no pull request.

  python3 -m unittest sdd/tools/test_update_workflow.py
"""
import json, os, re, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kit
from test_kit_install import Fake, keygen, make_archive, sign, SSH_KEYGEN, TOKEN, REPO

TEMPLATE = (HERE / "templates/kit-update.yml").read_text(encoding="utf-8")
GIT_ENV = {**os.environ, "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1", "GIT_AUTHOR_NAME": "Kit Tester",
           "GIT_AUTHOR_EMAIL": "kit@example.invalid", "GIT_COMMITTER_NAME": "Kit Tester", "GIT_COMMITTER_EMAIL": "kit@example.invalid"}
OLD_INSTALLER = "# the installer of release 0.1.0\n"
# gh is a double of the GitHub CLI. It records each call and keeps the pull requests that `pr create` makes
GH = '''gh() {
  echo "$*" >> "$GH_LOG"
  case "$1 $2" in
    "pr list") cat "$GH_PRS" ;;
    "pr create") python3 -I -c 'import json, sys
f, a = sys.argv[1], sys.argv[2:]
prs = json.load(open(f)); head = a[a.index("--head") + 1]
prs.append({"number": len(prs) + 1, "state": "OPEN", "headRefName": head, "author": {"login": "app/github-actions"}, "isCrossRepository": False, "commits": [{}]})
json.dump(prs, open(f, "w"))' "$GH_PRS" "$@" ;;
    *) echo "gh $* is not a command of this workflow" >&2; return 1 ;;
  esac
}
python3() { if [ "$*" = "-I sdd/kit.py update" ]; then command python3 -I "$KIT_DRIVER" "$KIT_TOOL" "$KIT_URL"; else command python3 "$@"; fi; }
'''
# the committed command `kit.py update`, with the registry of the test in place of https://ghcr.io
DRIVER = '''import importlib.util, os, pathlib, sys
s = importlib.util.spec_from_file_location("kit", sys.argv[1]); kit = importlib.util.module_from_spec(s); s.loader.exec_module(kit)
reg = kit.Registry("ghcr.io/%s", os.environ["SDD_KIT_TOKEN"], base_url=sys.argv[2])
kit.make_registry = lambda package: reg
kit.__file__ = str(pathlib.Path("sdd/kit.py").resolve())
sys.exit(kit.main(["update"]))
''' % REPO


def job(name):
    """The text of one job of the template."""
    return re.split(r"\n  (?=\w+:\n)", TEMPLATE.split("\njobs:\n")[1])[["check", "propose"].index(name)]


def script(step):
    """The run script of the step, as the runner gives it to bash."""
    part = TEMPLATE[TEMPLATE.index("- name: " + step):].split("        run: |\n", 1)[1]
    lines = []
    for l in part.splitlines():
        if l.strip() and not l.startswith("          "): break
        lines.append(l[10:])
    return "\n".join(lines).replace("@@BRANCH@@", "main") + "\n"


@unittest.skipUnless(SSH_KEYGEN, "ssh-keygen is needed to sign test releases")
class UpdateWorkflow(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.keys = tempfile.mkdtemp()
        cls.key, cls.pub = keygen(cls.keys, "release")
        cls.other, _ = keygen(cls.keys, "other")
        cls.releases = {v: make_archive({kit.INSTALLER_MEMBER: f"# the installer of release {v}\n".encode()}, version=v) for v in ("0.1.0", "0.2.0", "0.3.0")}

    @classmethod
    def tearDownClass(cls): shutil.rmtree(cls.keys)

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp()); self.fake = Fake(); self.runs = iter(range(100, 200))
        self.origin = self.tmp / "origin"; (self.origin / "sdd").mkdir(parents=True)
        self.git(self.origin, "init", "-q", "-b", "main")
        self.publish("0.1.0")
        (self.origin / "sdd/sdd.toml").write_text(f'[kit]\npackage = "ghcr.io/{REPO}"\nversion = "0.1.0"\nsha256 = "{kit._sha256(self.releases["0.1.0"])}"\nsigner = "{self.pub}"\n')
        (self.origin / "sdd/kit.py").write_text(OLD_INSTALLER); (self.origin / "README.md").write_text("a project\n")
        self.git(self.origin, "add", "-A"); self.git(self.origin, "commit", "-q", "-m", "the project")
        self.main = self.git(self.origin, "rev-parse", "main")
        self.prs = self.tmp / "prs.json"; self.prs.write_text("[]")
        self.log = self.tmp / "gh.log"; self.log.write_text("")
        (self.tmp / "driver.py").write_text(DRIVER)

    def tearDown(self): self.fake.close(); shutil.rmtree(self.tmp)

    def git(self, cwd, *a):
        return subprocess.run(["git", *a], cwd=cwd, check=True, env=GIT_ENV, capture_output=True, text=True).stdout.strip()

    def publish(self, v, key=None): self.fake.publish(v, self.releases[v], sign(self.keys, key or self.key, self.releases[v]))

    def bash(self, step, work, env):
        r = subprocess.run(["bash", "-c", GH + script(step)], cwd=work, env=env, capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr

    def workflow(self):
        """One run of the workflow: both jobs, each in its own checkout. Returns (exit code, output)."""
        temp = self.tmp / "runner"; shutil.rmtree(temp, ignore_errors=True); temp.mkdir()
        out = temp / "output"; out.write_text("")
        env = {**GIT_ENV, "RUNNER_TEMP": str(temp), "GITHUB_OUTPUT": str(out), "GH_LOG": str(self.log), "GH_PRS": str(self.prs), "SDD_KIT_TOKEN": TOKEN,
               "KIT_TOOL": str(HERE / "kit.py"), "KIT_DRIVER": str(self.tmp / "driver.py"), "KIT_URL": self.fake.url,
               "GITHUB_RUN_ID": str(next(self.runs)), "GITHUB_RUN_ATTEMPT": "1"}
        def checkout(name):
            work = self.tmp / name; shutil.rmtree(work, ignore_errors=True)
            self.git(self.tmp, "clone", "-q", "--branch", "main", self.origin.as_uri(), str(work)); return work
        self.check_dir = checkout("check")
        code, said = self.bash("Newer release, verified with the pinned signer", self.check_dir, env)
        if code or "changed=true" not in out.read_text().splitlines(): return code, said
        code, more = self.bash("Open the pull request", checkout("propose"), env)
        return code, said + more

    def branches(self): return self.git(self.origin, "for-each-ref", "--format=%(refname:short)", "refs/heads").splitlines()
    def calls(self): return self.log.read_text().splitlines()

    def test_a_newer_release_opens_one_pull_request_and_nothing_is_merged_or_installed(self):
        self.publish("0.2.0")
        code, said = self.workflow()
        self.assertEqual(code, 0, said)
        self.assertEqual([c.split(" --")[0] for c in self.calls()], ["pr list", "pr create"])
        [head] = [b for b in self.branches() if b != "main"]
        self.assertEqual(self.git(self.origin, "rev-parse", "main"), self.main)   # the working branch did not move
        self.assertEqual(self.git(self.origin, "rev-parse", f"{head}~1"), self.main)
        self.assertEqual(self.git(self.origin, "diff", "--name-only", "main", head).split(), ["sdd/kit.py", "sdd/sdd.toml"])
        pin = self.git(self.origin, "show", f"{head}:sdd/sdd.toml")
        self.assertIn('version = "0.2.0"', pin); self.assertIn(kit._sha256(self.releases["0.2.0"]), pin); self.assertIn(self.pub, pin)
        self.assertEqual(self.git(self.origin, "show", f"{head}:sdd/kit.py"), "# the installer of release 0.2.0")
        self.assertFalse((self.check_dir / ".sdd").exists())   # the release is verified, never unpacked
        # the next scheduled run finds the pull request and opens no second one
        code, said = self.workflow()
        self.assertEqual(code, 0, said); self.assertIn("already proposes these verified files", said)
        self.assertEqual(len(json.loads(self.prs.read_text())), 1); self.assertEqual(len(self.branches()), 2)
        self.assertEqual(self.git(self.origin, "rev-parse", "main"), self.main)

    def test_no_newer_release_opens_nothing(self):
        code, said = self.workflow()
        self.assertEqual((code, said.strip()), (0, "up to date"))
        self.assertEqual((self.calls(), self.branches()), ([], ["main"]))

    def test_a_false_or_wrong_answer_opens_nothing(self):
        def refused(*needles):
            code, said = self.workflow()
            self.assertNotEqual(code, 0, said)   # the scheduled run fails, so a person sees it
            for n in needles: self.assertIn(n, said)
            self.assertEqual((self.calls(), self.branches()), ([], ["main"]))
        self.publish("0.2.0", key=self.other)   # a release that another key signed
        refused("release 0.2.0 refused", "no newer release verifies")
        self.fake.tags.append("0.9.0")   # a tag with no release under it
        refused("release 0.9.0 refused")
        self.fake.tags[:] = ["x" * (kit.MANIFEST_MAX + 1)] * 2   # a tag list above the size limit
        refused("exceeds")
        self.fake.close(); refused("cannot reach"); self.fake = Fake()

    def test_the_newest_release_that_verifies_is_proposed(self):
        self.publish("0.2.0"); self.publish("0.3.0", key=self.other)
        code, said = self.workflow()
        self.assertEqual(code, 0, said); self.assertIn("release 0.3.0 refused", said)
        self.assertEqual([c for c in self.calls() if "create" in c and "sdd: kit 0.2.0" in c], self.calls()[1:])

    def test_the_workflow_is_scheduled_and_no_job_can_merge_or_install(self):
        self.assertRegex(TEMPLATE, r'\n  schedule:\n    - cron: "\d+ \d+ \* \* \d"\n')
        commands = [l.strip() for l in TEMPLATE.splitlines() if not l.lstrip().startswith("#")]
        text = "\n".join(commands)
        self.assertEqual(sorted(set(re.findall(r"\bgh (\w+ \w+)", text))), ["pr create", "pr list"])
        self.assertNotRegex(text, r"--auto\b|--admin\b|\bgit merge\b|kit\.py install|sdd_init")
        self.assertEqual(re.findall(r"\bgit push (.*)", text), ['--force-with-lease="refs/heads/$branch:" origin "refs/heads/$branch"', '-q origin --delete "$branch" || true   # the branch this run created; the next run starts afresh'])
        # the job with the registry token cannot write to the repository, and the job that writes has no registry token
        self.assertRegex(job("check"), r"permissions:\n      contents: read\n      packages: read\n    \w")
        self.assertNotIn("SDD_KIT_TOKEN", job("propose"))


if __name__ == "__main__":
    unittest.main()
