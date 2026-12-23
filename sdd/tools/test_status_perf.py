"""status.py answers object existence through one `git cat-file --batch-check` per batch (exists/prefetch); each answer
must equal what `git cat-file -e <spec>` says, including missing, ambiguous and wrong-type specs."""
import ast, hashlib, os, re, subprocess, sys, tempfile, unittest
from pathlib import Path

SRC = Path(__file__).resolve().parent / "status.py"
sys.path.insert(0, str(SRC.parent))
import sdd_config
NAMES = {"git", "_objects", "_oids", "_fallback", "FOUND", "prefetch", "exists", "_holds", "_graph", "_ancestors", "ancestors", "holds"}

def helpers(root):
    """The batch helpers of status.py, without running the module (it is a script)."""
    tree = ast.parse(SRC.read_text())
    keep = [n for n in tree.body if (isinstance(n, ast.FunctionDef) and n.name in NAMES)
            or (isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id in NAMES for x in n.targets for t in ast.walk(x)))]
    ns = {"re": re, "subprocess": subprocess, "ROOT": root, "ENV": sdd_config.git_env(), "sdd_config": sdd_config}
    exec(compile(ast.Module(body=keep, type_ignores=[]), str(SRC), "exec"), ns)
    return ns

class BatchExists(unittest.TestCase):
    def test_batch_matches_cat_file_e(self):
        with tempfile.TemporaryDirectory() as d:
            run = lambda *a, **k: subprocess.run(["git", *a], cwd=d, capture_output=True, check=True, **k).stdout.decode().strip()
            run("init", "-q")
            (Path(d) / "a.txt").write_text("a\n")
            run("add", "a.txt"); run("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "c")
            head = run("rev-parse", "HEAD")
            # enough blobs that two share a 4-hex prefix: an ambiguous short id
            for n in range(600): (Path(d) / f"b{n}").write_text(f"{n}\n")
            oids = run("hash-object", "-w", "--stdin-paths", input="".join(f"{d}/b{n}\n" for n in range(600)).encode()).split()
            prefixes = [o[:4] for o in oids]
            amb = next(p for p in prefixes if prefixes.count(p) > 1)
            specs = [f"{head}^{{commit}}", f"{head[:7]}^{{commit}}", f"{amb}^{{commit}}", amb, f"{'0' * 40}^{{commit}}",
                     f"{oids[0]}^{{commit}}", f"{head}:a.txt", f"{head}:nope.txt", f"{'0' * 40}:a.txt"]
            ns = helpers(Path(d))
            ns["prefetch"](specs)
            self.assertEqual(set(specs), set(ns["_objects"]))   # one batch answered every spec
            for s in specs:
                want = subprocess.run(["git", "cat-file", "-e", s], cwd=d, capture_output=True).returncode == 0
                self.assertEqual(ns["exists"](s), want, s)
            self.assertFalse(ns["exists"](amb))   # ambiguous is not found, as with -e
            for s in (f"{head}^{{commit}}\r", f"{head}:a.txt\r", f"{head}\n"):   # a line break the batch protocol cannot carry (#318 review N1)
                want = subprocess.run(["git", "cat-file", "-e", s], cwd=d, capture_output=True).returncode == 0
                self.assertEqual(ns["exists"](s), want, repr(s))

    def test_holds_matches_merge_base_is_ancestor(self):
        with tempfile.TemporaryDirectory() as d:
            run = lambda *a: subprocess.run(["git", *a], cwd=d, capture_output=True, check=True).stdout.decode().strip()
            git = ["-c", "user.name=t", "-c", "user.email=t@t"]
            run("init", "-q", "-b", "main")
            for n in range(3): (Path(d) / "f").write_text(f"{n}\n"); run("add", "f"); run(*git, "commit", "-qm", f"m{n}")
            m = run("rev-list", "main").split()   # m[0] newest
            run("checkout", "-qb", "side", m[1]); (Path(d) / "g").write_text("g\n"); run("add", "g"); run(*git, "commit", "-qm", "s")
            side = run("rev-parse", "HEAD")
            run("checkout", "-q", "main"); run(*git, "merge", "-q", "--no-edit", "side"); merge = run("rev-parse", "HEAD")
            run("checkout", "-qb", "gone"); (Path(d) / "h").write_text("h\n"); run("add", "h"); run(*git, "commit", "-qm", "u")
            gone = run("rev-parse", "HEAD"); run("checkout", "-q", "main"); run("branch", "-qD", "gone")   # an object no ref reaches
            blob = run("rev-parse", "HEAD:f")
            # a blob sharing a commit's 4-hex prefix: merge-base refuses that short id as ambiguous (review 3 L1).
            # git names objects by SHA-1, so predicting a blob's id needs it; no security use. No task removes it: it stays
            # while git object ids are SHA-1 (the repository's object format). usedforsecurity=False says so; the gate's
            # Semgrep step ignores suppression comments (--disable-nosem, T-MERGE01-06)
            sha1 = lambda data: hashlib.new("sha1", data, usedforsecurity=False)
            n = next(n for n in range(1 << 22) if sha1(b"blob %d\0%d\n" % (len(b"%d\n" % n), n)).hexdigest()[:4] == side[:4])
            subprocess.run(["git", "hash-object", "-w", "--stdin"], cwd=d, input=b"%d\n" % n, check=True, capture_output=True)
            commits = ["HEAD", merge, *m, side, side[:7], side[:4], gone, blob, "0" * 40, "nope"]
            ns = helpers(Path(d))
            for r in commits:
                for b in commits:
                    want = subprocess.run(["git", "merge-base", "--is-ancestor", b, r], cwd=d, capture_output=True).returncode == 0
                    self.assertEqual(ns["holds"](r, b), want, (r, b))

if __name__ == "__main__":
    unittest.main()
