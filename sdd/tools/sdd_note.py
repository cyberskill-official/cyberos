#!/usr/bin/env python3
"""Module-improvement notes in a repository (T-NOTE01-02; spec REQ-NOTE-01 to -04, plan section 26, AC-NOTE-01).

  python3 <tools>/sdd_note.py write --place PLACE --problem TEXT --proposal TEXT --evidence TEXT
                                    [--module ID] [--version V] [--by NAME] [--root DIR]
      write the note as sdd/records/notes/<module>-<n>.md (n: the next free number for that module) and print its path
  python3 <tools>/sdd_note.py send NOTE [NOTE ...] [--export FILE] [--root DIR]
      show the preview of the notes (one note, or one batch of one module): the exact text that is sent. The preview
      runs the secret scan (gitleaks at the version the kit pins, with the gate's rules file that the release ships)
      and the project-content rule over that text. When either flags a line, the send is refused and nothing is written. When nothing is
      flagged, it prints the address of a prefilled issue on the module's origin repository, or with --export it
      writes that text to FILE
  <tools> is .sdd/kit/sdd/tools in a project that installs the kit, and sdd/tools in the kit's own repository.

A note stays in the repository where it was written. Only a person sends it: this tool makes no request to the
origin or to any other host. The person opens the address in their own browser, under the identity they choose,
or sends the export file. A note is not a finding: it changes no state and no gate.

The project-content rule compares lines in one form: white space is one space, and the ends and the marks of a list, a
quote or a heading at the start are removed. The application compares in the same form (app/src/domain/noteText.ts);
app/tests/support/note_line_cases.json holds the cases that both sides are tested with. A line of the sent text is
flagged when it has at least MIN_LINE characters and a project file holds it. A project file holds a line when the line,
or a cell of a Markdown table row, is in the file. A line that the module's own files also hold is not flagged. The
project files are all files under the repository root, ignored files included. The rule leaves out .git, node_modules,
__pycache__, the notes directory, the module's own files and binary files. It also leaves out files larger than FILE_MAX,
text that is not UTF-8 or marked UTF-16, and files and folders that it cannot open. The preview counts those and names
them. Text that neither the scan nor the rule recognises leaves only if the person sends it (R-60).

The network double of test_notes.py covers this Python process only; git and gitleaks run as child processes, and
neither makes a request for these commands.

Exit 0: written, or the preview passed. Exit 1: refused; the first line names the refusal code ([note:<code>]).
Standard library only, Python 3.10+.
"""
import argparse, datetime, hashlib, os, re, stat, sys, urllib.parse
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import archive_evidence   # its scan_bytes is the one secret scan
import sdd_config

NOTES_DIR = "sdd/records/notes"
# The origin repository of each module: the one place a note goes back to (REQ-NOTE-02). CyberOS holds SDD, EVOLVE
# and the core (baseline D-060); kit_release.SOURCE names the same repository, and test_notes.py checks that.
ORIGINS = {"sdd": "https://github.com/cyberskill-official/cyberos",
           "evolve": "https://github.com/cyberskill-official/cyberos",
           "core": "https://github.com/cyberskill-official/cyberos"}
# The module's own files, by path prefix from the repository root: (prefix, the file that shows the prefix holds the
# kit). A line from these files is module content, not project content. In an installed project sdd/tools/ and
# docs/guide/kit.md belong to the project, so they count only where the kit's own files are there (review L6). A module
# that is not listed has no own files here, so every repository file is project content.
OWN_FILES = {"sdd": ((".sdd/kit/", None), ("sdd/kit.py", None), ("sdd/tools/", "sdd/tools/sdd_note.py"),
                     ("docs/guide/kit.md", "sdd/tools/kit_release.py"))}
