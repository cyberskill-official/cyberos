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
      writes that text to FILE. When the release names no origin repository for the module, it writes the export file also
      without --export, in sdd/records/notes. It says to which address the person sends the file by email (DEC-589)
  <tools> is .sdd/kit/sdd/tools in a project that installs the kit, and sdd/tools in the kit's own repository.

A note stays in the repository where it was written. Only a person sends it: this tool makes no request to the
origin or to any other host. The person opens the address in their own browser, under the identity they choose,
or sends the export file. A note is not a finding: it changes no state and no gate.

The two rules read the note also with the characters that draw nothing removed (UNSEEN), so that one of them in a key or in
a line hides nothing from a rule. The secret scan reads the text as written too. The text that is sent keeps them.

The project-content rule compares lines in one form: the characters that draw nothing are removed, white space is one space, and the ends and the marks of a list, a
quote or a heading at the start are removed. The application compares in the same form (app/src/domain/noteText.ts);
app/tests/support/note_line_cases.json holds the cases that both sides are tested with. A line of the sent text is
flagged when it has at least MIN_LINE characters and a project file holds it. A project file holds a line when the line,
or a cell of a Markdown table row, is in the file. A line that the module's own files also hold is not flagged. The
project files are all files under the repository root, ignored files included. The rule leaves out .git, node_modules,
__pycache__, the notes directory, the module's own files and binary files (a file with a NUL byte, so it can miss UTF-16
and UTF-32 text with no mark). It also leaves out files larger than FILE_MAX, text that is not UTF-8 or marked UTF-16,
files and folders that it cannot open, and each link to a place that the rule does not read (out of the project, or a
place that the rule leaves out). The preview counts those and names them. No link is followed. Only a line feed or a carriage
return ends a line. Text that neither the scan nor the rule recognises leaves only if the person sends it (R-60).

`write` and `send` refuse a character that can hide or reorder text in the preview (HIDING). Other characters draw nothing
(UNSEEN), and a program can put a text into them. They are permitted, because real writing has them. The preview gives
their count and their code points.

The network double of test_notes.py covers this Python process only; git and gitleaks run as child processes, and
neither makes a request for these commands.

