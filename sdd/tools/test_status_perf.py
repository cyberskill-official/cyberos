"""status.py answers object existence through one `git cat-file --batch-check` per batch (exists/prefetch); each answer
must equal what `git cat-file -e <spec>` says, including missing, ambiguous and wrong-type specs."""
import ast, os, re, subprocess, tempfile, unittest
from pathlib import Path

SRC = Path(__file__).resolve().parent / "status.py"
NAMES = {"git", "_objects", "FOUND", "prefetch", "exists"}

def helpers(root):
    """The batch helpers of status.py, without running the module (it is a script)."""
    tree = ast.parse(SRC.read_text())
    keep = [n for n in tree.body if (isinstance(n, ast.FunctionDef) and n.name in NAMES)
            or (isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id in NAMES for t in n.targets))]
    ns = {"re": re, "subprocess": subprocess, "ROOT": root, "ENV": {**os.environ, "GIT_OPTIONAL_LOCKS": "0"}}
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

if __name__ == "__main__":
    unittest.main()
