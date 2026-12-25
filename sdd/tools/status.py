#!/usr/bin/env python3
r"""SDD status — derive the project's current state from the repository (read-only).

Any agent runs this first in a fresh session:  python3 <tools>/status.py [--fetch] [--check] [--all]
(<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository.)
It never writes to the repository.
  --fetch  runs `git fetch` (network) before reporting
  --check  exit 1 when a FAIL is found (custody, duplicate ids, approved-content drift, unregistered
           decisions, malformed table rows); meant for CI and for the start of a session
  --all    print every task on the task board (default collapses untouched work packages)
Set SDD_ROOT to point the tool at another checkout (default: the repository containing this file).
Repository-specific values (record paths, frozen baselines and their pins, approved paths, implementation and
migrations directories, package-id prefix, enforcement cut-over ids, generated-doc targets) come from sdd/sdd.toml
via sdd_config.py; the tools hold no project's values, so a project value missing from that file fails --check. A
new or existing repository is set up with <tools>/sdd_init.py.
Standard library only, Python 3.10+ (sdd.toml is read with tomllib where present, else sdd_config's subset parser). Conventions it relies on are documented in AGENTS.md:
  - decisions.md / progress.md are append-only Markdown tables (decisions rows have 5 cells, progress rows 6);
    a literal '|' inside a cell is written '\|'
  - gate verdict rows carry tokens:  gate:1 verdict:approve subject:<40-hex commit>  [scope:SDD-XXX-nn,...]
                                     (every scope: token of the row counts)
  - open items carry tokens:         pending:<ID>   resolves:<ID>   (same exact ID to close; processed in order,
                                     so an item can be re-opened)
  - task status rows carry:          task:<T-ID> in the subject cell; the status cell is the task's status
  - session rows carry tokens:       session:start  session:end  next:<free text to end of cell>
                                     a marker counts only at the start of the subject cell, followed by a space or
                                     dash-space (the tool rejects only a word character or hyphen there, so
                                     session:start-up and session:end-of-day are no markers);
                                     every change of session kind (analyst, implementer, other) needs a session:end (C-35)
  - GOD override rows (D-026, C-32) carry tokens:  override:<rule>  subject:<digest>  (e.g. override:C-11 subject:4e4dee1f…)
    An override is a human decision recorded in the GUI or the decision log; agents never invoke, assume or anticipate one.
  - sdd/records/standing.md (living register) must mention every DEC id exactly as written in the log and may carry
    lines `authorized-packages: SDD-XXX-nn, ... — DEC-nnn` naming the work packages a Gate 1 authorizes
  - remediation-wave conventions (REC-AUDIT-002, PLAN-RW-001), enforced for rows from enforcement.from_prg /
    enforcement.from_dec on (CyberOS: PRG-178/DEC-066):
    task rows reported complete carry `files:`, `deviations:` and `docs:`; every `files:` path exists in git;
    a later row binds each task to the commit that delivers it: `commit:<sha> for:<T-ID>[,<T-ID>]`;
    staging-check rows name the tested commit (`commit:<sha>`); decisions are written only inside analyst sessions;
    no Gate verdict while a `spec-debt-*` item is open; the generated status blocks (<tools>/sdd_docs.py) are current;
    pushes to the main database carry `main-schema:<migration>`
  - stored test reports (ADR-007 §8, T-EVID01-02; [evidence] in sdd/sdd.toml): every `report-sha256:<digest>` a row
    cites is stored under the evidence directory with that digest in its manifest; every stored file still has its
    manifest digest and a manifest row; a task of an [evidence] package reported complete (rows from evidence.from_prg
    on) cites a stored report on its row or a binding row before its session ends
  - records diet (DEC-155), opt-in: new [enforcement] keys default to 0 (off) and the archive and the lock are files a
    project without them does not have, so such a project is checked as before:
    (a) archive: sdd/records/archive/MANIFEST.md is a table | File | Rows | First | Last | SHA-256 | Moved | (File
        relative to the archive); a listed file missing or with another SHA-256 fails (custody, like the baselines);
        the PRG rows of its progress-*.md files precede progress.md's, in manifest order, for every check and view.
        The carry row records_archive.py appends (subject exactly `archive: PRG-<a> to PRG-<b> moved verbatim to
        <archive>/progress-YYYY-MM.md (SHA-256 <hex>, DEC-155)`, notes `open: <ids>`) pins its month in the
        append-only log: a carry row naming a file, range or SHA-256 MANIFEST.md does not list, or a progress-*.md
        row with no such carry row, fails; so does a PRG id not above the one before it across the archives and
        progress.md. A carry row has no length bound, is no caveat and belongs to no session
    (b) a session:end row whose subject begins `session:end - <kind> session, started YYYY-MM-DD HH:MM +ZZ` is a
        one-row session spanning [started, the row's time]; from enforcement.session_row_from_prg on every session is
        one: a session:start row, an end without `started`, a start after its own row, or a kind (analyst,
        implementer, other) its actor cell does not name ("(analyst", "(implementer", neither) fails; a start before
        the previous session row is reported as parallel sessions (DEC-104). Every other row from there on is the
        session's that the next session row closes: one whose actor cell names another kind fails (C-35), one earlier than that session's start warns, and rows after the
        last session row warn as possibly live (here unless a live lock covers them, or on a recent remote branch).
        A live session is marked by .sdd/session.lock, one line `kind=<analyst|implementer|other>
        started=YYYY-MM-DD HH:MM +ZZ branch=<name> what=<text>`: reported possibly live within live_session_hours,
        else stale; a decision after the last session row is inside an analyst lock started before it
    (c) from enforcement.row_chars_from_prg on a progress row longer than row_chars_warn characters warns, longer
        than row_chars_fail fails (before it, long_row warns)
    (d) standing.md may lose its "## Change log": the rows of the archived standing-changelog-*.md files count for
        enforcement.standing_open_from, and the last register change falls back to the file's last commit date
"""
import bisect, collections, datetime, difflib, hashlib, itertools, json, os, posixpath, re, subprocess, sys, unicodedata
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_docs  # generated status blocks (RW-ENF-06)
import sdd_config  # sdd/sdd.toml (KIT-01): project values required, kit layout defaults only
import records_grammar  # the row tokens every records tool reads (REC-AUDIT-005 class 5)
import archive_evidence  # stored test reports and their manifest (T-EVID01-02)

ROOT = sdd_config.ROOT
CFG = sdd_config.CONFIG
DECISIONS = ROOT / CFG["paths"]["decisions"]
PROGRESS = ROOT / CFG["paths"]["progress"]
STANDING = ROOT / CFG["paths"]["standing"]
TASKS = ROOT / CFG["paths"]["tasks"]
# no specification configured (an empty or invalid paths.spec, reported above as a configuration failure): nothing to read
SPEC = ROOT / CFG["paths"]["spec"] if CFG["paths"]["spec"] else None
# Approved subject = these paths at the approved commit. Living records/annexes are everything else under sdd/.
APPROVED_PATHS = CFG["approved"]["paths"]
LIVING_PATHS = CFG["living"]["paths"]
IMPL_DIR, MIGRATIONS = CFG["implementation"]["dir"].strip("/"), CFG["implementation"]["migrations"].strip("/")
PKG = sdd_config.package_re()   # group 1 = key segments, group 2 = number (SDD-AI-PORT-01, SDD-GATE2-01)
ENV = sdd_config.git_env()   # never write the index from a status run
ARGS = set(sys.argv[1:]); CHECK = "--check" in ARGS; ALL = "--all" in ARGS
FAILS, WARNS = [], []
LIVE_SESSION_HOURS = CFG["enforcement"]["live_session_hours"]
ENFORCE_PRG, ENFORCE_DEC = CFG["enforcement"]["from_prg"], CFG["enforcement"]["from_dec"]   # rows from these ids on are held to the remediation-wave conventions (PLAN-RW-001)
LONG_ROW = CFG["enforcement"]["long_row"]   # characters; longer rows belong in a dated annex the row cites
# records diet (DEC-155), each 0 = off: one row per session (b) and row length (c) from these PRG rows on
SESSION_ROW, ROW_CHARS = CFG["enforcement"]["session_row_from_prg"], CFG["enforcement"]["row_chars_from_prg"]
ROW_WARN, ROW_FAIL = CFG["enforcement"]["row_chars_warn"], CFG["enforcement"]["row_chars_fail"]
ARCHIVE = PROGRESS.parent / "archive"; MANIFEST = ARCHIVE / "MANIFEST.md"   # DEC-155 (a)
LOCK = ROOT / ".sdd/session.lock"   # DEC-155 (b): marks a live session
TID = r"T-[A-Z]+\d*-\d+[a-z]?"

def git(*args, raw=False, stdin=None):
    try:
        r = sdd_config.run_git(ROOT, *args, timeout=30, input=None if stdin is None else stdin.encode())
        if r.returncode != 0: return None
        return r.stdout if raw else sdd_config.git_text(r.stdout, "replace").strip()   # "replace": much of it is printed
    except Exception:
        return None

# Object existence (what `git cat-file -e <spec>` answers) for `<sha>^{commit}` and `<sha>:<path>` specs: immutable
# objects, so one `cat-file --batch-check` process answers many of them and the answers are memoized for this run only.
# Never persisted; a ref (HEAD) is resolved once per run, like the rest of the run's view of the repository.
_objects, _oids, _fallback = {}, {}, set()   # _fallback: specs exists() answered one by one, where False may be a git error
FOUND = re.compile(r"([0-9a-f]{40,64}) \w+ \d+")   # "<oid> <type> <size>"; else "<spec> missing" or "<spec> ambiguous"
def prefetch(specs):
    new = [s for s in dict.fromkeys(specs) if s not in _objects and "\n" not in s and "\r" not in s]   # one spec per line
    if not new: return
    try:
        r = subprocess.run(["git", "cat-file", "--batch-check"], cwd=ROOT, capture_output=True, timeout=30, env=ENV,
                           input="".join(s + "\n" for s in new).encode())
        out = sdd_config.git_lines(sdd_config.git_text(r.stdout, "replace")) if r.returncode == 0 else []
    except Exception:
        out = []
    if len(out) == len(new):
        for s, o in zip(new, out):
            m = FOUND.fullmatch(o); _objects[s] = bool(m)
            if m: _oids[s] = m[1]
def exists(spec):
    prefetch([spec])
    if spec not in _objects:   # batch failed: ask one by one
        _objects[spec] = git("cat-file", "-e", spec) is not None; _fallback.add(spec)
    return _objects[spec]

def sha256(b): return hashlib.sha256(b).hexdigest()
def h(t): print(f"\n== {t} ==")
def fail(t): FAILS.append(t); print("FAIL —", t)
def warn(t): WARNS.append(t); print("WARNING:", t)
def short(t, n=150):
    t = re.sub(r"\*\*|`", "", t)
    return t if len(t) <= n else t[:n - 1] + "…"
def num(i):
    m = re.search(r"(\d+)$", i); return int(m.group(1)) if m else -1
def mark(c):
    """'start' or 'end' when a progress row's subject cell begins with session:start or session:end, else None: a
    marker quoted in prose opens or closes nothing (review 6224162249 low 3: PRG-1006 closed itself by quoting one), nor
    does one a word character or hyphen follows (review 6229660737 low 2: session:start-up, session:end-of-day)"""
    m = re.match(r"\s*session:(start|end)(?![\w-])", c[2]) if len(c) > 2 else None
    return m.group(1) if m else None
ONE_ROW = re.compile(r"\s*session:end(?![\w-])\s*[-—–]\s*(?:([\w-]+) )?session, started (\d{4}-\d\d-\d\d \d\d:\d\d [+-]\d\d(?::?\d\d)?)(?!\d)")
def one_row(c):
    """DEC-155 (b): (kind, started) when a session:end row's subject begins `session:end - <kind> session, started
    YYYY-MM-DD HH:MM +ZZ` (a one-row session spanning [started, the row's time]; started None for an impossible date),
    else None. Read in any row, so a copy run without the keys still sees the spans; enforced from session_row_from_prg"""
    m = ONE_ROW.match(c[2]) if mark(c) == "end" else None
    return (m.group(1) if m.group(1) in ("analyst", "implementer") else "other", when(m.group(2))) if m else None
def after_cut(i): return bool(SESSION_ROW) and num(i) >= SESSION_ROW   # DEC-155 (b): one row per session from here on
CARRY = re.compile(r"archive: (PRG-\d+) to (PRG-\d+) moved verbatim to " + re.escape(ARCHIVE.relative_to(ROOT).as_posix())
                   + r"/(progress-\d{4}-\d\d\.md) \(SHA-256 ([0-9a-f]{64}), DEC-155\)")
def carry(c):
    """(file, first, last, SHA-256) when the subject cell is exactly records_archive.py's carry row, as MANIFEST.md
    columns File, First, Last, SHA-256; else None: a subject that only begins with archive: is no carry row (review
    6236401287 low 3)"""
    m = CARRY.fullmatch(c[2]) if len(c) > 2 else None
    return (m.group(3), m.group(1), m.group(2), m.group(4)) if m else None
def work_row(i, c): return after_cut(i) and not mark(c) and not carry(c)   # DEC-155 (b): a row the next session row closes
def when(cell):
    """Row time from the leading 'YYYY-MM-DD HH:MM [+07]' of a time cell; None if unparsable."""
    m = re.match(r"(\d{4}-\d\d-\d\d) (\d\d:\d\d)(?:[^+\-]*([+-])(\d\d)(?::?(\d\d))?)?", cell)
    if not m: return None
    try:
        t = datetime.datetime.strptime(m.group(1) + " " + m.group(2), "%Y-%m-%d %H:%M")
        # the sign is the zone's own, so "-00:30" and "-0030" are west of UTC (review round 17, M-1)
        off = (datetime.timedelta(hours=int(m.group(4)), minutes=int(m.group(5) or 0)) * (-1 if m.group(3) == "-" else 1)
               if m.group(3) else datetime.timedelta(hours=7))
        return t.replace(tzinfo=datetime.timezone(off))
    except ValueError:
        return None
# the fixed form of a GOD row's time cell (review round 16, L1): "YYYY-MM-DD HH:MM" and a zone directly after it, "+HH",
# "+HHMM" or "+HH:MM" ("-" too), the hours 00 to 14 and the minutes 00 to 59, no digit or ":" directly after it; the form
# AGENTS.md and the templates tell writers to use, date '+%Y-%m-%d %H:%M %z', prints "+0700" (review round 17, M-1)
TIME_CELL = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2} [+-](?:0[0-9]|1[0-4])(?::?[0-5][0-9])?(?![0-9:])")

def rows(path, prefix, cells_expected):
    """(id, cells, rawline) for table rows beginning '| <prefix>-'. Cells split on unescaped pipes ('\\|' is a literal
    pipe, the Markdown way). Surplus cells are joined into the last cell with a warning — an unescaped '|' inside an
    earlier cell would shift every column after it; too few cells is a failure."""
    out = []
    if not path.is_file(): return out
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.startswith(f"| {prefix}-"): continue
        read = len(sdd_config.raw_cells(line))
        cells = sdd_config.cells(line, cells_expected)   # the parser every tool shares (REC-AUDIT-004 F-106)
        if read > cells_expected:
            warn(f"{path.relative_to(ROOT)}:{n} {cells[0]} has {read} cells, expected {cells_expected} — an unescaped '|' inside a cell (write it as \\|); surplus joined into the last cell")
        elif len(cells) < cells_expected:
            fail(f"{path.relative_to(ROOT)}:{n} {cells[0]} has {len(cells)} cells, expected {cells_expected} — malformed row")
        out.append((cells[0], cells, line))
    return out

if "--fetch" in ARGS: git("fetch", "-q", "origin")
# A replayed push (review rounds 27 and 28): the run the replay of 8c starts for one push merged while the kit was off, on
# a detached worktree of the push's last commit. It reads the kit as on (the push is judged as the gate would have judged
# it with the kit on), replays nothing itself, so it cannot recurse, takes its time from SDD_CHECK_NOW for every clock
# reading, and writes its failures as JSON to SDD_REPLAY_FAILS. It is one only when SDD_REPLAY_UNIT equals the nonce the
# replaying run wrote into the event file at GITHUB_EVENT_PATH; any other value fails the run (L5). Named whenever set.
REPLAY_UNIT, REPLAY_SET = False, os.environ.get("SDD_REPLAY_UNIT", "")
if REPLAY_SET:
    try: nonce_ = json.loads(Path(os.environ.get("GITHUB_EVENT_PATH", "")).read_text(encoding="utf-8")).get("sdd_replay_nonce")
    except Exception: nonce_ = None
    if len(REPLAY_SET) >= 32 and nonce_ == REPLAY_SET:
        REPLAY_UNIT = True
        warn("SDD_REPLAY_UNIT is set: this run is one replayed push of a span the kit was off, judged with the kit on, and it"
             " replays nothing itself (REQ-KITOFF-04)")
    else:
        fail("SDD_REPLAY_UNIT is set, but not to the nonce of the event file at GITHUB_EVENT_PATH: only the replay of a span the"
             " kit was off starts a replayed push; unset it (REQ-KITOFF-04)")
NOW = datetime.datetime.now(datetime.timezone.utc)
# the run's time for the GOD rows' upper date bound (review round 16, L2): the clock, or SDD_CHECK_NOW for the tests,
# read only when it is a whole time cell in the fixed form, and named in the output whenever it is set to a non-empty
# value (review rounds 17 and 18, L-1, L5)
CHECK_NOW = NOW
if CHECK_NOW_SET := os.environ.get("SDD_CHECK_NOW", ""):
    warn(f"SDD_CHECK_NOW is set ({CHECK_NOW_SET[:30]!r}): the run's time for the GOD rows' upper date bound is not the clock")
    if TIME_CELL.fullmatch(CHECK_NOW_SET) and (t_ := when(CHECK_NOW_SET)):
        CHECK_NOW = t_
    else:
        fail(f"SDD_CHECK_NOW ({CHECK_NOW_SET[:30]!r}) is no time \"YYYY-MM-DD HH:MM +HH\" (\"+HHMM\" or \"+HH:MM\" too) and"
             " nothing else: unset it to use the clock")
if REPLAY_UNIT: NOW = CHECK_NOW   # review round 28, L1: a replayed push reads no wall clock

# The kit's off setting (plan §23, REQ-KITOFF-02, REQ-KITOFF-04) is read as committed on the base branch. kit_ref()
# picks the ref. A replayed push comes first: it reads HEAD, the commit that it replays. SDD_KIT_REF comes next, and the
# gate sets it. Next comes the remote base branch of a pull-request run.
# Next, a run in CI reads HEAD, because a push run checks what it pushed. A local run is a run where GITHUB_ACTIONS is
# not "true". It reads origin/<implementation.branch> when that ref resolves, as the gate does. Thus an off line that
# is committed only on the branch does not pass the local check (REC-AUDIT-006 TOOL-2). The names of
# implementation.branch_aliases come after implementation.branch, in their order: the first ref that resolves is read.
# When no ref resolves, a local run reads HEAD. A local run prints the ref that it read on one line.
# review_evidence.kit_state makes the decision for every check. When there is any doubt, the kit is on. While the kit
# is off, --check says "kit off since <commit>" and passes without checking. A run without --check still reports
# everything, because a person starts it.
# The gate's own run (review round 4, H-1): GitHub Actions on the checkout the workflow made, at GITHUB_WORKSPACE or in a
# directory inside it (actions/checkout with path:, review round 6, L-3), so a fixture repository a test builds under CI
# (another directory) is judged as a local run, and says so
_ws = os.environ.get("GITHUB_WORKSPACE", "")
_actions = os.environ.get("GITHUB_ACTIONS") == "true"
IN_CI = _actions and bool(_ws) and ROOT.resolve().is_relative_to(Path(_ws).resolve())
CI_EVENT = os.environ.get("GITHUB_EVENT_NAME", "") if IN_CI else ""
def event_default_branch():
    """repository.default_branch from the JSON at GITHUB_EVENT_PATH, else None (review 6074616562, H2)."""
    try:
        with open(os.environ.get("GITHUB_EVENT_PATH", ""), encoding="utf-8") as f: ev = json.load(f)
    except Exception:
        return None
    r = ev.get("repository") if isinstance(ev, dict) else None
    v = r.get("default_branch") if isinstance(r, dict) else None
    return v if isinstance(v, str) and v else None
def names_at(ref):
    """The names of the working branch in the sdd.toml committed at `ref` ([] when it holds none that parses)."""
    rel = sdd_config.CONFIG_FILE.relative_to(ROOT).as_posix() if sdd_config.CONFIG_FILE.is_relative_to(ROOT) else None
    blob = git("cat-file", "blob", f"{ref}:{rel}", raw=True) if rel else None
    try: impl = sdd_config._toml_reader()[0](blob.decode("utf-8")).get("implementation") if blob is not None else None
    except Exception: impl = None
    return sdd_config.working_branches(impl) if isinstance(impl, dict) else []
# A pull-request run into a name of the working branch that is not the default branch is refused here, before the kit
# state is read (review 6074616562, M2). Otherwise a stale branch of the old name, with the kit off, makes the check
# pass without checking. The rule applies when more than one name is given: by the change, by the base branch, or by
# the default branch, which is the trusted one (review 6074616562, L-new-1). A refused run does not read the kit state
BASE_REFUSED = False
if CI_EVENT == "pull_request" and not REPLAY_UNIT:
    to_, default_ = os.environ.get("GITHUB_BASE_REF", ""), event_default_branch()
    listed_ = list(dict.fromkeys([*sdd_config.working_branches(CFG["implementation"]),
                                  *(names_at(f"refs/remotes/origin/{to_}") if to_ else []),
                                  *(names_at(f"refs/remotes/origin/{default_}") if default_ else [])]))
    if len(listed_) > 1 and to_ != default_:
        BASE_REFUSED = True
        fail(f"a pull-request run into {to_ or '(GITHUB_BASE_REF unset)'}, but the default branch in GITHUB_EVENT_PATH is"
             f" {default_ or '(none)'}. The working branch has the names {' and '.join(listed_)}. A pull request goes only"
             " into the default branch. The kit state is not read (C-32 v0.11)")
import review_evidence
def kit_ref():
    if REPLAY_UNIT: return "HEAD", None   # a replayed push reads the kit state of the commit it replays, as a push run does
    if os.environ.get("SDD_KIT_REF"): return os.environ["SDD_KIT_REF"], None
    if os.environ.get("GITHUB_BASE_REF"): return f"origin/{os.environ['GITHUB_BASE_REF']}", None
    names = sdd_config.working_branches(CFG["implementation"])
    if os.environ.get("GITHUB_ACTIONS") == "true": return "HEAD", None   # a push run checks what it pushed
    if not names: return "HEAD", "kit state read at HEAD: implementation.branch is not set"
    for name in names:
        remote = f"refs/remotes/origin/{name}"
        if git("rev-parse", "--verify", "-q", remote + "^{commit}"): return remote, f"kit state read at {remote}"
    return "HEAD", (f"kit state read at HEAD: {' and '.join(f'refs/remotes/origin/{n}' for n in names)} do"
                    f"{'es' if len(names) == 1 else ''} not resolve here. The gate reads the base branch. To read it here,"
                    f" run {' or '.join(f'git fetch origin {n}' for n in names)}, for the name that origin holds")
KIT_REF, kit_ref_note = kit_ref() if not BASE_REFUSED else ("HEAD", None)
if kit_ref_note: print(kit_ref_note)
KIT_OFF_SINCE, kit_notes = review_evidence.kit_state(KIT_REF, ROOT) if not BASE_REFUSED else (None, [])
for n_ in kit_notes: print(n_)
if KIT_OFF_SINCE:
    print(f"kit off since {KIT_OFF_SINCE} ([kit] off = true in sdd/sdd.toml on {KIT_REF})" + (": the check passes without checking" if CHECK else ""))
    if CHECK and not REPLAY_UNIT: sys.exit(0)

# 1. Repository
h("Repository")
for p_ in sdd_config.PROBLEMS: fail(f"configuration: {p_}")
CFG_PROBLEMS, CFG_NOTES = sdd_config.check_values(CFG, sdd_config.missing_keys(sdd_config.PROBLEMS))
for p_ in CFG_PROBLEMS + sdd_config.verify_paths(CFG, ROOT): fail(f"configuration: {p_}")
# repository.legacy_tip must name a commit HEAD descends from, or the secret scan's range breaks (N-M1, review 6053628761)
LEGACY_TIP = CFG["repository"]["legacy_tip"]
if LEGACY_TIP and re.fullmatch(r"[0-9a-f]{7,40}", LEGACY_TIP) and git("rev-parse", "--verify", "-q", "HEAD"):
    shallow = git("rev-parse", "--is-shallow-repository") == "true"
    if git("cat-file", "-e", f"{LEGACY_TIP}^{{commit}}") is None: problem = "is not a commit in this repository"
    elif git("merge-base", "--is-ancestor", LEGACY_TIP, "HEAD") is None: problem = "is not an ancestor of HEAD"
    else: problem = None
    if problem: (warn if shallow else fail)(f"configuration: repository.legacy_tip {LEGACY_TIP} {problem}" + (" (shallow clone: not decided)" if shallow else ""))
# a project that pins a kit release ([kit] set; never the kit's own repository, where it is empty) should run it: the
# note kit.py install leaves in .sdd/kit/.installed names the release installed there (a warning: CI installs first)
KIT_PIN = CFG["kit"]
if KIT_PIN["package"] and not sdd_config.kit_problems(KIT_PIN):
    kit_dir = ROOT / ".sdd/kit"
    try: kit_rec = json.loads((kit_dir / ".installed").read_text(encoding="utf-8"))
    except (OSError, ValueError): kit_rec = None
    def kit_name(r): return f"{r.get('version') or '?'} (sha256 {str(r.get('sha256') or '?')[:12]}, {r.get('package') or '?'})"
    if not kit_dir.is_dir(): have = "missing"
    elif not isinstance(kit_rec, dict): have = "not a recorded install (no readable .installed)"
    elif any(kit_rec.get(k) != KIT_PIN[k] for k in ("package", "version", "sha256")): have = kit_name(kit_rec)
    else: have = None
    if have: warn(f"the installed kit (.sdd/kit) is {have}, the pin is {kit_name(KIT_PIN)}: run python3 sdd/kit.py install")
    for drift in sdd_config.scaffold_drift(CFG, ROOT): warn(drift)   # audit4-F132; sdd_init.py verify fails the same
branch = git("rev-parse", "--abbrev-ref", "HEAD")
print("branch:", branch, "| HEAD:", git("log", "-1", "--format=%h %ad %s", "--date=format:%Y-%m-%d %H:%M"))
up = git("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}")   # shown; git is given UP_REF, fully qualified
UP_REF = git("rev-parse", "--symbolic-full-name", "@{u}") if up else None   # a tag of the same short name never stands in (review round 4, H-2)
if up and not UP_REF: up = None
if up:
    ab = (git("rev-list", "--left-right", "--count", f"HEAD...{UP_REF}") or "").split()
    if len(ab) == 2: print(f"upstream {up}: {ab[0]} unpushed, {ab[1]} behind ({'fetched now' if '--fetch' in ARGS else 'as of last fetch; use --fetch'})")
else: print("upstream: none")
dirty = git("status", "--porcelain")
print("working tree:", "clean" if not dirty else "\n" + dirty)
if (ROOT / ".git/index.lock").exists(): warn(".git/index.lock present — a git process is running, or a stale lock left by a shell that cannot delete files")
print("recent commits:"); print(git("log", "-5", "--format=  %h %ad %s", "--date=format:%m-%d %H:%M") or "  (none)")
default = git("symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD")
if default and branch and default != f"origin/{branch}":
    note = CFG["repository"]["default_branch_note"]
    warn(f"origin's default branch is {default}: a fresh `git clone` checks out that branch, not {branch}" + (f" ({note})" if note else ""))

h("Repository map (derived)")
app_tree = (git("ls-tree", "-d", "--name-only", "HEAD", IMPL_DIR) or "") if IMPL_DIR else ""
migs = sorted(p.name for p in (ROOT / MIGRATIONS).glob("*.sql")) if MIGRATIONS and (ROOT / MIGRATIONS).exists() else []
if not IMPL_DIR: print("  implementation: none configured (implementation.dir)")
elif IMPL_DIR == ".":   # the whole repository is the implementation (DEC-115)
    print(f"  the whole repository: implementation ({len(migs)} migrations, latest {migs[-1] if migs else '—'}); last commit: {git('log', '-1', '--format=%h %ad', '--date=format:%Y-%m-%d') or '—'}")
elif app_tree or migs:
    print(f"  {IMPL_DIR}/: implementation ({len(migs)} migrations, latest {migs[-1] if migs else '—'}); last {IMPL_DIR}/ commit: {git('log', '-1', '--format=%h %ad', '--date=format:%Y-%m-%d', '--', IMPL_DIR) or '—'}")
