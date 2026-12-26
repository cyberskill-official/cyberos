#!/usr/bin/env python3
"""Repository configuration for the SDD tools (PLAN-RW-001 KIT-01; REC-AUDIT-002 F-13).

Every value that ties status.py and sdd_docs.py to one repository (paths, frozen baselines, enforcement cut-over
ids, generated-doc targets, roles, approvers, implementation directories, package-id prefix) is read from `sdd/sdd.toml` under the
repository root (SDD_ROOT, or the repository containing this file). The tools carry no project's values: only the
SDD method's own layout and tuning have defaults (KIT_DEFAULTS); every project value (REQUIRED) must be set in the
file, and a missing one is a configuration problem that fails `status.py --check` — the tools then run on the strict
placeholder shown in REQUIRED, never on another project's value. `sdd_init.py` asks for the project values when it
initializes or adopts a repository, fills the ones an existing file lacks (`configure`) and verifies them (`verify`).

  python3 <tools>/sdd_config.py                    print the effective configuration (kit defaults merged with the file)
  python3 <tools>/sdd_config.py get <section.key>  print one value (for shell scripts, e.g. precheck.sh)
  python3 <tools>/sdd_config.py branches           print the names of the working branch, one for each line
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository: TOOLS_REL)

Standard library only, Python 3.10+. The file is read with tomllib where it exists (3.11+); otherwise with the small
parser below, which reads exactly the TOML subset the kit's files use (comments, [table], [[array.of.tables]], bare
keys, basic strings, integers, booleans, arrays of strings or integers over one or more lines) and rejects anything
else with an error naming the line, rather than misparsing it. SDD_FORCE_TOML_FALLBACK=1 forces that parser (tests).
"""
import copy, json, os, re, subprocess, sys
from pathlib import Path, PurePosixPath

_HERE = Path(__file__).resolve()
# an installed kit runs from <project>/.sdd/kit/sdd/tools/ (sdd/kit.py install): the project is four levels up, not two
_INSTALLED = _HERE.parents[2].name == "kit" and _HERE.parents[3].name == ".sdd"
ROOT = Path(os.environ["SDD_ROOT"]).resolve() if os.environ.get("SDD_ROOT") else _HERE.parents[4 if _INSTALLED else 2]
# where the tools live, relative to the project root, for every command a message or a generated block names: the
# installed kit in a project (running from it, or pinning one under [kit], set below once the file is read), the
# vendored copy in the kit's own repository and in a vendored scaffold
TOOLS_REL = ".sdd/kit/sdd/tools" if _INSTALLED else "sdd/tools"
CONFIG_FILE = ROOT / "sdd/sdd.toml"

# Kit defaults: the SDD method's own layout and tuning, the same in every repository that uses the kit. Not any
# project's values; a repository may still set them. Sections and keys are documented in docs/guide/kit.md.
KIT_DEFAULTS = {
    "paths": {
        "decisions": "sdd/records/decisions.md",
        "progress": "sdd/records/progress.md",
        "standing": "sdd/records/standing.md",
        "tasks": "sdd/tasks/tasks.md",
    },
    # approved subject: immutable once a Gate 1 names it (drift is checked across these paths)
    "approved": {"paths": ["sdd/constitution.md", "sdd/specs", "sdd/plan/plan.md", "sdd/plan/architecture.md",
                          "sdd/plan/adr", "sdd/tasks"]},
    # living records and annexes: the first entry is the records directory
    "living": {"paths": ["sdd/records", "sdd/plan/ops", "sdd/plan/eval", "sdd/tools"]},
    # main_push_from_prg: rows carrying main-schema:<migration> from this row on must name the authorization, each
    # file's SHA-256 and the configuration digest (LSN-010); a project starts at 1
    "enforcement": {"live_session_hours": 6, "long_row": 2500, "main_push_from_prg": 1, "quoted_time_from_prg": 1, "quoted_time_from_dec": 1,
                    # staging_report_from_prg: from this row on, a staging-check row cites its report as a stored
                    # report-sha256:<digest> (REC-AUDIT-004 F-077; LSN-013)
                    "staging_report_from_prg": 1,
                    # checks_from_prg: from this row on, a task reported complete leaves no completion field empty
                    # and names checks:<suite: files/tests passed> on its row or binding row (REC-AUDIT-004 F-075)
                    "checks_from_prg": 1,
                    # standing_open_from: once the standing register's last change-log row is dated on or after this
                    # day (YYYY-MM-DD), the register may not call an item open that the ledger resolved; before it,
                    # a warning; "" = always enforced (REC-AUDIT-004 F-016)
                    "standing_open_from": "",
                    # files_at_commit_from_prg: from this row on, each files: path of a completion must be in the
                    # commit its binding row names (commit:<sha> for:<T-ID>), or changed by it; before it, a path
                    # passes when it existed in any commit (REC-AUDIT-002 F-04, REC-AUDIT-004 F-013)
                    "files_at_commit_from_prg": 1,
                    # records diet (DEC-155), 0 = off, so a project without these keys is checked as before:
                    # session_row_from_prg: from this row on a session is one row written at its end (`session:end -
                    # <kind> session, started YYYY-MM-DD HH:MM +ZZ…`) and a session:start row fails; row_chars_from_prg:
                    # from this row on a progress row longer than row_chars_warn characters warns, than row_chars_fail fails
                    "session_row_from_prg": 0, "row_chars_from_prg": 0, "row_chars_warn": 400, "row_chars_fail": 800,
                    # readback_from_prg (DEC-191, LSN-023), 0 = off: from this row on, a resolves: of an item marked
                    # readback:<id> names its source with readback-source:screenshot|api|cli
                    "readback_from_prg": 0,
                    # god_risks_from_dec (constitution v0.11 C-32, REQ-GOD-12, AC-87; T-GOD02-07), 0 = off: from this
                    # decision row on, a row with override: tokens states the risks and is never edited
                    "god_risks_from_dec": 0,
                    # shortcut_paths, [] = off: the git pathspecs in which status.py lists the shortcut marks, and
                    # fails a mark that has no upgrade condition
                    "shortcut_paths": []},
    # governed: the paths SDD governs besides [implementation] dir (directories, or files at the root); a change that
    # adds or modifies a file anywhere else fails governed_paths.py (REC-AUDIT-004 F-002, F-064; DEC-116)
    "repository": {"governed": ["sdd", ".sdd", "docs", ".github", "AGENTS.md", "CLAUDE.md", "CODEOWNERS", "README.md", ".gitignore"]},
    # holders of a role before the current one: [[roles.former]] tables (role, name, until = the time of the last row
    # they held it at, "YYYY-MM-DD HH:MM +hh"); their gate verdicts and overrides up to then stay valid (M1, PR #271)
    # agents: names an agent may sign a records row with; on a main-push row every name is a person of [roles] or one
    # of these, never prose ("Retracted by …", review 6078274992 L1-R)
    # agent_account: the GitHub login agent sessions work under (constitution v0.11 C-37; T-GOD02-07), "" for none; a set
    # one must be listed in review.approval_optional_authors
    "roles": {"former": [], "agents": ["Claude", "Codex", "Cursor"], "agent_account": ""},
    # stored test reports (ADR-007 §8, T-EVID01-02): per-package start rows and single tasks are optional refinements
    "evidence": {"dir": "sdd/records/evidence", "package_from_prg": {}, "tasks": [], "tasks_from_prg": 1},
    # the installed kit release (sdd/kit.py install fetches it into .sdd/kit/): registry package, version (the OCI tag),
    # SHA-256 of the release archive and the release signer's OpenSSH public key; all "" in the kit's own repository,
    # which runs the tools from source. Set together or not at all (DEC-105, DEC-107, DEC-108). off: beside the pin and
    # never one of its keys; only `off = true` is accepted, a missing key is on; read it with kit_off() (REQ-KITOFF-01)
    "kit": {"package": "", "version": "", "sha256": "", "signer": "", "off": False},
    # branch_aliases: the other names of the working branch (implementation.branch). During the rename (DEC-453), the
    # tools accept each name as the working branch. [] is no other name. Read the names only with working_branches()
    "implementation": {"branch_aliases": []},
}

