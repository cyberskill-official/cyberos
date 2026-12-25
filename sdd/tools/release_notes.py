#!/usr/bin/env python3
r"""Release notes generated from the records (T-QUAL01-05; REC-AUDIT-002 13.5; C-33 bug-fix notes, AC-30 releases).

  python3 sdd/tools/release_notes.py <from>..<to>              a commit range (git revisions; <from> excluded)
  python3 sdd/tools/release_notes.py --gates DEC-061 DEC-075   between the subject commits of two gate verdict rows
  options: --tag-message <file>   the release tag's annotated message: its first line, which must begin "Operator
                            action:", is the note's first line (T-VER01-03; spec §22 REQ-VER-02)
           --ledger <rev>   read task bindings from the ledger at <rev> (default: the working tree, the most complete
                            record — bindings are often appended after the commits they bind)
           --tested-set     add the tested set: the kit version the release contains and the shell release it was
                            tested with, both read at <to> (T-MOD01-07; the SDD release's notes always carry it)
           --out <file>     write the note to a file instead of stdout
           --json           print the facts as JSON instead of the note (used by the fixture tests)

The note states facts from the logs and git only; it adds no text of its own, except a release's first line, the
operator-action line, which the tag holder writes in the tag's message (DEC-112, DEC-242):
  - tasks: every task bound to a commit in the range (`commit:<sha> for:<ID>` rows of progress.md), with its title
    as written in tasks.md, the binding row and the completion row; a task that a commit subject in the range names,
    or whose completion row was added in the range, but that no row binds to a commit in the range is listed as
    UNBOUND — never omitted;
  - decisions: DEC rows added to decisions.md in the range, by id and time only, never their title or other text
    (DEC-246: every release ships the note, and a decision row may name a person, an address or an internal choice);
  - migrations: files added under the migrations directory in the range, with SHA-256 at <to>;
  - open items closed: `resolves:<id>` tokens in rows added to either log in the range;
  - schema digest: SHA-256 of the committed schema snapshot at <to>, when one exists (plan §3.1);
  - the tested set, when asked for (T-MOD01-07; spec AC-MOD-06, SDD release part; plan §6 row MOD-06): the kit version
    the release contains, from sdd/tools/kit-version at <to> (the file sdd_release.py's kit.json is made from), and the
    shells' release it was tested with, the newest apps-vYEAR.MONTH.BUILD tag (a shell release, never a candidate; spec
    REQ-VER-04, release_names.py) on a commit that <to> contains; "none" when no such tag exists. Both are read from
    where they are already recorded; nothing new is stored.
Read-only; standard library only (Python 3.10+). Paths come from sdd/sdd.toml through sdd_config.py (SDD_ROOT).
"""
import argparse, hashlib, json, re, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_config, records_grammar
import release_names

ROOT = sdd_config.ROOT
CFG = sdd_config.CONFIG
DECISIONS, PROGRESS, TASKS = CFG["paths"]["decisions"], CFG["paths"]["progress"], CFG["paths"]["tasks"]
MIGRATIONS = CFG["implementation"]["migrations"].strip("/")
SNAPSHOT = CFG["implementation"]["schema_snapshot"].strip("/")   # "" = no schema dump to compare (sdd.toml)
KIT_VERSION = "sdd/tools/kit-version"   # the kit version a release contains (sdd_release.py writes kit.json from it)
TASK_ID = r"(?:T-[A-Z]+\d*-\d+[a-z]?|RW-[A-Z]+-\d+)"
TITLE_WIDTH = 160
DEC_ID = re.compile(r"DEC-\d+")
ROW_ID = re.compile(r"(?:DEC|PRG)-\d+")

STAMP = re.compile(r"\d{4}-\d\d-\d\d(?: \d\d:\d\d(?: [+-]\d\d(?::?\d\d)?)?)?")


def shown_id(rid, form=None):
    """A row id as a note or its JSON facts may print it: an id of the form (DEC-nnn or PRG-nnn by default), else a
    placeholder that names the form. Thus a malformed id cell (one that carries a name or an address) never reaches a note
    (DEC-246; pr496-review-lows L-1). The decisions list and its JSON pass DEC_ID, so both print the same answer."""
    form = form or ROW_ID
    return rid if form.fullmatch(rid) else ("(an id that is not DEC-nnn)" if form is DEC_ID else "(an id that is not DEC-nnn or PRG-nnn)")


