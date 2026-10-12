#!/usr/bin/env python3
"""Tests for governed_paths.py (REC-AUDIT-004 F-002, F-064; DEC-116): the gate refuses a change to any path outside
the paths SDD governs, judged by the base commit's sdd/sdd.toml. Runs on throw-away repositories only.

  python3 -m unittest sdd/tools/test_governed_paths.py
"""
import os, re, shutil, subprocess, sys, tempfile, unittest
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


GOVERNED = ["sdd", "docs", ".github", "AGENTS.md", "CLAUDE.md", "README.md"]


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

    def run_tool(self, *args):
        r = subprocess.run([sys.executable, str(TOOL), *args], cwd=self.root, env={**GIT_ENV, "SDD_ROOT": str(self.root)},
                           capture_output=True, text=True, timeout=60)
        return r.returncode, r.stdout + r.stderr

    def test_a_pull_request_adding_ai_backend_fails(self):   # the case of PR #272
        self.write("ai/backend/x.py", "print('x')\n"); self.commit("ai")
        code, out = self.run_tool("--base", self.base)
        self.assertEqual(code, 1, out); self.assertIn("ai/backend/x.py", out)

    def test_governed_and_implementation_paths_pass(self):
        self.write("app/b.ts", "export {}\n"); self.write("sdd/records/x.md", "x\n"); self.write("docs/a.md", "a\n")
        self.write(".github/workflows/w.yml", "on: push\n"); self.write("README.md", "# y\n"); self.commit("ok")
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
        self.write("sdd/sdd.toml", toml(GOVERNED)); git(self.root, "rm", "-q", "ai/x.py"); self.commit("drop")
        code, out = self.run_tool("--base", base); self.assertEqual(code, 0, out)

    def test_without_a_comparable_base_the_whole_tree_is_checked(self):
        self.write("ai/x.py", "x\n"); self.commit("ai")
        for base in ("", "0" * 40, "f" * 40):
            code, out = self.run_tool("--base", base); self.assertEqual(code, 1, out); self.assertIn("ai/x.py", out)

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
        gate = wf[wf.index("\n  gate:\n"):]   # after the secret scan, before the records check
        self.assertLess(gate.index("- name: Secret scan"), gate.index("governed_paths.py"))
        self.assertLess(gate.index("governed_paths.py"), gate.index("- name: Records check"))


if __name__ == "__main__":
    unittest.main()
