#!/usr/bin/env python3
"""Repository configuration for the SDD tools (PLAN-RW-001 KIT-01; REC-AUDIT-002 F-13).

Every value that ties status.py and sdd_docs.py to one repository (paths, frozen baselines, enforcement cut-over
ids, generated-doc targets, package-id prefix, implementation directory) is read from `sdd/sdd.toml` under the
repository root (SDD_ROOT, or the repository containing this file). A key that the file does not set keeps the
default below, and the defaults are this repository's (CyberOS) values, so the tools behave identically with the
file absent or present with these values. A new repository gets its own file from sdd/tools/sdd_init.py.

  python3 sdd/tools/sdd_config.py                  print the effective configuration (defaults merged with the file)
  python3 sdd/tools/sdd_config.py get <section.key>  print one value (for shell scripts, e.g. precheck.sh)

Standard library only, Python 3.10+. The file is read with tomllib where it exists (3.11+); otherwise with the small
parser below, which reads exactly the TOML subset the kit's files use (comments, [table], [[array.of.tables]], bare
keys, basic strings, integers, booleans, arrays of strings or integers over one or more lines) and rejects anything
else with an error naming the line, rather than misparsing it. SDD_FORCE_TOML_FALLBACK=1 forces that parser (tests).
"""
import copy, json, os, re, sys
from pathlib import Path

ROOT = Path(os.environ["SDD_ROOT"]).resolve() if os.environ.get("SDD_ROOT") else Path(__file__).resolve().parents[2]
CONFIG_FILE = ROOT / "sdd/sdd.toml"

# Defaults = CyberOS values. Sections and keys are documented in docs/guide/kit.md.
DEFAULTS = {
    "project": {"name": "CyberOS", "owner": "Stephen Cheng"},
    "paths": {
        "decisions": "sdd/records/decisions.md",
        "progress": "sdd/records/progress.md",
        "standing": "sdd/records/standing.md",
        "tasks": "sdd/tasks/tasks.md",
        "spec": "sdd/specs/sdd-first-gui/spec.md",
    },
    # approved subject: immutable once a Gate 1 names it (drift is checked across these paths)
    "approved": {"paths": ["sdd/constitution.md", "sdd/specs", "sdd/plan/plan.md", "sdd/plan/architecture.md",
                          "sdd/plan/adr", "sdd/tasks"]},
    # living records and annexes: the first entry is the records directory
    "living": {"paths": ["sdd/records", "sdd/plan/ops", "sdd/plan/eval", "sdd/tools"]},
    # frozen accepted records: the subject between the markers must match the record's frontmatter
    # (accepted_subject_sha256 / accepted_subject_bytes) and, when set here, the pinned sha256 / bytes
    "custody": {"baselines": [
        {"version": "v0.1", "path": "docs/product/baseline.md", "tag": "baseline-v0.1-accepted",
         "marker_id": "BASELINE-SDD-001", "required": True,
         "sha256": "7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e", "bytes": 99880},
        {"version": "v0.2", "path": "docs/product/baseline-v0.2.md", "tag": "baseline-v0.2-accepted",
         "marker_id": "BASELINE-SDD-001", "required": False,
         "sha256": "2618e24b4ab7f2b22520f403989afb3c1e3523442968669826af587f264747ba", "bytes": 102176},
    ]},
    "implementation": {"dir": "app", "migrations": "app/supabase/migrations", "branch": "impl/first-wave"},
    "repository": {
        "default_branch_note": "legacy main — T-BOOT-06",   # appended to the default-branch warning; "" for none
        "legacy_tip": "8ea47c620bb1c3b124c732c3118faf2d38206454",   # secret scan covers legacy_tip..HEAD; "" = all
    },
    "ids": {"package_prefix": "SDD"},   # work-package ids: <prefix>-<KEY>[-<KEY>…]-nn, KEY = [A-Z][A-Z0-9]*
    "enforcement": {"from_prg": 178, "from_dec": 66,   # PLAN-RW-001 conventions hold from these rows on
                    "live_session_hours": 6, "long_row": 2500},
    # stored test reports (ADR-007 §8, T-EVID01-02): rows cite them as report-sha256:<digest>; status.py fails on a
    # cited digest that is not stored, on a custody mismatch, and on a completion of a task of these packages (rows
    # from from_prg on, or from the package's own row in package_from_prg) that cites no stored report
    "evidence": {"dir": "sdd/records/evidence", "manifest": "sdd/records/evidence/ci/MANIFEST.md",
                 "from_prg": 251, "packages": ["SDD-SEC-01", "SDD-EVID-01", "SDD-QUAL-01"], "package_from_prg": {},
                 "tasks": [], "tasks_from_prg": 1},   # single tasks outside the listed packages, enforced from tasks_from_prg
    # pull requests whose author is listed here pass `review-evidence` without an approval (C-37 v0.6, DEC-086);
    # every other author still needs an approval by someone else on the head commit. The default is deliberately empty
    # (fail closed, RV6-F3): only an explicit, valid list in sdd/sdd.toml exempts anyone
    "review": {"approval_optional_authors": []},
    "docs": {
        "targets": ["README.md", "AGENTS.md", "app/README.md"],
        "constitution_id": "CONST-SDD-001",
        "database_label": "Main Supabase project schema",   # "" omits the database line
        "database_note": "pushes only with Stephen's per-push authorization — see the standing register",
    },
}
class TomlSubsetError(ValueError):
    """The file uses TOML outside the subset the fallback parser reads."""