def git(*args, check=True, raw=False):
    """stdout of a git command: a text whose line ends git wrote, or its bytes when `raw` is true."""
    r = sdd_config.run_git(ROOT, *args)
    if check and r.returncode != 0:
        raise SystemExit(f"git {' '.join(args)} failed: {sdd_config.git_text(r.stderr, 'replace').strip()}")
    if r.returncode != 0: return None
    return r.stdout if raw else sdd_config.git_text(r.stdout, "replace")   # "replace": the note is printed


def resolve(rev):
    out = git("rev-parse", "--verify", "--quiet", f"{rev}^{{commit}}", check=False)
    return out.strip() if out else None


def read_at(rev, path):
    """File text at a revision; None = the working tree; '' when the file does not exist there."""
    if rev is None:
        p = ROOT / path
        return sdd_config.git_text(p.read_bytes()) if p.exists() else ""
    out = git("show", f"{rev}:{path}", check=False)
    return out if out is not None else ""


def progress_at(rev):
    """progress.md at a revision with the rows records_archive.py moved before it, in MANIFEST.md order (DEC-155 (a));
    a revision without the archive (older ones) reads progress.md alone."""
    arch = Path(PROGRESS).parent / "archive"
    names = [sdd_config.cells(l)[0] for l in sdd_config.git_lines(read_at(rev, (arch / "MANIFEST.md").as_posix())) if l.startswith("| ") and not l.startswith("| File ")]
    return "\n".join([read_at(rev, (arch / n).as_posix()) for n in names if re.fullmatch(r"progress-\d{4}-\d\d\.md", n)] + [read_at(rev, PROGRESS)])


def table_rows(text, prefix):
    """{id: cells} for Markdown table rows starting '| <prefix>-' (cells split on unescaped pipes), in file order."""
    out = {}
    for line in sdd_config.git_lines(text):
        if line.startswith(f"| {prefix}-"):
            cells = sdd_config.cells(line)   # surplus cells of a DEC or PRG row joined into the last (F-106)
            out.setdefault(cells[0], (cells, line))
    return out


def clip(text, width=TITLE_WIDTH):
    text = re.sub(r"\s+", " ", text.replace("\\|", "|")).strip()
    return text if len(text) <= width else text[: width - 1].rstrip() + "…"


def task_titles(text):
    """{task id: task cell} from the tables of tasks.md (first cell is the id, second the task as written)."""
    out = {}
    for line in sdd_config.git_lines(text):
        m = re.match(r"\|\s*(" + TASK_ID + r")\s*\|", line)
        if m:
            cells = sdd_config.cells(line)
            out.setdefault(m.group(1), cells[1] if len(cells) > 1 else "")
    return out


def tested_set(rev):
    """The tested set at commit `rev` (T-MOD01-07): {"kit": the version in sdd/tools/kit-version, or None when the file is
    not there or empty, "shells": the newest apps-vYEAR.MONTH.BUILD release tag on a commit that `rev` contains, or None}.
    A candidate tag, an old-form tag and a tag on a commit `rev` does not contain are not a shell release it was tested
    with."""
    kit = read_at(rev, KIT_VERSION).strip() or None
    prefix = release_names.PREFIX["apps"]
    shells = []
    for tag in sdd_config.git_lines(git("tag", "-l", prefix + "*", "--merged", rev, check=False)):
        p = release_names.parse(tag.strip()[len(prefix):])
        if p and p[3] is None: shells.append((p[:3], tag.strip()))
    return {"kit": kit, "shells": max(shells)[1] if shells else None}