# Project values: every repository sets these in sdd/sdd.toml (sdd_init.py asks for them). A missing key is a
# configuration problem; the value shown is only the strict placeholder the tools run on meanwhile (an empty list of
# exempt authors exempts nobody, enforcement from row 1 holds every row to the conventions).
REQUIRED = {
    "project": {"name": "", "owner": ""},
    "paths": {"spec": ""},   # specification whose "Still open:" paragraph is shown with the open items
    # frozen accepted records: the subject between the markers must match the record's frontmatter
    # (accepted_subject_sha256 / accepted_subject_bytes) and, when set here, the pinned sha256 / bytes; [] for none
    "custody": {"baselines": []},
    # schema_snapshot: the schema dump release_notes.py compares between releases; "" for none
    "implementation": {"dir": "", "migrations": "", "branch": "", "schema_snapshot": ""},
    "ids": {"package_prefix": ""},   # work-package ids: <prefix>-<KEY>[-<KEY>…]-nn, KEY = [A-Z][A-Z0-9]* (the kit's own: SDD)
    "repository": {
        "default_branch_note": "",   # appended to the default-branch warning; "" for none
        "legacy_tip": "",            # secret scan covers legacy_tip..HEAD; "" = all history
    },
    "enforcement": {"from_prg": 1, "from_dec": 1},   # the ledger conventions hold from these rows on
    # stored test reports (ADR-007 §8, T-EVID01-02): rows cite them as report-sha256:<digest>; status.py fails on a
    # cited digest that is not stored, on a custody mismatch, and on a completion of a task of these packages (rows
    # from from_prg on, or from the package's own row in package_from_prg) that cites no stored report
    "evidence": {"manifest": "", "from_prg": 1, "packages": []},
    # people: the designated approver signs the gate verdicts; the evidence reviewer is the second person at the gates
    # (C-11); god lists the holders of the GOD role (D-026), [] when nobody holds it — override: rows must be theirs
    "roles": {"approver": "", "evidence_reviewer": "", "god": []},
    # GitHub logins. approval_optional_authors: pull requests by these pass `review-evidence` without an approval
    # (C-37 v0.6, DEC-086). approvers: only these count as approvers; [] = any non-author (DEC-099). Both are read from
    # the base branch by review_evidence.py and fail closed: with a configuration problem nobody is exempt
    "review": {"approval_optional_authors": [], "approvers": []},
    "docs": {
        "targets": [],          # files carrying the generated status block
        "constitution_id": "",
        "database_label": "",   # "" omits the database line
        "database_note": "",
    },
}


def _merge(a, b):
    out = copy.deepcopy(a)
    for sec, vals in b.items(): out.setdefault(sec, {}).update(copy.deepcopy(vals))
    return out


DEFAULTS = _merge(KIT_DEFAULTS, REQUIRED)   # every known key with its type; project values only as placeholders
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


# Without tomllib nothing checks the characters TOML refuses, and the subset parser must see TOML's lines and no other:
# it refuses a control character other than tab and a "\r\n" line end (a NUL, a DEL, a lone "\r"), a byte order mark,
# and the line separators U+0085, U+2028 and U+2029, anywhere in the file, as kit.py's _fallback_refusals does
# (test_kit.py holds the two sets equal). With tomllib, tomllib judges the characters.
FALLBACK_REFUSED = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\x85\u2028\u2029\ufeff]|\r(?!\n)")


def loads_subset(text):
    """Parse the kit's TOML subset (see the module docstring); raises TomlSubsetError outside it."""
    odd = sorted({m.group(0) for m in FALLBACK_REFUSED.finditer(text)})
    if odd:
        raise TomlSubsetError(f"a {', '.join(f'U+{ord(c):04X}' for c in odd)} character (outside a \"\\r\\n\" line end) is "
                              "outside the supported TOML subset")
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


