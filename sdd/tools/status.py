#!/usr/bin/env python3
"""CyberOS status — derive the project's current state from the repository (read-only).

Any agent runs this first in a fresh session:  python3 sdd/tools/status.py
It never writes, fetches, pushes or changes anything. Standard library only.
"""
import hashlib, os, re, subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASELINE = ROOT / "docs/product/baseline.md"
DECISIONS = ROOT / "sdd/records/decisions.md"
PROGRESS = ROOT / "sdd/records/progress.md"
PLAN = ROOT / "sdd/plan/plan.md"
SPEC = ROOT / "sdd/specs/sdd-first-gui/spec.md"
EXPECTED_SUBJECT = "7f0bba0f2b4123ca121cb978633d586a02cfef64f5c82c737a0fe49ee743681e"
EXPECTED_SUBJECT_BYTES = 99880
PACKAGE_FILES = [
    "sdd/constitution.md", "sdd/specs/sdd-first-gui/spec.md", "sdd/plan/plan.md",
    "sdd/plan/architecture.md", "sdd/tasks/tasks.md",
    "sdd/plan/adr/ADR-001-state-model.md", "sdd/plan/adr/ADR-002-adapters-as-projections.md",
    "sdd/plan/adr/ADR-003-workstation-connector.md", "sdd/plan/adr/ADR-004-recovery-design.md",
    "sdd/plan/adr/ADR-005-evaluation-contract.md", "sdd/plan/adr/ADR-006-repository-layout-and-custody.md",
]

def git(*args):
    try:
        return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, timeout=20).stdout.strip()
    except Exception as e:  # git missing or timeout
        return f"(git error: {e})"

def git_bytes(*args):
    try:
        r = subprocess.run(["git", *args], cwd=ROOT, capture_output=True, timeout=20)
        return r.stdout if r.returncode == 0 else None
    except Exception:
        return None

def sha256_bytes(b): return hashlib.sha256(b).hexdigest()

def h(title): print(f"\n== {title} ==")

def rows(path, prefix):
    """Return list of (id, cells) for table rows starting with '| <prefix>-'."""
    out = []
    if not path.exists(): return out
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.startswith(f"| {prefix}-"):
            cells = [c.strip() for c in line.strip().strip("|").split(" | ")]
            out.append((cells[0], cells))
    return out

def short(text, n=150):
    text = re.sub(r"\*\*|`", "", text)
    return text if len(text) <= n else text[:n - 1] + "…"

# 1. Repository state
h("Repository")
print("branch:", git("rev-parse", "--abbrev-ref", "HEAD"), "| HEAD:", git("log", "-1", "--format=%h %ad %s", "--date=format:%Y-%m-%d %H:%M"))
upstream = git("rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}")
if upstream and not upstream.startswith("(") and "fatal" not in upstream:
    ab = git("rev-list", "--left-right", "--count", f"HEAD...{upstream}").split()
    if len(ab) == 2:
        print(f"upstream {upstream}: {ab[0]} commit(s) unpushed, {ab[1]} behind (as of last fetch — run `git fetch` to refresh)")
else:
    print("upstream: none")
dirty = git("status", "--short")
print("working tree:", "clean" if not dirty else f"\n{dirty}")
if (ROOT / ".git/index.lock").exists(): print("WARNING: .git/index.lock present — another git process, or a stale lock")

# 2. Custody integrity
h("Custody integrity")
if BASELINE.exists():
    b = BASELINE.read_bytes()
    a = b"<!-- BEGIN ACCEPTED SUBJECT: BASELINE-SDD-001 v0.1 -->\n"; z = b"<!-- END ACCEPTED SUBJECT: BASELINE-SDD-001 v0.1 -->"
    try:
        s = b.split(a, 1)[1].split(z, 1)[0]
        ok = sha256_bytes(s) == EXPECTED_SUBJECT and len(s) == EXPECTED_SUBJECT_BYTES
        print(f"frozen accepted subject: {len(s)} bytes sha256 {sha256_bytes(s)[:16]}… → {'OK' if ok else 'FAIL — STOP AND REPORT'}")
    except IndexError:
        print("FAIL — subject markers not found; STOP AND REPORT")
    print("custody tag baseline-v0.1-accepted:", git("rev-parse", "--verify", "-q", "baseline-v0.1-accepted^{commit}")[:8] or "missing locally")
