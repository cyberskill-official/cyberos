#!/usr/bin/env python3
"""The whole sequence of AC-MOD-07 on a fixture project with a fake code host (T-KITOFF01-03; plan §6 row MOD-07,
plan §23; REQ-KITOFF-01 to -07).

The fixture project (fixtures/kit-off/) is scaffolded in a temporary directory by the pinned kit release's own
sdd_init.py, in the installed form: sdd/kit.py and the pin are committed, the tools live in the git-ignored .sdd/kit/.
The release is this directory's tools laid out as kit_release.py ships them. Each install step runs as written, and the
installer it names runs as itself (its arguments, its reading of the pin and of the off setting); only fetching and
verifying the release is faked (copied), because the registry and the signature are kit.py's own tests
(test_kit_install.py), not this one's.

The fake code host keeps a bare repository, the pull requests with their authors and reviews, and runs the three
workflow files the kit wrote into the project, as committed there: each run checks out what GitHub would (the merge
of a pull request for `gate`, the base branch with its whole history and the sparse checkout for `review-evidence`,
the pushed commit for a push, the working branch for the update job), then runs every step's own `run:` script under
bash with the step's `if:`, `env:` and `${{ }}` expressions evaluated, GITHUB_OUTPUT and GITHUB_ENV carried to
the steps after it, a `gh` stub that answers the reviews and logs
every call, and `python3` the interpreter running this test (`python3 <kit.py> install` runs that kit.py with the
fetch faked). `uses:` steps are what the host does itself.

The sequence: the pull request that turns the kit off is judged with the kit on (non-exempt author: fails without an
approval, passes with one; exempt author: passes with none; the agent account: fails without an approval, passes with
one, T-MERGE01-03) and merges; the update job opens no pull request; a pull
request that breaks a records rule passes `gate` and `review-evidence` with no approval, both logs naming the commit
that turned the kit off, and merges; each protected change (a [kit] pin key, sdd/kit.py, each of the three workflow
files, an [enforcement], [roles] and [review] value, custody.baselines, approved.paths) still fails `review-evidence`
without an approval and passes with one, for a non-exempt and an exempt author; while off, a change of any workflow file
under .github/workflows/ fails without an approval for every author, the agent account included, and a dangerous change
of the agent account fails without an approval (T-MERGE01-03); a pull request that would merge an
sdd/sdd.toml kit.py refuses (off = false, a broken pin) fails `review-evidence` even approved; a pull request opened
while off passes both; the pull request that turns the kit on again changes only the off setting and passes with no
approval; the first push after its merge runs every check and fails on the broken row, and the pull request opened
while off, re-run, is checked in full by both. Before turning on: a .gitattributes line that re-encodes sdd/kit.py in
the checkout, which needs no approval while off, leaves `review-evidence` and `gate` installing as before (they copy
the base commit's files); and an sdd/sdd.toml kit.py refuses, merged past the checks as an admin merge would, stops a
real `kit.py install` and every later run of both checks, the repairing pull request's included. The `review-evidence` checkout is a partial clone (--filter=blob:none),
as actions/checkout makes one for a sparse checkout. Every record, the pin and the installer are compared byte for byte, and no run writes a file.

  python3 -m unittest sdd/tools/test_kit_off.py
  SDD_FORCE_TOML_FALLBACK=1 python3 -m unittest sdd/tools/test_kit_off.py   # as on Python 3.10 (no tomllib)

Python 3.10+, standard library only; needs git and bash.
"""
import contextlib, json, os, re, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
KIT_REPO = HERE.parents[1]
FIXTURE = HERE / "fixtures" / "kit-off"
sys.path.insert(0, str(HERE))
import sdd_config, sdd_init

PROJECT = json.loads((FIXTURE / "project.json").read_text(encoding="utf-8"))
BROKEN_ROW = (FIXTURE / "broken-row.md").read_text(encoding="utf-8")
PIN, LOGINS, OFF = PROJECT["pin"], PROJECT["logins"], PROJECT["off_line"]
EXEMPT, WRITER, APPROVER = LOGINS["exempt"], LOGINS["non_exempt"], LOGINS["approver"]
# the agent account (REQ-MERGE-01, T-MERGE01-03): exempt, and [roles] agent_account; APPROVER's approval stands for
# Stephen's (an account in [review] approvers other than the author)
AGENT = "kit-agent"
GIT_ID = ["-c", "user.name=kit-off-test", "-c", "user.email=kit-off@test.invalid", "-c", "commit.gpgsign=false",
          "-c", "init.defaultBranch=main", "-c", "core.hooksPath=/dev/null"]
WORKFLOWS = ("sdd-gate.yml", "review-evidence.yml", "kit-update.yml")   # the three an installed kit writes


def git(cwd, *args, check=True):
    r = subprocess.run(["git", *GIT_ID, *args], cwd=cwd, capture_output=True, text=True, timeout=120)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} in {cwd}: {r.stdout}{r.stderr}")
    return r.stdout.strip()


# --- the workflow files, read as GitHub reads the subset the kit's templates use ----------------------------------------
def _indent(line):
    return len(line) - len(line.lstrip(" "))


def _value(text):   # a scalar after "key:", without a trailing comment
    text = text.strip()
    if text.startswith(("'", '"')): return text[1:text.index(text[0], 1)]
    return re.sub(r"\s+#.*$", "", text)


def parse_workflow(text):
    """{job: {"if", "needs", "outputs": {k: expr}, "steps": [{"name", "id", "if", "uses", "env": {}, "run"}]}}"""
    lines = text.splitlines()
    i = lines.index("jobs:") + 1
    jobs, job, step, n = {}, None, None, len(lines)
    while i < n:
        line = lines[i]
        if not line.strip() or line.lstrip().startswith("#"): i += 1; continue
        ind = _indent(line)
        if ind == 2:
            job = jobs.setdefault(line.strip().rstrip(":"), {"if": None, "needs": None, "outputs": {}, "steps": []}); step = None
        elif ind == 4 and job is not None:
            key, _, rest = line.strip().partition(":")
            if key in ("if", "needs"): job[key] = _value(rest)
            elif key == "outputs":
                i += 1
                while i < n and (not lines[i].strip() or _indent(lines[i]) >= 6):
                    if lines[i].strip(): k, _, v = lines[i].strip().partition(":"); job["outputs"][k] = v.strip()
                    i += 1
                continue
        elif ind == 6 and line.lstrip().startswith("- "):
            step = {"name": None, "id": None, "if": None, "uses": None, "env": {}, "run": None}
            job["steps"].append(step)
            lines[i] = " " * 8 + line.lstrip()[2:]   # the first key, read below like the others
            continue
        elif ind == 8 and step is not None:
            key, _, rest = line.strip().partition(":")
            if key in ("name", "id", "if", "uses"): step[key] = _value(rest)
            elif key == "env":
                i += 1
                while i < n and (not lines[i].strip() or _indent(lines[i]) >= 10):
                    if lines[i].strip() and not lines[i].lstrip().startswith("#"):
                        k, _, v = lines[i].strip().partition(":"); step["env"][k] = v.strip()
                    i += 1
                continue
            elif key == "run":
                if rest.strip() == "|":
                    body, i = [], i + 1
                    while i < n and (not lines[i].strip() or _indent(lines[i]) >= 10):
                        body.append(lines[i][10:]); i += 1
                    step["run"] = "\n".join(body).rstrip("\n") + "\n"
                    continue
                step["run"] = rest.strip() + "\n"
        i += 1
    return jobs