else: print(f"  {IMPL_DIR}/: not present at HEAD")
wf = sorted(p.name for p in (ROOT / ".github/workflows").glob("*.yml")) if (ROOT / ".github/workflows").exists() else []
print("  CI workflows:", ", ".join(wf) if wf else "none")
print("  approved subject:", ", ".join(APPROVED_PATHS))
print("  living records:", "; ".join(filter(None, [f"{LIVING_PATHS[0]}/** (decisions, progress, standing register, annexes)" if LIVING_PATHS else "",
                                                  ", ".join(f"{p}/**" for p in LIVING_PATHS[1:])])) or "none configured")

# 2. Custody integrity (expected values from each acceptance record's frontmatter)
h("Custody integrity")
if not CFG["custody"]["baselines"]: print("no frozen baselines configured (custody.baselines)")
for bl in CFG["custody"]["baselines"]:
    ver, path, tag, mid = bl["version"], ROOT / bl["path"], bl.get("tag", ""), bl.get("marker_id") or "BASELINE-SDD-001"
    if not path.is_file():
        if bl.get("required"): fail(f"{path.relative_to(ROOT)} missing; STOP AND REPORT")
        else: print(f"baseline {ver}: not present")
        continue
    b = path.read_bytes(); head = b[:3000].decode("utf-8", "replace")
    status = re.search(r"^status:\s*(\S+)", head, re.M)
    exp_sha = re.search(r"accepted_subject_sha256:\s*([0-9a-f]{64})", head); exp_len = re.search(r"accepted_subject_bytes:\s*(\d+)", head)
    a = f"<!-- BEGIN ACCEPTED SUBJECT: {mid} {ver} -->\n".encode(); z = f"<!-- END ACCEPTED SUBJECT: {mid} {ver} -->".encode()
    if a in b and z in b and exp_sha and exp_len:
        s = b.split(a, 1)[1].split(z, 1)[0]
        ok = sha256(s) == exp_sha.group(1) and len(s) == int(exp_len.group(1))
        line = f"baseline {ver} ({status.group(1) if status else '?'}): frozen subject {len(s)} bytes sha256 {sha256(s)[:16]}… vs record → "
        if ok: print(line + "OK")
        else: fail(line + "MISMATCH; STOP AND REPORT")
        pins = [(k, str(bl[k]), v) for k, v in (("sha256", exp_sha.group(1)), ("bytes", exp_len.group(1))) if bl.get(k) not in (None, "")]
        for k, pinned, recorded in pins:   # the record's own frontmatter could be edited together with the subject
            if pinned != recorded: fail(f"baseline {ver}: record says {k} {recorded[:16]}, sdd/sdd.toml pins {pinned[:16]} — STOP AND REPORT")
    else: fail(f"baseline {ver}: markers or frontmatter fields missing; STOP AND REPORT")
    if tag: print(f"  custody tag {tag} →", (git("rev-parse", "--verify", "-q", f"{tag if tag.startswith('refs/') else 'refs/tags/' + tag}^{{commit}}") or "missing locally")[:8])
# DEC-155 (a), (d): records moved verbatim by records_archive.py, each file's SHA-256 in MANIFEST.md (custody like the
# baselines). The PRG rows of the progress archives precede progress.md's, in manifest order, for every check and view
# below; the dates of an archived standing change log count as the register's change log
archived, archived_log, moved_months = [], [], []   # moved_months: (File, First, Last, SHA-256) of each progress-*.md row
if MANIFEST.is_file():
    listed, sha_bad = 0, 0
    for line in MANIFEST.read_text(encoding="utf-8").splitlines():
        if not line.startswith("| ") or line.startswith("| File "): continue
        c = sdd_config.cells(line); listed += 1; f_ = ARCHIVE / c[0]
        if len(c) != 6 or not re.fullmatch(r"[0-9a-f]{64}", c[4]):
            fail(f"records archive: MANIFEST.md row {short(line, 80)!r} is not | File | Rows | First | Last | SHA-256 | Moved |"); continue
        if re.fullmatch(r"progress-\d{4}-\d\d\.md", c[0]): moved_months.append((c[0], c[2], c[3], c[4]))   # checked against the carry rows below
        if not f_.is_file(): sha_bad += 1; fail(f"records archive: {c[0]} is listed in MANIFEST.md but missing; STOP AND REPORT"); continue
        got = sha256(f_.read_bytes())
        if got != c[4]: sha_bad += 1; fail(f"records archive: {c[0]}: SHA-256 {got[:16]}… does not match MANIFEST.md {c[4][:16]}…; STOP AND REPORT")
        if re.fullmatch(r"progress-\d{4}-\d\d\.md", c[0]):
            rs = rows(f_, "PRG", 6); archived += rs; held = [str(len(rs)), rs[0][0] if rs else "-", rs[-1][0] if rs else "-"]
            if held != c[1:4]: fail(f"records archive: {c[0]} holds {held[0]} rows {held[1]} to {held[2]}, MANIFEST.md says {c[1]} rows {c[2]} to {c[3]}")
        elif re.fullmatch(r"standing-changelog-\d{4}-\d\d\.md", c[0]):
            archived_log += re.findall(r"^\| (\d{4}-\d\d-\d\d) \|", f_.read_text(encoding="utf-8"), re.M)
    print(f"Records archive ({MANIFEST.relative_to(ROOT).as_posix()}): {listed} file(s), {len(archived)} archived progress rows, "
          + ("SHA-256 OK" if not sha_bad else f"SHA-256 MISMATCH in {sha_bad} file(s); STOP AND REPORT"))

# 3. Logs
h("Decision log")
decs = rows(DECISIONS, "DEC", 5); prg = archived + rows(PROGRESS, "PRG", 6)   # DEC-155 (a): the archive first
print(f"{len(decs)} entries; latest:")
for i, c, _ in decs[-6:]: print(f"  {i} [{c[1].split(' (')[0][:22]}] {short(c[2])}")
for name, rs in (("DEC", decs), ("PRG", prg)):
    ids = [i for i, _, _ in rs]; dup = sorted({i for i in ids if ids.count(i) > 1}, key=num)
    if dup: fail(f"duplicate {name} ids (parallel sessions?) — renumber the later one before pushing: {dup}")
    gaps = [f"{name}-{n:03d}" for n in range(1, max((num(i) for i in ids), default=0)) if f"{name}-{n:03d}" not in ids]
    if gaps: warn(f"{name} id sequence has gaps: {gaps[:8]}{'…' if len(gaps) > 8 else ''}")
# DEC-155 (a), review 6236401287 M1: MANIFEST.md attests only to itself, so each moved month is pinned by its carry row in
# the append-only log (an edited, rehashed or removed month then means editing that row, which shows in the diff), and
# PRG ids increase across the archives, in manifest order, and the log (a swapped row or a reordered manifest fails)
carried = [(i, carry(c)) for i, c, _ in prg if carry(c)]
for i, x in carried:
    if x not in moved_months: fail(f"records archive: carry row {i} names {x[0]} ({x[1]} to {x[2]}, SHA-256 {x[3][:16]}…), which MANIFEST.md does not list identically; STOP AND REPORT")
for x in moved_months:
    if x not in {y for _, y in carried}: fail(f"records archive: MANIFEST.md lists {x[0]} ({x[1]} to {x[2]}, SHA-256 {x[3][:16]}…), but no carry row in the progress log names it identically; STOP AND REPORT")
if MANIFEST.is_file() or carried:
    back = [f"{i} after {j}" for (j, _, _), (i, _, _) in zip(prg, prg[1:]) if num(i) <= num(j)]
    if back: fail(f"records archive: PRG ids do not increase across the archives (manifest order) and the progress log: {', '.join(back[:8])}{'…' if len(back) > 8 else ''}; STOP AND REPORT")

# 4. Gate verdicts (tokens first, legacy phrase as fallback)
h("Gate verdicts")
verdicts = []
for i, c, line in decs:
    m = records_grammar.GATE_VERDICT.search(line)   # one pattern with sdd_docs.py
    if m: verdicts.append((i, m.group(1), m.group(2), m.group(3), c[1][:16], line)); continue
    m = records_grammar.GATE_VERDICT_OLD.search(line)   # em dash or hyphen (CO-01); one pattern with sdd_docs.py
    if m:
        sha = re.search(r"\b([0-9a-f]{40})\b", line)
        verdicts.append((i, m.group(1), m.group(2).lower(), sha.group(1) if sha else "?", c[1][:16], line))
if not verdicts: print("none recorded")
# the Gate 1 verdict words that approve, declared in records_grammar.py: an exact word, never a prefix ("approval" approves nothing)
GATE1_APPROVED = records_grammar.GATE1_APPROVED
for i, g, v, sha, t, _ in verdicts: print(f"  {i} Gate {g} {v} → {sha[:8]} ({t})")
approved = [sha for i, g, v, sha, t, _ in verdicts if g == "1" and v in GATE1_APPROVED and sha != "?"]
authorized = {}  # package id -> source
for i, g, v, sha, t, line in verdicts:
    if g == "1" and v in GATE1_APPROVED:
        for ids in re.findall(r"scope:([A-Za-z0-9,_-]+)", line):   # a row can have a token for each package, or one with a list
            for p in ids.split(","): authorized.setdefault(p.strip(), i)

# 5. Approved subject vs working tree (all approved paths, not a hard-coded file list)
h("Approved subject vs working tree")
if not approved: print("no approved package")
else:
    pkg = approved[-1]
    if git("cat-file", "-e", f"{pkg}^{{commit}}") is None: warn(f"approved commit {pkg[:8]} not available locally — fetch first (drift not checked)")
    else:
        changed = git("diff", "--name-status", pkg, "--", *APPROVED_PATHS)
        if changed:   # C-13
            fail(f"approved content EDITED since Gate 1 ({pkg[:8]}):\n" + "\n".join("   " + l for l in sdd_config.git_lines(changed))
                 + f"\n  → a NEW REVISION: it needs renewed Gate 1 before it governs work. Living records/annexes ({', '.join(p.removeprefix('sdd/') + '/' for p in LIVING_PATHS)}) may change freely.")
        else: print(f"  unchanged since Gate 1 ({pkg[:8]}) across: {', '.join(APPROVED_PATHS)}")
        print("  note: approved files keep the frontmatter they had when hashed (they may still say 'draft'); approval state is the gate rows above, not the file header")

# 6. Standing register — what is in force, kept by hand, coverage enforced here
h("Standing register (sdd/records/standing.md)")
if not STANDING.is_file(): fail("sdd/records/standing.md missing — every DEC id must be registered there as in force, superseded or historical")
else:
    st = STANDING.read_text(encoding="utf-8")
    reg = set(re.findall(r"\bDEC-\d+\b", st)); log_ids = {i for i, _, _ in decs}
    missing = sorted(log_ids - reg, key=num); unknown = sorted(reg - log_ids, key=num)
    print(f"  registered: {len(log_ids & reg)}/{len(log_ids)} decisions")
    if missing: fail(f"decisions not in the standing register (add them as in force, superseded or historical): {missing}")
    if unknown: warn(f"standing register cites ids the log does not have: {unknown}")
    for m in records_grammar.AUTHORIZED_PACKAGES.finditer(st):
        for p in sdd_config.package_ids(m.group(1)): authorized.setdefault(p, m.group(2))
    # DEC-155 (d): once the change log is archived (its heading and a pointer line stay), the later of the file's last
    # commit and the archived log's latest row
    upd = re.findall(r"^\| (\d{4}-\d\d-\d\d) \|", st, re.M) or sorted(filter(None, [git("log", "-1", "--format=%cs", "--", STANDING.relative_to(ROOT).as_posix()), *archived_log]))
    print("  last register change:", upd[-1] if upd else "(no change-log rows)")
    print("  → read it after this output; it replaces reading the whole decision log on arrival")
if authorized: print("  authorized work packages:", ", ".join(f"{p} ({src})" for p, src in sorted(authorized.items())))

# 7. Task board — every task in the approved tasks file against the progress log
h("Task board (tasks.md × progress.md)")
task_status = {}
staging_ok = {}   # task id -> PRG id of a later row closing its staging check (resolves:<T-ID>-staging)
for i, c, line in prg:
    for m in re.finditer(r"resolves:(" + TID + r")-staging(?![\w-])", line): staging_ok[m.group(1)] = i
for i, c, line in prg:
    for m in re.finditer(r"task:(T-[A-Z]+\d*-\d+[a-z]?)(?![\w-])", c[2]):
        task_status[m.group(1)] = (c[3], i, c[1][:10])  # latest row wins
packages = []  # (package ids in heading, [(task id, row text)])
if TASKS.is_file():
    cur = None
    for line in TASKS.read_text(encoding="utf-8").splitlines():
        if line.startswith("## "):
            pk = sdd_config.package_ids(line)
            cur = (pk, line.strip("# ").strip(), []); packages.append(cur)
        m = re.match(r"^\| (T-([A-Z]+\d*)-\d+[a-z]?) \|", line)
        if m and cur is not None: cur[2].append((m.group(1), m.group(2), line))
    def tstate(tid, text):
        if tid in task_status:
            s, i, d = task_status[tid]
            if tid in staging_ok and num(staging_ok[tid]) > num(i) and re.search(r"staging", s, re.I) and re.search(r"pending", s, re.I):
                s = f"reported complete — staging check passed ({staging_ok[tid]})"
            return s, f"{i} {d}"
        if re.search(r"\*\*done", text): return "done (recorded in tasks.md)", "approved text"
        if re.search(r"\*\*in progress", text): return "in progress (recorded in tasks.md)", "approved text"
        if re.search(r"\*\*proposed in", text): return "proposed in architecture.md — approved at Gate 1", "approved text"
        if re.search(r"\*\*drafted in", text): return "drafted (annex) — not complete", "approved text"
        return "not started", "no progress row"
    total = started = 0
    for pk, heading, tasks in packages:
        if not tasks: continue
        states = [(tid, letters, *tstate(tid, text)) for tid, letters, text in tasks]
        total += len(states); started += sum(1 for s in states if s[2] != "not started")
        def pkg_for(prefix):
            """Package of a task: T-GUI01-01 → SDD-GUI-01, T-AIPORT01-02 → SDD-AI-PORT-01, T-GATE201-01 → SDD-GATE2-01,
            T-GOD-02 → SDD-GOD-01. Exact key+number first, then the key alone, then the key without trailing digits."""
            keys = [(p, *re.fullmatch(PKG, p).groups()) for p in pk]
            for want in (lambda k, n: k + n == prefix, lambda k, n: k == prefix, lambda k, n: k == re.sub(r"\d+$", "", prefix)):
                for p, k, n in keys:
                    if want(k.replace("-", ""), n): return p
            return pk[0] if pk else "?"
        auth = {pkg_for(s[1]) for s in states}
        auth_txt = "; ".join(f"{p}: authorized by {authorized[p]}" if p in authorized else f"{p}: no gate names this package" for p in sorted(auth))
        untouched = all(s[2] == "not started" for s in states)
        print(f"  {short(heading, 90)}  [{auth_txt}]")
        if untouched and not ALL and not (auth & set(authorized)):
            print(f"     {len(states)} tasks, none started"); continue
        for tid, letters, s, src in states: print(f"     {s:48} {tid}  ({src})")
    print(f"  {started}/{total} tasks have any recorded status; the rest are not started. Reported completion is a report, never acceptance: only a Gate 2 accepts.")   # C-15
else: warn("sdd/tasks/tasks.md missing — no task board")

# 8. Open items and direction (tokens across both logs, processed in order so an item can be re-opened)
h("Open items (pending: not yet resolves:)")
state, opened, ever_resolved = {}, {}, set()
TOKEN = records_grammar.OPEN_ITEM_TOKEN   # the open-item grammar of records_grammar.py, shared with the other records tools
# REC-AUDIT-005 tools-ci-1#3: both logs replayed in row-time order (an unreadable time last, as NOW; ties keep decisions
# then progress, file order), the one order the open-items list, the standing-register check and 9e all read
IN_TIME = [r for *_, r in sorted(((when(c[1]) or NOW), n_, (i, c, line)) for n_, (i, c, line) in enumerate(decs + prg))]
for i, c, line in IN_TIME:
    for m in TOKEN.finditer(line):
        k = m.group(2)
        if m.group(1) == "pending":
            if not state.get(k): opened[k] = (i, c[1], c[2])   # (re-)opened here
            state[k] = True
        else: state[k] = False; ever_resolved.add(k)
resolved_ids = ever_resolved
open_items = [k for k in dict.fromkeys(m.group(2) for _, _, line in decs + prg for m in TOKEN.finditer(line)) if state.get(k)]   # listed in first mention, file order
for k in open_items:
    i, t, subj = opened[k]; age = when(t)
    age_txt = f"{(NOW - age).days}d" if age else "?"
    variants = sorted(r for r in resolved_ids if r.startswith(k + "-") or r.startswith(k + "."))
    extra = f"  ← a variant id was closed ({', '.join(variants)}): confirm {k} is really still open" if variants else ""
    print(f"  {k:28} open {age_txt:>4}  since {i} — {short(subj, 70)}{extra}")
if not open_items: print("  none tagged")
# LSN-023, DEC-191: an item marked readback:<id> closes only on read-back output, so from enforcement.readback_from_prg on
# (0 = off) the row that resolves it names its source, readback-source:screenshot|api|cli, and cites that output
READBACK = CFG["enforcement"]["readback_from_prg"]
if READBACK:
    # rows in time order (their real times, zone included), so a marker counts only from the minute it is written in; every
    # marker of a minute counts for every row of that minute, whichever log it is in. A progress row is held from its number,
    # a decision row from the cut-over row's time, and when either time cannot be read it is held (2026-11 local reviews;
    # PR #406 review 5729099372 L1, L2)
    FAR = datetime.datetime.max.replace(tzinfo=datetime.timezone.utc)
    start = next((when(c[1]) for i, c, _ in prg if num(i) == READBACK), None)
    SOURCE = re.compile(r"(?<![\w-])readback-source:(?:screenshot|api|cli)(?![\w-])")
    MARK = re.compile(r"(?<![\w-])readback:([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)")
    minute = lambda r: when(r[1][1]) or FAR
    # a row whose time cannot be read cannot be placed, so its markers count from the start (strict, local review L3)
    marked = {k for i, c, line in decs + prg if when(c[1]) is None for k in MARK.findall(line)}
    # within a minute the progress rows go in their own order, and a decision row's markers count from the minute's start:
    # the two logs cannot be ordered inside one minute, so a decision there never lets a progress row close an item plainly
    for _, group in itertools.groupby(sorted(decs + prg, key=lambda r: (minute(r), not r[0].startswith("PRG-"), num(r[0]))), key=minute):
        group = list(group)
        for i, _, line in group:
            if not i.startswith("PRG-"): marked.update(MARK.findall(line))
        for i, c, line in group:
            marked.update(MARK.findall(line))
            held = num(i) >= READBACK if i.startswith("PRG-") else start is None or (when(c[1]) or FAR) >= start
            closes = [m.group(2) for m in TOKEN.finditer(line) if m.group(1) == "resolves"]
            if held and not SOURCE.search(line):
                for k in closes:
                    if k in marked:
                        fail(f"{i} resolves {k}, which needs a read-back (readback:{k}), without readback-source:screenshot|api|cli and the output it cites (DEC-191, LSN-023)")
            # a resolve ends the marker, unless the same row re-opens the item with it (PR #406 review L4)
            # re-opened means a pending:<id> after the row's last resolves:<id>, as the open-items pass reads it (PR #407 review L1)
            last = {}
            for m in TOKEN.finditer(line): last[m.group(2)] = m.group(1)
            reopened = {k for k, kind in last.items() if kind == "pending"} & set(MARK.findall(line))
            marked -= {k for k in closes if k not in reopened}
# REC-AUDIT-004 F-016: the standing register must not call an item open that the ledger has closed (resolved and not
# re-opened): "(open: <id>, <id>)" in the text, or an id in the first cell of a section 6 row (open decisions). A
# warning while the register's last change-log row is older than enforcement.standing_open_from, a failure from it on
if STANDING.is_file():
    OPEN_FROM = CFG["enforcement"]["standing_open_from"]
    if OPEN_FROM and not re.fullmatch(r"\d{4}-\d\d-\d\d", OPEN_FROM):
        fail(f"configuration: enforcement.standing_open_from = {OPEN_FROM!r} is not a date YYYY-MM-DD")
    st_lines = STANDING.read_text(encoding="utf-8").splitlines()
    # the date is the latest row of the change log only, so a table row elsewhere or an appended back-dated row does
    # not move it (review 6130228167 lows)
    log_at = next((n_ for n_, l_ in enumerate(st_lines) if re.match(r"## Change log\b", l_)), len(st_lines))
    log_dates = [m.group(1) for l_ in st_lines[log_at:] for m in [re.match(r"\| (\d{4}-\d\d-\d\d) \|", l_)] if m] + archived_log   # DEC-155 (d)
    st_enforced = not OPEN_FROM or bool(log_dates and max(log_dates) >= OPEN_FROM)
    closed_by = {}   # id -> the row that last resolved it
    for i, c, line in IN_TIME:
        for m in TOKEN.finditer(line):
            if m.group(1) == "resolves": closed_by[m.group(2)] = i
    ID_ = r"`?([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)`?"
    section = None
    for n_, l_ in enumerate(st_lines, 1):
        if l_.startswith("## "): section = re.match(r"## (\d+)\.", l_).group(1) if re.match(r"## (\d+)\.", l_) else None
        # sections 1-7 say what is in force; section 8 and the change log are history and keep what they said
        if section not in ("1", "2", "3", "4", "5", "6", "7"): continue
        said = []
        for m in re.finditer(r"\bopen:\s*" + ID_ + r"((?:\s*,\s*" + ID_ + r")*)", l_):
            said += [m.group(1)] + re.findall(ID_, m.group(2))
        if section == "6" and l_.startswith("| ") and not re.match(r"\|\s*(?:Id\b|-)", l_):
            said += [x.strip(" `") for x in l_.split("|")[1].split(",")]   # an id cell holds no pipe
        for k in dict.fromkeys(said):
            if k in closed_by and not state.get(k):
                (fail if st_enforced else warn)(f"{STANDING.relative_to(ROOT)} calls {k} open (line {n_}), but {closed_by[k]} resolved it"
                                                 " — write it as done with that row" + ("" if st_enforced else
                                                 f" (a failure once the register's change log reaches enforcement.standing_open_from {OPEN_FROM})"))
if SPEC is not None and SPEC.is_file():
    spec_text = SPEC.read_text(encoding="utf-8")
    m = re.search(r"Still open:(.*?)\n\n", spec_text, re.S)
    sec = re.findall(r"^## (\d+)\.", spec_text[: m.start()], re.M) if m else []
    if m: print(f"  (spec {'§' + sec[-1] if sec else '“Still open:”'} as frozen at Gate 1 — may be stale; the token ledger above is authoritative:", short(m.group(1).strip(), 220) + ")")

h("Untracked caveats (heuristic: a caveat in prose with no pending: token in the same row)")
handled = {m for _, _, line in prg for m in re.findall(r"caveat:(PRG-\d+)\b", line)}  # a later row took the caveat over
cav = 0
STRONG = re.compile(r"not in scope|has no page|returns? 404|\bTODO\b|follow-up needed", re.I)   # flagged even when the row opens other items
for i, c, line in prg:
    if carry(c): continue   # records_archive.py's carry row: its notes list open ids, not prose (DEC-155 (a))
    caveat = "(" in c[3] or re.search(r"\b(deferred|revisit)\b", c[5], re.I)
    opens = any(m.group(1) == "pending" for m in TOKEN.finditer(line))   # section 8's grammar: "no-pending:x" opens nothing
    strong = bool(STRONG.search(c[2] + " " + c[5])) and i not in handled and not opens   # a row that opens an item tracks its own caveat
    if strong or (caveat and not opens and i not in handled):
        cav += 1; print(f"  {i} [{c[3][:40]}] {short(c[2], 60)} — {short(c[5], 80)}")
        # LSN-003: a strong caveat (not in scope, no page, 404, TODO, follow-up needed) on an enforced row fails until a
        # later row takes it over (caveat:<PRG-id> with pending:<id>) or states it closed (caveat:<PRG-id>)
        if strong and num(i) >= ENFORCE_PRG:
            fail(f"{i} states a caveat ({STRONG.search(c[2] + ' ' + c[5]).group(0)!r}) that no item tracks — open it in a later row (caveat:{i} pending:<id>) or state it closed (caveat:{i})")
if not cav: print("  none found")
else: print("  → each is either tokenized in a new row (caveat:<PRG-id> pending:<id>) or stated closed (caveat:<PRG-id>); prose alone is not tracked")

# 8a. Roles and approvers (sdd/sdd.toml [roles], [review]): shown on arrival, checked against the records.
h("Roles and approvers (sdd/sdd.toml)")
ROLES, REVIEW = CFG["roles"], CFG["review"]
print(f"  designated approver: {ROLES['approver'] or '(not set)'}; evidence reviewer: {ROLES['evidence_reviewer'] or '(not set)'}")
print(f"  GOD role holders: {', '.join(ROLES['god']) or 'none'}")
print(f"  approvers (GitHub): {', '.join(REVIEW['approvers']) or 'any account other than the author'}; "
      f"exempt from approval: {', '.join(REVIEW['approval_optional_authors']) or 'nobody'}")
print(f"  agent sessions' GitHub account: {ROLES['agent_account'] or '(not set)'}")   # C-37 v0.11; checked by check_values
for n_ in CFG_NOTES: print("  note:", n_)
for f_ in ROLES["former"]: print(f"  former {f_['role']}: {f_['name']} (until {f_['until']})")
def held_by(role, cell, t):
    """True when the row's author cell names, as a whole name, the current holder of `role` (approver or god), or a
    former holder ([[roles.former]]) whose `until` is not before the row's time `t` (M1 and L1 of the review on PR #271)."""
    names = sdd_config.signers(cell, signing_only=True)
    norm = lambda n: " ".join(n.split()).casefold()
    current = [ROLES["approver"]] if role == "approver" else ROLES["god"]
    if any(n.strip() and norm(n) in names for n in current): return True
    return any(f["role"] == role and norm(f["name"]) in names and t and sdd_config.parse_time(f["until"]) and t <= sdd_config.parse_time(f["until"])
               for f in ROLES["former"])
# A GOD holder acting as the approver (REQ-MERGE-06, plan §31 "A GOD holder acting as Stephen" item 2; T-MERGE01-19). A
# holder is an entry of roles.god other than the approver (sdd_config.holders()); its rows carry the plain label
# "<holder> for <approver>" in the actor cell. Each check of a holder acts only when roles.god lists a holder, so a
# project that lists only its approver sees no change. The grant, renewal and revocation tokens (Q28 A, DEC-503) are
# read only on decision rows whose actor cell names the approver with no holder label. A roles.god entry matches a
# token's <login> as exact text, case ignored.
GOD_TOKEN = re.compile(r"(?<![\w-])god-(grant|renew|revoke):(" + sdd_config.LOGIN.pattern + r")(?![\w-])")
HOLDERS = sdd_config.holders(ROLES)
FORMER_HOLDERS = [f for f in ROLES["former"] if f["role"] == "god" and str(f["name"]).strip()
                  and sdd_config.person(f["name"]) != sdd_config.person(ROLES["approver"])]
GOD_TOKENS = {}   # login, casefolded -> [(kind, row id, row time, position in decs)] in log order
if HOLDERS or FORMER_HOLDERS:
    labels_ = list(HOLDERS) + [f["name"] for f in FORMER_HOLDERS]
    for k_, (i, c, line) in enumerate(decs):
        if not sdd_config.names_approver_unlabelled(c[3], ROLES["approver"], labels_): continue
        for m in GOD_TOKEN.finditer(line): GOD_TOKENS.setdefault(m.group(2).casefold(), []).append((m.group(1), i, when(c[1]), k_))
_ADDED_BY = {}
def added_by(dec_id):
    """The oldest commit that adds the decision row `dec_id` to the decision log (git log -S). None when git cannot
    find it: no history, or no commit adds it."""
    if dec_id not in _ADDED_BY:
        added = git("log", "--reverse", "--format=%H", "-S", f"| {dec_id} |", "--",
                    DECISIONS.relative_to(ROOT).as_posix())
        _ADDED_BY[dec_id] = added.split()[0] if added else None
    return _ADDED_BY[dec_id]
_PRG_ANCHOR = {}
def prg_anchor(dec_id):
    """The highest progress row number in the progress log at the parent of the commit that added the decision row
    `dec_id` (git log -S, oldest first). Progress row ids have no gaps, so each row with a higher number came after the
    event. 0 when that commit has no parent in this clone (the root, or a shallow boundary). None when git cannot place
    the row: no history, or no commit adds it (fail closed for the caller)."""
    if dec_id not in _PRG_ANCHOR:
        n = None
        added = added_by(dec_id)
        if added:
            parent = git("rev-parse", "--verify", "-q", added + "^")
            text = git("show", f"{parent}:{PROGRESS.relative_to(ROOT).as_posix()}") if parent else ""
            if text is not None: n = max((int(m) for m in re.findall(r"(?m)^\| PRG-(\d+) \|", text)), default=0)
        _PRG_ANCHOR[dec_id] = n
    return _PRG_ANCHOR[dec_id]
