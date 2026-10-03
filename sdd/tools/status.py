#!/usr/bin/env python3
"""CyberOS status — derive the project's current state from the repository (read-only).

Any agent runs this first in a fresh session:  python3 sdd/tools/status.py [--fetch] [--check] [--all]
It never writes to the repository.
  --fetch  runs `git fetch` (network) before reporting
  --check  exit 1 when a FAIL is found (custody, duplicate ids, approved-content drift, unregistered
           decisions, malformed table rows); meant for CI and for the start of a session
  --all    print every task on the task board (default collapses untouched work packages)
Set SDD_ROOT to point the tool at another checkout (default: the repository containing this file).
Standard library only. Conventions it relies on are documented in AGENTS.md:
  - decisions.md / progress.md are append-only Markdown tables (decisions rows have 5 cells, progress rows 6);
    a literal '|' inside a cell is written '\|'
  - gate verdict rows carry tokens:  gate:1 verdict:approve subject:<40-hex commit>  [scope:SDD-XXX-nn,...]
  - open items carry tokens:         pending:<ID>   resolves:<ID>   (same exact ID to close; processed in order,
                                     so an item can be re-opened)
  - task status rows carry:          task:<T-ID> in the subject cell; the status cell is the task's status
  - session rows carry tokens:       session:start  session:end  next:<free text to end of cell>
  - GOD override rows (D-026, C-32) carry tokens:  override:<rule>  subject:<digest>  (e.g. override:C-11 subject:4e4dee1f…)
    An override is a human decision recorded in the GUI or the decision log; agents never invoke, assume or anticipate one.
  - sdd/records/standing.md (living register) must mention every DEC id exactly as written in the log and may carry
    lines `authorized-packages: SDD-XXX-nn, ... — DEC-nnn` naming the work packages a Gate 1 authorizes
"""
import datetime, hashlib, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(os.environ["SDD_ROOT"]).resolve() if os.environ.get("SDD_ROOT") else Path(__file__).resolve().parents[2]
BASELINE = ROOT / "docs/product/baseline.md"
DECISIONS = ROOT / "sdd/records/decisions.md"
PROGRESS = ROOT / "sdd/records/progress.md"
STANDING = ROOT / "sdd/records/standing.md"
TASKS = ROOT / "sdd/tasks/tasks.md"
SPEC = ROOT / "sdd/specs/sdd-first-gui/spec.md"
# Approved subject = these paths at the approved commit. Living records/annexes are everything else under sdd/.
APPROVED_PATHS = ["sdd/constitution.md", "sdd/specs", "sdd/plan/plan.md", "sdd/plan/architecture.md", "sdd/plan/adr", "sdd/tasks"]
ENV = {**os.environ, "GIT_OPTIONAL_LOCKS": "0"}  # never write the index from a status run
ARGS = set(sys.argv[1:]); CHECK = "--check" in ARGS; ALL = "--all" in ARGS
FAILS, WARNS = [], []
LIVE_SESSION_HOURS = 6

def git(*args, raw=False):
    try:
        r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, timeout=30, env=ENV)
        if r.returncode != 0: return None
        return r.stdout if raw else r.stdout.decode("utf-8", "replace").strip()
    except Exception:
        return None

def sha256(b): return hashlib.sha256(b).hexdigest()
def h(t): print(f"\n== {t} ==")
def fail(t): FAILS.append(t); print("FAIL —", t)
def warn(t): WARNS.append(t); print("WARNING:", t)
def short(t, n=150):
    t = re.sub(r"\*\*|`", "", t)
    return t if len(t) <= n else t[:n - 1] + "…"
def num(i):
    m = re.search(r"(\d+)$", i); return int(m.group(1)) if m else -1
def when(cell):
    """Row time from the leading 'YYYY-MM-DD HH:MM [+07]' of a time cell; None if unparsable."""
    m = re.match(r"(\d{4}-\d\d-\d\d) (\d\d:\d\d)(?:[^+\-]*([+-]\d\d)(?::?(\d\d))?)?", cell)
    if not m: return None
    try:
        t = datetime.datetime.strptime(m.group(1) + " " + m.group(2), "%Y-%m-%d %H:%M")
        off = int(m.group(3)) if m.group(3) else 7
        return t.replace(tzinfo=datetime.timezone(datetime.timedelta(hours=off, minutes=int(m.group(4) or 0) * (1 if off >= 0 else -1))))
    except ValueError:
        return None