def loads(text):
    """The TOML text `text` as a dict, read as load() reads the file (tomllib, else the subset parser). It raises when
    the text is not TOML. It adds no defaults."""
    return _toml_reader()[0](text)
BASELINE_KEYS = {"version": str, "path": str, "tag": str, "marker_id": str, "required": bool, "sha256": str, "bytes": int}


def load(path=CONFIG_FILE):
    """(config, problems): defaults merged key by key with the file; unknown or mistyped keys are problems."""
    cfg, problems = copy.deepcopy(DEFAULTS), []
    # placeholder until the file sets a valid prefix, so ids still parse, also when the file is missing or unreadable
    cfg["ids"]["package_prefix"] = "SDD"
    if not path.exists():
        return cfg, [f"{path.name} not found — every project value is missing; create it with python3 {TOOLS_REL}/sdd_init.py (init, adopt or configure)"]
    loads, _ = _toml_reader()
    try:
        text = path.read_bytes().decode("utf-8")   # no newline translation: a lone "\r" stays one, as tomllib sees it
        data = loads(text)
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
            elif sec == "roles" and k == "former":
                ok = isinstance(v, list) and all(isinstance(b, dict) for b in v)
                for b in v if ok else []:
                    if set(b) != {"role", "name", "until"} or not all(isinstance(x, str) for x in b.values()):
                        hint = " (the [roles] keys were probably written below a [[roles.former]] header; put the tables after them)" if set(b) & {"approver", "evidence_reviewer", "god"} else ""
                        problems.append(f"{path.name}: a [[roles.former]] table needs exactly role, name and until, all strings{hint}"); ok = False
                if not ok:
                    problems.append(f"{path.name}: roles.former must be an array of tables"); continue
            elif type(v) is not type(want) or (isinstance(v, list) and not all(isinstance(x, str) for x in v)):
                problems.append(f"{path.name}: {sec}.{k} must be " + ("a list of strings" if isinstance(want, list) else type(want).__name__)); continue
            elif sec == "evidence" and k == "package_from_prg" and not all(type(x) is int and x > 0 for x in v.values()):
                problems.append(f"{path.name}: evidence.package_from_prg values must be positive row numbers"); continue
            elif sec == "evidence" and k in ("from_prg", "tasks_from_prg") and v <= 0:
                problems.append(f"{path.name}: evidence.{k} must be a positive row number"); continue
            cfg[sec][k] = v
    for sec, keys in REQUIRED.items():
        given = data.get(sec) if isinstance(data.get(sec), dict) else {}
        for k in keys:
            if k not in given: problems.append(f"{path.name}: missing {sec}.{k} — a project value with no default; set it (python3 {TOOLS_REL}/sdd_init.py configure)")
    off_problems = _kit_off_problems(data, path, text)
    if off_problems: cfg["kit"]["off"] = False   # a refused setting was never set: the kit stays on
    problems += off_problems
    if not re.fullmatch(r"[A-Z][A-Z0-9]*", cfg["ids"]["package_prefix"]):
        if "package_prefix" in (data.get("ids") or {}): problems.append(f"{path.name}: ids.package_prefix must match [A-Z][A-Z0-9]*")
        cfg["ids"]["package_prefix"] = "SDD"   # placeholder so ids still parse; the problem above (or the missing key) fails the check
    return cfg, problems


# GitHub login: letters, digits, single inner hyphens, at most 39 characters; a bot account ends in [bot]
LOGIN = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}(?:\[bot\])?")


def repo_path(entry):
    """True when `entry` names one path inside the repository that git and every filesystem the gate meets read
    alike: relative (no leading "/"), parts split on "/" only (a trailing "/" is allowed), none of them empty, "." or
    "..", ".git" in any case, or ending in "." or " " (Windows drops those); no backslash, control character or byte
    that is not UTF-8 (read as a surrogate). The one rule for [repository] governed, implementation.dir and every
    path governed_paths.py judges (review 6130228167)."""
    if not isinstance(entry, str) or not entry or entry.startswith("/") or "\\" in entry: return False
    if any(ord(ch) < 32 or ord(ch) == 127 or 0xDC80 <= ord(ch) <= 0xDCFF for ch in entry): return False
    parts = entry.rstrip("/").split("/")
    return all(x and x not in (".", "..") and x.casefold() != ".git" and not x.endswith((".", " ")) for x in parts)


# How a tool of the gate calls git and reads its output. The tool decides from that output, so a setting of a user, of a
# checkout or of a committed .gitmodules file must not hide a line of it, and no byte of it may be lost.
# Four tools call git themselves. They print no diff:
# - kit.py is one standard-library file that is committed alone into a project, so it cannot import this module.
# - install_contract.py lists the names of the files in a work tree. It does not read their content from git.
# - kit_release.py reads the files of one commit as bytes, with --no-replace-objects.
# - status.py calls `cat-file --batch`, `grep` (the shortcut marks) and its replay commands itself, with git_env().
# GIT_CONFIG makes a log list the change of the first commit too.
# - GIT_DIFF holds the options of each command that prints a diff. A change of a submodule is always listed. No external
#   program, no text conversion and no color changes the text. A hunk joins no other hunk, and each path counts from the
#   top of the repository. The two names in the header of a file start with a/ and b/.
# - GIT_ENV_OFF holds the variables that change a diff or the meaning of a path. They are not given to git.
# A caller's GIT_DIR, GIT_WORK_TREE and GIT_INDEX_FILE are given to git, and GIT_DIR has priority over `root`. The caller is
# responsible for them.
GIT_CONFIG = ("-c", "log.showRoot=true")
GIT_DIFF = ("--ignore-submodules=none", "--submodule=short", "--no-ext-diff", "--no-textconv", "--no-color", "--no-relative",
            "--inter-hunk-context=0", "--src-prefix=a/", "--dst-prefix=b/")
GIT_OPTIONS = {**dict.fromkeys(("diff", "diff-tree", "diff-index", "diff-files"), GIT_DIFF),
               **dict.fromkeys(("log", "show"), (*GIT_DIFF, "--no-show-signature")), "status": ("--ignore-submodules=none",)}
