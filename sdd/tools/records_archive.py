#!/usr/bin/env python3
"""Records archive (DEC-155 (a), (d)): closed records move verbatim into an archive directory beside the progress log
(sdd/records/archive/), each file's SHA-256 recorded in its MANIFEST.md, so the live logs keep to what a session needs.

  python3 <tools>/records_archive.py progress --month YYYY-MM --actor "<actor cell>" [--dry-run]
      moves every progress row dated YYYY-MM to archive/progress-YYYY-MM.md and appends one carry row naming the file,
      its SHA-256 and the items open at the move (pending:/resolves: over the decision log, the earlier archives and
      the progress log, as status.py counts them). Refused unless the month is before the current month (Asia/Saigon
      clock, UTC+7 where the time-zone data is missing: LSN-017), its rows are the first rows of the table, the month's
      last session marker, if it has one, is a session:end, .sdd/session.lock (if present) is well formed and started
      after the month (the session running the move; one started in or before it is open across the month's end) and
      the archive file is new
  python3 <tools>/records_archive.py standing-changelog --month YYYY-MM [--dry-run]
      moves the standing register's "## Change log" section to archive/standing-changelog-YYYY-MM.md and leaves one
      pointer line under the heading
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository)

A refusal exits 2 and writes nothing. Otherwise the archive file is written, its MANIFEST.md row appended (the file
is created when absent) and the live file changed; then everything is re-read and verified: every manifest row's file
has the SHA-256 recorded for it, and the archived rows followed by the live ones (less the carry row) are the rows
there were before, in order. A failed verification and a run stopped between writes both exit 1. Before it exits, the
tool puts back the bytes that each file had before the run. It removes the files and the empty folders that the run
created. It names each path that it could not restore. When it cannot move a whole temporary file onto its path, it
keeps the temporary file (<file>.<random>.restore) and names it. A temporary file can hold a part of the old bytes or
none. When the tool cannot remove such a file, it keeps the file and names it. It never writes over or removes a file
that the run did not touch. An interrupt inside new_temp, or just after it returns, can leave an empty
<file>.<random>.restore that the tool does not name. A second interrupt while the tool checks a temporary file can
leave that file without its name in the message. A second interrupt at another point of the restore can stop the
restore.
--dry-run runs the same verification on the planned files in memory, prints the plan and writes nothing. An archived
file is never edited.
Paths come from sdd/sdd.toml through sdd_config.py (SDD_ROOT like the other tools). Standard library only, Python 3.10+.
"""
import argparse, datetime, hashlib, os, re, stat, sys, tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_config, records_grammar

cells = sdd_config.cells   # the shared table-row parser (REC-AUDIT-004 F-106)
TOKEN = records_grammar.OPEN_ITEM_TOKEN   # status.py's open-item tokens, one grammar
MARK = re.compile(r"\s*session:(start|end)(?![\w-])")   # status.py's mark(): a marker counts only opening the subject
SEPARATOR = re.compile(r"\|(?:\s*:?-+:?\s*\|)+\s*")
LOCK = re.compile(r"kind=(?:analyst|implementer|other) started=(\d{4}-\d\d-\d\d \d\d:\d\d) [+-]\d\d(?::?\d\d)? branch=\S+ what=.*")   # status.py's lock line
MANIFEST_HEAD = ("# Records archive manifest\n\nEach row is a file of this directory moved verbatim out of the records by "
                 "records_archive.py (DEC-155), with the SHA-256 of its bytes; an archived file is never edited.\n\n"
                 "| File | Rows | First | Last | SHA-256 | Moved |\n|---|---|---|---|---|---|\n")
TZ7 = datetime.timezone(datetime.timedelta(hours=7))


def clock():
    """Now on the records' clock: Asia/Saigon, or UTC+7 where the time-zone data is missing (LSN-017)."""
    try:
        from zoneinfo import ZoneInfo
        return datetime.datetime.now(ZoneInfo("Asia/Saigon"))
    except Exception:
        return datetime.datetime.now(TZ7)


