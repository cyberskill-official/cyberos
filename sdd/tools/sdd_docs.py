#!/usr/bin/env python3
"""Generated status blocks for the entry documents (PLAN-RW-001, RW-ENF-06; REC-AUDIT-002 F-10).

The facts an arriving person or agent most often gets wrong — which constitution governs, which Gate verdicts exist,
how far the implementation and the main database are — are derived from the records and written between markers in
README.md, AGENTS.md and app/README.md. Hand-written prose around the markers stays hand-written.

  python3 sdd/tools/sdd_docs.py           print the block
  python3 sdd/tools/sdd_docs.py --write   rewrite the block in every target file (the only writing mode)
  python3 sdd/tools/sdd_docs.py --check   exit 1 when a target is missing its markers or its block is stale

sdd/tools/status.py --check runs the same comparison, so a stale block fails CI. Standard library only; reads
SDD_ROOT like status.py. Facts are chosen to change only when the records change, never with the clock.
"""
import os, re, sys
from pathlib import Path

ROOT = Path(os.environ["SDD_ROOT"]).resolve() if os.environ.get("SDD_ROOT") else Path(__file__).resolve().parents[2]
TARGETS = ["README.md", "AGENTS.md", "app/README.md"]
BEGIN = "<!-- BEGIN GENERATED STATUS — written by sdd/tools/sdd_docs.py --write; status.py --check fails when stale -->"
END = "<!-- END GENERATED STATUS -->"


def _rows(name, prefix):
    p = ROOT / "sdd/records" / name
    if not p.exists(): return []
    out = []
    for line in p.read_text(encoding="utf-8").splitlines():
        if line.startswith(f"| {prefix}-"):
            cells = [c.strip() for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]
            out.append((cells[0], line))
    return out


def facts():
    decs, prg = _rows("decisions.md", "DEC"), _rows("progress.md", "PRG")
    const = None
    for i, line in decs:
        m = re.search(r"CONSTITUTION v(\d+\.\d+) — ADOPTED", line)
        if m: const = (m.group(1), i)
    gates = []
    for i, line in decs:
        m = re.search(r"gate:([12])\s+verdict:(\w+)\s+subject:([0-9a-f]{7,40})(?:\s+scope:([A-Za-z0-9,_-]+))?", line)
        if m: gates.append((i, m.group(1), m.group(2), m.group(3)[:8], m.group(4) or "")); continue
        m = re.search(r"GATE ([12]) — (APPROVED|ACCEPTED|REJECTED)", line)
        if m:
            sha = re.search(r"\b([0-9a-f]{40})\b", line)
            gates.append((i, m.group(1), m.group(2).lower(), sha.group(1)[:8] if sha else "?", ""))
    main = None
    for i, line in prg:
        for m in re.finditer(r"main-schema:([0-9]{4}[A-Za-z0-9_]*)", line): main = (m.group(1), i)
    migs = sorted(p.name for p in (ROOT / "app/supabase/migrations").glob("*.sql")) if (ROOT / "app/supabase/migrations").exists() else []
    wfs = sorted(p.name for p in (ROOT / ".github/workflows").glob("*.yml")) if (ROOT / ".github/workflows").exists() else []
    return const, gates, main, migs, wfs


def block():
    const, gates, main, migs, wfs = facts()
    g1 = [g for g in gates if g[1] == "1"]; g2 = [g for g in gates if g[1] == "2"]
    lines = [BEGIN,
             f"- Constitution: CONST-SDD-001 v{const[0]}, adopted {const[1]}." if const else "- Constitution: no adoption recorded.",
             "- Gate 1 verdicts: " + ("; ".join(f"{i} {v} `{s}`" + (f" (scope {sc.replace(',', ', ')})" if sc else "") for i, _, v, s, sc in g1) if g1 else "none") + ".",
             f"- Governing approved subject: `{g1[-1][3]}` ({g1[-1][0]}); approval state lives in these rows, never in file headers." if g1 else "- Governing approved subject: none.",
             "- Gate 2 verdicts: " + ("; ".join(f"{i} {v} `{s}`" for i, _, v, s, _ in g2) if g2 else "none yet — nothing is accepted; implementation is *reported complete* only (C-15)") + ".",
             f"- Implementation: `app/` with {len(migs)} migrations (latest `{migs[-1]}`)." if migs else "- Implementation: none.",
             f"- Main Supabase project schema: `{main[0]}` ({main[1]}); pushes only with Stephen's per-push authorization — see the standing register." if main else "- Main Supabase project schema: not recorded with a `main-schema:` token.",
             "- CI: " + (", ".join(f"`.github/workflows/{w}`" for w in wfs) if wfs else "none") + ".",
             "- Live view: `python3 sdd/tools/status.py`; what is in force: `sdd/records/standing.md`.",
             END]
    return "\n".join(lines)


def stale():
    """[(file, problem)] for targets whose block is missing or differs from block()."""
    want, out = block(), []
    for t in TARGETS:
        p = ROOT / t
        if not p.exists(): out.append((t, "file missing")); continue
        s = p.read_text(encoding="utf-8")
        if BEGIN not in s or END not in s: out.append((t, "generated-status markers missing")); continue
        cur = s[s.index(BEGIN): s.index(END) + len(END)]
        if cur != want: out.append((t, "generated status block is stale — run python3 sdd/tools/sdd_docs.py --write"))
    return out


if __name__ == "__main__":
    if "--write" in sys.argv:
        want = block()
        for t in TARGETS:
            p = ROOT / t; s = p.read_text(encoding="utf-8")
            if BEGIN in s and END in s:
                s = s[: s.index(BEGIN)] + want + s[s.index(END) + len(END):]
                p.write_text(s, encoding="utf-8"); print("updated", t)
            else: print("markers missing, not changed:", t)
    elif "--check" in sys.argv:
        bad = stale()
        for t, why in bad: print(f"{t}: {why}")
        sys.exit(1 if bad else 0)
    else: print(block())