GIT_ENV_OFF = ("GIT_DIFF_OPTS", "GIT_EXTERNAL_DIFF", "GIT_LITERAL_PATHSPECS", "GIT_GLOB_PATHSPECS", "GIT_NOGLOB_PATHSPECS",
               "GIT_ICASE_PATHSPECS")


def git_env():
    """The environment of a git command: without GIT_ENV_OFF, with no optional lock (a check never writes the index) and
    with no replacement object (a refs/replace entry never swaps in other content)."""
    return {**{k: v for k, v in os.environ.items() if k not in GIT_ENV_OFF}, "GIT_OPTIONAL_LOCKS": "0", "GIT_NO_REPLACE_OBJECTS": "1"}


def run_git(root, *args, timeout=None, input=None):
    """The result of `git <args>` in `root`, with stdout and stderr as bytes. The options of GIT_OPTIONS come directly
    after the subcommand, so an option of the caller is read after them."""
    return subprocess.run(["git", "-C", str(root), *GIT_CONFIG, *args[:1], *GIT_OPTIONS.get(args[0], ()), *args[1:]], capture_output=True,
                          env=git_env(), timeout=timeout, input=input)


def git_text(data, errors="surrogateescape"):
    """The text of git's bytes. No line end is changed: subprocess's own text mode changes a "\r" to a "\n", and then a
    part of a line looks like a line of its own. A byte that is not UTF-8 comes back as a surrogate, which repo_path
    refuses, so a name is never read as a different name. A caller that only prints the text can give errors="replace"."""
    return data.decode("utf-8", errors)


def git_lines(text):
    """The lines of git's output, a patch or a migration. Only "\n" ends a line, as in git. str.splitlines() also breaks
    at "\r", U+2028 and other characters, so it must not read such a text."""
    lines = (text or "").split("\n")
    return lines[:-1] if not lines[-1] else lines


def no_write_tree(returncode, stderr):
    """True when `git merge-tree --write-tree` failed because git is older than 2.38. That git reads --write-tree as a
    revision and exits 128. Only the last line of the text `stderr` that is not empty decides: git exits on that line. So a
    warning before it changes nothing, and a different failure after it is not read as an old git (kitoff-r12-l1)."""
    lines = [l.strip() for l in (stderr or "").split("\n") if l.strip()]
    return returncode == 128 and lines[-1:] == ["fatal: unknown rev --write-tree"]


def branch_name(name):
    """True when `name` is a branch name that the tools accept for the working branch."""
    return (isinstance(name, str) and bool(re.fullmatch(r"[A-Za-z0-9._/-]+", name)) and ".." not in name
            and not name.startswith(("-", "/")) and not name.endswith(("/", ".lock")))


def working_branches(impl):
    """The names of the working branch, from an [implementation] table. implementation.branch is first. Each name of
    implementation.branch_aliases follows it. The function leaves out a name that is empty, that is not a string or that
    is a repeat. The list is empty when implementation.branch is empty. Only this function reads the two keys together
    (DEC-453, step 2). kit.py stands alone, so it has its own reader, kit.working_names(); test_kit.py holds the two to
    the same answers."""
    branch = impl.get("branch", "") if isinstance(impl, dict) else ""
    if not isinstance(branch, str) or not branch: return []
    aliases = impl.get("branch_aliases", [])
    names = [branch]
    for a in aliases if isinstance(aliases, list) else []:
        if isinstance(a, str) and a and a not in names: names.append(a)
    return names


def names_constitution(path):
    """True when the file name of `path` is constitution.md, in any case. This name marks the constitution of a project
    (ADR-019 point 2, revision v0.45). The approval inbox checks the same name (raise_request), so a change to the
    constitution goes to the organization owner. The comparison uses Unicode case folding: a disk that folds case opens
    the constitution also for a name with the long s, U+017F (revision v0.47)."""
    return path.rsplit("/", 1)[-1].casefold() == "constitution.md"