Exit 0: written, or the preview passed. Exit 1: refused; the first line names the refusal code ([note:<code>]).
Standard library only, Python 3.10+.
"""
import argparse, collections, datetime, hashlib, json, os, re, stat, sys, urllib.parse
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import archive_evidence   # its scan_bytes is the one secret scan
import sdd_config

NOTES_DIR = "sdd/records/notes"
# The release configuration of the notes (REQ-NOTE-02, revision v0.45; DEC-589, DEC-590): the origin repository of each module
# while that repository is public, and the address that receives notes by email. `kit_release.py build --note-config` puts this
# file in a release. The repository of the kit does not hold it, so this tool names no origin and no address there.
CONFIG = "note-release.json"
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
_LABEL = "[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?"
ORIGIN_RE = re.compile(rf"https://{_LABEL}(?:\.{_LABEL})*(?::[0-9]{{1,5}})?(?:/[A-Za-z0-9._~-]+)+")
# the application has the same form (noteAddress in app/src/config/installation.ts); app/tests/support/note_address_cases.json has
# the cases for both sides
_ATOM = "[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+"
EMAIL_RE = re.compile(rf"{_ATOM}(?:\.{_ATOM})*@(?:{_LABEL}\.)+(?:[A-Za-z]{{2,63}}|[Xx][Nn]--[A-Za-z0-9-]{{0,58}}[A-Za-z0-9])")
# The characters that can hide or reorder text in a terminal or on an issue page: the control characters without the tab and the
# ends of a line, the line separator U+2028 and the paragraph separator U+2029 (nobody types them, a screen can show nothing for
# them, and a key can hide in them), the direction embeddings, overrides and isolates, and the tag characters, which nobody can see. The marks
# U+200E, U+200F and U+061C are permitted: right-to-left languages need them, and they hide no text. The application has the
# same list; app/tests/support/note_hiding_cases.json holds the cases for both sides.
HIDING = re.compile("[\x00-\x08\x0b-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069\U000e0000-\U000e007f]")
# The permitted characters that draw nothing: the default-ignorable characters of Unicode that HIDING does not have, and the
# annotation characters. The ranges are explicit, because Python, JavaScript and SQL have different versions of Unicode.
# note_unseen_cases.json holds them and the cases for both sides. U+2028 and U+2029 are refused in a note (HIDING); in a project
# file they are white space (SPACES).
UNSEEN = re.compile("[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2060-\u2065\u206a-\u206f\u3164\ufe00-\ufe0f"
                    "\ufeff\uffa0\ufff0-\ufffb\U0001bca0-\U0001bca3\U0001d173-\U0001d17a\U000e0080-\U000e0fff]")
# Refusal codes, declared once: every refusal names one of them in its first line.
REFUSALS = {
    "malformed": "the note file is not in the form that `write` makes",
    "flagged": "the preview flags a line; edit the note until nothing is flagged",
    "scan-unavailable": "the secret scan cannot run, so nothing is sent",
    "mixed-modules": "a batch holds notes of one module and one version only",
    "release-config": "the release configuration of the notes is not correct, so nothing is sent; ask the operator of your installation",
    "too-long": "the prefilled-issue address is too long; send it with --export",
    "export-exists": "the export file exists; name a new file",
    "note-not-written": "the note file cannot be written; make sure that you can write in the notes directory",
    "export-not-written": "the export file cannot be written; name a file in a folder that exists and that you can write",
    "repeated-note": "a note is named more than one time; name each note one time",
    "bad-value": "a value given to the command is not valid",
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


def read_config(raw):
    """{origins, address} of the text of a release configuration (CONFIG): {"origins": {module id: https address of a repository},
    "address": one email address}. Each key is optional. ValueError says what is not correct, and never the value."""
    try: c = json.loads(raw)
    except ValueError: raise ValueError("it is not JSON") from None
    if not isinstance(c, dict) or set(c) - {"origins", "address"}: raise ValueError("it is an object with the keys origins and address only")
    origins, address = c.get("origins", {}), c.get("address")
    if not isinstance(origins, dict): raise ValueError("origins is an object")
    for module, origin in origins.items():
        if not MODULE_RE.fullmatch(module): raise ValueError("a key of origins is not a module id")
        if not isinstance(origin, str) or not ORIGIN_RE.fullmatch(origin):
            raise ValueError(f"the origin of {module} is not the https address of a repository, with no user, query, fragment or slash at its end")
    if address is not None and not (isinstance(address, str) and len(address) <= 254 and EMAIL_RE.fullmatch(address)):
        raise ValueError("address is not one email address")
    return {"origins": origins, "address": address}


def release_config(path=None):
    """The release configuration beside this tool, with no origin and no address when the release has none."""
    try: raw = (path or HERE / CONFIG).read_text(encoding="utf-8")
    except FileNotFoundError: return {"origins": {}, "address": None}
    except (OSError, UnicodeDecodeError): raise Refused("release-config", "it cannot be read") from None
    try: return read_config(raw)
    except ValueError as e: raise Refused("release-config", str(e)) from None


def _unix_lines(text):
    return re.sub("\r\n?", "\n", text)


def hiding_characters(text):
    """[(line, code point)] of the characters in text that can hide text (HIDING), each pair one time, in their order."""
    return list(dict.fromkeys((n, f"U+{ord(c):04X}") for n, l in enumerate(_unix_lines(text).split("\n"), 1) for c in HIDING.findall(l)))


def unseen_characters(text):
    """[(code point, count)] of the characters in text that draw nothing (UNSEEN), the highest count first."""
    return collections.Counter(f"U+{ord(c):04X}" for c in UNSEEN.findall(text)).most_common()


def without_unseen(text):
    """The text as the rules read it: each character that draws nothing (UNSEEN) is removed. No end of a line is one of them,
    so each line keeps its number."""
    return UNSEEN.sub("", text)


def _refuse_hiding(code, where, text):
    """Name the line and the code point, never the text."""
    found = hiding_characters(text)
    if not found: return
    more = f", and {len(found) - NAMES_MAX} more" if len(found) > NAMES_MAX else ""
    raise Refused(code, f"{where}: remove each character that can hide text: " + ", ".join(f"line {n} {c}" for n, c in found[:NAMES_MAX]) + more)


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
    lines = _unix_lines(text).split("\n")
    if not lines or not lines[0].startswith("# Module-improvement note "):
        raise Refused("malformed", f"{where}: the first line is not '# Module-improvement note <module>-<n>'")
    _refuse_hiding("malformed", where, text)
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
    if not MODULE_RE.fullmatch(note["module"]): raise Refused("malformed", f"{where}: the module is not a module id")   # not the value: no scan has read it
    if not VERSION_RE.fullmatch(note["version"]): raise Refused("malformed", f"{where}: the version is not a version")
    return note


def write(root, place, problem, proposal, evidence, module="sdd", version=None, by="", now=None):
    """Write a new note under sdd/records/notes/ and return its path. Nothing is sent and nothing is scanned here, so a
    refusal names the field and not its value."""
    if version is None: version = _kit_version()
    place, by, problem, proposal, evidence = (_unix_lines(v or "") for v in (place, by, problem, proposal, evidence))
    if not MODULE_RE.fullmatch(module or ""): raise Refused("bad-value", "module: lower-case letters, digits and _")
    if not VERSION_RE.fullmatch(version or ""): raise Refused("bad-value", "version: letters, digits, '.', '+' and '-'")
    for k, v in (("place", place), ("by", by), ("problem", problem), ("proposal", proposal), ("evidence", evidence)):
        try: v.encode("utf-8")
        except UnicodeEncodeError: raise Refused("bad-value", f"{k}: a byte is not UTF-8") from None
        _refuse_hiding("bad-value", k, v)
        if k in ("place", "by") and "\n" in v: raise Refused("bad-value", f"{k} is one line")
    if not place.strip(): raise Refused("bad-value", "place is needed (a file or a rule)")
    for k, v in (("problem", problem), ("proposal", proposal), ("evidence", evidence)):
        if not v.strip(): raise Refused("bad-value", f"{k} is needed")
        if re.search(r"(?m)^## ", v): raise Refused("bad-value", f"{k}: a line may not start with '## '")
    now = now or datetime.datetime.now().astimezone()
    note = {"module": module, "version": version, "place": place.strip(), "written_by": by.strip(),
            "written_at": now.strftime("%Y-%m-%d %H:%M %z"), "problem": problem, "proposal": proposal, "evidence": evidence}
    try: return _write_file(Path(root), module, note)
    except OSError as e: raise Refused("note-not-written", f"{NOTES_DIR}: {e.strerror}") from None


def _notes_dir(root):
    """The notes directory, made when it is not there. Refused when a part of it is a link, so that no write leaves the repository."""
    d, p = root / NOTES_DIR, root
    for part in Path(NOTES_DIR).parts:
        p = p / part
        if p.is_symlink(): raise Refused("path-through-link", p.relative_to(root).as_posix())
    d.mkdir(parents=True, exist_ok=True)
    return d


def _write_file(root, module, note):
    d = _notes_dir(root)
    taken = [int(m[1]) for p in d.iterdir() if (m := re.fullmatch(rf"{re.escape(module)}-([1-9][0-9]*)\.md", p.name))]
    n = max(taken, default=0) + 1
    while True:   # O_EXCL: two writers never take one number
        path = d / f"{module}-{n}.md"
        try: fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
        except FileExistsError: n += 1; continue
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(render_note(n, note))
        except OSError: path.unlink(missing_ok=True); raise   # a full disk: no part of the note stays, and its number is free
        return path


# --- the preview --------------------------------------------------------------------------------------------------
def sent_text(notes):
    """(title, body) of one note or one batch: exactly what the issue or the export file holds. The writer's name and
    the time stay in the repository; the sender shows the identity they choose."""
    module, version = notes[0]["module"], notes[0]["version"]
    for i, n in enumerate(notes, 1):   # not the values: no scan has read them
        if (n["module"], n["version"]) != (module, version): raise Refused("mixed-modules", f"note {i} does not have the module and the version of note 1")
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
    for line in without_unseen(text).split("\n"):
        out.append(line)
        if _TABLE_ROW.match(line): out += [c.replace("\\|", "|") for c in sdd_config.split_pipes(line)]
    out = [SPACES.sub(" ", p).strip(" ") for p in out]
    return [l for p in out if len(l := p[m.end():] if (m := MARKS.match(p)) else p) >= MIN_LINE]


def _repo_files(root):
    """(files, folders that cannot be opened, links to a place that is not read): every file under root, ignored files
    included. It leaves out the directories in SKIP_DIRS, every directory that holds its own .git (a worktree or a nested
    repository) and every notes directory. Links are not followed. A link to a place that is read itself is in no list."""
    out, shut, links, root = [], [], [], Path(root)
    base = Path(os.path.realpath(root))
    is_notes = lambda rel: rel == NOTES_DIR or rel.endswith("/" + NOTES_DIR)
    def is_read(target):   # a real path: under base, and in no place that the walk leaves out
        if not target.is_relative_to(base): return False
        rel = target.relative_to(base)
        return not any(p.name in SKIP_DIRS or is_notes(p.as_posix()) or os.path.lexists(base / p / ".git") for p in (rel, *rel.parents) if p.name)
    for dirpath, dirnames, filenames in os.walk(root, onerror=lambda e: shut.append(Path(e.filename).relative_to(root).as_posix())):
        d = Path(dirpath)
        if is_notes(d.relative_to(root).as_posix()): dirnames[:] = []; continue
        named = [x for x in dirnames + filenames if x not in SKIP_DIRS and os.path.islink(d / x)]   # before the test for .git, which reads through a link
        links += [(d / x).relative_to(root).as_posix() for x in named if not is_read(Path(os.path.realpath(d / x)))]
        dirnames[:] = [x for x in dirnames if x not in SKIP_DIRS and not os.path.lexists(d / x / ".git")]
        out += [(d / f).relative_to(root).as_posix() for f in filenames]
    return sorted(out), sorted(x for x in shut if not is_notes(x)), [x for x in links if not is_notes(x)]


def _file_text(data):
    """The text of a file: UTF-8, or UTF-16 with its mark at the start, as the application reads it. "" for a binary file
    (one that holds a NUL byte). UnicodeDecodeError for text in another encoding. UTF-16 without its mark also gives it when
    the text is mostly Latin; other text of that form counts as binary."""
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
    return {_digest(l) for l in compared_lines(_unix_lines(text))}


def _digest(compared):
    return hashlib.sha256(compared.encode("utf-8")).hexdigest()


def own_prefixes(root, module):
    return [p for p, shows in OWN_FILES.get(module, ()) if shows is None or os.path.isfile(Path(root) / shows)]   # Path.is_file() of Python 3.10 can raise


def content_digests(root, module):
    """(project, own, unread): the digests of the compared lines of the project files and of the module's own files, and the
    project files and folders that the rule did not read, a link with the words "a link"."""
    root = Path(root)
    prefixes = own_prefixes(root, module)
    is_mine = lambda rel: any(rel == p or (p.endswith("/") and rel.startswith(p)) for p in prefixes)
    files, shut, links = _repo_files(root)
    project, own, unread = set(), set(), [f"{d}/" for d in shut if not is_mine(f"{d}/")]
    unread += [f"{x} (a link)" for x in links if not is_mine(x) and not is_mine(f"{x}/")]
    for rel in files:
        got, mine = _line_digests(root / rel), is_mine(rel)
        if got is None: unread += [] if mine else [rel]; continue
        (own if mine else project).update(got)
    return project, own, sorted(unread)


def secret_flags(text):
    """[(first line, last line, rule id)] that the secret scan (archive_evidence.scan_bytes) finds in the text as written, and
    in the text without the characters that draw nothing. Refused when the scan cannot run."""
    try: return sorted({f for t in dict.fromkeys((text, without_unseen(text))) for f in archive_evidence.scan_bytes(t.encode("utf-8"))})
    except archive_evidence.ScanUnavailable as e: raise Refused("scan-unavailable", str(e)) from None
    except OSError as e: raise Refused("scan-unavailable", f"the scan cannot write its temporary files: {e.strerror}") from None


def preview(root, paths):
    """{text, title, body, module, flags, unread, hidden, unseen}: the exact text sent for the note files, and every flag on it. A
    flag is (line, code, what); code is secret:<rule> or project-content. unread: the project files and folders that the
    rule did not read. unseen: the permitted characters that draw nothing. Nothing leaves the machine here."""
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
    return {"text": text, "title": title, "body": body, "module": notes[0]["module"], "flags": sorted(flags), "unread": unread, "hidden": hidden, "unseen": unseen_characters(text)}


def issue_address(origin, title, body):
    url = f"{origin}/issues/new?" + urllib.parse.urlencode({"title": title, "body": body}, quote_via=urllib.parse.quote)
    if len(url) > ADDRESS_MAX: raise Refused("too-long", f"{len(url)} characters, more than {ADDRESS_MAX}")
    return url


def by_email(address):
    """What the person does with the export file (DEC-589)."""
    return (f"Send the file by email to {address}." if address
            else "This release names no email address for notes. Ask the operator of your installation where to send the file.")


def _default_export(root, module, text):
    """The export file that `send` writes without --export: beside the notes, where the project-content rule does not read. Its
    name is the module and a part of the SHA-256 of the text, so another text gets another file. The name goes out with the file,
    and the preview does not show it. So it holds nothing of the note file's name, which no check reads."""
    try: d = _notes_dir(Path(root))
    except OSError as e: raise Refused("export-not-written", f"{NOTES_DIR}: {e.strerror}") from None
    return d / f"{module}-{hashlib.sha256(text.encode('utf-8')).hexdigest()[:12]}.txt"