def rows_since(dpos, t, dec_id):
    """The ids of the rows after an event. The position in the log places a row, not the time that the row states
    (round 3 security review, S-1 and S-2). The event is the decision row `dec_id` at position `dpos` of decs, with the
    time `t`. The set holds each decision row after that position. It also holds each progress row with a number higher
    than prg_anchor(). These are the rows written after the parent of the event's commit. When git cannot place the
    event, the set holds every progress row (fail closed). The time is an extra condition. The set also holds each
    progress row from the first progress row dated at or after `t`. It holds each progress row whose time cannot be
    read. When `t` cannot be read, or no progress row is dated at or after it, it holds every progress row."""
    out = {i for i, _, _ in decs[dpos + 1:]}
    anchor = prg_anchor(dec_id)
    first = next((k_ for k_, (_, c, _) in enumerate(prg) if t and when(c[1]) and when(c[1]) >= t), None)
    return out | {i for k_, (i, c, _) in enumerate(prg)
                  if anchor is None or num(i) > anchor or first is None or k_ >= first or not when(c[1])}
def ids_at(rev, path, prefix):
    """The highest row number with `prefix` (DEC or PRG) in the log `path` at commit `rev`: 0 when the file is not there
    at `rev`. None when git cannot read the commit."""
    if git("rev-parse", "--verify", "-q", f"{rev}^{{commit}}") is None: return None
    text = git("show", f"{rev}:{path.relative_to(ROOT).as_posix()}")
    return max((int(m) for m in re.findall(rf"(?m)^\| {prefix}-(\d+) \|", text or "")), default=0)
def former_move_anchor(name, since=None):
    """(highest DEC number, highest PRG number) at the parent of the oldest commit whose sdd/sdd.toml lists `name` in
    [[roles.former]] with role god and not in [roles] god. This commit is the end of a grant with no god-revoke: row
    (an end by non-renewal, AGENTS.md "The end"). With `since` (a commit), only the commits after it are read. (0, 0)
    when that commit has no parent in this clone. None when git cannot place the move (fail closed)."""
    rel = sdd_config.CONFIG_FILE.relative_to(ROOT).as_posix() if sdd_config.CONFIG_FILE.is_relative_to(ROOT) else None
    # git reads -G as a POSIX pattern: only a name of letters, digits, spaces, dots and "-" is given as it is. The case
    # of the name is ignored (-i), as person() ignores it.
    plain = re.fullmatch(r"[A-Za-z0-9 .-]+", name) and not name.startswith("-")
    span = [f"{since}..HEAD"] if since else []
    listed = (git("log", "--reverse", "--format=%H", "-i", "-G", name.replace(".", "[.]"), *span, "--", rel)
              if rel and plain else None)
    who = sdd_config.person(name)
    for c_ in (listed or "").split():
        try:
            roles = sdd_config.loads(git("show", f"{c_}:{rel}") or "").get("roles", {})
        except Exception:
            continue
        former = roles.get("former", []) if isinstance(roles, dict) else []
        if (any(isinstance(e, dict) and e.get("role") == "god" and sdd_config.person(str(e.get("name", ""))) == who
                for e in (former if isinstance(former, list) else []))
                and who not in {sdd_config.person(h) for h in sdd_config.holders(roles)}):
            parent = git("rev-parse", "--verify", "-q", c_ + "^")
            if not parent: return 0, 0
            d_, p_ = ids_at(parent, DECISIONS, "DEC"), ids_at(parent, PROGRESS, "PRG")
            return None if d_ is None or p_ is None else (d_, p_)
    return None
def latest_until(name):
    """The [[roles.former]] god entry of `name` (person()) with the latest `until` that can be read, else None."""
    entries = [(u, f) for f in FORMER_HOLDERS if sdd_config.person(f["name"]) == sdd_config.person(name)
               if (u := sdd_config.parse_time(f["until"]))]
    return max(entries, key=lambda e: e[0])[1] if entries else None
def former_end(name):
    """The ids of the rows after the end of the latest grant of the former holder `name`. The end is the latest
    god-revoke: row after its latest god-grant: row (rows_since()). With no such row (an end by non-renewal), the end
    is the commit that moved it into [[roles.former]] (former_move_anchor()), read only in the commits after the commit
    of that grant row. The set then holds each decision row and each progress row with a higher number than the parent
    of the move commit held. As an extra condition, it holds the progress rows from the first one dated at or after the
    latest `until` of the name. When git cannot place the end, the set holds each row (fail closed)."""
    tokens = GOD_TOKENS.get(name.casefold(), [])
    grants = [r for r in tokens if r[0] == "grant"]
    grant = grants[-1] if grants else None
    revokes = [r for r in tokens if r[0] == "revoke" and (grant is None or r[3] > grant[3])]
    if revokes: return rows_since(revokes[-1][3], revokes[-1][2], revokes[-1][1])
    since = added_by(grant[1]) if grant else None
    moved = former_move_anchor(name, since) if since or not grant else None
    if moved is None: return {i for i, _, _ in decs + prg}
    t = sdd_config.parse_time(latest_until(name)["until"]) if latest_until(name) else None
    first = next((k_ for k_, (_, c, _) in enumerate(prg) if t and when(c[1]) and when(c[1]) >= t), None)
    return ({i for i, _, _ in decs if num(i) > moved[0]}
            | {i for k_, (i, c, _) in enumerate(prg)
               if num(i) > moved[1] or first is None or k_ >= first or not when(c[1])})
# The rows after the end of the latest grant of each former holder, by its name (person()).
FORMER_LATE = {}
for f in FORMER_HOLDERS:
    if (who_ := sdd_config.person(f["name"])) not in FORMER_LATE: FORMER_LATE[who_] = former_end(f["name"])
def former_label(cell):
    """The [[roles.former]] god entry other than the approver whose label "<holder> for <approver>" the actor cell `cell`
    carries, else None."""
    for f in FORMER_HOLDERS:
        if sdd_config.holder_label(cell, ROLES["approver"], [f["name"]]): return f
    return None
def holder_of(cell, t=None, row=None):
    """The holder whose label "<holder> for <approver>" the actor cell `cell` carries, else None. A current holder of
    roles.god counts at any time. A former holder ([[roles.former]], role god) counts only when both of these are true:
    the row's time `t` is not after the `until` of one of its [[roles.former]] entries, as in held_by(); and the row
    `row` (its id) is not after the end of its latest grant (FORMER_LATE). That end is the latest god-revoke: row after
    the latest god-grant: row, or, with no such row, the commit that moved it into [[roles.former]] (former_end()).
    With no time, no row id, or no `until` that can be read, a former holder does not count (fail closed). This is the
    analyst reading P of M-2, round 3 of T-MERGE01-19. It is now the rule of REQ-MERGE-06 (spec v0.39) and plan v0.44
    section 31 item 2."""
    if HOLDERS and (h_ := sdd_config.holder_label(cell, ROLES["approver"], HOLDERS)): return h_
    f = former_label(cell)
    if not f or not t or row is None or row in FORMER_LATE[sdd_config.person(f["name"])]: return None
    covers = any(sdd_config.person(e["name"]) == sdd_config.person(f["name"])
                 and (u := sdd_config.parse_time(e["until"])) and t <= u for e in FORMER_HOLDERS)
    return f["name"] if covers else None
# the review a holder's gate verdict row names (DEC-499 Q5 B): kind and identity are single tokens, then the reviewed
# commit, the SHA-256 of the report and the three counts
HOLDER_REVIEW = re.compile(r"review: (\S+) (\S+) reviewed:([0-9a-f]{40}) sha256:([0-9a-f]{64}) findings: (\d+) high, (\d+) medium, (\d+) low")
HOLDER_REVIEW_FORM = "review: <kind> <identity> reviewed:<40-hex SHA> sha256:<64-hex> findings: 0 high, 0 medium, 0 low"
_EVIDENCE_HASHES = []
def evidence_hashes():
    """The SHA-256 of each regular file under the evidence directory ([evidence] dir), read once. A symlink is not read."""
    if not _EVIDENCE_HASHES:
        found = set()
        top = ROOT / CFG["evidence"]["dir"]
        for d, dirs, files in os.walk(top):
            for name in files:
                p = Path(d) / name
                if p.is_file() and not p.is_symlink(): found.add(sha256(p.read_bytes()))
        _EVIDENCE_HASHES.append(found)
    return _EVIDENCE_HASHES[0]
def holder_verdict_problem(line):
    """None when a holder's gate verdict row names an independent review of its exact subject in the form
    HOLDER_REVIEW_FORM: the verdict's subject is a prefix of the reviewed SHA, a file under the evidence directory has the
    SHA-256, and the three counts are 0. Else what is missing. The form only, never the report's content (C-36)."""
    gv = records_grammar.GATE_VERDICT.search(line)
    if not gv: return "the token form gate:<1|2> verdict:<word> subject:<commit>"
    whys = []
    for m in HOLDER_REVIEW.finditer(line):
        if not m.group(3).startswith(gv.group(3)): whys.append(f"a review of its subject {gv.group(3)} (reviewed:{m.group(3)[:12]})"); continue
        if (m.group(5), m.group(6), m.group(7)) != ("0", "0", "0"): whys.append(f"a review with no finding ({m.group(5)} high, {m.group(6)} medium, {m.group(7)} low)"); continue
        if m.group(4) not in evidence_hashes(): whys.append(f"a report under {CFG['evidence']['dir']}/ with SHA-256 {m.group(4)[:12]}"); continue
        return None
    return whys[0] if whys else f"`{HOLDER_REVIEW_FORM}`"
if ROLES["approver"].strip():
    for i, c, line in decs:
        if not re.search(r"gate:[12]\s+verdict:", line): continue
        holder = holder_of(c[3], when(c[1]), i)
        if holder:   # DEC-499 Q5 B: a holder's verdict only with an independent review of the exact subject, no finding
            why = holder_verdict_problem(line)
            if why: fail(f"{i} records a gate verdict of {holder} for {ROLES['approver']} without {why} (REQ-MERGE-06, Q5 B)")
            continue
        if num(i) >= ENFORCE_DEC and not held_by("approver", c[3], when(c[1])):
            fail(f"{i} records a gate verdict not signed by the designated approver {ROLES['approver']} (roles.approver, or a"
                 f" [[roles.former]] approver at that time) — its author cell reads {short(c[3], 60)!r}")

# A former holder (M-2, round 3 of T-MERGE01-19): a row that carries the label of a [[roles.former]] god entry counts
# only up to its `until`, and only when it is in the log before the end of its latest grant (former_end()). A later
# row, or a row whose time or `until` cannot be read, fails.
for i, c, line in decs + prg:
    k_ = 3 if i.startswith("DEC") else 4
    by = c[k_] if len(c) > k_ else ""
    f = former_label(by)
    if f and not holder_of(by, when(c[1]), i):
        until_ = (latest_until(f["name"]) or f)["until"]   # the latest `until` of the name, as former_end() reads it
        fail(f"{i} carries the label {f['name']} for {ROLES['approver']}, but {f['name']} held roles.god only until "
             f"{until_} ([[roles.former]]); a row after that time, a row after the end of the grant (its "
             f"god-revoke:{f['name']} row, or the commit that moved it into [[roles.former]]), or a row with a time "
             "that cannot be read, does not count (REQ-MERGE-06)")

# The grant of GOD to a holder (REQ-MERGE-06): each holder of roles.god needs a god-grant: row, and its latest
# god-grant:, god-renew: or god-revoke: row is not a god-revoke: row. On arrival, each row of a holder since its latest
# god-grant: row is listed (a renewal does not restart the list; a row of the holder cannot shorten it). The list goes
# by position in the log, not by the time a row states (round 3, M-1; rows_since()). A back-dated row of the holder is
# listed too. With no progress row dated at or after the grant, each progress row of the holder is listed (S-2).
if HOLDERS:
    h("GOD holders other than the approver (REQ-MERGE-06)")
    for holder in HOLDERS:
        rows_ = GOD_TOKENS.get(holder.casefold(), [])
        grants = [r for r in rows_ if r[0] == "grant"]
        if not grants:
            fail(f"roles.god lists {holder}, but no decision row of the approver {ROLES['approver']} carries god-grant:{holder} (REQ-MERGE-06)")
            continue
        if rows_[-1][0] == "revoke":
            fail(f"roles.god lists {holder}, but its latest grant token row {rows_[-1][1]} is god-revoke:{holder} — move it to [[roles.former]] (REQ-MERGE-06)")
        _, gi, gt, gpos = grants[-1]
        name_re = re.compile(sdd_config.name_re(holder), re.I)
        since_ = rows_since(gpos, gt, gi)
        mine = [(i, c) for i, c, _ in decs + prg if i in since_
                and name_re.search(c[3] if i.startswith("DEC") else c[4] if len(c) > 4 else "")]
        print(f"  {holder}: granted by {gi} ({str(gt)[:16]}); {len(mine)} row(s) of the holder since then:")
        for i, c in mine: print(f"    {i} {c[1][:16]} {short(c[2], 100)}")

# 8b. GOD overrides (T-GOD-02): every recorded override is listed on arrival — none is silent (AC-34) — and must be
# recorded by a holder named in roles.god.
h("GOD overrides recorded (override:<rule>)")
# What counts as an override (T-GOD02-07 review round 3, L-3): on a decision row every `override:`, in any case and
# whatever precedes it (`Override:C-12` and `re-override:C-12` are overrides too); on a progress row `override:` in any
# case directly followed by a rule id, or followed by spaces or quotes and a constitution rule (`override: C-12`,
# "override: `C-12`", review round 4), since archived progress rows mention the token in prose (PRG-086, PRG-089,
# PRG-134, PRG-561: "`override:` token", "record_override: a"). The rule id: after override: and any spaces or quotes,
# a trailing full stop not part of it.
OVERRIDE = records_grammar.OVERRIDE
OVERRIDE_RULE = re.compile(r"[\s`'\"]*([A-Za-z0-9](?:[A-Za-z0-9_-]|\.(?=[A-Za-z0-9]))*)")
OVERRIDE_PRG = re.compile(r"override:(?=[A-Za-z0-9]|[\s`'\"]*C-\d)", re.I)
def overrides(i, line):
    """The rule ids (or "?" when none follows) of the overrides row `i` records."""
    return [(r.group(1) if (r := OVERRIDE_RULE.match(line, m.end())) else "?")
            for m in (OVERRIDE if i.startswith("DEC") else OVERRIDE_PRG).finditer(line)]
ovs = []
for i, c, line in decs + prg:
    for rule in overrides(i, line):
        sub = re.search(r"subject:([0-9a-f]{7,64})", line)
        ovs.append((i, rule, sub.group(1)[:12] if sub else "?", c[1][:16]))
        k_ = 3 if i.startswith("DEC") else 4
        by = c[k_] if len(c) > k_ else ""   # a malformed row (failed above) names nobody
        if not (held_by("god", by, when(c[1])) or holder_of(by, when(c[1]), i)):   # REQ-MERGE-06: "<holder> for <approver>"
            fail(f"{i} records override:{rule} but its author cell names no GOD holder (roles.god: {', '.join(ROLES['god']) or 'none'})")
if not ovs: print("  none recorded in the logs (GUI-recorded overrides live in the app's overrides table and its views)")
for i, rule, sub, t in ovs: print(f"  {i} {rule} overridden by GOD → subject {sub} ({t})")

# 8c. GOD rows of this repository (constitution v0.11 C-32, REQ-GOD-12, AC-87; T-GOD02-07), 0 = off. From the decision row
# enforcement.god_risks_from_dec names on, a decision row carrying override: (as 8b reads it), a one-person-mode gate
# verdict row included, states the risks: `risks:` and the statement, or the path and SHA-256 of the file holding it.
#
# The diff bound (review rounds 12 and 13, R1, M-1). The line rules below judge only the lines a change adds relative to
# its base (see god_base() below): the merge ref's first parent in the gate's pull-request run, github.event.before in its
# push run (HEAD for a tag's push, which adds no line), otherwise the merge-base with the working branch. When no ref of
# the working branch shares a commit with HEAD there is no base: the whole decision log from the cut-over line counts as
# added, and the progress rows dated at or after the cut-over row's time, or whose time cell does not parse, are judged
# (the rows before it are history). The cut-over line is the first decision row numbered the cut-over or later, past the
# last row when none is (the cut-over row not written yet).
# - Once the base holds the key, every line of the decision log the base holds stays byte for byte (one exception:
#   MASKED_ROW, DEC-550), and every added line is blank or a row starting exactly "| DEC-<ASCII digits> |", numbered
#   the cut-over or later, above every row before
#   it in the file and every row after it that the change does not add, its number in the form DEC-{n:03d}. The log is
#   append-only (the append-only rule, review rounds 14 and 15, AO, L-a): every added line, a blank one too, comes after
#   the last line (not blank) the base holds; a blank line is empty or holds only spaces and tabs. From the cut-over
#   line on an added row's time cell begins exactly "YYYY-MM-DD HH:MM" and a zone directly after it, "+HH", "+HHMM" or
#   "+HH:MM" ("-" too; the hours 00 to 14, the minutes 00 to 59, no digit or ":" directly after it), the form date
#   '+%Y-%m-%d %H:%M %z' prints (review rounds 14, 16 and 17, L-2, L1, M-1), and the row is dated no earlier than the
#   latest time of any row before it in the file (review round 15, M-D) and no later than the run's time plus 24 hours
#   (review round 16, L2; SDD_CHECK_NOW, a whole time cell in the same form, sets the run's time for the tests: any
#   other value fails the run, and the run warns, naming it, whenever it is set to a non-empty value, review rounds 17
#   and 18, L-1, L5). The pull-request run catches an out-of-order time only when it runs against the advanced base: a
#   green check run before a later-dated row merged can still merge, and only the push run then fails; the ruleset
#   setting "require branches to be up to date before merging" (or a merge queue) closes it (review round 17, L-4).
#   While the base does not hold the key (the adopting change) the same holds for the added lines from the cut-over line
#   on, every added line passes the line rules below (review round 13, L-4, L-6), and an added line before the cut-over
#   line carrying override: fails (review round 15, L-c).
# - Every judged line (an added decision line, a judged progress line) holds no whitespace but the space U+0020: a tab
#   or any other character of Unicode category Zs, Zl or Zp fails (review round 16, M1; a blank line is not judged). It
#   holds no character of Unicode category Cc (the ASCII controls and the C1 controls U+0080 to U+009F) and none of
#   category Cf (U+200B, U+200F, a bidi override or isolate such as U+202E or U+2067; review rounds 14 and 15, M-1, M-B,
#   L-b), no HTML ("<" followed by a letter, "/", "!" or "?"; "&" followed by "#" or a letter and ending with ";"), no
#   Markdown link or image ("](", "!["), no backslash other than the "\|" cell escape. Every subject: on it directly
#   followed by a word is followed by 7 to 64 lower-case hex digits and nothing else up to the next space, one trailing
#   ".", ",", ";" or ")" aside (review rounds 13 and 14, L-1, M-2). A GOD line is a judged line on which OVERRIDE_SEEN
#   (below) finds override:, in the line or its token view; it is written in printable ASCII only, U+0020 to U+007E
#   (review round 16, M2 a). A run of 8 or more non-ASCII characters, in any judged line or its token view, fails with
#   its own message (review rounds 16 and 17, L4, L-2). A GOD line holds at most one subject: token (subject: in any
#   case directly followed by a word, L-4). In the line and in its token view a subject word is a word holding "subj" or
#   "subject" in any case (review round 18, L4), 5 for s and 3 for e counting as the letter (review round 17, M-2, M-4);
#   one directly followed by ":" and a character other than a space is the lower-case "subject", the written
#   subject:<hex> token. A clause ends at ";", at a "|" other than the "\|" cell escape, or at a risks: token, whose
#   text has its own rules: a subject word in a risks: text, up to the end of its cell, opens no judged span (review
#   rounds 17 and 18, M-3, M-4, M2; ". " ends none, so "i.e.", "e.g.", "cf." or "no." does not). Every run of
#   7 or more ASCII hex digits, in either case, holding a letter a to f is judged when a subject word precedes it in its
#   clause: once another subject word stands in the clause every such run after it in the clause is judged, the written
#   token's words too ("subject foo subject:<hex> bar <hex>" fails); with no other subject word before it in the clause,
#   a run after the written token is judged only in the words directly after the token, up to the first word that does
#   not begin with a hex run ("0x<hex>", "<hex>..<hex>", "<hex>/<hex>", "<hex>'s" and "<hex>-rebased" do; review round
#   18, L3), since prose after the token states other digests (review round 17, M-5: "subject:<hex> abcdef0..." fails,
#   while "subject:<hex> delivery-sha256:<hex>", as DEC-338, DEC-339, DEC-344 and DEC-356 write it, passes). A judged
#   run is the written subject, a prefix of it or a string the written subject is a prefix of, case folded (review
#   rounds 15 and 16, M-A, M2 b, L5): "the subject: package commit" passes, "subject: (<hex>)", "Subject: <HEX>",
#   "subject, commit <hex>", "the subject, i.e. <hex>" or "subj. <hex>" naming another commit fails. Every override: on
#   it is followed by a rule id of printable ASCII up to the next space, which is the rule 8b lists once one trailing
#   ".", ",", ";" or ")" is taken off, so a list ("C-11,C-12", "C-11/C-12", "C-11(C-12)") fails (M-2). It shows no
#   override: token a reader sees that is not written as one (R2): its token view (the line without "*", "_", "`", "~",
#   "[" and "]", so no form of Markdown link joins a token, a shortcut reference "over[ride]:" included, M-3) is
#   searched with OVERRIDE_SEEN, a pattern in which each letter of "override" is that ASCII letter in any case, an ASCII
#   look-alike of it (0 for o; 1, l, "|", the "\|" cell escape or "!" for i; 3 for e; review rounds 17 and 18, M-2, H1)
#   or any non-ASCII character, any run of non-ASCII characters may stand between them, then an optional run of non-word
#   ASCII characters, then ":" or a non-ASCII character. Every match is ASCII "override:" followed by a rule id; the
#   rule ids (printable ASCII up to the next space) and the subject: tokens of the matches equal those of the line as
#   written. Non-ASCII text is allowed on a judged line that is no GOD line (a quoted answer in Vietnamese, a section
#   sign, an em dash), short of a run of 8 or more non-ASCII characters (review round 18, L2).
# - The progress log and every progress archive are read as bytes: a line break other than \n fails, as in the decision
#   log, and their rows are judged as git splits them, on "\n" only (review round 13, H-1). A progress row the base does
#   not hold carrying override: fails, whatever its time cell says (R3): the decision log is the GOD record; a progress
#   row the base holds fails from the cut-over row's time on when it carries override: as 8b reads a progress row (L-3).
#   An added line of the progress log is blank or a row starting exactly "| PRG-<ASCII digits> |" (M-3); a line of a
#   progress archive the base does not hold is one the base's progress log holds (moved verbatim) or a line of the
#   archive's fixed header (M-4).
# - A row the base holds that ever carried override: or risks-of: is never edited or removed: its text is compared with
#   its first appearance on the base's first-parent line (each commit, merges as their first-parent diff). A row the base
#   does not hold yet is corrected freely before it is merged (AC-87, DEC-178); after the merge only a new row corrects it.
#
# The risks text (R4, rounds 9 to 13) is printable ASCII only, without a backslash or "%2F", and its first word is not
# "tbd", "todo", "tba", "tbc" or "pending" in any case (review rounds 13 and 14, L-7, L-3). Every maximal run of exactly
# 64 hex digits in it is a citation, bound to the nearest word before it with only non-word characters on the same line
# and an optional SHA-256 label (sha[- ]?256, any case, "digest", "hash" or "checksum" directly after it part of it)
# between them; the bound word must name a regular file (mode 100644 or 100755, never a symlink) committed there whose
# SHA-256 is that run, else the row fails, naming the word, or the run when no word precedes it. A hex run shorter than
# 64 is no citation, one of 128 (a SHA-512) is part of the statement, and any other run longer than 64 fails. A file
# committed there that the text names, at the root or without an extension too, fails without its SHA-256. "](", "href="
# or "src=" is a citation and fails. A word holding a "/" is a statement word only when it has at most three segments,
# each made only of ASCII letters or digits ("and/or", "24/7", "2026/12/04"); any other is a citation bound to its file's
# SHA-256. After a SHA-256 label, the first later word holding a decimal digit is the 64-hex run. A placeholder ("none",
# "(n/a)", "TBD yet") is no statement, and a statement that cites no file holds at least five words of three or more
# letters that are not placeholder or filler words (R5, L-3). Every risks: of a row is judged. A cited path is
# normalised as git names it (./, repeated slashes and an inner .. resolved; one leading out of the repository names no
# file). A cited file of a row the base holds is read as committed where the row first appeared on the base's
# first-parent line (for a merged row, its merge commit, with merge or squash merging; with rebase merging, commit the
# risks file with or before the row), so a later edit of the file does not break it; a cited file of any other row is
# read at HEAD, which in the gate's pull-request run is the merge commit the row will first appear in. A row that lacks
# the risks is corrected by a later decision row carrying `risks-of:DEC-<n>` and the risks (AC-87: a correction is a new
# row).
#
# The base and the key's floor, every ref fully qualified (refs/remotes/origin/<b>, refs/heads/<b>), so a tag of the same
# short name never stands in:
# - in the gate's pull-request run (GITHUB_ACTIONS on its own checkout, at GITHUB_WORKSPACE or inside it, GITHUB_EVENT_NAME
#   pull_request) the first parent of the merge ref HEAD, which must be refs/remotes/origin/$GITHUB_BASE_REF or on its
#   first-parent line, and GITHUB_BASE_REF must be a name of the working branch that the base's sdd.toml gives
#   (implementation.branch or one of implementation.branch_aliases), an unknown working branch failing too;
# - in the gate's push run, github.event.before from the JSON at GITHUB_EVENT_PATH, which must be HEAD or on HEAD's
#   first-parent line: a missing value, one that is not a full lower-case object id, or one off that line (a force
#   push), fails (review round 13, M-1). An all-zero value is the branch's creation (review round 14): when the key is 0
#   in HEAD's sdd.toml and no commit of HEAD's first-parent line, nor one reachable from refs/tags/* or refs/remotes/*
#   (review round 15, M-C), set it above 0 the run warns and judges nothing, otherwise it fails; it never falls back to
#   the merge-base. A tag's push (GITHUB_REF under refs/tags/) adds no line, and its base is HEAD;
# - otherwise (a local run) the merge-base of HEAD with refs/remotes/origin/<working>, else refs/heads/<working>. The
#   working branch has the names implementation.branch and its aliases, as the base commit's own sdd.toml gives them
#   (else origin's default). The run uses the first name whose ref resolves. A change whose implementation.branch is
#   not one of these names fails. An owner bypass merges such a change, and a decision row in an analyst session
#   records it. The run then finds the base again from the base's names;
# - when the base holds no readable sdd.toml, the working branch and the key are the change's own; a gate run fails when
#   any commit base..HEAD sets god_risks_from_dec above 0 (adopt with 0 and set the key in a later pull request);
#   otherwise it warns, so the adopting pull request (key 0 by default) passes; a local run warns;
# - in every case the base lies on the first-parent line of refs/remotes/origin/<working> when that ref exists (the gate
#   fails when it does not). When no ref of the working branch shares a commit with HEAD there is no base (above); a
#   local run warns and the gate fails, and the key's floor is read from HEAD's own first-parent history.
# The key's floor is read from the base's first-parent history: the earliest of its commits that sets god_risks_from_dec
# above 0 fixes it, and a later 0, a higher value or another paths.decisions fails, so one edit of sdd.toml cannot switch
# the check off; a branch sets the key only while its base has none (the adoption itself), and then its own value counts.
# Known limits:
# (1) the adopting change (the base does not hold the key yet) may still edit lines before the cut-over line: it is the
#     change a code owner reviews (pending:sdd-gate-base-check); an added line there carrying override: fails (review
#     round 15, L-c).
# (2) the gate trusts the base branch's own history: a base branch made by a plain push outside the working branch is not
#     checked, so a pull request into it is judged against whatever working branch and key floor its tip's sdd.toml and
#     first-parent line give; when that tip holds no sdd.toml the change names the working branch, and a commit setting
#     the key reachable only through the base's non-first parents is not read. The kit's own gate template (sdd/tools/
#     templates/sdd-gate.yml) closes this with a base-branch check and pull_request types including edited, so a
#     retarget re-runs it; this repository's .github/workflows/sdd-gate.yml lacks both today, an open item that needs a
#     code owner's review.
# (3) a cited path holding a character other than word characters, dots, hyphens and slashes (a ":" or a "+") together
#     with a "/" fails as a citation, since the whole word is the citation and only its part after that character is
#     bound to the digest; a digest written directly after a word ending in a hex digit (`x.md<hex>`) makes a longer hex
#     run, which fails.
# (4) a push carrying [skip ci] (or another of GitHub's skip markers) runs no gate, so the lines it adds become lines the
#     base holds without being judged (review round 14, L-1).
# (5) a push creating the branch fails when a commit of HEAD's first-parent line, or one reachable from refs/tags/* or
#     refs/remotes/* in the gate's checkout, sets the key above 0 (review round 15, M-C); a working branch deleted and
#     recreated at a commit before the adoption, with no such ref left holding the adoption, is judged as never adopted.
#     Deleting the working branch is a ruleset matter: restrict deletions of it in the repository's rulesets.
# (6) a hex run judged after a subject word holds a letter a to f (review round 16, L5), so an all-decimal commit
#     prefix in prose ("the subject is 3141592") passes (review round 17, L-3, an open item).
DEC_START = re.compile(r"\| DEC-([0-9]+) \|")   # a decision row's start, exactly, ASCII digits only (review rounds 10 and 11, H-1)
PRG_START = re.compile(r"\| PRG-[0-9]+ \|")
SEPARATORS = re.compile(r"(?:\r(?!\n)|[\x0b\x0c\x1c\x1d\x1e\x85\u2028\u2029])")   # str.splitlines() breaks there, git does not; a CRLF is one LF (review rounds 11 and 15, L-4, L-e)
# R2 (review round 12): the alphabet is free; the token detection is bounded, every non-ASCII character a wildcard, and
# a letter's ASCII look-alikes count as the letter: o 0, i 1 l | !, e 3, s 5 (review round 17, M-2); "\|", the cell
# escape GitHub shows as "|", counts as "|" (review round 18, H1)
NON_ASCII_ = r"[^\x00-\x7f]"
LOOK_ALIKE = {"o": "[o0]", "i": r"(?:[i1l!|]|\\\|)", "e": "[e3]", "s": "[s5]"}
OVERRIDE_SEEN = re.compile("".join(f"(?:{LOOK_ALIKE.get(c, c)}|{NON_ASCII_}){NON_ASCII_}*" for c in "overrid")
                           + f"(?:{LOOK_ALIKE['e']}|{NON_ASCII_})"
                           + r"[\x00-\x2f\x3a-\x40\x5b-\x5e\x60\x7b-\x7f]*?" + f"(?::|{NON_ASCII_})", re.I)