def check_values(cfg, missing=()):
    """(problems, notes) about the project values themselves: empty names, malformed GitHub logins and ids, and the
    approval rules that could never be met. `missing` lists "section.key" already reported missing by load()."""
    problems, notes = [], []
    def given(key): return key not in missing
    for key in ("project.name", "project.owner", "roles.approver", "roles.evidence_reviewer", "implementation.branch",
                "docs.constitution_id"):
        sec, k = key.split(".")
        if given(key) and not str(cfg[sec][k]).strip(): problems.append(f"{key} is empty — name it")
    r, rv = cfg["roles"], cfg["review"]
    if r["approver"].strip() and r["approver"].strip().casefold() == r["evidence_reviewer"].strip().casefold():
        notes.append(f"roles.approver and roles.evidence_reviewer are the same person ({r['approver']}): the gates have no second reviewer")   # C-11
    god = [g.strip() for g in r["god"]]
    if any(not g for g in god): problems.append("roles.god holds an empty name")
    if len({g.casefold() for g in god}) != len(god): problems.append("roles.god names someone twice")
    if given("roles.god") and not god: notes.append("roles.god is empty: nobody holds the GOD role, so no override: row is valid")
    for key in ("approval_optional_authors", "approvers"):
        logins = rv[key]
        for x in logins:
            if not LOGIN.fullmatch(x): problems.append(f"review.{key}: {x!r} is not a GitHub login")
        if len({x.casefold() for x in logins}) != len(logins): problems.append(f"review.{key} names a login twice")
    for x in rv["approval_optional_authors"]:   # audit4-F131: the kit-update pull request's author is a bot
        if x.casefold().endswith("[bot]"):
            problems.append(f"review.approval_optional_authors: {x}: a bot cannot be exempt from approval — the kit-update "
                            "pull request (author github-actions[bot]) would merge a new sdd/kit.py with nobody approving it")
    approvers = {x.casefold() for x in rv["approvers"]}
    exempt = {x.casefold() for x in rv["approval_optional_authors"]}
    agent = r.get("agent_account", "")   # C-37 v0.11 (DEC-342 answer 3 A; AC-87): empty, or a login exempt from approval
    if agent and not LOGIN.fullmatch(agent): problems.append(f"roles.agent_account: {agent!r} is not a GitHub login")
    elif agent and agent.casefold() not in exempt:
        problems.append(f"roles.agent_account: {agent} is not in review.approval_optional_authors — list it there (C-37 v0.11) or leave agent_account empty")
    # The agent account approves nothing, also when it is a holder. For another holder this is a rule only (Q28 A, Q29 A,
    # DEC-503).
    if agent and agent.casefold() in approvers:
        problems.append(f"roles.agent_account: {agent} is in review.approvers — an agent session's account never approves, "
                        "also when it is a holder of roles.god (C-37 v0.11; Q29 A, DEC-503); remove it there")
    if agent and not approvers:   # any non-author's approval would count, the agent's own included (review round 3, L-4)
        problems.append(f"roles.agent_account: {agent} is set but review.approvers is empty, so an approval by any account other than"
                        " the author counts, the agent's included (C-37 v0.11); list the approvers")
    if not approvers:
        if given("review.approvers"): notes.append("review.approvers is empty: an approval by any non-author counts (list the approvers to restrict it)")
    else:
        for x in rv["approval_optional_authors"]:
            if x.casefold() not in approvers: notes.append(f"review.approval_optional_authors: {x} is exempt from approval but is not in review.approvers (cannot approve others)")
        for x in rv["approvers"]:
            if x.casefold() not in exempt and not approvers - {x.casefold()}:
                problems.append(f"review.approvers: {x}'s own pull requests can never be approved — no other approver, and {x} is not exempt")
    for f in r.get("former", []):
        if f.get("role") not in ("approver", "evidence_reviewer", "god"): problems.append(f"roles.former: role {f.get('role')!r} is not approver, evidence_reviewer or god")
        if not str(f.get("name", "")).strip(): problems.append("roles.former holds an empty name")
        if parse_time(f.get("until")) is None:
            problems.append(f"roles.former: until {f.get('until')!r} is not a valid 'YYYY-MM-DD HH:MM +hh'")
    if not any(names_constitution(p) for p in cfg["approved"]["paths"]):
        problems.append("approved.paths has no entry with the file name constitution.md (in any case): name the file of "
                        "the constitution there, because the approval inbox knows the constitution by that name")
    snap = cfg["implementation"]["schema_snapshot"]
    if snap and cfg["implementation"]["dir"] and not PurePosixPath(snap).is_relative_to(PurePosixPath(cfg["implementation"]["dir"])):
        notes.append(f"implementation.schema_snapshot {snap} lies outside implementation.dir")
    cid = cfg["docs"]["constitution_id"]
    if cid and not re.fullmatch(r"CONST-[A-Z0-9]+(?:-[A-Z0-9]+)*-\d{3}", cid): problems.append(f"docs.constitution_id {cid!r} is not CONST-<KEY>-nnn")
    tip = cfg["repository"]["legacy_tip"]
    if tip and not re.fullmatch(r"[0-9a-f]{40}", tip):   # a short id can be shadowed by a tag (nit d, review 6057732754)
        problems.append(f"repository.legacy_tip {tip!r} is not a full 40-digit commit id (or \"\" for all history)")
    for g in cfg["repository"]["governed"]:   # relative paths inside the repository (governed_paths.py, DEC-116)
        if not repo_path(g):
            problems.append(f"repository.governed: {g!r} is not a path inside the repository")
    br = cfg["implementation"]["branch"]
    if br and not branch_name(br):
        problems.append(f"implementation.branch {br!r} is not a valid branch name")
    aliases = cfg["implementation"]["branch_aliases"]
    for a in aliases:
        if not branch_name(a): problems.append(f"implementation.branch_aliases: {a!r} is not a valid branch name")
    if aliases and not br: problems.append("implementation.branch_aliases is set but implementation.branch is empty: name the branch first")
    if br in aliases: problems.append(f"implementation.branch_aliases names implementation.branch {br!r} again")
    if len(set(aliases)) != len(aliases): problems.append("implementation.branch_aliases names a branch twice")
    if cfg["implementation"]["migrations"] and not cfg["implementation"]["dir"]:
        notes.append("implementation.migrations is set but implementation.dir is empty")
    for a in r.get("agents", []):   # one word each: an agent name is never prose (nit 1, review 6083604295)
        if not re.fullmatch(r"[A-Z][A-Za-z0-9-]*", a): problems.append(f"roles.agents: {a!r} is not one word starting with a capital")
        # No word list (Stephen's choice B, PRG-1013): stems refused real tool names (Void, Unity) and still missed inflected
        # withholding words (reviews 6086357463 L-1, 6221245537, 6222661060); an agent name enters only through a change to
        # sdd.toml [roles], which governed_paths treats as enforcement ([gate-change]; choice A, PRG-1018), and status.py's HELD
        # words still stop the plain forms
    problems += kit_problems(cfg["kit"])
    return problems, notes


KIT_FORMS = {   # what each [kit] value must look like; kit.py checks the same before it fetches anything
    "package": (re.compile(r"[a-z0-9.-]+(?::[0-9]+)?/[a-z0-9._-]+(?:/[a-z0-9._-]+)+"), "a registry package such as ghcr.io/<owner>/sdd-kit"),
    "version": (re.compile(r"(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)"), "a release version X.Y.Z"),
    "sha256": (re.compile(r"[0-9a-f]{64}"), "the release archive's SHA-256, 64 lowercase hex digits"),
    "signer": (re.compile(r"ssh-ed25519 [A-Za-z0-9+/]+={0,2}(?: [^\n]*)?"), "the signer's OpenSSH ed25519 public key line"),
}