def rows(path, prefix, cells_expected):
    """(id, cells, rawline) for table rows beginning '| <prefix>-'. Cells split on unescaped pipes ('\\|' is a literal
    pipe, the Markdown way). Surplus cells are joined into the last cell with a warning — an unescaped '|' inside an
    earlier cell would shift every column after it; too few cells is a failure."""
    out = []
    if not path.exists(): return out
    for n, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.startswith(f"| {prefix}-"): continue
        cells = [c.strip() for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]
        if len(cells) > cells_expected:
            warn(f"{path.relative_to(ROOT)}:{n} {cells[0]} has {len(cells)} cells, expected {cells_expected} — an unescaped '|' inside a cell (write it as \\|); surplus joined into the last cell")
            cells = cells[:cells_expected - 1] + [" | ".join(cells[cells_expected - 1:])]
        elif len(cells) < cells_expected:
            fail(f"{path.relative_to(ROOT)}:{n} {cells[0]} has {len(cells)} cells, expected {cells_expected} — malformed row")
        out.append((cells[0], cells, line))
    return out

if "--fetch" in ARGS: git("fetch", "-q", "origin")
NOW = datetime.datetime.now(datetime.timezone.utc)

# 1. Repository
h("Repository")
branch = git("rev-parse", "--abbrev-ref", "HEAD")
print("branch:", branch, "| HEAD:", git("log", "-1", "--format=%h %ad %s", "--date=format:%Y-%m-%d %H:%M"))
up = git("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}")
if up:
    ab = (git("rev-list", "--left-right", "--count", f"HEAD...{up}") or "").split()
    if len(ab) == 2: print(f"upstream {up}: {ab[0]} unpushed, {ab[1]} behind ({'fetched now' if '--fetch' in ARGS else 'as of last fetch; use --fetch'})")
else: print("upstream: none")
dirty = git("status", "--porcelain")
print("working tree:", "clean" if not dirty else "\n" + dirty)
if (ROOT / ".git/index.lock").exists(): warn(".git/index.lock present — a git process is running, or a stale lock left by a shell that cannot delete files")
print("recent commits:"); print(git("log", "-5", "--format=  %h %ad %s", "--date=format:%m-%d %H:%M") or "  (none)")
default = git("symbolic-ref", "-q", "--short", "refs/remotes/origin/HEAD")
if default and branch and default != f"origin/{branch}":
    warn(f"origin's default branch is {default}: a fresh `git clone` checks out that branch, not {branch} (legacy main — T-BOOT-06)")

h("Repository map (derived)")
app_tree = git("ls-tree", "-d", "--name-only", "HEAD", "app") or ""
migs = sorted(p.name for p in (ROOT / "app/supabase/migrations").glob("*.sql")) if (ROOT / "app/supabase/migrations").exists() else []
if app_tree or migs:
    print(f"  app/: implementation ({len(migs)} migrations, latest {migs[-1] if migs else '—'}); last app/ commit: {git('log', '-1', '--format=%h %ad', '--date=format:%Y-%m-%d', '--', 'app') or '—'}")
else: print("  app/: not present at HEAD")
wf = sorted(p.name for p in (ROOT / ".github/workflows").glob("*.yml")) if (ROOT / ".github/workflows").exists() else []
print("  CI workflows:", ", ".join(wf) if wf else "none")
print("  approved subject:", ", ".join(APPROVED_PATHS))
print("  living records: sdd/records/** (decisions, progress, standing register, annexes); sdd/plan/ops/**, sdd/plan/eval/**, sdd/tools/**")

