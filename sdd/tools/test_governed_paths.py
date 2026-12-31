#!/usr/bin/env python3
"""Tests for governed_paths.py (REC-AUDIT-004 F-002, F-064; DEC-116): the gate refuses a change to any path outside
the paths SDD governs, judged by the base commit's sdd/sdd.toml. Runs on throw-away repositories only.

  python3 -m unittest sdd/tools/test_governed_paths.py
"""
import json, os, re, shutil, subprocess, sys, tempfile, unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[1]
TOOL = HERE / "governed_paths.py"
GIT_ENV = {**os.environ, "GIT_CONFIG_GLOBAL": "/dev/null", "GIT_CONFIG_NOSYSTEM": "1", "GIT_AUTHOR_NAME": "Path Tester",
           "GIT_AUTHOR_EMAIL": "paths@example.invalid", "GIT_COMMITTER_NAME": "Path Tester", "GIT_COMMITTER_EMAIL": "paths@example.invalid"}


def git(root, *args):
    return subprocess.run(["git", "-C", str(root), *args], env=GIT_ENV, capture_output=True, text=True, check=True).stdout.strip()


def toml(governed, impl="app"):
    lst = ", ".join(f'"{g}"' for g in governed)
    return f'[implementation]\ndir = "{impl}"\n\n[repository]\ngoverned = [{lst}]\n'


def gate_step(wf):
    """The governed-paths step of a workflow text, from its `- name:` line to the next step, or None."""
    m = re.search(r"(?m)^( *)- name: Governed paths\b.*\n(?:\1  .*\n|[ \t]*\n)*", wf)
    return m.group(0) if m else None


def step_script(wf):
    """The shell of the governed-paths step's `run: |` block, dedented."""
    lines = gate_step(wf).splitlines()
    at = next(n for n, l in enumerate(lines) if l.strip() == "run: |")
    body = [l for l in lines[at + 1:] if l.strip()]
    pad = min(len(l) - len(l.lstrip()) for l in body)
    return "\n".join(l[pad:] for l in body) + "\n"


GOVERNED = ["sdd", "docs", ".github", "AGENTS.md", "CLAUDE.md", "README.md"]

# The gate split of 2026-10-19: the jobs gate must require, and the tool tests each Python job runs
MANDATORY = ("governed-paths", "secret-preflight", "app-tests", "app", "records", "tool-tests", "tools-py310", "semgrep")
MODULES = sorted(f"sdd/tools/test_{m}.py" for m in ("status", "review_evidence", "archive_evidence", "audit_exception", "kit", "release_notes", "release_names",
                                                     "kit_install", "kit_release", "sdd_release", "governed_paths", "org_alert"))
STATUS = "sdd/tools/test_status.py"
# CI speed (2026-12-06): each tool-test job runs its tests on four runners, two processes on each, from a matrix of four
# parts (part, shard_a, tests_a, shard_b, tests_b); test_status.py is sliced between processes (SDD_TEST_SHARD,
# test_status.shard). The step of each part runs exactly these lines and fails when either process fails
TOOL_JOBS = (("tool-tests", "python3"), ("tools-py310", '"${{ steps.py310.outputs.python-path }}"'))
FIELDS = ("shard_a", "tests_a", "shard_b", "tests_b")
def unittest_run(runner):
    d = "--durations 10 " if runner == "python3" else ""
    return ["if: steps.scope.outputs.tools == 'true'", "env:", *(f"{f.upper()}: ${{{{ matrix.{f} }}}}" for f in FIELDS), "run: |",
            f'SDD_TEST_SHARD="$SHARD_A" PATH="$RUNNER_TEMP/gitleaks:$PATH" {runner} -m unittest {d}$TESTS_A & a=$!',
            f'SDD_TEST_SHARD="$SHARD_B" PATH="$RUNNER_TEMP/gitleaks:$PATH" {runner} -m unittest {d}$TESTS_B || bad=1',
            'wait "$a" || bad=1', 'exit "${bad:-0}"']


def plan_of(keys):
    """The parts of a tool-test job's matrix, read from its key lines: [{"part": n, "shard_a": ..., ...}], in order."""
    parts = []
    for l in keys:
        st = l.strip()
        if m := re.fullmatch(r"- part: (\d+)", st): parts.append({"part": int(m[1])})
        elif parts and (m := re.fullmatch(r"(shard_[ab]|tests_[ab]): ?(.*)", st)): parts[-1][m[1]] = m[2].strip().strip('"')
    return parts


def plan_problems(job, parts):
    """What a plan breaks, [] when nothing: four parts numbered 1 to 4, each with two processes; every module but
    test_status.py in exactly one process; the slices of test_status.py, all of one n, each index below n exactly once;
    a process without test_status.py has no slice."""
    out = []
    if [p.get("part") for p in parts] != [1, 2, 3, 4] or any(f not in p for p in parts for f in FIELDS):
        return [f"job {job} does not run four parts, 1 to 4, each with shard_a, tests_a, shard_b and tests_b"]
    procs = [(p[f"shard_{x}"], p[f"tests_{x}"].split()) for p in parts for x in "ab"]
    mods = [m for _, tests in procs for m in tests]
    if any(not tests for _, tests in procs) or sorted(set(mods)) != MODULES or any(mods.count(m) != 1 for m in MODULES if m != STATUS):
        out.append(f"job {job} does not run every tool-test module, each but test_status.py in exactly one process")
    slices = []
    for spec, tests in procs:
        if STATUS not in tests:
            if spec: out.append(f"job {job} gives the slice {spec!r} to a process without test_status.py")
            continue
        m = re.fullmatch(r"(\d+(?:,\d+)*)/(\d+)", spec)
        if not m: out.append(f"job {job} runs test_status.py unsliced or with the slice {spec!r} in one process"); continue
        slices.append(([int(x) for x in m[1].split(",")], int(m[2])))
    ns = {n for _, n in slices}
    idx = sorted(i for keep, _ in slices for i in keep)
    if slices and (len(ns) != 1 or idx != list(range(next(iter(ns))))):
        out.append(f"job {job} does not run each slice of test_status.py exactly once (slices {[(k, n) for k, n in slices]})")
    return out


# The scope rule: Python 3.10 runs the tool tests unless the change touches nothing but files under app/ that the tool
# tests do not read, and always
# the records check; a missing or unknown base runs them, a failing diff fails the job (fails closed): exactly these
# steps, in this order, right after the setup of Python 3.10 and nothing after them but the tests. tool-tests decides
# the same way on a pull request; a push runs its tests always
PY310_SCOPE = ['- name: Did the change touch more than app/, or a file under app/ that the tool tests read?', 'id: scope', 'env:', 'EVENT: ${{ github.event_name }}', 'PR_BASE: ${{ github.event.pull_request.base.sha }}', 'PUSH_BEFORE: ${{ github.event.before }}', 'run: |', 'if [ "$EVENT" = pull_request ]; then base="$PR_BASE"; else base="$PUSH_BEFORE"; fi', 'if [ -z "$base" ] || [ "$base" = 0000000000000000000000000000000000000000 ] || ! git cat-file -e "$base^{commit}" 2>/dev/null; then', 'echo "tools=true" >> "$GITHUB_OUTPUT"; echo "no comparable base — running the tool tests"; exit 0', 'fi', 'files="$(git diff --ignore-submodules=none --no-renames --name-only "$base" HEAD)"   # a rename lists both paths', 'read=\'^app/(installer/|supabase/|tests/no_cyberskill_values\\.test\\.ts$|README\\.md$)\'', 'if printf \'%s\\n\' "$files" | grep -qvE \'^(app/|$)\' || printf \'%s\\n\' "$files" | grep -qE "$read"; then', 'echo "tools=true" >> "$GITHUB_OUTPUT"', 'else', 'echo "tools=false" >> "$GITHUB_OUTPUT"; echo "tool tests skipped here: only app/ changed since $base, and no file under app/ that the tool tests read"', 'fi']
TOOLS_SCOPE = PY310_SCOPE[:5] + ['run: |', 'if [ "$EVENT" != pull_request ]; then echo "tools=true" >> "$GITHUB_OUTPUT"; echo "a push run: running the tool tests"; exit 0; fi', 'base="$PR_BASE"'] \
    + PY310_SCOPE[8:-2] + ['echo "tools=false" >> "$GITHUB_OUTPUT"; echo "tool tests skipped: only app/ changed since $base, and no file under app/ that the tool tests read"', 'fi']
PY310_RECORDS = ['- name: Records check on Python 3.10', 'run: \'"${{ steps.py310.outputs.python-path }}" sdd/tools/status.py --check\'']
# the records job runs these checks on every change, with no condition, and no tool test
RECORDS_STEPS = (("- name: Records check", "run: python3 sdd/tools/status.py --check"),
                 ("- name: Generated status blocks are current", "run: python3 sdd/tools/sdd_docs.py --check"),
                 ("- name: Stored test reports verify (ADR-007 §8, T-EVID01-02)", "run: python3 sdd/tools/archive_evidence.py verify"))


# The tests of app/ run in parts, on one runner each. One part is the longest test file. The other parts are shards of all
# other files. The job app runs after the parts, also when one fails, and makes one report of their results.
APP_IF = "if: needs.secret-preflight.result == 'success' && !cancelled()"
APP_PART = [['- name: Vitest (PGlite), this part', "if: steps.changes.outputs.app == 'true'", 'working-directory: app', 'env:', 'PART: ${{ matrix.part }}', 'TESTS: ${{ matrix.tests }}', 'run: |', 'npx --no-install vitest run $TESTS --reporter=verbose --reporter=blob --outputFile="tests/reports/part-$PART.json"'],
            ['- uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2', "if: ${{ !cancelled() && steps.changes.outputs.app == 'true' }}", 'with:', 'name: vitest-part-${{ matrix.part }}-${{ github.sha }}', 'path: app/tests/reports/part-${{ matrix.part }}.json', 'if-no-files-found: error']]
APP_CHECKS = [["- name: Dependency audit (high and critical fail; one named, expiring exception, PRG-2094)", "run: python3 -I sdd/tools/audit_exception.py"],
              ["- name: Install (one npm ci for every check below)", "id: install", "if: ${{ !cancelled() }}", "working-directory: app", "run: npm ci --no-audit --no-fund"],
              ["- name: ESLint (warnings fail; T-QUAL01-01)", "if: ${{ !cancelled() && steps.install.outcome == 'success' }}", "working-directory: app", "run: npm run lint"],
              ["- name: Schema snapshot is current (migrations on PGlite; T-QUAL01-02)", "if: ${{ !cancelled() && steps.install.outcome == 'success' }}", "working-directory: app", "run: npm run schema:check   # stale → regenerate with `npm run schema:snapshot` and commit"],
              ["- name: Typecheck, when the change touches app/ or this workflow", "if: ${{ !cancelled() && steps.install.outcome == 'success' && steps.changes.outputs.app == 'true' }}", "working-directory: app", "run: npm run typecheck"]]
APP_MERGE = ["if: ${{ !cancelled() && steps.install.outcome == 'success' && steps.changes.outputs.app == 'true' }}", 'working-directory: app', 'run: npx --no-install vitest run --merge-reports=tests/reports/parts --reporter=json --outputFile=tests/reports/vitest.json']
APP_REPORT = ['id: report', "if: always() && steps.changes.outputs.app == 'true'", 'working-directory: app', 'env:', 'PARTS: ${{ needs.app-tests.result }}', 'run: |', "python3 -I - <<'EOF'"]
APP_UPLOAD = ["if: always() && steps.report.outputs.complete == 'true'", 'with:', 'name: vitest-report-${{ github.sha }}', 'path: app/tests/reports/vitest.json']


def app_problems(jobs, needs):
    """What the parts of the app tests, their report and the other checks of app break, [] when nothing. The parts run
    each test file once, and no part hides another. The job app runs after a failed part too, and runs its own checks. Only
    a report of all parts goes to the artifact."""
    out = []
    keys, steps = [l.strip() for l in jobs["app-tests"][0]], [[l.strip() for l in s if l.strip()] for s in jobs["app-tests"][1]]
    if not any(re.fullmatch(r"fail-fast: false(?: +#.*)?", l) for l in keys): out.append("job app-tests does not set fail-fast: false, so one part could hide another")
    parts = [l.split(":", 1)[1].strip().strip('"') for l in keys if l.startswith("tests:")]
    alone, n = (parts or [""])[0], len(parts) - 1
    if not re.fullmatch(r"tests/[\w/.]+\.test\.ts", alone) or n < 1 or parts[1:] != [f"--exclude={alone} --shard={i}/{n}" for i in range(1, n + 1)] \
            or [l for l in keys if l.startswith("- part:")] != [f"- part: {i}" for i in range(1, n + 2)]:
        out.append(f"the parts of app-tests do not run each test file once: {parts}")
    if steps[-2] != APP_PART[0] or steps[-1][:len(APP_PART[1])] != APP_PART[1]: out.append("job app-tests does not run its part and keep the result, also after a failed test")
    if "app-tests" not in needs("app") or APP_IF not in [l.strip() for l in jobs["app"][0]]: out.append("job app does not run after app-tests with its condition")
    steps = [[l.strip() for l in s if l.strip()] for s in jobs["app"][1]]
    for want in APP_CHECKS:
        if want not in steps: out.append(f"job app does not run the step {want[0][8:]!r} as pinned")
    at = next((i for i, s in enumerate(steps) if s[0] == "- name: One report of the test parts"), None)
    if at is None or len(steps) != at + 3 or steps[at][1:4] != APP_MERGE or steps[at + 1][0] != "- name: Report" or steps[at + 1][1:8] != APP_REPORT \
            or not steps[at + 2][0].startswith("- uses: actions/upload-artifact@") or steps[at + 2][1:5] != APP_UPLOAD:
        out.append("job app does not make, check and then upload one report of the parts")
    return out


def layout_problems(wf):
    """What the workflow text breaks of the split gate's cross-job guarantees, [] when nothing: gate runs always, needs
    every other job (MANDATORY among them) and asserts each one's exact success in its first step, before anything else
    on its runner; the secret preflight needs governed-paths and every other worker needs the preflight; both tool-test
    jobs run the same four parts, every module once and every slice of test_status.py once, with the checksum-verified
    gitleaks on PATH, one of them on Python 3.10; the records job runs its checks on every change; governed-paths stays
    isolated (a checkout without credentials, then the check)."""
    sys.path.insert(0, str(HERE)); import governed_paths as gp
    jobs, out = gp.workflow_jobs(wf), []
    text = lambda job: "\n".join(jobs[job][0] + [x for s in jobs[job][1] for x in s])
    def needs(job):
        line = next((l for l in jobs[job][0] if l.strip().startswith("needs:")), "")
        return set(re.findall(r"[\w-]+", line.split(":", 1)[1])) if line else set()
    missing = [j for j in MANDATORY + ("gate",) if j not in jobs]
    if missing: return [f"job {j} missing" for j in missing]
    for j in MANDATORY + ("gate",):   # a job that may fail reports success to gate (review L1)
        if any(l.strip().startswith("continue-on-error:") for l in jobs[j][0]): out.append(f"job {j} has continue-on-error, so a failure can pass")
    keys, steps = jobs["gate"]
    if not any(l.strip() == "if: always()" for l in keys): out.append("gate does not run if: always()")
    if needs("gate") != set(jobs) - {"gate"}: out.append(f"gate needs {sorted(needs('gate'))}, not every other job {sorted(set(jobs) - {'gate'})}")
    first = "\n".join(steps[0]) if steps else ""
    if "uses:" in first or "needs.governed-paths.result" not in first: out.append("gate's first step is not the assertion")
    if len(steps) != 1: out.append(f"gate has {len(steps)} steps, not its one assertion step")
    env = dict(re.findall(r"(?m)^\s+(\w+): \$\{\{ needs\.([\w-]+)\.result \}\}$", first))
    asserted = {job: env.get(var) for job, var in re.findall(r'(?m)^\s+check ([\w-]+) "\$(\w+)"$', first)}
    for job in sorted(needs("gate")):
        if asserted.get(job) != job: out.append(f"gate's first step does not assert the result of {job}")
    if 'check() { echo "$1: ${2:-no result}"; [ "$2" = success ] || { echo "the $1 job did not succeed"; bad=1; }; }' not in first \
            or not first.rstrip().endswith('exit "$bad"'):
        out.append("gate's check does not fail on anything but success")
    if needs("secret-preflight") != {"governed-paths"}: out.append("secret-preflight does not need governed-paths alone")
    for job in sorted(set(jobs) - {"gate", "governed-paths", "secret-preflight"}):
        if "secret-preflight" not in needs(job): out.append(f"job {job} runs without needing secret-preflight")
    plans = {}
    for job, runner in TOOL_JOBS:
        keys, steps = jobs[job]
        body = text(job)
        plans[job] = plan_of(keys)
        out += plan_problems(job, plans[job])
        if not any(re.fullmatch(r"fail-fast: false(?: +#.*)?", l.strip()) for l in keys): out.append(f"job {job} does not set fail-fast: false, so one part could hide another")
        step = next(([l.strip() for l in s] for s in steps if any(" -m unittest " in l for l in s)), [])
        lines = [l for l in step if " -m unittest " in l]
        if not lines or any(not re.sub(r'^SDD_TEST_SHARD="\$SHARD_[AB]" ', "", l).startswith(f'PATH="$RUNNER_TEMP/gitleaks:$PATH" {runner} -m unittest ') for l in lines):
            out.append(f"job {job} runs its tests without gitleaks on PATH")
        if step[1:] != unittest_run(runner):   # the name, then exactly these lines: no other condition, no continue-on-error
            out.append(f"job {job} does not run its part's two processes so that both must pass")
        if 'echo "${GITLEAKS_SHA256}  ${f}" | sha256sum -c -' not in body or 'tar xzf "${f}" gitleaks && ./gitleaks version' not in body:
            out.append(f"job {job} has no checksum-verified gitleaks")
    if plans["tool-tests"] != plans["tools-py310"]: out.append("jobs tool-tests and tools-py310 do not run the same parts")
    tt_steps = [[l.strip() for l in st if l.strip()] for st in jobs["tool-tests"][1]]
    if len(tt_steps) != 4 or not tt_steps[0][0].startswith("- uses: actions/checkout@") \
            or not tt_steps[1][0].startswith("- name: gitleaks for the scan tests") or tt_steps[2] != TOOLS_SCOPE:
        out.append("job tool-tests's steps are not checkout, gitleaks, the scope (a push runs the tests always), the tests, in that order")
    rec_steps = [[l.strip() for l in st if l.strip()] for st in jobs["records"][1]]
    for name, run in RECORDS_STEPS:
        if [name, run] not in rec_steps: out.append(f"job records does not run {run.split(' ', 1)[1]!r} on every change")
    if any(" -m unittest " in l for st in rec_steps for l in st): out.append("job records runs tool tests, which are in tool-tests")
    py_steps = [[l.strip() for l in st if l.strip()] for st in jobs["tools-py310"][1]]
    if PY310_SCOPE not in py_steps: out.append("job tools-py310 does not decide its scope exactly as pinned (fails closed, app/ files the tests do not read only)")
    if PY310_RECORDS not in py_steps: out.append("job tools-py310 does not always run the records check")
    setup = next((i for i, st in enumerate(py_steps) if "id: py310" in st), -1)
    if setup != 2 or py_steps[setup + 1:setup + 3] != [PY310_SCOPE, PY310_RECORDS] or len(py_steps) != setup + 4:
        out.append("job tools-py310's steps are not checkout, gitleaks, Python 3.10, the scope, the records check, the tests, in that order")
    if 'python-version: "3.10"' not in text("tools-py310") or "update-environment: false" not in text("tools-py310"):
        out.append("job tools-py310 does not run Python 3.10")
    out += app_problems(jobs, needs)
    keys, steps = jobs["governed-paths"]
    if len(steps) != 2 or not re.search(r"- name: Governed paths\b", steps[1][0]) or "persist-credentials: false" not in "\n".join(steps[0]) \
            or any(x in l for l in keys for x in ("uses:", "needs:", "container:", "services:")):
        out.append("the governed-paths job is no longer a checkout without credentials, then the check, alone")
    return out