HTML_MARK = re.compile(r"<[A-Za-z/!?]|&[#A-Za-z][^\s&;]*;")
SUBJECT_TOKEN = re.compile(r"subject:(\S*)")
SUBJECT_HEX = re.compile(r"[0-9a-f]{7,64}")   # what 8b reads as a subject (review round 13, L-1)
SUBJECT_WRITTEN = re.compile(r"subject:(\S+)")   # a subject written as one: the hex form is judged (review round 14, M-2)
# M-A, M2 b (review rounds 15 and 16): a GOD line is printable ASCII, so "subject" is searched in any case; the hex runs
# after it up to the end of its clause are judged. Round 17 (M-2, M-3, M-4): "subj" or "subject", the look-alikes
# counting; a clause ends only at ";", at a "|" that is not the "\|" cell escape, or at a risks: token (the risks text
# has its own rules)
SUBJECT_SEEN = re.compile("".join(LOOK_ALIKE.get(c, c) for c in "subj") + "(?:" + "".join(LOOK_ALIKE.get(c, c) for c in "ect")
                          + ")?", re.I)   # [s5]ubj(?:[e3]ct)?
SUBJECT_CLAUSE_END = re.compile(r";|(?<!\\)\||(?<![\w-])risks:", re.I)   # not the quoted times' CLAUSE_END
HEX_RUN = re.compile(r"[0-9A-Fa-f]{7,}")
# a word that begins with a hex run, marks and "0x" before it aside (M-5; review round 18, L3: "0x<hex>", "<hex>..<hex>",
# "<hex>/<hex>", "<hex>'s" and "<hex>-rebased" are hex words too)
HEX_WORD = re.compile(r"[^0-9A-Za-z]*(?:0[xX])?[0-9A-Fa-f]{7,}.*")
# a risks: text, to the end of its cell, as RISKS below reads it: a subject word in it opens no judged span (round 18, M2)
RISKS_SPAN = re.compile(r"(?<![\w-])risks:[ \t]*(?:\\\||[^|])*", re.I)
NON_ASCII_RUN = re.compile(r"[^\x00-\x7f]{8,}")   # review rounds 16 and 17, L4, L-2
HEX_LETTER = re.compile(r"[A-Fa-f]")   # a hex run judged holds a letter a to f (review round 16, L5)
ASCII_PRINTABLE = re.compile(r"[\x20-\x7e]*")   # what a GOD line is written in (review round 16, M2 a)
SUBJECT_ANY = re.compile(r"subject:\S", re.I)   # a subject: token, in any case: directly followed by a word (review round 14, L-4)
def hidden_char(text):
    """The first character of `text` a reader may not see, or that may change what a terminal shows: Unicode category Cc
    other than tab (the ASCII controls and the C1 controls U+0080 to U+009F, such as the CSI U+009B) or Cf (a format
    character: U+200B, U+200F, a bidi override or isolate such as U+202E or U+2067); None when there is none (review
    rounds 10, 14 and 15, M-1 c, M-1, M-B, L-b). The line rules and the risks text share it."""
    return next((ch for ch in text if (k := unicodedata.category(ch)) == "Cf" or (k == "Cc" and ch != "\t")), None)
def odd_space(text):
    """The first whitespace character of `text` other than the space U+0020: a tab or any character of Unicode category
    Zs (a no-break, thin, hair or ideographic space), Zl or Zp; None when there is none (review round 16, M1). A judged
    line holds no whitespace but U+0020, so "up to the next space" is one character; a blank line is not judged."""
    return next((ch for ch in text if ch != " " and (ch.isspace() or unicodedata.category(ch) in ("Zs", "Zl", "Zp"))), None)
def hidden_name(ch):
    return f"{'format' if unicodedata.category(ch) == 'Cf' else 'control'} character U+{ord(ch):04X}"
NEXT_WORD = re.compile(r"\S*")
WORD = re.compile(r"\S+")
PRINTABLE = re.compile(r"[\x21-\x7e]*")
def token_view(line):
    """The line as a reader takes its tokens (R2 c): "*", "_", "`", "~", "[" and "]" removed, so neither emphasis nor any
    form of Markdown link (inline, reference or shortcut reference, review round 13, M-3) joins or splits a token."""
    return re.sub(r"[*_`~\[\]]", "", line)
def subject_seen_problem(text, written):
    """None when every subject word on a GOD line, printable ASCII (review rounds 15 to 17, M-A, M2 b, M-2 to M-5), shows
    no subject but the written one `written` (None when the line writes none), else the reason. A subject word is a word
    holding "subj" or "subject" in any case, an ASCII look-alike (5 for s, 3 for e) counting as its letter (round 18,
    L4); one in a risks: text, up to the end of its cell, opens no judged span (M2). One directly followed by ":" and a
    character other than a space is the lower-case "subject", the written subject:<hex> token. Every run of 7 or more
    hex digits, in either case, holding a letter a to f is judged when a subject word precedes it in its clause (up to
    the next ";", "|" other than the "\\|" cell escape, or risks: token), and must then be the written subject, a prefix
    of it or a string the written subject is a prefix of, case folded (L5). Once another subject word stands in the
    clause, every such run after it in the clause is judged, the written token's words too ("subject foo subject:<hex>
    bar <hex>" fails); a run after the written token with no other subject word before it in the clause is judged only
    in the words directly after the token, up to the first word that does not begin with a hex run (M-5, L3:
    "subject:<hex> abcdef0..." fails, "subject:<hex> delivery-sha256:<hex>" passes). Linear in the line (L-5): the
    clause ends are found once, the hex runs walked once, and a token's end and reach found once per word (H2)."""
    ends = [c.start() for c in SUBJECT_CLAUSE_END.finditer(text)]
    risks = [r.span() for r in RISKS_SPAN.finditer(text)]   # disjoint, in line order
    marks = []   # (start, word, where its judged span begins, where it ends, the written token?), in line order
    r, token_end, reach = 0, -1, -1
    for m in SUBJECT_SEEN.finditer(text):
        token = text[m.end():m.end() + 1] == ":" and text[m.end() + 1:m.end() + 2] not in ("", " ")
        if token and m.group(0) != "subject":
            return (f"holds {m.group(0) + ':'!r}, which a reader takes for subject: written in another form (another"
                    " case or a look-alike letter): write subject:<hex>, in lower case")
        while r < len(risks) and risks[r][1] <= m.start():
            r += 1
        if r < len(risks) and risks[r][0] <= m.start():   # in a risks: text, which its own rules judge (round 18, M2)
            continue
        k = bisect.bisect_left(ends, m.end())
        clause = ends[k] if k < len(ends) else len(text)
        if token:
            # computed once per word (review round 18, H2): tokens sharing one word share its end and reach, and a token
            # in a hex word before the last reach shares that reach, so no word is scanned twice
            if m.end() >= token_end:
                token_end = NEXT_WORD.match(text, m.end()).end()
                if token_end > reach:
                    reach = next((w.start() for w in WORD.finditer(text, token_end) if not HEX_WORD.fullmatch(w.group(0))),
                                 len(text))
            marks.append((m.start(), m.group(0), token_end, min(reach, clause), True))
        else:
            marks.append((m.start(), m.group(0), m.end(), clause, False))
    # walked once: `plain` is the last other subject word passed, judging to its clause's end; `token` the last written
    # token passed, judging only the hex words directly after it, when no other subject word precedes in the clause
    i, plain, token = 0, None, None
    for run in HEX_RUN.finditer(text):
        while i < len(marks) and marks[i][0] < run.start():
            if marks[i][4]: token = marks[i]
            else: plain = marks[i]
            i += 1
        if plain and plain[2] <= run.start() < plain[3]: mark = plain
        elif token and token[2] <= run.start() < token[3]: mark = token
        else: continue
        h = run.group(0).casefold()
        if HEX_LETTER.search(h) and not (written and (written.startswith(h) or h.startswith(written))):
            return (f"holds {mark[1]!r} followed in its clause by {run.group(0)[:16]!r}, which a reader takes for a"
                    f" subject 8b does not list (the subject written is {written[:12] if written else 'none'}): a line"
                    " carrying override: names one subject, as subject:<hex>")
    return None
def line_problem(line):
    """None when a judged line of the GOD record shows every override: token as it is written, else the reason (R2)."""
    if c := odd_space(line):   # review round 16, M1: the only whitespace is U+0020
        return (f"holds {'a tab' if c == chr(9) else f'the whitespace character U+{ord(c):04X}'}: a judged line holds no"
                " whitespace but the space U+0020 (a tab, a no-break space or any other Unicode space fails)")
    if c := hidden_char(line):   # a terminal or viewer may not show it, or may let it reorder or rewrite what is shown (M-B)
        return (f"holds the {hidden_name(c)}, which a reader may not see: a judged line holds no character of Unicode"
                " category Cc (a tab fails as whitespace), and none of category Cf")
    view = token_view(line)
    # review rounds 16 and 17, L4, L-2: a run of 8 or more non-ASCII characters, in the line or its token view, fails on
    # any judged line
    if run := next((m.group(0) for t in (line, view) if (m := NON_ASCII_RUN.search(t))), None):
        return (f"holds {short(run, 20)!r}, a run of non-ASCII characters a reader may take for override: (a judged line"
                " holds no run of 8 or more non-ASCII characters)")
    god = [m for t in (line, view) for m in OVERRIDE_SEEN.finditer(t)]
    if god and not ASCII_PRINTABLE.fullmatch(line):   # review round 16, M2 a: a GOD line is printable ASCII
        c = next(ch for ch in line if not " " <= ch <= "~")
        m = next((m for m in god if not ASCII_PRINTABLE.fullmatch(m.group(0))), god[0])
        return (f"holds {m.group(0)!r} and the non-ASCII character U+{ord(c):04X} ({c!r}): a line on which a reader sees"
                " override: (a GOD line) is written in printable ASCII only, U+0020 to U+007E")
    if m := HTML_MARK.search(line):
        return f"holds HTML ({m.group(0)!r}...): a tag, comment or entity can hide an override: token"
    if "](" in line or "![" in line:
        return "holds a Markdown link or image (\"](\" or \"![\"), which can hide an override: token"
    if "\\" in line.replace("\\|", ""):
        return "holds a backslash other than the \\| cell escape"
    subjects = SUBJECT_TOKEN.findall(line)
    # review rounds 13 and 14, L-1, M-2: a subject: directly followed by a word is 7 to 64 lower-case hex digits, one
    # trailing ".", ",", ";" or ")" aside
    written_subjects = []
    for w in SUBJECT_WRITTEN.findall(line):
        w = w[:-1] if w[-1] in ".,;)" else w
        if not SUBJECT_HEX.fullmatch(w):
            return (f"holds subject:{w[:24]!r}, which is not 7 to 64 lower-case hex digits directly after the colon"
                    " (the subject 8b lists)")
        written_subjects.append(w)
    if OVERRIDE.search(line) and len(SUBJECT_ANY.findall(line)) > 1:   # review round 14, L-4
        return ("carries override: and holds more than one subject: token (subject: in any case directly followed by a word):"
                " 8b lists one subject per row, so a GOD row names one")
    if god:   # review rounds 15 and 16, M-A, M2 b: a GOD line shows one subject
        for text in (line, view):
            if why := subject_seen_problem(text, written_subjects[0] if written_subjects else None):
                return why
    written = []
    for m in OVERRIDE.finditer(line):
        rule = NEXT_WORD.match(line, m.end()).group(0)
        if not rule or not PRINTABLE.fullmatch(rule):
            return f"holds override: without a rule id of printable ASCII directly after it ({short(rule, 20)!r})"
        # the written rule id is the one 8b lists, one trailing ".", ",", ";" or ")" aside (review round 13, M-2): a
        # list ("C-11,C-12", "C-11/C-12", "C-11+C-12", "C-11(C-12)") would show the reader an override 8b does not list
        cap = OVERRIDE_RULE.match(line, m.end())
        if not cap or cap.group(1) != (rule[:-1] if rule[-1] in ".,;)" else rule):
            return (f"holds override:{short(rule, 30)} but 8b lists the rule {cap.group(1) if cap else '?'!r}: write one"
                    " override: token per rule, the rule id alone after the colon")
        written.append(rule)
    seen = []
    for m in OVERRIDE_SEEN.finditer(view):
        if m.group(0).casefold() != "override:":
            return f"holds {m.group(0)!r}, which a reader takes for override: (other characters, a space or emphasis inside it)"
        seen.append(NEXT_WORD.match(view, m.end()).group(0))
    sv = tuple(sorted(SUBJECT_TOKEN.findall(view))); sw = tuple(sorted(subjects))
    if collections.Counter((r, sw) for r in written) != collections.Counter((r, sv) for r in seen):
        what = (f"subjects written {list(sw) or 'none'}, seen {list(sv) or 'none'}"   # review round 13, L-2
                if sorted(written) == sorted(seen) else f"written {written or 'none'}, seen {seen or 'none'}")
        return ("shows a reader other override: tokens than it holds as written (Markdown emphasis or code in a token, its"
                f" rule id or its subject): {what}")
    return None
def text_log(path, *revs):
    """Every listed commit's added and removed lines of `path`, oldest first (parents before children), merges as their
    first-parent diff; binary attributes and textconv ignored (--text). `revs` lists the commits: ("--first-parent",
    base) for the base's own line, a range otherwise. None when git cannot read it."""
    return git("log", "--reverse", "--topo-order", "--diff-merges=first-parent", "--text",
               "--unified=0", "--format=commit %H", "-p", *revs, "--", path)
_tracked = {}
def norm_path(rel_):
    """A cited path as git names it: repeated slashes collapsed, ./ and inner .. resolved (review round 4, L-1)."""
    p = posixpath.normpath(re.sub(r"/{2,}", "/", rel_)) if rel_ else rel_
    return "" if p == "." else p
def tracked(rel_, at="HEAD"):
    """True when `rel_` (normalised) is a path repo_path accepts and a regular file of the tree of commit `at` (read once
    per commit and run)."""
    if at not in _tracked:   # regular files only (mode 100644 or 100755): a symlink or a submodule names no file (review round 10, L-6)
        out = git("ls-tree", "-r", "-z", "--full-tree", at, raw=True)
        entries = out.decode("utf-8", "surrogateescape").split("\0") if out is not None else []
        _tracked[at] = {e.split("\t", 1)[1] for e in entries if "\t" in e and e.split(" ", 1)[0] in ("100644", "100755")}
    rel_ = norm_path(rel_)
    return bool(rel_) and bool(sdd_config.repo_path(rel_)) and rel_ in _tracked[at]
def risk_bytes(rel_, at="HEAD"):
    """The bytes of the risks file as committed at commit `at`, or None when it holds no such file: only committed blobs
    are read, never the checkout, so no path through .. or a symlink reaches outside the repository (review round 3, L-2)."""
    return git("cat-file", "blob", f"{at}:{norm_path(rel_)}", raw=True) if tracked(rel_, at) else None
GOD_RISKS = CFG["enforcement"]["god_risks_from_dec"]
RISKS = re.compile(r"(?<![\w-])risks:[ \t]*((?:\\\||[^|])*)", re.I)   # to the end of its cell; \| is a literal pipe
RISKS_OF = re.compile(r"(?<![\w-])risks-of:(DEC-\d+)(?!\d)")   # a correction stating the risks of that GOD row
WORD_ = r"`?((?:[\w.-]+/+)*[\w.-]*\w)`?"   # any word: a path when the commit holds that file, at the root or without an extension too (L-1)
RISK_WORD = re.compile(r"(?<![\w./-])" + WORD_)
# Every maximal run of exactly 64 hex digits is a citation (review round 9, M-1): it binds to the nearest word before it,
# with only non-word characters on the same line and an optional SHA-256 label between them
RISK_RUN = re.compile(r"(?<![0-9a-fA-F])[0-9a-fA-F]{64,}(?![0-9a-fA-F])")   # 64: a citation; 128: a SHA-512; else fails
# a SHA-256 label: sha256, SHA-256 or SHA 256, any case, "digest", "hash" or "checksum" directly after it part of it
# (review round 11, L-5 c)
LABEL_ = r"sha[- ]?256(?:[^\w\n]*(?:digest|hash|checksum)(?!\w))?"
RISK_BIND = re.compile(r"(?<![\w./-])" + WORD_ + r"[^\w\n]*(?:" + LABEL_ + r"[^\w\n]*)?$", re.I)
RISK_LABEL_TAIL = re.compile(LABEL_ + r"[^\w\n]*$", re.I)   # a label bound alone names no file: the run is named instead
# after a SHA-256 label the first later word holding a decimal digit is the run of exactly 64 hex digits (review round 12,
# R4): a short, long, grouped or prefixed digest after a label fails, "SHA-256 hashes" or "sha256sum" is a statement
RISK_LABEL = re.compile(LABEL_, re.I)
RISK_DIGIT_WORD = re.compile(r"[0-9A-Za-z_]*[0-9][0-9A-Za-z_]*")
RISK_LINK = re.compile(r"\]\(|href=|src=", re.I)   # a link is a citation (review round 12, R4)
RISK_SLASH = re.compile(r"\S*/\S*")   # a word holding a "/": a citation or a statement word (review rounds 10 and 11, M-1 a, L-5 a)
RISK_PLACEHOLDER = {"none", "n/a", "na", "n.a", "nil", "null", "tbd", "todo", "tba", "-", "x", "...", "\u2026", "no",
                    "nothing", "not", "zero", "0", "see", "as"}   # review round 11, L-3 ("0", "see above", "as above" too)
# words that may follow a placeholder and leave it one ("none yet", "TBD for now", "no known risks"; review rounds 10
# and 11, L-1, L-3)
RISK_FILLER = RISK_PLACEHOLDER | {"yet", "so", "far", "for", "now", "known", "identified", "found", "noted", "stated",
                                  "given", "here", "at", "this", "time", "applicable", "risk", "risks", "to", "report",
                                  "any", "whatsoever", "later", "above", "below"}
def slash_citation(word):
    """True when a word holding a "/" is a citation (review round 12, R4): it is a statement word ("and/or", "24/7",
    "2026/12/04") only when it has at most three segments, each made only of ASCII letters or digits."""
    segs = word.split("/")
    return not (len(segs) <= 3 and all(re.fullmatch(r"[A-Za-z0-9]+", x) for x in segs))
def statement_words(text):
    """The words of a statement that count for its length (R5, L-3): three or more ASCII letters, no filler word."""
    return [w for w in re.findall(r"[A-Za-z]{3,}", text) if w.casefold() not in RISK_FILLER]
def risk_placeholder(text):
    """True when `text`, its quotes and brackets taken off, is a placeholder word followed only by more of them (L-1)."""
    words = [w.strip(".;,:!?*_") or w for w in re.sub(r"[\"'`()\[\]{}<>\u2018\u2019\u201c\u201d\u00ab\u00bb]", " ", text).casefold().split()]
    return bool(words) and words[0] in RISK_PLACEHOLDER and all(w in RISK_FILLER for w in words[1:])
def at_name(at): return "HEAD" if at == "HEAD" else f"commit {at[:12]}"
def risk_file_problem(rel_, digest, at="HEAD"):
    """None when `rel_` is a file committed at `at` whose SHA-256 is `digest`, else what is wrong."""
    data = risk_bytes(rel_, at)
    if data is None: return f"names {rel_} under risks:, which is not a file committed at {at_name(at)}"
    if sha256(data) != digest.lower(): return f"names {rel_} under risks: with SHA-256 {digest[:16].lower()}…, but the file's is {sha256(data)[:16]}… at {at_name(at)}"
    return None
def risks_problem(line, at="HEAD"):
    """None when the row states the risks as C-32 v0.11 asks, else what is wrong. A cited file is read as committed at
    `at`, the commit where the row first appeared (review round 4, M-2). Every risks: of the row is judged by the same
    rule (review round 10, L-2)."""
    ms = list(RISKS.finditer(line))
    if not ms: return "states no risks (risks: followed by the statement, or by the path and SHA-256 of the file holding it)"
    for m in ms:
        why = risks_text_problem(m.group(1).strip(), at)
        if why: return why
    return None
def risks_text_problem(text, at="HEAD"):
    """None when one risks text is a statement, or cites each file with its SHA-256, else what is wrong."""
    if not re.search(r"\w", text) or text.strip(" .;,`*_").casefold() in RISK_PLACEHOLDER or risk_placeholder(text):
        return f"has risks: with no statement after it ({short(text, 40)!r})"
    if (fw := re.search(r"[A-Za-z0-9]+", text)) and fw.group(0).casefold() in ("tbd", "todo", "tba", "tbc", "pending"):   # review rounds 13 and 14, L-7, L-3
        return f"has risks: whose first word is {fw.group(0)!r}, a placeholder: the risks are stated, not promised"
    if cf := hidden_char(text):   # an invisible character inside a path or a digest hides what it cites (review rounds 10 and 15, M-1 c, M-B)
        return f"holds the {hidden_name(cf)} (Unicode {unicodedata.category(cf)}) under risks:; remove it"
    na = next((ch for ch in text if not " " <= ch <= "~"), None)
    if na:   # a look-alike slash, digit or letter hides what it cites (review round 11, M-3)
        return (f"holds U+{ord(na):04X} under risks:, which is not printable ASCII: a risks text is printable ASCII only,"
                " so no look-alike character hides a path or a digest")
    if "\\" in text or "%2f" in text.casefold():   # a path separator in disguise (M-3)
        return "holds a backslash or \"%2F\" under risks:: a path is written with \"/\", and a risks text holds neither"
    if lk := RISK_LINK.search(text):   # a link is a citation (review round 12, R4); the line rules refuse it as well
        return (f"holds a link ({lk.group(0)!r}) under risks:, which is a citation: name the file and its SHA-256, without"
                " link syntax")
    # One rule for the file form and a statement alike (review round 9, M-1): every maximal run of exactly 64 hex digits
    # is a citation, bound to the nearest word before it with only non-word characters on the same line and an optional
    # SHA-256 label between them; the bound word must name a file committed at `at` whose SHA-256 is that run, so a
    # missing, deleted or uncommitted file fails wherever it stands. A hex run shorter than 64 is no citation, one of 128
    # (a SHA-512) is part of the statement, and any other run longer than 64 fails. A word naming a file committed there, not bound to a run, fails for want of its digest.
    bound = set()
    for r in RISK_RUN.finditer(text):
        n = len(r.group(0))
        if n == 128: continue   # a SHA-512: part of the statement
        if n != 64:   # a digest glued to a word ending in a hex digit, or a longer key: fail closed (review round 9, M-1)
            return (f"has a run of {n} hex digits under risks:, which is neither a SHA-256 nor a SHA-512; put a space or a"
                    " label between a file and its SHA-256")
        w = RISK_BIND.search(text, 0, r.start())
        lab = RISK_LABEL_TAIL.search(text, 0, r.start())
        if not w or (lab and w.start(1) >= lab.start()):
            return f"gives the SHA-256 {r.group(0)[:16].lower()}… under risks: with no file named before it"
        why = risk_file_problem(w.group(1), r.group(0), at)
        if why: return why
        bound.add((w.start(1), w.group(1)))
    for lb in RISK_LABEL.finditer(text):   # review round 12, R4: the first later word holding a digit is the digest
        nw = RISK_DIGIT_WORD.search(text, lb.end())
        if nw and not re.fullmatch(r"[0-9a-fA-F]{64}", nw.group(0)):
            return (f"has the label {lb.group(0)!r} under risks: and the first later word holding a digit ({short(nw.group(0), 20)!r})"
                    " is not a run of exactly 64 hex digits")
    for t in RISK_SLASH.finditer(text):   # a citing word names a file, with its SHA-256 (review rounds 10 to 12)
        lead = re.match(r"[^\w./-]*", t.group(0)).end()
        word = re.sub(r"[^\w/]+$", "", t.group(0)[lead:])   # a trailing "/" stays: a directory names no file
        if (t.start() + lead, word) not in bound and slash_citation(word):
            if word and not word.endswith("/") and tracked(word, at): return f"cites {word} under risks: without the file's SHA-256 directly after it"
            return (f"cites {word or t.group(0)} under risks: (a word holding a \"/\" is a citation unless it has at most three"
                    " segments of ASCII letters and digits) without binding it to the SHA-256 of a file committed there; name a"
                    " file without its directory in a statement")
    for p in RISK_WORD.finditer(text):
        if p.start(1) not in {b for b, _ in bound} and tracked(p.group(1), at):
            return f"cites {p.group(1)} under risks: without the file's SHA-256 directly after it"
    if not bound and len(statement_words(text)) < 5:   # review round 12, R5 (L-3)
        return (f"has risks: with no statement after it ({short(text, 40)!r}): a statement that cites no file holds at least"
                " five words of three or more letters other than placeholder and filler words")
    return None
CONFIG_REL = sdd_config.CONFIG_FILE.relative_to(ROOT).as_posix() if sdd_config.CONFIG_FILE.is_relative_to(ROOT) else None
def working_names(names):
    """The names of the working branch: implementation.branch and its aliases (sdd_config.working_branches), else
    origin's default, else none."""
    return list(names) or ([default.split("/", 1)[1]] if default and "/" in default else [])
WKS = working_names(sdd_config.working_branches(CFG["implementation"]))   # this change's own names; the base's govern (8c)
WK = WKS[0] if WKS else ""
def working_refs(names):
    """The refs of the working branch, for a message: one name as "refs/remotes/origin/<b> nor refs/heads/<b>"."""
    return " nor ".join(f"refs/remotes/origin/{n} nor refs/heads/{n}" for n in names)
def resolved(names):
    """The name of `names` whose remote-tracking ref resolves first, else whose local branch resolves first, else the
    first name ("" for none). Fully qualified refs, so a tag of the same name never stands in (review round 4, H-2)."""
    for ref in ("refs/remotes/origin/", "refs/heads/"):
        for n in names:
            if git("rev-parse", "--verify", "-q", f"{ref}{n}^{{commit}}"): return n
    return names[0] if names else ""
if _actions and not IN_CI:
    warn(f"GITHUB_ACTIONS is true, but this repository ({ROOT}) is not at or inside GITHUB_WORKSPACE ({_ws or 'unset'}): it is"
         " judged as a local run, not as the gate's, so GOD rows and enforcement.god_risks_from_dec are judged against the"
         " merge-base with the working branch, not against the event's base (C-32 v0.11)")
_first_parent = {}
def on_first_parent(commit, ref):
    """True when `commit` is the fully qualified `ref` or on its first-parent line, None when `ref` names no commit."""
    if ref not in _first_parent:
        tip = git("rev-parse", "--verify", "-q", f"{ref}^{{commit}}")
        line = git("rev-list", "--first-parent", tip) if tip else None
        _first_parent[ref] = set(line.split()) if line is not None else None
    return None if _first_parent[ref] is None else commit in _first_parent[ref]