_BARE = re.compile(r"[A-Za-z0-9_-]+")
_INT = re.compile(r"[+-]?(?:0|[1-9][0-9]*)(?![0-9A-Za-z_.:+-])")
_WORD = re.compile(r"(true|false)(?![0-9A-Za-z_-])")
_ESC = {"b": "\b", "t": "\t", "n": "\n", "f": "\f", "r": "\r", '"': '"', "\\": "\\"}


class _Subset:
    """Recursive-descent reader for the subset; mirrors tomllib's results and its table-definition rules."""

    def __init__(self, text):
        self.t, self.i = text, 0
        self.explicit, self.aot = set(), set()   # ids of tables defined by a [header]; ids of [[header]] arrays

    def err(self, msg):
        raise TomlSubsetError(f"line {self.t.count(chr(10), 0, self.i) + 1}: {msg}")

    def peek(self, k=1): return self.t[self.i:self.i + k]

    def ws(self):
        while self.peek() in (" ", "\t") and self.peek(): self.i += 1

    def comment(self):
        if self.peek() == "#":
            j = self.t.find("\n", self.i); self.i = len(self.t) if j < 0 else j

    def newline(self):
        if self.peek(2) == "\r\n": self.i += 2; return True
        if self.peek() == "\n": self.i += 1; return True
        return False

    def eol(self):
        self.ws(); self.comment()
        if not self.newline() and self.i < len(self.t): self.err(f"expected the end of the line, found {self.peek()!r}")

    def blank(self):   # whitespace, comments and newlines (between statements and inside arrays)
        while True:
            self.ws(); self.comment()
            if not self.newline(): return

    def key(self):
        if self.peek() in ('"', "'"): self.err("quoted keys are outside the supported TOML subset")
        m = _BARE.match(self.t, self.i)
        if not m: self.err(f"expected a bare key, found {self.peek()!r}")
        self.i = m.end(); return m.group(0)

    def header(self, close):
        self.ws(); path = [self.key()]; self.ws()
        while self.peek() == ".":
            self.i += 1; self.ws(); path.append(self.key()); self.ws()
        if self.peek(len(close)) != close: self.err(f"expected {close!r} to close the table header")
        self.i += len(close); self.eol(); return path

    def descend(self, path):
        node = self.root
        for seg in path:
            nxt = node.setdefault(seg, {})
            if isinstance(nxt, list) and id(nxt) in self.aot: nxt = nxt[-1]
            elif not isinstance(nxt, dict): self.err(f"{'.'.join(path)}: {seg} is already a value, not a table")
            node = nxt
        return node

    def value(self):
        c = self.peek()
        if c == '"':
            if self.peek(3) == '"""': self.err("multi-line strings are outside the supported TOML subset")
            return self.string()
        if c == "[": return self.array()
        m = _WORD.match(self.t, self.i)
        if m: self.i = m.end(); return m.group(1) == "true"
        m = _INT.match(self.t, self.i)
        if m: self.i = m.end(); return int(m.group(0))
        self.err("unsupported value (the subset has \"basic strings\", decimal integers, true/false and arrays of strings or integers)")

    def string(self):
        self.i += 1; out = []
        while True:
            c = self.peek()
            if c in ("", "\n", "\r"): self.err("unterminated string")
            self.i += 1
            if c == '"': return "".join(out)
            if c == "\\":
                e = self.peek(); self.i += 1
                if e in _ESC: out.append(_ESC[e])
                elif e in ("u", "U"):
                    n = 4 if e == "u" else 8; h = self.peek(n)
                    if not re.fullmatch(r"[0-9A-Fa-f]{%d}" % n, h): self.err(f"bad \\{e} escape")
                    cp = int(h, 16)
                    if cp > 0x10FFFF or 0xD800 <= cp <= 0xDFFF: self.err(f"\\{e}{h} is not a Unicode scalar value")
                    out.append(chr(cp)); self.i += n
                else: self.err(f"invalid escape \\{e}")
            elif (ord(c) < 0x20 and c != "\t") or c == "\x7f": self.err("control character in a string")
            else: out.append(c)

    def array(self):
        self.i += 1; items = []
        while True:
            self.blank()
            if self.peek() == "]": self.i += 1; return items
            v = self.value()
            if type(v) not in (str, int): self.err("arrays may hold only strings or integers in the supported TOML subset")
            items.append(v); self.blank()
            if self.peek() == ",": self.i += 1
            elif self.peek() == "]": self.i += 1; return items
            else: self.err(f"expected ',' or ']' in an array, found {self.peek()!r}")

    def parse(self):
        self.root = cur = {}
        while True:
            self.blank()
            if self.i >= len(self.t): return self.root
            if self.peek(2) == "[[":
                self.i += 2; path = self.header("]]")
                parent = self.descend(path[:-1]); arr = parent.get(path[-1])
                if arr is None: arr = parent[path[-1]] = []; self.aot.add(id(arr))
                elif not (isinstance(arr, list) and id(arr) in self.aot): self.err(f"[[{'.'.join(path)}]]: already defined as a value or table")
                cur = {}; arr.append(cur); self.explicit.add(id(cur))
            elif self.peek() == "[":
                self.i += 1; path = self.header("]")
                parent = self.descend(path[:-1]); node = parent.get(path[-1])
                if node is None: node = parent[path[-1]] = {}
                elif not isinstance(node, dict) or id(node) in self.explicit: self.err(f"[{'.'.join(path)}] is defined twice or is already a value")
                self.explicit.add(id(node)); cur = node
            else:
                k = self.key(); self.ws()
                if self.peek() == ".": self.err("dotted keys are outside the supported TOML subset")
                if self.peek() != "=": self.err(f"expected '=' after the key {k!r}")
                self.i += 1; self.ws()
                if k in cur: self.err(f"duplicate key {k!r}")
                cur[k] = self.value(); self.eol()