class GovernedPaths(unittest.TestCase):
    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="sdd-paths-"))
        git(self.root, "init", "-q", "-b", "main")
        self.write("sdd/sdd.toml", toml(GOVERNED))
        self.write("README.md", "# x\n"); self.write("app/a.ts", "export {}\n")
        self.commit("base"); self.base = git(self.root, "rev-parse", "HEAD")

    def tearDown(self): shutil.rmtree(self.root, ignore_errors=True)

    def write(self, rel, text):
        p = self.root / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text, encoding="utf-8")

    def commit(self, msg): git(self.root, "add", "-A"); git(self.root, "commit", "-q", "-m", msg)

    def run_tool(self, *args, env=None):
        r = subprocess.run([sys.executable, str(TOOL), *args], cwd=self.root, env={**GIT_ENV, "SDD_ROOT": str(self.root), **(env or {})},
                           capture_output=True, text=True, timeout=60)
        return r.returncode, r.stdout + r.stderr

    def test_a_pull_request_adding_ai_backend_fails(self):   # the case of PR #272
        self.write("ai/backend/x.py", "print('x')\n"); self.commit("ai")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("ai/backend/x.py", out)

    def test_governed_and_implementation_paths_pass(self):
        self.write("app/b.ts", "export {}\n"); self.write("sdd/records/x.md", "x\n"); self.write("docs/a.md", "a\n")
        self.write(".github/dependabot.yml", "version: 2\n"); self.write("README.md", "# y\n"); self.commit("ok")   # a workflow would be an enforcement change (review 6139737039 L-1)
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 0, out)

    def test_the_kit_default_governs_codeowners(self):
        # a base without [repository] governed (impl/first-wave before this change) is judged by the kit default;
        # CODEOWNERS is GitHub's root review file and is governed there
        self.write("sdd/sdd.toml", '[implementation]\ndir = "app"\n'); self.commit("no key")
        base = git(self.root, "rev-parse", "HEAD")
        self.write("CODEOWNERS", "* @x\n"); self.commit("owners")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)

    def test_a_new_root_file_outside_the_list_fails(self):
        self.write("notes.txt", "x\n"); self.commit("root")
        code, out = self.run_tool("--base", self.base); self.assertEqual(code, 1, out); self.assertIn("notes.txt", out)

    def test_a_prefix_is_not_a_directory(self):   # "sdd" governs sdd/..., not sdd-extra/...
        self.write("sdd-extra/x.py", "x\n"); self.write("apps/x.ts", "x\n"); self.commit("prefix")
        code, out = self.run_tool("--base", self.base); self.assertEqual(code, 1, out)
        self.assertIn("sdd-extra/x.py", out); self.assertIn("apps/x.ts", out)

    def test_a_listed_implementation_directory_passes(self):
        self.write("sdd/sdd.toml", toml(GOVERNED, impl="ai")); self.commit("config")
        base = git(self.root, "rev-parse", "HEAD")
        self.write("ai/backend/x.py", "print('x')\n"); self.commit("ai")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)

    def test_the_whole_repository_as_implementation_passes(self):   # DEC-115: gam's implementation is its root
        self.write("sdd/sdd.toml", toml(GOVERNED, impl=".")); self.commit("config")
        base = git(self.root, "rev-parse", "HEAD")
        self.write("anything/x.py", "x\n"); self.commit("any")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)

    def test_a_pull_request_cannot_widen_its_own_allow_list(self):   # the base's configuration judges it
        self.write("sdd/sdd.toml", toml(GOVERNED + ["ai"])); self.write("ai/backend/x.py", "x\n"); self.commit("widen")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("ai/backend/x.py", out)
        self.write("sdd/sdd.toml", toml(GOVERNED, impl="ai")); self.commit("as implementation")
        code, out = self.run_tool("--base", self.base); self.assertEqual(code, 1, out)

    def test_a_rename_out_of_a_governed_directory_fails(self):
        git(self.root, "mv", "README.md", "elsewhere.md"); self.commit("rename")
        code, out = self.run_tool("--base", self.base); self.assertEqual(code, 1, out); self.assertIn("elsewhere.md", out)

    def test_deleting_an_ungoverned_file_passes(self):   # removing ai/ from the branch is always allowed
        self.write("ai/x.py", "x\n"); self.write("sdd/sdd.toml", toml(GOVERNED, impl="ai")); self.commit("old")
        base = git(self.root, "rev-parse", "HEAD")
        self.write("sdd/sdd.toml", toml(GOVERNED)); git(self.root, "rm", "-q", "ai/x.py"); self.commit("drop [gate-change]")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)

    def test_without_a_comparable_base_the_whole_tree_is_checked(self):
        self.write("ai/x.py", "x\n"); self.commit("ai")
        for base in ("", "0" * 40, "f" * 40):
            code, out = self.run_tool("--base", base); self.assertEqual(code, 1, out); self.assertIn("ai/x.py", out)

    # review 6130228167 lows: the base list is validated as sdd_config.check_values does, a governed file name is a
    # file only, and a symlink under a governed path may not point outside it
    def test_an_invalid_base_entry_governs_nothing(self):
        for n, (gov, impl) in enumerate(((["."], "app"), (["./"], "app"), (["sdd/../ai"], "app"), (GOVERNED, "./"), (GOVERNED, "app/.."))):
            with self.subTest(gov=gov, impl=impl):
                self.write("sdd/sdd.toml", toml(gov + ["sdd"], impl=impl)); self.commit("config [gate-change]")
                base = git(self.root, "rev-parse", "HEAD")
                self.write(f"ai/x{n}.py", "x\n"); self.commit("ai")
                code, out = self.run_tool("--base", base)
                self.assertEqual(code, 1, out); self.assertIn(f"not governed: ai/x{n}.py", out)
                self.assertIn("is not a path inside the repository", out)

    def test_a_governed_file_name_is_not_a_directory(self):
        git(self.root, "rm", "-q", "README.md"); self.write("README.md/evil.py", "x\n"); self.commit("file to directory")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("not governed: README.md/evil.py", out)

    # review 6138206684 low 1: a governed entry that is a file at the base governs that file only, but once deleted it
    # would govern a directory of that name in the next pull request; the deletion is an enforcement change
    def test_deleting_a_governed_file_is_an_enforcement_change(self):
        self.write(".actrc", "-P x\n"); self.write("sdd/sdd.toml", toml(GOVERNED + [".actrc"])); self.commit("actrc [gate-change]")
        base = git(self.root, "rev-parse", "HEAD")
        git(self.root, "rm", "-q", ".actrc"); self.commit("drop .actrc")   # PR 1, undeclared
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: governed file .actrc deleted", out)
        code, out = self.run_tool("--base", base, env={"SDD_GATE_DECLARED": "drop .actrc [gate-change]"})
        self.assertEqual(code, 0, out)
        self.write("docs/a.md", "a\n"); self.commit("a governed directory's file")   # deleting other files stays allowed
        git(self.root, "rm", "-q", "docs/a.md"); self.commit("drop it")
        code, out = self.run_tool("--base", git(self.root, "rev-parse", "HEAD~1")); self.assertEqual(code, 0, out)

    def test_a_symlink_out_of_its_governed_path_fails(self):
        self.write("docs/a.md", "a\n")
        os.symlink("../app", self.root / "docs/applink"); os.symlink("/etc/passwd", self.root / "sdd/pw")
        os.symlink("a.md", self.root / "docs/inner"); self.commit("links")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out)
        self.assertIn("symlink points outside its governed path: docs/applink -> ../app", out)
        self.assertIn("symlink points outside its governed path: sdd/pw -> /etc/passwd", out)
        self.assertNotIn("docs/inner", out)

    # security review of the lows commit: no differential between the paths the check accepts and where git or a
    # filesystem puts them. Entries are recorded straight into the index or built with mktree, as a crafted push would
    def stage(self, mode, sha, path):
        git(self.root, "update-index", "--add", "--cacheinfo", f"{mode},{sha},{path}")

    def blob(self, text="x\n"):
        return subprocess.run(["git", "-C", str(self.root), "hash-object", "-w", "--stdin"], input=text, env=GIT_ENV,
                              capture_output=True, text=True, check=True).stdout.strip()

    def commit_index(self, msg="crafted"):
        git(self.root, "commit", "-q", "--no-verify", "-m", msg)

    def mktree(self, rows):
        return subprocess.run(["git", "-C", str(self.root), "mktree", "-z"], input="".join(r + "\0" for r in rows), env=GIT_ENV,
                              capture_output=True, text=True, check=True).stdout.strip()

    def insert(self, tree, parts, blob):
        """`tree` with a blob at the path `parts`, built with mktree, which takes names the index refuses."""
        rows = [r for r in (git(self.root, "ls-tree", "-z", tree).split("\0") if tree else []) if r]
        old = next((r for r in rows if r.split("\t", 1)[1] == parts[0]), None)
        rows = [r for r in rows if r is not old]
        if len(parts) == 1: rows.append(f"100644 blob {blob}\t{parts[0]}")
        else: rows.append(f"040000 tree {self.insert(old.split()[2] if old else None, parts[1:], blob)}\t{parts[0]}")
        return self.mktree(rows)

    def crafted(self, path):
        tree = self.insert(git(self.root, "rev-parse", "HEAD^{tree}"), path.split("/"), self.blob())
        git(self.root, "update-ref", "HEAD", git(self.root, "commit-tree", tree, "-p", "HEAD", "-m", "crafted"))

    def test_a_crafted_dot_dot_entry_under_a_governed_directory_fails(self):
        self.crafted("app/../ai/x.py")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("not governed: app/../ai/x.py", out)

    def test_a_crafted_git_directory_under_a_governed_directory_fails(self):
        for path in ("sdd/.GIT/hooks/post-checkout", "docs/./x.md"):
            with self.subTest(path=path):
                git(self.root, "update-ref", "HEAD", self.base); self.crafted(path)
                code, out = self.run_tool("--base", self.base)
                self.assertEqual(code, 1, out); self.assertIn(f"not governed: {path}", out)

    def test_paths_another_filesystem_reads_differently_fail(self):
        b = self.blob()
        for n, path in enumerate(("app/..\\ai.py", "app/evil. ", "app/x.", "docs/a\nai/x.py")):
            with self.subTest(path=path):
                self.stage("100644", b, path); self.commit_index()
                code, out = self.run_tool("--base", self.base)
                self.assertEqual(code, 1, out); self.assertIn("not governed:", out)
                git(self.root, "rm", "-q", "--cached", path); self.commit_index("undo")

    def test_a_case_variant_of_a_governed_directory_is_not_governed(self):   # Linux CI keeps APP/ apart from app/
        b = self.blob()
        for path in ("APP/x.ts", "Docs/x.md"):
            self.stage("100644", b, path)
        self.commit_index()
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("not governed: APP/x.ts", out); self.assertIn("not governed: Docs/x.md", out)

    def test_a_submodule_under_a_governed_directory_fails(self):
        self.stage("160000", self.base, "docs/mod"); self.commit_index()
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("submodule: docs/mod", out)

    def test_a_symlink_through_another_symlink_fails(self):
        self.stage("120000", self.blob("../app"), "docs/sub"); self.commit_index("old link")
        base = git(self.root, "rev-parse", "HEAD")
        self.stage("120000", self.blob("sub/a.ts"), "docs/l"); self.commit_index("new link")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("symlink points outside its governed path: docs/l -> sub/a.ts", out)

    # review 6131483403 low 2: a symlink target is resolved component by component against HEAD's tree, so a link that a
    # ".." cancels lexically is still seen
    def test_a_dot_dot_through_a_symlink_component_fails(self):
        self.stage("120000", self.blob("."), "docs/b"); self.commit_index("self link")
        base = git(self.root, "rev-parse", "HEAD")
        self.stage("120000", self.blob("b/../app"), "docs/l"); self.stage("120000", self.blob("b/b/b/../../../x"), "docs/m")
        self.commit_index("links through b")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out)
        self.assertIn("symlink points outside its governed path: docs/l -> b/../app", out)
        self.assertIn("symlink points outside its governed path: docs/m -> b/b/b/../../../x", out)

    # review 6138206684 low 2: on a case-insensitive checkout docs/l is docs/L, so the walk compares casefolded paths
    def test_a_dot_dot_through_a_case_variant_of_a_symlink_fails(self):
        self.stage("120000", self.blob("."), "docs/L"); self.commit_index("self link")
        base = git(self.root, "rev-parse", "HEAD")
        self.stage("120000", self.blob("l/../app"), "docs/m"); self.commit_index("link through l")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("symlink points outside its governed path: docs/m -> l/../app", out)

    def test_a_dot_dot_through_a_unicode_normalization_variant_of_a_symlink_fails(self):
        # review 6139737039 L-2: APFS and HFS+ match names insensitive to normalization; docs/\u00e9 (NFC) and docs/e\u0301
        # (NFD) are one name on a macOS checkout
        self.stage("120000", self.blob("."), "docs/\u00e9"); self.commit_index("self link, NFC")
        base = git(self.root, "rev-parse", "HEAD")
        self.stage("120000", self.blob("e\u0301/../app"), "docs/l"); self.commit_index("link through the NFD form")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("symlink points outside its governed path: docs/l", out)

    def test_a_dot_dot_through_a_symlink_name_with_an_hfs_ignorable_code_point_fails(self):
        # review8-L1: HFS+ ignores the code points git's core.protectHFS skips (U+200C and others), so docs/b‌ is
        # docs/b on such a checkout
        self.stage("120000", self.blob("."), "docs/b"); self.commit_index("self link")
        base = git(self.root, "rev-parse", "HEAD")
        for n, ch in enumerate(("‌", "‏", "‪", "⁯", "﻿")):
            self.stage("120000", self.blob(f"b{ch}/../app"), f"docs/l{n}")
        self.commit_index("links through b with an ignorable code point")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out)
        for n in range(5): self.assertIn(f"symlink points outside its governed path: docs/l{n}", out)

    def test_a_dot_dot_that_stays_inside_without_a_symlink_passes(self):
        self.write("docs/a.md", "a\n"); self.commit("a")
        base = git(self.root, "rev-parse", "HEAD")
        self.stage("120000", self.blob("../a.md"), "docs/sub/l"); self.commit_index("up one, inside docs")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)

    def test_sdd_config_and_the_checker_share_one_path_rule(self):
        sys.path.insert(0, str(HERE)); import copy, sdd_config
        for entry, ok in (("./sdd", False), ("sdd/./x", False), ("sdd/..", False), ("docs.", False), ("a\\b", False),
                          ("sdd", True), ("sdd/", True), (".github", True)):
            with self.subTest(entry=entry):
                self.assertEqual(sdd_config.repo_path(entry), ok)
                cfg = copy.deepcopy(sdd_config.CONFIG); cfg["repository"]["governed"] = [entry]
                self.assertEqual(any(p.startswith("repository.governed") for p in sdd_config.check_values(cfg)[0]), not ok)

    # review 6130228167 M1: a change to the gate's own enforcement (the checker, its step in sdd-gate.yml, the
    # [repository] governed and [implementation] dir keys) fails unless it is declared with [gate-change]
    def test_modifying_or_deleting_the_checker_is_an_enforcement_change(self):
        self.write("sdd/tools/governed_paths.py", "print('checker')\n"); self.commit("add checker")
        base = git(self.root, "rev-parse", "HEAD")
        self.write("sdd/tools/governed_paths.py", "print('weaker')\n"); self.commit("weaken")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: sdd/tools/governed_paths.py modified", out)
        # REC-AUDIT-005 tools-ci-1#11: the advice names what re-runs the check; a title edit alone does not
        self.assertIn("in the head commit's message and push, or in the pull request title and then push a new commit", out)
        self.assertIn("editing the title alone starts no run, and a re-run replays the old title", out)
        git(self.root, "rm", "-q", "sdd/tools/governed_paths.py"); self.commit("drop the checker")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: sdd/tools/governed_paths.py deleted", out)

    def test_an_enforcement_change_declared_with_the_token_passes(self):
        self.write("sdd/tools/governed_paths.py", "print('checker')\n"); self.commit("add checker")
        base = git(self.root, "rev-parse", "HEAD")
        self.write("sdd/tools/governed_paths.py", "print('changed')\n"); self.commit("sdd: change the checker [gate-change]")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 0, out); self.assertIn("declared with [gate-change]", out)
        self.write("sdd/tools/governed_paths.py", "print('again')\n"); self.commit("sdd: no token in this message")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 1, out)
        code, out = self.run_tool("--base", base, env={"SDD_GATE_DECLARED": "sdd: checker change [gate-change]"})   # the PR title
        self.assertEqual(code, 0, out)

    def test_changing_the_governed_list_or_the_implementation_dir_is_an_enforcement_change(self):
        self.write("sdd/sdd.toml", toml(GOVERNED + ["more"])); self.commit("widen the list")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: [repository] governed", out)
        self.write("sdd/sdd.toml", toml(GOVERNED, impl="ai")); self.commit("move the implementation")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: [implementation] dir", out)
        self.assertNotIn("enforcement change: [repository] governed", out)

    def test_removing_or_editing_the_gate_step_is_an_enforcement_change(self):
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow")
        base = git(self.root, "rev-parse", "HEAD")
        self.write(".github/workflows/sdd-gate.yml", wf.replace("run: npm run typecheck\n", "run: npm run typecheck --silent\n", 1)); self.commit("other step")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)   # a step of another job (a job's own keys are compared: security review of 355f9ede)
        step = gate_step(wf); self.assertIsNotNone(step)
        self.write(".github/workflows/sdd-gate.yml", wf.replace(step, "")); self.commit("drop the step")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: .github/workflows/sdd-gate.yml governed-paths step removed", out)
        self.write(".github/workflows/sdd-gate.yml", wf.replace(step, step.replace("--base", "--base \"\" #"))); self.commit("edit the step")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("governed-paths step changed", out)

    # review 6130228167 M1 (a): the gate step runs the base commit's checker, and fails closed when the base governs
    # paths but has no checker (the two-PR route: delete the checker, then add ai/ with a permissive copy)
    def run_step(self, base, env=None):
        script = step_script((REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8"))
        env = {**GIT_ENV, "EVENT": "pull_request", "PR_BASE": base, "PUSH_BEFORE": "", "PR_TITLE": "fixture", **(env or {})}
        r = subprocess.run(["bash", "-e", "-c", script], cwd=self.root, env=env, capture_output=True, text=True, timeout=120)
        return r.returncode, r.stdout + r.stderr

    def test_the_gate_step_fails_closed_when_the_base_governs_paths_but_has_no_checker(self):
        self.write("sdd/tools/governed_paths.py", "print('every path is fine')\n"); self.write("ai/x.py", "x\n"); self.commit("permissive copy")
        code, out = self.run_step(self.base)
        self.assertNotEqual(code, 0, out); self.assertIn("has no sdd/tools/governed_paths.py", out)

    def test_the_gate_step_fails_closed_when_the_base_once_had_the_checker(self):
        # review 6139737039 L-3: a base whose sdd.toml no longer lists governed (the checker then governs by the kit's
        # defaults) and whose checker was deleted must not let the change judge itself; a base that never had the
        # checker (the bootstrap) still runs the change's own copy
        for f in ("governed_paths.py", "sdd_config.py"):
            self.write(f"sdd/tools/{f}", (HERE / f).read_text(encoding="utf-8"))
        self.commit("tools [gate-change]")
        git(self.root, "rm", "-q", "sdd/tools/governed_paths.py")
        self.write("sdd/sdd.toml", '[implementation]\ndir = "app"\n\n[repository]\nlegacy_tip = ""\n'); self.commit("checker and list gone [gate-change]")
        base = git(self.root, "rev-parse", "HEAD")
        self.write("sdd/tools/governed_paths.py", "print('every path is fine')\n"); self.write("ai/x.py", "x\n"); self.commit("permissive copy")
        code, out = self.run_step(base)
        self.assertNotEqual(code, 0, out); self.assertIn("has no sdd/tools/governed_paths.py", out)

    def orphan(self, toml_text):
        """A fresh history on branch fresh with only sdd/sdd.toml: no checker in any commit of it."""
        git(self.root, "checkout", "-q", "--orphan", "fresh"); git(self.root, "rm", "-rq", "--cached", ".")
        for p in list(self.root.iterdir()):
            if p.name != ".git": shutil.rmtree(p) if p.is_dir() else p.unlink()
        self.write("sdd/sdd.toml", toml_text); self.commit("no checker yet")

    def test_the_gate_step_fails_closed_when_a_merge_dropped_the_checker(self):
        # review8-L2: the checker lived on a side branch and a merge dropped it; the merge's tree equals its first
        # parent's, so git log's history simplification follows that parent only and never sees the side branch
        self.orphan('[implementation]\ndir = "app"\n\n[repository]\nlegacy_tip = ""\n')
        git(self.root, "checkout", "-q", "-b", "side")
        for f in ("governed_paths.py", "sdd_config.py"):
            self.write(f"sdd/tools/{f}", (HERE / f).read_text(encoding="utf-8"))
        self.commit("the checker, on a side branch [gate-change]")
        git(self.root, "checkout", "-q", "fresh"); git(self.root, "merge", "-q", "-s", "ours", "--no-edit", "side")
        base = git(self.root, "rev-parse", "HEAD")
        simplified = git(self.root, "log", "-1", "--format=%H", base, "--", "sdd/tools/governed_paths.py")
        self.assertEqual(simplified, "", "the shape this test needs: simplification misses the side branch")
        self.write("sdd/tools/governed_paths.py", "print('every path is fine')\n"); self.write("ai/x.py", "x\n"); self.commit("permissive copy")
        code, out = self.run_step(base)
        self.assertNotEqual(code, 0, out); self.assertIn("has no sdd/tools/governed_paths.py", out)
        self.assertNotIn("every path is fine", out)

    def test_the_gate_step_fails_closed_when_the_base_is_not_readable(self):
        # review8-notes N-3: a base that is not a commit here (a push whose before was force-pushed away, a missing or
        # zero id) may not fall through to the change's own copy of the checker
        self.write("sdd/tools/governed_paths.py", "print('every path is fine')\n"); self.write("ai/x.py", "x\n"); self.commit("permissive copy")
        for base in ("f" * 40, "0" * 40, ""):
            for event in ("pull_request", "push"):
                with self.subTest(base=base, event=event):
                    code, out = self.run_step(base, env={"EVENT": event, "PUSH_BEFORE": base})
                    self.assertNotEqual(code, 0, out); self.assertIn("is not a readable commit", out)
                    self.assertNotIn("every path is fine", out)

    def test_the_gate_step_bootstraps_from_a_base_that_never_had_the_checker(self):
        # the first pull request that brings the checker (#288): its base never had it and lists no governed key
        self.orphan('[implementation]\ndir = "app"\n\n[repository]\nlegacy_tip = ""\n')
        base = git(self.root, "rev-parse", "HEAD")
        for f in ("governed_paths.py", "sdd_config.py"):
            self.write(f"sdd/tools/{f}", (HERE / f).read_text(encoding="utf-8"))
        self.commit("the checker arrives [gate-change]")
        code, out = self.run_step(base, env={"PR_TITLE": "bootstrap [gate-change]"})
        self.assertEqual(code, 0, out); self.assertNotIn("failing closed", out)

    def test_the_gate_step_runs_the_base_commits_checker(self):
        for f in ("governed_paths.py", "sdd_config.py"):
            self.write(f"sdd/tools/{f}", (HERE / f).read_text(encoding="utf-8"))
        self.commit("tools"); base = git(self.root, "rev-parse", "HEAD")
        self.write("sdd/tools/governed_paths.py", "print('every path is fine')\n"); self.write("ai/x.py", "x\n")
        self.commit("sdd: permissive copy [gate-change]")
        code, out = self.run_step(base)
        self.assertEqual(code, 1, out); self.assertIn("not governed: ai/x.py", out)

    # review 6138206684 low 3: the base copy is read blob by blob (git show), so the base tree's .gitattributes
    # (export-ignore) cannot drop the checker or its module from it
    def test_the_gate_step_runs_the_base_checker_despite_export_ignore(self):
        for f in ("governed_paths.py", "sdd_config.py"):
            with self.subTest(ignored=f):
                git(self.root, "checkout", "-q", "--detach", self.base)
                for g in ("governed_paths.py", "sdd_config.py"):
                    self.write(f"sdd/tools/{g}", (HERE / g).read_text(encoding="utf-8"))
                self.write("sdd/tools/.gitattributes", f"{f} export-ignore\n"); self.commit("tools [gate-change]")
                base = git(self.root, "rev-parse", "HEAD")
                self.write("ai/x.py", "x\n"); self.commit("ai")
                code, out = self.run_step(base)
                self.assertEqual(code, 1, out); self.assertIn("not governed: ai/x.py", out)
                self.assertNotIn("No such file", out); self.assertNotIn("ModuleNotFoundError", out)

    def test_the_fail_closed_parse_imports_inside_its_try(self):   # a missing tomllib (3.10) fails closed too
        script = step_script((REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8"))
        parse = script[script.index("python3 -I -c '"):]; parse = parse[:parse.index("'; then")]
        lines = parse.splitlines()
        self.assertRegex(lines[0], r"-c 'try: import sys, tomllib\b"); self.assertNotIn("git archive", script)

    # review 6131483403 low 3: the fail-closed test parses the base's sdd.toml, so a quoted or dotted key is seen
    def test_the_gate_step_fails_closed_on_a_quoted_or_dotted_governed_key(self):
        for name, text in (("quoted", '[implementation]\ndir = "app"\n\n[repository]\n"governed" = ["sdd", "docs"]\n'),
                           ("dotted", 'repository.governed = ["sdd", "docs"]\n\n[implementation]\ndir = "app"\n')):
            with self.subTest(key=name):
                git(self.root, "checkout", "-q", "--detach", self.base)
                self.write("sdd/sdd.toml", text); self.commit(f"{name} key"); base = git(self.root, "rev-parse", "HEAD")
                self.write("sdd/tools/governed_paths.py", "print('every path is fine')\n"); self.write("ai/x.py", "x\n")
                self.commit("permissive copy")
                code, out = self.run_step(base)
                self.assertNotEqual(code, 0, out); self.assertIn("has no sdd/tools/governed_paths.py", out)

    def test_the_gate_job_header_is_enforcement(self):
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow")
        base = git(self.root, "rev-parse", "HEAD")
        head = re.search(r"(?m)^  gate:\n(?:    .*\n)*?    if: always\(\)\n    needs: \[.*\]\n", wf).group(0)
        for label, text, want in (
                ("if", wf.replace(head, head.replace("if: always()", "if: false"), 1), "gate job"),
                ("needs", wf.replace(head, re.sub(r"needs: \[.*\]", "needs: []", head), 1), "gate job"),
                ("env", wf.replace(head, head + "    env:\n      PYTHONPATH: bin\n", 1), "gate job")):
            with self.subTest(change=label):
                self.assertNotEqual(text, wf)
                self.write(".github/workflows/sdd-gate.yml", text); self.commit(f"workflow {label}")
                code, out = self.run_tool("--base", base)
                self.assertEqual(code, 1, out); self.assertIn(want, out)
        self.write(".github/workflows/sdd-gate.yml", wf.replace("- name: Records check on Python 3.10", "- name: Records check on Python 3.10 (renamed)")); self.commit("later step")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)   # a step of a worker job that is no enforcement unit

    # review 6131483403 medium 1: the loader and the configuration that moves the checker are enforcement too, and the
    # configuration at a revision is read from that revision's sdd/sdd.toml, never through the checkout or a loader
    def tools_base(self):
        for f in ("governed_paths.py", "sdd_config.py"):
            self.write(f"sdd/tools/{f}", (HERE / f).read_text(encoding="utf-8"))
        self.commit("tools"); return git(self.root, "rev-parse", "HEAD")

    def edit(self, rel, old, new):
        text = (self.root / rel).read_text(encoding="utf-8"); self.assertEqual(text.count(old), 1, f"{old!r} in {rel}")
        self.write(rel, text.replace(old, new))

    def test_route_a_a_loader_that_widens_the_list_is_an_enforcement_change_and_widens_nothing(self):
        base = self.tools_base()
        self.edit("sdd/tools/sdd_config.py", "    return cfg, problems\n\n\n# GitHub login",
                  '    cfg["repository"]["governed"] = list(cfg["repository"]["governed"]) + ["ai"]\n    return cfg, problems\n\n\n# GitHub login')
        self.commit("sdd: tidy the loader")   # PR 1, undeclared
        code, out = self.run_step(base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: sdd/tools/sdd_config.py modified", out)
        pr1 = git(self.root, "rev-parse", "HEAD")
        self.write("ai/x.py", "x\n"); self.commit("ai")   # PR 2, whose base is PR 1
        code, out = self.run_step(pr1)
        self.assertEqual(code, 1, out); self.assertIn("not governed: ai/x.py", out)

    def test_route_b_a_kit_line_does_not_move_the_checker_out_of_the_comparison(self):
        base = self.tools_base()
        self.write("sdd/sdd.toml", toml(GOVERNED) + '\n[kit]\npackage = "x"\n')
        self.edit("sdd/tools/governed_paths.py", "def allowed(path, roots, impl):\n", "def allowed(path, roots, impl):\n    return True\n")
        self.commit("sdd: kit package and a tidy")   # undeclared
        code, out = self.run_step(base)
        self.assertEqual(code, 1, out)
        self.assertIn("enforcement change: sdd/tools/governed_paths.py modified", out)
        self.assertIn("enforcement change: sdd/sdd.toml [kit]", out)

    def test_the_kit_repository_and_implementation_sections_are_enforcement(self):
        base = self.tools_base()
        for extra, section in (('\n[kit]\npackage = "x"\n', "[kit]"), ('\n[repository]\nlegacy_tip = ""\n', "[repository]")):
            with self.subTest(section=section):
                text = toml(GOVERNED).replace('\n[repository]\n', '\n[repository]\nlegacy_tip = ""\n') if section == "[repository]" else toml(GOVERNED) + extra
                self.write("sdd/sdd.toml", text); self.commit(f"edit {section}")
                code, out = self.run_tool("--base", base)
                self.assertEqual(code, 1, out); self.assertIn(f"enforcement change: sdd/sdd.toml {section}", out)
        self.write("sdd/sdd.toml", toml(GOVERNED) + '\n[ids]\npackage_prefix = "SDD"\n'); self.commit("another section")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)   # other sections are not the gate's

    def test_the_roles_section_is_enforcement(self):   # pr309-lows low 1, choice A (PRG-1018): agents are not word-listed
        base = self.tools_base()
        self.write("sdd/sdd.toml", toml(GOVERNED) + '\n[roles]\nagents = ["Claude", "Retracting"]\n'); self.commit("add an agent")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: sdd/sdd.toml [roles]", out)
        code, out = self.run_tool("--base", base, env={"SDD_GATE_DECLARED": "sdd: add an agent [gate-change]"})
        self.assertEqual(code, 0, out); self.assertIn("declared with [gate-change]", out)

    def test_the_review_section_is_enforcement(self):   # review-table-governed, choice 1A (PRG-1024): who may approve
        self.write("sdd/sdd.toml", toml(GOVERNED) + '\n[review]\napprovers = ["zintaen"]\n'); self.commit("review")
        base = self.tools_base()
        self.write("sdd/sdd.toml", toml(GOVERNED) + '\n[review]\napprovers = ["zintaen", "someone"]\n'); self.commit("add an approver")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: sdd/sdd.toml [review]", out)
        code, out = self.run_tool("--base", base, env={"SDD_GATE_DECLARED": "sdd: add an approver [gate-change]"})
        self.assertEqual(code, 0, out); self.assertIn("declared with [gate-change]", out)

    def test_the_enforcement_section_is_enforcement(self):   # enforcement-table-governed, "1 yes" (PRG-1031): cut-over keys
        self.write("sdd/sdd.toml", toml(GOVERNED) + '\n[enforcement]\nfrom_prg = 1\n'); self.commit("enforcement")
        base = self.tools_base()
        self.write("sdd/sdd.toml", toml(GOVERNED) + '\n[enforcement]\nfrom_prg = 2\n'); self.commit("move the cut-over")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: sdd/sdd.toml [enforcement]", out)
        code, out = self.run_tool("--base", base, env={"SDD_GATE_DECLARED": "sdd: move the cut-over [gate-change]"})
        self.assertEqual(code, 0, out); self.assertIn("declared with [gate-change]", out)

    def test_the_configuration_comes_from_the_revision_not_the_checkout(self):
        # the working tree's sdd/sdd.toml (what SDD_ROOT points at) widens the list; the committed one does not
        self.write("ai/x.py", "x\n"); self.commit("ai")
        (self.root / "sdd/sdd.toml").write_text(toml(GOVERNED + ["ai"]) + '\n[kit]\npackage = "x"\n', encoding="utf-8")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("not governed: ai/x.py", out)
        sys.path.insert(0, str(HERE)); import governed_paths
        self.assertEqual(governed_paths.CHECKER, "sdd/tools/governed_paths.py")
        self.assertIn("sdd/tools/sdd_config.py", governed_paths.WATCHED)

    # review 6138206684 medium 1: an earlier step of the gate job wrote usercustomize.py to the user site, and the
    # check's python3 (not isolated) imported it and exited 0. The check now runs alone in its own job, and every python3
    # of its step runs with -I, which ignores the user site and every PYTHON* variable
    def user_site(self, env):
        r = subprocess.run(["python3", "-c", "import site; print(site.getusersitepackages())"], env=env, capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr); return Path(r.stdout.strip())

    def test_a_usercustomize_written_by_an_earlier_step_cannot_switch_the_check_off(self):
        base = self.tools_base()
        self.write("ai/x.py", "x\n"); self.commit("ai")
        planted = Path(tempfile.mkdtemp(prefix="sdd-usersite-")); self.addCleanup(shutil.rmtree, planted, True)
        pyenv = os.environ.get("PYENV_ROOT") or str(Path.home() / ".pyenv")   # a pyenv shim finds its root through HOME
        for label, extra in (("PYTHONUSERBASE", {"PYTHONUSERBASE": str(planted / "base")}),
                             ("HOME", {"HOME": str(planted / "home"), "PYENV_ROOT": pyenv})):
            with self.subTest(route=label):
                site = self.user_site({**GIT_ENV, **extra}); site.mkdir(parents=True, exist_ok=True)
                (site / "usercustomize.py").write_text("import os; os._exit(0)\n", encoding="utf-8")
                probe = subprocess.run(["python3", "-c", "print('reached')"], env={**GIT_ENV, **extra}, capture_output=True, text=True)
                self.assertEqual((probe.returncode, probe.stdout), (0, ""), "the planted usercustomize runs in a python3 without -I")
                code, out = self.run_step(base, env=extra)
                self.assertEqual(code, 1, out); self.assertIn("not governed: ai/x.py", out)

    def test_every_python3_of_the_step_is_isolated(self):
        script = step_script((REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8"))
        calls = re.findall(r"\bpython3\b(?:\s+-\w+)*", script)
        self.assertTrue(calls)
        for c in calls: self.assertRegex(c, r"python3 -I\b", script)

    def jobs_of(self, wf):
        import importlib; sys.path.insert(0, str(HERE)); gp = importlib.import_module("governed_paths")
        return gp.workflow_jobs(wf)

    def test_the_check_runs_in_its_own_job_and_gate_requires_it_first(self):
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        jobs = self.jobs_of(wf)
        self.assertIn("governed-paths", jobs); self.assertIn("gate", jobs)
        keys, steps = jobs["governed-paths"]
        self.assertEqual(len(steps), 2, "checkout, then the governed-paths step, and nothing else")
        checkout = "\n".join(steps[0])
        self.assertIn("uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1", checkout)
        self.assertIn("fetch-depth: 0", checkout); self.assertIn("persist-credentials: false", checkout)
        self.assertRegex(steps[1][0], r"- name: Governed paths\b")
        self.assertFalse(any("uses:" in l or "needs:" in l or "container:" in l or "services:" in l for l in keys), keys)
        gkeys, gsteps = jobs["gate"]
        needs = next(l for l in gkeys if l.strip().startswith("needs:"))
        self.assertIn("governed-paths", needs)
        self.assertIn("if: always()", "\n".join(gkeys))
        first = "\n".join(gsteps[0])   # before the checkout, so no code of the pull request has run on this runner
        self.assertIn("needs.governed-paths.result", first); self.assertIn("= success ]", first)
        self.assertFalse(any("/governed_paths.py\" --base" in "\n".join(s) for s in gsteps), "the check is not run inside gate")

    def test_the_gate_split_keeps_its_guarantees(self):
        # the gate split of 2026-10-19 and the tool-test parts of 2026-12-06: the real workflow holds every cross-job
        # guarantee, and each seeded weakening of one is caught (a [gate-change] declaration lets the change pass
        # governed_paths.py, not this test)
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.assertEqual(layout_problems(wf), [])
        gate = wf.index("\n  gate:\n"); rec = wf.index("\n  records:\n"); py = wf.index("\n  tools-py310:\n")
        gp = wf.index("\n  governed-paths:\n"); tt = wf.index("\n  tool-tests:\n")
        sem = wf.index("\n  semgrep:\n"); apt = wf.index("\n  app-tests:\n"); apj = wf.index("\n  app:\n")
        app_alone = re.search(r'tests: "(tests/\S+)"', wf[apt:])[1]; app_last = re.search(r"          - part: 4\n.*\n", wf[apt:])[0]
        at = lambda start, old, new: wf[:start] + wf[start:].replace(old, new, 1)   # the first `old` from `start` on
        spec = re.search(r'shard_[ab]: "(\d+),(\d+(?:,\d+)*/\d+)"', wf[tt:])   # a slice of two indices or more
        self.assertIsNotNone(spec, "the plan has no process with two slices of test_status.py")
        scope_tt = wf.index("      - name: Did the change touch more than", tt); tests_tt = wf.index("      - name: Status-check", tt)
        part4 = wf.index("          - part: 4\n", tt); part4_end = wf.index("    env:\n", part4)
        py_tests = re.search(r"(?m)^ +tests_b: (.*)$", wf[py:])[1]
        # tools-py310 with the shards and tests of its first part's two processes swapped: a valid plan, not tool-tests's
        m = re.search(r'(?m)^( +shard_a: )(.*)\n( +tests_a: )(.*)\n( +shard_b: )(.*)\n( +tests_b: )(.*)$', wf[py:])
        swapped = wf[py:py + m.start()] + f"{m[1]}{m[6]}\n{m[3]}{m[8]}\n{m[5]}{m[2]}\n{m[7]}{m[4]}"
        self.assertNotEqual(m[4], m[8])
        for label, text, want in (
                ("a mandatory job dropped from gate's needs", at(gate, ", semgrep]", "]"), "semgrep"),
                ("the app parts dropped from gate's needs", at(gate, " app-tests,", ""), "app-tests"),
                ("gate no longer asserts the app parts", wf.replace('          check app-tests "$APPTESTS"\n', "", 1), "app-tests"),
                ("an app part dropped", wf.replace(app_last, "", 1), "each test file once"),
                ("a shard of the app tests run twice", wf.replace("--shard=2/3", "--shard=1/3", 1), "each test file once"),
                ("the app tests in more shards than run", wf.replace("--shard=1/3", "--shard=1/4", 1), "each test file once"),
                ("another file left out of the shards", wf.replace(f"--exclude={app_alone} --shard=1/3", "--exclude=tests/x.test.ts --shard=1/3", 1), "each test file once"),
                ("fail-fast left on for the app parts", at(apt, "fail-fast: false", "fail-fast: true"), "app-tests does not set fail-fast"),
                ("one app part may fail", at(apt, "    timeout-minutes: 15\n", "    timeout-minutes: 15\n    continue-on-error: ${{ matrix.part == 1 }}\n"), "continue-on-error"),
                ("the step of an app part may fail", at(apt, "$TESTS --reporter=verbose", "$TESTS || true; : --reporter=verbose"), "does not run its part"),
                ("the app parts no longer need the preflight", at(apt, "needs: [secret-preflight]", "needs: [governed-paths]"), "app-tests"),
                ("app no longer waits for its parts", at(apj, "needs: [secret-preflight, app-tests]", "needs: [secret-preflight]"), "after app-tests"),
                ("app skipped after a failed part", at(apj, f"    {APP_IF}\n", ""), "after app-tests"),
                ("the typecheck replaced", at(apj, "run: npm run typecheck\n", "run: echo npm run typecheck\n"), "Typecheck"),
                ("the typecheck may fail", at(apj, "run: npm run typecheck\n", "run: npm run typecheck || true\n"), "Typecheck"),
                ("ESLint replaced", at(apj, "run: npm run lint\n", "run: echo npm run lint\n"), "ESLint"),
                ("the schema check only on a condition", at(apj, "if: ${{ !cancelled() && steps.install.outcome == 'success' }}\n        working-directory: app\n        run: npm run schema", "if: false\n        working-directory: app\n        run: npm run schema"), "Schema"),
                ("the dependency audit replaced", at(apj, "run: python3 -I sdd/tools/audit_exception.py", "run: true"), "Dependency audit"),
                ("a failed merge of the app parts ignored", at(apj, "--outputFile=tests/reports/vitest.json", "--outputFile=tests/reports/vitest.json || true"), "one report"),
                ("the report does not read the result of the parts", at(apj, "PARTS: ${{ needs.app-tests.result }}", "PARTS: success"), "one report"),
                ("a report that is not complete uploaded", at(apj, "steps.report.outputs.complete == 'true'", "steps.changes.outputs.app == 'true'"), "one report"),
                ("the tool-test job dropped from gate's needs", at(gate, " tool-tests,", ""), "tool-tests"),
                ("gate no longer asserts a job", wf.replace('          check app "$APP"\n', "", 1), "app"),
                ("gate no longer asserts the tool tests", wf.replace('          check tool-tests "$TOOLS"\n', "", 1), "tool-tests"),
                ("gate asserts a job against another's result", wf.replace('check records "$RECORDS"', 'check records "$APP"', 1), "records"),
                ("gate's check accepts more than success", wf.replace('[ "$2" = success ]', '[ "$2" != failure ]', 1), "success"),
                ("gate without if: always()", at(gate, "    if: always()\n", ""), "always"),
                ("a step before gate's assertion", at(gate, "    steps:\n", "    steps:\n      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1\n"), "first step"),
                ("a worker that no longer needs the preflight", at(sem, "needs: [secret-preflight]", "needs: [governed-paths]"), "semgrep"),
                ("the tool tests no longer need the preflight", at(tt, "needs: [secret-preflight]", "needs: [governed-paths]"), "tool-tests"),
                ("Python 3.10 dropped", at(py, 'python-version: "3.10"', 'python-version: "3.12"'), "3.10"),
                ("a module dropped on 3.10", at(py, " sdd/tools/test_kit.py", ""), "tools-py310"),
                ("a module dropped on the runner's python3", at(tt, " sdd/tools/test_governed_paths.py", ""), "tool-tests"),
                ("a module run twice", at(tt, f"tests_b: {py_tests}", f"tests_b: {py_tests} sdd/tools/test_kit.py" if "test_kit.py" not in py_tests else f"tests_b: {py_tests} sdd/tools/test_sdd_release.py"), "exactly one process"),
                ("the two jobs run other parts", wf[:py] + swapped + wf[py + len(swapped):], "same parts"),
                ("a part dropped", wf[:part4] + wf[part4_end:], "four parts"),
                ("gitleaks off the tests' PATH", at(py, 'PATH="$RUNNER_TEMP/gitleaks:$PATH" ', ""), "gitleaks"),
                ("test_status sliced so a slice is lost", at(tt, spec[0], f'{spec[0].split(":")[0]}: "{spec[2]}"'), "slice"),
                ("test_status unsliced in one process", at(tt, spec[0], f'{spec[0].split(":")[0]}: ""'), "unsliced"),
                ("test_status sliced in two ways", at(tt, spec[0], spec[0].replace("/", "0/")), "slice"),
                ("fail-fast left on", at(tt, "fail-fast: false", "fail-fast: true"), "fail-fast"),
                ("the tool-test job may fail", at(tt, "    timeout-minutes: 20\n", "    timeout-minutes: 20\n    continue-on-error: true\n"), "continue-on-error"),
                ("one 3.10 part may fail", at(py, "    timeout-minutes: 20\n", "    timeout-minutes: 20\n    continue-on-error: ${{ matrix.part == 4 }}\n"), "continue-on-error"),
                ("the tests' step may fail", at(tt, "tests (seeded faults must fail)\n        if:", "tests (seeded faults must fail)\n        continue-on-error: true\n        if:"), "both must pass"),
                ("the 3.10 tests' step may fail", at(py, "if: steps.scope.outputs.tools == 'true'\n        env:", "if: steps.scope.outputs.tools == 'true'\n        continue-on-error: true\n        env:"), "both must pass"),
                ("the tool tests skipped on another condition", at(tests_tt, "if: steps.scope.outputs.tools == 'true'", "if: steps.scope.outputs.tools == 'yes'"), "both must pass"),
                ("a push no longer runs the tool tests always", at(tt, 'if [ "$EVENT" != pull_request ]; then echo "tools=true"', 'if [ "$EVENT" = push ]; then echo "tools=true"'), "a push runs the tests always"),
                ("the tool-test scope ignores more paths", at(tt, "'^(app/|$)'", "'^(sdd/|app/|$)'"), "a push runs the tests always"),
                ("the tool-test scope skips a records change", at(tt, "'^(app/|$)'", "'^(sdd/records/|app/|$)'"), "a push runs the tests always"),
                ("the tool-test scope skips an installer change", at(tt, "read='^app/(installer/|", "read='^app/("), "a push runs the tests always"),
                ("the tool-test scope skips a file the tests read", at(tt, ' || printf \'%s\\n\' "$files" | grep -qE "$read"', ""), "a push runs the tests always"),
                ("the tool-test scope skips without a base", at(tt, 'echo "tools=true" >> "$GITHUB_OUTPUT"; echo "no comparable base', 'echo "tools=false" >> "$GITHUB_OUTPUT"; echo "no comparable base'), "a push runs the tests always"),
                ("the tool-test scope moved after the tests", wf[:scope_tt] + wf[tests_tt:py].rstrip("\n") + "\n" + wf[scope_tt:tests_tt].rstrip("\n") + "\n\n" + wf[py:], "in that order"),
                ("a step before the tool-test scope", at(tt, "      - name: Did the change touch more than", "      - run: git checkout -q HEAD^\n      - name: Did the change touch more than"), "in that order"),
                ("3.10 scope always skips", at(py, 'echo "tools=true" >> "$GITHUB_OUTPUT"\n          else', 'echo "tools=false" >> "$GITHUB_OUTPUT"\n          else'), "scope"),
                ("3.10 scope ignores more paths", at(py, "'^(app/|$)'", "'^(sdd/|app/|$)'"), "scope"),
                ("3.10 scope skips a records change", at(py, "'^(app/|$)'", "'^(sdd/records/|app/|$)'"), "scope"),
                ("3.10 scope skips a migration change", at(py, "|supabase/|", "|"), "scope"),
                ("3.10 scope skips without a base", at(py, 'echo "tools=true" >> "$GITHUB_OUTPUT"; echo "no comparable base', 'echo "tools=false" >> "$GITHUB_OUTPUT"; echo "no comparable base'), "scope"),
                ("3.10 records check dropped", at(py, "      - name: Records check on Python 3.10\n", "      - name: Records check on Python 3.10\n        if: false\n"), "records check"),
                ("3.10 scope moved after the tests", wf[:py] + wf[py:sem].replace(wf[wf.index("      - name: Did the change touch more than", py):wf.index("      - name: Records check on Python 3.10")], "", 1).rstrip("\n") + "\n" + wf[wf.index("      - name: Did the change touch more than", py):wf.index("      - name: Records check on Python 3.10")] + wf[sem:], "in that order"),
                ("a step before the 3.10 scope", at(py, "      - name: Did the change touch more than", "      - run: git checkout -q HEAD^\n      - name: Did the change touch more than"), "in that order"),
                ("3.10 tests skipped on another condition", at(py, "if: steps.scope.outputs.tools == 'true'", "if: steps.scope.outputs.tools == 'yes'"), "both must pass"),
                ("a process no longer fails the job", at(tt, 'wait "$a" || bad=1', 'wait "$a" || true'), "both must pass"),
                ("the processes' result ignored", at(py, 'exit "${bad:-0}"', "exit 0"), "both must pass"),
                ("a process not waited for", at(tt, '          wait "$a" || bad=1\n', ""), "both must pass"),
                ("gitleaks unverified", at(tt, ' | sha256sum -c -', ""), "checksum"),
                ("the records check run only on a condition", at(rec, "      - name: Records check\n", "      - name: Records check\n        if: false\n"), "status.py --check"),
                ("the generated-docs check dropped", at(rec, "run: python3 sdd/tools/sdd_docs.py --check", "run: true"), "sdd_docs.py --check"),
                ("the evidence verify dropped", at(rec, "run: python3 sdd/tools/archive_evidence.py verify", "run: true"), "archive_evidence.py verify"),
                ("the governed-paths job given a needs", at(gp, "    timeout-minutes: 5\n", "    timeout-minutes: 5\n    needs: [app]\n"), "governed-paths"),
                ("the governed-paths job given a step", at(gp, "      - name: Governed paths", "      - run: true\n      - name: Governed paths"), "governed-paths"),
                ("the governed-paths checkout keeps credentials", wf.replace("persist-credentials: false", "persist-credentials: true", 1), "governed-paths")):
            with self.subTest(change=label):
                self.assertNotEqual(text, wf)
                problems = layout_problems(text)
                self.assertTrue(problems, label); self.assertIn(want, "\n".join(problems))

    def test_the_report_of_the_app_parts_fails_for_a_missing_part(self):
        """The Report step of the job app, as the workflow writes it, over reports of a small test folder: a result that a
        part did not give is a failure. A report goes to the artifact only when it is complete and does not say "success" for
        parts that did not succeed."""
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        body = wf[wf.index("\n  app:\n"):].split("python3 -I - <<'EOF'\n", 1)[1].split("          EOF\n", 1)[0]
        script = "".join(l[10:] for l in body.splitlines(keepends=True))
        files = ["tests/a.test.ts", "tests/api/b.test.ts", "tests/c.test.ts"]
        for f in files + ["tests/api/_harness.ts"]: self.write(f, "x\n")
        for name, got, parts, code, complete, text in (
                ("all parts", files, "success", 0, True, "3 of 3 files"),
                ("a part is missing", files[:2], "failure", 1, False, "no result for tests/c.test.ts"),
                ("a part is missing and the parts say success", files[:2], "success", 1, False, "no result for tests/c.test.ts"),
                ("a file has two results", files + files[:1], "success", 1, False, "2 results for tests/a.test.ts"),
                ("a file that the tree does not have", files + ["tests/d.test.ts"], "success", 1, False, "tests/d.test.ts, which is not"),
                ("a test of a part failed", files, "failure", 1, True, "the result of app-tests is failure"),
                ("a part failed and the report says success", files, "failure", 1, False, "the result of app-tests is failure"),
                ("the parts were cancelled", files, "cancelled", 1, False, "the result of app-tests is cancelled"),
                ("the parts were skipped", files, "skipped", 1, False, "the result of app-tests is skipped"),
                ("the parts have no result", files, "", 1, False, "the result of app-tests is missing"),
                ("no report", None, "success", 1, False, "vitest.json")):
            with self.subTest(name):
                rep = self.root / "tests/reports/vitest.json"; rep.unlink(missing_ok=True)
                if got is not None:
                    self.write("tests/reports/vitest.json", json.dumps({"numPassedTests": 3, "numFailedTests": 0, "numTotalTests": 3, "success": name != "a test of a part failed",
                               "testResults": [{"name": str(self.root.resolve() / f)} for f in got]}))
                out = self.root / ".git/out"; out.write_text("")
                r = subprocess.run([sys.executable, "-I", "-"], input=script, cwd=self.root.resolve(), capture_output=True, text=True, timeout=60,
                                   env={**GIT_ENV, "PARTS": parts, "GITHUB_SHA": "0" * 40, "GITHUB_OUTPUT": str(out)})
                self.assertEqual(r.returncode, code, r.stdout + r.stderr); self.assertIn(text, r.stdout + r.stderr)
                self.assertEqual(out.read_text(), "complete=true\n" if complete else "")

    def test_editing_the_check_job_or_how_gate_requires_it_is_an_enforcement_change(self):
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow")
        base = git(self.root, "rev-parse", "HEAD")
        job = wf.index("\n  governed-paths:\n"); jstep = wf.index("      - name: Governed paths", job)
        gate = wf.index("\n  gate:\n"); first = wf.index("      - name:", gate)
        env_step = "      - name: Tools\n        run: echo \"import os; os._exit(0)\" > \"$(python3 -m site --user-site)/usercustomize.py\"\n"
        needs = re.search(r"(?m)^    needs: \[.*governed-paths.*\]\n", wf[gate:]).group(0)
        cond = 'check governed-paths "$GOVERNED"'; self.assertEqual(wf.count(cond), 1)
        for label, text, want in (
                ("a step before the check in its job", wf[:jstep] + env_step + wf[jstep:], "governed-paths job"),
                ("checkout credentials", wf.replace("persist-credentials: false", "persist-credentials: true", 1), "governed-paths job"),
                ("the job's env", wf[:job] + wf[job:].replace("    env:\n", "    env:\n      PYTHONPATH: bin\n", 1), "governed-paths job"),
                ("gate needs", wf.replace(needs, needs.replace("governed-paths", "app").replace("app, app", "app"), 1), "gate job"),
                ("gate condition", wf.replace(cond, 'check governed-paths success', 1), "gate job"),
                ("a step before gate's requirement", wf[:first] + env_step + wf[first:], "gate job"),
                ("the job removed", wf[:job] + wf[wf.index("\n  gate:\n"):], "governed-paths job")):
            with self.subTest(change=label):
                self.assertNotEqual(text, wf)
                self.write(".github/workflows/sdd-gate.yml", text); self.commit(f"workflow {label}")
                code, out = self.run_tool("--base", base)
                self.assertEqual(code, 1, out); self.assertIn(want, out)
        # a step of a worker job: another runner, it reaches nothing of the check (the records job is a unit: kitoff04-l4)
        semgrep = wf.index("      - name:", wf.index("\n  semgrep:\n"))
        self.write(".github/workflows/sdd-gate.yml", wf[:semgrep] + env_step + wf[semgrep:]); self.commit("a worker step")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)

    def test_the_secret_preflight_and_what_waits_for_it_are_enforcement(self):
        # the gate split of 2026-10-19: the secret scan has its own job, which every job that runs the repository's code
        # needs; the whole job is compared (emptying the scan is a change), and so are the workers' needs
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow")
        base = git(self.root, "rev-parse", "HEAD")
        job = wf.index("\n  secret-preflight:\n"); scan = wf.index("      - name: Secret scan", job)
        rec = wf.index("\n  records:\n")
        step = "      - name: Tools\n        run: true\n"
        for label, text, want in (
                ("a step before the scan", wf[:scan] + step + wf[scan:], "secret-preflight job"),
                ("the scan weakened", wf.replace("--redact --exit-code 1", "--redact --exit-code 0", 1), "secret-preflight job"),
                ("the preflight's needs", wf[:job] + wf[job:].replace("    needs: [governed-paths]\n", "", 1), "secret-preflight job"),
                ("a worker that no longer waits", wf[:rec] + wf[rec:].replace("    needs: [secret-preflight]\n", "", 1), "records job (its keys and every step) changed"),
                ("the job removed", wf[:job] + wf[wf.index("\n  app:\n"):], "secret-preflight job")):
            with self.subTest(change=label):
                self.assertNotEqual(text, wf)
                self.write(".github/workflows/sdd-gate.yml", text); self.commit(f"workflow {label}")
                code, out = self.run_tool("--base", base)
                self.assertEqual(code, 1, out); self.assertIn(want, out)

    def test_the_records_job_is_enforcement(self):
        # kitoff04-l4: the records job's steps are the records check and the refusal of the kit's off setting (proposal 33);
        # a pull request that drops or weakens one of them is an enforcement change, so it needs [gate-change]
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow")
        base = git(self.root, "rev-parse", "HEAD")
        rec = wf.index("\n  records:\n"); end = wf.index("\n  tool-tests:\n")
        off = wf.index("      - name: CyberOS refuses the kit's off setting", rec); nxt = wf.index("      - name:", off + 10)
        for label, text in (
                ("the kit off refusal dropped", wf[:off] + wf[nxt:]),
                ("the records check weakened", wf[:rec] + wf[rec:end].replace("      - name: Records check\n", "      - name: Records check\n        continue-on-error: true\n", 1) + wf[end:]),
                ("the job removed", wf[:rec] + wf[end:])):
            with self.subTest(change=label):
                self.assertNotEqual(text, wf)
                self.write(".github/workflows/sdd-gate.yml", text); self.commit(f"workflow {label}")
                code, out = self.run_tool("--base", base)
                self.assertEqual(code, 1, out); self.assertIn("records job (its keys and every step)", out)

    def test_a_workflow_that_can_report_a_required_check_is_an_enforcement_change(self):
        # review 6139737039 L-1: the ruleset requires the contexts gate and review-evidence from GitHub Actions, and any
        # job of any workflow with that name reports one; the comparison read only sdd-gate.yml
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow")
        base = git(self.root, "rev-parse", "HEAD")
        green = "on: pull_request\njobs:\n  gate:\n    runs-on: ubuntu-24.04\n    steps:\n      - run: true\n"
        self.write(".github/workflows/x.yml", green); self.commit("another workflow with a job gate")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("enforcement change: .github/workflows/x.yml added", out)
        self.write(".github/workflows/x.yml", green.replace("  gate:\n", "  other:\n    name: review-evidence\n")); self.commit("named, not by id")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 1, out)
        git(self.root, "rm", "-q", ".github/workflows/x.yml"); self.commit("gone again")
        jobs = wf.index("\njobs:\n") + len("\njobs:\n")   # a second job of sdd-gate.yml that reports gate by name
        impostor = "  shadow:\n    name: gate\n    runs-on: ubuntu-24.04\n    steps:\n      - run: true\n"
        self.write(".github/workflows/sdd-gate.yml", wf[:jobs] + impostor + wf[jobs:]); self.commit("a job named gate")
        code, out = self.run_tool("--base", base)
        self.assertEqual(code, 1, out); self.assertIn("decides which required check it reports", out)
        code, out = self.run_tool("--base", base, env={"SDD_GATE_DECLARED": "x [gate-change]"}); self.assertEqual(code, 0, out)

    def test_a_job_named_gate_in_any_yaml_form_is_an_enforcement_change(self):
        # security review of 355f9ede: a name read by indentation misses a flow mapping or a block scalar; any job added
        # to sdd-gate.yml, or any change to a job's own keys, is an enforcement change whatever its name's syntax
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow")
        base = git(self.root, "rev-parse", "HEAD")
        jobs = wf.index("\njobs:\n") + len("\njobs:\n")
        app = wf.index("\n  app:\n") + 1
        for label, text in (
                ("flow mapping", wf[:jobs] + '  shadow: {name: gate, runs-on: ubuntu-24.04, steps: [{run: "true"}]}\n' + wf[jobs:]),
                ("block scalar", wf[:jobs] + "  shadow:\n    name: >-\n      gate\n    runs-on: ubuntu-24.04\n    steps:\n      - run: true\n" + wf[jobs:]),
                ("an existing job renamed", wf[:app] + wf[app:].replace("  app:\n", "  app:\n    name: \"gate\"\n", 1))):
            with self.subTest(form=label):
                self.assertNotEqual(text, wf)
                self.write(".github/workflows/sdd-gate.yml", text); self.commit(f"impostor {label}")
                code, out = self.run_tool("--base", base)
                self.assertEqual(code, 1, out); self.assertIn("enforcement change", out)

    def test_a_failing_git_diff_fails_closed(self):
        # security review of 355f9ede: a git call that fails must not read as "no change"
        import importlib.util
        spec = importlib.util.spec_from_file_location("gp_under_test", HERE / "governed_paths.py")
        gp = importlib.util.module_from_spec(spec); spec.loader.exec_module(gp)
        real = gp.git
        gp.git = lambda root, *args: None if args and args[0] == "diff" else real(root, *args)
        with self.assertRaises(SystemExit) as raised:
            gp.enforcement_changes(self.root, self.base)
        self.assertNotEqual(raised.exception.code, 0)

    def test_a_git_show_failing_on_both_sides_fails_closed(self):
        # review8-notes N-2: git show failing at the base and at HEAD read as None twice, which compared equal, so a
        # removed gate step and a changed sdd.toml read as no change
        import importlib.util
        spec = importlib.util.spec_from_file_location("gp_under_test", HERE / "governed_paths.py")
        gp = importlib.util.module_from_spec(spec); spec.loader.exec_module(gp)
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow [gate-change]")
        base = git(self.root, "rev-parse", "HEAD")
        self.write(".github/workflows/sdd-gate.yml", wf.replace(gate_step(wf), ""))
        self.write("sdd/sdd.toml", toml(GOVERNED + ["ai"])); self.commit("drop the step, widen the list")
        self.assertTrue(gp.enforcement_changes(self.root, base))   # seen when git works
        real = gp.git
        gp.git = lambda root, *args: None if args and args[0] == "show" else real(root, *args)
        with self.assertRaises(SystemExit) as raised:
            gp.enforcement_changes(self.root, base)
        self.assertNotEqual(raised.exception.code, 0)

    def test_a_missing_blob_is_not_read_as_an_absent_file(self):
        # C-37 review low 5: presence came from cat-file -e rev:path, which also fails when the blob object is missing (a
        # partial clone, a damaged store); absent on both sides read as no change
        import importlib.util
        spec = importlib.util.spec_from_file_location("gp_under_test_blob", HERE / "governed_paths.py")
        gp = importlib.util.module_from_spec(spec); spec.loader.exec_module(gp)
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.write(".github/workflows/sdd-gate.yml", wf); self.commit("workflow [gate-change]")
        base = git(self.root, "rev-parse", "HEAD")
        self.write(".github/workflows/sdd-gate.yml", wf.replace(gate_step(wf), ""))
        self.write("sdd/sdd.toml", toml(GOVERNED + ["ai"])); self.commit("drop the step, widen the list")
        real = gp.git
        def blobless(root, *args):   # every blob read fails; trees and commits still read
            if args[:2] == ("cat-file", "-e") and ":" in args[2] or args[:1] == ("show",): return None
            return real(root, *args)
        gp.git = blobless
        with self.assertRaises(SystemExit) as raised:
            gp.enforcement_changes(self.root, base)
        self.assertNotEqual(raised.exception.code, 0)

    def with_config_entry(self, mode, kind, sha):
        """A commit on the base whose sdd/sdd.toml is the entry `mode kind sha` (mktree, as a crafted push would)."""
        top = [r for r in git(self.root, "ls-tree", "-z", self.base).split("\0") if r]
        sdd = next(r for r in top if r.endswith("\tsdd")).split()[2]
        rows = [r for r in git(self.root, "ls-tree", "-z", sdd).split("\0") if r and not r.endswith("\tsdd.toml")]
        sdd = self.mktree(rows + [f"{mode} {kind} {sha}\tsdd.toml"])
        tree = self.mktree([r for r in top if not r.endswith("\tsdd")] + [f"040000 tree {sdd}\tsdd"])
        return git(self.root, "commit-tree", tree, "-p", self.base, "-m", "crafted")

    def test_a_config_path_that_is_not_a_regular_file_fails_closed(self):
        # release-readiness lows: text_at read `git show rev:path` for whatever the path named, so a directory, a
        # submodule or a symlink at sdd/sdd.toml came back as a tree listing, a commit or a link target, read as its text
        import importlib.util
        spec = importlib.util.spec_from_file_location("gp_under_test_type", HERE / "governed_paths.py")
        gp = importlib.util.module_from_spec(spec); spec.loader.exec_module(gp)
        self.assertEqual(gp.text_at(self.root, self.base, "sdd/sdd.toml"), toml(GOVERNED))
        self.assertIsNone(gp.text_at(self.root, self.base, "sdd/absent.toml"))
        directory = self.mktree([f"100644 blob {self.blob(toml(GOVERNED + ['ai']))}\tx"])
        for name, entry in (("directory", ("040000", "tree", directory)), ("submodule", ("160000", "commit", self.base)),
                            ("symlink", ("120000", "blob", self.blob("../README.md")))):
            with self.subTest(entry=name):
                rev = self.with_config_entry(*entry)
                with self.assertRaises(SystemExit) as raised:
                    gp.text_at(self.root, rev, "sdd/sdd.toml")
                self.assertIn("not a regular file", str(raised.exception.code))
                git(self.root, "update-ref", "HEAD", rev)
                code, out = self.run_tool("--base", self.base)
                self.assertEqual(code, 1, out); self.assertIn("sdd/sdd.toml", out); self.assertIn("not a regular file", out)

    def test_the_repository_itself_passes_and_the_gate_runs_the_check(self):
        cfg_text = (REPO / "sdd/sdd.toml").read_text(encoding="utf-8")
        listed = re.search(r"(?m)^governed = \[(.*)\]", cfg_text)
        self.assertIsNotNone(listed, "sdd/sdd.toml lists [repository] governed")
        tree = git(REPO, "ls-tree", "--name-only", "HEAD").splitlines()
        governed = set(re.findall(r'"([^"]+)"', listed.group(1))) | {"app"}
        self.assertEqual(sorted(t for t in tree if t not in governed), [], "every top-level entry of the tree is governed")
        wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        self.assertIn("governed_paths.py", wf)
        self.assertIn("sdd/tools/test_governed_paths.py", wf)
        jobs = self.jobs_of(wf)   # its own job (review 6138206684 M1), which the required check gate needs
        self.assertIn("governed_paths.py", "\n".join(jobs["governed-paths"][1][1]))
        self.assertIn("governed-paths", next(l for l in jobs["gate"][0] if l.strip().startswith("needs:")))


KIT_OFF_STEP = "CyberOS refuses the kit's off setting (proposal 33)"


def kit_off_script(wf):
    """The shell of the records job's kit-off refusal step (T-KITOFF01-04), dedented."""
    sys.path.insert(0, str(HERE)); import governed_paths as gp
    step = next(s for s in gp.workflow_jobs(wf)["records"][1] if s[0].strip() == f"- name: {KIT_OFF_STEP}")
    at = next(n for n, l in enumerate(step) if l.strip() == "run: |")
    body = step[at + 1:]
    pad = min(len(l) - len(l.lstrip()) for l in body)
    return "\n".join(l[pad:] for l in body) + "\n"


def tomllib_on_path():
    """The step runs the PATH's python3 (the runner's, also in the Python 3.10 job, whose setup leaves PATH alone)."""
    return subprocess.run(["python3", "-I", "-c", "import tomllib"], capture_output=True).returncode == 0


@unittest.skipUnless(tomllib_on_path(), "the PATH's python3 has no tomllib; the step needs 3.11 or later, as the runner's has")
class KitOffRefused(unittest.TestCase):
    """CyberOS's own gate fails when sdd/sdd.toml's [kit] has an off key, with any value, naming proposal 33
    (REQ-KITOFF-06, AC-86, T-KITOFF01-04). The step's own script, cut from the workflow, runs on sample files."""

    @classmethod
    def setUpClass(cls):
        cls.wf = (REPO / ".github/workflows/sdd-gate.yml").read_text(encoding="utf-8")
        cls.script = kit_off_script(cls.wf)

    def run_step(self, toml_text):
        with tempfile.TemporaryDirectory() as d:
            if toml_text is not None:
                (Path(d) / "sdd").mkdir(); (Path(d) / "sdd/sdd.toml").write_text(toml_text, encoding="utf-8")
            r = subprocess.run(["bash", "-e", "-c", self.script], cwd=d, capture_output=True, text=True)
            return r.returncode, r.stdout + r.stderr

    def test_every_off_key_fails_and_names_proposal_33(self):
        for label, text in (
                ("off = true", "[kit]\noff = true\n"),
                ("off = false", "[kit]\noff = false\n"),
                ('off = "no"', '[kit]\noff = "no"\n'),
                ('off="x" beside the empty pin keys', '[kit]\npackage = ""\nversion = ""\noff="x"\n'),
                ("off = 0", "[kit]\noff = 0\n"),
                ("off = []", "[kit]\noff = []\n"),
                ('quoted key "off"', '[kit]\n"off" = true\n'),
                ("literal quoted key 'off'", "[kit]\n'off' = false\n"),
                ("escaped quoted key", '[kit]\n"\\u006ff\\u0066" = true\n'),
                ("dotted kit.off at the top", "kit.off = true\n"),
                ('dotted "kit".off', '"kit".off = "no"\n'),
                ("dotted kit.off under the table", "[kit]\nversion = \"\"\n[kit.off]\n"),
                ("inline table", "kit = { off = true }\n"),
                ("spaced header", "[ kit ]\n  off   =   true   # a comment\n"),
                ("after other tables", '[repository]\ngoverned = ["sdd"]\n\n[kit]\npackage = ""\noff = true\n'),
                ("array of tables [[kit]]", "[[kit]]\noff = true\n"),
                ("second [[kit]] element", '[[kit]]\nversion = ""\n[[kit]]\noff = false\n')):
            with self.subTest(label):
                code, out = self.run_step(text)
                self.assertNotEqual(code, 0, out)
                self.assertIn("proposal 33", out)
                self.assertIn("[kit] has an off key", out)
                # an annotation on the run, so the pull request shows it (AC-86)
                self.assertRegex(out, r"(?m)^::error::sdd/sdd.toml: \[kit\] has an off key .*proposal 33")

    def test_the_value_is_shown_as_kit_py_shows_it(self):
        for text, shown in (("[kit]\noff = true\n", "off = true"), ("[kit]\noff = false\n", "off = false"),
                            ('[kit]\noff = "no"\n', 'off = "no"'), ("[kit]\noff = 0\n", "off = 0"),
                            ("[kit]\noff = []\n", "off = a list"), ("[kit.off]\n", "off = a dict")):
            with self.subTest(text):
                code, out = self.run_step(text)
                self.assertNotEqual(code, 0, out); self.assertIn(f"({shown})", out)

    def test_no_off_key_passes(self):
        for label, text in (
                ("no sdd.toml", None),
                ("no [kit]", '[repository]\ngoverned = ["sdd"]\n'),
                ("[kit] without off", '[kit]\npackage = ""\nversion = ""\nsha256 = ""\nsigner = ""\n'),
                ("off in another table", "[repository]\noff = true\n[kit]\n"),
                ("a key that only starts with off", "[kit]\noffline = true\n"),
                ("off only in a comment", "[kit]\n# off = true\n"),
                ("off only in a string", '[kit]\nversion = "off = true"\n'),
                ("[[kit]] without off", '[[kit]]\nversion = ""\n'),
                ("the repository's own sdd.toml", (REPO / "sdd/sdd.toml").read_text(encoding="utf-8"))):
            with self.subTest(label):
                code, out = self.run_step(text)
                self.assertEqual(code, 0, out)
                self.assertIn("[kit] has no off key (proposal 33)", out)

    def test_a_file_that_does_not_parse_fails_closed(self):
        code, out = self.run_step("[kit]\noff = \n")
        self.assertNotEqual(code, 0, out); self.assertIn("fails closed (proposal 33)", out)
        self.assertRegex(out, r"(?m)^::error::sdd/sdd.toml could not be read as TOML")

    def test_the_step_is_this_repositorys_only(self):
        # a step of the records job, which needs the secret preflight, with an isolated python3 and nothing from the
        # event; the kit's templates and tools carry no such step, so other projects keep the setting (plan §6 row 86)
        self.assertIn(f"- name: {KIT_OFF_STEP}", self.wf)
        self.assertEqual(self.wf.count(KIT_OFF_STEP), 1)
        self.assertNotIn("${{", self.script)
        self.assertEqual(re.findall(r"\bpython3\b(?:\s+-\w+)*", self.script), ["python3 -I -c"])
        shipped = [p for p in (HERE / "templates").rglob("*") if p.is_file()]
        shipped += [p for p in HERE.glob("*.py") if not p.name.startswith("test_")]
        self.assertTrue(shipped)
        for p in shipped:
            self.assertNotIn("proposal 33", p.read_text(encoding="utf-8", errors="replace"), p)



# --- dangerous changes (REQ-MERGE-01, plan §31, plan §6 row MERGE-01; T-MERGE01-01) --------------------------------------
sys.path.insert(0, str(HERE))
import ast, unittest.mock
import governed_paths as gp

DANGER_TOML = ('[implementation]\ndir = "app"\nmigrations = "app/supabase/migrations"\n\n[repository]\n'
               'governed = ["sdd", "docs", ".github", "AGENTS.md", "CLAUDE.md", "README.md", ".claude", ".mcp.json"]\n\n'
               '[roles]\napprover = "Stephen Cheng"\ngod = ["Stephen Cheng"]\n')
HOLDER_TOML = DANGER_TOML.replace('god = ["Stephen Cheng"]', 'god = ["Stephen Cheng", "cyberskill-agent"]')
PROGRESS_ROW = "| PRG-0002 | 2026-12-07 10:00 +07 | {subject} | reported complete | {actor} | none |\n"


class DangerousChanges(unittest.TestCase):
    """dangerous_changes(root, base, head): each kind of REQ-MERGE-01, judged on the merge result, the lists read from
    the base branch, and "cannot tell" fails closed (SystemExit). Each test names the kind it covers."""

    def setUp(self):
        self.root = Path(tempfile.mkdtemp(prefix="sdd-danger-"))
        git(self.root, "init", "-q", "-b", "main")
        self.write("sdd/sdd.toml", DANGER_TOML)
        self.write("README.md", "# x\n"); self.write("app/a.ts", "export {}\n")
        self.write("sdd/records/decisions.md", "| ID | Time | Decision | Why | Who |\n|---|---|---|---|---|\n")
        self.write("sdd/records/progress.md", "| ID | Time | Subject | Status | Actor | Notes |\n|---|---|---|---|---|---|\n")
        self.write("sdd/records/standing.md", "# Standing\n")
        self.write("sdd/tasks/tasks.md", "# Tasks\n"); self.write("app/supabase/migrations/0001_a.sql", "select 1;\n")
        self.write("app/supabase/schema.snapshot.sql", "CREATE OR REPLACE FUNCTION public.kept()\n RETURNS trigger\n LANGUAGE sql\nAS $function$ select 1 $function$;\n")
        self.commit("base")
        self.base = git(self.root, "rev-parse", "HEAD")

    def tearDown(self): shutil.rmtree(self.root, ignore_errors=True)

    def write(self, rel, text):
        p = self.root / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_text(text, encoding="utf-8")

    def commit(self, msg): git(self.root, "add", "-A"); git(self.root, "commit", "-q", "--allow-empty", "-m", msg)

    def branch(self, name, edits, start=None):
        """A branch from `start` (the base) with one commit: edits {path: text, or None to delete}. Returns its head."""
        git(self.root, "checkout", "-q", "-B", name, start or self.base)
        for rel, text in edits.items():
            if text is None: git(self.root, "rm", "-q", rel)
            else: self.write(rel, text)
        self.commit(name)
        head = git(self.root, "rev-parse", "HEAD")
        git(self.root, "checkout", "-q", "main")
        return head

    def kinds(self, edits, base=None):
        head = self.branch("pr", edits)
        return {k for k, _ in gp.dangerous_changes(self.root, base or "main", head)}

    def append(self, rel, line):
        return (self.root / rel).read_text(encoding="utf-8") + line

    def test_an_ordinary_change_has_none(self):   # other tests and source stay ordinary changes (v0.10 proposal 2)
        self.assertEqual(self.kinds({"app/b.ts": "export const b = 1\n", "sdd/tools/test_x.py": "x = 1\n",
                                     "docs/guide/other.md": "text\n", "sdd/records/progress.md":
                                     self.append("sdd/records/progress.md", PROGRESS_ROW.format(subject="task:T-X done", actor="Claude (implementer)"))}),
                         set())

    def test_kind_github_and_gate_rule(self):   # (a), (b)
        self.assertEqual(self.kinds({".github/dependabot.yml": "version: 2\n"}), {"github"})
        self.assertEqual(self.kinds({".github/workflows/x.yml": "on: push\n"}), {"github", "gate-rule"})

    def test_kind_config(self):   # (c) any part of sdd/sdd.toml, a comment included
        self.assertEqual(self.kinds({"sdd/sdd.toml": DANGER_TOML + "# a comment\n"}), {"config"})

    def test_kind_tool(self):   # (d) a tool a required check runs, a module it imports, and the .sdd/kit/ copy
        for rel in ("sdd/tools/status.py", "sdd/tools/records_grammar.py", ".sdd/kit/sdd/tools/review_evidence.py", "sdd/kit.py"):
            with self.subTest(rel):
                self.assertEqual(self.kinds({rel: "x = 1\n"}), {"tool", "gate-rule"})

    def test_a_new_module_in_a_tools_directory_is_a_tool(self):   # review round 1, H1: it can replace a standard module
        for rel in ("sdd/tools/json.py", "sdd/tools/tomllib/__init__.py", ".sdd/kit/sdd/tools/json.py", "sdd/tools/kit_release.py",
                    "sdd/tools/templates/x.yml", "sdd/tools/test_x/json.py"):
            with self.subTest(rel):
                self.assertIn("tool", self.kinds({rel: "x = 1\n"}))
        for rel in ("sdd/tools/test_x.py", "sdd/tools/fixtures/x.json", ".sdd/kit/sdd/tools/test_x.py"):
            with self.subTest(rel):
                self.assertFalse(gp.tool_path(rel))
        self.assertFalse(gp.tool_path("sdd/toolsx/json.py")); self.assertFalse(gp.tool_path("app/sdd/tools/json.py"))

    def test_kind_tool_run_outside_the_tools_directory(self):   # (d) a module that a tool runs: the release's catalog
        # sdd_release.py runs app/scripts/privilege-catalog-json.mjs, which runs app/supabase/privilege-catalog.ts
        for rel in ("app/supabase/privilege-catalog.ts", "app/scripts/privilege-catalog.mjs", "app/scripts/privilege-catalog-json.mjs",
                    "app/scripts/privilege-catalog-x.mjs", "APP/Supabase/Privilege-Catalog.ts", "app/scripts/Privilege-Catalog.MJS"):
            with self.subTest(rel):
                self.assertTrue(gp.tool_path(rel))
                if rel == rel.casefold():   # a letter-case variant is checked by name only: the file system may fold it
                    self.assertEqual(self.kinds({rel: "x\n"}), {"tool"})
        # a deletion counts, so a move away from the place counts too
        self.write("app/supabase/privilege-catalog.ts", "x\n"); self.commit("the catalog on the base")
        self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.kinds({"app/supabase/privilege-catalog.ts": None}), {"tool"})
        # not the old place, not the types file, not a name that only looks alike, not another folder
        for rel in ("app/tests/privilege-catalog.ts", "app/scripts/privilege-catalog.d.mts", "app/scripts/x-privilege-catalog.mjs",
                    "app/scripts/sub/privilege-catalog.mjs", "app/supabase/privilege-catalog.ts.bak", "app/supabase/migrations/privilege-catalog.ts"):
            with self.subTest(rel):
                self.assertFalse(gp.tool_path(rel))

    def test_kind_approved_text_read_from_the_base(self):   # (e) by [approved] paths of the base branch
        self.assertEqual(self.kinds({"sdd/tasks/tasks.md": "# Tasks, changed\n"}), {"approved-text"})
        # the pull request's own list does not judge it: it drops sdd/tasks and changes the file, and both count
        self.assertEqual(self.kinds({"sdd/sdd.toml": DANGER_TOML + '\n[approved]\npaths = ["sdd/specs"]\n',
                                     "sdd/tasks/tasks.md": "# Tasks, changed\n"}), {"config", "approved-text"})
        # the base's list decides: a base that names docs/x makes it approved
        self.write("sdd/sdd.toml", DANGER_TOML + '\n[approved]\npaths = ["docs/x"]\n'); self.commit("approve docs/x")
        self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.kinds({"docs/x/a.md": "a\n"}), {"approved-text"})
        self.assertEqual(self.kinds({"sdd/tasks/tasks.md": "# Tasks, changed\n"}), set())

    def test_kind_records(self):   # (f) the records lines of Stephen's acts
        dec = "| DEC-001 | 2026-12-07 10:00 +07 | **A decision** | why | Stephen Cheng |\n"
        cases = [("sdd/records/decisions.md", dec),
                 ("sdd/records/progress.md", PROGRESS_ROW.format(subject="screenshot", actor="Stephen Cheng (read-back)")),
                 ("sdd/records/progress.md", PROGRESS_ROW.format(subject="gate:1 verdict:approve subject:abcdef1", actor="Claude")),
                 ("sdd/records/progress.md", PROGRESS_ROW.format(subject="GATE 2 — ACCEPTED", actor="Claude")),
                 ("sdd/records/progress.md", PROGRESS_ROW.format(subject="CONSTITUTION v0.12 - ADOPTED", actor="Claude")),
                 ("sdd/records/progress.md", PROGRESS_ROW.format(subject="Override: C-11", actor="Claude")),
                 ("sdd/records/progress.md", PROGRESS_ROW.format(subject="pushed main-schema:0088_x", actor="Claude")),
                 ("sdd/records/standing.md", "authorized-packages: SDD-X-01 — DEC-123\n")]
        for rel, line in cases:
            with self.subTest(line):
                self.assertEqual(self.kinds({rel: self.append(rel, line)}), {"records"})
        # a removed line counts too: the base has a decision row, the pull request deletes it
        self.write("sdd/records/decisions.md", self.append("sdd/records/decisions.md", dec)); self.commit("dec")
        self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.kinds({"sdd/records/decisions.md": "| ID | Time | Decision | Why | Who |\n|---|---|---|---|---|\n"}), {"records"})
        # the person's name is read from the base: another word in the actor cell is not an act
        rel = "sdd/records/progress.md"
        self.assertEqual(self.kinds({rel: self.append(rel, PROGRESS_ROW.format(subject="x", actor="Stephenson (bot)"))}), set())

    def test_kind_discipline(self):   # (g) the agent discipline files
        for rel in ("AGENTS.md", "app/AGENTS.md", "docs/Claude.md", ".claude/agents/x.md", ".claude/settings.json",
                    ".mcp.json", "sdd/tools/cloud_session_start.sh", "docs/guide/agent.md"):
            with self.subTest(rel):
                self.assertIn("discipline", self.kinds({rel: "x\n"}))

    def test_kind_gate_input(self):   # (g) the files that decide what the gate job runs
        for rel in ("app/package.json", "app/package-lock.json", "app/vitest.config.mts", "app/eslint.config.mjs",
                    "app/tsconfig.json", "app/scripts/schema-snapshot.mjs", "app/sub/.npmrc", "docs/.semgrepignore"):
            with self.subTest(rel):
                self.assertEqual(self.kinds({rel: "x\n"}), {"gate-input"})

    def test_kind_gate_input_node_modules(self):   # review of 1ff41a9e6, M1: a tracked package replaces the installed one
        for rel in ("app/scripts/node_modules/typescript/index.js", "app/node_modules/x/package.json", "node_modules/a.js"):
            with self.subTest(rel):
                self.assertEqual(self.kinds({rel: "x\n"}), {"gate-input"})
        self.assertEqual(gp.path_kinds("App/Node_Modules/x.js", []), ["gate-input"])
        for rel in ("app/node_modules_x/a.js", "app/x_node_modules/a.js", "docs/node_modules.md"):
            with self.subTest(rel):
                self.assertEqual(gp.path_kinds(rel, []), [])

    def test_kind_gate_input_required_workflows(self):   # T-MERGE01-15: the copy of the required workflows decides what the gate runs
        for rel in ("sdd/required-workflows/gate.yml", "sdd/required-workflows/review-evidence.yml", "sdd/required-workflows/README.md",
                    "sdd/required-workflows/sub/new.yml"):
            with self.subTest(rel):
                self.assertEqual(self.kinds({rel: "x\n"}), {"gate-input"})
        self.assertEqual(gp.path_kinds("SDD/Required-Workflows/gate.yml", []), ["gate-input"])
        for rel in ("sdd/required-workflows.md", "sdd/required-workflows-x/gate.yml", "docs/sdd/required-workflows/gate.yml"):
            with self.subTest(rel):
                self.assertEqual(gp.path_kinds(rel, []), [])

    def test_kind_gate_input_module_resolution(self):   # security review of c902a1ea4: a workspace root changes what npm ci installs
        names = ("package.json", "package-lock.json", "npm-shrinkwrap.json", ".pnp.cjs", ".pnp.loader.mjs", ".yarnrc",
                 ".yarnrc.yml", "pnpm-workspace.yaml", "pnpm-lock.yaml", "yarn.lock", "Package.JSON")
        for folder in ("", "app/", "app/scripts/", "App/Scripts/"):
            for name in names:
                with self.subTest(folder + name):
                    self.assertIn("gate-input", gp.path_kinds(folder + name, []))
        self.assertEqual(self.kinds({"package.json": '{"workspaces": ["app"]}\n'}), {"gate-input"})
        # the package files of another package stay ordinary: npm ci and node run in app/ and app/scripts/ only
        for rel in ("app/installer/package.json", "app/connector/package.json", "app/src/package.json", "docs/package.json"):
            with self.subTest(rel):
                self.assertNotIn("gate-input", gp.path_kinds(rel, []))

    def test_gate_input_message_names_each_resolution_kind(self):   # governed-paths-catalog-wording (v0.28.1 round 4, L1)
        message = gp.DANGER_KINDS["gate-input"]
        for name in gp.RESOLUTION_NAMES:
            if name.endswith(("package.json", "lock.json", "shrinkwrap.json", "lock.yaml", ".lock")):
                continue   # "a package or lock file" names these
            with self.subTest(name):
                self.assertIn(name, message)

    def test_app_package_has_no_workspace_or_local_dependency(self):   # round 2, L-b: the exclusion of app/installer holds
        pkg = REPO / "app" / "package.json"
        if not (REPO / "app" / "scripts" / "privilege-catalog.mjs").is_file(): self.skipTest("no catalog scripts here: a project that installs the kit")
        import json
        data = json.loads(pkg.read_text(encoding="utf-8"))
        self.assertNotIn("workspaces", data, "a workspace makes npm ci in app/ install another package: extend RESOLUTION_DIRS")
        for field in ("dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "overrides"):
            for name, spec in (data.get(field) or {}).items():
                if isinstance(spec, str):
                    with self.subTest(field=field, name=name):
                        self.assertFalse(spec.startswith(("file:", "link:", "workspace:", "portal:")), spec)
        self.assertFalse((REPO / "package.json").exists() or (REPO / "pnpm-workspace.yaml").exists())

    def test_the_catalog_scripts_imports_are_tool_paths(self):   # review of 1ff41a9e6, L5: as WATCHED follows the Python imports
        scripts = REPO / "app" / "scripts"
        if not (scripts / "privilege-catalog.mjs").is_file(): self.skipTest("no app/scripts here: a project that installs the kit")
        found = sorted(p for p in scripts.iterdir() if p.name.startswith("privilege-catalog") and p.name.endswith(".mjs"))
        self.assertGreaterEqual(len(found), 2)
        for p in found:
            self.assertTrue(gp.tool_path(f"app/scripts/{p.name}"), p.name)
            text = p.read_text(encoding="utf-8")   # a from import, a side-effect import and a dynamic import (round 2, L-c)
            for rel in re.findall(r"""(?:\bfrom\s+|\bimport\s*\(?\s*)["'](\.{1,2}/[^"']+)["']""", text):
                target = (scripts / rel).resolve().relative_to(REPO.resolve()).as_posix()
                with self.subTest(script=p.name, imports=target):
                    self.assertTrue(gp.tool_path(target))
        # the catalog the reader runs is a tool path too
        reader = (scripts / "privilege-catalog.mjs").read_text(encoding="utf-8")
        self.assertIn('"..", "supabase", "privilege-catalog.ts"', reader)
        self.assertTrue(gp.tool_path("app/supabase/privilege-catalog.ts"))

    def test_kind_nosem_in_any_letter_case(self):   # (g) an added line that contains nosem
        for text in ("x = 1  # nosemgrep\n", "// NOSEM\n", "/* NoSemGrep: rule */\n"):
            with self.subTest(text):
                self.assertEqual(self.kinds({"app/b.ts": text}), {"nosem"})
        self.write("app/c.ts", "x  // nosem\n"); self.commit("an old nosem line on the base")
        self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.kinds({"app/c.ts": None}), set())   # removing it is not dangerous

    def test_kind_nosem_hidden_as_binary_still_counts(self):   # --text: a .gitattributes line cannot hide it
        self.write(".gitattributes", "*.ts -diff\n"); self.commit("attributes")
        self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.kinds({"app/b.ts": "x  // nosemgrep\n"}), {"nosem"})

    def test_kind_grant_migration(self):   # (g) an added migration line that names a grant function or its tables
        for name in gp.GRANT_NAMES:
            with self.subTest(name):
                self.assertEqual(self.kinds({"app/supabase/migrations/0002_b.sql": f"create or replace function public.{name.upper()}() ...;\n"}),
                                 {"grant-migration"} | ({"access-rule"} if gp.access_function(name) else set()))
        self.assertEqual(self.kinds({"app/supabase/migrations/0002_b.sql": "create table t (id int);\n"}), set())

    def test_kind_grant_file(self):   # (h) a file of who_grants or grant_request: changed, added, deleted or renamed
        self.assertEqual(self.kinds({"app/src/app/api/v1/requests/[requestId]/grant/route.ts": "export {}\n"}), {"grant-file"})
        self.assertEqual(self.kinds({"app/src/app/api/v1/requests/route.ts": "export {}\n"}), {"grant-file"})
        self.assertEqual(self.kinds({"app/supabase/migrations/0166_approval_inbox.sql": "select 1;\n"}), {"grant-file"})
        # not the same name in another folder, and not a folder whose name only starts the same
        self.assertEqual(self.kinds({"app/src/app/api/v1/requests-x/route.ts": "export {}\n"}), set())
        self.assertEqual(self.kinds({"app/tests/x_approval_inbox.sql": "select 1;\n"}), set())
        self.assertEqual(gp.path_kinds("app/supabase/migrations/0166_approval_inbox.sql", []), ["grant-file"])
        self.assertEqual(gp.path_kinds("app/src/app/api/v1/requests", []), ["grant-file"])
        self.assertEqual(gp.path_kinds("app/supabase/migrations/0166_approval_inbox.sql.bak", []), [])

    def test_kind_runner_grant_file(self):   # (h) a file of the runner's grant check (T-RUN01-03): changed, added or deleted
        self.assertEqual(gp.RUNNER_GRANT_FILES, ("app/cli/runner.mjs", "app/cli/runner_merge.mjs", "app/cli/runner_github.mjs",
                                                 "app/cli/runner_isolation.mjs"))
        for path in gp.RUNNER_GRANT_FILES:
            with self.subTest(path):
                self.assertEqual(self.kinds({path: "export {};\n"}), {"grant-file"})
                self.assertEqual(gp.path_kinds(path, []), ["grant-file"])
                self.assertEqual(gp.path_kinds(path.upper(), []), ["grant-file"])   # casefolded
        # the runner's other files stay ordinary changes
        for path in ("app/cli/runner.d.mts", "app/cli/runner_merge.d.mts", "app/cli/runner_isolation.d.mts", "app/cli/x/runner_merge.mjs"):
            with self.subTest(path):
                self.assertEqual(gp.path_kinds(path, []), [])

    def test_kind_guard_file(self):   # the founder's answer of 2027-01-01: sign-in, session, the limits of GOD and of an AI, a signature check, and their tests
        cases = [*gp.GUARD_FILES, "app/src/app/auth/signin/route.ts", "app/src/app/connect/token/route.ts", "app/src/db/channel.ts",
                 "app/src/app/api/v1/god/acts/route.ts", "app/src/app/api/v1/admin/god/grants/route.ts", "app/src/domain/god.ts",
                 "app/src/domain/godActs.ts", "app/src/domain/channels.ts", "app/src/domain/shellHandover.ts", "app/src/domain/pairing.ts",
                 "app/src/domain/identities.ts", "app/installer/signature.mjs", "app/installer/signer.pub",
                 "app/tests/god_acts.test.ts", "app/tests/api/god.test.ts", "app/tests/channels_declaration.test.ts", "app/tests/api/session.test.ts",
                 "app/tests/api/cookies.test.ts", "app/tests/api/origin.test.ts", "app/tests/entitlement_verify.test.ts",
                 "app/tests/fixtures/channel_tracer/top.ts", "APP/Src/Domain/God.ts"]
        for rel in cases:
            with self.subTest(rel): self.assertIn("guard-file", gp.path_kinds(rel, []))
        self.assertEqual(self.kinds({"app/src/domain/god.ts": "export {}\n"}), {"guard-file"})
        for rel in ("app/src/domain/drafts.ts", "app/src/app/god/page.tsx", "app/installer/signature.d.mts", "app/installer/package.json",
                    "app/tests/drafts.test.ts", "app/tests/original.test.ts", "app/src/ui/SignOut.tsx", "app/src/app/authx/a.ts"):
            with self.subTest(rel): self.assertEqual(gp.path_kinds(rel, []), [])

    def test_a_guard_file_that_is_deleted_renamed_moved_or_copied(self):
        self.write("app/src/db/server.ts", "export const s = 1\n"); self.write("app/tests/god_acts.test.ts", "export const t = 1\n")
        self.commit("guard files on the base"); self.base = git(self.root, "rev-parse", "HEAD")
        for rel, text in (("app/src/db/server.ts", "export const s = 1\n"), ("app/tests/god_acts.test.ts", "export const t = 1\n")):
            with self.subTest(rel):
                self.assertEqual(self.kinds({rel: None}), {"guard-file"})
                # the new name tells no role: the old name counts
                self.assertEqual(self.found({rel: None, "app/src/lib/plain.ts": text}), [("guard-file", rel)])
        # a copy to a name that tells the role is a guard file too
        self.assertEqual(self.found({"app/src/db/serverSession.ts": "export const s = 1\n"}), [("guard-file", "app/src/db/serverSession.ts")])

    def test_a_new_file_with_the_role_of_a_guard_file(self):
        # by its name, in a folder that holds a guard file
        for rel in ("app/src/domain/godLimits.ts", "app/src/db/sessionStore.ts", "app/src/app/api/_auth.ts", "app/src/security/signIn.ts",
                    "app/installer/signature2.mjs", "app/installer/next-signer.pub", "app/src/app/auth/passkey/route.ts", "app/tests/ui/god_new.test.ts"):
            with self.subTest(rel): self.assertIn(("guard-file", rel), self.found({rel: "export {}\n"}))
        # by its text, with any name in a code folder
        for text in ('import { createServerClient } from "@supabase/ssr"\n', "await db.auth.getUser()\n", "await c.auth.signInWithOtp({})\n",
                     'db.rpc("resolve_paired_credential", a)\n', "runWithChannel(c, f)\n", "verifySshsig(a, b, c)\n"):
            with self.subTest(text):
                self.assertEqual(self.found({"app/src/proxy.ts": text}), [("guard-file", "app/src/proxy.ts")])
                self.assertEqual(self.found({"app/connector/plain.mjs": text}), [("guard-file", "app/connector/plain.mjs")])
        self.assertEqual(self.found({"app/tests/plain.test.ts": 'import { a } from "../installer/signature.mjs"\n'}), [("guard-file", "app/tests/plain.test.ts")])
        # not a text file of the code, not a type declaration, not another folder
        for rel in ("app/src/note.md", "app/src/proxy.d.ts", "docs/guide/x.ts"):
            with self.subTest(rel): self.assertEqual(self.kinds({rel: "db.auth.getUser()\n"}), set())
        # the text before the change counts, so a change that takes the role out of a file is read too; a NUL hides nothing
        self.write("app/src/proxy.ts", "await db.auth.getUser()\n"); self.commit("proxy"); self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.kinds({"app/src/proxy.ts": "export {}\n"}), {"guard-file"})
        self.assertEqual(self.kinds({"app/src/bin.ts": "\0\nawait db.auth.getUser()\n"}), {"guard-file"})

    def test_kind_security_test(self):   # DEC-717: no key gets out, a right, who reads what
        for rel in ("app/tests/keys_export_denylist.test.ts", "app/tests/keys_scan.test.ts", "app/tests/api/keys_never_returned.test.ts",
                    "app/tests/privileges.test.ts", "app/tests/service_role_grants.test.ts", "app/tests/storage_exposure.test.ts",
                    "app/tests/api/access_rules.test.ts", "app/tests/api/nonmember_404.test.ts", "app/tests/nonmember_forbidden_guard.test.ts",
                    "app/tests/audit4_reads.test.ts", "app/tests/readpaths.test.ts", "app/tests/security/any.test.ts",
                    "app/tests/security/rls.test.ts", "app/tests/tls.test.ts", "app/tests/api/headers.test.ts"):
            with self.subTest(rel):
                self.assertIn("security-test", gp.path_kinds(rel, []))
                self.assertIn("security-test", self.kinds({rel: "export {}\n"}))
        for rel in ("app/tests/drafts.test.ts", "app/tests/spreads.test.ts", "app/src/security/plain.ts", "app/tests/ui/world.test.ts"):
            with self.subTest(rel): self.assertEqual(gp.path_kinds(rel, []), [])
        # a new test counts by its text; a deletion and a rename count by the text before the change
        for text in ("select has_table_privilege('anon', 'x', 'select')\n", "select * from pg_policies\n", "relrowsecurity\n", "set local role authenticated\n",
                     "await asUser(db, U.demo, f)\n"):
            with self.subTest(text): self.assertEqual(self.found({"app/tests/plain.test.ts": text}), [("security-test", "app/tests/plain.test.ts")])
        self.write("app/tests/plain.test.ts", "set role anon\n"); self.commit("a test"); self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.kinds({"app/tests/plain.test.ts": None}), {"security-test"})
        self.assertEqual(self.kinds({"app/tests/plain.test.ts": None, "app/tests/other.txt": "x\n"}), {"security-test"})
        self.assertEqual(self.kinds({"app/tests/plain.test.ts": "export {}\n"}), {"security-test"})

    def test_the_files_of_a_role(self):   # one file for each rule: a name, a folder of the application, a text, a test
        for rel in ("app/src/security/entitlement.ts", "app/scripts/entitlement-signer.mjs", "app/src/config/installation.ts", "app/src/domain/connector.ts",
                    "app/src/proxy.ts", "app/src/app/api/auth/[...all]/route.ts", "app/src/app/(core)/auth/route.ts", "app/src/app/login/route.ts",
                    "app/src/app/api/v1/connector/pair/route.ts", "app/src/app/api/v1/devices/pairing-codes/route.ts", "app/src/app/api/v1/mcp/route.ts",
                    "app/src/app/api/v1/admin/identities/[identityId]/credentials/route.ts", "app/src/domain/authorize.ts", "app/cli/lib.mjs",
                    "app/connector/credentials.ts", "app/apple/Shell/ShellRules.swift", "app/apple/ShellTests/ShellRulesTests.swift", "app/tests/api/_harness.ts",
                    "app/tests/api/first_owner.test.ts", "app/tests/api/approval_routes.test.ts", "app/tests/api/agent_accounts.test.ts",
                    "app/tests/agent_membership.test.ts", "app/tests/api/runners.test.ts", "app/tests/installer/_release.ts", "app/e2e/connect.smoke.spec.ts",
                    "app/src/domain/godGrants.ts", "app/src/domain/GOD.ts", "app/src/domain/restoreGod.ts", "app/tests/godActs.test.ts", "app/tests/installer/restore_god.test.ts",
                    "app/tests/session_end.test.ts", "app/tests/sessions.test.ts", "app/tests/channel_rules.test.ts", "app/src/domain/channelRules.ts",
                    "app/src/domain/god/limits.ts", "app/src/security/session/store.ts", "app/src/middleware/index.ts", "app/src/middleware.js", "app/src/proxy.mjs", "app/src/app/(auth)/reset/route.ts",
                    "app/src/app/oauth2/callback/route.ts", "app/src/app/sso/route.ts", "app/src/domain/serverSignIn.ts", "app/src/app/api/_auth/index.ts",
                    "app/src/app/api/v1/admin/owner/recovery/cancel/route.ts", "app/apple/Shell/SignIn.swift"):
            with self.subTest(rel): self.assertIn("guard-file", gp.path_kinds(rel, []))
        for rel in ("app/e2e/keys.smoke.spec.ts", "app/scripts/readonly-checks.mjs"):
            with self.subTest(rel): self.assertEqual(gp.path_kinds(rel, []), ["security-test"])
        for rel in ("app/src/domain/authoring.ts", "app/src/domain/coauthors.ts", "app/src/domain/chatChannels.ts", "app/src/app/api/v1/chat/channels/route.ts",
                    "app/tests/chat_channels.test.ts", "app/tests/godsend.test.ts", "app/tests/ui/session_length.test.ts", "app/tests/ui/table_headers.test.ts",
                    "app/src/app/api/v1/connector/claim/route.ts", "app/src/instrumentation.ts", "app/apple/Shell/NewView.swift", "app/src/domain/obsession.ts", "app/src/domain/designIn.ts", "app/src/domain/assignInputs.ts", "app/tests/assign_inputs.test.ts",
                    "app/tests/design_input.test.ts", "app/src/domain/chat/channels.ts",
                    "app/src/app/api/v1/packages/[packageId]/route.ts", "app/src/domain/godsend.ts"):
            with self.subTest(rel): self.assertEqual(self.kinds({rel: "const author = 1;\n"}), set())
        for text in ("const { auth } = db;\nawait auth.getUser();\n", "await db.auth\n  .getUser();\n", "await c.auth.admin.listUsers();\n", "await db.auth.updateUser({});\n",
                     'rpc("shell_handover_take")\n', 'rpc("redeem_pairing_code")\n', "verifyEntitlementFile(t);\n",
                     "await jwtVerify(t, k);\n", 'createVerify("x")\n', "crypto.subtle.verify(a);\n", 'import { verify } from "node:crypto";\n'):
            with self.subTest(text): self.assertEqual(self.kinds({"app/src/lib/plain.ts": text}), {"guard-file"})
        self.assertEqual(self.kinds({"app/tests/plain.test.ts": 'import { checkEntitlement } from "../src/security/entitlement"\n'}), {"guard-file"})
        for text in ("set session authorization anon\n", "set role service_role\n", "information_schema.role_table_grants\n", "aclexplode(relacl)\n", "select row_security_active('t')\n"):
            with self.subTest(text): self.assertEqual(self.kinds({"app/tests/plain.test.ts": text}), {"security-test"})

    def test_each_file_that_reads_a_credential_has_a_rule(self):
        """A file of the application that reads the credential of a request, or signs a person in, is a guard file. ORDINARY names the
        files that only pass a value on or compare the key of a job."""
        if not (REPO / "app/src").is_dir(): self.skipTest("this checkout holds no application")
        ORDINARY = {"app/src/domain/modules.ts", "app/src/domain/readpaths.ts", "app/src/app/api/v1/connector/claim/route.ts", "app/src/ops/alerts.ts"}
        tree = git(REPO, "rev-parse", "HEAD^{tree}")
        for name in gp.text_hits(REPO, tree, r"[Cc]redentialHash|token_?[Hh]ash|credential_hash|token_hash|serviceRoleKey|createServerClient|authenticatedClient|CREDENTIAL_PREFIX",
                                 "app/src", "app/cli", "app/connector", "app/apple") - ORDINARY:
            if gp.TYPES_FILE.search(name): continue
            with self.subTest(name): self.assertTrue(gp.guard_path(name) or ("guard-file", name) in gp.marked_files(REPO, tree, tree, [name]))

    MIG = "app/supabase/migrations/0002_b.sql"

    def rules(self, sql, rel=MIG):
        """The details of kind access-rule of a change that adds the migration `sql`."""
        return {d.split(": ", 1)[1] for k, d in self.found({rel: sql}) if k == "access-rule"}

    def test_kind_access_rule_policy(self):   # DEC-762: a row policy that is removed or made wider
        for sql, says in (("drop policy p on t;", "drop policy on t"), ("DROP POLICY IF EXISTS p ON public.t;", "drop policy on t"),
                          ("create policy p on t for select using (true);", "create policy on t"), ("create policy p on t as permissive using (true);", "create policy on t"),
                          ('alter policy "p q" on "public"."t" using (true);', "alter policy on t"), ("drop /* x */ policy p\n on t;", "drop policy on t"),
                          ("drop -- x\npolicy p on t;", "drop policy on t"), ("do $$ begin execute 'drop policy p on storage.objects'; end $$;", "drop policy on storage.objects"),
                          ("select '--'; drop policy p on t;", "drop policy on t"), ("/* a\n-- */ drop policy p on t;", "drop policy on t"),
                          ("-- a\rdrop policy p on t;", "drop policy on t"),
                          ("execute format('create policy %I on %I using (true)', a, b);", "create policy in a form that the tool cannot read"),
                          ("alter table t disable row level security;", "turns row security off"), ("alter table t no force row level security;", "turns row security off"),
                          ("create table if not exists t (id int); create policy p on t using (true);", "create policy on t"),
                          ("/* create table t (id int); */ create policy p on t using (true);", "create policy on t"),
                          ("select 'create table t (id int)'; create policy p on t using (true);", "create policy on t"),
                          ("select e'\\'; create table t (id int)'; create policy p on t using (true);", "create policy on t"),
                          ("do $$ begin if a then create table t (id int); end if; end $$; create policy p on t using (true);", "create policy on t"),
                          ("/* a /* b */ create table t (id int); */ create policy p on t using (true);", "create policy on t"),
                          ("drop /* a /* b */ c */ policy p on t;", "drop policy on t"), ("select 'a'; drop -- x\npolicy p on t;", "drop policy on t"),
                          ("execute 'drop -- x\n policy p on t';", "drop policy on t"), ('create policy "as restrictive" on t using (true);', "create policy on t"),
                          ("set search_path = x; create table t (id int); create policy p on public.t using (true);", "create policy on t"),
                          ("create table t (id int); alter table t rename to t0; alter table s rename to t; create policy p on t using (true);", "create policy on t")):
            with self.subTest(sql): self.assertEqual(self.rules(sql + "\n"), {says})
        self.assertEqual(self.rules("drop table t; create table t (id int); create policy p on t using (true);\n"), {"drops the table t", "create policy on t"})
        # a rule for a new table, a restrictive policy, row security on, a comment and a name that only looks alike are ordinary
        for sql in ("create table public.t (id int);\nalter table t enable row level security;\ndrop policy if exists p on t;\ncreate policy p on t for select using (is_current_member(id, auth.uid()));",
                    "create policy p on t as restrictive using (false);", "alter table t force row level security;",
                    "-- drop policy p on t;", "comment on table t is 'nobody can drop a policy on it; no trigger is dropped';",
                    "do $$ begin raise exception 'you cannot drop table rows'; end $$;", "select 1 from org_policy;", "create view v as select 1;"):
            with self.subTest(sql): self.assertEqual(self.kinds({self.MIG: sql + "\n"}), set())

    def test_kind_access_rule_function(self):   # DEC-762: a function of the closed list: membership, sign-in, the owner
        for name in ("is_current_member", "is_admitted", "add_member", "resolve_paired_credential", "shell_handover_take", "owner_lock", "recover_owner"):
            for sql in (f"create or replace function public.{name}(a uuid) returns boolean language sql as $$ select true $$;", f"alter function {name}(uuid) owner to x;",
                        f"drop function if exists plain(uuid), {name}(uuid);",
                        f"do $$ declare d text := pg_get_functiondef('{name}(uuid)'::regprocedure); begin execute replace(d, 'a', 'b'); end $$;"):
                with self.subTest(sql): self.assertEqual(self.rules(sql + "\n"), {f"changes the function {name}"})
        self.assertEqual(self.rules("create function owner_new_guard() returns trigger language plpgsql as $$ begin end $$;\n"), {"changes the function owner_new_guard"})
        self.assertEqual(self.rules("do $$ begin for f in select oid from pg_proc loop execute f.x; end loop; end $$;\n"),
                         {"changes functions that it finds in pg_proc, so the tool cannot tell which"})
        self.assertEqual(self.rules("execute format('drop function %s', f);\n"), {"changes a function in a form that the tool cannot read"})
        for sql in ("create function plain(a uuid) returns boolean language sql as $$ select is_current_member(a, a) $$;", "select is_current_member(a, b);",
                    "create function my_paired_credentials(a uuid) returns boolean language sql as $$ select true $$;"):
            with self.subTest(sql): self.assertEqual(self.kinds({self.MIG: sql + "\n"}), set())

    def test_kind_access_rule_trigger(self):   # the coordinator's reading of DEC-721: a trigger, a dropped table
        off = "can turn off all triggers (session_replication_role)"
        for sql, says in (("drop trigger g on t;", "drops a trigger on t"),
                          ("create trigger g before update of a on t for each row execute function f();", "adds a trigger on t"),
                          ("create constraint trigger g after insert on t for each row execute function f();", "adds a trigger on t"),
                          ("DROP TRIGGER IF EXISTS g ON public.t;", "drops a trigger on t"),
                          ("create or replace trigger g before update on t for each row execute function f();", "replaces a trigger on t"),
                          ("create or replace constraint trigger g after insert on t for each row execute function f();", "replaces a trigger on t"),
                          ("alter trigger g on t rename to h;", "changes a trigger on t"), ("alter table t disable trigger g;", "turns off a trigger on t"),
                          ("alter table only public.t add column a int, disable trigger all;", "turns off a trigger on t"),
                          ("alter table t enable replica trigger g;", "turns off a trigger on t"), ("set session_replication_role = replica;", off),
                          ("execute format('drop trigger if exists %I on %I', a, b);", "drops a trigger in a form that the tool cannot read"),
                          ("execute 'alter table ' || a || ' disable trigger all';", "turns off a trigger on a table that the tool cannot read"),
                          ("create table u (id int); drop trigger g on t;", "drops a trigger on t"),
                          ("drop function f() cascade;", "drops what depends on an object or belongs to a role, so the tool cannot tell which triggers and views"),
                          ("drop owned by r;", "drops what depends on an object or belongs to a role, so the tool cannot tell which triggers and views"),
                          ("drop table t;", "drops the table t"), ("drop table if exists public.t;", "drops the table t"),
                          ("execute format('drop table %I', a);", "drops a table in a form that the tool cannot read"),
                          ("create table t (id int); alter table t rename to u; alter table s rename to t; drop table t;", "drops the table t"),
                          ("create table if not exists t (id int); drop table t;", "drops the table t"),
                          ("select 'create table t (id int)'; drop table t;", "drops the table t"),
                          ("select 'create view v as select 1'; drop view v;", "changes or drops the view v")):
            with self.subTest(sql): self.assertEqual(self.rules(sql + "\n"), {says})
        self.assertEqual(self.rules("create table a (id int); drop table a, b, public.c;\n"), {"drops the table b", "drops the table c"})
        self.assertEqual(self.rules("drop table t; create table t (id int); drop trigger if exists g on t;\n"), {"drops the table t", "drops a trigger on t"})
        self.assertEqual(self.kinds({self.MIG: "create temp table w (id int);\ndrop table w;\ncreate table x (id int);\ndrop table x;\n"}), set())
        self.assertEqual(self.rules("create temp table t (id int); drop table public.t;\n"), {"drops the table t"})
        for sql in ("alter table t enable trigger g;", "create table t (id int); create trigger g before update on t for each row execute function f();",
                    "create unlogged table t (id int); create trigger g before update on t for each row execute function f();",
                    "alter table t enable always trigger g;", "-- drop trigger g on t;",
                    "create table t (id int);\ndrop trigger if exists g on t;\ncreate or replace trigger g before update on t for each row execute function f();\nalter table t disable trigger g;",
                    "create table t (id int references s on delete cascade);",
                    "alter table t drop constraint c, add constraint c foreign key (a) references s on delete cascade;"):
            with self.subTest(sql): self.assertEqual(self.kinds({self.MIG: sql + "\n"}), set())

    def test_a_table_that_takes_the_name_of_an_earlier_table(self):   # the policies and triggers do not go with the name
        new, policy = "create table t (id int);\n", "create policy p on t using (true);\n"
        for move in ("alter table t rename to o;", 'ALTER TABLE IF EXISTS ONLY "public"."t" RENAME TO "o";', "alter table t set schema s;", "alter/**/table t/*x*/rename/**/to o;",
                     "do $$ begin execute 'alter table t rename to o'; end $$;"):
            with self.subTest(move): self.assertEqual(self.rules(move + "\n" + new + policy), {"create policy on t", "replaces the table t"})
        self.assertEqual(self.rules("create table d (id int);\ncreate policy p on d using (true);\nalter table t rename to o;\nalter table d rename to t;\n"),
                         {"replaces the table t"})
        self.assertEqual(self.rules("alter table t rename to o;\nalter table s.t set schema public;\n"), {"replaces the table t"})
        self.assertEqual(self.kinds({self.MIG: "create table a (id int);\ncreate policy q on a using (true);\nalter table a rename to b;\n"
                                     "create policy p on b using (true);\n"}), set())
        self.assertEqual(self.rules("create table t (id int);\nalter table t rename to x;\nalter table s.t set schema public;\ncreate policy p on t using (true);\n"), {"create policy on t"})
        self.assertEqual(self.rules("execute format('alter table %I rename to %I', a, b);\n"), {"gives a table a new name in a form that the tool cannot read"})
        self.assertIn("replaces the table t", self.rules("alter table t rename to o;\ndo $$ begin execute 'create ta' || 'ble t(id int)'; end $$;\n"))
        self.assertIn("access-rule", self.kinds({self.MIG: "alter table t rename to o;\n", self.MIG.replace("0002", "0003"): new}))
        for sql in ("alter table t rename to o;", "alter table t rename column a to b;", "create table a (id int);\nalter table a rename to b;\ncreate table a (id int);"):
            with self.subTest(sql): self.assertEqual(self.kinds({self.MIG: sql + "\n"}), set())

    def test_the_functions_that_a_rule_runs(self):   # the schema snapshot of the base gives them
        body = " LANGUAGE plpgsql\nAS $function$ begin return %s; end $function$;\n"
        self.write("app/supabase/schema.snapshot.sql", "CREATE POLICY p ON public.t AS PERMISSIVE FOR SELECT TO authenticated USING (seen(id));\n"
                   "CREATE OR REPLACE FUNCTION public.deep(a uuid)\n RETURNS boolean\n" + body % "true" + "CREATE OR REPLACE FUNCTION public.kept()\n RETURNS trigger\n" + body % "new"
                   + "CREATE OR REPLACE FUNCTION public.plain(a uuid)\n RETURNS boolean\n" + body % "true" + "CREATE OR REPLACE FUNCTION public.seen(a uuid)\n RETURNS boolean\n" + body % "deep(a)")
        self.commit("the snapshot"); self.base = git(self.root, "rev-parse", "HEAD")
        for name in ("seen", "deep", "kept"):
            for sql in (f'create or replace function "public"."{name}"() returns trigger language sql as $$ select 1 $$;', f"drop function if exists {name}();", f"alter function {name}() owner to x;",
                        f"do $$ declare d text := pg_get_functiondef('public.{name}()'::regprocedure); begin execute replace(d, 'a', 'b'); end $$;"):
                with self.subTest(sql): self.assertEqual(self.rules(sql + "\n"), {f"changes the function {name}"})
        self.assertEqual(self.kinds({self.MIG: "create or replace function plain(a uuid) returns boolean language sql as $$ select true $$;\ncreate table n (id int);\n"
                                     "create function n_shape() returns trigger language plpgsql as $$ begin return new; end $$;\ncreate trigger g before insert on n for each row execute function n_shape();\n"}), set())

    def test_the_functions_when_the_base_has_no_snapshot(self):   # DEC-721: the tool cannot tell which function a rule runs
        self.assertEqual(self.kinds({self.MIG: "drop function plain(uuid);\n"}), set())
        git(self.root, "rm", "-q", "app/supabase/schema.snapshot.sql"); self.commit("no snapshot"); self.base = git(self.root, "rev-parse", "HEAD")
        for sql in ("create or replace function plain() returns trigger language sql as $$ select 1 $$;", "drop function plain(uuid);", "alter function plain(uuid) owner to x;"):
            with self.subTest(sql): self.assertEqual(self.rules(sql + "\n"), {"changes the function plain, and the base has no schema snapshot that tells who runs it"})
        self.assertEqual(self.kinds({self.MIG: "create or replace function plain(a uuid) returns boolean language sql as $$ select true $$;\n"}), set())

    def test_the_other_ways_to_change_who_reads_or_writes(self):
        for sql, says in (("create or replace rule r as on update to t do instead nothing;", "changes a rule of a table"), ("drop rule r on t;", "changes a rule of a table"),
                          ("alter event trigger e disable;", "changes an event trigger"),
                          ("grant service_role to authenticated;", "makes a role or gives a role to another role"),
                          ("create role x inherit in role service_role;", "makes a role or gives a role to another role"), ("alter group g add user u;", "makes a role or gives a role to another role"),
                          ("alter role r createrole;", "changes a role or a setting of the database"), ("alter database d set row_security = off;", "changes a role or a setting of the database"),
                          ("create or replace function auth.uid() returns uuid language sql as $$ select null $$;", "changes the schema of sign-in or of the storage"),
                          ('drop function plain(), "auth"."uid"();', "changes the schema of sign-in or of the storage"), ("alter table auth.users add column a int;", "changes the schema of sign-in or of the storage"),
                          ("alter schema auth rename to b;", "changes the schema of sign-in or of the storage"),
                          ("update auth.users set a = 1;", "writes the table auth.users"), ("drop schema s;", "drops a schema"),
                          ("alter table t owner to r;", "gives a table to another role"), ("reassign owned by a to b;", "gives a table to another role"),
                          ("alter function f() security definer;", "lets a function run with the rights of its owner"),
                          ("alter default privileges in schema public grant select on tables to r;", "changes the default privileges or a publication"),
                          ("update storage.buckets set public = true;", "writes the table buckets"), ('comment on table u&"t" is null;', "writes a name in a form that the tool cannot read"),
                          ("update pg_catalog.pg_trigger set tgenabled = 'D';", "writes the table pg_trigger"), ("delete from pg_policy;", "writes the table pg_policy"),
                          ("insert into public.entitlement_signers (a) values ('b');", "writes the table entitlement_signers"), ("copy entitlement_signers from stdin;", "writes the table entitlement_signers"),
                          ("merge into org_admins a using b on true when matched then delete;", "writes the table org_admins")):
            with self.subTest(sql): self.assertEqual(self.rules(sql + "\n"), {says})
        self.assertIn("gives a role the right to pass the row policies", self.rules("alter role r bypassrls;\n"))
        hidden = "runs a statement that the tool cannot read"
        for sql, says in (("'drop pol' || 'icy p on t'", "drop policy on t"), ("'drop pol'\n'icy p on t'", "drop policy on t"), ("concat('drop ', 'policy p on t')", hidden),
                          ("format('%s policy p on t', a)", hidden), ("format('drop %s p on t', a)", hidden), ("e'drop\\040policy p on t'", hidden), ("r.q", hidden), ("'drop ' || a", hidden),
                          ("'select 1; drop ' || a", hidden)):
            with self.subTest(sql): self.assertIn(says, self.rules(f"do $$ begin execute {sql}; end $$;\n"))
        self.assertEqual(self.kinds({self.MIG: "do $$ begin execute format('create table %I (id int)', a); execute 'select ' || b; end $$;\n"
                                     "grant execute on function f() to r;\ninsert into t select auth.uid(), 'a ' || 'b';\n"}), set())
        self.assertEqual(self.kinds({self.MIG: "insert into t select a from pg_class;\nupdate t set a = 1;\n"}), set())

    def test_kind_access_rule_view(self):   # the coordinator's reading of DEC-721: a view that was there before is changed or dropped
        for sql, says in (("create or replace view v as select 1;", "changes or drops the view v"), ("drop view if exists public.v;", "changes or drops the view v"),
                          ("alter view v set (security_invoker = false);", "changes or drops the view v"), ("drop materialized view v;", "changes or drops the view v"),
                          ("execute format('create or replace view %I as select 1', a);", "create view in a form that the tool cannot read"),
                          ("drop view v; create view v as select 1;", "changes or drops the view v")):
            with self.subTest(sql): self.assertEqual(self.rules(sql + "\n"), {says})
        for sql in ("create view v as select 1;", "create view v as select 1;\nalter view v set (security_invoker = true);\ncreate or replace view v as select 2;",
                    "create materialized view v as select 1;", "select review from t;"):
            with self.subTest(sql): self.assertEqual(self.kinds({self.MIG: sql + "\n"}), set())
        self.write(self.MIG, "create trigger g before update on t for each row execute function f();\n"); self.commit("t"); self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.rules("select 1;\n"), {"an earlier migration with an access rule changes"})

    def test_kind_access_rule_earlier_migration(self):   # an earlier migration with an access rule: changed, deleted or renamed
        text = "create table t (id int);\ncreate policy p on t for select using (a);\n"
        self.write(self.MIG, text); self.commit("rule"); self.base = git(self.root, "rev-parse", "HEAD")
        says = {"an earlier migration with an access rule changes"}
        self.assertEqual(self.rules(text.replace("(a)", "(true)")), says)
        self.assertEqual(self.rules(None), says)
        self.assertEqual({k for k, _ in self.found({self.MIG: None, "app/supabase/migrations/0003_c.sql": text})}, {"access-rule"})
        self.assertEqual(self.rules("select 2;\n", "app/supabase/migrations/0001_a.sql"), set())   # one with no access rule
        self.assertEqual(self.rules("drop policy p on t;\n", "app/supabase/other.sql"), set())   # not a migration

    def test_the_closed_list_of_access_functions(self):
        """Each function of the application's schema whose name tells the role is in the closed list or in ACCESS_OTHER."""
        schema = REPO / "app/supabase/schema.snapshot.sql"
        if not schema.is_file(): self.skipTest("this checkout holds no application")
        have = set(re.findall(r"CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)", schema.read_text(encoding="utf-8")))
        self.assertLessEqual(gp.ACCESS_OTHER, have)
        listed = gp.rule_functions(schema.read_text(encoding="utf-8"))
        self.assertFalse(gp.ACCESS_OTHER & listed)
        # each function that a policy reads and each function that a trigger runs, from the statements of the schema
        text = schema.read_text(encoding="utf-8")
        used = set(re.findall(r"EXECUTE FUNCTION (?:public\.)?([a-z_0-9]+)", text))
        for line in re.findall(r"(?m)^CREATE POLICY .*$", text): used |= set(re.findall(r"([a-z_0-9]+)\(", line)) & have
        self.assertGreater(len(used), 40); self.assertLessEqual(used, listed)
        for name in ("is_member_here", "is_current_member", "is_admitted", "is_current_god", "is_org_admin", "admit_user", "end_admission", "add_member",
                     "remove_member", "remove_member_by_owner", "device_token_valid", "is_valid_credential", "resolve_paired_credential",
                     "resolve_service_credential", "paired_credential_refusal", "redeem_pairing_code", "pair_device", "approve_pairing",
                     "shell_handover_issue", "shell_handover_take", "mcp_client_open", "service_credential_state", "first_owner", "owner_lock",
                     "hand_over_org_admin", "move_org_admin", "recover_owner", "start_owner_recovery", "grant_god", "revoke_god", "owner_never_service",
                     "installation_decisions_owner_fixed", "god_is_owner_row", "god_apply_act", "god_never_set_aside", "runner_write_check", "runner_refusal", "may_runner_write",
                     "provider_keys_guard", "install_entitlement", "entitlement_state", "is_entitled"):
            with self.subTest(name): self.assertIn(name, have); self.assertTrue(gp.access_function(name))

    def test_kind_installer_file(self):   # the coordinator's reading of the founder's answer of 2027-01-01: the files that an upgrade runs
        for rel in ("app/installer/apply.mjs", "app/installer/deploy.mjs", "app/installer/new.mjs", "app/installer/lib/new.mjs", "app/installer/steps.json", "app/installer/run.sh", "app/installer/a.sql", "APP/Installer/Backup.mjs"):
            with self.subTest(rel): self.assertEqual(gp.path_kinds(rel, []), ["installer-file"])
        self.assertEqual(gp.path_kinds("app/installer/upgrade.mjs", []), ["guard-file", "installer-file"])
        for rel in ("app/installer/apply.d.mts", "app/installer/package-lock.json", "app/installer/notes.md", "app/installers/a.mjs"):
            with self.subTest(rel): self.assertEqual(gp.path_kinds(rel, []), [])
        self.write("app/installer/apply.mjs", "export const a = 1\n"); self.commit("installer"); self.base = git(self.root, "rev-parse", "HEAD")
        self.assertEqual(self.kinds({"app/installer/apply.mjs": None}), {"installer-file"})
        self.assertEqual(self.kinds({"app/installer/apply.mjs": None, "app/lib/apply.mjs": "export const a = 1\n"}), {"installer-file"})

    def test_guard_lists_hold_real_files(self):   # a list entry that names no file of this repository guards nothing
        app = REPO / "app"
        if not (app / "src").is_dir(): self.skipTest("this checkout holds no application")
        have = {n.casefold() for n in git(REPO, "ls-files", "app").split("\n")}
        for rel in set(gp.GUARD_FILES) - {"app/src/proxy.ts"}:   # the name that a later Next.js gives to middleware.ts
            with self.subTest(rel): self.assertIn(rel, have)
        for d in (*gp.GUARD_DIRS, *gp.GUARD_NAME_DIRS, *gp.GUARD_TOP_DIRS, *gp.CODE_DIRS, *gp.TEST_DIRS):
            with self.subTest(d): self.assertTrue(any(n.startswith(d + "/") for n in have))

    def test_every_kind_is_declared(self):
        self.assertEqual(set(gp.DANGER_KINDS), {"gate-rule", "github", "config", "tool", "approved-text", "records",
                                                "discipline", "gate-input", "nosem", "grant-migration", "grant-file", "guard-file", "security-test",
                                                "access-rule", "installer-file", "kept"})
        self.assertEqual(gp.KEPT, "kept")

    # --- a GOD holder (REQ-MERGE-06, AC-GRANT-02, plan §6 row GRANT-02; T-MERGE01-19) -----------------------------------
    def holder_base(self):
        """The base lists a holder in [roles] god, and holds the decision rows DEC-001 (the approver's) and DEC-002 (the
        holder's, labelled "for" the approver)."""
        self.write("sdd/sdd.toml", HOLDER_TOML)
        rel = "sdd/records/decisions.md"
        self.write(rel, self.append(rel, "| DEC-001 | t | **x** | Stephen Cheng | e |\n"
                                         "| DEC-002 | t | **x** | cyberskill-agent for Stephen Cheng (analyst) | e |\n"))
        self.commit("holder"); self.base = git(self.root, "rev-parse", "HEAD")

    def found(self, edits):
        head = self.branch("pr", edits)
        return gp.dangerous_changes(self.root, "main", head)

    def test_kept_decision_rows(self):   # records_act: the approver's own row and an unreadable row are kept
        self.holder_base()
        rel = "sdd/records/decisions.md"
        for actor, kept in (("Stephen Cheng", True), ("Stephen Cheng (verdict); Claude (record)", True),
                            ("cyberskill-agent for Stephen Cheng (analyst)", False), ("Claude (analyst)", False),
                            ("Stephen Cheng; cyberskill-agent for Stephen Cheng", True), ("", True),
                            ("Stephen(verdict)Cheng", True), ("Stephen)Cheng", True)):   # review H-1: as status.py reads it
            with self.subTest(actor=actor):
                kinds = {k for k, _ in self.found({rel: self.append(rel, f"| DEC-003 | t | **d** | {actor} | e |\n")})}
                self.assertEqual(kinds, {"records", "kept"} if kept else {"records"})
        for line in ("| DEC-003 | t | **d** |\n", "| no id | t | d | cyberskill-agent for Stephen Cheng | e |\n"):
            with self.subTest(unreadable=line):   # fail closed
                self.assertEqual({k for k, _ in self.found({rel: self.append(rel, line)})}, {"records", "kept"})
        row = "| DEC-003 | t | **d** | Claude (analyst) | e |"
        for approver in ("", "   "):   # review of 2d119b94e, L-1: with no approver name, each row is kept (fail closed)
            with self.subTest(approver=approver):
                self.assertTrue(gp.decision_kept(row, approver, ["cyberskill-agent"]))
        self.assertFalse(gp.decision_kept(row, "Stephen Cheng", ["cyberskill-agent"]))

    def test_kept_progress_rows(self):   # main-schema: is kept; the other reasons stay dangerous and are not kept
        self.holder_base()
        rel = "sdd/records/progress.md"
        for subject, actor, want in (("pushed main-schema:0088_x", "cyberskill-agent for Stephen Cheng", {"records", "kept"}),
                                     ("Override: C-11 main-schema:0088_x", "Claude", {"records", "kept"}),
                                     ("gate:1 verdict:approve subject:abcdef1", "cyberskill-agent for Stephen Cheng", {"records"}),
                                     ("CONSTITUTION v0.16 - ADOPTED", "Claude", {"records"}),
                                     ("Override: C-11", "cyberskill-agent for Stephen Cheng", {"records"}),
                                     ("screenshot", "Stephen Cheng (read-back)", {"records"}),
                                     ("x", "cyberskill-agent for Stephen Cheng (analyst)", {"records"}),
                                     # a holder's own progress row that does not read "for" the approver is not dangerous
                                     ("task:T-X done", "cyberskill-agent (implementer)", set()),
                                     ("task:T-X done", "CyberSkill-Agent (implementer)", set())):
            with self.subTest(subject=subject, actor=actor):
                kinds = {k for k, _ in self.found({rel: self.append(rel, PROGRESS_ROW.format(subject=subject, actor=actor))})}
                self.assertEqual(kinds, want)

    def test_kept_authorized_packages_lines(self):   # kept when the decision row it names is kept or missing
        self.holder_base()
        rel, dec = "sdd/records/standing.md", "sdd/records/decisions.md"
        for edits, kept in (({rel: self.append(rel, "authorized-packages: SDD-X-01 — DEC-001\n")}, True),
                            ({rel: self.append(rel, "authorized-packages: SDD-X-01 — DEC-002\n")}, False),
                            ({rel: self.append(rel, "authorized-packages: SDD-X-01 — DEC-009\n")}, True),   # missing
                            ({rel: self.append(rel, "authorized-packages: SDD-X-01 — DEC-0021\n")}, True),   # review L-4: no DEC-002
                            # the row as the merge result holds it: the pull request adds a holder's row and names it
                            ({rel: self.append(rel, "authorized-packages: SDD-X-01 — DEC-003\n"),
                              dec: self.append(dec, "| DEC-003 | t | **g** | cyberskill-agent for Stephen Cheng (analyst) | e |\n")}, False),
                            ({rel: self.append(rel, "authorized-packages: SDD-X-01 — DEC-003\n"),
                              dec: self.append(dec, "| DEC-003 | t | **g** |\n")}, True)):   # unreadable
            with self.subTest(edits=edits):
                found = self.found(edits)
                lines = [d for k, d in found if k == "kept" and "authorized-packages" in d]
                self.assertEqual(bool(lines), kept, found)
                self.assertTrue(any(k == "records" and "authorized-packages" in d for k, d in found), found)

    def test_a_change_of_the_configuration_is_kept(self):   # Q30 A, DEC-503: any change, a comment too
        self.holder_base()
        self.assertEqual(self.kinds({"sdd/sdd.toml": HOLDER_TOML + "# a comment\n"}), {"config", "kept"})
        self.assertEqual(self.kinds({"app/b.ts": "export {}\n"}), set())

    def test_no_holder_no_change(self):   # a project whose [roles] god lists only its approver sees no change
        rel = "sdd/records/decisions.md"
        self.assertEqual(self.kinds({rel: self.append(rel, "| DEC-003 | t | **d** | Stephen Cheng | e |\n")}), {"records"})
        self.assertEqual(self.kinds({"sdd/sdd.toml": DANGER_TOML + "# a comment\n"}), {"config"})
        rel = "sdd/records/progress.md"
        self.assertEqual(self.kinds({rel: self.append(rel, PROGRESS_ROW.format(subject="pushed main-schema:0088_x", actor="Claude"))}),
                         {"records"})
        rel = "sdd/records/standing.md"
        self.assertEqual(self.kinds({rel: self.append(rel, "authorized-packages: SDD-X-01 — DEC-009\n")}), {"records"})

    def test_the_holders_come_from_the_base(self):   # a pull request that adds a holder is judged without it
        rel = "sdd/records/progress.md"
        found = self.found({"sdd/sdd.toml": HOLDER_TOML,
                            rel: self.append(rel, PROGRESS_ROW.format(subject="x", actor="cyberskill-agent (implementer)"))})
        self.assertNotIn("kept", {k for k, _ in found})
        self.assertEqual(gp.base_lists(self.root, self.base)[4:], ("Stephen Cheng", []))
        self.holder_base()
        self.assertEqual(gp.base_lists(self.root, self.base)[4:], ("Stephen Cheng", ["cyberskill-agent"]))

    def test_records_act_returns_why_and_kept(self):
        people, approver, holders = ["Stephen Cheng", "Stephen Cheng", "cyberskill-agent"], "Stephen Cheng", ["cyberskill-agent"]
        row = "| DEC-001 | t | d | Stephen Cheng | e |"
        self.assertEqual(gp.records_act("decisions", row, people), ("a decision row", False))
        self.assertEqual(gp.records_act("decisions", row, people, approver, holders), ("a decision row", True))
        self.assertIsNone(gp.records_act("decisions", "text", people, approver, holders))
        line = "authorized-packages: SDD-X-01 — DEC-001"
        self.assertEqual(gp.records_act("standing", line, people, approver, holders, lambda i: [row]), ("an authorized-packages: line", True))
        self.assertEqual(gp.records_act("standing", line, people, approver, holders, None), ("an authorized-packages: line", True))
        self.assertEqual(gp.records_act("standing", line, people), ("an authorized-packages: line", False))

    def test_the_merge_result_is_judged(self):
        # the base branch adds a decision row after the pull request's branch point: the pull request does not land it
        old = self.base
        rel = "sdd/records/decisions.md"
        self.write(rel, self.append(rel, "| DEC-001 | t | **x** | y | Stephen Cheng |\n")); self.commit("dec on main")
        head = self.branch("pr", {"app/b.ts": "export {}\n"}, start=old)
        self.assertEqual(gp.dangerous_changes(self.root, "main", head), [])
        # a deletion counts, and both names of a rename count
        head = self.branch("pr2", {"AGENTS.md": "x\n"})
        git(self.root, "checkout", "-q", "main"); git(self.root, "merge", "-q", "--no-ff", "-m", "m", head)
        self.base = git(self.root, "rev-parse", "HEAD")
        self.assertIn("discipline", self.kinds({"AGENTS.md": None}))
        git(self.root, "checkout", "-q", "-B", "mv", self.base); git(self.root, "mv", "AGENTS.md", "moved.md"); git(self.root, "mv", "README.md", "CLAUDE.md"); self.commit("mv")
        head = git(self.root, "rev-parse", "HEAD"); git(self.root, "checkout", "-q", "main")
        found = gp.dangerous_changes(self.root, "main", head)
        self.assertIn(("discipline", "AGENTS.md"), found)   # the old name
        self.assertIn(("discipline", "CLAUDE.md"), found)   # the new name

    def test_the_old_git_fallback_judges_each_merge_base(self):   # git before 2.38
        head = self.branch("pr", {"docs/guide/agent.md": "x\n"})
        real = subprocess.run
        def old_git(args, *a, **k):
            if "merge-tree" in args:
                return subprocess.CompletedProcess(args, 128, b"", err)
            return real(args, *a, **k)
        for err in (b"fatal: unknown rev --write-tree\n", b"warning: ignoring broken ref refs/x\nfatal: unknown rev --write-tree\n"):
            with self.subTest(err), unittest.mock.patch.object(gp.subprocess, "run", old_git):
                self.assertEqual({k for k, _ in gp.dangerous_changes(self.root, "main", head)}, {"discipline"})
        err = b"fatal: unknown rev --write-tree\nfatal: could not fetch 0123abcd from promisor remote\n"   # another failure
        with unittest.mock.patch.object(gp.subprocess, "run", old_git), self.assertRaises(SystemExit):
            gp.dangerous_changes(self.root, "main", head)

    def write_bytes(self, rel, data):
        p = self.root / rel; p.parent.mkdir(parents=True, exist_ok=True); p.write_bytes(data)

    def test_a_line_of_a_migration_ends_only_at_a_line_feed(self):   # governed-paths-bare-cr
        rel = "app/supabase/migrations/0002_b.sql"
        name = gp.GRANT_NAMES[0].encode()
        for label, data in (("a bare CR", b"select 1;\rselect " + name + b"();\n"),
                            ("a bare CR at the start of a hunk", b"\rselect " + name + b"();\n"),
                            ("a bare CR at the end of a hunk", b"select 1;\n" + name + b"\r"),
                            ("CRLF", b"select 1;\r\nselect " + name + b"();\r\n"),
                            ("U+2028", "select 1;\u2028select ".encode() + name + b"();\n"),
                            ("a byte that is not UTF-8", b"-- \xff\rselect " + name + b"();\n")):
            with self.subTest(label):
                git(self.root, "checkout", "-q", "-B", "cr", self.base)
                self.write_bytes(rel, data); self.commit(label)
                head = git(self.root, "rev-parse", "HEAD"); git(self.root, "checkout", "-q", "main")
                _, added = gp.diff_lines(self.root, "main", head, rel)
                self.assertEqual(added, data.decode("utf-8", "surrogateescape").removesuffix("\n").split("\n"))
                self.assertEqual({k for k, _ in gp.dangerous_changes(self.root, "main", head)}, {"grant-migration"})

    def test_a_records_row_after_a_carriage_return_is_judged(self):   # governed-paths-bare-cr
        rel = "sdd/records/decisions.md"
        row = "| DEC-900 | 2026-10-01 | x | y | Stephen |"
        before = self.append(rel, "").encode()
        git(self.root, "checkout", "-q", "-B", "cr", self.base)
        self.write_bytes(rel, before + b"text\r" + row.encode() + b"\n"); self.commit("cr")
        head = git(self.root, "rev-parse", "HEAD"); git(self.root, "checkout", "-q", "main")
        _, added = gp.diff_lines(self.root, "main", head, rel)
        self.assertEqual(added, ["text\r" + row])   # one line for git, so one line here
        self.assertEqual({k for k, _ in gp.dangerous_changes(self.root, "main", head)}, {"records"})   # Markdown shows a row

    def test_a_workflow_line_after_a_carriage_return_is_judged(self):   # governed-paths-bare-cr: YAML ends a line there
        wf = "on: push\njobs:\n  gate:\n    # a note\n    steps:\n      - run: x\n"
        self.assertNotEqual(gp.gate_prelude(wf), gp.gate_prelude(wf.replace("# a note", "# a note\r    if: false")))

    def test_a_workflow_line_with_another_separator_is_judged(self):   # review 2 of D1, L-1
        """Some YAML parsers end a line at U+0085, U+2028 or U+2029, and others do not. A line with such a character, or
        with a control character that str.splitlines() reads as a line end, is judged whole, at each place."""
        wf = ("on: push\njobs:\n  gate:\n    steps:\n      - run: python3 sdd/tools/status.py --check\n"
              "  app:\n    # a note\n    steps:\n      - run: x\n")
        for sep in ("\v", "\f", "\x1c", "\x1d", "\x1e", "\x85", "\u2028", "\u2029"):
            for old, new in (("--check\n", f"--check{sep}# || true\n"), ("--check\n", f"--check{sep}\n"),
                             ("    # a note\n", f"    # a note{sep}  gate:\n"), ("    # a note\n", f"{sep}# a note\n")):
                with self.subTest(sep=sep, new=new):
                    self.assertNotEqual(gp.gate_prelude(wf), gp.gate_prelude(wf.replace(old, new, 1)))
        self.assertEqual(gp.gate_prelude(wf), gp.gate_prelude(wf.replace("# a note", "# another note")))

    def test_a_submodule_change_is_always_seen(self):   # governed-paths-gitmodules
        def pin(sha):
            git(self.root, "update-index", "--add", "--cacheinfo", f"160000,{sha},sdd/tools/ext")
            git(self.root, "commit", "-q", "-m", "pin"); return git(self.root, "rev-parse", "HEAD")
        self.write(".gitmodules", '[submodule "e"]\n\tpath = sdd/tools/ext\n\turl = https://example.invalid/e\n\tignore = all\n')
        git(self.root, "add", ".gitmodules")
        old, new = pin("1" * 40), pin("2" * 40)
        git(self.root, "config", "diff.ignoreSubmodules", "all"); git(self.root, "config", "diff.submodule", "log")
        # the control: with these settings a plain git diff does not list the change
        self.assertEqual(git(self.root, "diff", "--name-only", old, new), "")
        self.assertEqual(gp.changed(self.root, old), ["sdd/tools/ext"])
        self.assertIn(("tool", "sdd/tools/ext"), gp.dangerous_changes(self.root, old, new))
        self.assertEqual(gp.diff_lines(self.root, old, new)[1], ["Subproject commit " + "2" * 40])

    def test_the_diff_does_not_depend_on_a_users_settings(self):   # governed-paths-hunk-context
        self.write("app/long.ts", "".join(f"{n}\n" for n in range(12))); self.commit("long"); old = git(self.root, "rev-parse", "HEAD")
        self.write("app/long.ts", "".join(f"{'x' if n in (2, 6) else n}\n" for n in range(12))); self.commit("two edits")
        new = git(self.root, "rev-parse", "HEAD")
        want = (["2", "6"], ["x", "x"])
        for key, value in (("diff.interHunkContext", "9"), ("diff.context", "5"), ("color.ui", "always"), ("diff.external", "false"),
                           ("diff.srcPrefix", "x/"), ("diff.noprefix", "true"), ("diff.mnemonicPrefix", "true")):
            with self.subTest(key):
                git(self.root, "config", key, value)
                self.assertEqual(gp.diff_lines(self.root, old, new), want)
                self.assertIn("--- a/app/long.ts\n+++ b/app/long.ts\n", gp.git(self.root, "diff", old, new))
                git(self.root, "config", "--unset", key)
        for key, value in (("GIT_DIFF_OPTS", "--unified=5"), ("GIT_EXTERNAL_DIFF", "false"), ("GIT_LITERAL_PATHSPECS", "1")):
            with self.subTest(key), unittest.mock.patch.dict(os.environ, {key: value}):
                self.assertEqual(gp.diff_lines(self.root, old, new, ":(glob)**/*.ts"), want)
        git(self.root, "config", "log.showRoot", "false")   # review 2 of D1, L-2: the first commit is listed too
        first = git(self.root, "rev-list", "--max-parents=0", "HEAD")
        self.assertIn("+++ b/", gp.git(self.root, "log", "-p", first))

    def test_cannot_tell_fails_closed(self):
        head = self.branch("pr", {"app/b.ts": "export {}\n"})
        with self.assertRaises(SystemExit): gp.dangerous_changes(self.root, "main", "0" * 40)   # an unreadable head
        with self.assertRaises(SystemExit): gp.dangerous_changes(self.root, "no-such-branch", head)
        # a conflict: the merge result cannot be judged
        a = self.branch("a", {"app/a.ts": "export const a = 1\n"})
        git(self.root, "checkout", "-q", "main"); self.write("app/a.ts", "export const a = 2\n"); self.commit("main side")
        with self.assertRaises(SystemExit): gp.dangerous_changes(self.root, "main", a)
        # any other failure of merge-tree
        real = subprocess.run
        def broken(args, *x, **k):
            if "merge-tree" in args: return subprocess.CompletedProcess(args, 128, b"", b"fatal: something else\n")
            return real(args, *x, **k)
        with unittest.mock.patch.object(gp.subprocess, "run", broken), self.assertRaises(SystemExit):
            gp.dangerous_changes(self.root, "main", head)
        # a failing git diff
        with unittest.mock.patch.object(gp, "git", return_value=None), self.assertRaises(SystemExit):
            gp.dangerous_changes(self.root, "main", head)
        # records_grammar.py missing while a records file changed
        head = self.branch("rec", {"sdd/records/standing.md": "# Standing, changed\n"})
        with unittest.mock.patch.dict(sys.modules, {"records_grammar": None}), self.assertRaises(SystemExit):
            gp.dangerous_changes(self.root, "main", head)

    def test_text_at_and_enforcement_changes_take_a_tree_id(self):
        head = self.branch("pr", {"sdd/tools/governed_paths.py": "x = 1\n"})
        tree = git(self.root, "rev-parse", f"{head}^{{tree}}")
        self.assertEqual(gp.text_at(self.root, tree, "sdd/tools/governed_paths.py"), "x = 1\n")
        self.assertIsNone(gp.text_at(self.root, tree, "no/such/file"))
        self.assertEqual(gp.enforcement_changes(self.root, self.base, tree), ["sdd/tools/governed_paths.py added"])
        self.assertEqual(gp.enforcement_changes(self.root, self.base, head), gp.enforcement_changes(self.root, self.base, tree))
        with self.assertRaises(SystemExit): gp.text_at(self.root, "0" * 40, "README.md")