# The off setting has one written form, a bare `off = true` line under the [kit] header, so removing that line is the
# whole of turning the kit on (review-evidence lets a change of that line alone through while the kit is off). kit.py
# applies the same rule (_off_lines); test_sdd_config.py holds the two to the same answers.
_BARE_OFF = re.compile(r"\s*off\s*=\s*true\s*(?:#.*)?$")
_QUOTED_OFF = re.compile(r"""\s*["']off["']\s*=""")
_OTHER_OFF = re.compile(r"""\s*(?:["']?kit["']?\s*\.\s*["']?off["']?\s*=|["']?kit["']?\s*=\s*\{[^#]*\boff\b)""")
_TABLE_HEADER = re.compile(r"\s*\[\[?\s*([^\]]*?)\s*\]\]?\s*(?:#.*)?$")


def _kit_off_problems(data, path, text=""):
    """[kit] off is true or absent; `off = false` (or any other value) is refused, and so is any way of writing it but
    one bare `off = true` line under [kit] in a file with no multi-line string; the kit then stays on (REQ-KITOFF-01)."""
    kit = data.get("kit") if isinstance(data.get("kit"), dict) else {}
    bare, table, other = 0, None, False
    # lines as TOML has them, as kit.py's _toml_lines splits them: on "\n" alone, one trailing "\r" dropped
    for line in (l[:-1] if l.endswith("\r") else l for l in text.split("\n")):
        s = line.strip()
        if s.startswith("["):
            m = _TABLE_HEADER.match(line)
            table = m.group(1) if m and not s.startswith("[[") else None
        elif table == "kit" and _BARE_OFF.match(line): bare += 1
        elif (table == "kit" and _QUOTED_OFF.match(line)) or _OTHER_OFF.match(line): other = True
    form = f"{path.name}: kit.off is written only as one bare `off = true` line under [kit], in a file with no multi-line string"
    if "off" not in kit: return [form] if other else []
    if not isinstance(kit["off"], bool): return []   # load() reported the type
    if kit["off"] is not True: return [f"{path.name}: kit.off must be true (remove the key to turn the kit on), got false"]
    if other or bare != 1 or '"""' in text or "'''" in text: return [form]
    return []


def kit_off(cfg=None):
    """True when the kit is off ([kit] off = true in the configuration `cfg`, default the loaded CONFIG): the one reader
    of the kit's state for every tool (plan §23, DEC-248). Load the configuration as the check must read it (from the
    base branch, REQ-KITOFF-04) and pass it here; a refused value was never set, so the kit stays on."""
    return (CONFIG if cfg is None else cfg)["kit"].get("off") is True


def kit_problems(kit):
    """[kit] is all set (a project that installs the kit) or all empty (the kit's own repository). off is not a pin key."""
    kit = {k: kit.get(k, "") for k in KIT_FORMS}
    if not any(kit.values()): return []
    out = [f"kit.{k} is empty — [kit] is set together or not at all" for k, v in kit.items() if not v]
    out += [f"kit.{k} {kit[k]!r} is not {why}" for k, (rx, why) in KIT_FORMS.items() if kit[k] and not rx.fullmatch(kit[k])]
    return out


# audit4-F132: every workflow sdd_init.py writes names, on its first line, the kit release it was written from. An update
# changes only [kit] and sdd/kit.py, so a stamp that differs from the pin means the workflow may no longer match what
# the pinned release's tools expect (an input of review_evidence.py, a step of the gate).
SCAFFOLD_STAMP = "# sdd-kit-scaffold: {version} (the kit release this file was written from; sdd_init.py verify compares it with [kit])"
_STAMP_RE = re.compile(r"# sdd-kit-scaffold: (\S+)")
KIT_WORKFLOWS = ("sdd-gate.yml", "review-evidence.yml", "review-evidence-rerun.yml", "kit-update.yml")


def scaffold_drift(cfg, root=None):
    """Messages for each kit-written workflow whose stamp is missing or names another release than the [kit] pin; none
    when nothing is pinned (the kit's own repository, a vendored scaffold)."""
    root = Path(root) if root else ROOT
    pin = cfg["kit"]["version"]
    if not pin: return []
    out, templates = [], f"the templates of {pin} (.sdd/kit/sdd/tools/templates/ after python3 sdd/kit.py install)"
    for name in KIT_WORKFLOWS:
        p = root / ".github/workflows" / name
        if not p.is_file(): continue
        m = _STAMP_RE.match(p.read_text(encoding="utf-8", errors="replace").split("\n", 1)[0])
        if m is None:
            out.append(f".github/workflows/{name} carries no kit stamp (written before kit 0.2.0, or its first line was changed): "
                       f"compare it with {templates}, then make its first line '# sdd-kit-scaffold: {pin} …'")
        elif m.group(1) != pin:
            out.append(f".github/workflows/{name} was written by kit {m.group(1)}; the pinned kit is {pin}: compare it with "
                       f"{templates}, apply what changed, then set its first line to '# sdd-kit-scaffold: {pin} …'")
    return out


def verify_paths(cfg, root=None):
    """Problems with the files the project values name: the specification, the implementation and migrations
    directories, the evidence manifest and the generated-doc targets must exist where they are set. One entry of
    approved.paths with the name of the constitution must be a file of the repository (ADR-019 point 2, revision v0.47)."""
    root = Path(root) if root else ROOT
    problems = []
    named = [("paths.spec", cfg["paths"]["spec"], "file"), ("implementation.dir", cfg["implementation"]["dir"], "dir"),
             ("implementation.migrations", cfg["implementation"]["migrations"], "dir"),
             ("evidence.manifest", cfg["evidence"]["manifest"], "file")]
    named += [("docs.targets", t, "file") for t in cfg["docs"]["targets"]]
    if cfg["kit"]["package"]: named.append(("kit", "sdd/kit.py", "file"))   # the installer that fetches the pinned release
    for key, rel, kind in named:
        if not rel: continue
        p = root / rel
        if not (p.is_dir() if kind == "dir" else p.is_file()): problems.append(f"{key}: {rel} does not exist")
        elif key == "kit" and p.is_symlink():   # CI reads the installer from git: a link there turns the adoption fallback on
            problems.append(f"kit: {rel} is a symbolic link; commit the installer itself (CI reads it from git)")
    # A list with no entry of that name is the problem that check_values reports. A link does not count, in the file or in a
    # folder above it: a change to the text behind the link is not a change to the path in the list.
    texts = [p for p in cfg["approved"]["paths"] if names_constitution(p)]
    if texts and not any(repo_path(p) and (root / p).is_file() and (root / p).resolve() == root.resolve() / p for p in texts):
        problems.append(f"approved.paths: no entry with the name of the constitution is the path of a file in the repository ({', '.join(texts)}). "
                        "Write the path from the root of the repository, without ./ or .. and without a symbolic link. Without it, a "
                        "change to the constitution is not a change to an approved text")
    return problems


