#!/usr/bin/env python3
"""Module-improvement notes in a repository (T-NOTE01-02; spec REQ-NOTE-01 to -04, plan section 26, AC-NOTE-01).

  python3 <tools>/sdd_note.py write --place PLACE --problem TEXT --proposal TEXT --evidence TEXT
                                    [--module ID] [--version V] [--by NAME] [--root DIR]
      write the note as sdd/records/notes/<module>-<n>.md (n: the next free number for that module) and print its path
  python3 <tools>/sdd_note.py send NOTE [NOTE ...] [--export FILE] [--root DIR]
      show the preview of the notes (one note, or one batch of one module): the exact text that is sent. The preview
      runs the secret scan (gitleaks, at the version the kit pins, with its own rules only) and the project-content
      rule over that text. When either flags a line, the send is refused and nothing is written. When nothing is
      flagged, it prints the address of a prefilled issue on the module's origin repository, or with --export it
      writes that text to FILE
  <tools> is .sdd/kit/sdd/tools in a project that installs the kit, and sdd/tools in the kit's own repository.

A note stays in the repository where it was written. Only a person sends it: this tool makes no request to the
origin or to any other host. The person opens the address in their own browser, under the identity they choose,
or sends the export file. A note is not a finding: it changes no state and no gate.

The project-content rule: a line of the sent text is flagged when its normalized form (whitespace collapsed, ends
stripped) has at least MIN_LINE characters and is a line, or a cell of a Markdown table row, of a project file, and
is not also one of the module's own files. A project file is a file that git lists in the repository (tracked, or
untracked and not ignored) outside the module's own files and outside the notes directory. Text that neither the scan nor the rule recognises leaves only if
the person sends it (R-60).

Exit 0: written, or the preview passed. Exit 1: refused; the first line names the refusal code ([note:<code>]).
Standard library only, Python 3.10+.
"""
import argparse, datetime, hashlib, json, os, re, shutil, subprocess, sys, tempfile, urllib.parse
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sdd_config

NOTES_DIR = "sdd/records/notes"
# The origin repository of each module: the one place a note goes back to (REQ-NOTE-02). CyberOS holds SDD, EVOLVE
# and the core (baseline D-060); kit_release.SOURCE names the same repository, and test_notes.py checks that.
ORIGINS = {"sdd": "https://github.com/cyberskill-official/cyberos",
           "evolve": "https://github.com/cyberskill-official/cyberos",
           "core": "https://github.com/cyberskill-official/cyberos"}
# The module's own files, by path prefix from the repository root. A line from these files is module content, not
# project content. A module that is not listed has no own files here, so every repository file is project content.
OWN_FILES = {"sdd": ("sdd/tools/", "sdd/kit.py", ".sdd/kit/", "docs/guide/kit.md")}
MIN_LINE = 20            # shorter lines (blank lines, headings, a closing brace) are too common to show a copy
FILE_MAX = 2 << 20       # a larger file is not read for the rule (a dump or a binary)
ADDRESS_MAX = 8000       # a longer prefilled-issue address is cut by browsers and hosts: use --export instead
# The gitleaks version the kit pins (the gate's GITLEAKS_VERSION; test_notes.py checks that they agree). Its own
# built-in rules are the rules: no configuration file, no allow comment and no ignore file changes them here.
GITLEAKS_VERSION = "8.30.1"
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
    "bad-value": "a value given to `write` is not valid",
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
    d = Path(root) / NOTES_DIR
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


def normalized(line):
    return " ".join(line.split())


def _digest(line):
    return hashlib.sha256(normalized(line).encode("utf-8")).hexdigest()


def _pieces(line):
    """The parts of a line the rule compares: the line, and each cell when it is a Markdown table row, since a record
    row holds its body in one cell."""
    out = [line]
    if line.lstrip().startswith("|"):
        out += [c.replace("\\|", "|") for c in re.split(r"(?<!\\)\|", line.strip().strip("|"))]
    return [p for p in out if len(normalized(p)) >= MIN_LINE]


def _repo_files(root):
    """Paths git lists in root (tracked, and untracked not ignored), or every file when root is not a git work tree."""
    r = subprocess.run(["git", "-C", str(root), "ls-files", "-z", "-c", "-o", "--exclude-standard"], capture_output=True)
    if r.returncode == 0:
        return sorted({p for p in r.stdout.decode("utf-8", "surrogateescape").split("\0") if p})
    out = []
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [x for x in dirnames if x not in (".git", ".sdd")] if Path(dirpath) == Path(root) else [x for x in dirnames if x != ".git"]
        out += [Path(dirpath, f).relative_to(root).as_posix() for f in filenames]
    return sorted(out)


def _line_digests(path):
    try:
        if path.is_symlink() or not path.is_file() or path.stat().st_size > FILE_MAX: return set()
        data = path.read_bytes()
        if b"\0" in data: return set()
        text = data.decode("utf-8")
    except (OSError, UnicodeDecodeError):
        return set()
    return {_digest(p) for l in text.splitlines() for p in _pieces(l)}