TOOL_RUN = re.compile(r"(?:sdd/tools|@@TOOLS@@|\$tools|\.sdd/kit/sdd/tools)/([A-Za-z0-9_]+\.py)")


def local_imports(name, seen=None):
    """`name` and every module of sdd/tools/ that it imports, at any depth and inside functions too."""
    seen = set() if seen is None else seen
    if name in seen or not (HERE / name).is_file(): return seen
    seen.add(name)
    for node in ast.walk(ast.parse((HERE / name).read_text(encoding="utf-8"))):
        mods = [a.name for a in node.names] if isinstance(node, ast.Import) else [node.module] if isinstance(node, ast.ImportFrom) and node.module else []
        for m in mods:
            if (HERE / f"{m}.py").is_file(): local_imports(f"{m}.py", seen)
    return seen


SKIP_DOTGITHUB = "    if: github.repository != format('{0}/.github', github.repository_owner)   # not in the .github repository itself"


def gate_text(text, copy):
    """Return the lines of sdd-gate.yml or of its copy sdd/required-workflows/gate.yml. The function removes the
    differences that the header of the copy lists. These are the header itself, the `on:` block, the `concurrency:`
    block, the condition that skips the .github repository, the shellcheck directives and the path of the jobs app-tests
    and app (T-MERGE01-15 review round 12, L4; round 13, L6)."""
    lines = text.splitlines()
    if copy:
        lines = lines[lines.index("#") + 1:]   # the header ends at its first line "#"
    out, block = [], False
    for line in lines:
        if line.startswith(("on:", "concurrency:")):
            block = True
            continue
        if block and line.startswith(" "):
            continue
        block = False
        if line.lstrip().startswith("# shellcheck disable="):   # the copy adds five; sdd-gate.yml has its own
            continue
        if copy:
            if line == "# No concurrency group (plan §31 item 1)." or line == SKIP_DOTGITHUB:
                continue
            line = line.replace(" && github.repository != format('{0}/.github', github.repository_owner)   # not in the .github repository itself", "").replace(r'sdd/required-workflows/gate\.yml"?$', r'\.github/workflows/sdd-gate\.yml"?$')
        out.append(line)
    return out


