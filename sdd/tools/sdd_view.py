#!/usr/bin/env python3
"""Read-only view of an SDD repository: one self-contained HTML page generated from its own records.

  python3 <tools>/sdd_view.py [--out PATH]      default PATH: .sdd-view/index.html under the repository root
  (<tools> is .sdd/kit/sdd/tools in a project that installs the kit, sdd/tools in the kit's own repository)

The page shows what `status.py` derives (check summary, task board, gates, open items, sessions and every other
section), the decision log (newest first) and the standing register. It needs no server, sign-in or database, holds
nothing the records do not, and changes nothing: changes keep flowing through the files, agents and pull requests.
Open it locally or publish it with the project's own CI (the kit's sdd-gate template uploads it as an artifact).

Everything taken from the records is escaped; the page carries no script and loads nothing from the network.
Reads SDD_ROOT like status.py. Standard library only, Python 3.10+.
"""
import argparse, datetime, html, os, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import sdd_config

ROOT = sdd_config.ROOT
CFG = sdd_config.CONFIG
SECTION = re.compile(r"^== (.+?) ==$", re.M)

CSS = """
:root{--bg:#fbfbfa;--fg:#1d1d1b;--muted:#6b6b66;--card:#ffffff;--line:#e4e3de;--accent:#2f5d8a;--fail:#b3261e;--warn:#8a5a00;--ok:#2e6b3a}
@media (prefers-color-scheme:dark){:root{--bg:#141413;--fg:#ecebe6;--muted:#a3a29b;--card:#1d1d1b;--line:#33332f;--accent:#8db3dd;--fail:#f2867e;--warn:#e7b85b;--ok:#86c795}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
header{padding:20px 16px 8px;max-width:1200px;margin:0 auto}h1{font-size:22px;margin:0 0 4px}.meta{color:var(--muted);font-size:13px}
.summary{display:flex;gap:10px;flex-wrap:wrap;margin:12px 0}.pill{border:1px solid var(--line);border-radius:999px;padding:3px 10px;font-size:13px;background:var(--card)}
.pill.fail{color:var(--fail);border-color:var(--fail)}.pill.warn{color:var(--warn);border-color:var(--warn)}.pill.ok{color:var(--ok);border-color:var(--ok)}
nav{max-width:1200px;margin:0 auto;padding:0 16px 8px;display:flex;flex-wrap:wrap;gap:6px}nav a{font-size:13px;color:var(--accent);text-decoration:none;border:1px solid var(--line);border-radius:6px;padding:2px 8px;background:var(--card)}
main{max-width:1200px;margin:0 auto;padding:8px 16px 40px}section{background:var(--card);border:1px solid var(--line);border-radius:10px;margin:12px 0;padding:12px 16px}
h2{font-size:16px;margin:0 0 8px}pre{margin:0;white-space:pre-wrap;word-break:break-word;font:12.5px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.l-fail{color:var(--fail);font-weight:600}.l-warn{color:var(--warn)}table{border-collapse:collapse;width:100%;font-size:13px}
th,td{text-align:left;vertical-align:top;border-top:1px solid var(--line);padding:6px 8px}th{color:var(--muted);font-weight:600}
td.id{white-space:nowrap;font-family:ui-monospace,Menlo,monospace}.md h3{font-size:15px;margin:14px 0 6px}.md ul{margin:4px 0 8px 18px;padding:0}
.md code,td code{font-family:ui-monospace,Menlo,monospace;font-size:12.5px}.md,td{overflow-wrap:anywhere}.scroll{overflow-x:auto}footer{color:var(--muted);font-size:12px;text-align:center;padding:0 16px 24px}
"""


def esc(t): return html.escape(t, quote=True)