# 2. Custody integrity (expected values from each acceptance record's frontmatter)
h("Custody integrity")
BASELINES = [("v0.1", BASELINE, "baseline-v0.1-accepted"), ("v0.2", ROOT / "docs/product/baseline-v0.2.md", "baseline-v0.2-accepted")]
for ver, path, tag in BASELINES:
    if not path.exists():
        if ver == "v0.1": fail(f"{path.relative_to(ROOT)} missing; STOP AND REPORT")
        else: print(f"baseline {ver}: not present")
        continue
    b = path.read_bytes(); head = b[:3000].decode("utf-8", "replace")
    status = re.search(r"^status:\s*(\S+)", head, re.M)
    exp_sha = re.search(r"accepted_subject_sha256:\s*([0-9a-f]{64})", head); exp_len = re.search(r"accepted_subject_bytes:\s*(\d+)", head)
    a = f"<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 {ver} -->\n".encode(); z = f"<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 {ver} -->".encode()
    if a in b and z in b and exp_sha and exp_len:
        s = b.split(a, 1)[1].split(z, 1)[0]
        ok = sha256(s) == exp_sha.group(1) and len(s) == int(exp_len.group(1))
        line = f"baseline {ver} ({status.group(1) if status else '?'}): frozen subject {len(s)} bytes sha256 {sha256(s)[:16]}… vs record → "
        if ok: print(line + "OK")
        else: fail(line + "MISMATCH; STOP AND REPORT")
    else: fail(f"baseline {ver}: markers or frontmatter fields missing; STOP AND REPORT")
    print(f"  custody tag {tag} →", (git("rev-parse", "--verify", "-q", f"{tag}^{{commit}}") or "missing locally")[:8])

# 3. Logs
h("Decision log")
decs = rows(DECISIONS, "DEC", 5); prg = rows(PROGRESS, "PRG", 6)
print(f"{len(decs)} entries; latest:")
for i, c, _ in decs[-6:]: print(f"  {i} [{c[1].split(' (')[0][:22]}] {short(c[2])}")
for name, rs in (("DEC", decs), ("PRG", prg)):
    ids = [i for i, _, _ in rs]; dup = sorted({i for i in ids if ids.count(i) > 1}, key=num)
    if dup: fail(f"duplicate {name} ids (parallel sessions?) — renumber the later one before pushing: {dup}")
    gaps = [f"{name}-{n:03d}" for n in range(1, max((num(i) for i in ids), default=0)) if f"{name}-{n:03d}" not in ids]
    if gaps: warn(f"{name} id sequence has gaps: {gaps[:8]}{'…' if len(gaps) > 8 else ''}")

# 4. Gate verdicts (tokens first, legacy phrase as fallback)
h("Gate verdicts")
verdicts = []
for i, c, line in decs:
    m = re.search(r"gate:([12])\s+verdict:(\w+)\s+subject:([0-9a-f]{7,40})", line)
    if m: verdicts.append((i, m.group(1), m.group(2), m.group(3), c[1][:16], line)); continue
    m = re.search(r"GATE ([12]) — (APPROVED|ACCEPTED|REJECTED)", line)
    if m:
        sha = re.search(r"\b([0-9a-f]{40})\b", line)
        verdicts.append((i, m.group(1), m.group(2).lower(), sha.group(1) if sha else "?", c[1][:16], line))
if not verdicts: print("none recorded")
for i, g, v, sha, t, _ in verdicts: print(f"  {i} Gate {g} {v} → {sha[:8]} ({t})")
approved = [sha for i, g, v, sha, t, _ in verdicts if g == "1" and v.startswith("appr") and sha != "?"]
authorized = {}  # package id -> source
for i, g, v, sha, t, line in verdicts:
    m = re.search(r"scope:([A-Za-z0-9,_-]+)", line)
    if m and g == "1" and v.startswith("appr"):
        for p in m.group(1).split(","): authorized.setdefault(p.strip(), i)

# 5. Approved subject vs working tree (all approved paths, not a hard-coded file list)
h("Approved subject vs working tree")
if not approved: print("no approved package")
else:
    pkg = approved[-1]
    if git("cat-file", "-e", f"{pkg}^{{commit}}") is None: warn(f"approved commit {pkg[:8]} not available locally — fetch first (drift not checked)")
    else:
        changed = git("diff", "--name-status", pkg, "--", *APPROVED_PATHS)
        if changed:
            fail(f"approved content EDITED since Gate 1 ({pkg[:8]}):\n" + "\n".join("   " + l for l in changed.splitlines())
                 + "\n  → a NEW REVISION: it needs renewed Gate 1 before it governs work (C-13). Living records/annexes (records/, plan/ops/, plan/eval/, tools/) may change freely.")
        else: print(f"  unchanged since Gate 1 ({pkg[:8]}) across: {', '.join(APPROVED_PATHS)}")
        print("  note: approved files keep the frontmatter they had when hashed (they may still say 'draft'); approval state is the gate rows above, not the file header")