def build(start, end, ledger_rev=None, label=None, operator=None, tested=False):
    """The note for start..end and its facts. `operator` (a release's operator-action line, release_names.operator_line)
    is the note's first line when given; `tested` adds the tested set read at `end` (tested_set)."""
    a, b = resolve(start), resolve(end)
    if not a: raise SystemExit(f"unknown revision: {start}")
    if not b: raise SystemExit(f"unknown revision: {end}")
    commits = [l.split(" ", 1) for l in sdd_config.git_lines(git("log", "--format=%H %s", f"{a}..{b}")) if l]
    in_range = {sha: subj for sha, subj in commits}

    # ledgers: rows added in the range (end minus start) and the binding ledger (working tree or --ledger)
    prg_a, prg_b = table_rows(progress_at(a), "PRG"), table_rows(progress_at(b), "PRG")
    dec_a, dec_b = table_rows(read_at(a, DECISIONS), "DEC"), table_rows(read_at(b, DECISIONS), "DEC")
    added_prg = [i for i in prg_b if i not in prg_a]
    added_dec = [i for i in dec_b if i not in dec_a]
    ledger = table_rows(progress_at(ledger_rev), "PRG")
    titles = task_titles(read_at(ledger_rev, TASKS))

    # bindings: commit:<sha> for:<ids> in the binding ledger, kept when <sha> is a commit in the range
    full = {}
    bound = {}   # task id -> [(sha, binding row)]
    for rid, (cells, line) in ledger.items():
        # `commit:A commit:B for:T-1 commit:C for:T-2` binds A and B to T-1 and C to T-2: a for: takes the commits
        # named since the previous for:
        pending, last = [], []
        for m in re.finditer(r"commit:([0-9a-f]{7,40})\b|for:(" + TASK_ID + r"(?:," + TASK_ID + r")*)", line):
            if m.group(1):
                pending.append(m.group(1)); continue
            shas, pending = (pending or last), []
            last = shas
            for tid in m.group(2).split(","):
                for s in shas:
                    if s not in full: full[s] = resolve(s)
                    if full[s] in in_range and (full[s], rid) not in bound.setdefault(tid, []):
                        bound[tid].append((full[s], rid))
    bound = {t: v for t, v in bound.items() if v}
    completion = {}
    for rid, (cells, line) in ledger.items():
        m = re.search(r"task:(" + TASK_ID + r")(?![\w-])", cells[2] if len(cells) > 2 else "")
        if m and len(cells) > 3 and cells[3].startswith("reported complete"):
            completion[m.group(1)] = rid   # latest row wins (file order)

    named = {}   # tasks a commit subject in the range names
    for sha, subj in commits:
        for tid in re.findall(r"\b" + TASK_ID + r"\b", subj):
            named.setdefault(tid, []).append(sha)
    completed_in_range = {}
    for rid in added_prg:
        cells, _ = prg_b[rid]
        m = re.search(r"task:(" + TASK_ID + r")(?![\w-])", cells[2] if len(cells) > 2 else "")
        if m and len(cells) > 3 and cells[3].startswith("reported complete"):
            completed_in_range[m.group(1)] = rid
    unbound = sorted((set(named) | set(completed_in_range)) - set(bound), key=sort_key)

    closed = []
    for rid in added_dec:
        closed += [(m.group(2), rid) for m in records_grammar.OPEN_ITEM_TOKEN.finditer(dec_b[rid][1]) if m.group(1) == "resolves"]
    for rid in added_prg:
        closed += [(m.group(2), rid) for m in records_grammar.OPEN_ITEM_TOKEN.finditer(prg_b[rid][1]) if m.group(1) == "resolves"]

    migs = []
    if MIGRATIONS:
        for path in sorted(p for p in git("diff", "--no-renames", "--diff-filter=A", "--name-only", "-z", a, b, "--", MIGRATIONS).split("\0") if p.endswith(".sql")):
            migs.append((path, hashlib.sha256(git("cat-file", "blob", f"{b}:{path}", raw=True)).hexdigest()))
    snap = read_at(b, SNAPSHOT) if SNAPSHOT else ""

    o = [release_names.operator_line(operator), ""] if operator is not None else []
    o.append(f"# Release note — {label or f'{start}..{end}'}")
    o.append("")
    o.append(f"Generated by `sdd/tools/release_notes.py` from the records and git; facts only. Range `{a[:12]}..{b[:12]}` "
             f"({len(commits)} commits); bindings read from the ledger at {ledger_rev or 'the working tree'}.")
    if snap: o.append(f"Schema snapshot at `{b[:12]}`: sha256 `{hashlib.sha256(snap.encode('utf-8')).hexdigest()}`.")
    o.append("")
    ts = tested_set(b) if tested else None
    if ts is not None:
        o.append("## Tested set")
        o.append("")
        o.append(f"- Kit it contains: `sdd-kit {ts['kit']}` ({KIT_VERSION} at `{b[:12]}`)." if ts["kit"] else
                 f"- Kit it contains: none ({KIT_VERSION} is not at `{b[:12]}`).")
        o.append(f"- Shells it was tested with: `{ts['shells']}`, the newest shell release tag on a commit `{b[:12]}` contains." if ts["shells"] else
                 f"- Shells it was tested with: none (no shell release tag apps-vYEAR.MONTH.BUILD on a commit `{b[:12]}` contains).")
        o.append("")
    o.append(f"## Tasks bound to commits in the range ({len(bound)})")
    o.append("")
    if bound:
        o.append("| Task | Title (tasks.md) | Commits | Binding row | Completion row |")
        o.append("|---|---|---|---|---|")
        for tid in sorted(bound, key=sort_key):
            o.append(f"| {tid} | {cell(clip(titles.get(tid, '(not in tasks.md)')))} | "
                     f"{', '.join(f'`{s[:8]}` {cell(clip(in_range[s], 70))}' for s, _ in bound[tid])} | "
                     f"{', '.join(sorted({r for _, r in bound[tid]}, key=sort_key))} | {completion.get(tid, '—')} |")
    else:
        o.append("None.")
    o.append("")
    o.append(f"## UNBOUND — tasks named or reported complete in the range with no binding to a commit in it ({len(unbound)})")
    o.append("")
    if unbound:
        o.append("| Task | Title (tasks.md) | Named by commits | Completion row added in range |")
        o.append("|---|---|---|---|")
        for tid in unbound:
            o.append(f"| {tid} | {cell(clip(titles.get(tid, '(not in tasks.md)')))} | "
                     f"{', '.join(f'`{s[:8]}`' for s in named.get(tid, [])) or '—'} | {completed_in_range.get(tid, '—')} |")
    else:
        o.append("None.")
    o.append("")
    o.append(f"## Decisions recorded in the range ({len(added_dec)})")
    o.append("")
    for rid in added_dec:   # id and time only (DEC-246): the time cell's leading timestamp, never the text after it
        t = STAMP.match(dec_b[rid][0][1].strip() if len(dec_b[rid][0]) > 1 else "")
        o.append(f"- {shown_id(rid, DEC_ID)} ({t.group(0) if t else '—'})")
    if not added_dec: o.append("None.")
    o.append("")
    o.append(f"## Migrations added in the range ({len(migs)})")
    o.append("")
    for path, digest in migs: o.append(f"- `{path}` sha256 `{digest}`")
    if not migs: o.append("None.")
    o.append("")
    o.append(f"## Open items closed in the range ({len(closed)})")
    o.append("")
    for k, rid in closed: o.append(f"- `{k}` — {shown_id(rid)}")
    if not closed: o.append("None.")
    return "\n".join(o) + "\n", {"bound": bound, "unbound": unbound, "decisions": added_dec, "migrations": migs, "closed": closed,
                                **({"tested": ts} if ts is not None else {})}