SKIP_DIRS = (".git", "node_modules", "__pycache__")   # also every directory that holds its own .git (review N3)
MIN_LINE = 20            # shorter lines (blank lines, headings, a closing brace) are too common to show a copy
NAMES_MAX = 10           # the preview names this many files that the rule did not read, and counts the others
FILE_MAX = 2 << 20       # a larger file is not read for the rule (a dump or a binary)
ADDRESS_MAX = 8000       # a longer prefilled-issue address is cut by browsers and hosts: use --export instead
FIELDS = ("module", "version", "place", "written_by", "written_at")
SECTIONS = ("Problem", "Proposal", "Evidence")
MODULE_RE = re.compile(r"[a-z][a-z0-9_]*")
VERSION_RE = re.compile(r"[0-9A-Za-z][0-9A-Za-z.+-]*")
# Refusal codes, declared once: every refusal names one of them in its first line.
REFUSALS = {
    "malformed": "the note file is not in the form that `write` makes",
    "flagged": "the preview flags a line; edit the note until nothing is flagged",
    "scan-unavailable": "the secret scan cannot run, so nothing is sent",
    "mixed-modules": "a batch holds notes of one module and one version only",
    "no-origin": "no origin repository is known for the module; send it with --export",
    "too-long": "the prefilled-issue address is too long; send it with --export",
    "export-exists": "the export file exists; name a new file",
    "export-not-written": "the export file cannot be written; name a file in a folder that exists and that you can write",
    "repeated-note": "a note is named more than one time; name each note one time",
    "bad-value": "a value given to `write` is not valid",
    "path-through-link": "a part of the notes directory is a symbolic link, so the write could leave the repository",
}


class Refused(Exception):
    def __init__(self, code, detail=""):
        assert code in REFUSALS, code
        self.code, self.detail = code, detail
        super().__init__(f"[note:{code}] {REFUSALS[code]}" + (f": {detail}" if detail else ""))


def _kit_version():
    try: return (HERE / "kit-version").read_text(encoding="utf-8").strip()
    except OSError: return ""


# --- the note file ------------------------------------------------------------------------------------------------
def render_note(n, note):
    """The file text of note number n."""
    head = [f"# Module-improvement note {note['module']}-{n}", ""] + [f"{k}: {note[k]}" for k in FIELDS]
    body = []
    for s in SECTIONS:
        body += ["", f"## {s}", "", note[s.lower()].strip("\n")]
    return "\n".join(head + body) + "\n"


def parse_note(text, where="note"):
    """{module, version, place, written_by, written_at, problem, proposal, evidence} of a note file, or Refused."""
    lines = text.replace("\r\n", "\n").split("\n")
    if not lines or not lines[0].startswith("# Module-improvement note "):
        raise Refused("malformed", f"{where}: the first line is not '# Module-improvement note <module>-<n>'")
    note, i = {}, 1
    while i < len(lines) and not lines[i].startswith("## "):
        m = re.fullmatch(r"([a-z_]+): ?(.*)", lines[i])
        if m and m[1] in FIELDS: note[m[1]] = m[2].strip()
        elif lines[i].strip(): raise Refused("malformed", f"{where}: line {i + 1} is not a field ({', '.join(FIELDS)})")
        i += 1
    current = None
    for j in range(i, len(lines)):
        m = re.fullmatch(r"## (\w+)\s*", lines[j])
        if m and m[1] in SECTIONS and m[1].lower() not in note:
            current = m[1].lower(); note[current] = []; continue
        if current is None: raise Refused("malformed", f"{where}: line {j + 1} is outside a section")
        note[current].append(lines[j])
    missing = [k for k in FIELDS[:3] if not note.get(k)] + [s for s in SECTIONS if s.lower() not in note]
    if missing: raise Refused("malformed", f"{where}: {', '.join(missing)} missing")
    for s in SECTIONS:
        note[s.lower()] = "\n".join(note[s.lower()]).strip("\n")
    if not MODULE_RE.fullmatch(note["module"]): raise Refused("malformed", f"{where}: module {note['module']!r} is not a module id")
    if not VERSION_RE.fullmatch(note["version"]): raise Refused("malformed", f"{where}: version {note['version']!r} is not a version")
    return note


