#!/usr/bin/env python3
"""CyberOS status — derive the project's current state from the repository (read-only).

Any agent runs this first in a fresh session:  python3 sdd/tools/status.py [--fetch]
It never writes to the repository. --fetch runs `git fetch` (network) before reporting.
Standard library only. Conventions it relies on are documented in AGENTS.md:
  - decisions.md / progress.md are append-only Markdown tables; no '|' inside cells
  - gate verdict rows carry tokens:  gate:1 verdict:approve subject:<40-hex commit>
  - open items carry tokens:         pending:<ID>   resolves:<ID>
  - session rows carry tokens:       session:start  session:end  next:<free text to end of cell>
  - GOD override rows (D-026, C-32) carry tokens:  override:<rule>  subject:<digest>  (e.g. override:C-11 subject:4e4dee1f…)
    An override is a human decision recorded in the GUI or the decision log; agents never invoke, assume or anticipate one.
"""
import hashlib, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASELINE = ROOT / "docs/product/baseline.md"
DECISIONS = ROOT / "sdd/records/decisions.md"
PROGRESS = ROOT / "sdd/records/progress.md"
SPEC = ROOT / "sdd/specs/sdd-first-gui/spec.md"
# Approved subject = these paths at the approved commit. Living records/annexes are everything else under sdd/.
APPROVED_PATHS = ["sdd/constitution.md", "sdd/specs", "sdd/plan/plan.md", "sdd/plan/architecture.md", "sdd/plan/adr", "sdd/tasks"]
ENV = {**os.environ, "GIT_OPTIONAL_LOCKS": "0"}  # never write the index from a status run

def git(*args, raw=False):
    try:
        r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, timeout=30, env=ENV)
        if r.returncode != 0: return None
        return r.stdout if raw else r.stdout.decode("utf-8", "replace").strip()
    except Exception:
        return None

def sha256(b): return hashlib.sha256(b).hexdigest()
def h(t): print(f"\n== {t} ==")
def short(t, n=150):
    t = re.sub(r"\*\*|`", "", t)
    return t if len(t) <= n else t[:n - 1] + "…"

def rows(path, prefix):
    """(id, cells, rawline) for table rows beginning '| <prefix>-'. Tolerant: extra pipes join into the last cell."""
    out = []
    if not path.exists(): return out
    for line in path.read_text(encoding="utf-8").splitlines():
        if not line.startswith(f"| {prefix}-"): continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        out.append((cells[0], cells, line))
    return out

if "--fetch" in sys.argv: git("fetch", "-q", "origin")

# 1. Repository
h("Repository")
print("branch:", git("rev-parse", "--abbrev-ref", "HEAD"), "| HEAD:", git("log", "-1", "--format=%h %ad %s", "--date=format:%Y-%m-%d %H:%M"))
up = git("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}")
if up:
    ab = (git("rev-list", "--left-right", "--count", f"HEAD...{up}") or "").split()
    if len(ab) == 2: print(f"upstream {up}: {ab[0]} unpushed, {ab[1]} behind ({'fetched now' if '--fetch' in sys.argv else 'as of last fetch; use --fetch'})")
else: print("upstream: none")
dirty = git("status", "--porcelain")
print("working tree:", "clean" if not dirty else "\n" + dirty)
if (ROOT / ".git/index.lock").exists(): print("WARNING: .git/index.lock present — a git process is running, or a stale lock")
print("recent commits:"); print(git("log", "-5", "--format=  %h %ad %s", "--date=format:%m-%d %H:%M") or "  (none)")

# 2. Custody integrity (expected values from each acceptance record's frontmatter)
h("Custody integrity")
BASELINES = [("v0.1", BASELINE, "baseline-v0.1-accepted"), ("v0.2", ROOT / "docs/product/baseline-v0.2.md", "baseline-v0.2-accepted")]
for ver, path, tag in BASELINES:
    if not path.exists():
        print(f"FAIL — {path.relative_to(ROOT)} missing; STOP AND REPORT" if ver == "v0.1" else f"baseline {ver}: not present"); continue
    b = path.read_bytes(); head = b[:3000].decode("utf-8", "replace")
    status = re.search(r"^status:\s*(\S+)", head, re.M)
    exp_sha = re.search(r"accepted_subject_sha256:\s*([0-9a-f]{64})", head); exp_len = re.search(r"accepted_subject_bytes:\s*(\d+)", head)
    a = f"<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 {ver} -->\n".encode(); z = f"<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 {ver} -->".encode()
    if a in b and z in b and exp_sha and exp_len:
        s = b.split(a, 1)[1].split(z, 1)[0]
        ok = sha256(s) == exp_sha.group(1) and len(s) == int(exp_len.group(1))
        print(f"baseline {ver} ({status.group(1) if status else '?'}): frozen subject {len(s)} bytes sha256 {sha256(s)[:16]}… vs record → {'OK' if ok else 'FAIL — STOP AND REPORT'}")
    else: print(f"FAIL — baseline {ver}: markers or frontmatter fields missing; STOP AND REPORT")
    print(f"  custody tag {tag} →", (git("rev-parse", "--verify", "-q", f"{tag}^{{commit}}") or "missing locally")[:8])