def sha(text): return hashlib.sha256(text.encode("utf-8")).hexdigest()
def prg_rows(text): return [l for l in (text or "").split("\n") if l.startswith("| PRG-")]
def read(p, planned):
    """A file's text as planned (a dry run, or before the write), else as on disk; None when it does not exist."""
    return planned[p] if p in planned else p.read_bytes().decode("utf-8") if p.is_file() else None


def ledger(arch, planned):
    """(problems, rows): every manifest row's file must have the SHA-256 recorded for it; rows are the PRG rows of the
    progress archives, in manifest order."""
    problems, rows = [], []
    for c in [cells(l) for l in (read(arch / "MANIFEST.md", planned) or "").split("\n") if l.startswith("| ") and not l.startswith("| File ")]:
        text = read(arch / c[0], planned)
        if text is None: problems.append(f"{c[0]} is listed in MANIFEST.md but missing"); continue
        if len(c) != 6 or sha(text) != c[4]: problems.append(f"{c[0]} does not have the SHA-256 MANIFEST.md records for it")
        if re.fullmatch(r"progress-\d{4}-\d\d\.md", c[0]): rows += prg_rows(text)
    return problems, rows


def open_items(lines, now=None):
    """Ids a pending: opened and no later resolves: closed, replayed as status.py does (REC-AUDIT-005 tools-ci-1#3): in
    row-time order, stable so ties keep the given order (decisions first), an unreadable time at now (status.py's NOW);
    listed in first mention, given order. The time is the cell's leading 'YYYY-MM-DD HH:MM [+ZZ]' (no zone = +07)"""
    now = now or clock()
    def at(l):
        c = cells(l); m = re.match(r"\d{4}-\d\d-\d\d \d\d:\d\d(?: [+-]\d\d(?::?\d\d)?)?", c[1].strip()) if len(c) > 1 else None
        return (sdd_config.parse_time(m.group(0)) if m else None) or now
    state = {}
    for l in sorted(lines, key=at):
        for m in TOKEN.finditer(l): state[m.group(2)] = m.group(1) == "pending"
    return [k for k in dict.fromkeys(m.group(2) for l in lines for m in TOKEN.finditer(l)) if state[k]]


def common(root, arch, name, month, now, planned):
    """Refusals both commands share, and the rows of the progress archives already in the manifest."""
    problems, earlier = ledger(arch, planned)
    problems = [f"the archive does not verify before the move: {p}" for p in problems]
    lock = root / ".sdd/session.lock"   # every session writes one (AGENTS.md step 4): only one open across the month's end refuses
    if lock.exists():
        text = lock.read_text(encoding="utf-8", errors="replace").strip() if lock.is_file() else ""
        m = LOCK.fullmatch(text)
        try: started = m and datetime.datetime.strptime(m.group(1), "%Y-%m-%d %H:%M")
        except ValueError: started = None
        if not started: problems.append(f".sdd/session.lock is malformed ({text[:80]!r}): a session may be live; move records after it ends")
        elif m.group(1)[:7] <= month < f"{now:%Y-%m}":   # started in or before the month, and the month has ended
            problems.append(f".sdd/session.lock: a session started {m.group(1)}, in or before {month}, is live across the month's end; move {month} after it ends")
    if (arch / name).exists() or f"| {name} |" in (read(arch / "MANIFEST.md", planned) or ""):
        problems.append(f"{(arch / name).relative_to(root).as_posix()} already exists or is in MANIFEST.md: an archived file is never rewritten")
    return problems, earlier