SIGNING = re.compile(r"\b(?:verdicts?|approv(?:er|ers|e|ed|al|es|ing)|accept(?:s|ed)?|reject(?:s|ed)?|sign(?:ed|s)?(?![-\s]in\b)|decisions?|decided|override|god)\b", re.I)   # N-L4, review 6053628761
NEGATED = re.compile(r"\b(?:not|no)\s+(?:the\s+|a\s+|an\s+)?\w+", re.I)   # "not the approver", "no authorization"

# cells of the log rows (AGENTS.md: decision rows have 5 cells, progress rows 6)
RECORD_CELLS = {"DEC": 5, "PRG": 6}


def split_pipes(line):
    """The parts of a text between its unescaped pipes, as written. The split pattern is here only."""
    return re.split(r"(?<!\\)\|", line)


def raw_cells(line):
    """Cells of a Markdown table row, split on unescaped pipes; '\\|' stays in the cell as written."""
    return [c.strip() for c in split_pipes(line.strip().strip("|"))]


def cells(line, expected=None):
    """Cells of a Markdown table row, the one parser every tool uses (REC-AUDIT-004 F-106). '\\|' is a literal pipe and
    stays as written. A row with more cells than `expected` (default: 5 for a DEC row, 6 for a PRG row, no limit for
    other rows) has an unescaped '|' inside a cell: the surplus is joined into the last cell with ' | ', so every tool
    reads the same columns; status.py warns about it. Fewer cells are returned as read."""
    out = raw_cells(line)
    if expected is None: expected = RECORD_CELLS.get(re.sub(r"-\d+$", "", out[0]))
    if expected and len(out) > expected: out = out[:expected - 1] + [" | ".join(out[expected - 1:])]
    return out


def _parts(cell):
    """The author cell split at ";", "/", " and " and a "," after a closing parenthesis, outside parentheses only, so a
    label such as "(verdict; in session)" stays whole (M3, review 6051592185)."""
    parts, cur, depth, i = [], "", 0, 0
    while i < len(cell):
        ch = cell[i]
        depth += (ch == "(") - (ch == ")" and depth > 0)
        if depth == 0:
            m = re.match(r";|/|\s+and\s+", cell[i:]) or (re.match(r"\s*,", cell[i:]) if cur.rstrip().endswith(")") else None)
            if m: parts.append(cur); cur = ""; i += len(m.group(0)); continue
        cur += ch; i += 1
    return parts + [cur]


def labelled(cell):
    """(name, label) for each top-level parenthesised group of each part of an author cell, nested parentheses kept:
    "Stephen Cheng (authorization (DEC-066)); Claude (push)" -> [("stephen cheng", "authorization (DEC-066)"),
    ("claude", "push")]; "Ann (record) (authorization)" gives two pairs for ann (Q-L2, review 6055432905)."""
    out = []
    for part in _parts(cell):
        name, depth, start, groups = part.split("(", 1)[0], 0, None, []
        for j, ch in enumerate(part):
            if ch == "(":
                if depth == 0: start = j + 1
                depth += 1
            elif ch == ")" and depth:
                depth -= 1
                if depth == 0: groups.append(part[start:j].strip())
        if depth and start is not None: groups.append(part[start:].strip())   # an unclosed label still labels
        name = " ".join(name.split()).casefold()
        out += [(name, g) for g in groups] or [(name, "")]
    return out


def signers(cell, signing_only=False):
    """The names in a row's author cell: "Stephen Cheng (verdict); Claude (record)" -> ["stephen cheng", "claude"].
    Whole names only, so "Demo" never matches "cyberskill-demo" and "Ann" never matches "Joanne" (L1, PR #271). Parts
    are separated by ";", ",", "/" or " and " outside parentheses; text in parentheses (nested too) is the part's role
    label and is dropped, whitespace collapsed (nit C, review 6044508782; M3, review 6051592185). signing_only keeps
    the names whose label says, as a whole word, that they gave the verdict, approval, decision or override, or hold
    GOD, or that carry no label, so a recorder ("Claude (record, analyst)") is never taken for the approver (nit B)."""
    out = []
    for part in _parts(cell):
        label, bare = "", part
        while True:
            labels = re.findall(r"\(([^()]*)\)", bare)
            if not labels: break
            label += " ".join(labels) + " "; bare = re.sub(r"\([^()]*\)", " ", bare)
        if "(" in bare: bare, _, rest = bare.partition("("); label += rest + " "   # an unclosed label still labels (nit 2)
        bare = bare.replace(")", " ")
        for name in bare.split(","):
            name = " ".join(name.split()).casefold()
            signs = SIGNING.search(NEGATED.sub(" ", label))
            if name and (not signing_only or not label.strip() or signs): out.append(name)
    return out


# --- a GOD holder acting as the approver (REQ-MERGE-05, REQ-MERGE-06, plan §31 "A GOD holder acting as Stephen" item 2;
# T-MERGE01-19). A holder is an entry of [roles] god other than the person that [roles] approver names. A holder label
# is the plain text "<holder> for <approver>" in an actor cell (for example "cyberskill-agent for Stephen Cheng"). It
# is not a label in parentheses of signers(). These functions are the one definition that governed_paths.py,
# review_evidence.py and status.py use. Each check that uses them acts only when holders() is not empty.