def cell(t): return t.replace("|", "\\|")


def sort_key(i):
    m = re.match(r"(.*?)(\d+)([a-z]?)$", i)
    return (m.group(1), int(m.group(2)), m.group(3)) if m else (i, 0, "")


def gate_subject(dec_id):
    rows = table_rows(read_at(None, DECISIONS), "DEC")
    if dec_id not in rows: raise SystemExit(f"{dec_id} is not in {DECISIONS}")
    m = records_grammar.GATE_VERDICT.search(rows[dec_id][1])
    if not m: raise SystemExit(f"{dec_id} carries no `gate:N verdict:… subject:<commit>` tokens")
    return m.group(3)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("range", nargs="?", help="<from>..<to>")
    ap.add_argument("--gates", nargs=2, metavar=("DEC_FROM", "DEC_TO"))
    ap.add_argument("--ledger", default=None)
    ap.add_argument("--tag-message", help="the release tag's annotated message; its operator-action line comes first")
    ap.add_argument("--tested-set", action="store_true", help="add the kit version and the shell release, read at <to>")
    ap.add_argument("--out")
    ap.add_argument("--json", action="store_true", help="print the facts as JSON (tests)")
    args = ap.parse_args(argv)
    if args.gates:
        start, end = gate_subject(args.gates[0]), gate_subject(args.gates[1])
        label = f"{args.gates[0]} → {args.gates[1]}"
    elif args.range and ".." in args.range:
        start, end = args.range.split("..", 1); end = end or "HEAD"; label = None
    else:
        ap.error("give <from>..<to> or --gates DEC_FROM DEC_TO")
    operator = None
    if args.tag_message:
        try: operator = release_names.operator_line(Path(args.tag_message).read_text(encoding="utf-8"))
        except (OSError, ValueError) as e: raise SystemExit(f"--tag-message: {e}") from None
    text, facts = build(start, end, args.ledger, label, operator, args.tested_set)
    if args.json:
        json.dump({"bound": {t: [s for s, _ in v] for t, v in facts["bound"].items()}, "unbound": facts["unbound"],
                   "decisions": [shown_id(r, DEC_ID) for r in facts["decisions"]], "migrations": [p for p, _ in facts["migrations"]],
                   "closed": [k for k, _ in facts["closed"]], **({"tested": facts["tested"]} if "tested" in facts else {})}, sys.stdout, indent=1, sort_keys=True); return
    if args.out: Path(args.out).write_text(text, encoding="utf-8"); print(f"wrote {args.out}")
    else: sys.stdout.write(text)


if __name__ == "__main__":
    sdd_config.show_each_letter()
    main()