def progress(root, cfg, month, actor, now, planned):
    """(problems, summary lines, check) for moving the progress rows of `month`; planned receives the new files."""
    prog = root / cfg["paths"]["progress"]; arch = prog.parent / "archive"; man = arch / "MANIFEST.md"
    name = f"progress-{month}.md"; dest = arch / name
    if not prog.is_file(): return [f"{cfg['paths']['progress']} does not exist"], [], None
    lines = read(prog, {}).split("\n")
    idx = [n for n, l in enumerate(lines) if l.startswith("| PRG-")]
    cs = {n: cells(lines[n]) for n in idx}
    def month_of(n):
        m = re.match(r"(\d{4}-\d\d)-\d\d\b", cs[n][1]) if len(cs[n]) > 1 else None; return m.group(1) if m else "?"
    moved = [n for n in idx if month_of(n) == month]
    problems, earlier = common(root, arch, name, month, now, planned)
    if month >= f"{now:%Y-%m}": problems.append(f"{month} is not before the current month {now:%Y-%m} (Asia/Saigon clock): only a closed month moves")
    if not actor.strip() or "\n" in actor or re.search(r"(?<!\\)\|", actor):
        problems.append("--actor must be one table cell: not empty, no unescaped | and no line break")
    if not moved: return problems + [f"no progress row is dated {month}"], [], None
    if moved != idx[:len(moved)]:
        bad = next(n for n in idx if n not in moved)
        problems.append(f"{cs[bad][0]} ({month_of(bad)}) comes before the {month} rows: they must be the first rows of the table (archive the months in order)")
    marks = [(cs[n][0], m.group(1)) for n in moved for m in [MARK.match(cs[n][2]) if len(cs[n]) > 2 else None] if m]
    # a month with no marker at all (a carry row alone, say) moves: status.py judges its sessions
    if marks and marks[-1][1] != "end": problems.append(f"the last session marker of {month} is {marks[-1][0]}'s session:start, not a session:end: the month ends with a session open")
    head = lines[idx[0] - 2:idx[0]]
    if len(head) != 2 or not head[0].startswith("|") or not SEPARATOR.fullmatch(head[1]):
        problems.append(f"the table's header and separator lines are not right above {cs[idx[0]][0]}")
    if problems: return problems, [], None

    rel = lambda p: p.relative_to(root).as_posix()
    rows, before = [lines[n] for n in moved], earlier + [lines[n] for n in idx]
    first, last = cs[moved[0]][0], cs[moved[-1]][0]
    archive = (f"# Progress archive {month}\n\nThese rows were moved verbatim from {rel(prog)} under DEC-155; the SHA-256 of "
               "this file is recorded in MANIFEST.md beside it.\n\n" + "\n".join(head + rows) + "\n")
    digest, stamp = sha(archive), f"{now.astimezone(TZ7):%Y-%m-%d %H:%M} +07"
    dec = root / cfg["paths"]["decisions"]
    opened = open_items([l for l in (read(dec, {}) or "").split("\n") if l.startswith("| DEC-")] + before, now)
    nxt = max(int(m.group(1)) for l in before for m in [re.match(r"\| PRG-(\d+) ", l)] if m) + 1
    carry = (f"| PRG-{nxt:03d} | {stamp} | archive: {first} to {last} moved verbatim to {rel(dest)} (SHA-256 {digest}, DEC-155) "
             f"| reported complete | {actor.strip()} | open: {', '.join(opened) or 'none'} |")
    gone = set(moved); keep = "\n".join(l for n, l in enumerate(lines) if n not in gone)
    entry = f"| {name} | {len(rows)} | {first} | {last} | {digest} | {stamp} |"
    mtext = read(man, planned) or MANIFEST_HEAD
    planned.update({dest: archive, man: mtext + ("" if mtext.endswith("\n") else "\n") + entry + "\n",
                    prog: keep + ("" if keep.endswith("\n") else "\n") + carry + "\n"})

    def check(planned):
        problems, archived = ledger(arch, planned)
        live = prg_rows(read(prog, planned))
        if archived + live[:-1] != before: problems.append("the archived rows and the live rows are not the rows there were before, in order")
        if live[-1:] != [carry]: problems.append(f"the carry row is not the last row of {rel(prog)}")
        return problems
    return [], [f"progress: {first} to {last} ({len(rows)} rows of {month}) -> {rel(dest)}", f"  SHA-256 {digest}",
                f"  MANIFEST.md row: {entry}", f"  carry row: {carry}"], check


