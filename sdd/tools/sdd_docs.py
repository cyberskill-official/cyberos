#!/usr/bin/env python3
"""Generated status blocks for the entry documents (PLAN-RW-001, RW-ENF-06; REC-AUDIT-002 F-10).

The facts an arriving person or agent most often gets wrong — which constitution governs, which Gate verdicts exist,
how far the implementation and the main database are — are derived from the records and written between markers in
README.md, AGENTS.md and app/README.md. Hand-written prose around the markers stays hand-written.

  python3 <tools>/sdd_docs.py           print the block
  python3 <tools>/sdd_docs.py --write   rewrite the block in every target file (the only writing mode)
  python3 <tools>/sdd_docs.py --check   exit 1 when a target is missing its markers or its block is stale
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository; the block
  names the path of the copy that writes it)

<tools>/status.py --check runs the same comparison, so a stale block fails CI. Standard library only; reads
SDD_ROOT like status.py. Facts are chosen to change only when the records change, never with the clock.
Targets, record paths, the constitution id, the implementation/migrations directories and the database line come
from sdd/sdd.toml (sdd_config.py; project values have no defaults, a missing one fails --check).
"""
import re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_config, records_archive, records_grammar

ROOT = sdd_config.ROOT
CFG = sdd_config.CONFIG
TARGETS = CFG["docs"]["targets"]
TOOLS = sdd_config.TOOLS_REL   # .sdd/kit/sdd/tools in an installed project, sdd/tools in the kit's own repository
BEGIN = f"<!-- BEGIN GENERATED STATUS — written by {TOOLS}/sdd_docs.py --write; status.py --check fails when stale -->"
END = "<!-- END GENERATED STATUS -->"


def show_each_letter():
    """Print a letter that the character set of the terminal does not have as an escape. Without this, the print stops
    with a UnicodeEncodeError. The one helper of the tools that a person runs: call it before the first print."""
    for s in (sys.stdout, sys.stderr):
        if hasattr(s, "reconfigure"): s.reconfigure(errors="backslashreplace")


def _rows(key, prefix):
    p = ROOT / CFG["paths"][key]
    # DEC-155 (a): the progress rows records_archive.py moved precede progress.md's, in MANIFEST.md order (as status.py)
    lines = records_archive.ledger(p.parent / "archive", {})[1] if key == "progress" else []
    if p.is_file(): lines += p.read_text(encoding="utf-8").splitlines()
    return [(sdd_config.cells(l)[0], l) for l in lines if l.startswith(f"| {prefix}-")]


def facts():
    decs, prg = _rows("decisions", "DEC"), _rows("progress", "PRG")
    const = None
    for i, line in decs:
        m = records_grammar.CONSTITUTION_ADOPTED.search(line)   # em dash or hyphen (CO-01, DEC-148)
        if m: const = (m.group(1), i)
    gates = []
    for i, line in decs:
        m = records_grammar.GATE_VERDICT.search(line)   # one pattern with status.py
        if m: gates.append((i, m.group(1), m.group(2), m.group(3)[:8], m.group(4) or "")); continue
        m = records_grammar.GATE_VERDICT_OLD.search(line)   # one pattern with status.py
        if m:
            sha = re.search(r"\b([0-9a-f]{40})\b", line)
            gates.append((i, m.group(1), m.group(2).lower(), sha.group(1)[:8] if sha else "?", ""))
    main = None
    for i, line in prg:
        for m in records_grammar.MAIN_SCHEMA.finditer(line): main = (m.group(1), i)
    mig = CFG["implementation"]["migrations"].strip("/")
    migs = sorted(p.name for p in (ROOT / mig).glob("*.sql")) if mig and (ROOT / mig).exists() else []
    wfs = sorted(p.name for p in (ROOT / ".github/workflows").glob("*.yml")) if (ROOT / ".github/workflows").exists() else []
    return const, gates, main, migs, wfs


def block():
    const, gates, main, migs, wfs = facts()
    g1 = [g for g in gates if g[1] == "1"]; g2 = [g for g in gates if g[1] == "2"]
    ok = [g for g in g1 if g[2] in records_grammar.GATE1_APPROVED and g[3] != "?"]   # status.py's governing rule (REC-AUDIT-005 tools-ci-1#9, class 5)
    d = CFG["docs"]; impl = CFG["implementation"]["dir"].strip("/")
    lines = [BEGIN,
             f"- Constitution: {d['constitution_id']} v{const[0]}, adopted {const[1]}." if const else "- Constitution: no adoption recorded.",
             "- Gate 1 verdicts: " + ("; ".join(f"{i} {v} `{s}`" + (f" (scope {sc.replace(',', ', ')})" if sc else "") for i, _, v, s, sc in g1) if g1 else "none") + ".",
             f"- Governing approved subject: `{ok[-1][3]}` ({ok[-1][0]}); approval state lives in these rows, never in file headers." if ok else "- Governing approved subject: none.",
             "- Gate 2 verdicts: " + ("; ".join(f"{i} {v} `{s}`" for i, _, v, s, _ in g2) if g2 else "none yet — nothing is accepted; implementation is *reported complete* only") + ".",   # C-15
             f"- Implementation: {'the whole repository' if impl == '.' else f'`{impl}/`'} with {len(migs)} migrations (latest `{migs[-1]}`)." if migs
             else f"- Implementation: {'the whole repository' if impl == '.' else f'`{impl}/`'}." if impl else "- Implementation: none.",
             None if not d["database_label"] else
             f"- {d['database_label']}: `{main[0]}` ({main[1]})" + (f"; {d['database_note']}." if d["database_note"] else ".") if main
             else f"- {d['database_label']}: not recorded with a `main-schema:` token.",
             "- CI: " + (", ".join(f"`.github/workflows/{w}`" for w in wfs) if wfs else "none") + ".",
             f"- Live view: `python3 {TOOLS}/status.py`; what is in force: `{CFG['paths']['standing']}`.",
             END]
    return "\n".join(l for l in lines if l is not None)


def stale():
    """[(file, problem)] for targets whose block is missing or differs from block()."""
    want, out = block(), []
    for t in TARGETS:
        p = ROOT / t
        if not p.is_file(): out.append((t, "file missing")); continue
        s = p.read_text(encoding="utf-8")
        if BEGIN not in s or END not in s: out.append((t, "generated-status markers missing")); continue
        cur = s[s.index(BEGIN): s.index(END) + len(END)]
        if cur != want: out.append((t, f"generated status block is stale — run python3 {TOOLS}/sdd_docs.py --write"))
    return out


if __name__ == "__main__":
    show_each_letter()
    if "--write" in sys.argv:
        want = block()
        for t in TARGETS:
            p = ROOT / t
            if not p.is_file(): print("file missing, not created:", t); continue
            s = p.read_text(encoding="utf-8")
            if BEGIN in s and END in s:
                s = s[: s.index(BEGIN)] + want + s[s.index(END) + len(END):]
                p.write_text(s, encoding="utf-8"); print("updated", t)
            else: print("markers missing, not changed:", t)
    elif "--check" in sys.argv:
        bad = [("sdd/sdd.toml", p) for p in sdd_config.PROBLEMS] + stale()
        for t, why in bad: print(f"{t}: {why}")
        sys.exit(1 if bad else 0)
    else: print(block())