def evaluate(expr, ctx):
    """A `${{ }}` expression of the subset the templates use: always(), ==, !=, ||, 'literals' and context paths."""
    expr = expr.strip()
    if expr == "always()": return True
    for op in ("!=", "=="):
        if op in expr:
            a, b = (evaluate(x, ctx) for x in expr.split(op, 1))
            return (str(a) == str(b)) == (op == "==")
    if "||" in expr:
        v = ""
        for part in expr.split("||"):
            v = evaluate(part, ctx)
            if v: return v
        return v
    if expr.startswith("'") and expr.endswith("'"): return expr[1:-1]
    cur = ctx
    for k in expr.split("."):
        cur = cur.get(k, "") if isinstance(cur, dict) else ""
    return cur


def expand(text, ctx):
    return re.sub(r"\$\{\{(.*?)\}\}", lambda m: str(evaluate(m.group(1), ctx)), text)


class Run:
    """One workflow run: passed, its log, each step's outcome by name, and the files of its checkout before and after."""
    def __init__(self, workflow, event):
        self.workflow, self.event, self.log, self.outcomes, self.passed = workflow, event, [], {}, True
        self.before = self.after = None

    @property
    def text(self): return "\n".join(self.log)

    def __repr__(self): return f"<{self.workflow} {self.event} passed={self.passed}>\n{self.text[-3000:]}"


# --- the fake code host ------------------------------------------------------------------------------------------------
INSTALL_STEP = {"gate": "Install the pinned SDD kit (the base branch's pin and installer on a pull request)",
                "review-evidence": "Install the pinned SDD kit (the base branch's, or the adopting pull request's)"}
# no run reaches a network: a proxy nobody listens on, and the gh stub below
NO_NETWORK = {"HTTPS_PROXY": "http://127.0.0.1:9", "HTTP_PROXY": "http://127.0.0.1:9", "https_proxy": "http://127.0.0.1:9",
              "http_proxy": "http://127.0.0.1:9", "ALL_PROXY": "http://127.0.0.1:9", "NO_PROXY": "", "no_proxy": ""}
GH_STUB = r"""#!/bin/bash
# the code host's API as review_evidence.py and the update job call it: reviews and commits of a pull request, nothing else
printf '%s\n' "$*" >> "$FAKE_GH/calls"
if [ "$1 $2" = "api --paginate" ]; then
  case "$3" in
    "repos/$FAKE_REPO/pulls/"*/reviews) n=${3#repos/$FAKE_REPO/pulls/}; n=${n%/reviews}; cat "$FAKE_GH/reviews-$n.jsonl"; exit 0 ;;
    "repos/$FAKE_REPO/pulls/"*/commits\?per_page=100) n=${3#repos/$FAKE_REPO/pulls/}; n=${n%/commits*}; cat "$FAKE_GH/commits-$n.jsonl"; exit 0 ;;
  esac
fi
echo "fake gh: not answered: $*" >&2
exit 1
"""
# python3 for the steps: `python3 [-I] <path>/kit.py install ...` runs FAKE_INSTALL with that kit.py, anything else runs
PYTHON_STUB = r"""#!/bin/bash
a=("$@"); i=0
[ "${a[0]:-}" = "-I" ] && i=1
if [[ "${a[$i]:-}" == *kit.py && "${a[$((i+1))]:-}" == install ]]; then exec "$FAKE_PYTHON" -I -B "$FAKE_INSTALL" "${a[@]:$i}"; fi
exec "$FAKE_PYTHON" "$@"
"""
# `kit.py install` with the registry faked: the installer named runs as itself (its arguments, find_root, read_pin), and
# only fetching and verifying the release is replaced by a copy of the release built for the pin
FAKE_INSTALL = r'''import importlib.util, json, os, shutil, sys
from pathlib import Path
spec = importlib.util.spec_from_file_location("kit", sys.argv[1])
kit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(kit)
def install(root, pin):
    want = json.loads(os.environ["FAKE_PIN"])
    if pin != {k: want[k] for k in kit._PIN_KEYS}:
        raise kit.KitError(f"fake registry: no release {pin['version']} with sha256 {pin['sha256']}")
    shutil.copytree(os.environ["FAKE_RELEASE"], Path(root) / kit.KIT_DIR)
    return f"installed {pin['version']} (fake registry)"
kit.install = install
sys.exit(kit.main(sys.argv[2:]))
'''