def branch_at(commit):
    """The names of the working branch as committed at `commit` (implementation.branch, then its aliases; [] when unset),
    None when that commit holds no readable sdd.toml."""
    blob = git("cat-file", "blob", f"{commit}:{CONFIG_REL}", raw=True) if CONFIG_REL and commit else None
    if blob is None: return None
    try: data = sdd_config._toml_reader()[0](blob.decode("utf-8"))
    except Exception: return None
    impl = data.get("implementation") if isinstance(data.get("implementation"), dict) else {}
    return sdd_config.working_branches(impl)
def first_key_set(*revs):
    """(value, commit, paths.decisions) of the earliest commit git log lists for `revs` whose sdd.toml sets
    enforcement.god_risks_from_dec above 0, or None. Every version of the file is parsed, so no spelling of the key
    escapes; a history git cannot read fails (it would hide the key)."""
    if not CONFIG_REL: return None
    listed = git("log", "--reverse", "--full-history", "--format=%H", *revs, "--", CONFIG_REL)
    if listed is None:
        fail(f"the history of {CONFIG_REL} could not be read: whether enforcement.god_risks_from_dec was ever set is unknown (C-32 v0.11)")
        return None
    commits = listed.split()
    if not commits: return None
    try:
        r = subprocess.run(["git", "cat-file", "--batch"], cwd=ROOT, capture_output=True, timeout=60, env=ENV,
                           input="".join(f"{c}:{CONFIG_REL}\n" for c in commits).encode())
        out = r.stdout if r.returncode == 0 else None
    except Exception:
        out = None
    blobs, at = [], 0
    while out is not None and len(blobs) < len(commits):
        nl = out.find(b"\n", at)
        if nl < 0: break
        head = out[at:nl].split()
        if len(head) == 2 and head[1] == b"missing": blobs.append(None); at = nl + 1; continue   # deleted in that commit
        if len(head) != 3 or head[1] != b"blob" or not head[2].isdigit(): break
        size = int(head[2]); blobs.append(out[nl + 1:nl + 1 + size]); at = nl + 1 + size + 1
    if len(blobs) != len(commits):
        fail(f"the versions of {CONFIG_REL} could not be read ({len(blobs)} of {len(commits)}): whether enforcement.god_risks_from_dec"
             " was ever set is unknown (C-32 v0.11)")
    loads = sdd_config._toml_reader()[0]
    for c, blob in zip(commits, blobs):
        if blob is None: continue
        try: data = loads(blob.decode("utf-8"))
        except Exception:
            # a version that does not parse sets the key when any line of it gives the key a value other than 0, in any
            # table, the key bare or quoted, dotted or in an inline table; a value that does not read as an integer counts
            # as 1 (fail closed, review rounds 8 and 9, L-4, L-2)
            t = blob.decode("utf-8", "replace")
            k = re.search(r"(?m)^[^#\n]*[\"']?god_risks_from_dec[\"']?\s*=\s*(?!0*\s*(?:[#,}]|$))(\S+)", t)
            if k:
                try: v = int(k[1].strip("'\"").rstrip(",}").strip("'\"").replace("_", ""), 0)
                except ValueError: v = 1
                d = re.search(r"(?m)^\s*decisions\s*=\s*[\"']([^\"'\n]*)[\"']", t)
                return max(v, 1), c, d[1] if d else sdd_config.KIT_DEFAULTS["paths"]["decisions"]
            continue
        v = (data.get("enforcement") or {}).get("god_risks_from_dec") if isinstance(data.get("enforcement"), dict) else None
        if type(v) is int and v > 0:
            p = data.get("paths") if isinstance(data.get("paths"), dict) else {}
            return v, c, p.get("decisions", sdd_config.KIT_DEFAULTS["paths"]["decisions"])
    return None
def wk_source(v, where):
    """Where the working branch came from, for a message (review round 6, L-1)."""
    return f"implementation.branch {where}" if v else f"origin's default, as implementation.branch {where} is unset"
def merge_base_of(names):
    """The merge-base of HEAD with refs/remotes/origin/<name>, else refs/heads/<name>, for the first name of `names`
    that gives one, the remote-tracking refs first (fully qualified, so a tag or another ref of that short name never
    stands in, review round 4, H-2); None when none resolves."""
    for ref in [f"refs/remotes/origin/{n}" for n in names] + [f"refs/heads/{n}" for n in names]:
        b = git("merge-base", ref, "HEAD")
        if b: return b
    return None
def push_before():
    """(github.event.before of the gate's push run, read from the JSON at GITHUB_EVENT_PATH, what is wrong with it): the
    value None when it is absent (the file or the key, review round 13, M-1) or not a full lower-case object id (review
    round 14, L-5)."""
    try:
        with open(os.environ.get("GITHUB_EVENT_PATH", ""), encoding="utf-8") as f: ev = json.load(f)
    except Exception:
        return None, "missing"
    if not isinstance(ev, dict) or "before" not in ev: return None, "missing"
    v = ev["before"]
    if isinstance(v, str) and re.fullmatch(r"[0-9a-f]{40}|[0-9a-f]{64}", v): return v, None
    return None, f"{short(repr(v), 50)}, not a full lower-case object id"
def key_at(commit):
    """enforcement.god_risks_from_dec as committed at `commit`: 0 when its sdd.toml or the key is absent (the kit's
    default), None when the file does not parse or the value is not an integer (fail closed)."""
    blob = git("cat-file", "blob", f"{commit}:{CONFIG_REL}", raw=True) if CONFIG_REL else None
    if blob is None: return 0
    try: data = sdd_config._toml_reader()[0](blob.decode("utf-8"))
    except Exception: return None
    enf = data.get("enforcement", {})
    v = enf.get("god_risks_from_dec", 0) if isinstance(enf, dict) else None
    return v if type(v) is int else None
_kit_off_blob = {}
KIT_TABLE_LINE = re.compile(r"\s*\[\[?\s*([^\]]*?)\s*\]\]?\s*(?:#.*)?")
def kit_off_text(text):
    """True when a file that does not parse sets off = true in its [kit] table, as far as its lines show: a [kit] header,
    then an off = true line before the next header; or kit.off = true, or kit = { ... off = true ... }, before any header."""
    table = ""
    for ln in text.split("\n"):
        if ln.lstrip().startswith("#"): continue
        if m := KIT_TABLE_LINE.fullmatch(ln):
            table = m[1].strip("\"' "); continue
        if table == "kit" and re.match(r"\s*[\"']?off[\"']?\s*=\s*true\b", ln): return True
        if table == "" and (re.match(r"\s*[\"']?kit[\"']?\s*\.\s*[\"']?off[\"']?\s*=\s*true\b", ln)
                            or re.match(r"\s*[\"']?kit[\"']?\s*=\s*\{[^}]*\boff\s*=\s*true\b", ln)): return True
    return False
KIT_UNKNOWN = "unknown"   # the kit's state at a commit whose sdd.toml git cannot read (review round 26, L-2)
def kit_off_blob(oid):
    """True when the sdd.toml blob `oid` sets the kit off, for the walk of kit_on_base: a file that parses is read by
    sdd_config.kit_off ([kit] off = true), whatever other problem sdd_config finds in it (a problem never ends the span the
    kit was off); a file that does not parse (not UTF-8, not TOML, outside the kit's TOML subset) counts as off when
    kit_off_text finds off = true in its [kit] table (fail closed). Only KIT_REF is read as review_evidence.kit_state reads
    it, where any doubt is on (review rounds 21 and 22, M-1, L-1). KIT_UNKNOWN when git cannot read the blob."""
    if oid not in _kit_off_blob:
        off, raw = False, git("cat-file", "blob", oid, raw=True)
        if raw is None: return KIT_UNKNOWN   # a git error: never "on", never memoized (review round 26, L-2)
        try:
            text = raw.decode("utf-8")
            sdd_config._toml_reader()[0](text)
            parsed = True
        except Exception:
            parsed = False
        if parsed:
            import tempfile
            try:
                with tempfile.TemporaryDirectory() as d:
                    p = Path(d) / "sdd.toml"; p.write_bytes(raw)
                    off = sdd_config.kit_off(sdd_config.load(p)[0])
            except Exception:
                off = kit_off_text(text)
        else:
            off = kit_off_text(raw.decode("utf-8", "replace"))
        _kit_off_blob[oid] = off
    return _kit_off_blob[oid]
def kit_off_at(c):
    """The kit's state as committed at `c` for the walk: True off, False on, None when `c` holds no sdd.toml, KIT_UNKNOWN
    when git cannot read its id or its blob (review round 26, L-2)."""
    s = f"{c}:{CONFIG_REL}"
    if not exists(s):
        if s in _fallback:   # review round 27, L1: "missing" from the one-by-one fallback may be a git error: confirm it
            ls = git("ls-tree", c, "--", CONFIG_REL)
            if ls is None or ls: return KIT_UNKNOWN
        return None   # no file: decided by the line (kit_line)
    oid = _oids.get(s) or git("rev-parse", "--verify", "-q", s)
    return kit_off_blob(oid) if oid else KIT_UNKNOWN
_kit_line = {}
def kit_line(base):
    """(commits newest first, off states, the shallow boundary commits) of `base`'s first-parent line, None when git cannot
    list it. A commit without the file takes the state of the nearest older commit holding it: it continues an off span,
    never starts one; with none it is on (the kit not yet adopted) only when the line's real root is reached, never at a
    shallow boundary, where what lies beyond is unknown (review rounds 22 and 24, L-2, M-1)."""
    if base not in _kit_line:
        line = git("rev-list", "--first-parent", base)
        if line is None: return None
        commits = line.split()
        prefetch(f"{c}:{CONFIG_REL}" for c in commits)
        state = [kit_off_at(c) for c in commits]
        for c, v in zip(commits, state):   # review round 26, L-2: an unreadable state fails the check and counts as off
            if v == KIT_UNKNOWN:
                fail(f"the kit's state at commit {c[:12]} cannot be read (git cannot read its {CONFIG_REL}): the commits merged"
                     " while the kit was off cannot be found, so they cannot be judged (REQ-KITOFF-04, C-32 v0.11)")
        state = [True if v == KIT_UNKNOWN else v for v in state]
        sf = git("rev-parse", "--git-path", "shallow")
        try: shallow = set((ROOT / sf).read_text(encoding="utf-8").split()) if sf else set()
        except OSError: shallow = set()
        older = True if commits and commits[-1] in shallow else None
        for k in range(len(state) - 1, -1, -1):
            if state[k] is None: state[k] = bool(older)
            else: older = state[k]
        _kit_line[base] = (commits, state, shallow)
    return _kit_line[base]
def kit_on_base(base):
    """(commit, None): `base` when the kit is on there, else the nearest commit of `base`'s first-parent line where it is
    on; (None, why) when that line has none (review round 20, M-1: rows merged while the kit was off are judged when it is
    turned on, REQ-KITOFF-04). A commit without sdd.toml takes the state of the nearest older commit of the line holding
    one, on when there is none and the line's real root is reached (the kit not yet adopted), never at a shallow boundary,
    where what lies beyond is unknown; so one that deletes it inside the span the kit was off does not end that span
    (review rounds 21, 22 and 23, M-1, L-2)."""
    if not CONFIG_REL: return base, None
    if kit_off_at(base) is False: return base, None
    line = kit_line(base)
    if line is None: return None, "its first-parent line cannot be read"
    commits, state, shallow = line
    last = commits[-1] if commits else base
    for c, v in zip(commits, state):
        if not v: return c, None
    if last in shallow:
        if not any(exists(f"{c}:{CONFIG_REL}") for c in commits):   # review round 23, L-2
            return None, (f"no fetched commit of its first-parent line holds {CONFIG_REL}, and the line ends at the shallow"
                          f" boundary {last[:12]} (fetch the full history)")
        return None, (f"its first-parent line ends at the shallow boundary {last[:12]} with the kit still off (fetch the full"
                      " history)")
    return None, f"the kit is off at {last[:12]}, where its first-parent line begins: it was off since the line began"
GOD_CREATION = False   # a push run creating the working branch with the key off: nothing to judge (review round 14)
def god_base():
    """(commit, found, working branch, off_from) of the base GOD rows and the key are judged against (see 8c); commit None
    when HEAD names no commit. Never a silent fallback (review round 4, M-1). off_from is None, or, when the kit is off at
    the base, the nearest commit of the base's first-parent line with the kit on (kit_back): the commits merged while the
    kit was off are then replayed as pushes (review rounds 23 and 24)."""
    global GOD_CREATION
    head = git("rev-parse", "--verify", "-q", "HEAD^{commit}")
    if not head: return None, False, resolved(WKS), None
    shallow_ = git("rev-parse", "--is-shallow-repository") == "true"
    def kit_back(b):
        # review rounds 20 and 24, M-1: whatever run kind computed the base, a base with the kit off already holds lines
        # merged while it was off, which no run judged (--check passes without checking while off, REQ-KITOFF-02); the
        # commits of its first-parent line since the key was set are replayed (REQ-KITOFF-04, review round 25): each with
        # the kit off as its own push, each maximal run of consecutive commits with the kit on as one push, so a turn-on
        # that no run saw at a tip (pushed or rebase-merged with the next turn-off) does not end the span
        if not b: return b
        on, why = kit_on_base(b)
        if on is None:
            state = (f"the kit is off ([kit] off = true in {CONFIG_REL})" if exists(f"{b}:{CONFIG_REL}") else
                     f"the kit is not on (there is no {CONFIG_REL})")   # review round 23, L-2
            fail(f"{state} at the base {b[:12]} that GOD rows and"
                 f" enforcement.god_risks_from_dec are judged against, and no commit of its first-parent line has it on ({why}):"
                 " the lines merged while it was off cannot be judged (REQ-KITOFF-04, C-32 v0.11)")
            return b
        if on != b:
            print(f"the kit is off at the base {b[:12]} (judged against {on[:12]} and earlier): the commits of its first-parent"
                  " line since enforcement.god_risks_from_dec was set are replayed, each with the kit off as its own push and"
                  " each run of consecutive commits with the kit on as one push, as judged with the kit on (REQ-KITOFF-04)")
        return on
    base, found, reported = None, False, None
    if CI_EVENT == "pull_request":   # the gate's merge ref: the base branch's tip is its first parent
        parents = (git("rev-list", "--parents", "-n", "1", head) or "").split()[1:]
        to = os.environ.get("GITHUB_BASE_REF", "")
        if len(parents) != 2:
            fail(f"a pull-request run (GITHUB_EVENT_NAME={CI_EVENT}) whose HEAD is not the gate's merge ref (a merge commit of"
                 " the base branch's tip and the pull request): the base GOD rows and enforcement.god_risks_from_dec are judged"
                 " against cannot be read (C-32 v0.11)")
        else:
            ok = on_first_parent(parents[0], f"refs/remotes/origin/{to}") if to else None
            if ok is None:
                reported = f"refs/remotes/origin/{to}"
                fail(f"a pull-request run: refs/remotes/origin/{to or '<GITHUB_BASE_REF unset>'} names no commit, so the merge"
                     " ref's first parent cannot be checked as the base branch's tip (fetch the full history; C-32 v0.11)")
            elif not ok:
                fail(f"a pull-request run: the merge ref's first parent {parents[0][:12]} is not refs/remotes/origin/{to} nor on its"
                     " first-parent line, so it is not the base branch's tip (C-32 v0.11)")
            base, found = parents[0], True
    elif CI_EVENT == "push" and os.environ.get("GITHUB_REF", "").startswith("refs/tags/"):
        base, found = head, True   # a release tag adds no line: its commit must lie on the working branch's line (below)
    elif CI_EVENT == "push":   # a push to the working branch: the tip before it (review round 13, M-1)
        before, bad = push_before()
        line_ = git("rev-list", "--first-parent", head)
        if before and re.fullmatch(r"0+", before):
            # review round 14 (departure 2): an all-zero before is the branch's creation. With the key 0 at HEAD and no
            # commit of HEAD's first-parent line setting it above 0 there is nothing to judge, so the run warns; otherwise
            # it fails. Never the merge-base below: a creation push has no base to judge against. Review round 15 (M-C):
            # a commit reachable from a tag or a remote-tracking ref that sets the key above 0 fails it too, so a working
            # branch deleted and recreated at a commit before the adoption is seen while a ref still holds the adoption
            set_ = first_key_set("--first-parent", head)
            kept = None if set_ else first_key_set("--tags", "--remotes")
            if key_at(head) == 0 and not set_ and not kept:
                GOD_CREATION = True
                warn("a push run creating the branch (github.event.before is all zero), with enforcement.god_risks_from_dec 0"
                     " at HEAD and never set above 0 on its first-parent line: no GOD row is judged (C-32 v0.11)")
            else:
                fail("a push run creating the branch (github.event.before is all zero), but enforcement.god_risks_from_dec is"
                     + (f" set to {set_[0]} by commit {set_[1][:12]} on HEAD's first-parent line" if set_ else
                        f" set to {kept[0]} by commit {kept[1][:12]}, reachable from a tag or a remote-tracking ref (a working"
                        " branch deleted and recreated)" if kept else " not 0 at HEAD")
                     + ": a push that creates the branch has no previous tip, so the lines it adds cannot be judged (C-32 v0.11)")
            return head, False, resolved(WKS), None
        if not before:
            fail(f"a push run whose event names no previous tip (github.event.before is {bad} in GITHUB_EVENT_PATH"
                 f" {os.environ.get('GITHUB_EVENT_PATH') or '(unset)'}): the lines the push adds cannot be judged (C-32 v0.11)")
        elif line_ is None or before not in line_.split():
            fail(f"a push run whose previous tip {before[:12]} (github.event.before) is not on HEAD's first-parent line (a"
                 " force push, or a tip not fetched): the lines the push adds cannot be judged (C-32 v0.11)")
        else:
            base, found = before, True
    if base is None:   # a local run (and any other CI event): the merge-base with the working branch
        base = merge_base_of(WKS)
        found = bool(base)
    # no base: HEAD's committed sdd.toml, never the working tree's alone; the base is never moved, so a project that adopted
    # the kit while it was off reads its working branch there (review round 22, L-3)
    wks, probe = WKS, base or head
    where = f"{'the base ' if base else 'HEAD '}{probe[:12]}"
    raw = branch_at(probe)
    at_base = working_names(raw) if raw is not None else None
    source = (wk_source(raw, f"as committed at {where}") if raw is not None else
              wk_source(CFG["implementation"]["branch"], "in this change's own sdd/sdd.toml"))
    if raw is None and CONFIG_REL:
        # the working branch and the key are the change's own; a gate run fails when a commit since the base sets the key
        # above 0 (a change from a line that set it, or an adoption that sets it: adopt with 0 and set the key in a later
        # pull request); otherwise it warns, so the adopting pull request (key 0 by default) passes; a local run warns
        # (review rounds 6, 7 and 8, H-1, M-1)
        set_in = first_key_set(f"{base}..{head}" if base else head)
        if set_in:
            (fail if CI_EVENT in ("pull_request", "push") else warn)(
                f"{where} holds no readable {CONFIG_REL}, but commit {set_in[1][:12]} since it sets"
                f" enforcement.god_risks_from_dec = {set_in[0]}: the working branch {WK or '(none)'} and the key, which GOD rows"
                f" are judged by, are this change's own here ({source}), so a gate run cannot judge them; adopt with 0 and set"
                " the key in a later pull request (review rounds 6, 7 and 8, H-1, M-1)")
        else:
            warn(f"{where} holds no readable {CONFIG_REL}: the working branch {WK or '(none)'} is taken from this change's own"
                 f" configuration ({source}), and no commit since the base sets enforcement.god_risks_from_dec above 0 (the"
                 " kit's adoption: the key is off by default, C-32 v0.11)")
    # the working branch is read from the base, never from the change itself (review round 4, H-1). Its names are
    # implementation.branch and implementation.branch_aliases. The change's implementation.branch must be one of the
    # base's names. So the rename of the working branch adds the new name as an alias first (DEC-453, step 2). Only
    # after the rename on GitHub (step 3) does a later change make it implementation.branch (step 4). An alias that the
    # change adds counts only from the commit that merges it
    if at_base is not None and (WK or at_base) and WK not in at_base:
        fail(f"configuration: implementation.branch names {WK or '(none)'} here but {' or '.join(at_base) or '(none)'} as"
             f" committed at {where}: the working branch, whose history GOD rows and"
             " enforcement.god_risks_from_dec are judged against, is read from that commit's sdd/sdd.toml, never from the"
             " change's own (review round 4, H-1). A change of implementation.branch to a name that the base does not list"
             " in implementation.branch or implementation.branch_aliases cannot pass its own check: it is"
             " merged by an owner bypass and recorded by a decision row in an analyst session (review round 5, M-1)")
    if at_base is not None and at_base != wks:
        wks = at_base
        if CI_EVENT not in ("pull_request", "push"):
            base = merge_base_of(wks); found = bool(base)
    to = os.environ.get("GITHUB_BASE_REF", "")
    if CI_EVENT in ("pull_request", "push") and len(wks) > 1:
        # review 6074616562 (H2): the working branch has more than one name. A gate run accepts only the name that the
        # event gives as repository.default_branch. A stale branch of the other name is then never the base
        default = event_default_branch()
        if default not in wks:
            fail(f"a {CI_EVENT} run, and the working branch has the names {' and '.join(wks)} ({source}). The event in"
                 f" GITHUB_EVENT_PATH gives repository.default_branch as {default or '(none)'}. The run accepts only the"
                 " default branch, and it must be one of these names (C-32 v0.11)")
        wks = [default] if default in wks else []
    ref = os.environ.get("GITHUB_REF", "")
    if CI_EVENT == "push" and not REPLAY_UNIT and ref.startswith("refs/heads/") and wks and ref[len("refs/heads/"):] not in wks:
        # review 6074616562 (M3): a push run judges only a push to the working branch, with one name too. A replayed
        # push is not checked: the replay sets GITHUB_REF itself, from the working branch of the run (M-new-2)
        fail(f"a push run to {ref}, but the working branch is {' or '.join(wks)} ({source}). GOD rows and"
             " enforcement.god_risks_from_dec are judged only on a push to the working branch (C-32 v0.11)")
    wk = to if CI_EVENT == "pull_request" and to and to in wks else resolved(wks)
    held = [n for n in wks if git("rev-parse", "--verify", "-q", f"refs/remotes/origin/{n}^{{commit}}")]
    if CI_EVENT not in ("pull_request", "push") and len(held) > 1:
        # review 6074616562 (M2): after the rename on GitHub, a clone can keep the ref of the old name. This run uses the
        # first name that resolves, and that ref can be stale
        warn(f"the refs of more than one name of the working branch resolve here ({', '.join(f'refs/remotes/origin/{n}' for n in held)})."
             f" This run uses refs/remotes/origin/{wk}. If GitHub has renamed the branch, run git fetch --prune origin to"
             " remove the stale ref (C-32 v0.11)")
    if CI_EVENT == "pull_request" and base and (not wks or to not in wks):
        # an older commit of the working branch's line, under another name, would be an older base: an older key floor and
        # fewer rows held (review round 5, H-1); an unknown working branch fails too (review round 6, H-1); the gate does
        # not re-run on a retarget in a workflow without the edited trigger, as this repository's today, so a new push
        # re-runs it (review round 9, M-2)
        fail(f"a pull-request run into {os.environ.get('GITHUB_BASE_REF', '') or '(GITHUB_BASE_REF unset)'}, but the working"
             f" branch is {' or '.join(wks) or '(none)'} ({source}): GOD rows and enforcement.god_risks_from_dec are judged only on a pull"
             " request into the working branch (C-32 v0.11)")
    if not base:
        if wks:
            (fail if IN_CI else warn)(f"neither {working_refs(wks)} shares a commit with HEAD: there is"
                                      " no base, so the whole decision log from the cut-over line and the progress rows dated"
                                      " at or after the cut-over row's time are judged as added, and the floor of"
                                      " enforcement.god_risks_from_dec is read from HEAD's history (fetch the working branch;"
                                      " C-32 v0.11)")
        return head, False, wk, None
    if wk:
        ok = on_first_parent(base, f"refs/remotes/origin/{wk}")
        if ok is None and IN_CI and reported != f"refs/remotes/origin/{wk}":
            fail(f"refs/remotes/origin/{wk} names no commit in the gate's checkout: the base {base[:12]} cannot be checked against"
                 " the working branch (fetch the full history; C-32 v0.11)")
        elif ok is False:
            (warn if shallow_ else fail)(
                f"the base {base[:12]} that GOD rows and enforcement.god_risks_from_dec are judged against is not on the"
                f" first-parent line of refs/remotes/origin/{wk}" + (" (shallow clone: not decided)" if shallow_ else
                f": merge refs/remotes/origin/{wk} into this branch, or fetch it (C-32 v0.11)"))
    off_from = kit_back(base) if not REPLAY_UNIT else None   # review round 23: the commits merged while the kit was off are replayed from here
    return base, found, wk, (off_from if off_from and off_from != base else None)
GOD_BASE, GOD_BASE_FOUND, GOD_WK, GOD_OFF_FROM = god_base()
def god_key_history(base):
    """first_key_set over `base`'s first-parent history. A side line's commits never count, so one that set a value and
    took it back cannot move the floor (review round 3, H-2)."""
    if not CONFIG_REL or not base: return None   # no commit yet: no history
    return first_key_set("--first-parent", base)
# the floor reads the history up to the unmoved base, so a key set while the kit was off stays set (review round 21, H-1)
was_set = god_key_history(GOD_BASE)   # none: the branch adopts the key, its own value counts
if was_set:
    v0, c0, dec0 = was_set
    if GOD_RISKS == 0 or GOD_RISKS > v0:
        fail(f"configuration: enforcement.god_risks_from_dec = {GOD_RISKS}, but commit {c0[:12]} set it to {v0}: once set it is never"
             f" switched off or moved later (C-32 v0.11, AC-87); DEC-{v0:03d} on stays checked")
        GOD_RISKS = v0
    if CFG["paths"]["decisions"] != dec0:
        fail(f"configuration: paths.decisions is {CFG['paths']['decisions']}, but it was {dec0} when commit {c0[:12]} set"
             " enforcement.god_risks_from_dec: the GOD record is not moved by a configuration edit (C-32 v0.11)")
def special(line): return bool(OVERRIDE.search(line) or RISKS_OF.search(line))   # a GOD row, or the correction of one
def row_id(line): return sdd_config.raw_cells(line)[0]
def body(line): return line.split("|", 2)[2] if line.count("|") >= 2 else line   # the row without its id cell
def replay(changes, seen):
    """Fold the base's own first-parent changes [(commit, removed lines, added lines)] into seen {id: [(line, commit)]},
    the texts each row from the cut-over on had there, first appearance first."""
    for commit_, _, add in changes:
        for ln in add:
            id_ = row_id(ln)
            if num(id_) >= GOD_RISKS and all(e[0] != ln for e in seen.get(id_, [])): seen.setdefault(id_, []).append((ln, commit_))
def blank(ln): return not ln.strip(" \t")   # a blank line: empty, or spaces and tabs only (review round 15, L-a)
def lf(t): return t.replace("\r\n", "\n")   # a CRLF is one LF, as git stores it with core.autocrlf (review round 11, L-4)
def changes_of(hist):
    """[(commit, removed decision lines, added decision lines)] of a text_log output, split on "\n" only."""
    out, cur = [], None
    for ln in lf(hist).split("\n"):
        if ln.startswith("commit "): cur = (ln[7:], [], []); out.append(cur)
        elif cur and ln.startswith("-| DEC-"): cur[1].append(ln[1:])
        elif cur and ln.startswith("+| DEC-"): cur[2].append(ln[1:])
    return out
# The one permitted edit of a merged row (DEC-549, DEC-550): DEC-058 as merged, and the same row with an address masked.
# Only these hashes name the two texts. No other edit gets an entry here without a decision of the approver.
MASKED_ROW = ("782d39b1856765b3ca8deb7369add28345eec5885a1b704d92441c034372df30", "b5c775ba251bee76c50339ae4b9ffa4c75bc7c873c5c5249e4d7a954bccb8a56")
def with_masked_row(base_lines, lines):
    """`base_lines` with the merged row of MASKED_ROW in its masked text, when `lines` holds that text. So the append-only
    rule sees no change in that one row at its own place, and sees every other change."""
    before, after = MASKED_ROW
    masked = next((ln for ln in lines if sha256(ln.encode("utf-8")) == after), None)
    if base_lines is None or masked is None: return base_lines
    return [masked if sha256(ln.encode("utf-8")) == before else ln for ln in base_lines]
def added_lines(base_lines, lines):
    """(the indices of `lines` a change adds to `base_lines`, [(base index, base line)] it changes or removes); every
    index when there is no base (None)."""
    if base_lines is None: return list(range(len(lines))), []
    add, gone = [], []
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, base_lines, lines, autojunk=False).get_opcodes():
        if op in ("replace", "insert"): add += range(j1, j2)
        if op in ("replace", "delete"): gone += [(k, base_lines[k]) for k in range(i1, i2)]
    return add, gone