def standing(root, cfg, month, now, planned):
    """(problems, summary lines, check) for moving the standing register's change log."""
    st = root / cfg["paths"]["standing"]; arch = (root / cfg["paths"]["progress"]).parent / "archive"; man = arch / "MANIFEST.md"
    name = f"standing-changelog-{month}.md"; dest = arch / name
    problems, _ = common(root, arch, name, month, now, planned)
    if month > f"{now:%Y-%m}": problems.append(f"{month} is after the current month {now:%Y-%m} (Asia/Saigon clock)")
    lines = (read(st, {}) or "").split("\n")
    at = next((n for n, l in enumerate(lines) if re.match(r"## Change log\b", l)), None)
    if at is None: return problems + [f"{cfg['paths']['standing']} has no '## Change log' section"], [], None
    end = next((n for n in range(at + 1, len(lines)) if re.match(r"#{1,2} ", lines[n])), len(lines))
    body = lines[at + 1:end]
    while body and not body[0].strip(): body.pop(0)
    while body and not body[-1].strip(): body.pop()
    table = [l for l in body if l.startswith("|")]
    if len(table) < 2 or not SEPARATOR.fullmatch(table[1]): problems.append("the change log section holds no table (archived already?)")
    if problems: return problems, [], None

    rel = lambda p: p.relative_to(root).as_posix()
    archive = (f"# Standing register change log, archived {month}\n\nThis is the change log of {rel(st)}, moved verbatim under "
               "DEC-155; the SHA-256 of this file is recorded in MANIFEST.md beside it.\n\n" + "\n".join(body) + "\n")
    digest, stamp = sha(archive), f"{now.astimezone(TZ7):%Y-%m-%d %H:%M} +07"
    live = "\n".join(lines[:at + 1] + ["", f"Archived to {rel(dest)} (DEC-155); later changes are in git history.", ""] + lines[end:])
    entry = f"| {name} | {len(table) - 2} | - | - | {digest} | {stamp} |"
    mtext = read(man, planned) or MANIFEST_HEAD
    planned.update({dest: archive, man: mtext + ("" if mtext.endswith("\n") else "\n") + entry + "\n", st: live})

    def check(planned):
        problems, _ = ledger(arch, planned)
        if (read(dest, planned) or "").split("\n")[4:-1] != body: problems.append(f"{rel(dest)} does not hold the change log as it was")
        if read(st, planned) != live: problems.append(f"{rel(st)} is not the register with the pointer line in place of its change log")
        return problems
    return [], [f"standing-changelog: '## Change log' of {rel(st)} ({len(table) - 2} rows) -> {rel(dest)}", f"  SHA-256 {digest}",
                f"  MANIFEST.md row: {entry}"], check


def new_temp(path):
    """Make a new empty file beside path and return its path. mkstemp gives a name that no other file has. Thus the
    restore never writes over or removes a file that the run did not touch (review round 3 L-2). If a step after
    mkstemp fails, new_temp removes the file (review round 5 L-1)."""
    fd, name = tempfile.mkstemp(dir=path.parent, prefix=path.name + ".", suffix=".restore")
    try:
        os.close(fd)
        return path.parent / os.path.basename(name)   # path.parent keeps a relative root relative (review round 4 F-6)
    except BaseException:
        os.unlink(name)
        raise