class Host:
    def __init__(self, tmp):
        self.tmp, self.n = tmp, 0
        self.origin = tmp / "origin.git"
        self.dev = tmp / "dev"
        self.gh = tmp / "gh"; self.gh.mkdir()
        self.bin = tmp / "bin"; self.bin.mkdir()
        (self.bin / "gh").write_text(GH_STUB); (self.bin / "gh").chmod(0o755)
        (self.bin / "python3").write_text(PYTHON_STUB); (self.bin / "python3").chmod(0o755)
        (tmp / "fake_install.py").write_text(FAKE_INSTALL)
        (self.gh / "calls").write_text("")
        self.prs, self.runs = {}, 0
        self.release = tmp / "release" / ".sdd" / "kit"
        self.build_release()

    # the pinned release, as kit_release.py lays it out and kit.py install unpacks it under .sdd/kit/
    def build_release(self):
        tools = self.release / "sdd/tools"
        tools.mkdir(parents=True)
        for t in sdd_init.TOOLS + [sdd_init.INSTALLER]:
            if not t.startswith("test_"): shutil.copy2(HERE / t, tools / t)
        shutil.copytree(HERE / "templates", tools / "templates", ignore=shutil.ignore_patterns("__pycache__"))
        (tools / sdd_init.SIGNER).write_text(PIN["signer"] + "\n", encoding="utf-8")
        (tools / "kit-version").write_text(PIN["version"] + "\n", encoding="utf-8")
        for w in sdd_init.WORKFLOWS:
            (self.release / ".github/workflows").mkdir(parents=True, exist_ok=True)
            shutil.copy2(KIT_REPO / ".github/workflows" / w, self.release / ".github/workflows" / w)
        (self.release / "docs/guide").mkdir(parents=True)
        shutil.copy2(KIT_REPO / "docs/guide/kit.md", self.release / "docs/guide/kit.md")
        (self.release / ".installed").write_text(json.dumps({k: PIN[k] for k in ("package", "version", "sha256")}) + "\n")

    def scaffold(self):
        """The fixture project, scaffolded by the release's own sdd_init.py and pushed as the working branch."""
        work = self.tmp / "scaffold"
        v = PROJECT["values"]
        flags = []
        for name, value in v.items(): flags += [sdd_init.FLAGS[name], value]
        r = subprocess.run([sys.executable, "-B", str(self.release / "sdd/tools/sdd_init.py"), "init", str(work), "--no-input", *flags],
                           capture_output=True, text=True, timeout=300, env=self.env())
        if r.returncode != 0: raise RuntimeError(f"sdd_init init failed:\n{r.stdout}{r.stderr}")
        # the agent account: exempt, and named by [roles] agent_account (the scaffold has no flag for it)
        cfg = work / "sdd/sdd.toml"
        text = cfg.read_text(encoding="utf-8")
        exempt = f'approval_optional_authors = ["{EXEMPT}"]'
        if text.count(exempt) != 1 or text.count("\n[roles]\n") != 1: raise RuntimeError("fixture: unexpected sdd/sdd.toml")
        text = text.replace(exempt, f'approval_optional_authors = ["{EXEMPT}", "{AGENT}"]')
        cfg.write_text(text.replace("\n[roles]\n", f'\n[roles]\nagent_account = "{AGENT}"\n'), encoding="utf-8")
        git(self.tmp, "init", "-q", "--bare", "-b", "main", str(self.origin))
        git(self.origin, "config", "uploadpack.allowFilter", "true")   # the partial clone of a sparse checkout
        git(work, "init", "-q", "-b", "main")
        git(work, "add", "-A"); git(work, "commit", "-q", "-m", "sdd: kit")
        git(work, "push", "-q", str(self.origin), "main")
        git(self.tmp, "clone", "-q", str(self.origin), str(self.dev))
        return work

    def env(self, extra=None):
        env = {k: v for k, v in os.environ.items()
               if not (k.startswith(("GITHUB_", "SDD_", "RUNNER_")) and k != "SDD_FORCE_TOML_FALLBACK")}
        env.update({"PATH": f"{self.bin}{os.pathsep}{os.environ.get('PATH', '')}", "FAKE_GH": str(self.gh),
                    "FAKE_REPO": PROJECT["repository"], "GIT_CONFIG_NOSYSTEM": "1", "PYTHONDONTWRITEBYTECODE": "1",
                    "FAKE_PYTHON": sys.executable, "FAKE_INSTALL": str(self.tmp / "fake_install.py"),
                    "FAKE_RELEASE": str(self.release), "FAKE_PIN": json.dumps(PIN), **NO_NETWORK})
        env.update(extra or {})
        return env

    # --- branches and pull requests
    def main_sha(self): return git(self.origin, "rev-parse", "main")

    def show(self, rev, path):
        r = subprocess.run(["git", "show", f"{rev}:{path}"], cwd=self.origin, capture_output=True, timeout=60)
        return r.stdout if r.returncode == 0 else None

    def branch(self, name, edits, base="main"):
        """A branch with one commit from `base`: edits {path: text, bytes, None (delete) or a callable(old text) -> text}."""
        git(self.dev, "fetch", "-q", "origin")
        git(self.dev, "checkout", "-q", "-B", name, f"origin/{base}")
        for rel, new in edits.items():
            p = self.dev / rel
            if new is None: p.unlink(); continue
            if callable(new): new = new(p.read_text(encoding="utf-8"))
            p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(new if isinstance(new, bytes) else new.encode("utf-8"))
        git(self.dev, "add", "-A"); git(self.dev, "commit", "-q", "-m", name)
        git(self.dev, "push", "-q", "-f", "origin", f"{name}:{name}")
        return git(self.dev, "rev-parse", "HEAD")

    def branch_removing_attributes(self, name):
        """A branch with one commit from main that deletes .gitattributes. Done in the index alone: with the file gone
        from the working tree, `git add -A` could take the dev clone's re-encoded sdd/kit.py for a change."""
        git(self.dev, "fetch", "-q", "origin")
        git(self.dev, "checkout", "-q", "-B", name, "origin/main")
        git(self.dev, "rm", "-q", "--cached", ".gitattributes"); git(self.dev, "commit", "-q", "-m", name)
        git(self.dev, "push", "-q", "-f", "origin", f"{name}:{name}")
        (self.dev / ".gitattributes").unlink()
        (self.dev / "sdd/kit.py").unlink(); git(self.dev, "checkout", "--", "sdd/kit.py")   # as committed again
        return git(self.dev, "rev-parse", "HEAD")

    def open_pr(self, author, branch):
        self.n += 1
        head = git(self.origin, "rev-parse", branch)
        git(self.origin, "update-ref", f"refs/pull/{self.n}/head", head)
        self.prs[self.n] = {"author": author, "branch": branch, "head": head, "reviews": [], "state": "open"}
        return self.n

    def review(self, n, login, state="APPROVED", commit=None):
        self.prs[n]["reviews"].append({"user": {"login": login, "type": "User"}, "state": state, "body": "",
                                       "commit_id": commit or self.prs[n]["head"]})

    def merge(self, n):
        pr = self.prs[n]
        work = self.tmp / f"merge-{n}"
        git(self.tmp, "clone", "-q", str(self.origin), str(work))
        git(work, "merge", "-q", "--no-ff", "-m", f"Merge pull request #{n} from {pr['branch']}", pr["head"])
        git(work, "push", "-q", "origin", "main")
        pr["state"] = "merged"
        shutil.rmtree(work)
        return self.main_sha()

    # --- runs
    def checkout(self, ref=None, merge=None, sparse=None):
        self.runs += 1
        d = self.tmp / f"run-{self.runs}"
        if sparse:   # actions/checkout with sparse-checkout makes a partial clone: blobs are fetched when read
            git(self.tmp, "clone", "-q", "--no-checkout", "--filter=blob:none", self.origin.as_uri(), str(d))
            git(d, "sparse-checkout", "set", "--no-cone", *sparse)
        else:
            git(self.tmp, "clone", "-q", "--no-checkout", str(self.origin), str(d))
        git(d, "checkout", "-q", "--detach", ref)
        if merge:   # refs/pull/N/merge: the head merged into the base
            git(d, "merge", "-q", "--no-ff", "-m", "merge", merge)
        return d

    def pr_context(self, n, base=None):
        pr = self.prs[n]
        base = base or self.main_sha()
        return {"event_name": "pull_request", "base_ref": "main", "repository": PROJECT["repository"], "token": "fake-token",
                "event": {"pull_request": {"number": str(n), "user": {"login": pr["author"]},
                                           "base": {"ref": "main", "sha": base}, "head": {"sha": pr["head"]}}}}

    def gate_pr(self, n, base=None):
        """`base`: the base commit the event recorded (a re-run keeps it; the gate's kit step reads the branch's tip)."""
        ctx = self.pr_context(n, base)
        co = self.checkout(ctx["event"]["pull_request"]["base"]["sha"], merge=self.prs[n]["head"])
        ctx["sha"] = git(co, "rev-parse", "HEAD")
        return self.run("sdd-gate.yml", "gate", ctx, co, extra={"GITHUB_BASE_REF": "main"})

    def gate_push(self, before=None):
        """`before`: github.event.before, the branch's tip before the push (all zeros for a push that creates it)."""
        sha = self.main_sha()
        co = self.checkout(sha)
        return self.run("sdd-gate.yml", "gate", {"event_name": "push", "sha": sha, "repository": PROJECT["repository"],
                                                 "token": "fake-token", "event": {"before": before} if before else {}}, co)

    def review_evidence(self, n):
        ctx = self.pr_context(n)
        ctx["sha"] = ctx["event"]["pull_request"]["base"]["sha"]
        with open(self.gh / f"reviews-{n}.jsonl", "w", encoding="utf-8") as f:
            for rv in self.prs[n]["reviews"]: f.write(json.dumps(rv) + "\n")
        # the pull request's commits, each the author's own signed commit (REQ-MERGE-02), and the event's count of them
        author = self.prs[n]["author"]
        shas = git(self.origin, "rev-list", "--reverse", f"{self.main_sha()}..{self.prs[n]['head']}").split()
        with open(self.gh / f"commits-{n}.jsonl", "w", encoding="utf-8") as f:
            for sha in shas:
                f.write(json.dumps({"sha": sha, "commit": {"verification": {"verified": True}},
                                    "author": {"login": author}, "committer": {"login": author}}) + "\n")
        event = self.gh / f"event-{n}.json"
        event.write_text(json.dumps({"pull_request": {**ctx["event"]["pull_request"], "commits": len(shas)}}), encoding="utf-8")
        co = self.checkout("origin/main", sparse=["/sdd/kit.py", "/sdd/sdd.toml"])   # ref: base.ref, fetch-depth 0
        return self.run("review-evidence.yml", "review-evidence", ctx, co, extra={"GITHUB_EVENT_PATH": str(event)})

    def update_job(self):
        sha = self.main_sha()
        co = self.checkout(sha)
        return self.run("kit-update.yml", None, {"event_name": "schedule", "sha": sha, "repository": PROJECT["repository"],
                                                 "token": "fake-token", "event": {}}, co)

    def run(self, workflow, only_job, github, co, extra=None):
        """Run the workflow file in the checkout `co`, as GitHub reads it: from the pull request's head on a pull request
        (its merge ref; the base changes no workflow file in this sequence), else from the commit run."""
        rev = github["event"]["pull_request"]["head"]["sha"] if github["event"].get("pull_request") else github["sha"]
        jobs = parse_workflow(self.show(rev, f".github/workflows/{workflow}").decode("utf-8"))
        run = Run(workflow, github["event_name"])
        temp = self.tmp / f"runner-{self.runs}"; temp.mkdir()
        run.before = tree(co)
        needs = {}
        for name, job in jobs.items():
            if only_job and name != only_job: continue
            ctx = {"github": github, "secrets": {}, "steps": {}, "runner": {"temp": str(temp)}, "needs": needs}
            if job["if"] and not evaluate(job["if"], ctx):
                run.outcomes[f"job:{name}"] = "skipped"; run.log.append(f"== job {name}: skipped"); continue
            if job["needs"] and any(needs.get(j, {}).get("result") != "success" for j in re.findall(r"[\w-]+", job["needs"])):
                run.outcomes[f"job:{name}"] = "skipped"; continue
            failed, job_env = False, {}   # job_env: what the steps wrote to GITHUB_ENV, for the steps after them
            for i, st in enumerate(job["steps"]):
                label = st["name"] or st["uses"] or f"step {i}"
                cond = st["if"]
                go = (not failed or (cond and "always()" in cond)) and (not cond or bool(evaluate(cond, ctx)))
                if not go:
                    run.outcomes[label] = "skipped"; run.log.append(f"-- {label}: skipped"); continue
                if st["uses"]:   # checkout, artifacts: what the host does itself
                    run.outcomes[label] = "host"; continue
                out_file = temp / f"output-{i}"; out_file.write_text("")
                env_file = temp / f"env-{i}"; env_file.write_text("")
                script = temp / f"step-{i}.sh"; script.write_text(expand(st["run"], ctx))
                env = self.env({"GITHUB_OUTPUT": str(out_file), "GITHUB_ENV": str(env_file), "RUNNER_TEMP": str(temp),
                                "GITHUB_SHA": github["sha"], "GITHUB_EVENT_NAME": github["event_name"],
                                "GITHUB_REPOSITORY": github["repository"], **(extra or {}), **job_env,
                                **{k: str(expand(v, ctx)) for k, v in st["env"].items()}})
                r = subprocess.run(["bash", "--noprofile", "--norc", "-eo", "pipefail", str(script)], cwd=co, env=env,
                                   capture_output=True, text=True, timeout=600)
                run.log.append(f"-- {label}: exit {r.returncode}\n{r.stdout}{r.stderr}")
                outputs = github_file(out_file)
                job_env.update(github_file(env_file))
                if st["id"]: ctx["steps"][st["id"]] = {"outputs": outputs}
                run.outcomes[label] = "success" if r.returncode == 0 else "failure"
                if r.returncode != 0: failed = True
            needs[name] = {"result": "failure" if failed else "success",
                           "outputs": {k: expand(v, ctx) for k, v in job["outputs"].items()}}
            run.outcomes[f"job:{name}"] = needs[name]["result"]
            if failed: run.passed = False
        run.after = tree(co)
        return run