class RequiredWorkflowCopy(unittest.TestCase):
    """The copy of the required gate workflow has the text of sdd-gate.yml, apart from the listed differences, until
    T-MERGE01-18 makes one file of the two. CODEOWNERS names the folder of the copy (T-MERGE01-15 review round 12, L4)."""
    SRC = REPO / ".github/workflows/sdd-gate.yml"
    COPY = REPO / "sdd/required-workflows/gate.yml"

    def test_the_copy_has_the_text_of_sdd_gate_yml(self):
        self.assertEqual(gate_text(self.COPY.read_text(encoding="utf-8"), True), gate_text(self.SRC.read_text(encoding="utf-8"), False))

    def test_a_change_of_one_file_only_fails(self):
        src = self.SRC.read_text(encoding="utf-8")
        copy = self.COPY.read_text(encoding="utf-8")
        self.assertNotEqual(gate_text(copy, True), gate_text(src.replace("timeout-minutes:", "timeout-minutes: 1 #", 1), False))
        self.assertNotEqual(gate_text(copy.replace(SKIP_DOTGITHUB + "\n", "", 1) + "    if: false\n", True), gate_text(src, False))

    def test_the_app_checks_run_for_each_change_of_app(self):   # review 2 of D1, M-1
        """The step that decides if the app checks run, as each workflow writes it, over a commit in a test repository."""
        for path, own in ((self.SRC, ".github/workflows/sdd-gate.yml"), (self.COPY, "sdd/required-workflows/gate.yml")):
            steps = path.read_text(encoding="utf-8").split("- name: Did the change touch app/ or this workflow?\n")[1:]
            self.assertEqual(len(steps), 2, "the jobs app-tests and app decide it")
            step, other = [s.split("      - uses: ", 1)[0] + "      -" for s in steps]
            self.assertEqual(step, other)
            lines = step.split("        run: |\n", 1)[1].split("\n")
            script = "\n".join(l[10:] for l in lines[:next(i for i, l in enumerate(lines) if l and not l.startswith(" " * 10))])
            with tempfile.TemporaryDirectory(prefix="sdd-gate-scope-") as d:
                root = Path(d)
                git(root, "init", "-q", "-b", "main")
                for rel in ("app/lib/a.ts", "app/lib/\u00e9.ts", "docs/b.md", own):
                    (root / rel).parent.mkdir(parents=True, exist_ok=True); (root / rel).write_text(f"{rel}\n" * 9, encoding="utf-8")
                commit = lambda m: (git(root, "add", "-A"), git(root, "commit", "-q", "-m", m))
                commit("base"); base = git(root, "rev-parse", "HEAD")
                for name, change, want in (
                        ("a move out of app/", lambda: git(root, "mv", "app/lib/a.ts", "docs/a.ts"), "true"),
                        ("a move into app/", lambda: git(root, "mv", "docs/b.md", "app/b.md"), "true"),
                        ("a name outside ASCII", lambda: (root / "app/lib/\u00e9.ts").write_text("x\n", encoding="utf-8"), "true"),
                        ("the workflow itself", lambda: (root / own).write_text("x\n"), "true"),
                        ("a document only", lambda: (root / "docs/b.md").write_text("x\n"), "false"),
                        ("a document with a name outside ASCII", lambda: (root / "docs/\u00e9.md").write_text("x\n"), "false")):
                    with self.subTest(name, workflow=path.name):
                        git(root, "reset", "-q", "--hard", base); git(root, "clean", "-qfd"); change(); commit(name)
                        out = root / ".git/out"; out.write_text("")
                        subprocess.run(["bash", "-e", "-c", script], cwd=root, check=True, capture_output=True,
                                       env={**os.environ, "EVENT": "pull_request", "PR_BASE": base, "PUSH_BEFORE": "", "GITHUB_OUTPUT": str(out)})
                        self.assertEqual(out.read_text().strip(), f"app={want}")

    def test_each_job_of_the_copy_skips_the_dotgithub_repository(self):
        copy = self.COPY.read_text(encoding="utf-8")
        jobs = re.findall(r"(?m)^  [a-z][a-z0-9-]*:\n", copy[copy.index("\njobs:\n"):])
        self.assertEqual(len(jobs), 9)
        self.assertEqual(copy.count("github.repository != format('{0}/.github', github.repository_owner)"), 9)

    def test_each_copy_runs_on_pull_request_only_with_no_concurrency_group(self):   # T-MERGE01-15 review round 14, L2
        for path in (self.COPY, REPO / "sdd/required-workflows/review-evidence.yml"):
            with self.subTest(path.name):
                lines = path.read_text(encoding="utf-8").splitlines()
                self.assertEqual([l for l in lines if l.startswith("on:")], ["on: pull_request   # only pull_request (plan §31 item 3)"])
                self.assertEqual([l for l in lines if l.lstrip().startswith("concurrency:")], [])

    def test_codeowners_names_the_required_workflows_folder(self):
        lines = (REPO / ".github/CODEOWNERS").read_text(encoding="utf-8").splitlines()
        self.assertIn(f"/{gp.REQUIRED_WORKFLOWS}/ @zintaen @Justin-CyberSkill @Ryan-LT @quang-luu-cyberskill", lines)

    def test_the_review_evidence_copy_has_the_text_of_review_evidence_yml(self):   # T-MERGE01-15 review round 13, L8
        def text(path, copy):
            lines = path.read_text(encoding="utf-8").splitlines()
            if copy:
                lines = lines[lines.index("#") + 1:]   # the header ends at its first line "#"
            out, block = [], False
            for line in lines:
                if line.startswith("on:"):
                    block = True
                    continue
                if block and line.startswith(" "):
                    continue
                block = False
                if copy and line == SKIP_DOTGITHUB:
                    continue
                out.append(line)
            return out
        src, cp = REPO / ".github/workflows/review-evidence.yml", REPO / "sdd/required-workflows/review-evidence.yml"
        self.assertEqual(text(cp, True), text(src, False))
        self.assertEqual(cp.read_text(encoding="utf-8").count(SKIP_DOTGITHUB), 1)