def inline(t):
    """Markdown inline subset on escaped text: `code`, then **bold** outside code spans, so tags always nest."""
    out = []
    for k, piece in enumerate(re.split(r"`([^`]+)`", t)):
        if k % 2: out.append(f"<code>{esc(piece)}</code>")
        else: out.append(re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", esc(piece)))
    return "".join(out)


def cells(line):
    """Cells as the shared parser reads them (sdd_config.cells, REC-AUDIT-004 F-106), '\\|' shown as '|'."""
    return [c.replace("\\|", "|") for c in sdd_config.cells(line)]


def markdown(text):
    """A small, safe Markdown subset for the register: headings, bullets, tables, paragraphs (frontmatter dropped)."""
    text = re.sub(r"\A---\n.*?\n---\n", "", text, flags=re.S)
    out, lines, i = [], text.splitlines(), 0
    while i < len(lines):
        line = lines[i]
        if line.startswith("|"):
            rows = []
            while i < len(lines) and lines[i].startswith("|"):
                if not re.fullmatch(r"\|[\s:|-]+\|?", lines[i].strip()): rows.append(cells(lines[i]))
                i += 1
            if rows:
                head, body = rows[0], rows[1:]
                out.append('<div class="scroll"><table><tr>' + "".join(f"<th>{inline(c)}</th>" for c in head) + "</tr>"
                           + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in body) + "</table></div>")
            continue
        m = re.match(r"(#{1,6})\s+(.*)", line)
        if m: out.append(f"<h3>{inline(m.group(2))}</h3>")
        elif line.startswith(("- ", "* ")):
            items = []
            while i < len(lines) and lines[i].startswith(("- ", "* ")):
                items.append(f"<li>{inline(lines[i][2:])}</li>"); i += 1
            out.append("<ul>" + "".join(items) + "</ul>"); continue
        elif line.strip(): out.append(f"<p>{inline(line)}</p>")
        i += 1
    return "\n".join(out)


def status_text():
    """(text, crashed): status.py's report, and whether it died (exit code, traceback or timeout) instead of reporting."""
    env = {**os.environ, "SDD_ROOT": str(ROOT), "GIT_OPTIONAL_LOCKS": "0", "PYTHONIOENCODING": "utf-8"}   # the page keeps the real letters
    try:
        r = subprocess.run([sys.executable, "-B", str(HERE / "status.py")], capture_output=True, text=True, encoding="utf-8", env=env, timeout=300)
    except subprocess.TimeoutExpired:
        return "\n== status.py stderr ==\nstatus.py did not finish within 300 s", True
    crashed = r.returncode != 0 or "Traceback (most recent call last)" in r.stderr
    return r.stdout + (("\n== status.py stderr ==\n" + r.stderr) if r.stderr.strip() else ""), crashed


def sections(text):
    marks = list(SECTION.finditer(text))
    return [(m.group(1), text[m.end():marks[k + 1].start() if k + 1 < len(marks) else len(text)].strip("\n")) for k, m in enumerate(marks)]


def pre(body):
    rows = []
    for line in body.splitlines():
        cls = "l-fail" if re.search(r"\bFAIL\b", line) else "l-warn" if line.lstrip().startswith("WARNING") else ""
        rows.append(f'<span class="{cls}">{esc(line)}</span>' if cls else esc(line))
    return "<pre>" + "\n".join(rows) + "</pre>"


def decisions_table(limit=None):
    path = ROOT / CFG["paths"]["decisions"]
    rows = [cells(l) for l in path.read_text(encoding="utf-8").splitlines() if l.startswith("| DEC-")] if path.is_file() else []
    rows = rows[::-1][:limit] if limit else rows[::-1]
    if not rows: return "<p>No decisions recorded yet.</p>"
    body = []
    for c in rows:
        c = c + [""] * (5 - len(c))
        title = re.match(r"\*\*(.+?)\*\*", c[2])
        rest = c[2][title.end():].strip() if title else c[2]
        body.append(f'<tr><td class="id">{esc(c[0])}</td><td class="id">{esc(c[1][:16])}</td>'
                    f'<td>{"<strong>" + esc(title.group(1)) + "</strong><br>" if title else ""}{inline(rest[:600])}{"…" if len(rest) > 600 else ""}</td>'
                    f"<td>{inline(c[3])}</td></tr>")
    return '<div class="scroll"><table><tr><th>Id</th><th>Time</th><th>Decision</th><th>By</th></tr>' + "".join(body) + "</table></div>"