def github_file(path):
    """A GITHUB_OUTPUT or GITHUB_ENV file: NAME=value lines and NAME<<DELIMITER blocks."""
    out, lines = {}, path.read_text(encoding="utf-8").splitlines()
    i = 0
    while i < len(lines):
        line = lines[i]
        if "<<" in line and ("=" not in line or line.index("<<") < line.index("=")):
            name, delim = line.split("<<", 1)
            body, i = [], i + 1
            while i < len(lines) and lines[i] != delim: body.append(lines[i]); i += 1
            out[name] = "\n".join(body)
        elif "=" in line:
            name, value = line.split("=", 1); out[name] = value
        i += 1
    return out


def tree(root):
    """Every file of a checkout (and of its installed kit), by bytes; git's own files, bytecode and the read-only view's
    output (sdd_view.py --out sdd-view/, the gate's artifact) left out."""
    out = {}
    for p in sorted(root.rglob("*")):
        rel = p.relative_to(root).as_posix()
        if p.is_dir() or rel.startswith((".git/", "sdd-view/")) or "__pycache__" in rel: continue
        out[rel] = p.read_bytes()
    return out


def kept(host, rev):
    """What AC-MOD-07 keeps byte for byte, as committed at `rev`: every record, the pin, the installer."""
    files = git(host.origin, "ls-tree", "-r", "--name-only", rev, "--", "sdd/records").splitlines()
    out = {f: host.show(rev, f) for f in files}
    toml = host.show(rev, "sdd/sdd.toml").decode("utf-8")
    out["[kit] pin"] = "".join(l for l in toml.splitlines(keepends=True)
                               if re.match(r"\s*(package|version|sha256|signer)\s*=", l) and l in kit_table(toml)).encode()
    out["sdd/kit.py"] = host.show(rev, "sdd/kit.py")
    return out


def kit_table(toml):
    return toml.split("\n[kit]\n", 1)[1].split("\n[", 1)[0] + "\n"


# --- the protected changes of AC-MOD-07 (proposal 35, REQ-KITOFF-03) ---------------------------------------------------
ATTRIBUTES = "sdd/kit.py working-tree-encoding=UTF-16\n"   # a checkout of sdd/kit.py is UTF-16: python3 cannot run it


def _sub(old, new):
    def f(text):
        if old not in text: raise AssertionError(f"fixture: {old!r} not in the file")
        return text.replace(old, new, 1)
    return f