if GOD_RISKS and not GOD_CREATION:
    h(f"GOD rows (from DEC-{GOD_RISKS:03d}: risks stated, added lines plain, never edited once on the base)")
    rel_dec = DECISIONS.relative_to(ROOT).as_posix()
    if git("rev-parse", "--is-shallow-repository") == "true":
        warn(f"shallow clone: the first appearance of a GOD row is read only from the commits fetched (fetch the full history)")
    # read as bytes, so a lone CR reaches the separator check (universal newlines would hide it; review round 10, L-5); a
    # CRLF, as a checkout with core.autocrlf writes it, is one LF, as git stores it (review round 11, L-4)
    raw = DECISIONS.read_bytes().decode("utf-8") if DECISIONS.is_file() else ""
    if SEPARATORS.search(raw):
        fail(f"{rel_dec} holds a line break other than \\n (a CR not followed by LF, form feed, U+0085, U+2028 or the like):"
             " rows are compared as git splits them, so remove it")
    all_lines = lf(raw).split("\n")
    rows_at = [(n, int(m[1]), m[1]) for n, ln in enumerate(all_lines) if (m := DEC_START.match(ln))]
    # the cut-over line: the first row numbered the cut-over or later; past the last row when none is (review round 12, R3)
    cut_line = next((n for n, v, _ in rows_at if v >= GOD_RISKS), rows_at[-1][0] + 1 if rows_at else len(all_lines))
    base_c = GOD_BASE if GOD_BASE_FOUND else None   # no base: nothing is held (review round 12, R1)
    key_on_base = bool(base_c and was_set)
    def blob_at(c, rel_):
        """The text of `rel_` as commit `c` holds it ("" when it holds none), None when there is no commit."""
        return lf(git("cat-file", "blob", f"{c}:{rel_}") or "") if c else None
    def base_blob(rel_): return blob_at(base_c, rel_)
    def dec_rules(base_lines, all_lines, GOD_RISKS, key_on_base, base_c):
        """The line rules of the decision log for one change from `base_lines` (as commit `base_c` holds it; None: no base)
        to `all_lines`, with the key GOD_RISKS and key_on_base saying whether the base held it: R1, the append-only rule,
        the row form, numbering and time from the cut-over line, and the rules every added line meets. Run for this change
        and, in a replayed push, for that push (review round 27)."""
        rows_at = [(n, int(m[1]), m[1]) for n, ln in enumerate(all_lines) if (m := DEC_START.match(ln))]
        cut_line = next((n for n, v, _ in rows_at if v >= GOD_RISKS), rows_at[-1][0] + 1 if rows_at else len(all_lines))
        add, gone = added_lines(with_masked_row(base_lines, all_lines), all_lines)
        if key_on_base:   # R1: once the base holds the key, every line it holds stays byte for byte
            for k, ln in gone:
                fail(f"{rel_dec}: line {k + 1} of the base {base_c[:12]} ({short(ln, 30)!r}) is changed or removed: once the base"
                     " holds enforcement.god_risks_from_dec every line it holds stays as written; a row is corrected by a new row"
                     " (C-32 v0.11, AC-87)")
        before, later = [], [None] * len(all_lines)   # the highest row number before each line; of a held row after it
        top = None
        for ln in all_lines:
            before.append(top)
            if m := DEC_START.match(ln): top = int(m[1]) if top is None else max(top, int(m[1]))
        top, add_set = None, set(add)
        # the append-only rule (review rounds 14 and 15, AO, L-a): once the base holds the key every added line, a blank one
        # too, comes after the last line (not blank) the base holds
        last_held = max((n for n in range(len(all_lines)) if n not in add_set and not blank(all_lines[n])), default=-1)
        # review round 15 (M-D): the latest time of any row before each line, so an added row is never dated before it
        latest, latest_at = [], None
        for ln in all_lines:
            latest.append(latest_at)
            if DEC_START.match(ln) and ln.count("|") > 2 and (t_ := when(ln.split("|")[2].strip())):
                latest_at = t_ if latest_at is None else max(latest_at, t_)
        for n in range(len(all_lines) - 1, -1, -1):
            later[n] = top
            if n not in add_set and (m := DEC_START.match(all_lines[n])): top = int(m[1]) if top is None else max(top, int(m[1]))
        for n in add:   # R1, R2: the added lines from the cut-over on (every added line once the base holds the key)
            ln = all_lines[n]
            m = DEC_START.match(ln)
            if key_on_base and n < last_held:   # the append-only rule (review rounds 14 and 15, AO, L-a)
                what = f"DEC-{m[1]}" if m else "a blank line" if blank(ln) else f"the line {short(ln, 30)!r}"
                fail(f"{rel_dec}:{n + 1}: {what} is added before line {last_held + 1}, which the base holds: once the base holds"
                     " enforcement.god_risks_from_dec the log is append-only, every added line, a blank one too, after the last"
                     " line the base holds (C-32 v0.11)")
            if blank(ln): continue
            if key_on_base or n >= cut_line:   # the row form and the numbering start at the cut-over line
                if not m:
                    fail(f"{rel_dec}:{n + 1} is not a decision row ({short(ln, 30)!r}): an added line of the log is blank or begins"
                         " exactly \"| DEC-<digits> |\", ASCII digits, so no row escapes the GOD checks (C-32 v0.11)")
                    continue
                v, d = int(m[1]), m[1]
                if v < GOD_RISKS:
                    fail(f"{rel_dec}:{n + 1}: DEC-{d} is added below the cut-over DEC-{GOD_RISKS:03d}: a row added from the cut-over on"
                         " is numbered the cut-over or later (C-32 v0.11)")
                if d != f"{v:03d}":
                    fail(f"{rel_dec}:{n + 1}: DEC-{d} is not written DEC-{v:03d}: an added row's number has three digits at least and"
                         " no other leading zero (C-32 v0.11)")
                if before[n] is not None and v <= before[n]:
                    fail(f"{rel_dec}:{n + 1}: DEC-{d} does not follow DEC-{before[n]:03d}: an added row is numbered above every row before"
                         " it, so no row is slipped in among earlier ones (C-32 v0.11)")
                if later[n] is not None and v <= later[n]:   # review round 13, L-6: above every row of the file
                    fail(f"{rel_dec}:{n + 1}: DEC-{d} is not above DEC-{later[n]:03d} after it: an added row is numbered above every"
                         " row in the file (C-32 v0.11)")
                cell = ln.split("|")[2].strip() if ln.count("|") > 2 else ""
                t_n = when(cell) if TIME_CELL.match(cell) else None
                if not t_n:   # review rounds 14, 16 and 17, L-2, L1, M-1
                    fail(f"{rel_dec}:{n + 1}: DEC-{d}'s time cell ({short(cell, 30)!r}) does not parse as \"YYYY-MM-DD HH:MM +HH\""
                         " (or -HH, the hours 00 to 14, an optional MM or :MM after it, the zone directly after the time): an added"
                         " row from the cut-over"
                         " line on is dated, since the cut-over time and the progress rows judged from it are read from it"
                         " (C-32 v0.11)")
                elif t_n > CHECK_NOW + datetime.timedelta(hours=24):   # review round 16, L2: no row is dated ahead
                    fail(f"{rel_dec}:{n + 1}: DEC-{d} is dated {t_n:%Y-%m-%d %H:%M %z}, later than {CHECK_NOW:%Y-%m-%d %H:%M %z}, the time of this run,"
                         " plus 24 hours: an added row is dated no later than that, so no row is dated ahead to"
                         " stay the latest (C-32 v0.11)")
                elif latest[n] is not None and t_n < latest[n]:   # review round 15, M-D
                    fail(f"{rel_dec}:{n + 1}: DEC-{d} is dated {t_n:%Y-%m-%d %H:%M %z}, earlier than {latest[n]:%Y-%m-%d %H:%M %z}, the"
                         " latest time of a row before it: an added row from the cut-over line on is dated no earlier than any row"
                         " before it in the file, so no row is backdated (C-32 v0.11)")
            elif not base_c:
                continue   # no base: the lines before the cut-over line are history
            elif OVERRIDE.search(ln):   # review round 15, L-c: the adopting change adds no override: before the cut-over line
                fail(f"{rel_dec}:{n + 1}{f' DEC-{m[1]}' if m else ''} carries override: and is added before the cut-over line"
                     f" {cut_line + 1}: a change, the one adopting enforcement.god_risks_from_dec included, adds or edits no line"
                     " carrying override: before it, since such a row is never judged for its risks (C-32 v0.11)")
            # every added line, in the adopting change too, passes the line rules (review round 13, L-4)
            if why := line_problem(ln):
                fail(f"{rel_dec}:{n + 1}{f' DEC-{m[1]}' if m else ''} {why} (C-32 v0.11)")
    base_dec = base_blob(rel_dec)
    base_dec_lines = base_dec.split("\n") if base_dec is not None else None
    dec_rules(base_dec_lines, all_lines, GOD_RISKS, key_on_base, base_c)
    lines_now = [ln for ln in all_lines if DEC_START.match(ln)]
    current = {}   # id -> its line, split on "\n" only, as git splits the history
    for ln in lines_now: current.setdefault(row_id(ln), ln)
    base_rows = {}
    for ln in base_dec_lines or []:
        if ln.startswith("| DEC-"): base_rows.setdefault(row_id(ln), ln)
    seen_base = {}
    h_base = text_log(rel_dec, "--first-parent", base_c) if base_c else ""   # the base's own line (review round 3, H-1)
    if GOD_BASE is None or h_base is None: fail(f"the history of {rel_dec} could not be read: GOD rows cannot be checked for edits (C-32 v0.11)")
    replay(changes_of(h_base or ""), seen_base)
    held = set(seen_base) | set(base_rows)   # the ids the base holds; any other row is corrected freely before its merge
    def first_at(i):
        """The commit a row's cited files are read at: for an id the base holds, where it first appeared on the base's
        first-parent line (review round 4, M-2); for any other, HEAD, which in the gate's pull-request run is the merge
        commit the row will first appear in on the working branch (review round 5, H-2)."""
        if i not in held: return "HEAD"
        es = seen_base.get(i)
        return es[0][1] if es else base_c
    protected = {i for i, es in seen_base.items() if any(special(e[0]) for e in es)}
    protected |= {i for i, line in current.items() if num(i) >= GOD_RISKS and special(line)}
    for i in sorted(protected, key=num):
        if i not in current:   # only a row the base holds is in seen_base
            src = next((f"commit {e[1][:12]}" for e in seen_base.get(i, []) if special(e[0])), "the base")
            fail(f"{i} is a GOD row (or the correction of one) first recorded in {src} on the base and is no longer in {rel_dec}:"
                 " such a row is never removed (C-32 v0.11)")
            continue
        line = current[i]
        if i in held:   # R1: a row the base holds never changes
            es = seen_base.get(i)
            first, at_ = (es[0][0], f"in commit {es[0][1][:12]}") if es else (base_rows.get(i), f"in the base {base_c[:12]}")
            if first is not None and first != line:
                fail(f"{i} is a GOD row (or the correction of one) and its text differs from its first appearance {at_} on the"
                     f" base: a row the base holds is never edited (C-32 v0.11; DEC-178 does not apply); restore it and correct it"
                     f" by a new row citing {i}")
        why = risks_problem(line, first_at(i)) if OVERRIDE.search(line) else None
        if why:
            fix = next((j for j, l2 in current.items() if num(j) > num(i) and i in RISKS_OF.findall(l2) and not risks_problem(l2, first_at(j))), None)
            if not fix:
                fail(f"{i} carries override: tokens but {why}, and no later decision row carrying risks-of:{i} states them (constitution v0.11 C-32, AC-87)")
    # R3 (review round 12): the GOD record is the decision log. The cut-over time is the time of the first row numbered
    # the cut-over or later, as cut_line reads it; a progress row the base does not hold is judged whatever its time cell
    # says; without a base, the rows dated at or after the cut-over time and those whose time does not parse are judged
    cut = next((when(all_lines[n].split("|")[2].strip()) for n, v, _ in rows_at if v >= GOD_RISKS and all_lines[n].count("|") > 2), None)
    rel_prg = PROGRESS.relative_to(ROOT).as_posix()
    # the progress log and every progress archive, read as bytes and split as git splits them, on "\n" only (review round
    # 13, H-1): a lone CR, a form feed or U+2028 inside a row would hide the rest of it from rows() and so from 8b and 8c
    p_files = sorted(f_ for f_ in ARCHIVE.glob("progress-*.md") if re.fullmatch(r"progress-\d{4}-\d\d\.md", f_.name)) + [PROGRESS]
    p_text = {}
    for f_ in p_files:
        if not f_.is_file(): continue
        raw_p = f_.read_bytes().decode("utf-8")
        rel_f = f_.relative_to(ROOT).as_posix()
        if SEPARATORS.search(raw_p):
            fail(f"{rel_f} holds a line break other than \\n (a CR not followed by LF, form feed, U+0085, U+2028 or the like):"
                 " rows are judged as git splits them, so remove it")
        p_text[rel_f] = lf(raw_p).split("\n")
    def prg_rules(p_text, base_c, GOD_RISKS, cut):
        """The rules of the progress log and its archive {path: lines} for one change from commit `base_c` (None: no
        base), with the key GOD_RISKS and the cut-over time `cut`, the rows the base holds judged too."""
        held_prg = None   # the progress lines the base holds, its archive included
        if base_c:
            base_prg = (blob_at(base_c, rel_prg) or "").split("\n")
            base_held = set(base_prg); held_prg = set(base_held)
            rel_arch = ARCHIVE.relative_to(ROOT).as_posix()
            base_arch = {}
            for f_ in (git("ls-tree", "-r", "--name-only", base_c, "--", rel_arch + "/") or "").split("\n"):
                if f_.endswith(".md"): base_arch[f_] = lf(git("cat-file", "blob", f"{base_c}:{f_}") or "").split("\n"); held_prg |= set(base_arch[f_])
        for rel_f, p_lines in p_text.items():
            for line in p_lines:
                if not line.startswith("| PRG-"): continue
                c = sdd_config.cells(line, 6); i = c[0]; t = when(c[1]) if len(c) > 1 else None
                if held_prg is not None and line in held_prg:   # a row the base holds: from the cut-over row's time on
                    if cut and t and t >= cut and OVERRIDE_PRG.search(line):   # 8b's reading of a progress row (review round 13, L-3)
                        fail(f"{i} is a progress row carrying override: tokens at or after DEC-{GOD_RISKS:03d}'s time: a GOD act is a decision row (C-32 v0.11)")
                    continue
                if held_prg is None and t is not None and not (cut and t >= cut): continue   # no base: history before the cut-over
                if OVERRIDE.search(line):
                    fail(f"{i} is a progress row carrying override: tokens that the base does not hold: a GOD act is a decision row (C-32 v0.11)")
                elif why := line_problem(line):
                    fail(f"{i} is a progress row that {why} (C-32 v0.11)")
        if held_prg is not None:   # R3: the added lines that are no row (review round 13, M-3, M-4)
            for rel_f, p_lines in p_text.items():
                if rel_f == rel_prg:   # an added line of the progress log is blank or a row, as in the decision log
                    p_add, _ = added_lines(base_prg, p_lines)
                    for n in p_add:
                        ln = p_lines[n]
                        if PRG_START.match(ln) or blank(ln): continue
                        fail(f"{rel_prg}:{n + 1} is not a progress row ({short(ln, 30)!r}): an added line of the progress log is blank or"
                             " begins exactly \"| PRG-<digits> |\", so no GOD act is recorded outside a row (C-32 v0.11)")
                    continue
                # an archive holds only lines moved verbatim from the base's progress log and its fixed header
                month = re.fullmatch(r".*/progress-(\d{4}-\d\d)\.md", rel_f)[1]
                head = {f"# Progress archive {month}", "", f"These rows were moved verbatim from {rel_prg} under DEC-155; the SHA-256 of"
                        " this file is recorded in MANIFEST.md beside it."}
                a_add, _ = added_lines(base_arch.get(rel_f, []), p_lines)
                for n in a_add:
                    ln = p_lines[n]
                    if ln in head or ln in base_held: continue
                    fail(f"{rel_f}:{n + 1} ({short(ln, 30)!r}) is a line the base does not hold and not one moved verbatim from"
                         f" {rel_prg}: an archive holds only the rows moved from the progress log and its fixed header (C-32 v0.11)")
    prg_rules(p_text, base_c, GOD_RISKS, cut)
    if GOD_OFF_FROM and base_c and was_set:
        # review rounds 23 to 28: the kit was off at the base, so pushes merged while it was off were never judged. The
        # first-parent commits of the base's line from the one that set the key on are replayed as the pushes the gate
        # would have judged with the kit on: each commit with the kit off is its own push; each maximal run of consecutive
        # commits with the kit on, the one holding the commit that set the key included, is one push. Every such push gets
        # the gate's own check, so its verdict is the gate's by construction, nothing stricter and nothing more lenient
        # (REQ-KITOFF-07: the gates and the records' rules do not change): this tool runs as a push run (--check,
        # github.event.before the first parent of the push's first commit) on a detached worktree of its last commit, with
        # the kit read as on, no replay of its own and the run's time, for every clock reading, min(this run's time, the
        # last commit's time) rounded up to the minute (SDD_REPLAY_UNIT, a nonce also written into the event file); its
        # failures, read whole from the JSON it writes, are this run's, named by the push, and a run of it that does not
        # write them fails too. No push is skipped (review round 28, M1). The worktree shares this repository's objects and
        # refs, so the history the check reads (the key's floor, the base's first-parent changes, first appearances) is
        # what a push run then would have read. The limits: the push time is not recorded, so the last commit's time stands
        # in for it; a commit with the kit off is one push even when it was pushed with others; refs (tags, remote-tracking
        # branches) are read as they are now; and the check is this run's tools, not those vendored at the push, so a rule
        # added since applies. A git error fails the replay, never skips it (review round 25, L-b) (REQ-KITOFF-04, C-32)
        v0, c0 = was_set[0], was_set[1]
        line_ = kit_line(base_c)
        if line_ is None or c0 not in line_[0]:
            fail(f"the first-parent line of {base_c[:12]} from commit {c0[:12]}, which set enforcement.god_risks_from_dec, cannot be"
                 " read: the commits merged while the kit was off cannot be judged (C-32 v0.11)")
        else:
            commits_, states_, _ = line_
            i0 = commits_.index(c0)
            def parent_of(i): return commits_[i + 1] if i + 1 < len(commits_) else None
            units, i = [], i0   # (first, last) indices, oldest first: an off commit alone, a run of on commits together
            while i >= 0:
                j = i
                if not states_[i]:
                    while j - 1 >= 0 and not states_[j - 1]: j -= 1
                units.append((i, j)); i = j - 1
            print(f"  {len(units)} push(es) since the key was set replayed, the kit off at the base")
            ct = {}
            tips = [commits_[b] for _, b in units]
            for k_ in range(0, len(tips), 500):
                for ln in (git("show", "-s", "--format=%H %ct", *tips[k_:k_ + 500]) or "").split("\n"):
                    if len(ln.split()) == 2 and ln.split()[1].isdigit():
                        ct[ln.split()[0]] = datetime.datetime.fromtimestamp(int(ln.split()[1]), datetime.timezone.utc)
            if units:
                import secrets, shutil, tempfile
                tmp = Path(tempfile.mkdtemp(prefix="sdd-replay-")).resolve(); wt = tmp / "tree"; ev = tmp / "event.json"
                fails_at = tmp / "fails.json"; nonce = secrets.token_hex(16)
                def git_(*a, cwd, timeout):   # no hook of the replayed history runs (review round 28, L4)
                    try:
                        return subprocess.run(["git", "-c", "core.hooksPath=/dev/null", *a], cwd=cwd, capture_output=True,
                                              timeout=timeout, env=ENV).returncode
                    except Exception:
                        return -1
                try:
                    if git_("worktree", "add", "-q", "--detach", str(wt), commits_[units[0][1]], cwd=ROOT, timeout=600) != 0:
                        fail("the commits merged while the kit was off cannot be checked out (git worktree add): they cannot be"
                             " judged (C-32 v0.11)")
                        units = []
                    for a, b in units:
                        first, x, parent = commits_[a], commits_[b], parent_of(a)
                        who = (f"commit {x[:12]}, replayed (the kit {'off' if states_[b] else 'on'} there)" if a == b else
                               f"commits {first[:12]}..{x[:12]}, replayed as one push (the kit on there)")
                        if x not in ct:
                            fail(f"{who}: its commit time cannot be read (git show): the push cannot be judged (C-32 v0.11)"); continue
                        if git_("checkout", "-q", "--detach", x, cwd=wt, timeout=600) != 0:
                            fail(f"{who}: it cannot be checked out (git checkout): the push cannot be judged (C-32 v0.11)"); continue
                        now_x = min(CHECK_NOW, ct[x]); by_commit = ct[x] < CHECK_NOW
                        if now_x.second or now_x.microsecond:   # a time cell holds minutes: round up, never earlier than the run
                            now_x = now_x.replace(second=0, microsecond=0) + datetime.timedelta(minutes=1)
                        ev.write_text(json.dumps({"before": parent or "0" * 40, "sdd_replay_nonce": nonce,
                                         "repository": {"default_branch": GOD_WK or ""}}), encoding="utf-8")
                        fails_at.unlink(missing_ok=True)
                        env = {k: v for k, v in os.environ.items() if not k.startswith("GITHUB_") and k not in ("SDD_KIT_REF", "SDD_CHECK_NOW", "SDD_ROOT", "SDD_REPLAY_FAILS")}
                        env.update(SDD_ROOT=str(wt), SDD_REPLAY_UNIT=nonce, SDD_REPLAY_FAILS=str(fails_at), SDD_CHECK_NOW=now_x.strftime("%Y-%m-%d %H:%M +0000"),
                                   GITHUB_ACTIONS="true", GITHUB_WORKSPACE=str(wt), GITHUB_EVENT_NAME="push",
                                   GITHUB_EVENT_PATH=str(ev), GITHUB_REF=f"refs/heads/{GOD_WK or ''}")
                        try:
                            r = subprocess.run([sys.executable, "-B", str(Path(__file__).resolve()), "--check"], cwd=wt, env=env,
                                               capture_output=True, timeout=900)
                            code, out, err = r.returncode, r.stdout.decode("utf-8", "replace"), r.stderr.decode("utf-8", "replace")
                        except Exception as e:
                            code, out, err = -1, "", str(e)
                        try: found_ = json.loads(fails_at.read_text(encoding="utf-8"))
                        except Exception: found_ = None
                        if not isinstance(found_, list) or not all(isinstance(f_, str) for f_ in found_): found_ = None
                        for f_ in found_ or []:   # review round 28, L2: the run's time there is the push's last commit's
                            fail(f"{who}: {f_.replace('the time of this run', 'its last commit time') if by_commit else f_}")
                        if found_ is None or (code != 0 and not found_):
                            last = next((ln for ln in reversed(err.strip().split("\n")) if ln.strip()), "no output")
                            fail(f"{who}: the push check did not complete (exit {code}: {short(last, 120)}): the push cannot be judged (C-32 v0.11)")
                finally:   # never `worktree prune`: it touches other worktrees of this repository (review round 28, L4)
                    git_("worktree", "remove", "--force", str(wt), cwd=ROOT, timeout=600)
                    shutil.rmtree(tmp, ignore_errors=True)
    god = sorted(i for i in protected if i in current and OVERRIDE.search(current[i]))
    print(f"  {len(god)} GOD row(s) from DEC-{GOD_RISKS:03d} on" if god else f"  none from DEC-{GOD_RISKS:03d} on")

h("Sessions and direction")
# DEC-155 (b): from session_row_from_prg on a session is one row written at its end, so a session:start there opens
# nothing live (9a fails it); .sdd/session.lock marks the live session instead
starts = [(i, c) for i, c, line in prg if mark(c) == "start" and not after_cut(i)]; ends = [(i, c) for i, c, line in prg if mark(c) == "end"]
locked = None   # (kind, started) of a well-formed session lock
if LOCK.is_file():
    lk = LOCK.read_text(encoding="utf-8", errors="replace").strip()
    m = re.fullmatch(r"kind=(analyst|implementer|other) started=(\d{4}-\d\d-\d\d \d\d:\d\d [+-]\d\d(?::?\d\d)?) branch=(\S+) what=(.*)", lk)
    if not (m and when(m.group(2))):
        warn(f"session lock {LOCK.relative_to(ROOT).as_posix()} is malformed (one line: kind=<analyst|implementer|other> started=YYYY-MM-DD HH:MM +ZZ branch=<name> what=<text>): {short(lk, 80)!r}")
    else:
        locked = (m.group(1), when(m.group(2))); age = (NOW - locked[1]).total_seconds() / 3600
        if age < LIVE_SESSION_HOURS: warn(f"session lock: {m.group(1)} session since {m.group(2)} ({age:.1f} h) — POSSIBLY LIVE: coordinate before writing (branch {m.group(3)}: {short(m.group(4), 80)})")
        else:
            # REC-AUDIT-005 tools-ci-1#8: say whether the session's commits are in, or which row likely closed it; not for
            # the current branch, always an ancestor of HEAD while its uncommitted work may be anywhere (review round 1 #4)
            b = m.group(3); closer = next((i for i, c in ends if when(c[1]) and when(c[1]) >= locked[1]), None)
            hint = (f"; branch {b} is merged into HEAD: its commits are in HEAD" if b != branch and not b.startswith("-") and git("merge-base", "--is-ancestor", f"refs/heads/{b}", "HEAD") is not None
                    else f"; possibly closed by {closer}, the first session:end row after its start" if closer else "; no session:end row is dated after its start")
            warn(f"stale session lock: {m.group(1)} session since {m.group(2)} ({age:.0f} h, branch {b}) — it may have stopped mid-work; check the working tree, then remove {LOCK.relative_to(ROOT).as_posix()}{hint}")
if starts:
    last_s = starts[-1]; last_e = ends[-1] if ends else None
    if not last_e or num(last_e[0]) < num(last_s[0]):
        t = when(last_s[1][1]); hours = (NOW - t).total_seconds() / 3600 if t else None
        if hours is not None and hours < LIVE_SESSION_HOURS:
            warn(f"session {last_s[0]} started {hours:.1f} h ago and has no session:end — POSSIBLY LIVE in this or another clone: coordinate before writing (one writing session per clone)")
        else:
            warn(f"last session {last_s[0]} has no session:end row ({f'{hours:.0f} h ago' if hours is not None else 'time unparsable'}) — it may have stopped mid-work; check the working tree and unpushed commits")
    else: print(f"  last session closed: {last_e[0]}")
elif ends: print(f"  last session closed: {ends[-1][0]} (no start row — pre-convention session)")
else: print("  no session rows yet")
# review 6236401287 M2: after the cut-over a session writes its row only at its end, so rows after the last session row
# are a session open here (its lock covers them) or in another clone, or one that stopped without its row
def tail_text(tail):   # "PRG-a[ to PRG-b], the latest x h ago" and that age in hours (None when unparsable)
    t = max(filter(None, (when(c[1]) for _, c in tail)), default=None); hours = (NOW - t).total_seconds() / 3600 if t else None
    return f"{tail[0][0]}{f' to {tail[-1][0]}' if len(tail) > 1 else ''}, " + (f"the latest {hours:.1f} h ago" if hours is not None else "times unparsable"), hours
last_end = max((n for n, (i, c, _) in enumerate(prg) if mark(c) == "end"), default=-1)
tail = [(i, c) for i, c, _ in prg[last_end + 1:] if work_row(i, c)]
if tail and not (locked and (NOW - locked[1]).total_seconds() < LIVE_SESSION_HOURS * 3600):
    txt, hours = tail_text(tail)
    warn(f"{len(tail)} row(s) after the last session row with no live session lock: a session is open here or in another clone ({txt})"
         + (" — POSSIBLY LIVE: coordinate before writing (one writing session per clone)" if hours is not None and hours < LIVE_SESSION_HOURS
            else " — it may have stopped mid-work without its row; check the working tree and unpushed commits"))
nexts = [re.search(r"next:(.*)$", line).group(1).strip(" |") for i, c, line in prg if re.search(r"next:", line)] \
     or [re.search(r"next:(.*)$", line).group(1).strip(" |") for i, c, line in decs if re.search(r"next:", line)]