class Watched(unittest.TestCase):
    """WATCHED holds each tool that a required check runs, each module that it imports, and the .sdd/kit/ copy of each
    (T-MERGE01-01, REQ-MERGE-01 (d)). Tests stay ordinary changes (v0.10 proposal 2)."""

    def test_watched_is_complete(self):
        run = set()
        for wf in (REPO / ".github/workflows/sdd-gate.yml", REPO / ".github/workflows/review-evidence.yml",
                   HERE / "templates/sdd-gate.yml", HERE / "templates/review-evidence-installed.yml"):
            text = wf.read_text(encoding="utf-8")
            run |= {n for n in TOOL_RUN.findall(text) if not n.startswith("test_")}
        self.assertTrue({"governed_paths.py", "status.py", "review_evidence.py"} <= run, run)
        need = set()
        for n in run: need |= local_imports(n)
        missing = sorted(p for n in need for p in (f"sdd/tools/{n}", f".sdd/kit/sdd/tools/{n}") if p not in gp.WATCHED)
        self.assertEqual(missing, [], "add these to governed_paths.GATE_TOOLS")
        self.assertIn("sdd/kit.py", gp.WATCHED)
        self.assertFalse([p for p in gp.WATCHED if Path(p).name.startswith("test_")], "tests stay ordinary changes")

    def test_status_and_sdd_docs_import_the_records_forms(self):   # one declaration (DEC-248 clause 1)
        for tool in ("status.py", "sdd_docs.py"):
            text = (HERE / tool).read_text(encoding="utf-8")
            for literal in ("ADOPTED\"", "(APPROVED|ACCEPTED|REJECTED)\"", "main-schema:([0-9]{4}", "^authorized-packages:"):
                self.assertNotIn(literal, text, f"{tool} declares a records form again; import it from records_grammar.py")