PROTECTED = {
    "pin key": {"sdd/sdd.toml": _sub(f'version = "{PIN["version"]}"', 'version = "1.2.4"')},
    "installer": {"sdd/kit.py": lambda t: t + "# changed\n"},
    "gate workflow": {".github/workflows/sdd-gate.yml": lambda t: t + "# changed\n"},
    "review workflow": {".github/workflows/review-evidence.yml": lambda t: t + "# changed\n"},
    "update workflow": {".github/workflows/kit-update.yml": lambda t: t + "# changed\n"},
    "enforcement value": {"sdd/sdd.toml": _sub("live_session_hours = 6", "live_session_hours = 9")},
    "roles value": {"sdd/sdd.toml": _sub('evidence_reviewer = "Kit Reviewer"', 'evidence_reviewer = "Other Reviewer"')},
    "review value": {"sdd/sdd.toml": _sub('approvers = ["kit-owner", "kit-reviewer"]', 'approvers = ["kit-owner", "kit-reviewer", "kit-writer"]')},
    "custody.baselines": {"sdd/sdd.toml": _sub("baselines = []", 'baselines = [{version = "v0.1", path = "docs/b.md"}]')},
    "approved.paths": {"sdd/sdd.toml": _sub('"sdd/tasks"]', '"sdd/tasks", "docs/approved"]')},
}


VIEW_STEP = "Read-only view of the records (sdd_view.py)"


@contextlib.contextmanager
def broken_view(host):
    """The release's sdd_view.py fails while this is open; every other tool stays."""
    view = host.release / "sdd/tools/sdd_view.py"
    kept_ = view.read_bytes()
    view.write_text("import sys\nsys.exit('the view is broken')\n", encoding="utf-8")
    try: yield
    finally: view.write_bytes(kept_)