# 6. Standing register — what is in force, kept by hand, coverage enforced here
h("Standing register (sdd/records/standing.md)")
if not STANDING.exists(): fail("sdd/records/standing.md missing — every DEC id must be registered there as in force, superseded or historical")
else:
    st = STANDING.read_text(encoding="utf-8")
    reg = set(re.findall(r"\bDEC-\d{3}\b", st)); log_ids = {i for i, _, _ in decs}
    missing = sorted(log_ids - reg, key=num); unknown = sorted(reg - log_ids, key=num)
    print(f"  registered: {len(log_ids & reg)}/{len(log_ids)} decisions")
    if missing: fail(f"decisions not in the standing register (add them as in force, superseded or historical): {missing}")
    if unknown: warn(f"standing register cites ids the log does not have: {unknown}")
    for m in re.finditer(r"^authorized-packages:\s*(.+?)\s*—\s*(DEC-\d{3})", st, re.M):
        for p in re.findall(r"SDD-[A-Z-]+-\d+", m.group(1)): authorized.setdefault(p, m.group(2))
    upd = re.findall(r"^\| (\d{4}-\d\d-\d\d) \|", st, re.M)
    print("  last register change:", upd[-1] if upd else "(no change-log rows)")
    print("  → read it after this output; it replaces reading the whole decision log on arrival")
if authorized: print("  authorized work packages:", ", ".join(f"{p} ({src})" for p, src in sorted(authorized.items())))

# 7. Task board — every task in the approved tasks file against the progress log
h("Task board (tasks.md × progress.md)")
task_status = {}
for i, c, line in prg:
    for m in re.finditer(r"task:(T-[A-Z]+\d*-\d+[a-z]?)(?![\w-])", c[2]):
        task_status[m.group(1)] = (c[3], i, c[1][:10])  # latest row wins
packages = []  # (package ids in heading, [(task id, row text)])
if TASKS.exists():
    cur = None
    for line in TASKS.read_text(encoding="utf-8").splitlines():
        if line.startswith("## "):
            pk = re.findall(r"SDD-[A-Z-]+-\d+", line)
            cur = (pk, line.strip("# ").strip(), []); packages.append(cur)
        m = re.match(r"^\| (T-([A-Z]+)\d*-\d+[a-z]?) \|", line)
        if m and cur is not None: cur[2].append((m.group(1), m.group(2), line))
    def tstate(tid, text):
        if tid in task_status: s, i, d = task_status[tid]; return s, f"{i} {d}"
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
        def pkg_for(letters):
            for p in pk:
                if re.search(r"SDD-([A-Z-]+)-", p).group(1).replace("-", "") == letters: return p
            return pk[0] if pk else "?"
        auth = {pkg_for(s[1]) for s in states}
        auth_txt = "; ".join(f"{p}: authorized by {authorized[p]}" if p in authorized else f"{p}: no gate names this package" for p in sorted(auth))
        untouched = all(s[2] == "not started" for s in states)
        print(f"  {short(heading, 90)}  [{auth_txt}]")
        if untouched and not ALL and not (auth & set(authorized)):
            print(f"     {len(states)} tasks, none started"); continue
        for tid, letters, s, src in states: print(f"     {s:48} {tid}  ({src})")
    print(f"  {started}/{total} tasks have any recorded status; the rest are not started. Reported completion is a report, never acceptance (C-15).")
else: warn("sdd/tasks/tasks.md missing — no task board")

# 8. Open items and direction (tokens across both logs, processed in order so an item can be re-opened)
h("Open items (pending: not yet resolves:)")
state, opened, ever_resolved = {}, {}, set()
TOKEN = re.compile(r"(pending|resolves):([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)")
for i, c, line in decs + prg:
    for m in TOKEN.finditer(line):
        k = m.group(2)
        if m.group(1) == "pending":
            if not state.get(k): opened[k] = (i, c[1], c[2])   # (re-)opened here
            state[k] = True
        else: state[k] = False; ever_resolved.add(k)