def _own(rel, module):
    return any(rel == p or (p.endswith("/") and rel.startswith(p)) for p in OWN_FILES.get(module, ()))


def content_digests(root, module):
    """(project, own): the digests of the long lines of the project's files and of the module's own files."""
    root = Path(root)
    project, own = set(), set()
    for rel in _repo_files(root):
        if rel.startswith(NOTES_DIR + "/"): continue
        (own if _own(rel, module) else project).update(_line_digests(root / rel))
    for prefix in OWN_FILES.get(module, ()):   # git ignores the installed kit, but it is the module's own
        base = root / prefix.rstrip("/")
        if prefix.endswith("/") and base.is_dir() and not base.is_symlink():
            for dirpath, dirnames, filenames in os.walk(base):
                dirnames[:] = [x for x in dirnames if x != "__pycache__"]
                for f in filenames: own.update(_line_digests(Path(dirpath, f)))
    return project, own


def gitleaks_binary():
    """The path of gitleaks at the pinned version, or None. The setup_scanners.sh cache first, then PATH."""
    cache = Path(os.environ.get("SDD_TOOLS_CACHE") or Path.home() / ".cache/sdd") / f"gitleaks-{GITLEAKS_VERSION}/gitleaks"
    for cand in (str(cache), shutil.which("gitleaks")):
        if not cand or not os.access(cand, os.X_OK): continue
        try: r = subprocess.run([cand, "version"], capture_output=True, text=True, timeout=30)
        except (OSError, subprocess.SubprocessError): continue
        if r.returncode == 0 and r.stdout.strip().lstrip("v") == GITLEAKS_VERSION: return cand
    return None


def secret_flags(text):
    """[(line, rule id)] that gitleaks finds in text, with its own built-in rules only. Refused when it cannot run."""
    exe = gitleaks_binary()
    if not exe: raise Refused("scan-unavailable", f"gitleaks {GITLEAKS_VERSION} is not in the setup_scanners.sh cache or on PATH")
    env = {k: v for k, v in os.environ.items() if not k.startswith("GITLEAKS_")}   # no configuration from the environment
    with tempfile.TemporaryDirectory(prefix="sdd-note-scan-") as t:
        src = Path(t, "src"); src.mkdir()
        (src / "note.txt").write_text(text, encoding="utf-8")
        report = Path(t, "report.json")
        r = subprocess.run([exe, "dir", str(src), "--no-banner", "--redact", "--exit-code", "0", "--ignore-gitleaks-allow",
                            "--gitleaks-ignore-path", str(src), "--report-format", "json", "--report-path", str(report)],
                           cwd=t, env=env, capture_output=True, text=True, timeout=120)
        try: found = json.loads(report.read_text(encoding="utf-8")) if r.returncode == 0 else None
        except (OSError, ValueError): found = None
        if found is None: raise Refused("scan-unavailable", f"gitleaks exited {r.returncode}: {(r.stderr or r.stdout).strip()[-200:]}")
    return sorted({(int(f.get("StartLine") or 0), str(f.get("RuleID") or "secret")) for f in found})


def preview(root, paths):
    """{text, title, body, module, flags}: the exact text sent for the note files, and every flag on it. A flag is
    (line, code, what); code is secret:<rule> or project-content. Nothing leaves the machine here."""
    root = Path(root)
    notes = []
    for p in paths:
        p = Path(p)
        try: text = p.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError) as e: raise Refused("malformed", f"{p}: {e}")
        notes.append(parse_note(text, str(p)))
    if not notes: raise Refused("malformed", "no note named")
    title, body = sent_text(notes)
    text = preview_text(title, body)
    flags = [(ln, f"secret:{rule}", "the secret scan") for ln, rule in secret_flags(text)]
    project, own = content_digests(root, notes[0]["module"])
    for ln, line in enumerate(text.splitlines(), 1):
        if any((d := _digest(p)) in project and d not in own for p in _pieces(line)):
            flags.append((ln, "project-content", "a line of a project file"))
    return {"text": text, "title": title, "body": body, "module": notes[0]["module"], "flags": sorted(flags)}


def issue_address(module, title, body):
    origin = ORIGINS.get(module)
    if not origin: raise Refused("no-origin", module)
    url = f"{origin}/issues/new?" + urllib.parse.urlencode({"title": title, "body": body}, quote_via=urllib.parse.quote)
    if len(url) > ADDRESS_MAX: raise Refused("too-long", f"{len(url)} characters, more than {ADDRESS_MAX}")
    return url


def send(root, paths, export=None, out=print):
    """Show the preview; refuse on a flag; else print the prefilled-issue address, or write the export file."""
    pv = preview(root, paths)
    out("preview - exactly the text that is sent:")
    out("-----")
    out(pv["text"].rstrip("\n"))
    out("-----")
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
        with os.fdopen(fd, "w", encoding="utf-8") as f: f.write(pv["text"])
        out(f"export file written: {p} (it holds only the text above)")
        return pv
    url = issue_address(pv["module"], pv["title"], pv["body"])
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
    sys.exit(main())