def write(root, place, problem, proposal, evidence, module="sdd", version=None, by="", now=None):
    """Write a new note under sdd/records/notes/ and return its path. Nothing is sent and nothing is scanned here."""
    version = version or _kit_version()
    if not MODULE_RE.fullmatch(module or ""): raise Refused("bad-value", f"module {module!r}: lower-case letters, digits and _")
    if not VERSION_RE.fullmatch(version or ""): raise Refused("bad-value", f"version {version!r}")
    one_line = {"place": place, "written_by": by}
    for k, v in one_line.items():
        if "\n" in (v or ""): raise Refused("bad-value", f"{k} is one line")
    if not (place or "").strip(): raise Refused("bad-value", "place is needed (a file or a rule)")
    for k, v in (("problem", problem), ("proposal", proposal), ("evidence", evidence)):
        if not (v or "").strip(): raise Refused("bad-value", f"{k} is needed")
        if re.search(r"(?m)^## ", v): raise Refused("bad-value", f"{k}: a line may not start with '## '")
    now = now or datetime.datetime.now().astimezone()
    note = {"module": module, "version": version, "place": place.strip(), "written_by": (by or "").strip(),
            "written_at": now.strftime("%Y-%m-%d %H:%M %z"), "problem": problem, "proposal": proposal, "evidence": evidence}
    d, p = Path(root) / NOTES_DIR, Path(root)
    for part in Path(NOTES_DIR).parts:
        p = p / part
        if p.is_symlink(): raise Refused("path-through-link", p.relative_to(root).as_posix())
    d.mkdir(parents=True, exist_ok=True)
    taken = [int(m[1]) for p in d.iterdir() if (m := re.fullmatch(rf"{re.escape(module)}-([1-9][0-9]*)\.md", p.name))]
    n = max(taken, default=0) + 1
    while True:   # O_EXCL: two writers never take one number
        path = d / f"{module}-{n}.md"
        try: fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
        except FileExistsError: n += 1; continue
        with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(render_note(n, note))
        return path


# --- the preview --------------------------------------------------------------------------------------------------
def sent_text(notes):
    """(title, body) of one note or one batch: exactly what the issue or the export file holds. The writer's name and
    the time stay in the repository; the sender shows the identity they choose."""
    keys = {(n["module"], n["version"]) for n in notes}
    if len(keys) != 1: raise Refused("mixed-modules", ", ".join(sorted(f"{m} {v}" for m, v in keys)))
    module, version = next(iter(keys))
    parts = []
    for i, n in enumerate(notes, 1):
        head = [f"Note {i} of {len(notes)}"] if len(notes) > 1 else []
        parts.append("\n".join(head + [f"Module: {module} {version}", f"Place: {n['place']}", "", "Problem:", n["problem"],
                                       "", "Proposal:", n["proposal"], "", "Evidence:", n["evidence"]]))
    title = (f"Module-improvement note: {module} {version}: {notes[0]['place']}" if len(notes) == 1
             else f"Module-improvement notes: {module} {version} ({len(notes)} notes)")
    return title, "\n\n---\n\n".join(parts) + "\n"


def preview_text(title, body):
    """The one text the preview shows, the scan and the rule read, and the export file holds."""
    return f"{title}\n\n{body}"


# The form of a compared line. SPACES and MARKS are those of the application (noteText.ts); note_line_cases.json holds both to it.
_SPACE = "[\\t\\n\\v\\f\\r \\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]"
SPACES = re.compile(_SPACE + "+")
MARKS = re.compile(r"(?:> ?|(?:[-*+]|#{1,6}|[0-9]{1,3}[.)]) )+")   # a person often pastes a line with such a mark
_TABLE_ROW = re.compile(_SPACE + r"*\|")


def compared_lines(text):
    """The lines of a text that the rule compares: each line, and each cell of a Markdown table row (a record row holds its
    body in one cell), in the compared form, when it is not too short."""
    out = []
    for line in text.split("\n"):
        out.append(line)
        if _TABLE_ROW.match(line): out += [c.replace("\\|", "|") for c in re.split(r"(?<!\\)\|", line)]
    out = [SPACES.sub(" ", p).strip(" ") for p in out]
    return [l for p in out if len(l := p[m.end():] if (m := MARKS.match(p)) else p) >= MIN_LINE]


def _repo_files(root):
    """(files, folders that cannot be opened): every file under root, ignored files included. It leaves out the
    directories in SKIP_DIRS, every directory that holds its own .git (a worktree or a nested repository) and every notes
    directory. Links are not followed."""
    out, shut, root = [], [], Path(root)
    is_notes = lambda rel: rel == NOTES_DIR or rel.endswith("/" + NOTES_DIR)
    for dirpath, dirnames, filenames in os.walk(root, onerror=lambda e: shut.append(Path(e.filename).relative_to(root).as_posix())):
        d = Path(dirpath)
        dirnames[:] = [x for x in dirnames if x not in SKIP_DIRS and not os.path.lexists(d / x / ".git")]
        if is_notes(d.relative_to(root).as_posix()): dirnames[:] = []; continue
        out += [(d / f).relative_to(root).as_posix() for f in filenames]
    return sorted(out), sorted(x for x in shut if not is_notes(x))