def slug(t): return re.sub(r"[^a-z0-9]+", "-", t.lower()).strip("-") or "section"


def render(now=None):
    """(page, ok): ok is False when status.py crashed or printed no check summary (L6, review 6051592185)."""
    now = now or datetime.datetime.now().astimezone()
    text, crashed = status_text()
    secs = sections(text)
    summary = next((b for t, b in secs if t == "Check summary"), "")
    fails = re.search(r"(\d+) failure\(s\), (\d+) warning\(s\)", summary)
    nf, nw = (int(fails.group(1)), int(fails.group(2))) if fails else (None, None)
    head = next((l for l in text.splitlines() if l.startswith("branch:")), "")
    name = CFG["project"]["name"] or ROOT.name
    ok = not crashed and nf is not None
    pills = ([f'<span class="pill {"fail" if nf else "ok"}">{nf} failure(s)</span>', f'<span class="pill {"warn" if nw else "ok"}">{nw} warning(s)</span>']
             if ok else ['<span class="pill fail">status.py failed: no check summary (see its output below)</span>'])
    # status.py prints the kit's off state above its first heading, which sections() leaves out (audit KO-2)
    first_mark = SECTION.search(text)
    off = re.search(r"^kit off since .*", text[:first_mark.start() if first_mark else len(text)], re.M)
    if off: pills.append(f'<span class="pill warn">{esc(off.group(0))}</span>')
    pills.append(f'<span class="pill">approver: {esc(CFG["roles"]["approver"] or "not set")}</span>')
    pills.append(f'<span class="pill">GOD holders: {esc(", ".join(CFG["roles"]["god"]) or "none")}</span>')
    first = ("Check summary", "Task board", "Open items", "Gate verdicts", "Sessions and direction")   # what a reader wants first
    titles = [t for t, _ in secs]
    lead = [t for f in first for t in titles if t.startswith(f)]
    order = lead + [t for t in titles if t not in lead]
    body_by = dict(secs)
    nav = ['<a href="#decisions">Decisions</a>', '<a href="#register">Standing register</a>'] + [f'<a href="#{slug(t)}">{esc(t)}</a>' for t in order]
    parts = [f'<section id="{slug(t)}"><h2>{esc(t)}</h2>{pre(body_by[t])}</section>' for t in order if t in body_by]
    standing = ROOT / CFG["paths"]["standing"]
    reg = markdown(standing.read_text(encoding="utf-8")) if standing.is_file() else "<p>No standing register.</p>"
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(name)} — SDD view</title><style>{CSS}</style></head>
<body><header><h1>{esc(name)}</h1>
<div class="meta">Read-only view generated {esc(now.strftime("%Y-%m-%d %H:%M %z"))} from the records · {esc(head)}</div>
<div class="summary">{"".join(pills)}</div></header>
<nav>{"".join(nav)}</nav>
<main>
{"".join(parts[:len(lead)])}
<section id="decisions"><h2>Decisions (newest first)</h2>{decisions_table()}</section>
<section id="register" class="md"><h2>Standing register — what is in force</h2>{reg}</section>
{"".join(parts[len(lead):])}
</main>
<footer>Generated by {esc(sdd_config.TOOLS_REL)}/sdd_view.py. The records under sdd/records are the authority; this page changes nothing.</footer>
</body></html>
""", ok


def main(argv=None):
    ap = argparse.ArgumentParser(prog=f"python3 {sdd_config.TOOLS_REL}/sdd_view.py",
                                 description="Generate the read-only HTML view of this SDD repository.")
    ap.add_argument("--out", default=str(ROOT / ".sdd-view" / "index.html"), help="output file (default: .sdd-view/index.html)")
    a = ap.parse_args(argv)
    out = Path(a.out); out.parent.mkdir(parents=True, exist_ok=True)
    page, ok = render()
    out.write_text(page, encoding="utf-8")
    print(f"wrote {out}")
    if not ok: print("status.py failed: the page shows its output, not a check summary", file=sys.stderr)
    return 0 if ok else 1


if __name__ == "__main__":
    sdd_config.show_each_letter()
    sys.exit(main())