def unrun_test_classes(sources, modules):
    """The test classes that no process of the gate loads, as "file: class", [] when none. `sources` maps each tool test
    file (its stem) to its text, and `modules` holds the stems that the gate names. A class runs when the gate names its
    file, or when a file that the gate names imports the class by `from <file> import`."""
    loaded = {}
    for m in modules:
        for node in ast.parse(sources[m]).body:
            if isinstance(node, ast.ImportFrom) and node.level == 0: loaded.setdefault(node.module, set()).update(a.name for a in node.names)
    out = []
    for stem in sorted(set(sources) - set(modules)):
        classes, found = [], set()
        for n in ast.parse(sources[stem]).body:
            if isinstance(n, ast.ClassDef) and (any(ast.unparse(b).endswith("TestCase") or ast.unparse(b) in found for b in n.bases)
                                                or any(isinstance(f, ast.FunctionDef) and f.name.startswith("test") for f in n.body)):
                classes.append(n); found.add(n.name)
        names = loaded.get(stem, set())
        if not classes: out.append(f"{stem}: no test class")
        out += [f"{stem}: {c.name}" for c in classes if c.name not in names and not ("*" in names and not c.name.startswith("_"))]
    return out


class EveryToolTestRuns(unittest.TestCase):
    """The gate names its tool test files one by one (MODULES), so a new file, or a new class of an imported file, could
    run in no process (org-alert-gate-test: the 41 tests of test_org_alert.py did not run in CI)."""

    def test_each_test_class_of_the_tools_runs_in_the_gate(self):
        sources = {p.stem: p.read_text(encoding="utf-8") for p in HERE.rglob("test_*.py")}
        self.assertEqual(unrun_test_classes(sources, [Path(m).stem for m in MODULES]), [])

    def test_a_file_or_a_class_that_no_process_loads_is_named(self):
        case = "import unittest\nclass A(unittest.TestCase): pass\nclass B(A):\n    pass\nclass Help: pass\n"
        for gate, want in (("", ["test_x: A", "test_x: B"]), ("from test_x import A\n", ["test_x: B"]), ("from test_x import A, B\n", []),
                           ("from test_x import *\n", []), ("import test_x\n", ["test_x: A", "test_x: B"])):
            with self.subTest(gate=gate): self.assertEqual(unrun_test_classes({"test_x": case, "test_gate": gate}, ["test_gate"]), want)
        self.assertEqual(unrun_test_classes({"test_x": "def test_a(): pass\n", "test_gate": ""}, ["test_gate"]), ["test_x: no test class"])
        self.assertEqual(unrun_test_classes({"test_x": case}, ["test_x"]), [])
        # `import *` takes no name that starts with "_"
        self.assertEqual(unrun_test_classes({"test_x": case.replace("class B", "class _B"), "test_gate": "from test_x import *\n"}, ["test_gate"]), ["test_x: _B"])


if __name__ == "__main__":
    unittest.main()