def _file_text(data):
    """The text of a file: UTF-8, or UTF-16 with its mark at the start, as the application reads it. "" for a binary file
    (one that holds a NUL byte). UnicodeDecodeError for text in another encoding, UTF-16 without its mark included."""
    for mark, form in ((b"\xff\xfe", "utf-16-le"), (b"\xfe\xff", "utf-16-be")):
        if data.startswith(mark):
            text = data[2:].decode(form)
            if "\0" in text: raise UnicodeDecodeError(form, data[:2], 0, 2, "not text")
            return text
    if b"\0" not in data: return data.decode("utf-8-sig")
    for low, high in ((data[0::2], data[1::2]), (data[1::2], data[0::2])):   # one byte of each pair is never NUL, and the other mostly is
        if b"\0" not in low and high.count(0) * 2 > len(high): raise UnicodeDecodeError("utf-16", data[:2], 0, 2, "no mark at the start")
    return ""


def _line_digests(path):
    """The digests of the compared lines of a file. None when the rule did not read a file that can hold text: too large,
    in another encoding, or not possible to open. A binary file gives no lines and is not counted."""
    try:
        st = os.lstat(path)   # not is_file(): it can answer False for a file that it cannot look at
        if not stat.S_ISREG(st.st_mode): return set()
        if st.st_size > FILE_MAX: return None
        text = _file_text(path.read_bytes())
    except FileNotFoundError: return set()   # removed after the list was made
    except (UnicodeDecodeError, OSError): return None
    return {_digest(l) for l in compared_lines(re.sub("\r\n?", "\n", text))}


def _digest(compared):
    return hashlib.sha256(compared.encode("utf-8")).hexdigest()


def own_prefixes(root, module):
    return [p for p, shows in OWN_FILES.get(module, ()) if shows is None or (Path(root) / shows).is_file()]


def content_digests(root, module):
    """(project, own, unread): the digests of the compared lines of the project files and of the module's own files, and the
    project files and folders that the rule did not read."""
    root = Path(root)
    prefixes = own_prefixes(root, module)
    is_mine = lambda rel: any(rel == p or (p.endswith("/") and rel.startswith(p)) for p in prefixes)
    files, shut = _repo_files(root)
    project, own, unread = set(), set(), [f"{d}/" for d in shut if not is_mine(f"{d}/")]
    for rel in files:
        got, mine = _line_digests(root / rel), is_mine(rel)
        if got is None: unread += [] if mine else [rel]; continue
        (own if mine else project).update(got)
    return project, own, sorted(unread)


def secret_flags(text):
    """[(first line, last line, rule id)] that the secret scan finds in text (archive_evidence.scan_bytes). Refused when
    the scan cannot run."""
    try: return archive_evidence.scan_bytes(text.encode("utf-8"))
    except archive_evidence.ScanUnavailable as e: raise Refused("scan-unavailable", str(e)) from None


def preview(root, paths):
    """{text, title, body, module, flags, unread, hidden}: the exact text sent for the note files, and every flag on it. A
    flag is (line, code, what); code is secret:<rule> or project-content. unread: the project files and folders that the
    rule did not read. Nothing leaves the machine here."""
    root = Path(root)
    notes, named = [], set()
    for p in paths:
        p = Path(p)
        try:
            text, st = p.read_text(encoding="utf-8"), p.stat()
            if (st.st_dev, st.st_ino) in named: raise Refused("repeated-note", str(p))   # the file, also by another path
            named.add((st.st_dev, st.st_ino))
        except (OSError, UnicodeDecodeError) as e: raise Refused("malformed", f"{p}: {e}")
        notes.append(parse_note(text, str(p)))
    if not notes: raise Refused("malformed", "no note named")
    title, body = sent_text(notes)
    text = preview_text(title, body)
    found = secret_flags(text)
    flags = [(start, f"secret:{rule}", "the secret scan") for start, _, rule in found]
    hidden = {ln: f"secret:{rule}" for start, end, rule in found for ln in range(start, end + 1)}
    project, own, unread = content_digests(root, notes[0]["module"])
    places = {n["place"] for n in notes}
    for ln, line in enumerate(text.split("\n"), 1):   # the lines of the preview and of the scan
        compared = compared_lines(line) + [l for p in places if p in line for l in compared_lines(p)]   # the place goes out after a label (review M3)
        if any((d := _digest(l)) in project and d not in own for l in compared):
            flags.append((ln, "project-content", "a line of a project file"))
    return {"text": text, "title": title, "body": body, "module": notes[0]["module"], "flags": sorted(flags), "unread": unread, "hidden": hidden}


