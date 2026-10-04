#!/usr/bin/env python3
"""Scaffold a new SDD repository from this kit (PLAN-RW-001 KIT-01; REC-AUDIT-002 F-13).

  python3 sdd/tools/sdd_init.py <target-dir> [--name NAME] [--owner OWNER] [--branch BRANCH]

The target must be new, empty, or contain only `.git`. It receives:
  sdd/sdd.toml                    configuration for the tools (every key set, values for the new repository)
  sdd/constitution.md, sdd/specs/<slug>/spec.md, sdd/plan/plan.md, sdd/plan/adr/README.md, sdd/tasks/tasks.md
                                  templates with the header fields and section skeletons the tools expect
  sdd/records/decisions.md, progress.md, standing.md
                                  log headers; progress.md opens with a session:start / session:end pair
  AGENTS.md, README.md, CLAUDE.md with the arrival protocol and generated-status markers (block written here)
  sdd/tools/                      an unmodified copy of status.py, sdd_docs.py, sdd_config.py, sdd_init.py,
                                  test_kit.py, archive_evidence.py and templates/
  .github/workflows/sdd-gate.yml  CI template: records check, generated-docs check, tool tests
  .gitignore
It does not run git: initialize and commit yourself, then `python3 sdd/tools/status.py --check` passes.
Templates live in sdd/tools/templates/ (placeholders @@NAME@@). Standard library only.
"""
import argparse, datetime, os, re, shutil, subprocess, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
TEMPLATES = HERE / "templates"
TOOLS = ["status.py", "sdd_docs.py", "sdd_config.py", "sdd_init.py", "test_kit.py", "archive_evidence.py"]
# template file -> destination (relative to the target); @@SLUG@@ in a destination is replaced too
LAYOUT = {
    "sdd.toml": "sdd/sdd.toml",
    "constitution.md": "sdd/constitution.md",
    "spec.md": "sdd/specs/@@SLUG@@/spec.md",
    "plan.md": "sdd/plan/plan.md",
    "adr-README.md": "sdd/plan/adr/README.md",
    "tasks.md": "sdd/tasks/tasks.md",
    "decisions.md": "sdd/records/decisions.md",
    "progress.md": "sdd/records/progress.md",
    "standing.md": "sdd/records/standing.md",
    "AGENTS.md": "AGENTS.md",
    "README.md": "README.md",
    "CLAUDE.md": "CLAUDE.md",
    "gitignore": ".gitignore",
    "sdd-gate.yml": ".github/workflows/sdd-gate.yml",
}
sys.path.insert(0, str(HERE))
from sdd_docs import BEGIN, END   # the generated-status markers, one definition


def slugify(name):
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s or "project"


def init(target, name=None, owner=None, branch="main", now=None):
    target = Path(target).resolve()
    if target.exists():
        if not target.is_dir(): raise SystemExit(f"{target} exists and is not a directory")
        extra = [p.name for p in target.iterdir() if p.name != ".git"]
        if extra: raise SystemExit(f"{target} is not empty ({', '.join(sorted(extra)[:5])}); sdd_init only scaffolds a new or empty directory")
    name = (name or target.name).strip()
    slug = slugify(name)
    upper = slug.upper()
    now = now or datetime.datetime.now().astimezone()
    values = {
        "@@TITLE@@": name, "@@SLUG@@": slug, "@@UPPER@@": upper, "@@OWNER@@": owner or "Owner",
        "@@CONST_ID@@": f"CONST-{upper}-001", "@@BRANCH@@": branch,
        "@@DATE@@": now.strftime("%Y-%m-%d"), "@@NOW@@": now.strftime("%Y-%m-%d %H:%M %z"),
        "@@STATUS_BLOCK@@": BEGIN + "\n" + END,
    }
    def fill(text):
        for k, v in values.items(): text = text.replace(k, v)
        left = re.findall(r"@@[A-Z_]+@@", text)
        if left: raise SystemExit(f"template placeholder without a value: {left[0]}")
        return text
    written = []
    for src, dst in LAYOUT.items():
        out = target / fill(dst)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(fill((TEMPLATES / src).read_text(encoding="utf-8")), encoding="utf-8")
        written.append(out.relative_to(target).as_posix())
    tools = target / "sdd/tools"; tools.mkdir(parents=True, exist_ok=True)
    for t in TOOLS:
        shutil.copy2(HERE / t, tools / t); written.append(f"sdd/tools/{t}")
    shutil.copytree(TEMPLATES, tools / "templates", ignore=shutil.ignore_patterns("__pycache__"))
    written.append("sdd/tools/templates/")
    # generated status blocks, by the copied tool against the new repository (no bytecode left behind)
    r = subprocess.run([sys.executable, "-B", str(tools / "sdd_docs.py"), "--write"], capture_output=True, text=True,
                       env={**os.environ, "SDD_ROOT": str(target)})
    if r.returncode != 0: raise SystemExit(f"sdd_docs.py --write failed:\n{r.stdout}{r.stderr}")
    return target, written


def main(argv=None):
    ap = argparse.ArgumentParser(description="Scaffold a new SDD repository from this kit.")
    ap.add_argument("target", help="new or empty directory (may contain only .git)")
    ap.add_argument("--name", help="project name (default: the directory name); its slug names the spec directory")
    ap.add_argument("--owner", help="owner and approver named in the headers (default: Owner)")
    ap.add_argument("--branch", default="main", help="working branch for the CI template's push trigger (default: main)")
    a = ap.parse_args(argv)
    target, written = init(a.target, a.name, a.owner, a.branch)
    print(f"scaffolded {target}:")
    for w in written: print("  ", w)
    print("next: git init && git add -A && git commit -m 'sdd: scaffold'; then python3 sdd/tools/status.py --check")
    return 0


if __name__ == "__main__":
    sys.exit(main())