print("  last recorded next step:", short(nexts[-1], 300) if nexts else "(none recorded)")
# hand-over (DEC-167): a session that ends on another branch than the working one names that branch or its pull request
# in next:, so the next session, on any machine, finds the work; detached checkouts (CI) and the working branch skip it.
# The working branch is implementation.branch or one of its aliases, else origin's default (a kit project may leave it
# unset); none: no check
# Without a remote nothing reaches another machine, so a repository with none (a fresh kit project) is skipped. Only a
# session row this branch added counts (the progress log against where the branch left the working branch, working tree
# included): a row inherited from the base was written for other work (#325 review L-1, #327 review M-1); no clock is read.
# The branch must be named as a whole word (punctuation may follow it), a pull request as PR #n or pull request #n in any
# case, or #nn (a bare one-digit #2 reads as "finding #2"). Known limit (#327 re-review L-A): only the working branch is a
# base, so a row from another feature branch this one started from or merged, or from a working branch newer than a stale
# origin/<working>, counts as added; the warning says so. Colour and textconv are off so a user's git config cannot hide the
# row (N-1), and the id cell may carry padding (N-3).
# The names of the working branch are this change's own names and the names in the sdd.toml at that merge-base (review
# 6074616562, L2). So a change that drops an alias from its own sdd.toml is still checked by the base's names. A kit
# project that leaves implementation.branch unset keeps origin's default as a name.
hand_base = merge_base_of(WKS) if last_end >= 0 and branch and branch != "HEAD" and WKS and git("remote") else None
hand_names = list(dict.fromkeys([*WKS, *((branch_at(hand_base) or []) if hand_base else [])]))
if last_end >= 0 and branch and hand_names and branch not in ("HEAD", *hand_names) and git("remote"):
    end_id, _, end_line = prg[last_end]
    base = hand_base
    added = git("diff", "--unified=0", base, "--", PROGRESS.relative_to(ROOT).as_posix()) if base else None
    mine = added is None or re.search(rf"(?m)^\+\|\s*{re.escape(end_id)}\s*\|", added) is not None   # base unknown: checked
    nxt = re.search(r"next:(.*)$", end_line)
    named = nxt and (re.search(rf"(?<![\w./-]){re.escape(branch)}(?![\w/-]|\.\w)", nxt.group(1))
                     or re.search(r"(?i)\b(?:PR|pull request) ?#\d+|(?<![\w#])#\d{2,}\b", nxt.group(1)))
    if mine and not named:
        warn(f"{end_id} ends a session on branch {branch}, but its next: names neither that branch nor a pull request (PR #n): "
             "a session on another machine cannot find the work (hand-over rule, AGENTS.md); if the row came from the working branch "
             "and origin/<working> is stale, run with --fetch; if it came from another feature branch this one started from or "
             "merged, end this branch's session with its own row")

# F-11: a writing session on another branch is invisible above (cloud sessions push their own branch and reach the
# default branch only on merge): look at remote branches committed within the live window for an open session:start
# whose row is not on this branch.
here = {line for _, _, line in prg}
rel = PROGRESS.relative_to(ROOT).as_posix()
cutoff = NOW.timestamp() - LIVE_SESSION_HOURS * 3600
recent = []
for ref_line in sdd_config.git_lines(git("for-each-ref", "--format=%(refname) %(committerdate:unix)", "refs/remotes/origin")):
    ref, _, ts = ref_line.rpartition(" ")   # fully qualified for git, shown without refs/remotes/ (review round 4, H-2)
    if ts.isdigit() and int(ts) >= cutoff and not ref.endswith("/HEAD") and ref != UP_REF: recent.append(ref)
blobs = {}   # one blob per distinct progress file, read once however many branches carry it (nit 3, review 6051592185)
if recent:
    try:
        r = subprocess.run(["git", "cat-file", "--batch-check=%(objectname) %(objecttype)"], cwd=ROOT, env=ENV, timeout=30,
                           input="".join(f"{ref}:{rel}\n" for ref in recent).encode(), capture_output=True)
        for ref, out in zip(recent, sdd_config.git_lines(r.stdout.decode())):
            oid, _, kind = out.partition(" ")
            if kind == "blob": blobs.setdefault(oid, []).append(ref)
    except Exception:
        blobs = {}
live = {}   # open session row, or the rows after a branch's last session row (review 6236401287 M2) -> branches
for oid, refs in blobs.items():
    open_s, rest = None, []
    for row in sdd_config.git_lines(git("cat-file", "blob", oid)):
        c_ = sdd_config.cells(row) if row.startswith("| PRG-") else None
        k = mark(c_) if c_ else None
        if k == "start" and not after_cut(c_[0]): open_s = row   # DEC-155 (b): a start from the cut-over on opens nothing live
        elif k == "end": open_s, rest = None, []   # a one-row session is a session:end row
        elif c_ and work_row(c_[0], c_): rest.append((row, c_))
    rest = tuple((c_[0], tuple(c_)) for row, c_ in rest if row not in here)   # hashable: the key of live
    if open_s and open_s not in here: live.setdefault(open_s, []).extend(refs)
    elif rest: live.setdefault(rest, []).extend(refs)
for open_s, refs in live.items():
    where = f"branch {refs[0].removeprefix('refs/remotes/')}" + (f" and {len(refs) - 1} other branch(es)" if len(refs) > 1 else "")
    if isinstance(open_s, tuple):
        txt, hours = tail_text(open_s)
        if hours is not None and hours < LIVE_SESSION_HOURS:
            warn(f"{where} has {len(open_s)} row(s) after its last session row ({txt}) — POSSIBLY LIVE elsewhere: coordinate before writing the same records")
        continue
    cells = sdd_config.cells(open_s)
    t = when(cells[1]) if len(cells) > 1 else None
    if t and (NOW - t).total_seconds() < LIVE_SESSION_HOURS * 3600:
        warn(f"{where} has an open session {cells[0]} started {(NOW - t).total_seconds() / 3600:.1f} h ago — POSSIBLY LIVE elsewhere: coordinate before writing the same records")

h("Time sanity (append-only rows should not travel back in time)")
bad = 0
for name, rs in (("DEC", decs), ("PRG", prg)):
    prev = None
    for i, c, _ in rs:
        t = when(c[1])
        if t is None: bad += 1; print(f"  {i}: time cell unparsable: {short(c[1], 40)}"); continue
        if prev and t < prev[1]: bad += 1; print(f"  {i} ({t:%Y-%m-%d %H:%M}) is earlier than {prev[0]} ({prev[1]:%Y-%m-%d %H:%M})")
        prev = (i, t)
if not bad: print("  all rows in order")
else: print(f"  {bad} anomalies — append-only, so they stay; take new timestamps from `date '+%Y-%m-%d %H:%M %z'`, never from memory")
# LSN-017: a time quoted inside a row ("answer in session ≈ 13:58 +07", a read-back "2026-10-07T18:50:40Z") cannot be
# later than the row itself, unless it is announced as a future point (expiry, due, until, scheduled … or future:).
# A time without a date takes the row's date, or the day before or after when that is closer to the row; a dated time
# without a zone is in the row's offset; a time with neither date nor zone ("took 12:30") is not read. Both ends of a
# range "13:40–14:20 +07" are read, with the zone written after the end (N-M2, N-L1, N-L2, review 6053628761).
TIME = re.compile(r"(?<![\d:.])(?:(\d{4}-\d\d-\d\d)([T ]))?(\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(?![\d:]|\.\d)")
# a zone after the time: Z, UTC or GMT (any case, with an optional offset: "UTC+7"), or an offset after a space
# ("13:58 +07"), attached only in ISO form or as "+hh" before a word boundary ("13:20+07", never "09:40-10:20"); a full
# stop or a colon may follow ("+07.", "+07: Recommend A") (P-M1, P-L5; Q-M1, Q-M2 and nit 4, review 6055432905)
END = r"(?!\d|[:.]\d)"
ZONE = re.compile(r"Z\b|\s(?i:UTC|GMT)(?:\s?([+-])(\d{1,2})(?::?(\d\d))?" + END + r"|\b)|\s?([+-])(\d\d)(?::?(\d\d))?" + END)
RANGE_SEP = re.compile(r"\s*(?:-|–|—|to)\s*")
FUTURE = re.compile(r"\b(?:expir(?:e|es|ing|y|ation)|until|due(?!\s+to\b)|deadline|valid|laps(?:e|es|ing)|renew(?:s|al|ing)?|scheduled|planned|set for|before the)\b|future:", re.I)
CLAUSE_END = re.compile(r"[;|,]|\.\s")
QUOTED_PRG, QUOTED_DEC = CFG["enforcement"]["quoted_time_from_prg"], CFG["enforcement"]["quoted_time_from_dec"]

def zone_at(text, m):
    """(tzinfo or None, end of the zone text) for the zone written right after time match m."""
    z = ZONE.match(text, m.end())
    if not z: return None, m.end()
    g = z.groups()
    if z.group(0) == "Z" or z.group(0)[1:4].upper() in ("UTC", "GMT"):
        sign, oh, om = g[0], g[1], g[2]
        if not sign: return datetime.timezone.utc, z.end()
    else:
        sign, oh, om = g[3], g[4], g[5]
        if not z.group(0)[0].isspace() and m.group(2) != "T" and (sign == "-" or re.match(r"\w", text[z.end():z.end() + 1])):
            return None, m.end()   # "09:40-10:20" is a range, not an offset (Q-M1)
        if sign == "-" and om and om not in ("00", "30", "45"): return None, m.end()   # "09:40 -10:20" too (nit 2, review 6056200062)
    if int(oh) > 14 or int(om or 0) > 59: return None, m.end()
    return datetime.timezone((-1 if sign == "-" else 1) * datetime.timedelta(hours=int(oh), minutes=int(om or 0))), z.end()

def quoted_times(text, t):
    """(start, end, shown text, aware time or None for an impossible date) for each time quoted in text; t (the row's
    time) supplies a missing date or zone. For a range, start and end are the span's, so a marker before the range or
    "(future)" after it covers both ends; an end without a zone takes the start's, a start the end's zone, and an end
    without a date the start's date, a day later when it would otherwise come before the start (Q-L3)."""
    ms = list(TIME.finditer(text))
    zones = [zone_at(text, m) for m in ms]
    days = [m.group(1) for m in ms]
    span = [[m.start(), zones[k][1]] for k, m in enumerate(ms)]
    range_start = {}   # range end index -> its start index, for an end without its own date
    for k in range(len(ms) - 1):   # forward: an end without its own date inherits from the start
        if RANGE_SEP.fullmatch(text, zones[k][1], ms[k + 1].start()) and not days[k + 1]:
            range_start[k + 1] = k
            if zones[k + 1][0] is None: zones[k + 1] = (zones[k][0], zones[k + 1][1])
    for k in range(len(ms) - 2, -1, -1):   # backward: a start without a zone takes the end's; both share the span
        if RANGE_SEP.fullmatch(text, zones[k][1] if zones[k][0] else ms[k].end(), ms[k + 1].start()):
            if zones[k][0] is None: zones[k] = (zones[k + 1][0], ms[k].end())
            span[k + 1][0] = span[k][0]; span[k][1] = span[k + 1][1]
    qs = {}
    for k, m in enumerate(ms):
        _, _, hh, mm = m.groups()
        day, (tz, zend) = days[k], zones[k]
        if k in range_start and qs.get(range_start[k]) is not None and int(hh) <= 23 and int(mm) <= 59:
            q0 = qs[range_start[k]]; tz = tz or q0.tzinfo; base = q0.astimezone(tz).date()
            q = datetime.datetime(base.year, base.month, base.day, int(hh), int(mm), tzinfo=tz)
            if q < q0: q += datetime.timedelta(days=1)   # "23:40–00:20" ends the next day
            qs[k] = q; yield span[k][0], span[k][1], text[m.start():zend], q; continue
        if not day and tz is None: continue   # neither date nor zone: too often a duration or a version
        if int(hh) > 23 or int(mm) > 59: continue
        shown = text[m.start():zend]
        tz = tz or t.tzinfo
        if day:
            try: base = datetime.datetime.strptime(day, "%Y-%m-%d").date()
            except ValueError: yield span[k][0], span[k][1], shown, None; continue   # P-L1: "2026-02-30"
            q = datetime.datetime(base.year, base.month, base.day, int(hh), int(mm), tzinfo=tz)
        else:
            base = t.astimezone(tz).date()
            cands = [datetime.datetime(base.year, base.month, base.day, int(hh), int(mm), tzinfo=tz) + datetime.timedelta(days=d) for d in (-1, 0, 1)]
            # the one in (t - 18 h, t + 6 h]: "00:20" at 23:50 is the next day, "09:05" at 23:10 the same day (P-L2)
            q = next(x for x in cands if t - datetime.timedelta(hours=18) < x <= t + datetime.timedelta(hours=6))
        qs[k] = q
        yield span[k][0], span[k][1], shown, q

quoted_bad = 0
for name, rs, floor, hist_floor in (("DEC", decs, ENFORCE_DEC, QUOTED_DEC), ("PRG", prg, ENFORCE_PRG, QUOTED_PRG)):
    for i, c, _ in rs:
        t = when(c[1])
        if t is None or num(i) < floor: continue
        text, said = " | ".join(c[2:]), set()
        for start, end, shown, q in quoted_times(text, t):
            if q is None:
                quoted_bad += 1; fail(f"{i} quotes an impossible date {shown}"); continue
            before = text[max(0, start - 40):start]
            cut = list(CLAUSE_END.finditer(before))
            if cut: before = before[cut[-1].end():]   # the marker must sit in the same clause (N-L3, nit 2)
            before = " ".join(before.split()[-2:])     # … and within two words of the time (nit 2)
            if q <= t + datetime.timedelta(minutes=1) or FUTURE.search(before) or text.startswith(" (future)", end): continue
            if shown in said: continue
            said.add(shown)
            if num(i) < hist_floor:
                print(f"  {i} quotes {shown} later than its own time {c[1][:20]} (historical, before the cut-over)"); continue
            quoted_bad += 1
            fail(f"{i} quotes {shown} later than its own time {c[1][:20]} — a time inside a row comes from the clock or a read-back, never from memory"
                 + ("" if re.match(r"\d{4}-", shown) else "; if it is from another day, write its date")   # nit 3
                 + ("; if this is a range, write it 09:40-10:00" if re.search(r"\s-\d\d:(?:00|30|45)$", shown) else ""))   # nit a, review 6057732754
if not quoted_bad: print("  no quoted time later than its row")

# 9. Remediation-wave checks (REC-AUDIT-002, PLAN-RW-001: RW-ENF-04). Rows before the cut-over are reported, not failed.
h(f"Ledger integrity (enforced from PRG-{ENFORCE_PRG:03d} / DEC-{ENFORCE_DEC:03d})")
hist = []   # historical observations: printed, never failed

# 9a. sessions, and who wrote each decision
sessions = []   # [start id, start time, kind, end time]
unclosed = []   # sessions a later session:start ended because they had no session:end of their own (PRG-926)
prev_row = None   # (id, time) of the last session row: a one-row session starts no earlier (DEC-155 (b))
work = []   # (id, cells) of the rows since the last session row, which the next one-row session row closes (DEC-155 (b))
def kinds(cell): return [x for x in ("analyst", "implementer") if f"({x}" in cell.casefold()]   # the kinds an actor cell names
for i, c, line in prg:
    k, one = mark(c), one_row(c)
    if after_cut(i):   # DEC-155 (b): one row per session, written at its end
        if k == "start": fail(f"{i} is a session:start row: one row per session from PRG-{SESSION_ROW:03d}, written at its end (DEC-155)")
        elif k == "end" and not (one and one[1]):
            fail(f"{i} is a session:end row without `<kind> session, started YYYY-MM-DD HH:MM +ZZ` at the start of its subject — one row per session from PRG-{SESSION_ROW:03d} (DEC-155)")
        elif one:
            t = when(c[1])
            if t and one[1] > t: fail(f"{i} started {one[1]:%Y-%m-%d %H:%M}, after its own time {t:%Y-%m-%d %H:%M} (DEC-155)")
            if prev_row and prev_row[1] and one[1] < prev_row[1]:
                # parallel sessions on separate branches are allowed (DEC-104) and meet here once both merge (#316, #317):
                # an overlap is reported, not failed; one clone still writes one session at a time (the lock)
                warn(f"{i} started {one[1]:%Y-%m-%d %H:%M}, before the previous session row {prev_row[0]} ({prev_row[1]:%Y-%m-%d %H:%M}): parallel sessions, each on its own branch (DEC-104)")
            # session-kind-actor (PRG-1031, Stephen's "2 ok"): the actor cell's label agrees with the session's kind
            want = [] if one[0] == "other" else [one[0]]
            if kinds(c[4]) != want:
                fail(f"{i} is an {one[0]} session, but its actor cell names {' and '.join(kinds(c[4])) or 'neither analyst nor implementer'} — the kind and the actor's label agree (session-kind-actor, DEC-155)")
            # C-35 (review 6236401287 M2): the rows a session row closes are its session's, so a row naming another kind is
            # a session that stopped without its row, or mixed kinds; a row naming none (a main push's author cell admits no
            # kind label, LSN-010) sits in any session. A row before the session's start belongs to no session
            for j, cj in work:
                if kinds(cj[4]) and kinds(cj[4]) != want:
                    fail(f"{j} names {' and '.join(kinds(cj[4]))} in its actor cell, but the session row that closes it, {i}, is an {one[0]} session — a session stopped without its row, or kinds mixed (C-35, DEC-155)")
            early = [j for j, cj in work if when(cj[1]) and when(cj[1]) < one[1]]
            if early: warn(f"{', '.join(early)} {'is' if len(early) == 1 else 'are'} earlier than {one[1]:%Y-%m-%d %H:%M}, when {i} that closes {'it' if len(early) == 1 else 'them'} started: a session stopped without its row (DEC-155)")
    if k == "end": work = []
    elif work_row(i, c): work.append((i, c))
    if k: prev_row = (i, when(c[1]))
    if k == "start" or (one and one[1]):   # a one-row session spans [started, its row's time]
        kind = one[0] if one else "implementer" if "implementer session" in c[2] else "analyst" if "analyst session" in c[2] else "other"
        start_t = one[1] if one else when(c[1])
        if one and sessions and sessions[-1][3] is None and sessions[-1][1:3] == [start_t, kind]:
            sessions[-1][3] = when(c[1])   # nit 1, review 6236401287: the session:start it began with (the cut-over crossing)
            continue
        if sessions and sessions[-1][3] is None:   # an open session ends where the next one starts, never later
            sessions[-1][3] = start_t
            if num(sessions[-1][0]) >= ENFORCE_PRG:
                if sessions[-1][3]: unclosed.append(f"{sessions[-1][0]} (ended by {i})")   # AR-03, review 6196392456: only an end that parsed
                if sessions[-1][2] != kind:   # AR-02, review 6221245537; review 6229660737 low 2b, PRG-1024: C-35 needs a session end at every change of kind, other included
                    fail(f"{sessions[-1][2]} session {sessions[-1][0]} has no session:end before {kind} session {i} — C-35 needs a session end between them")
        sessions.append([i, start_t, kind, when(c[1]) if one else None])
    elif k == "end" and sessions and sessions[-1][3] is None: sessions[-1][3] = when(c[1])
if unclosed: warn(f"sessions with no session:end, treated as ended at the next session:start: {', '.join(unclosed)}")
first_session = sessions[0][1] if sessions else None   # before the session convention there is nothing to compare
# DEC-155 (b): a decision after the last session row is inside the session an analyst lock marks, once it started, while
# the lock is young: a stale lock covers nothing, as in CI, which never has the lock (REC-AUDIT-005 tools-ci-1#7)
spans = sessions + ([["lock", max(locked[1], prev_row[1]) if prev_row and prev_row[1] else locked[1], "analyst", None]]
                    if locked and locked[0] == "analyst" and (NOW - locked[1]).total_seconds() < LIVE_SESSION_HOURS * 3600 else [])
for i, c, line in decs:
    t = when(c[1])
    holder = holder_of(c[3], t, i)
    if holder:   # REQ-MERGE-06 (C-35): a holder's decision row is recorded in an analyst session, whatever the cut-over
        if not any(x[2] == "analyst" and x[1] and t and x[1] <= t and (x[3] is None or t <= x[3]) for x in spans):
            fail(f"{i} is a decision row of {holder} for {ROLES['approver']} outside an analyst session (C-35, REQ-MERGE-06)")
        continue
    if t is None or first_session is None or t < first_session: continue
    inside = [x for x in spans if x[1] and x[1] <= t and (x[3] is None or t <= x[3])]
    # minute-resolution times: several sessions can share the decision's minute; any analyst session containing it suffices
    if any(x[2] == "analyst" for x in inside): continue
    impl = [x for x in inside if x[2] == "implementer"]
    why = f"inside implementer session {impl[-1][0]}" if impl else "outside any analyst session"
    if not why: continue
    if num(i) >= ENFORCE_DEC: fail(f"{i} written {why} — decisions are recorded by an analyst session")   # DEC-041, PRG-169
    else: hist.append(f"{i} {why}")

# 9b. files named by rows exist in git (any commit) or the working tree
def logged_paths():
    """The paths `git log --all --format= --name-only` prints, without its rename detection over every commit (most of
    its time). An added or modified path prints in both modes; a deleted one may be a rename source there, so only the
    commits deleting a path never added or modified are asked again with rename detection, as that log would."""
    sure, unsure, commit = set(), {}, None
    for line in sdd_config.git_lines(git("log", "--all", "--format=%x00%H", "--name-status", "--no-renames")):
        if line.startswith("\0"): commit = line[1:]
        elif "\t" in line:
            s, p = line.split("\t", 1)
            if s in ("A", "M"): sure.add(p)
            else: unsure.setdefault(p, set()).add(commit)
    unsure = {p: cs for p, cs in unsure.items() if p not in sure}
    commits = sorted(set().union(*unsure.values()))
    if not commits: return sure
    again = git("log", "--no-walk=unsorted", "--stdin", "--format=", "--name-only", stdin="".join(c + "\n" for c in commits))
    if again is None: return set(sdd_config.git_lines(git("log", "--all", "--format=", "--name-only")))
    return sure | (set(unsure) & set(sdd_config.git_lines(again)))
known = logged_paths() | set(sdd_config.git_lines(git("ls-files")))
dirs = {"/".join(k.split("/")[:n]) for k in known for n in range(1, k.count("/") + 1)}
def listed_files(note):
    m = re.search(r"files:(.*?)(?=\b(?:deviations|docs|checks|commit|for|resolves|pending|next|caveat):|$)", note, re.S)
    if not m: return []
    out = []
    for p_ in re.findall(r"(?:app|sdd|docs|\.github)/(?:[^\s,;(){}]|\{[^}]*\})+|\b(?:AGENTS|README|CLAUDE)\.md\b", m.group(1)):
        p_ = p_.rstrip(".:")
        b = re.search(r"\{([^}]*)\}", p_)
        for alt in (b.group(1).split(",") if b else [None]):
            q = p_[: b.start()] + alt.strip() + p_[b.end():] if b else p_
            if "…" not in q and "*" not in q: out.append(q.rstrip("/"))
    return out
for i, c, line in prg:
    missing = [q for q in listed_files(c[5]) if q not in known and q not in dirs and not (ROOT / q).exists()]
    if not missing: continue
    if num(i) >= ENFORCE_PRG: fail(f"{i} names files that never existed in git: {', '.join(missing[:6])}")
    else: hist.append(f"{i} names files never committed: {', '.join(missing[:4])}")

# 9c. task rows: deviations/docs fields and commit binding; staging rows name their commit
bound = {}
prefetch(f"{x}^{{commit}}" for i, c, line in prg if num(i) >= ENFORCE_PRG for x in re.findall(r"commit:([0-9a-f]{7,40})\b", line))
for i, c, line in prg:
    shas = re.findall(r"commit:([0-9a-f]{7,40})\b", line)
    for f_ in re.finditer(r"for:(" + TID + r"(?:," + TID + r")*)", line):
        for tid in f_.group(1).split(","): bound.setdefault(tid, []).extend((i, x) for x in shas)
    for x in shas:
        if num(i) >= ENFORCE_PRG and not exists(f"{x}^{{commit}}"): fail(f"{i} cites commit {x} that is not in this repository (fetch, or fix the id in a new row)")
CHECKS_FROM = CFG["enforcement"]["checks_from_prg"]   # completion fields filled in and checks: named (REC-AUDIT-004 F-075)
FIELD_TOKENS = r"(?:files|deviations|docs|checks|commit|for|resolves|pending|next|caveat|report-sha256):"
EMPTY_FIELD = r"\s*(?:$|[.;,]?\s*" + FIELD_TOKENS + r")"   # nothing, or straight on to the next field
FILLED = r"[ \t]*(?!" + FIELD_TOKENS + r")[^\s|.;,]"     # some text before the next field
def names_checks(line):
    """True when a checks: value, up to the next field or cell, names a count (a suite with files/tests passed); a
    placeholder such as checks:x or checks:tbd does not (review 6130228167 lows)"""
    return any(re.search(r"\d", m.group(1)) and re.search(r"[A-Za-z]", m.group(1))
               for m in re.finditer(r"checks:(?!" + FIELD_TOKENS + r")([^|]*?)(?=" + FIELD_TOKENS + r"|\||$)", line))
SESSION_ENDS = [num(j) for j, c_, l_ in prg if mark(c_) == "end"]   # in the order of the rows, read one time for all completion rows
ends_after = lambda n: next((x for x in SESSION_ENDS if x > n), None)
complete_tasks = {}
# The four status words AGENTS.md declares for a task row's status cell; a qualifier may follow the word. Every completion rule
# below keys on the prefix "reported complete", so a row under any other word ("done", "Reported complete") would skip them all
# (REC-AUDIT-005 H7).
TASK_STATUS = re.compile(r"(not started|in progress|blocked|reported complete)(?![\w-])")
for i, c, line in prg:
    m = re.search(r"task:(" + TID + r")(?![\w-])", c[2])
    if not m: continue
    tid = m.group(1)
    if num(i) >= ENFORCE_PRG and not TASK_STATUS.match(c[3]):
        fail(f"{i} task:{tid} status {c[3][:40]!r} is not one of not started / in progress / blocked / reported complete (the status values of {CFG['paths']['tasks']})")
    if c[3].startswith("reported complete"): complete_tasks[tid] = i
    if num(i) < ENFORCE_PRG or not c[3].startswith("reported complete"): continue
    for field in ("files:", "deviations:", "docs:"):
        if field not in c[5]: fail(f"{i} task:{tid} reported complete without `{field}`")
        elif num(i) >= CHECKS_FROM and re.search(re.escape(field) + EMPTY_FIELD, c[5]): fail(f"{i} task:{tid} reported complete with an empty `{field}` — write `none` when there is nothing to name")
    e = ends_after(num(i))
    if e is not None and not any(num(j) <= e for j, _ in bound.get(tid, []) if num(j) > num(i)):
        fail(f"{i} task:{tid} reported complete but no row before its session ended binds it to a commit (`commit:<sha> for:{tid}`)")
    # AGENTS.md: the check row names checks:<suite: files/tests passed> (REC-AUDIT-004 F-075), on the task row or a
    # binding row of the task before its session ends
    elif e is not None and num(i) >= CHECKS_FROM:
        window = [l_ for j, c_, l_ in prg if num(i) <= num(j) <= e and (j == i or re.search(r"for:(?:" + TID + r",)*" + re.escape(tid) + r"(?![\w-])", l_))]
        if not any(names_checks(l_) for l_ in window):
            fail(f"{i} task:{tid} reported complete but neither its row nor its binding row names the checks run (`checks:<suite: files/tests passed>`)")
# REC-AUDIT-002 F-04, REC-AUDIT-004 F-013: from enforcement.files_at_commit_from_prg on, every files: path of a completion
# is in a commit its row or a binding row before its session ended names (commit:<sha>), or is changed by that commit
# (a deleted file); 9b alone accepts a path that existed in any commit on any ref
FILES_FROM = CFG["enforcement"]["files_at_commit_from_prg"]
def at_commit(commit, path):
    return exists(f"{commit}:{path}") or bool(git("diff", "--name-only", f"{commit}^", commit, "--", path))
files_todo = []   # (row id, task id, bound commits in the window, files:) — collected first so one batch checks them all
for i, c, line in prg:
    m = re.search(r"task:(" + TID + r")(?![\w-])", c[2])
    if not m or num(i) < FILES_FROM or not c[3].startswith("reported complete"): continue
    e = ends_after(num(i))
    files_todo.append((i, m.group(1), {x for j, x in bound.get(m.group(1), []) if num(j) >= num(i) and (e is None or num(j) <= e)}, listed_files(c[5])))
prefetch(f"{x}^{{commit}}" for _, _, xs, _ in files_todo for x in xs)
prefetch(f"{x}:{q}" for _, _, xs, qs in files_todo for x in xs if exists(f"{x}^{{commit}}") for q in qs)
for i, tid, xs, paths in files_todo:
    shas = sorted(x for x in xs if exists(f"{x}^{{commit}}"))
    if not shas: continue   # unbound, or bound to an unknown commit: reported above
    absent = [q for q in paths if not any(at_commit(x, q) for x in shas)]
    if absent: fail(f"{i} task:{tid} names files that its bound commit{'s' if len(shas) > 1 else ''} {', '.join(x[:8] for x in shas)}"
                       f" {'do' if len(shas) > 1 else 'does'} not hold or change: {', '.join(absent[:6])}")