def issue_address(module, title, body):
    origin = ORIGINS.get(module)
    if not origin: raise Refused("no-origin", module)
    url = f"{origin}/issues/new?" + urllib.parse.urlencode({"title": title, "body": body}, quote_via=urllib.parse.quote)
    if len(url) > ADDRESS_MAX: raise Refused("too-long", f"{len(url)} characters, more than {ADDRESS_MAX}")
    return url


def send(root, paths, export=None, out=print):
    """Show the preview; refuse on a flag; else print the prefilled-issue address, or write the export file."""
    pv = preview(root, paths)
    secret = pv["hidden"]   # the lines of each secret the scan finds, also the lines after the first
    shown = [f"[line {ln} hidden: {secret[ln]}]" if ln in secret else l for ln, l in enumerate(pv["text"].rstrip("\n").split("\n"), 1)]
    out("preview - exactly the text that is sent" + (" (lines the secret scan flags are hidden here):" if secret else ":"))
    out("-----")
    out("\n".join(shown))
    out("-----")
    if pv["unread"]:
        out(f"  note: the project-content rule did not read {len(pv['unread'])} file(s) or folder(s): larger than {FILE_MAX} bytes, not UTF-8 or"
            " UTF-16 text, or not possible to open. Check yourself that the note holds nothing from them:")
        for n in pv["unread"][:NAMES_MAX]: out(f"    {n if n.isprintable() else ascii(n)}")
        if len(pv["unread"]) > NAMES_MAX: out(f"    and {len(pv['unread']) - NAMES_MAX} more")
    if pv["flags"]:
        for ln, code, what in pv["flags"]:
            out(f"  flag: line {ln}: {code} ({what})")
        raise Refused("flagged", f"{len(pv['flags'])} flag(s); nothing is sent")
    if export:
        p = Path(export)
        try:
            fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
        except FileExistsError:
            raise Refused("export-exists", str(p)) from None
        except OSError as e: raise Refused("export-not-written", f"{p}: {e.strerror}") from None
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(pv["text"])
        except OSError as e:   # a full disk: no part of the text stays
            p.unlink(missing_ok=True); raise Refused("export-not-written", f"{p}: {e.strerror}") from None
        out(f"export file written: {p} (it holds only the text above)")
        return pv
    url = issue_address(pv["module"], pv["title"], pv["body"])
    out("if the page is not found, your account has no access to that repository: run `send` again with --export FILE, and send the file to your supplier")
    out("to send, open this address in your browser and file the issue under the identity you choose:")
    out(url)
    return pv


def main(argv=None):
    ap = argparse.ArgumentParser(prog=f"python3 {sdd_config.TOOLS_REL}/sdd_note.py",
                                 description="Write a module-improvement note, or preview and send notes.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    w = sub.add_parser("write", help="write a note under sdd/records/notes/")
    w.add_argument("--module", default="sdd", help="module id (default: sdd)")
    w.add_argument("--version", help="module version (default: the version of this kit)")
    w.add_argument("--place", required=True, help="where the problem is: a file or a rule")
    w.add_argument("--problem", required=True, help="what went wrong")
    w.add_argument("--proposal", required=True, help="the proposed change")
    w.add_argument("--evidence", required=True, help="the evidence")
    w.add_argument("--by", default="", help="who writes the note (stays in the repository; never sent)")
    s = sub.add_parser("send", help="preview notes, then print the prefilled-issue address or write an export file")
    s.add_argument("notes", nargs="+", help="note files; more than one is a batch of one module and version")
    s.add_argument("--export", metavar="FILE", help="write the previewed text to FILE instead of printing the address")
    for p in (w, s): p.add_argument("--root", help="repository root (default: the project of this kit)")
    a = ap.parse_args(argv)
    root = Path(a.root).resolve() if a.root else sdd_config.ROOT
    try:
        if a.cmd == "write":
            path = write(root, a.place, a.problem, a.proposal, a.evidence, a.module, a.version, a.by)
            print(f"written: {path.relative_to(root) if path.is_relative_to(root) else path}")
        else:
            send(root, a.notes, a.export)
        return 0
    except Refused as e:
        print(str(e), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sdd_config.show_each_letter()
    sys.exit(main())