def _write_export(p, text):
    try: fd = os.open(p, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o644)
    except FileExistsError: raise Refused("export-exists", str(p)) from None
    except OSError as e: raise Refused("export-not-written", f"{p}: {e.strerror}") from None
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(text)
    except OSError as e:   # a full disk: no part of the text stays
        p.unlink(missing_ok=True); raise Refused("export-not-written", f"{p}: {e.strerror}") from None


def send(root, paths, export=None, out=print):
    """Show the preview; refuse on a flag; else print the prefilled-issue address, or write the export file. With no origin
    repository in the release, the export file is the only way, so it is written also without `export`."""
    if export is not None and not str(export).strip(): raise Refused("bad-value", "--export: the file name is empty")
    config = release_config()
    pv = preview(root, paths)
    secret = pv["hidden"]   # the lines of each secret the scan finds, also the lines after the first
    shown = [f"[line {ln} hidden: {secret[ln]}]" if ln in secret else l for ln, l in enumerate(pv["text"].rstrip("\n").split("\n"), 1)]
    out("preview - exactly the text that is sent" + (" (lines the secret scan flags are hidden here):" if secret else ":"))
    out("-----")
    out("\n".join(shown))
    out("-----")
    if pv["unseen"]:
        n, more = sum(c for _, c in pv["unseen"]), len(pv["unseen"]) - NAMES_MAX
        out(f"  note: {n} character{'s' if n > 1 else ''} in this text draw{'' if n > 1 else 's'} nothing: " + ", ".join(f"{u} ({c})" for u, c in pv["unseen"][:NAMES_MAX])
            + (f", and {more} more code point(s)" if more > 0 else ""))
    if pv["unread"]:
        out(f"  note: the project-content rule did not read {len(pv['unread'])} file(s) or folder(s). Each one is larger than {FILE_MAX} bytes, is not"
            " UTF-8 or UTF-16 text, cannot be opened, or is a link to a place that the rule does not read. Check yourself that the note holds nothing from them:")
        for n in pv["unread"][:NAMES_MAX]: out(f"    {n if n.isprintable() else ascii(n)}")
        if len(pv["unread"]) > NAMES_MAX: out(f"    and {len(pv['unread']) - NAMES_MAX} more")
    if pv["flags"]:
        for ln, code, what in pv["flags"]:
            out(f"  flag: line {ln}: {code} ({what})")
        raise Refused("flagged", f"{len(pv['flags'])} flag(s); nothing is sent")
    origin, by = config["origins"].get(pv["module"]), by_email(config["address"])
    if export is None and origin is None:
        out("this release names no origin repository for the module, so there is no prefilled issue. The export file has the text.")
        p = _default_export(root, pv["module"], pv["text"])
        if p.is_file() and not p.is_symlink() and p.read_bytes() == pv["text"].encode("utf-8"):
            out(f"the export file is there already, with this text: {p}"); out(by); return pv
        export = p
    if export is not None:
        _write_export(Path(export), pv["text"])
        out(f"export file written: {export} (it holds only the text above)")
        out(by)
        return pv
    url = issue_address(origin, pv["title"], pv["body"])
    out(f"If the page is not found, your account has no access to that repository. Then run `send` again with --export FILE. {by}")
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
    root = sdd_config.ROOT if a.root is None else Path(a.root).resolve()
    try:
        if a.root is not None and not a.root.strip(): raise Refused("bad-value", "--root: the folder name is empty")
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