else:
    print("FAIL — docs/product/baseline.md missing; STOP AND REPORT")

# 3. Decisions and gates
h("Decision log")
decs = rows(DECISIONS, "DEC")
print(f"{len(decs)} entries; latest:")
for _id, c in decs[-6:]:
    print(f"  {_id} [{c[1].split(' (')[0][:22]}] {short(c[2])}")
gates = [(i, c) for i, c in decs if re.search(r"GATE [12] — (APPROVED|REJECTED)", c[2])]
h("Gate verdicts")
approved_pkgs = []
if not gates: print("none recorded")
for _id, c in gates:
    m = re.search(r"\b([0-9a-f]{40})\b", c[2])
    sha = m.group(1) if m else "?"
    kind = re.search(r"GATE [12] — (APPROVED|REJECTED)", c[2]).group(0)
    print(f"  {_id} {kind} → {sha[:8]} ({c[1][:16]})")
    if "GATE 1 — APPROVED" in kind and sha != "?": approved_pkgs.append(sha)

# 4. Approved-subject drift
h("Approved subject vs working tree")
if not approved_pkgs: print("no approved package yet")
for sha in approved_pkgs[-1:]:
    drift = False
    for f in PACKAGE_FILES:
        approved = git_bytes("show", f"{sha}:{f}")
        p = ROOT / f
        if approved is None or not p.exists():
            print(f"  ? {f} (cannot compare — commit or file not available locally)"); continue
        same = sha256_bytes(approved) == sha256_bytes(p.read_bytes())
        if not same: drift = True
        print(f"  {'same    ' if same else 'EDITED  '} {f}")
    print("→ approved content unchanged" if not drift else "→ EDITED approved content: this is a NEW REVISION and needs renewed Gate 1 before it governs work (C-13)")

# 5. Open items
h("Open items (pending: tokens not yet resolved:)")
pending, resolved = {}, set()
for _id, c in decs + rows(PROGRESS, "PRG"):
    text = " ".join(c)
    for m in re.finditer(r"pending:([A-Za-z0-9\-\.]+)", text): pending.setdefault(m.group(1), _id)
    for m in re.finditer(r"resolves:([A-Za-z0-9\-\.]+)", text): resolved.add(m.group(1))
open_items = {k: v for k, v in pending.items() if k not in resolved}
if open_items:
    for k, v in open_items.items(): print(f"  {k}  (opened in {v})")
else:
    print("  none tagged — check the spec §16 'Still open' paragraph and plan §9 below")
if SPEC.exists():
    m = re.search(r"Still open:(.*?)\n\n", SPEC.read_text(encoding="utf-8"), re.S)
    if m: print("  spec §16 still open:", short(m.group(1).strip(), 300))
if PLAN.exists():
    due = [l for l in PLAN.read_text(encoding="utf-8").splitlines() if l.startswith("| P0") or l.startswith("| CONST-") or l.startswith("| ROSTER") or l.startswith("| SLICE") or l.startswith("| MAIN")]
    still = [l for l in due if not l.rstrip().endswith("| Done |")]
    if still:
        print("  plan decision rows not marked Done (as of the approved revision):")
        for l in still: print("   ", short(l, 140))

# 6. Progress
h("Progress record")
prg = rows(PROGRESS, "PRG")
if not prg: print("no progress entries yet (sdd/records/progress.md)")
else:
    latest = {}
    for _id, c in prg: latest[c[2]] = (c[3], _id, c[1][:16])
    for task, (status, _id, when) in latest.items(): print(f"  {task}: {status}  ({_id}, {when})")

# 7. Reminders
h("Rules for this session")
print("- Status is what the logs say; there is no handoff file. Append, never edit, DEC-/PRG- entries.")
print("- Approved files are immutable; propose changes as a new revision for a new Gate 1.")
print("- Decisions the log resolves are not re-asked. Ask exactly one question when one is needed.")
print("- Consequential actions (push, spend, provision, deploy, delete, enable a profile) need explicit authorization in this session.")
print("- Verify before trusting: hashes, remote state, issue timestamps.")