def main(argv=None, root=None, now=None):
    ap = argparse.ArgumentParser(prog=f"python3 {sdd_config.TOOLS_REL}/records_archive.py",
                                 description="Move closed records verbatim into the records archive with their SHA-256 (DEC-155).")
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("progress", help="move the progress rows of a closed month")
    p.add_argument("--month", required=True); p.add_argument("--actor", required=True, help="the carry row's reporter cell")
    s = sub.add_parser("standing-changelog", help="move the standing register's change log")
    s.add_argument("--month", required=True)
    for x in (p, s): x.add_argument("--dry-run", action="store_true", help="print the plan, write nothing")
    a = ap.parse_args(argv)
    root = Path(root) if root else sdd_config.ROOT
    cfg, now, planned = sdd_config.load(root / "sdd/sdd.toml")[0], now or clock(), {}
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", a.month): problems, summary, check = [f"--month {a.month!r} is not YYYY-MM"], [], None
    elif a.cmd == "progress": problems, summary, check = progress(root, cfg, a.month, a.actor, now, planned)
    else: problems, summary, check = standing(root, cfg, a.month, now, planned)
    problems = problems or [f"the planned move does not verify: {x}" for x in check(planned)]
    for x in problems: print("refused:", x, file=sys.stderr)
    if problems: return 2
    print("\n".join(summary))
    if a.dry_run: print("dry run: the plan verifies in memory; nothing written"); return 0
    rel = lambda p: p.relative_to(root).as_posix()
    original, touched = {p: p.read_bytes() for p in planned if p.exists()}, []
    # The run records each mode before it writes. mkstemp makes a file with mode 0600. Thus the restore sets the old mode.
    # It sets the mode after the write, because a read-only mode stops the write. (review round 4 F-1, review round 5 M-1)
    modes = {p: stat.S_IMODE(p.stat().st_mode) for p in original}
    # the folders this run creates, so that a restore removes them again when they are empty (sm-mediums-c-review-lows 5)
    created = sorted({d for p in planned for d in [p.parent, *p.parent.parents] if not d.exists()}, key=lambda d: len(d.parts), reverse=True)

    def restore(cause):
        # REC-AUDIT-005 tools-ci-2#1, review round 1 #2: put back the bytes from before this run, not git's HEAD. Git's HEAD
        # would drop uncommitted work, such as the manifest row of an earlier move. Remove the files and folders that the run
        # created. The restore writes the old bytes of each file beside its path and then moves them onto the path. Thus a
        # stopped restore never leaves a file cut short. An interrupt during one path does not stop the other paths.
        # (sm-mediums-c-review-lows 1, 2)
        print(cause, file=sys.stderr)
        lost = []
        for p in touched:
            tmp = None
            try:
                if p in original: tmp = new_temp(p); tmp.write_bytes(original[p]); os.chmod(tmp, modes[p]); os.replace(tmp, p)
                else: p.unlink(missing_ok=True)
            except BaseException as x:
                # A whole temporary file holds the only copy of the old bytes. It stays, and the line names it. A part of a
                # temporary file is removed. If the removal fails, the line keeps the name of the file. The bytes decide, not
                # the step. Thus an interrupt at any point of the write or the move gives the same result. A second interrupt
                # during this check does not stop the other paths. Until the check ends, the line says what the temporary
                # file can hold.
                # (review round 2 F-5, review round 3 L-2, review round 4 F-3, review round 5 L-2, review round 6 finding 1)
                kept = ""
                try:
                    if tmp is not None and tmp.exists():
                        kept = f"; the old bytes may be in {rel(tmp)}"
                        if tmp.read_bytes() == original[p]: kept = f"; the old bytes are in {rel(tmp)}"
                        else: kept = f"; {rel(tmp)} holds a part of the old bytes or none"; tmp.unlink(); kept = ""
                except BaseException: pass
                lost.append(f"{rel(p)} ({type(x).__name__}: {x}{kept})")
        for d in created:
            try: d.rmdir()
            except OSError: pass   # not empty or not there: leave it
        if not lost: print("the files are as they were before this run", file=sys.stderr)
        else: print("could not restore, check by hand: " + "; ".join(lost) + "; the other files are as they were before this run", file=sys.stderr)
        return 1

    try:
        for path, text in planned.items():   # archive file, then MANIFEST.md, then the live file
            touched.append(path)   # before the write: a write that raises can leave the file cut short
            path.parent.mkdir(parents=True, exist_ok=True); path.write_bytes(text.encode("utf-8"))
    except BaseException as e:
        return restore(f"FAIL — stopped while writing {rel(touched[-1])} ({type(e).__name__}: {e})")
    failed = check({})
    if failed:   # the written files do not verify: put back the files from before this run (sm-mediums-c-review-lows 3)
        return restore("\n".join(f"FAIL — {x}" for x in failed))
    print(f"written and verified (re-read; manifest digests match): {', '.join(p.relative_to(root).as_posix() for p in planned)}")
    return 0


if __name__ == "__main__":
    sdd_config.show_each_letter()
    sys.exit(main())