def loads_subset(text):
    """Parse the kit's TOML subset (see the module docstring); raises TomlSubsetError outside it."""
    return _Subset(text).parse()


def _toml_reader():
    """(loads, name): tomllib when importable and not overridden, else the subset parser."""
    if os.environ.get("SDD_FORCE_TOML_FALLBACK") != "1":
        try:
            import tomllib
            return tomllib.loads, "tomllib"
        except ImportError:
            pass
    return loads_subset, "subset"


TOML_PARSER = _toml_reader()[1]
BASELINE_KEYS = {"version": str, "path": str, "tag": str, "marker_id": str, "required": bool, "sha256": str, "bytes": int}


def load(path=CONFIG_FILE):
    """(config, problems): defaults merged key by key with the file; unknown or mistyped keys are problems."""
    cfg, problems = copy.deepcopy(DEFAULTS), []
    if not path.exists(): return cfg, problems
    loads, _ = _toml_reader()
    try:
        data = loads(path.read_text(encoding="utf-8"))
    except TomlSubsetError as e:
        return cfg, [f"{path.name}: outside the TOML subset read without tomllib ({e}) — defaults used"]
    except Exception as e:
        return cfg, [f"{path.name}: not valid TOML ({e}) — defaults used"]
    for sec, vals in data.items():
        if sec not in DEFAULTS or not isinstance(vals, dict):
            problems.append(f"{path.name}: unknown section [{sec}]"); continue
        for k, v in vals.items():
            if k not in DEFAULTS[sec]:
                problems.append(f"{path.name}: unknown key {sec}.{k}"); continue
            want = DEFAULTS[sec][k]
            if sec == "custody" and k == "baselines":
                ok = isinstance(v, list) and all(isinstance(b, dict) for b in v)
                for b in v if ok else []:
                    for bk, bv in b.items():
                        if bk not in BASELINE_KEYS: problems.append(f"{path.name}: unknown baseline key {bk}"); ok = False
                        elif not isinstance(bv, BASELINE_KEYS[bk]): problems.append(f"{path.name}: baseline {bk} must be {BASELINE_KEYS[bk].__name__}"); ok = False
                    for need in ("version", "path"):
                        if need not in b: problems.append(f"{path.name}: a baseline lacks `{need}`"); ok = False
                if not ok:
                    problems.append(f"{path.name}: custody.baselines must be an array of tables"); continue
                v = [{"tag": "", "marker_id": "", "required": False, **b} for b in v]
            elif type(v) is not type(want) or (isinstance(v, list) and not all(isinstance(x, str) for x in v)):
                problems.append(f"{path.name}: {sec}.{k} must be {type(want).__name__}"); continue
            elif sec == "evidence" and k == "package_from_prg" and not all(type(x) is int and x > 0 for x in v.values()):
                problems.append(f"{path.name}: evidence.package_from_prg values must be positive row numbers"); continue
            elif sec == "evidence" and k in ("from_prg", "tasks_from_prg") and v <= 0:
                problems.append(f"{path.name}: evidence.{k} must be a positive row number"); continue
            cfg[sec][k] = v
    if not re.fullmatch(r"[A-Z][A-Z0-9]*", cfg["ids"]["package_prefix"]):
        problems.append(f"{path.name}: ids.package_prefix must match [A-Z][A-Z0-9]*"); cfg["ids"]["package_prefix"] = DEFAULTS["ids"]["package_prefix"]
    return cfg, problems


CONFIG, PROBLEMS = load()


def package_re(prefix=None):
    """Work-package id pattern; group 1 = the key segments, group 2 = the number. Keys may contain digits after
    their first letter (SDD-GATE2-01), so no segment can be mistaken for the number."""
    p = re.escape(prefix or CONFIG["ids"]["package_prefix"])
    return p + r"-([A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)*)-(\d+)"


def package_ids(text, prefix=None):
    return [m.group(0) for m in re.finditer(package_re(prefix), text)]


if __name__ == "__main__":
    for p in PROBLEMS: print("config problem:", p, file=sys.stderr)
    if len(sys.argv) == 3 and sys.argv[1] == "get":
        sec, _, key = sys.argv[2].partition(".")
        v = CONFIG.get(sec, {}).get(key)
        if v is None: sys.exit(f"no such key: {sys.argv[2]}")
        print(v if isinstance(v, str) else json.dumps(v))
    else: print(json.dumps(CONFIG, indent=2, ensure_ascii=False))
    sys.exit(1 if PROBLEMS else 0)