class KitOffSequence(unittest.TestCase):
    """AC-MOD-07, once through in setUpClass; each test reads one part of what the sequence recorded."""

    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="sdd-kit-off-"))
        try:
            cls._sequence()
        except BaseException:
            shutil.rmtree(cls.tmp, ignore_errors=True)
            raise

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    @classmethod
    def _sequence(cls):
        h = cls.host = Host(cls.tmp)
        h.scaffold()
        r = cls.r = {}
        r["start push"] = h.gate_push()
        cls.kept_before = kept(h, "main")
        cls.start = h.main_sha()

        # 0. a view step that fails, with the kit on: no other step of the gate reads the page (audit KO-1)
        with broken_view(h): r["broken view, on"] = h.gate_push()

        # 1. the pull request that turns the kit off, judged with the kit on (REQ-KITOFF-04, -05; U-57 B)
        h.branch("turn-off", {"sdd/sdd.toml": lambda t: t + OFF})
        writer = h.open_pr(WRITER, "turn-off")
        r["off writer gate"] = h.gate_pr(writer)
        r["off writer, no approval"] = h.review_evidence(writer)
        h.review(writer, WRITER)                       # the author's own approval never counts
        h.review(writer, APPROVER, commit="0" * 40)    # nor one on another commit
        r["off writer, no valid approval"] = h.review_evidence(writer)
        h.review(writer, APPROVER)
        r["off writer, approved"] = h.review_evidence(writer)
        agent = h.open_pr(AGENT, "turn-off")           # the agent account's turning off is dangerous (REQ-KITOFF-05)
        r["off agent, no approval"] = h.review_evidence(agent)
        h.review(agent, APPROVER)
        r["off agent, approved"] = h.review_evidence(agent)
        owner = h.open_pr(EXEMPT, "turn-off")
        r["off exempt, no approval"] = h.review_evidence(owner)
        cls.off_merge = h.merge(owner)                 # the owner turns the kit off alone
        r["after off push"] = h.gate_push(before=cls.start)
        r["update job"] = h.update_job()

        # 2. a pull request that breaks a records rule, with no approval
        h.branch("broken-row", {"sdd/records/decisions.md": lambda t: t + BROKEN_ROW})
        broken = h.open_pr(WRITER, "broken-row")
        r["broken gate"] = h.gate_pr(broken)
        r["broken review"] = h.review_evidence(broken)
        # a record with a byte that is not UTF-8: status.py and the view cannot read it (audit KO-1)
        cls.bad_byte = {}
        for rel in ("sdd/records/progress.md", "sdd/records/decisions.md", "sdd/records/standing.md"):
            name = "bad-byte-" + Path(rel).stem
            h.branch(name, {rel: h.show("main", rel) + b"| \xff |\n"})
            n = h.open_pr(WRITER, name)
            cls.bad_byte[rel] = (h.gate_pr(n), h.review_evidence(n))
        with broken_view(h): r["broken view, off"] = h.gate_push()
        h.merge(broken)
        r["after broken push"] = h.gate_push()
        r["update job after broken"] = h.update_job()

        # 2b. while off: any workflow file needs an approval, for every author; a dangerous change of the agent account
        # needs one too (T-MERGE01-03, REQ-KITOFF-03, REQ-MERGE-01)
        cls.workflow = {}
        h.branch("any-workflow", {".github/workflows/extra.yml": "name: extra\n"})
        for author in (WRITER, EXEMPT, AGENT):
            n = h.open_pr(author, "any-workflow")
            without = h.review_evidence(n)
            h.review(n, APPROVER)
            cls.workflow[author] = (without, h.review_evidence(n))
        h.branch("agent-row", {"sdd/records/decisions.md": lambda t: t + "| DEC-900 | t | **an agent's row** | w | x |\n"})
        n = h.open_pr(AGENT, "agent-row")
        without = h.review_evidence(n)
        h.review(n, APPROVER)
        cls.agent_row = (without, h.review_evidence(n))
        h.branch("agent-ordinary", {"docs/agent-note.md": "an ordinary change\n"})   # needs no approval (T-MERGE01-04)
        r["agent ordinary, off"] = h.review_evidence(h.open_pr(AGENT, "agent-ordinary"))

        # 3. each protected change, by a non-exempt and an exempt author, without and with an approval
        cls.protected = {}
        for name, edits in PROTECTED.items():
            h.branch("protected-" + name.replace(" ", "-").replace(".", "-"), edits)
            for author in (WRITER, EXEMPT):
                n = h.open_pr(author, "protected-" + name.replace(" ", "-").replace(".", "-"))
                without = h.review_evidence(n)
                h.review(n, APPROVER)   # neither author is the approver
                cls.protected[(name, author)] = (without, h.review_evidence(n))

        # 3b. a pull request kit.py would refuse after the merge fails whatever its approvals (review round 2, M1)
        cls.refused = {}
        for name, edit in {"off = false": _sub(OFF, "off = false\n"), "broken pin": _sub(PIN["sha256"], "xyz")}.items():
            h.branch("refused-" + name.replace(" ", "-").replace("=", "is"), {"sdd/sdd.toml": edit})
            n = h.open_pr(WRITER, "refused-" + name.replace(" ", "-").replace("=", "is"))
            h.review(n, APPROVER)
            cls.refused[name] = h.review_evidence(n)

        # 3c. a pull request opened while off, still open when the kit is turned on again (review round 2, L2)
        h.branch("pending", {"docs/pending.md": "opened while the kit is off\n"})
        pending = h.open_pr(WRITER, "pending")
        cls.pending_base = h.main_sha()
        r["pending gate, off"] = h.gate_pr(pending)
        r["pending review, off"] = h.review_evidence(pending)

        # 3d. a .gitattributes line re-encoding sdd/kit.py in every checkout needs no approval while off (it is not
        # guarded: proposal 35); both checks install from the base commit's files, so it changes nothing they run
        # (review round 3, M1)
        h.branch("attributes", {".gitattributes": ATTRIBUTES})
        n = h.open_pr(WRITER, "attributes")
        r["attributes review"] = h.review_evidence(n)
        h.merge(n)
        h.branch("after-attributes", {"docs/after-attributes.md": "opened after the attributes merged\n"})
        n = h.open_pr(WRITER, "after-attributes")
        r["after attributes review"] = h.review_evidence(n)
        r["after attributes gate"] = h.gate_pr(n)
        h.branch_removing_attributes("attributes-removed")
        n = h.open_pr(WRITER, "attributes-removed")
        r["attributes removed review"] = h.review_evidence(n)
        h.merge(n)

        # 3e. an sdd/sdd.toml kit.py refuses, merged past the checks (as an admin merge would): a real `kit.py install`
        # then fails, and so does every later run of both checks, the repairing pull request's included (round 3, L4)
        h.branch("refused-merged", {"sdd/sdd.toml": _sub(PIN["sha256"], "xyz")})
        n = h.open_pr(WRITER, "refused-merged")
        h.review(n, APPROVER)
        r["refused gate, before"] = h.gate_pr(n)
        r["refused review, before"] = h.review_evidence(n)
        h.merge(n)
        co = h.checkout("origin/main")
        cls.real_install = subprocess.run([sys.executable, "-I", str(co / "sdd/kit.py"), "install", "--root", str(co),
                                           "--config", str(co / "sdd/sdd.toml")], capture_output=True, text=True,
                                          timeout=120, env=h.env())
        cls.real_install_wrote = (co / ".sdd").exists()
        h.branch("repair", {"sdd/sdd.toml": _sub("xyz", PIN["sha256"])})
        n = h.open_pr(WRITER, "repair")
        h.review(n, APPROVER)
        r["repair gate"] = h.gate_pr(n)
        r["repair review"] = h.review_evidence(n)
        h.merge(n)   # past the checks again

        # 4. the pull request that turns the kit on again changes only the off setting
        h.branch("turn-on", {"sdd/sdd.toml": lambda t: t.replace(OFF, "", 1)})
        on = h.open_pr(WRITER, "turn-on")
        r["on gate"] = h.gate_pr(on)
        r["on review"] = h.review_evidence(on)
        cls.before_on = h.main_sha()
        cls.on_merge = h.merge(on)
        cls.kept_after = kept(h, "main")
        # the pull request opened while off, re-run after the merge: both checks run in full
        r["pending gate, re-run"] = h.gate_pr(pending, base=cls.pending_base)
        r["pending review, re-run"] = h.review_evidence(pending)

        # 5. the first push after it runs every check in full, and warns that runs judged while off stay green
        r["first push"] = h.gate_push(before=cls.before_on)
        r["push on after on"] = h.gate_push(before=cls.on_merge)   # REC-AUDIT-006 TOOL-3: no warning on on -> on
        r["branch creation push"] = h.gate_push(before="0" * 40)   # no commit before: nothing to compare
        r["update job on"] = h.update_job()

    def since(self):
        return f"kit off since {self.off_merge}"

    def assertRun(self, run, passed):
        self.assertEqual(run.passed, passed, repr(run))

    # --- the fixture
    def test_the_fixture_is_the_installed_kit_and_passes_with_the_kit_on(self):
        self.assertRun(self.r["start push"], True)
        self.assertIn("0 failure(s)", self.r["start push"].text)
        self.assertNotIn("kit off since", self.r["start push"].text)
        toml = self.host.show(self.start, "sdd/sdd.toml").decode()
        for k in ("package", "version", "sha256"): self.assertIn(f'{k} = "{PIN[k]}"', kit_table(toml))
        self.assertEqual(self.host.show(self.start, "sdd/kit.py"), (HERE / "kit.py").read_bytes())
        for wf in WORKFLOWS: self.assertIsNotNone(self.host.show(self.start, f".github/workflows/{wf}"), wf)

    # --- 1. turning it off is judged with the kit on
    def test_turning_off_by_a_non_exempt_author_needs_an_approval(self):
        self.assertRun(self.r["off writer gate"], True)
        self.assertNotIn("kit off since", self.r["off writer gate"].text)
        for key in ("off writer, no approval", "off writer, no valid approval"):
            self.assertRun(self.r[key], False)
            self.assertNotIn("kit off since", self.r[key].text)
        self.assertRun(self.r["off writer, approved"], True)

    def test_turning_off_by_the_agent_account_needs_stephens_approval(self):   # T-MERGE01-03, REQ-KITOFF-05
        self.assertRun(self.r["off agent, no approval"], False)
        self.assertIn("dangerous change (config): sdd/sdd.toml", self.r["off agent, no approval"].text)   # the release ships governed_paths.py (T-MERGE01-04)
        self.assertNotIn("kit off since", self.r["off agent, no approval"].text)
        self.assertRun(self.r["off agent, approved"], True)

    def test_turning_off_by_an_exempt_author_needs_none(self):
        self.assertRun(self.r["off exempt, no approval"], True)
        self.assertIn("approval optional", self.r["off exempt, no approval"].text)
        self.assertNotIn("kit off since", self.r["off exempt, no approval"].text)

    def test_the_commit_that_turned_it_off_is_the_merge_on_the_first_parent_history(self):
        parents = git(self.host.origin, "rev-list", "--parents", "-n", "1", self.off_merge).split()
        self.assertEqual(len(parents), 3)   # a merge commit: the pull request's own commit is not the one named
        for key in ("after off push", "after broken push"):
            self.assertRun(self.r[key], True)
            self.assertIn(self.since(), self.r[key].text)

    # --- 2. while off
    def test_a_broken_row_passes_gate_and_review_evidence_while_off_and_each_log_names_the_commit(self):
        for key in ("broken gate", "broken review"):
            run = self.r[key]
            self.assertRun(run, True)
            self.assertIn(self.since(), run.text)
            self.assertIn("the kit is off in this repository", run.text)
        gate = self.r["broken gate"]
        self.assertEqual(gate.outcomes["Generated status blocks are current"], "skipped")
        self.assertIn("the check passes without checking", gate.text)
        self.assertEqual(self.host.show("main", "sdd/records/decisions.md")[-len(BROKEN_ROW.encode()):], BROKEN_ROW.encode())

    def test_the_update_job_looks_for_nothing_and_opens_no_pull_request(self):
        for key in ("update job", "update job after broken"):
            run = self.r[key]
            self.assertRun(run, True)
            self.assertIn(f"kit: off since {self.off_merge}", run.text)
            self.assertEqual(run.outcomes["Newer release, verified with the pinned signer"], "skipped")
            self.assertEqual(run.outcomes["job:propose"], "skipped")
        calls = (self.host.gh / "calls").read_text()
        self.assertNotIn("pr ", calls)   # no `gh pr list`, no `gh pr create`, in any run
        self.assertEqual(sorted({l.split()[2].rsplit("/", 1)[-1].split("?")[0] for l in calls.splitlines()}), ["commits", "reviews"])

    def test_each_protected_change_still_needs_an_approval_whoever_the_author(self):
        import sdd_config
        subset = sdd_config._toml_reader()[1] != "tomllib"   # Python 3.10, or SDD_FORCE_TOML_FALLBACK=1
        self.assertEqual(len(self.protected), 2 * len(PROTECTED))
        for (name, author), (without, approved) in self.protected.items():
            with self.subTest(change=name, author=author):
                if subset and name == "custody.baselines":
                    # an inline table is valid TOML outside the subset: without tomllib review_config could not read
                    # it as the base on the next run, so it is refused, approved or not (review round 4, ruling on M1)
                    for run in (without, approved):
                        self.assertRun(run, False)
                        self.assertIn("review-evidence refuses sdd/sdd.toml", run.text)
                        self.assertIn("outside the TOML subset read without tomllib", run.text)
                    continue
                self.assertRun(without, False)
                self.assertIn(self.since(), without.text)
                self.assertIn("no author exempt", without.text)
                self.assertRun(approved, True)

    def test_any_workflow_file_needs_an_approval_while_off_whoever_the_author(self):   # T-MERGE01-03
        self.assertEqual(sorted(self.workflow), sorted((WRITER, EXEMPT, AGENT)))
        for author, (without, approved) in self.workflow.items():
            with self.subTest(author=author):
                self.assertRun(without, False)
                self.assertIn(self.since(), without.text)
                self.assertIn("changes .github/workflows/extra.yml", without.text)
                self.assertIn("no author exempt", without.text)
                self.assertRun(approved, True)

    def test_a_dangerous_change_of_the_agent_account_needs_an_approval_while_off(self):   # T-MERGE01-03
        without, approved = self.agent_row
        self.assertRun(without, False)
        self.assertIn(self.since(), without.text)
        self.assertIn("exemption hold while the kit is off", without.text)
        self.assertIn("dangerous change (records): sdd/records/decisions.md: + a decision row", without.text)
        self.assertRun(approved, True)
        self.assertRun(self.r["agent ordinary, off"], True)   # the agent's ordinary change, with none
        self.assertIn(self.since(), self.r["agent ordinary, off"].text)

    # --- 4. and 5. turning it on again, and the first push after it
    def test_turning_on_changes_only_the_off_setting_and_passes_with_the_kit_off(self):
        for key in ("on gate", "on review"):
            self.assertRun(self.r[key], True)
            self.assertIn(self.since(), self.r[key].text)
        self.assertIn("changes nothing the review rule still covers", self.r["on review"].text)
        on = [n for n, pr in self.host.prs.items() if pr["branch"] == "turn-on"]
        self.assertEqual([self.host.prs[n]["reviews"] for n in on], [[]])   # merged with no review at all

    def test_a_configuration_kit_py_refuses_fails_while_off_even_approved(self):   # review round 2, M1
        self.assertEqual(sorted(self.refused), ["broken pin", "off = false"])
        for name, run in self.refused.items():
            with self.subTest(name):
                self.assertRun(run, False)
                self.assertIn(self.since(), run.text)
                self.assertIn("kit.py refuses sdd/sdd.toml as this pull request would merge it", run.text)
                self.assertIn("would stop at `kit.py install`", run.text)

    def test_a_gitattributes_line_cannot_change_what_review_evidence_installs(self):   # review round 3, M1
        for key in ("attributes review", "attributes removed review"):   # not guarded while off (proposal 35)
            self.assertRun(self.r[key], True)
            self.assertIn("changes nothing the review rule still covers", self.r[key].text)
        for key, job in (("after attributes review", "review-evidence"), ("after attributes gate", "gate")):
            with self.subTest(key):
                run = self.r[key]
                self.assertRun(run, True)
                self.assertEqual(run.outcomes[INSTALL_STEP[job]], "success")
                self.assertIn(f"installed {PIN['version']} (fake registry)", run.text)
                checked_out = run.before["sdd/kit.py"]   # the attribute took effect: the checkout's copy is UTF-16 ...
                self.assertTrue(checked_out.startswith((b"\xff\xfe", b"\xfe\xff")), checked_out[:8])
                with self.assertRaises((SyntaxError, ValueError)):   # ... which no python3 can run
                    compile(checked_out, "sdd/kit.py", "exec")
        self.assertIsNone(self.host.show("main", ".gitattributes"))
        self.assertEqual(self.host.show("main", "sdd/kit.py"), (HERE / "kit.py").read_bytes())

    def test_a_refused_configuration_merged_past_the_checks_stops_every_later_install(self):   # review round 3, L4
        before = self.r["refused review, before"]   # review-evidence refused it, approved
        self.assertRun(before, False)
        # the gate, while off, checks nothing on a pull request (its install uses the base's pin, which is sound):
        # review-evidence, the other required check, is the one that refuses it
        self.assertRun(self.r["refused gate, before"], True)
        self.assertIn("the gate passes without checking", self.r["refused gate, before"].text)
        self.assertIn("kit.py refuses sdd/sdd.toml as this pull request would merge it", before.text)
        self.assertIn("sha256 must be 64 lowercase hex digits", before.text)
        # merged anyway: a real `kit.py install --config` stops at the pin, before any network, and writes nothing
        self.assertEqual(self.real_install.returncode, 1, self.real_install.stdout + self.real_install.stderr)
        self.assertIn("[kit] sha256 must be 64 lowercase hex digits", self.real_install.stderr)
        self.assertFalse(self.real_install_wrote)
        # and both checks of the repairing pull request stop at their install step, approved or not
        for key, job in (("repair gate", "gate"), ("repair review", "review-evidence")):
            with self.subTest(key):
                run = self.r[key]
                self.assertRun(run, False)
                self.assertEqual(run.outcomes[INSTALL_STEP[job]], "failure")
                self.assertIn("[kit] sha256 must be 64 lowercase hex digits", run.text)

    def test_an_unreadable_record_passes_both_checks_while_off(self):   # audit KO-1, REQ-KITOFF-02
        for rel, (gate, review) in self.bad_byte.items():
            with self.subTest(rel):
                for run in (gate, review):
                    self.assertRun(run, True); self.assertIn(self.since(), run.text)
                # the log says why the view is not whole or not there
                self.assertRegex(gate.text, "status.py failed: the page shows its output|UnicodeDecodeError")

    def test_a_failed_view_step_fails_the_gate_only_with_the_kit_on(self):   # audit KO-1
        on, off = self.r["broken view, on"], self.r["broken view, off"]
        self.assertEqual(on.outcomes[VIEW_STEP], "failure"); self.assertRun(on, False)
        self.assertEqual(on.outcomes["Records check"], "success")   # the view step alone fails it
        self.assertEqual(off.outcomes[VIEW_STEP], "success"); self.assertRun(off, True)
        for run in (on, off): self.assertIn("the view is broken", run.text)

    def test_a_pull_request_opened_while_off_is_checked_in_full_when_re_run_after_turning_on(self):   # round 2, L2
        for key in ("pending gate, off", "pending review, off"):
            self.assertRun(self.r[key], True)
            self.assertIn(self.since(), self.r[key].text)
        gate, review = self.r["pending gate, re-run"], self.r["pending review, re-run"]
        self.assertNotEqual(self.pending_base, self.on_merge)   # the re-run keeps the base the event recorded
        for run in (gate, review):
            self.assertRun(run, False)
            self.assertNotIn("kit off since", run.text)
        self.assertIn("kit: on", gate.text)
        self.assertEqual(gate.outcomes["Records check"], "failure")
        self.assertRegex(gate.text, r"FAIL: decisions not in the standing register.*DEC-001")
        self.assertIn("waiting for an approval on the head commit", review.text)

    def test_the_first_push_after_turning_on_runs_every_check_and_fails_on_the_broken_row(self):
        run = self.r["first push"]
        self.assertRun(run, False)
        self.assertNotIn("kit off since", run.text)
        self.assertIn("kit: on", run.text)
        self.assertEqual(run.outcomes["Records check"], "failure")
        self.assertRegex(run.text, r"FAIL: decisions not in the standing register.*DEC-001")
        self.assertEqual(run.outcomes[VIEW_STEP], "success")   # if: always()
        upd = self.r["update job on"]   # the update job looks again: its registry step runs, and fails here offline
        self.assertIn("kit: on", upd.text)
        self.assertEqual(upd.outcomes["Newer release, verified with the pinned signer"], "failure", repr(upd))
        self.assertIn("cannot reach", upd.text)

    def test_the_push_that_turns_it_on_warns_to_re_run_open_pull_requests(self):   # REC-AUDIT-006 TOOL-3
        warning = "::warning title=Kit turned on again::the kit was "
        run = self.r["first push"]
        self.assertIn(f"{warning}off since {self.off_merge} before this push and is on now: re-run review-evidence "
                      "and gate on every open pull request into main", run.text)
        # a warning only: the verdict is the records check's, as before
        self.assertEqual(run.outcomes["Kit state ([kit] off in sdd/sdd.toml as on the base branch's tip now; on a push, as pushed)"], "success")
        for key in ("start push", "after off push", "after broken push", "push on after on", "branch creation push",
                    "on gate", "pending gate, re-run"):
            with self.subTest(key): self.assertNotIn(warning, self.r[key].text)

    # --- what stays (REQ-KITOFF-07)
    def test_every_record_the_pin_and_the_installer_are_byte_identical(self):
        before, after = self.kept_before, self.kept_after
        self.assertEqual(sorted(before), sorted(after))
        for key in before:
            with self.subTest(key):
                if key == "sdd/records/decisions.md":   # the one row a pull request merged while off, and nothing else
                    self.assertEqual(after[key], before[key] + BROKEN_ROW.encode())
                else:
                    self.assertEqual(after[key], before[key])
        self.assertEqual(self.kept_before["sdd/kit.py"], (HERE / "kit.py").read_bytes())
        self.assertTrue(self.kept_before["[kit] pin"].count(b"\n") == 4)
        # the merged configuration is the one turned off, less its off line: the turning-on pull request changed nothing else
        self.assertEqual(self.host.show(self.on_merge, "sdd/sdd.toml"), self.host.show(self.start, "sdd/sdd.toml"))
        self.assertEqual(self.host.show(self.before_on, "sdd/sdd.toml"), self.host.show(self.start, "sdd/sdd.toml") + OFF.encode())

    def test_no_run_writes_a_file(self):
        runs = (list(self.r.values()) + [x for pair in self.protected.values() for x in pair] + list(self.refused.values())
                + [x for pair in self.workflow.values() for x in pair] + list(self.agent_row)
                + [x for pair in self.bad_byte.values() for x in pair])
        for run in runs:
            with self.subTest(run=f"{run.workflow} {run.event}"):
                installed = {k for k in run.after if k.startswith(".sdd/kit/")}
                after = {k: v for k, v in run.after.items() if k not in installed}
                self.assertEqual(after, run.before)

    # --- CyberOS itself (D-064, proposal 33)
    def test_the_cyberos_configuration_has_no_such_setting(self):
        cfg, _ = sdd_config.load(KIT_REPO / "sdd/sdd.toml")
        self.assertFalse(sdd_config.kit_off(cfg))
        text = (KIT_REPO / "sdd/sdd.toml").read_text(encoding="utf-8")
        self.assertNotIn("\n[kit]\n", "\n" + text)