# 3. Logs
decs = rows(DECISIONS, "DEC"); prg = rows(PROGRESS, "PRG")
h("Decision log")
print(f"{len(decs)} entries; latest:")
for i, c, _ in decs[-6:]: print(f"  {i} [{c[1].split(' (')[0][:22]}] {short(c[2])}")
for name, rs in (("DEC", decs), ("PRG", prg)):
    ids = [i for i, _, _ in rs]; dup = sorted({i for i in ids if ids.count(i) > 1})
    if dup: print(f"WARNING: duplicate {name} ids (parallel sessions?) — renumber the later one before pushing: {dup}")

# 4. Gate verdicts (tokens first, legacy phrase as fallback)
h("Gate verdicts")
verdicts = []
for i, c, line in decs:
    m = re.search(r"gate:([12])\s+verdict:(\w+)\s+subject:([0-9a-f]{7,40})", line)
    if m: verdicts.append((i, m.group(1), m.group(2), m.group(3), c[1][:16])); continue
    m = re.search(r"GATE ([12]) — (APPROVED|ACCEPTED|REJECTED)", line)
    if m:
        sha = re.search(r"\b([0-9a-f]{40})\b", line)
        verdicts.append((i, m.group(1), m.group(2).lower(), sha.group(1) if sha else "?", c[1][:16]))
if not verdicts: print("none recorded")
for i, g, v, sha, t in verdicts: print(f"  {i} Gate {g} {v} → {sha[:8]} ({t})")
approved = [sha for i, g, v, sha, t in verdicts if g == "1" and v.startswith("appr") and sha != "?"]

# 5. Approved subject vs working tree (all approved paths, not a hard-coded file list)
h("Approved subject vs working tree")
if not approved: print("no approved package")
else:
    pkg = approved[-1]
    if git("cat-file", "-e", f"{pkg}^{{commit}}") is None: print(f"  approved commit {pkg[:8]} not available locally — fetch first")
    else:
        changed = git("diff", "--name-status", pkg, "--", *APPROVED_PATHS)
        if changed: print(f"  EDITED since Gate 1 ({pkg[:8]}):\n" + "\n".join("   " + l for l in changed.splitlines()))
        else: print(f"  unchanged since Gate 1 ({pkg[:8]}) across: {', '.join(APPROVED_PATHS)}")
        if changed: print("  → a NEW REVISION: it needs renewed Gate 1 before it governs work (C-13). Living records/annexes (records/, plan/ops/, plan/eval/, tools/) may change freely.")

# 6. Open items and direction (tokens across both logs)
h("Open items (pending: not yet resolves:)")
pend, res = {}, set()
for i, c, line in decs + prg:
    for m in re.finditer(r"pending:([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)", line): pend.setdefault(m.group(1), i)
    for m in re.finditer(r"resolves:([A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*)", line): res.add(m.group(1))
open_items = {k: v for k, v in pend.items() if k not in res}
for k, v in open_items.items(): print(f"  {k}  (opened in {v})")
if not open_items: print("  none tagged")
if SPEC.exists():
    m = re.search(r"Still open:(.*?)\n\n", SPEC.read_text(encoding="utf-8"), re.S)
    if m: print("  (spec §16 as frozen at Gate 1 — may be stale; the token ledger above is authoritative:", short(m.group(1).strip(), 220) + ")")

# 6b. GOD overrides (T-GOD-02): every recorded override is listed on arrival — none is silent (AC-34).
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
    last_s, last_e = starts[-1][0], (ends[-1][0] if ends else "none")
    if not ends or ends[-1][0] < last_s: print(f"  WARNING: last session {last_s} has no session:end row — it may have stopped mid-work; check the working tree and unpushed commits")
    else: print(f"  last session closed: {last_e}")
elif ends: print(f"  last session closed: {ends[-1][0]} (no start row — pre-convention session)")
else: print("  no session rows yet")
nexts = [re.search(r"next:(.*)$", line).group(1).strip(" |") for i, c, line in decs + prg if re.search(r"next:", line)]
print("  last recorded next step:", short(nexts[-1], 300) if nexts else "(none recorded)")

h("Progress record")
if not prg: print("  none")
else:
    latest = {}
    for i, c, _ in prg:
        if len(c) >= 4: latest[c[2]] = (c[3], i)
    for task, (status, i) in latest.items(): print(f"  {status:18} {task}  ({i})")

h("Rules for this session")
for r in ("Status is what the logs say; there is no handoff file. Append, never edit, DEC-/PRG- rows; no '|' inside cells.",
          "Approved subject paths are immutable; propose changes as a new revision for a new Gate 1.",
          "Decisions the log resolves are not re-asked. Ask exactly one question when one is needed.",
          "Consequential actions (push, spend, provision, deploy, delete, enable a profile) need explicit authorization in this session.",
          "Before stopping: append a session:end row with next:<step>, commit, and push."):
    print("-", r)