resolved_ids = ever_resolved
open_items = [k for k, v in state.items() if v]
for k in open_items:
    i, t, subj = opened[k]; age = when(t)
    age_txt = f"{(NOW - age).days}d" if age else "?"
    variants = sorted(r for r in resolved_ids if r.startswith(k + "-") or r.startswith(k + "."))
    extra = f"  ← a variant id was closed ({', '.join(variants)}): confirm {k} is really still open" if variants else ""
    print(f"  {k:28} open {age_txt:>4}  since {i} — {short(subj, 70)}{extra}")
if not open_items: print("  none tagged")
if SPEC.exists():
    m = re.search(r"Still open:(.*?)\n\n", SPEC.read_text(encoding="utf-8"), re.S)
    if m: print("  (spec §16 as frozen at Gate 1 — may be stale; the token ledger above is authoritative:", short(m.group(1).strip(), 220) + ")")

h("Untracked caveats (heuristic: a caveat in prose with no pending: token in the same row)")
handled = {m for _, _, line in prg for m in re.findall(r"caveat:(PRG-\d{3})", line)}  # a later row took the caveat over
cav = 0
for i, c, line in prg:
    caveat = "(" in c[3] or re.search(r"\b(deferred|revisit)\b", c[5], re.I)
    if caveat and "pending:" not in line and i not in handled:
        cav += 1; print(f"  {i} [{c[3][:40]}] {short(c[2], 60)} — {short(c[5], 80)}")
if not cav: print("  none found")
else: print("  → each is either tokenized in a new row (caveat:<PRG-id> pending:<id>) or stated closed (caveat:<PRG-id>); prose alone is not tracked")

# 8b. GOD overrides (T-GOD-02): every recorded override is listed on arrival — none is silent (AC-34).
h("GOD overrides recorded (override:<rule>)")
ovs = []
for i, c, line in decs + prg:
    for m in re.finditer(r"override:(C-\d+[A-Za-z0-9-]*)", line):
        sub = re.search(r"subject:([0-9a-f]{7,64})", line)
        ovs.append((i, m.group(1), sub.group(1)[:12] if sub else "?", c[1][:16]))
if not ovs: print("  none recorded in the logs (GUI-recorded overrides live in the app's overrides table and its views)")
for i, rule, sub, t in ovs: print(f"  {i} {rule} overridden by GOD → subject {sub} ({t})")

h("Sessions and direction")
starts = [(i, c) for i, c, line in prg if "session:start" in line]; ends = [(i, c) for i, c, line in prg if "session:end" in line]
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
nexts = [re.search(r"next:(.*)$", line).group(1).strip(" |") for i, c, line in prg if re.search(r"next:", line)] \
     or [re.search(r"next:(.*)$", line).group(1).strip(" |") for i, c, line in decs if re.search(r"next:", line)]
print("  last recorded next step:", short(nexts[-1], 300) if nexts else "(none recorded)")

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

h("Rules for this session")
for r in ("Status is what the logs say; there is no handoff file. Append, never edit, DEC-/PRG- rows; a literal '|' in a cell is written \\|.",
          "Approved subject paths are immutable; propose changes as a new revision for a new Gate 1.",
          "Decisions the log resolves are not re-asked; the standing register says what is in force. Ask exactly one question when one is needed.",
          "Every new DEC row is reflected in sdd/records/standing.md in the same session (this tool fails otherwise).",
          "pending:<id> opens exactly one id (a task id, F-nn, P0x-n or a slug defined in that row); resolves:<id> closes the same id.",
          "One writing session per clone at a time. Read-only sessions run git with GIT_OPTIONAL_LOCKS=0.",
          "Consequential actions (push, spend, provision, deploy, delete, enable a profile) need explicit authorization in this session.",
          "Before stopping: append a session:end row with next:<step>, commit, and push."):
    print("-", r)

if CHECK or FAILS or WARNS:
    h("Check summary")
    print(f"  {len(FAILS)} failure(s), {len(WARNS)} warning(s)")
    for f in FAILS: print("  FAIL:", f.splitlines()[0])
    if CHECK: sys.exit(1 if FAILS else 0)