# a staging check: a resolves: of a staging item, or a subject or status cell that names the run ("remote suite",
# "staging check", "remote mode": PRG-470 and PRG-511 read "Staging check of ... npm test in remote mode", review
# 6130228167 M6). Not read: the notes cell, and any session:start or session:end row (PRG-507, PRG-512). So a pending:
# that only asks for a run is not a staging check, and a staging run recorded only in a notes cell or a session row is
# not checked either: such a row may omit commit:<sha> and still pass (by design; review 6131483403 low 6)
STAGING_WORDS = re.compile(r"remote suite|staging check|remote mode", re.I)
def staging_check(c, line):
    if re.search(r"resolves:\S*-staging", line): return True
    return not mark(c) and bool(STAGING_WORDS.search(c[2]) or STAGING_WORDS.search(c[3]))
for i, c, line in prg:
    if num(i) >= ENFORCE_PRG and (re.search(r"resolves:\S*-staging|remote suite", line) or staging_check(c, line)) and not re.search(r"commit:[0-9a-f]{7,40}", line):
        fail(f"{i} is a staging check that does not name the tested commit (`commit:<sha>`)")

# 9d. hygiene warnings for new rows: owner and due point for opened items, row length
for i, c, line in prg:
    is_carry = carry(c)   # records_archive.py's carry row lists every open id: no length bound (DEC-155 (a))
    rule_c = bool(ROW_CHARS) and num(i) >= ROW_CHARS and not is_carry
    over = "fail" if len(line) > ROW_FAIL else "warn" if len(line) > ROW_WARN else None
    if rule_c and over:   # DEC-155 (c): a row keeps to what the next session needs
        (fail if over == "fail" else warn)(f"{i} is {len(line)} characters, over enforcement.row_chars_{over} {ROW_FAIL if over == 'fail' else ROW_WARN}"
                                           " — keep the row to what the next session needs; detail goes in the delivery or annex it cites (DEC-155)")
    if num(i) < ENFORCE_PRG: continue
    opens = [m.group(2) for m in TOKEN.finditer(line) if m.group(1) == "pending"]   # the grammar of section 8
    if opens and mark(c) != "start" and not (re.search(r"\bowner\b", line) and re.search(r"\bdue\b", line)):
        warn(f"{i} opens {', '.join(opens[:4])} without naming an owner and a due point")
    if len(line) > LONG_ROW and not rule_c and not is_carry: warn(f"{i} is {len(line)} characters — move detail into a dated annex and cite it")

# 9e. spec debt blocks gate verdicts
debt = {}
for i, _, line in IN_TIME:
    if i.startswith("DEC") and num(i) >= ENFORCE_DEC and re.search(r"gate:[12]\s+verdict:", line):
        open_debt = sorted(k for k, v in debt.items() if v)
        if open_debt: fail(f"{i} records a gate verdict while spec debt is open: {', '.join(open_debt)} — the revision must state it first")   # REC-AUDIT-002 F-07
    for m in TOKEN.finditer(line):   # the open-item grammar of section 8, so "pending:spec-debt-X." opens spec-debt-X
        if m.group(2).startswith("spec-debt-"): debt[m.group(2)] = m.group(1) == "pending"

# 9f. generated status blocks in the entry documents
for f_, why in sdd_docs.stale(): fail(f"{f_}: {why}")

# 9g. stored test reports (ADR-007 §8, plan §3.1a; T-EVID01-02): custody of the stored files, reports cited by rows,
# and a stored report for every completion of a task of the configured packages
EVID = CFG["evidence"]
ev_dir, ev_manifest = archive_evidence.paths(ROOT, CFG)
ev_index, ev_problems = archive_evidence.load_index(ev_manifest, ev_dir)
TOOLS_REL = sdd_config.TOOLS_REL   # the commands a message names run from where these tools live
for p_ in ev_problems: fail(f"evidence custody: {p_} (python3 {TOOLS_REL}/archive_evidence.py verify)")
REPORT_TOKEN = re.compile(r"report-sha256:([0-9a-f]{64})\b")
for i, c, line in prg:
    if num(i) < ENFORCE_PRG: continue
    for d in REPORT_TOKEN.findall(line):
        if d not in ev_index: fail(f"{i} cites report-sha256:{d[:16]}… that is not stored under {EVID['dir']} with that digest — store it with python3 {TOOLS_REL}/archive_evidence.py")
# a staging check names its report by a stored digest (REC-AUDIT-004 F-077, LSN-013): a SHA-256 in prose, "kept on the
# Mac", escapes the rule above, and the next run overwrites the file
STAGING_FROM = CFG["enforcement"]["staging_report_from_prg"]
for i, c, line in prg:
    # the run is the row's subject or status, or a resolves: of a staging item; a run only asked for in a pending: is not one
    if EVID["manifest"] and num(i) >= STAGING_FROM and staging_check(c, line) and not REPORT_TOKEN.search(line):
        fail(f"{i} is a staging check that cites no stored report — store the run's report with python3 {TOOLS_REL}/archive_evidence.py archive --kind staging and cite it as report-sha256:<digest>")
# each package is enforced from the row where it joined the list (package_from_prg), else from from_prg: a package added
# later does not make completions recorded before it fail, since a report can only be cited before their session ended.
# `tasks` adds single tasks outside the listed packages that deliver code, enforced from tasks_from_prg. A configuration
# that would switch enforcement off without a message fails: an id the tasks file does not know, a start past the ledger.
last_prg = max((num(i) for i, _, _ in prg), default=0)
known_pk = {p_ for pk, _, _ in packages for p_ in pk}
known_tid = {tid for _, _, tasks in packages for tid, _, _ in tasks}
for p_ in sorted(set(EVID["package_from_prg"]) - set(EVID["packages"])):
    fail(f"configuration: evidence.package_from_prg names {p_}, which is not in evidence.packages")
for p_ in sorted(set(EVID["packages"]) - known_pk):
    fail(f"configuration: evidence.packages names {p_}, which no work-package heading of the tasks file names")
for t_ in sorted(set(EVID["tasks"]) - known_tid):
    fail(f"configuration: evidence.tasks names {t_}, which is not a task of the tasks file")
starts_cfg = [("from_prg", EVID["from_prg"]), *((f"package_from_prg.{k}", v) for k, v in EVID["package_from_prg"].items())]
if EVID["tasks"]: starts_cfg.append(("tasks_from_prg", EVID["tasks_from_prg"]))
for k, v in starts_cfg:
    if v > last_prg + 1: fail(f"configuration: evidence.{k} = {v} lies past the last progress row (PRG-{last_prg:03d}), so nothing is enforced")
# the same bound for the ledger's own cut-overs (REC-AUDIT-004 F-066): one edit of sdd.toml must not switch them off quietly
last_dec = max((num(i) for i, _, _ in decs), default=0)
for k in ("from_prg", "main_push_from_prg", "quoted_time_from_prg", "checks_from_prg", "staging_report_from_prg", "from_dec", "quoted_time_from_dec",
          "session_row_from_prg", "row_chars_from_prg", "readback_from_prg", "god_risks_from_dec"):   # DEC-155's two, DEC-191's and T-GOD02-07's: 0 (off) passes
    v, (table, last, pfx) = CFG["enforcement"][k], (("decision", last_dec, "DEC") if k.endswith("_dec") else ("progress", last_prg, "PRG"))
    if v > last + 1: fail(f"configuration: enforcement.{k} = {v} lies past the last {table} row ({pfx}-{last:03d}), so nothing is enforced")
# standing_open_from is a date: one far ahead would keep the F-016 rule a warning for good (review 6130228167 lows)
DATE_AHEAD = 30
v = CFG["enforcement"]["standing_open_from"]
if re.fullmatch(r"\d{4}-\d\d-\d\d", v or "") and v > (NOW + datetime.timedelta(days=DATE_AHEAD)).date().isoformat():
    fail(f"configuration: enforcement.standing_open_from = {v!r} lies more than {DATE_AHEAD} days past today, so the register rule is never enforced")
# files_at_commit_from_prg may be set a little ahead of the ledger on purpose, so that the rows recording the change that
# introduces the rule (bound before it) pass; while it is ahead it is a warning, never silent, and at most AHEAD rows
AHEAD = 50
v = CFG["enforcement"]["files_at_commit_from_prg"]
if v > last_prg + 1 + AHEAD: fail(f"configuration: enforcement.files_at_commit_from_prg = {v} lies more than {AHEAD} rows past the last progress row (PRG-{last_prg:03d}), so nothing is enforced")
elif v > last_prg + 1: warn(f"enforcement.files_at_commit_from_prg = {v}: completions are checked against their bound commit only from PRG-{v:03d} on (the ledger is at PRG-{last_prg:03d})")
ev_from = {}   # task id -> the first row whose completion of that task must cite a stored report
for pk, _, tasks in packages:
    starts = [EVID["package_from_prg"].get(p_, EVID["from_prg"]) for p_ in pk if p_ in EVID["packages"]]
    for tid, _, _ in tasks if starts else []: ev_from[tid] = min(starts)
for tid in EVID["tasks"]: ev_from[tid] = min(ev_from.get(tid, EVID["tasks_from_prg"]), EVID["tasks_from_prg"])
# a cited report counts only if its manifest row shows a passing run of the commit it is named after (CI: head = name
# "yes", 0 failed, success True; staging: 0 failed and more than 0 tests), if that commit is in the history of the checked commit (HEAD; a
# pull-request run is named after GitHub's test-merge commit, which is never in a later HEAD's history, so a row citing
# it would pass once at most and then fail for good; the rule reads history, not refs, so it gives the same answer in
# any full-history clone), and if every commit the completion is bound to is that commit or one it contains (a pull request's merge
# commit holds its task commits); the report's commit is the directory it is stored under
usable = set()
if ev_manifest is not None and ev_manifest.is_file():
    for kind, rows_ in archive_evidence.tables(ev_manifest.read_text(encoding="utf-8")).items():
        for _, c_ in rows_:
            u = [archive_evidence.unquote(x) for x in c_]
            if kind == "ci" and len(u) >= 10 and u[1] == "yes" and u[8] == "0" and u[9] == "True": usable.add(u[5])
            if kind == "staging" and len(u) >= 7 and u[6] == "0" and u[4].isdigit() and int(u[4]) > 0: usable.add(u[3])   # a run of no test passes nothing (REC-AUDIT-005 class 5)
report_commits = {d: {p_.parent.name for p_ in paths if re.fullmatch(r"[0-9a-f]{7,40}", p_.parent.name)} for d, paths in ev_index.items()}
COMMIT_TOKEN = re.compile(r"\bcommit:([0-9a-f]{7,40})\b")
# `merge-base --is-ancestor` answered from one `rev-list --parents --all HEAD`: a report commit in that graph has every
# ancestor in it too. Anything else (a commit no ref reaches, a lookup the batch could not answer) still asks git.
_holds, _graph, _ancestors = {}, None, {}
def ancestors(oid):
    global _graph
    if _graph is None:
        _graph = {}
        for line in sdd_config.git_lines(git("rev-list", "--parents", "--all", "HEAD")):
            first, *parents = line.split(); _graph[first] = parents
    if oid not in _graph: return None
    if oid not in _ancestors:
        seen, todo = set(), [oid]
        while todo:
            c = todo.pop()
            if c not in seen: seen.add(c); todo.extend(_graph.get(c, ()))
        _ancestors[oid] = seen
    return _ancestors[oid]
def holds(report_commit, bound_commit):
    k = (report_commit, bound_commit)
    if k not in _holds:
        r, b = (f"{report_commit}^{{commit}}", f"{bound_commit}^{{commit}}")
        prefetch([r, b, report_commit, bound_commit])
        # merge-base refuses a short id that also names another object; ^{commit} alone would pick the commit
        plain = _objects.get(report_commit) and _objects.get(bound_commit)
        anc = ancestors(_oids[r]) if plain and r in _oids and b in _oids else None
        _holds[k] = _oids[b] in anc if anc is not None else git("merge-base", "--is-ancestor", bound_commit, report_commit) is not None
    return _holds[k]
def in_history(commit): return holds("HEAD", commit)   # the commit is HEAD or an ancestor of it
_ids = ["HEAD", *(rc for v in report_commits.values() for rc in v), *(x for _, _, l_ in prg for x in COMMIT_TOKEN.findall(l_))]
prefetch([*_ids, *(f"{x}^{{commit}}" for x in _ids)])   # both forms holds() asks for, in one batch (#318 review 3 L2)
for i, c, line in prg:
    m = re.search(r"task:(" + TID + r")(?![\w-])", c[2])
    if not m or m.group(1) not in ev_from or num(i) < ev_from[m.group(1)] or not c[3].startswith("reported complete"): continue
    tid, e = m.group(1), ends_after(num(i))
    if e is None: continue   # the session is still open: its binding row may follow
    window = [(j, l_) for j, c_, l_ in prg if num(i) <= num(j) <= e
              and (j == i or re.search(r"for:(?:" + TID + r",)*" + re.escape(tid) + r"(?![\w-])", l_))]
    cited = [d for _, l_ in window for d in REPORT_TOKEN.findall(l_)]
    bound_c = {x for _, l_ in window for x in COMMIT_TOKEN.findall(l_)}
    if not cited: fail(f"{i} task:{tid} reported complete without a stored report — cite it as report-sha256:<digest> on the task row or its binding row (`commit:<sha> for:{tid}`) before the session ends"); continue
    good = [rc for d in cited if d in usable for rc in report_commits.get(d, ())]
    lost = sorted({rc[:12] for rc in good if not in_history(rc)})
    if lost: fail(f"{i} task:{tid} cites the report of {', '.join(lost)}, which is not in the history of the checked commit (a pull request's test-merge commit?) — cite a staging report of the task commit")
    uncovered = sorted(b[:8] for b in bound_c if not any(holds(rc, b) for rc in good if in_history(rc)))
    if bound_c and uncovered: fail(f"{i} task:{tid} cites no passing stored report of the bound commit {', '.join(uncovered)} or of a commit that contains it — every bound commit needs one (cite the report of the tested commit)")
print(f"  stored test reports: {sum(len(v) for v in ev_index.values())} verified against {EVID['manifest'] or '(no manifest configured)'}")

for x in hist: print("  historical:", x)
if not hist: print("  no historical observations")

h("Metrics (level-5 loop: reviewed monthly, LOOP-01)")
bound_tasks = [t for t in complete_tasks if bound.get(t)]
print(f"  task completions bound to a commit: {len(bound_tasks)}/{len(complete_tasks)}")
ages = sorted((NOW - when(opened[k][1])).days for k in open_items if when(opened[k][1]))
if ages: print(f"  open items: {len(ages)}; median age {ages[len(ages) // 2]} d; oldest {ages[-1]} d")
print(f"  spec debt open: {sum(1 for k in open_items if k.startswith('spec-debt-'))}")
print(f"  corrections recorded (escaped defects in the ledger): {sum(1 for i, c, l in prg if re.match(r'Correction', c[2]))}")
ms = [(m.group(1), i) for i, c, l in prg for m in records_grammar.MAIN_SCHEMA.finditer(l)]
# LSN-010: a row that moves the main database names who authorized it: the approver or a GOD holder at the row's time
# (the approver only while roles.god lists a holder other than the approver: DEC-499 Q19 A),
# whose label begins with "authoriz…" and is not negated ("Stephen Cheng (authorization, push)"); the SHA-256 of each
# migration since the previous main-schema: row as the file reads in the tree (one SHA-256 for each file the tree does
# not hold); and the configuration digest: a further SHA-256 right after "digest" and its label words (L3, review
# 6051592185; N-L5, review 6053628761; P-L4 and nit 4, review 6054409610; Q-L2 and nit 2, review 6055432905).
# The label's first item, outside nested parentheses, is "authorization" or "authorized", optionally "… push",
# "… in session" or "… by chat"; anything else (requested, to follow, none) does not authorize.
MAIN_FROM = CFG["enforcement"]["main_push_from_prg"]
MIG_FILES, MIG_DUPES = {}, set()   # migration number -> file SHA-256, from the tree
for name_ in migs:
    m_ = re.match(r"(\d{4})", name_)
    if not m_: continue
    if int(m_.group(1)) in MIG_FILES: MIG_DUPES.add(int(m_.group(1)))
    MIG_FILES.setdefault(int(m_.group(1)), sha256((ROOT / MIGRATIONS / name_).read_bytes()))
for n in sorted(MIG_DUPES): fail(f"{MIGRATIONS}: two migration files share the number {n:04d}")
AUTH_ITEM = re.compile(r"(?:push\s+)?authori[sz](?:ation|ed)(?:\s+(?:push|in session|in chat|by chat|via screenshot|per [A-Z][A-Z0-9]*-\d+))?", re.I)   # an allow-list (Q-L2)
AUTH_QUALIFIER = re.compile(r"push|in session|in chat|by chat|via screenshot|per [A-Z][A-Z0-9]*-\d+", re.I)
# a backstop over the whole author cell (V-L3, review 6064260444); its last line, nit A of review 6084721324, also stops a
# one-word agent name that reads as a retraction
HELD = re.compile(r"\b(?:withheld|withdrawn|pending|requested|refused|rejected|denied|declined|revoked|rescinded|cancell?ed|"
                  r"expired|missing|await(?:ed|ing)|on\s+hold|tbd|to\s+follow|none|not|never|deferred|outstanding|"
                  r"unconfirmed|postponed|later|n/a|retract(?:ed|ion)?|void(?:ed)?|superseded|annulled|suspended|vetoed|"
                  r"rolled\s+back)\b", re.I)
KNOWN_IDS = {i for i, _, _ in decs} | {i for i, _, _ in prg}   # what "per <ID>" may cite (nit d, review 6064260444)
ROLE_ITEM = re.compile(r"record|push|guard|dry\s+run|verification(?:\s+via\s+Remote\s+Control)?|"
                       r"dry\s+run\s+and\s+verification\s+via\s+Remote\s+Control", re.I)   # other people's items: an allow-list (L1, review 6066329394)
def groups(text):
    """(text without its parenthesised groups, [each top-level group's inner text]), walked with a depth count."""
    outer, inner, depth, cur = "", [], 0, ""
    for ch in text:
        if ch == "(":
            if depth: cur += ch
            depth += 1
        elif ch == ")" and depth:
            depth -= 1
            if depth: cur += ch
            else: inner.append(cur); cur = ""
        elif depth: cur += ch
        else: outer += ch
    if depth: inner.append(cur)   # an unclosed group still counts
    return outer, inner

def label_items(label):
    """Every item of a label: its top-level items (nested groups stripped) and, recursively, each nested group's."""
    outer, inner = groups(label)
    out = [x.strip() for x in outer.split(",")]
    for g in inner: out += label_items(g)
    return out
def person(name):   # case and spacing ignored, as labelled() compares names
    return " ".join(name.split()).casefold()
KNOWN_NAMES = {person(n) for n in [ROLES["approver"], ROLES["evidence_reviewer"], *ROLES["god"],
               *(f["name"] for f in ROLES["former"]), *ROLES["agents"]] if n.strip()}
prev_ver = None
for i, c, l in prg:
    vers = [int(m.group(1)[:4]) for m in records_grammar.MAIN_SCHEMA.finditer(l)]
    if not vers: continue
    ver, before = max(vers), prev_ver
    prev_ver = max(ver, prev_ver or 0)
    if num(i) < MAIN_FROM: continue
    nums = list(range(before + 1, ver + 1)) if before is not None and ver > before else [ver]
    found = set(re.findall(r"\b[0-9a-f]{64}\b", l))
    missing = []
    t = when(c[1])
    # The authorizing label is an allow-list throughout: each of its items, nested ones included, is an AUTH_ITEM or an
    # AUTH_QUALIFIER (T-L2, review 6059142156), and a "per <ID>" names a DEC or PRG row that exists (nit d, review
    # 6064260444); the person's other labels only say "record"; no part of the cell is unlabelled (U-L2, review
    # 6063180672); every part is "Name (label) [(label) …]", a non-empty name and no text outside its labels, and no
    # withholding word appears anywhere in the cell, so "(authorization), (not given)", "(authorization) withheld
    # (record)" or "Kit (withdrawn)" never authorizes (V-L3, review 6064260444). Everyone else's labels are an
    # allow-list too: each is an authorizing label or holds only ROLE_ITEM items, so "Claude (push retracted by …)" or
    # "(push voided)" never authorizes; a "per <ID>" may not cite the row itself; and an invisible or format character
    # (Unicode category Cf, such as U+200B inside "w\u200bithheld") anywhere in the cell refuses it (L1, review 6066329394)
    by_person, parts = {}, sdd_config._parts(c[4])
    for part in parts:
        for nm, lab in sdd_config.labelled(part): by_person.setdefault(nm, []).append(lab)
    def authorizes(lab):
        items = label_items(lab)
        return (all(AUTH_ITEM.fullmatch(it) or AUTH_QUALIFIER.fullmatch(it) for it in items) and bool(AUTH_ITEM.fullmatch(items[0]))
                and all(ref.upper() in KNOWN_IDS and ref.upper() != i for ref in re.findall(r"\bper ([A-Z][A-Z0-9]*-\d+)", lab, re.I)))
    bare = any("(" not in part for part in parts)   # ", withheld" split off as a part of its own
    shape = all(part.split("(", 1)[0].strip() and groups(part)[0].strip() == part.split("(", 1)[0].strip() for part in parts)
    others_ok = all(authorizes(lab) or all(ROLE_ITEM.fullmatch(it) for it in label_items(lab)) for labs in by_person.values() for lab in labs)
    hidden = any(unicodedata.category(ch) == "Cf" for ch in c[4])
    # every name is a person the configuration knows (approver, evidence reviewer, GOD and former holders) or an agent
    # name, so withholding cannot hide in the name in front of a label: "Retracted by Stephen Cheng (record)", or a
    # look-alike letter in "Wіthheld" (Cyrillic і, category Ll), never authorizes (L1-R, review 6078274992)
    # names as written (labelled() casefolds them): one that NFKC would change (a long s, a full-width letter) is not
    # a spelling of a known person (nit 2, review 6083604295); "ß" and other plain letters stay valid
    written = [part.split("(", 1)[0] for part in parts]
    names_ok = all(person(nm) in KNOWN_NAMES for nm in by_person) and all(
        unicodedata.normalize("NFKC", w) == w for w in written)
    if bare or not shape or not others_ok or hidden or not names_ok or HELD.search(c[4]) or not any(any(authorizes(lab) for lab in labs)
               and all(authorizes(lab) or all(it.casefold() == "record" for it in label_items(lab)) for lab in labs)
               and (held_by("approver", nm, t) or (not HOLDERS and held_by("god", nm, t)))   # DEC-499 Q19 A: with a holder, the approver only
               for nm, labs in by_person.items()):
        missing.append("who authorized it (the approver labelled \"(authorization …)\" in the author cell: while roles.god lists a"
                       " holder, a holder does not authorize a push of the main database, DEC-499 Q19 A)" if HOLDERS else
                       "who authorized it (the approver or a GOD holder labelled \"(authorization …)\" in the author cell)")
    present = [n for n in nums if n in MIG_FILES]
    absent_hash = [f"{n:04d}" for n in present if MIG_FILES[n] not in found]
    if absent_hash: missing.append(f"the SHA-256 of migration(s) {', '.join(absent_hash)} as they read in the tree")
    mig_hashes = {MIG_FILES[n] for n in present}
    others = found - mig_hashes
    # nit 3, review 6056200062: backticks, "(SHA-256)" and a comma before the value; "of <file>" must name a file with
    # an extension; nit b, review 6057732754: "no …", "not …" or "without …" just before "digest" is not a digest
    DIGEST = r"\bdigest(?:\s+\(?SHA-?256\)?)?(?:\s+of\s+[\w./-]*\w\.\w+(?:\s+at\s+[0-9a-f]{7,40})?)?\s*[:=,]?\s*`?\b([0-9a-f]{64})\b`?"
    digests = [m_.group(1) for m_ in re.finditer(DIGEST, l, re.I)
               if m_.group(1) not in mig_hashes and not re.search(r"\b(?:no|not|never|without|lacking|missing)\b[\w\s-]{0,40}$", l[max(0, m_.start() - 50):m_.start()], re.I)]
    if not digests: missing.append("the configuration digest (a SHA-256 after \"digest\")")
    not_in_tree = len(nums) - len(present)
    if not_in_tree and len(others - set(digests[:1])) < not_in_tree:
        missing.append(f"a SHA-256 for each of its {not_in_tree} migration file(s) not in the tree besides the digest ({len(others - set(digests[:1]))} found)")
    if missing: fail(f"{i} records a main-database push (main-schema:) without {'; '.join(missing)}")
g2 = [v for v in verdicts if v[1] == "2"]
print(f"  main database schema: {ms[-1][0] + ' (' + ms[-1][1] + ')' if ms else 'not recorded'}; Gate 2 verdicts: {len(g2)}; accepted releases: {'none' if not g2 else 'see the app'}")

SHORTCUTS = CFG["enforcement"]["shortcut_paths"]   # [] is off, so a project without the key is checked as before
SHORTCUT = re.compile(r"(?:(?:#|//|/\*|<!--|--)[*!:]*|^\s*\*)\s*shortcut:")   # the mark starts a comment (a documentation comment too: /** /*! //! #:), so prose about it is no mark
def shortcut_text(line, m):
    """What the mark at match `m` says: the text up to the end of the comment. Text after that end is code, not the mark."""
    head, said = re.sub(r'"[^"\s]*"|\'[^\'\s]*\'', "", line[:m.end()]), line[m.end():]   # a quoted text before the mark opens no comment: glob("app/*"). It has no space, so two apostrophes in prose are no quote
    if (head.lstrip().startswith("*") and "*/" not in head) or head.rfind("/*") > head.rfind("*/"): said = said.split("*/", 1)[0]
    if head.rfind("<!--") > head.rfind("-->"): said = said.split("-->", 1)[0]
    return said.strip()
if SHORTCUTS:
    h("Shortcut marks")
    try:   # -a: each file is read as text, so an attribute (`binary`, `-diff`) hides no mark. A fixed text in the C locale is fast, and a byte that is not UTF-8 hides none
        r = subprocess.run(["git", "grep", "-nazF", "--no-column", "--no-color", "-e", "shortcut:", "--", *SHORTCUTS],
                           cwd=ROOT, capture_output=True, timeout=60, env={**ENV, "LC_ALL": "C"})
        code, out, err = r.returncode, r.stdout.decode("utf-8", "replace"), r.stderr.decode("utf-8", "replace")
    except Exception as e:
        code, out, err = -1, "", str(e)
    if code not in (0, 1): fail(f"the shortcut marks cannot be listed (enforcement.shortcut_paths): {short(err.strip() or f'git grep exited {code}')}")
    found_ = [ln.split("\0", 2) for ln in out.split("\n") if ln.count("\0") >= 2]; bare_ = 0
    marks_ = [(p, n, shortcut_text(t, m)) for p, n, t in found_ if (m := SHORTCUT.search(t))]
    for path_, at_, said in marks_:
        said = next((said[:-len(e)].rstrip() for e in ("*/}", "*/", "-->") if said.endswith(e)), said)   # the end of a comment that started on an earlier line
        print(f"  {path_}:{at_}: {short(''.join(c if c.isprintable() else chr(0xfffd) for c in said), 200)}")   # a line of a binary file too
        if not re.fullmatch(r"\S.*?;\s*upgrade when\s+\S.*", said):
            bare_ += 1; fail(f"{path_}:{at_}: a shortcut mark gives its limit and its upgrade condition on one line: \"shortcut: <limit>; upgrade when <condition>\"")
    print(f"  {len(marks_)} mark(s), {bare_} without a limit or a condition")

h("Rules for this session")
for r in ("Status is what the logs say; there is no handoff file. Append DEC-/PRG- rows; never edit a merged row. You can correct a row in place before its first merge; a row of the same branch then states the correction (DEC-178). A literal '|' in a cell is written \\|.",
          "Approved subject paths are immutable; propose changes as a new revision for a new Gate 1.",
          "Decisions the log resolves are not re-asked; the standing register says what is in force. When a decision is needed, ask it with options, trade-offs and a recommendation.",
          "Every new DEC row is reflected in sdd/records/standing.md in the same session (this tool fails otherwise).",
          "pending:<id> opens exactly one id (a task id, F-nn, P0x-n or a slug defined in that row); resolves:<id> closes the same id.",
          "One writing session per clone at a time. Read-only sessions run git with GIT_OPTIONAL_LOCKS=0.",
          "Consequential actions (push, spend, provision, deploy, delete, enable a profile) need explicit authorization in this session, except what the constitution grants standing.",
          "Before stopping: append a session:end row with next:<step>, commit, and push."):
    print("-", r)

# always printed, also on a clean repository without --check: sdd_view.py reads it (no summary = status.py crashed)
h("Check summary")
print(f"  {len(FAILS)} failure(s), {len(WARNS)} warning(s)")
for f in FAILS: print("  FAIL:", f.splitlines()[0])
if REPLAY_UNIT and os.environ.get("SDD_REPLAY_FAILS"):   # review round 28, L3: every failure whole, for the replaying run
    Path(os.environ["SDD_REPLAY_FAILS"]).write_text(json.dumps(FAILS), encoding="utf-8")
if CHECK: sys.exit(1 if FAILS else 0)