def person(name):
    """A name as the records compare it: spaces collapsed, casefolded. The one rule for a holder's name and login."""
    return " ".join(str(name).split()).casefold()


def holders(roles):
    """The entries of [roles] god other than the approver, as written (stripped), in their order. `roles` is the [roles]
    table. An entry that is not a string, or is empty, is not a holder (check_values reports it)."""
    approver = person(roles.get("approver", "") if isinstance(roles, dict) else "")
    god = roles.get("god", []) if isinstance(roles, dict) else []
    return [g.strip() for g in (god if isinstance(god, list) else []) if isinstance(g, str) and g.strip()
            and person(g) != approver]


def name_re(name):
    """A pattern for `name` as a whole name: its words joined by any spaces, with no letter, digit, "_" or "-" next to
    it, so "cyberskill-agent" is not found in "cyberskill-agent-2"."""
    return r"(?<![\w-])" + r"\s+".join(re.escape(w) for w in str(name).split()) + r"(?![\w-])"


def _label_re(holder, approver):
    return re.compile(name_re(holder) + r"\s+for\s+" + name_re(approver), re.I)


def holder_label(cell, approver, names):
    """The first entry of `names` whose holder label "<holder> for <approver>" is in the actor cell `cell`, or None.
    The comparison ignores case and collapses spaces. With no approver or no names, None."""
    if not str(approver).strip() or not isinstance(cell, str):
        return None
    for name in names:
        if str(name).strip() and _label_re(name, approver).search(cell):
            return name
    return None


def names_approver_unlabelled(cell, approver, names):
    """True when the actor cell `cell` names the approver outside each holder label "<holder> for <approver>" of
    `names`. The function uses two readings, so it never finds less than the status check. The first reading finds the
    approver's words as a whole name in the text. The second finds the approver among the names that signers() reads.
    signers() drops the text in parentheses, so it reads "Stephen(verdict)Cheng" as the approver too. A cell that holds
    only holder labels does not name the approver."""
    if not str(approver).strip() or not isinstance(cell, str):
        return False
    for name in names:
        if str(name).strip():
            cell = _label_re(name, approver).sub(" ; ", cell)
    return bool(re.search(name_re(approver), cell, re.I)) or person(approver) in signers(cell)


def parse_time(text):
    """A row or `until` time 'YYYY-MM-DD HH:MM [+hh[:mm]]' (no offset = +07, the records' convention) as an aware
    datetime, or None when it is not a real date and time (nit A, review 6044508782)."""
    import datetime
    m = re.fullmatch(r"(\d{4}-\d\d-\d\d \d\d:\d\d)(?: ([+-])(\d\d):?(\d\d)?)?", str(text or "").strip())
    if not m: return None
    try: t = datetime.datetime.strptime(m.group(1), "%Y-%m-%d %H:%M")
    except ValueError: return None
    sign = -1 if m.group(2) == "-" else 1
    hours, minutes = (int(m.group(3)), int(m.group(4) or 0)) if m.group(3) else (7, 0)
    if hours > 14 or minutes > 59: return None
    return t.replace(tzinfo=datetime.timezone(sign * datetime.timedelta(hours=hours, minutes=minutes)))


def missing_keys(problems):
    """The "section.key" names that load() reported missing."""
    return [m.group(1) for p in problems for m in [re.search(r"missing (\w+\.\w+) — a project value", p)] if m]


def show_each_letter():
    """Print a letter that the character set of the terminal does not have as an escape. Without this, the print stops
    with a UnicodeEncodeError. The one helper of the tools that a person runs: call it before the first print. A file
    that a tool writes keeps the real letters. (kit.py stands alone and does not use it.)"""
    for s in (sys.stdout, sys.stderr):
        if hasattr(s, "reconfigure"): s.reconfigure(errors="backslashreplace")


CONFIG, PROBLEMS = load()
# a project that pins a kit runs it from .sdd/kit whichever copy reads it (a vendored copy pointed at it with
# SDD_ROOT, too), so its generated block and messages are the same from either
if CONFIG["kit"]["package"]: TOOLS_REL = ".sdd/kit/sdd/tools"


def package_re(prefix=None):
    """Work-package id pattern; group 1 = the key segments, group 2 = the number. Keys may contain digits after
    their first letter (SDD-GATE2-01), so no segment can be mistaken for the number."""
    p = re.escape(prefix or CONFIG["ids"]["package_prefix"])
    return p + r"-([A-Z][A-Z0-9]*(?:-[A-Z][A-Z0-9]*)*)-(\d+)"


def package_ids(text, prefix=None):
    return [m.group(0) for m in re.finditer(package_re(prefix), text)]


if __name__ == "__main__":
    show_each_letter()
    for p in PROBLEMS: print("config problem:", p, file=sys.stderr)
    if sys.argv[1:] == ["branches"]:   # the working branch's names, one for each line (precheck.sh)
        bad = [p for p in check_values(CONFIG, missing_keys(PROBLEMS))[0] if p.startswith("implementation.branch")]
        for p in bad: print("config problem:", p, file=sys.stderr)
        if bad: sys.exit(1)
        print("\n".join(working_branches(CONFIG["implementation"])))
    elif len(sys.argv) == 3 and sys.argv[1] == "get":
        sec, _, key = sys.argv[2].partition(".")
        v = CONFIG.get(sec, {}).get(key)
        if v is None: sys.exit(f"no such key: {sys.argv[2]}")
        bad = [p for p in check_values(CONFIG, missing_keys(PROBLEMS))[0] if p.startswith(sys.argv[2])]   # M2, review 6051592185
        for p in bad: print("config problem:", p, file=sys.stderr)
        if bad: sys.exit(1)
        print(v if isinstance(v, str) else json.dumps(v))
    else:   # valid JSON on each terminal: the escapes of JSON itself when it is not a UTF-8 one
        print(json.dumps(CONFIG, indent=2, ensure_ascii=(sys.stdout.encoding or "").lower().replace("-", "") != "utf8"))
    sys.exit(1 if PROBLEMS else 0)