class WorkflowReader(unittest.TestCase):
    """The fake host's reading of the workflow files: the steps it runs are the templates' own."""

    def test_steps_and_conditions_are_read(self):
        jobs = parse_workflow((HERE / "templates/kit-update.yml").read_text(encoding="utf-8"))
        self.assertEqual(sorted(jobs), ["check", "propose"])
        self.assertEqual(jobs["propose"]["if"], "needs.check.outputs.changed == 'true'")
        names = [s["name"] or s["uses"] for s in jobs["check"]["steps"]]
        self.assertEqual(len(names), 4)
        kit = jobs["check"]["steps"][1]
        self.assertEqual(kit["id"], "kit"); self.assertIn("sdd/kit.py state --root . --ref HEAD", kit["run"])
        self.assertEqual(jobs["check"]["steps"][2]["if"], "steps.kit.outputs.off != 'true'")
        gate = parse_workflow((HERE / "templates/sdd-gate.yml").read_text(encoding="utf-8"))["gate"]["steps"]
        kit = [s for s in gate if s["id"] == "kit"][0]
        self.assertEqual(kit["env"], {"BASE_REF": "${{ github.base_ref }}", "PUSHED": "${{ github.sha }}",
                                      "BEFORE": "${{ github.event.before }}"})
        self.assertIn('git fetch --no-tags -q origin "+refs/heads/$BASE_REF:refs/remotes/origin/$BASE_REF"', kit["run"])
        self.assertIn('echo "SDD_KIT_REF=$ref" >> "$GITHUB_ENV"', kit["run"])
        rec = [s for s in gate if s["name"] == "Records check"][0]
        self.assertEqual(rec["env"], {})   # SDD_KIT_REF comes from the kit step through GITHUB_ENV

    def test_github_files(self):
        with tempfile.TemporaryDirectory() as d:
            f = Path(d) / "env"
            f.write_text("A=1\nB=x=y\nC<<EOF\nline 1\nline 2\nEOF\nD=\n", encoding="utf-8")
            self.assertEqual(github_file(f), {"A": "1", "B": "x=y", "C": "line 1\nline 2", "D": ""})

    def test_expressions(self):
        ctx = {"github": {"sha": "s", "event": {"pull_request": {"base": {"sha": "b"}}}}, "steps": {"kit": {"outputs": {"off": "true"}}}}
        self.assertEqual(expand("${{ github.event.pull_request.base.sha || github.sha }}", ctx), "b")
        self.assertEqual(expand("${{ github.event.pull_request.base.sha || github.sha }}", {"github": {"sha": "s", "event": {}}}), "s")
        self.assertFalse(evaluate("steps.kit.outputs.off != 'true'", ctx))
        self.assertTrue(evaluate("steps.up.outputs.changed != 'true'", ctx))
        self.assertTrue(evaluate("always()", ctx))


if __name__ == "__main__":
    unittest.main()
