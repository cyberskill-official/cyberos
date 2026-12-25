#!/usr/bin/env python3
"""Set up the SDD kit in a repository, ask for its project values, and verify them.

  python3 <tools>/sdd_init.py init <new-dir> [values]      scaffold a new or empty directory (may hold only .git
                                                           and .sdd)
  python3 <tools>/sdd_init.py adopt <repo> [values]        add the kit to an existing repository: no existing file is
                                                           changed; a kit file whose path is taken is written beside it
  python3 <tools>/sdd_init.py configure [<repo>] [values]  ask for every project value missing from sdd/sdd.toml and
                                                           write it (a repository set up with an older kit)
  python3 <tools>/sdd_init.py verify [<repo>] [--github OWNER/REPO]
                                                           check the project values; with --github also that each
                                                           GitHub login exists and has access to the repository
  python3 <tools>/sdd_init.py undo <repo> [--force]         remove what init or adopt wrote, as its setup record
                                                           (.sdd/setup.json) lists it, and check that the tree matches
                                                           the tree before setup; a written file that changed since is
                                                           a refusal unless --force
  <tools> is .sdd/kit/sdd/tools in a project that installs the kit (sdd/kit.py install), and sdd/tools in the kit's
  own repository and in a project with a vendored copy; `--help` shows the path of the copy you run.
  values: --name --owner --approver --evidence-reviewer --god --approvers --exempt-authors --branch --impl-dir
          --migrations --legacy-tip  (lists comma-separated; "none" for an empty list, "any" for approvers = any
          non-author); --no-input never prompts
  (the form `sdd_init.py <new-dir> --name … --owner …` still works and means `init`)

The project values are those no repository can inherit from another: who owns the project, who signs the gate
verdicts, who reviews evidence, who holds the GOD role, whose GitHub approvals count, whose pull requests are exempt
from approval, the working branch and the implementation directories. When a terminal is attached each missing value
is asked for; a default is offered only where it comes from the repository itself (its directory name, current branch
or last commit), never from another project. Without a terminal (or with --no-input) a missing value is an error that
names the flag to pass. Every command ends by verifying the configuration: missing or invalid values are listed and
the command exits 1. `status.py --check` runs the same verification on every run, so CI catches a later change.

Written by init and adopt:
  sdd/sdd.toml                    configuration for the tools (every project value set)
  sdd/constitution.md, sdd/specs/<slug>/spec.md, sdd/plan/plan.md, sdd/plan/adr/README.md, sdd/tasks/tasks.md
                                  templates with the header fields and section skeletons the tools expect
  sdd/records/decisions.md, progress.md, standing.md
                                  log headers; progress.md opens with a session:start / session:end pair
  AGENTS.md, README.md, CLAUDE.md with the arrival protocol and generated-status markers (adopt writes the kit's
                                  AGENTS.md and README.md under sdd/ when the repository already has its own)
  sdd/kit.py                      run from an installed release: the installer, with that release pinned under [kit]
                                  in sdd.toml; the tools stay in the git-ignored .sdd/kit/ (DEC-105, DEC-108), and
                                  .github/workflows/kit-update.yml proposes newer releases
  sdd/tools/                      run from the kit's own repository instead: an unmodified copy of the kit's tools
                                  (sdd_view.py: the read-only view) and templates/ (the vendored form, for its tests)
  .github/workflows/sdd-gate.yml, review-evidence.yml, review-evidence-rerun.yml
                                  CI: records check, generated-docs check, tool tests; the approval check that reads
                                  [review] from the base branch
  .gitignore
init and adopt follow the install contract (install_contract.py, REQ-INST-01 to -03). Before any write, they print the
setup report. The report gives the case, the tree hash, every path with its action, the refusals and the undo command.
A refusal writes nothing. Without a refusal, they write exactly the listed paths. They write the setup record,
.sdd/setup.json, before the other paths. While the record of an earlier setup is there, they refuse: run its undo first.
It does not run git: commit yourself (an installed project runs `python3 sdd/kit.py install` first), then
`python3 <tools>/status.py --check` passes. Standard library only.
"""
import argparse, contextlib, datetime, hashlib, json, os, re, shlex, subprocess, sys
from pathlib import Path, PurePosixPath
sys.dont_write_bytecode = True   # before the modules below: an undo by the repository's own copy must not make a __pycache__ there

HERE = Path(__file__).resolve().parent
KIT_ROOT = HERE.parents[1]
TEMPLATES = HERE / "templates"
TOOLS = ["status.py", "sdd_docs.py", "sdd_config.py", "sdd_init.py", "test_kit.py", "archive_evidence.py", "review_evidence.py",
         "sdd_view.py", "records_archive.py", "records_grammar.py", "governed_paths.py", "sdd_note.py", "install_contract.py"]   # records_archive.py: the records diet's archiver (DEC-155); records_grammar.py: the row tokens; governed_paths.py: decides a dangerous pull request of the agent account (REQ-MERGE-01, T-MERGE01-04); sdd_note.py: module-improvement notes (REQ-NOTE-01, T-NOTE01-02); install_contract.py: the setup report and the undo (REQ-INST-01, T-INST01-01)
WORKFLOWS = ["review-evidence.yml", "review-evidence-rerun.yml"]   # copied from the kit repository's .github/workflows
INSTALLER, SIGNER = "kit.py", "kit-signer.pub"   # committed into an installed project as sdd/kit.py; the release signer key
# CI step of an installed project: the kit pinned on the base branch, by the base branch's installer, on a pull request
# (the pin on the base branch keeps a pull request from swapping the tools that judge it, DEC-105); its own otherwise,
# and on the pull request that adopts the kit, whose base has no installer yet
KIT_STEP = """      - name: The base is the working branch (a pull request against another branch, retargeted later, keeps no green check)
        if: github.event_name == 'pull_request'
        env:
          BASE_REF: ${{ github.base_ref }}
        run: test "$BASE_REF" = "@@BRANCH@@" || { echo "::error::base is $BASE_REF, not @@BRANCH@@"; exit 1; }
      - name: Install the pinned SDD kit (the base branch's pin and installer on a pull request)
        env:
          SDD_KIT_TOKEN: ${{ secrets.SDD_KIT_TOKEN }}
          GITHUB_TOKEN: ${{ github.token }}
          BASE: ${{ github.event.pull_request.base.sha }}
        run: |
          set -euo pipefail
          src=.
          if [ -n "$BASE" ] && git cat-file -e "$BASE:sdd/kit.py" 2>/dev/null; then
            src="$RUNNER_TEMP/kit-base"; mkdir -p "$src/sdd"
            git show "$BASE:sdd/kit.py" > "$src/sdd/kit.py"
            git show "$BASE:sdd/sdd.toml" > "$src/sdd/sdd.toml"
          fi
          python3 -I "$src/sdd/kit.py" install --root . --config "$src/sdd/sdd.toml"
"""
# the gate's header comment, true to what each form runs
GATE_HEADER_INSTALLED = """\
# SDD gate (written by sdd_init.py from the installed SDD kit): installs the kit release pinned under [kit] in
# sdd/sdd.toml (on a pull request, the base branch's pin and installer; on the pull request that adopts the kit, its
# own), then runs the records check, the generated-docs check and the read-only view. The kit's tool tests ran before
# the release was signed, so none run here. It reads the secret SDD_KIT_TOKEN (a read-only token for the kit package only;
# not needed when the package is public).
"""
GATE_HEADER_VENDORED = """\
# SDD gate (written by sdd_init.py from a vendored copy of the SDD kit under sdd/tools): records check, generated
# status blocks, the kit's tool tests and the read-only view. It reads no secret.
"""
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
# adopt: where a kit file goes when the repository already has a file at its path ("" = leave it out and say so)
ADOPT_ASIDE = {"AGENTS.md": "sdd/AGENTS.md", "README.md": "sdd/README.md", "CLAUDE.md": "", ".gitignore": ""}
sys.path.insert(0, str(HERE))
from sdd_docs import BEGIN, END   # the generated-status markers, one definition
import sdd_config
import install_contract

# The values asked for. kind: text | names | logins | any_logins | ref | dir | sha | int | path | lines
# (names/logins are lists; "none" = [], and for any_logins "any" = []). `modes` = the commands that ask for it; the
# others derive it from the kit's own layout (configure asks for every missing key, whatever it is).
FIELDS = {
    "project.name": ("name", "Project name", "text", ("init", "adopt")),
    "project.owner": ("owner", "Owner (adopts the constitution, owns the decision log)", "text", ("init", "adopt")),
    "roles.approver": ("approver", "Designated approver (signs the Gate 1 and Gate 2 verdicts)", "text", ("init", "adopt")),
    "roles.evidence_reviewer": ("evidence_reviewer", "Evidence reviewer (the second person at the gates; should not be the approver)", "text", ("init", "adopt")),
    "roles.god": ("god", "GOD role holders (names, comma-separated; 'none' if nobody holds it)", "names", ("init", "adopt")),
    "review.approvers": ("approvers", "GitHub logins whose approval counts (comma-separated; 'any' = any account other than the author)", "any_logins", ("init", "adopt")),
    "review.approval_optional_authors": ("exempt", "GitHub logins whose pull requests merge without an approval (comma-separated; 'none' = nobody)", "logins", ("init", "adopt")),
    "implementation.branch": ("branch", "Working branch (pull requests target it; the CI push trigger)", "ref", ("init", "adopt")),
    "implementation.dir": ("impl_dir", "Implementation directory ('.' for the whole repository, 'none' if there is none yet)", "dir_root", ("init", "adopt")),
    "implementation.migrations": ("migrations", "Database migrations directory ('none' if there are none)", "dir", ("init", "adopt")),
    "implementation.schema_snapshot": ("schema_snapshot", "Schema dump compared between releases ('none' if there is none)", "text_or_none", ()),
    "ids.package_prefix": ("package_prefix", "Work-package id prefix (the kit's own is SDD)", "prefix", ()),
    "repository.legacy_tip": ("legacy_tip", "Last commit before SDD; the secret scan starts after it ('none' scans the whole history)", "sha", ("adopt",)),
    "repository.default_branch_note": ("default_branch_note", "Note added to the default-branch warning ('none' for no note)", "text_or_none", ()),
    "paths.spec": ("spec", "Specification file (its 'Still open:' paragraph is shown with the open items)", "path", ()),
    "custody.baselines": ("baselines", "Frozen accepted records are [[custody.baselines]] tables you add by hand; type 'none' to record that there are none yet", "none_only", ()),
    "enforcement.from_prg": ("from_prg", "First progress row (PRG number) held to the ledger conventions", "int", ()),
    "enforcement.from_dec": ("from_dec", "First decision row (DEC number) held to the ledger conventions", "int", ()),
    "evidence.manifest": ("manifest", "Manifest of stored test reports ('none' if reports are not stored yet)", "path_or_none", ()),
    "evidence.from_prg": ("evidence_from_prg", "First progress row from which listed packages must cite a stored report", "int", ()),
    "evidence.packages": ("packages", "Work packages whose completions must cite a stored report (comma-separated; 'none')", "lines", ()),
    "docs.targets": ("targets", "Files carrying the generated status block (comma-separated)", "paths", ()),
    "docs.constitution_id": ("constitution_id", "Constitution id (CONST-<KEY>-001)", "text", ()),
    "docs.database_label": ("database_label", "Label of the generated database line ('none' omits the line)", "text_or_none", ()),
    "docs.database_note": ("database_note", "Note on the database line ('none' for no note)", "text_or_none", ()),
}
BY_NAME = {f[0]: key for key, f in FIELDS.items()}
FLAGS = {"name": "--name", "owner": "--owner", "approver": "--approver", "evidence_reviewer": "--evidence-reviewer",
         "god": "--god", "approvers": "--approvers", "exempt": "--exempt-authors", "branch": "--branch",
         "impl_dir": "--impl-dir", "migrations": "--migrations", "legacy_tip": "--legacy-tip",
         "schema_snapshot": "--schema-snapshot", "package_prefix": "--package-prefix"}


class Invalid(ValueError):
    pass


def slugify(name):
    s = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
    return s or "project"


def git_out(root, *args):
    try:
        r = sdd_config.run_git(root, *args, timeout=30)
        return sdd_config.git_text(r.stdout, "replace").strip() if r.returncode == 0 else ""
    except Exception:
        return ""


def parse(kind, raw, root=None):
    """The value of one answer or flag, or Invalid with the reason."""
    raw = (raw or "").strip()
    none = raw.casefold() == "none"
    def items(): return [] if none or not raw else [x.strip() for x in raw.split(",") if x.strip()]
    if kind == "text":
        if not raw: raise Invalid("an answer is needed")
        return raw
    if kind == "text_or_none": return "" if none else raw
    if kind == "names":
        if not raw: raise Invalid("name them, or answer 'none'")
        return items()
    if kind in ("logins", "any_logins"):
        if not raw: raise Invalid("list the logins, or answer " + ("'any'" if kind == "any_logins" else "'none'"))
        if kind == "any_logins" and raw.casefold() == "any": return []
        if kind == "any_logins" and none: raise Invalid("'none' would let nobody approve; answer 'any' for any account other than the author")
        bad = [x for x in items() if not sdd_config.LOGIN.fullmatch(x)]
        if bad: raise Invalid(f"not a GitHub login: {', '.join(bad)}")
        return items()
    if kind == "ref":
        if not raw: raise Invalid("an answer is needed")
        if not re.fullmatch(r"[A-Za-z0-9._/-]+", raw) or ".." in raw or raw.startswith(("-", "/")) or raw.endswith(("/", ".lock")):
            raise Invalid(f"not a valid branch name: {raw}")
        return raw
    if kind == "prefix":
        if not re.fullmatch(r"[A-Z][A-Z0-9]*", raw): raise Invalid("an upper-case id such as SDD")
        return raw
    if kind in ("dir", "dir_root", "path", "path_or_none"):
        if kind != "path" and none: return ""
        if not raw: raise Invalid("an answer is needed" + ("" if kind == "path" else ", or 'none'"))
        if raw.startswith(("/", "\\")) or re.match(r"[A-Za-z]:", raw) or ".." in re.split(r"[/\\]", raw):
            raise Invalid(f"{raw}: give a path inside the repository, without a leading / or '..'")
        rel = PurePosixPath(raw.replace("\\", "/")).as_posix()   # "./src/" -> "src" (nit D, review 6044508782)
        if rel in ("", "."):
            if kind == "dir_root": return "."   # the whole repository is the implementation (DEC-115)
            raise Invalid("give a directory inside the repository, not its root")
        if kind in ("dir", "dir_root") and {".git", ".sdd"} & {x.casefold() for x in PurePosixPath(rel).parts}:   # the undo never removes there (review L-6)
            raise Invalid(f"{rel} is in .git or .sdd; give another directory")
        if root is not None:   # init passes no root: its directories are created with the scaffold
            p = Path(root) / rel
            try: p.resolve().relative_to(Path(root).resolve())
            except ValueError: raise Invalid(f"{rel} leads outside the repository (a symbolic link?)")
            if kind in ("dir", "dir_root") and not p.is_dir(): raise Invalid(f"{rel} is not a directory of this repository (create it first, or answer 'none')")
            if kind in ("path", "path_or_none") and not p.is_file(): raise Invalid(f"{rel} does not exist")
        return rel
    if kind == "sha":
        if none: return ""
        if not re.fullmatch(r"[0-9a-f]{7,40}", raw): raise Invalid("not a commit id (or 'none')")
        if root is not None and (Path(root) / ".git").exists() and not git_out(root, "rev-parse", "-q", "--verify", raw + "^{commit}"):
            raise Invalid(f"{raw} is not a commit of this repository")
        repo = root is not None and (Path(root) / ".git").exists()
        full = git_out(root, "rev-parse", "-q", "--verify", "--end-of-options", raw + "^{commit}") if repo else raw
        if repo and len(raw) < 40:   # objects only, never refs: the prefix must name exactly one commit, and no ref (any
            # namespace) may resolve the name elsewhere (nit a, review 6059142156; nit b, review 6063180672)
            objs = git_out(root, "rev-parse", f"--disambiguate={raw}").split()
            commits = [o for o in objs if git_out(root, "cat-file", "-t", o) == "commit"]
            if len(commits) != 1 or full != commits[0]:
                raise Invalid(f"{raw} does not name exactly one commit, or is also a ref name - give the full 40-digit commit id")
        if not re.fullmatch(r"[0-9a-f]{40}", full or ""): raise Invalid("a full 40-digit commit id is needed here")   # nit d, review 6057732754
        return full
    if kind == "int":
        if not re.fullmatch(r"[1-9][0-9]*", raw): raise Invalid("a positive row number is needed")
        return int(raw)
    if kind == "none_only":
        if not none: raise Invalid("add the [[custody.baselines]] tables by hand, or answer 'none'")
        return []
    if kind == "lines": return items()
    if kind == "paths":
        if not raw: raise Invalid("name at least one file")
        return items()
    raise Invalid(f"unknown kind {kind}")


def shown(v):
    if isinstance(v, list): return ", ".join(v) if v else "none"
    return "none" if v == "" else str(v)


def collect(names, given, defaults, root, interactive, ask=input, out=print):
    """Values for `names` (field names): a given flag is checked, otherwise the user is asked (when interactive) with a
    derived default offered; without a terminal a missing value is an error naming its flag."""
    values, errors = {}, []
    for n in names:
        key = BY_NAME[n]; _, question, kind, _ = FIELDS[key]
        if given.get(n) is not None:
            try: values[n] = parse(kind, given[n], root); continue
            except Invalid as e:
                if not interactive: errors.append(f"{FLAGS.get(n, n)} {given[n]!r}: {e}"); continue
                out(f"  {FLAGS.get(n, n)} {given[n]!r}: {e}")
        if interactive:
            d = defaults[n][0] if n in defaults else None
            while True:
                try: a = ask(f"{question}{f' [{shown(d)}]' if d is not None else ''}: ")
                except EOFError: raise SystemExit(f"\ninput ended before {key} was answered; pass {FLAGS.get(n, 'it in sdd/sdd.toml')} or run again")
                if not a.strip() and n in defaults: values[n] = d; break
                try: values[n] = parse(kind, a, root); break
                except Invalid as e: out(f"  {e}")
        elif n in defaults:
            values[n], source = defaults[n]; out(f"  {key} = {shown(values[n])} ({source}; pass {FLAGS.get(n, '')} to change it)")
        else:
            errors.append(f"{key} is needed: " + (f"pass {FLAGS[n]}" if n in FLAGS else "set it in sdd/sdd.toml") + " (or run with a terminal to be asked)")
    if errors: raise SystemExit("missing or invalid project values:\n  " + "\n  ".join(errors))
    return values


def toml_value(v):
    if isinstance(v, bool): return "true" if v else "false"
    if isinstance(v, int): return str(v)
    if isinstance(v, list): return "[" + ", ".join(toml_value(x) for x in v) + "]"
    return json.dumps(v, ensure_ascii=False)   # a JSON string is a TOML basic string


def render(text, values):
    for k, v in values.items(): text = text.replace(k, v)
    left = re.findall(r"@@[A-Z_]+@@", text)
    if left: raise SystemExit(f"template placeholder without a value: {left[0]}")
    return text


def stamped(text, release):
    """A workflow's text with the kit stamp as its first line (audit4-F132): the pinned release in the installed form;
    in the vendored form the release this source tree declares (sdd/tools/kit-version), or "source" without one."""
    if release: version = release["version"]
    else:
        try: version = (HERE / "kit-version").read_text(encoding="utf-8").strip() or "source"
        except OSError: version = "source"
    return sdd_config.SCAFFOLD_STAMP.format(version=version) + "\n" + text


def running_release():
    """The release this copy of the kit was installed from ({package, version, sha256, signer}), or None when it runs
    from source (the kit's own repository), which scaffolds a vendored copy of the tools instead."""
    marker = KIT_ROOT / ".installed"   # written by kit.py install into <project>/.sdd/kit/
    if not (KIT_ROOT.name == "kit" and KIT_ROOT.parent.name == ".sdd" and marker.is_file()): return None
    m = json.loads(marker.read_text(encoding="utf-8"))
    return {"package": m["package"], "version": m["version"], "sha256": m["sha256"],
            "signer": (HERE / SIGNER).read_text(encoding="utf-8").strip()}


def placeholders(v, slug, targets, now, release=None):
    upper = slug.upper()
    return {
        "@@TOOLS@@": ".sdd/kit/sdd/tools" if release else "sdd/tools",
        "@@KIT_PERMS@@": "  packages: read\n" if release else "", "@@KIT_STEP@@": KIT_STEP if release else "",
        "@@GATE_HEADER@@": GATE_HEADER_INSTALLED if release else GATE_HEADER_VENDORED,
        "@@TITLE@@": v["name"], "@@SLUG@@": slug, "@@UPPER@@": upper, "@@OWNER@@": v["owner"],
        "@@CONST_ID@@": f"CONST-{upper}-001", "@@BRANCH@@": v["branch"],
        "@@APPROVER@@": json.dumps(v["approver"], ensure_ascii=False)[1:-1],
        "@@EVIDENCE_REVIEWER@@": json.dumps(v["evidence_reviewer"], ensure_ascii=False)[1:-1],
        "@@GOD@@": toml_value(v["god"]), "@@APPROVERS@@": toml_value(v["approvers"]), "@@EXEMPT@@": toml_value(v["exempt"]),
        "@@IMPL_DIR@@": v["impl_dir"], "@@MIGRATIONS@@": v["migrations"], "@@LEGACY_TIP@@": v.get("legacy_tip", ""),
        "@@TARGETS@@": toml_value(targets),
        "@@DATE@@": now.strftime("%Y-%m-%d"), "@@NOW@@": now.strftime("%Y-%m-%d %H:%M %z"),
        "@@STATUS_BLOCK@@": BEGIN + "\n" + END,
    }


def asked(mode): return [FIELDS[k][0] for k in FIELDS if mode in FIELDS[k][3]]


def derived_defaults(mode, target):
    """{field: (value, where it comes from)}: only what the target itself shows, never another project's value."""
    d = {"name": (target.name, "the directory name")}
    if (target / ".git").exists():
        cur = git_out(target, "symbolic-ref", "-q", "--short", "HEAD")
        if cur: d["branch"] = (cur, "the repository's current branch")
    if mode == "init":
        d.update(impl_dir=("", "a new directory has no implementation yet"), migrations=("", "a new directory has no migrations yet"))
    else:
        head = git_out(target, "rev-parse", "-q", "--verify", "HEAD")
        d["legacy_tip"] = (head, "the repository's last commit") if head else ("", "the repository has no commit")
    return d


def installed_text(text):
    """A template's commands as an installed project runs them: the tools come from .sdd/kit/, never from the tree."""
    text = text.replace("`sdd/tools/` — ", "`.sdd/kit/sdd/tools/` (the installed kit: `python3 sdd/kit.py install` fetches the release pinned under [kit] in `sdd/sdd.toml` and verifies it; never committed) — ")
    return text.replace("python3 sdd/tools/", "python3 .sdd/kit/sdd/tools/")


def undo_command(target):
    """The undo command a setup report names (install contract, REQ-INST-03)."""
    return f"python3 {shlex.quote(str(HERE / 'sdd_init.py'))} undo {shlex.quote(str(target))}"


def own_branch(text, names, branch):
    """`text` of the kit repository's review-evidence.yml, with the project's working branch `branch` in place of the
    kit repository's names `names` (sdd_config.working_branches). First, each list of all the names becomes `branch`.
    The separator of a list is ", ", "|" or " or ". Then each other instance of the first name becomes `branch`. So an
    alias of the kit repository (DEC-453, step 2) does not go into the project's copy. Only a whole name is replaced:
    a name inside a longer name (main in maintainer or main-fixture) stays (review 6074616562, L1). Each line that names
    DEFAULT_BRANCH goes out of the copy: the check of the base against the repository's default branch is for the
    kit repository's two names, and the project's copy checks its one branch by name (review M-new-1)."""
    text = "".join(l for l in text.splitlines(keepends=True) if "DEFAULT_BRANCH" not in l)
    if not names: return text
    whole = lambda t: rf"(?:(?<=origin/)|(?<![\w/-])){re.escape(t)}(?![\w/-])"   # a ref origin/<name> too
    for sep in (", ", "|", " or "):
        text = re.sub(whole(sep.join(names)), lambda m: branch, text)
    return re.sub(whole(names[0]), lambda m: branch, text)


def status_step(target):
    """The last step of a setup as a command: it writes the generated status blocks."""
    return f"SDD_ROOT={shlex.quote(str(target))} python3 {shlex.quote(str(HERE / 'sdd_docs.py'))} --write"


def docs_step(target, flag=None):
    """Run sdd_docs.py of this kit against `target` (no bytecode left behind). Without a flag it prints the status block."""
    return subprocess.run([sys.executable, "-B", str(HERE / "sdd_docs.py"), *([flag] if flag else [])], capture_output=True, text=True, encoding="utf-8",
                          env={**os.environ, "SDD_ROOT": str(target), "PYTHONIOENCODING": "utf-8"})


def with_block(data, block):
    """The bytes of a planned file after `sdd_docs.py --write` puts `block` in it (the same replacement, in memory)."""
    text, (begin, end) = data.decode("utf-8"), (block.splitlines()[0], block.splitlines()[-1])
    if begin not in text or end not in text: return data
    return (text[: text.index(begin)] + block + text[text.index(end) + len(end):]).replace("\n", os.linesep).encode("utf-8")


def first_refusals(target, mode, case):
    """[(code, detail)]: the refusals that need no project value. `scaffold` looks for them before it asks for the values.
    It looks again under the lock, because another setup can finish while a person answers."""
    if (target.exists() or target.is_symlink()) and not target.is_dir(): return [("not-a-directory", str(target))]
    if mode == "adopt" and not target.is_dir(): return [("not-a-directory", f"{target} does not exist; use `sdd_init.py init` for a new one")]
    record = target / install_contract.RECORD
    if not install_contract.record_refusal(target) and os.path.lexists(record):   # INST-1
        undo = f"run the undo, `{undo_command(target)}`, then run {mode} again. "
        if case != "bluefield":   # with its files kept, the directory is not empty, so only adopt can go on
            return [("record-exists", undo + f"To keep the files of the earlier setup, delete {record}, then run adopt. That setup has no undo from then on")]
        left = install_contract.unfinished(target)
        if left and docs_step(target, "--check").returncode != 0:   # it passes: a person did the last step (review L-4)
            if left == "whole":   # every file is there, but the setup stopped before its last step (review L-3)
                return [("record-exists", undo + f"To keep that setup, do its last step, `{status_step(target)}`, then run `sdd_init.py verify`")]
            return [("record-exists", undo + "The record does not show that sdd/sdd.toml is complete. To keep the files as they are,"
                     f" delete {record}, then repair sdd/sdd.toml until `sdd_init.py verify` passes, then run `{status_step(target)}`. That setup has no undo from then on")]
    if mode == "init" and case != "greenfield":
        extra = sorted(p.name for p in target.iterdir() if p.name not in install_contract.OUTSIDE_TREE)
        return [("not-empty", f"{target} holds {', '.join(extra[:5]) or 'sdd/sdd.toml'}")]
    if mode == "adopt" and case == "bluefield": return [("set-up-already", str(target / "sdd/sdd.toml"))]
    return []


def take_lock(held, target, mode, report):
    """Hold the lock of `target` until `held` closes, then look for the first refusals again; a refusal stops the setup."""
    try:
        held.enter_context(install_contract.setup_lock(target))
        report.case = install_contract.detect_case(target)
        report.refusals += first_refusals(target, mode, report.case)
    except install_contract.Undone as e: report.refuse(e.code, e.detail)
    if report.refusals: raise SystemExit(report.render())


def scaffold(target, mode, values=None, now=None, interactive=False, ask=input, out=print, release=False):
    """init or adopt `target` through the install contract (install_contract.py, T-INST01-01): detect the case, show the
    setup report before any write, write nothing on a refusal, record the tree before writing, then write exactly the
    listed paths. Returns (target, written, aside, skipped). `values` maps field names to answers (strings, as on the
    command line) or to final values (lists for lists). `release` ({package, version, sha256, signer}) pins the kit
    release the project installs (default: the release this copy runs from); None, or a copy running from source,
    writes a vendored copy of the tools instead."""
    release = running_release() if release is False else release
    target = Path(target).resolve()
    try:
        case = install_contract.detect_case(target)
        # refusals that need no project value come first, so nobody is asked for values that a refusal then throws away
        first = first_refusals(target, mode, case)
    except install_contract.Undone as e: raise SystemExit(f"{e}; nothing is written") from None
    report = install_contract.Report(f"sdd_init.py {mode}", target, case, None, undo_command(target))
    report.refusals += first
    if report.refusals: raise SystemExit(report.render())
    given = {k: (toml_list_text(v, k) if isinstance(v, list) else v) for k, v in (values or {}).items()}
    v = collect(asked(mode), given, derived_defaults(mode, target), None if mode == "init" else target, interactive, ask, out)
    if mode == "init": v["legacy_tip"] = ""
    with contextlib.ExitStack() as held:   # the lock, held from the plan to the last write, never while a person answers
        lock = lambda: take_lock(held, target, mode, report)
        if target.is_dir(): lock(); lock = None
        return _write_setup(target, mode, v, report, lock, now, out, release)


def _write_setup(target, mode, v, report, lock, now, out, release):
    """The second half of `scaffold`: the plan, the report, then the writes. `lock`: takes the lock of a directory that is
    not there yet, once this run has made it after the report; None when the lock is held already."""
    slug = slugify(v["name"])
    now = now or datetime.datetime.now().astimezone()
    dests = {src: dst for src, dst in LAYOUT.items()}
    aside, skipped = {}, []
    if mode == "adopt":
        for src, dst in LAYOUT.items():
            d = dst.replace("@@SLUG@@", slug)
            if os.path.lexists(target / d):   # a dangling symlink counts as taken: never write through it
                alt = ADOPT_ASIDE.get(d)
                if alt and not os.path.lexists(target / alt): dests[src] = alt; aside[d] = alt
                else: dests[src] = None; skipped.append(d)
    targets = [dests[s] for s in ("README.md", "AGENTS.md") if dests[s]]
    ph = placeholders(v, slug, targets or ["README.md"], now, release)
    # the plan: every write as (path, text or source file), in order; nothing is written while it is made
    plan = []
    def put(rel, text=None, src=None):   # a kit file, never over an existing one
        if os.path.lexists(target / rel): skipped.append(rel); return
        plan.append((rel, text, src))
    toml = None
    for src, dst in LAYOUT.items():
        if dests[src] is None: continue
        rel = render(dests[src], ph)
        tph = {**ph, **{k: json.dumps(ph[k], ensure_ascii=False)[1:-1] for k in ("@@TITLE@@", "@@OWNER@@")}} if src == "sdd.toml" else ph
        text = render((TEMPLATES / src).read_text(encoding="utf-8"), tph)   # sdd.toml: names escaped as TOML strings
        if rel == "sdd/README.md":   # relocated README: links are relative to sdd/
            text = text.replace("](sdd/", "](").replace("](AGENTS.md)", "](AGENTS.md)" if dests["AGENTS.md"] == "sdd/AGENTS.md" else "](../AGENTS.md)")
        if src == "CLAUDE.md" and dests["AGENTS.md"] == "sdd/AGENTS.md": text = text.replace("`AGENTS.md`", "`sdd/AGENTS.md`")
        if release and src == "sdd-gate.yml":   # the kit's own tests ran in its repository before the release was signed
            text = re.sub(r"      - name: Tool tests[^\n]*\n        run: [^\n]*\n", "", text)
        if release and src != "sdd-gate.yml":
            text = installed_text(text)
            if src == "sdd.toml": text = set_keys(text, {"kit": {k: release[k] for k in ("package", "version", "sha256", "signer")}})
        if rel.startswith(".github/workflows/"): text = stamped(text, release)
        if src == "sdd.toml": toml = (rel, text); continue
        plan.append((rel, text, None))
    for d in (v["impl_dir"], v["migrations"]):   # init: the directories named, kept by git through a .gitkeep
        if d and not (target / d).exists() and not any(r == f"{d}/.gitkeep" for r, _, _ in plan):
            plan.append((f"{d}/.gitkeep", "", None))
    if release:   # installed: only the installer is committed; the tools come from the pinned release (DEC-105, DEC-108)
        put("sdd/kit.py", src=HERE / INSTALLER)
        put(".github/workflows/kit-update.yml", stamped(render((TEMPLATES / "kit-update.yml").read_text(encoding="utf-8"), ph), release))
        put(".github/workflows/review-evidence.yml", stamped(render((TEMPLATES / "review-evidence-installed.yml").read_text(encoding="utf-8"), ph), release))
    else:
        for t in TOOLS:
            if t.startswith("test_") and not (HERE / t).is_file(): continue   # a release ships no tests (kit_release.py)
            if os.path.lexists(target / "sdd/tools" / t) and mode == "adopt": skipped.append(f"sdd/tools/{t}"); continue
            plan.append((f"sdd/tools/{t}", None, HERE / t))
        if not os.path.lexists(target / "sdd/tools/templates"):
            for dirpath, dirnames, filenames in os.walk(TEMPLATES):
                dirnames[:] = sorted(x for x in dirnames if x != "__pycache__")
                for f in sorted(filenames):
                    p = Path(dirpath, f)
                    plan.append(("sdd/tools/templates/" + p.relative_to(TEMPLATES).as_posix(), None, p))
    for w in WORKFLOWS:
        if release and w == "review-evidence.yml": continue
        src = KIT_ROOT / ".github/workflows" / w
        if not src.exists(): out(f"  note: {w} not found in the kit repository; add the approval check by hand"); continue
        text = src.read_text(encoding="utf-8")
        if w == "review-evidence.yml":   # the kit repository's copy names its own working branch; the project's names its own
            own = sdd_config.working_branches(sdd_config.load(KIT_ROOT / "sdd/sdd.toml")[0]["implementation"])   # review 6074616562, M-B
            text = own_branch(text, own, v["branch"])
        put(f".github/workflows/{w}", stamped(text, release))
    if toml: plan.append((toml[0], toml[1], None))   # REC-AUDIT-005 tools-ci-2#4: sdd/sdd.toml, the marker adopt refuses on, last
    # the report, before any write
    record = install_contract.RECORD
    # the tree is read here, just before the report and the first write, not before the questions (INST-5)
    try:
        report.files = install_contract.tree_state(target, install_contract.tree_files(target))
        report.tree = install_contract.state_hash(report.files)
    except install_contract.Undone as e: report.refuse(e.code, e.detail)
    plan = [(rel, text.encode("utf-8") if src is None else src.read_bytes(), src) for rel, text, src in plan]
    planned = {rel: hashlib.sha256(data).hexdigest() for rel, data, _ in plan}
    files = {rel.casefold() for rel in planned}
    for rel in planned:
        report.add(rel, "create")
        for d in Path(rel).parents:   # --impl-dir README.md: a file of the plan in the place of a directory of the plan
            if d.as_posix().casefold() in files: report.refuse("path-blocked", f"{rel}: the kit writes the file {d.as_posix()}"); break
        for code, detail in install_contract.path_refusals(target, rel): report.refuse(code, detail)
    report.add(record, "create", "the setup record of the undo")   # one that is there is a refusal (record-exists)
    bad = install_contract.record_refusal(target)
    if bad: report.refuse(*bad)
    for d, alt in aside.items(): report.add(d, "leave", f"yours is kept; the kit's version is {alt}")
    for s in skipped: report.add(s, "leave", "yours is kept; the kit's version is not written")
    if not targets: report.refuse("no-status-block")
    if report.refusals: raise SystemExit(report.render())
    out(report.render())
    dirs = install_contract.new_dirs(target, [record] + [rel for rel, _, _ in plan])
    # Each SHA-256 comes from the content in memory. The disk is never its source: a person can edit there (review M-1).
    written = {}   # {path: the SHA-256 of what this setup wrote there}
    later = {}     # {path: the SHA-256 after the last step}, known before that step writes
    busy = None    # the path that this setup writes now
    if lock:   # another run can make the same directory first: then the second look under the lock refuses this one
        try: target.mkdir(parents=True, exist_ok=True)
        except OSError as e: raise SystemExit(f"{mode} cannot make {target} ({type(e).__name__}: {e}); no file is written") from e
        lock()
    try:
        install_contract.write_record(target, report, dirs, now=now, planned=planned)   # the tree before setup, before the first write
        for rel, data, src in plan:
            p = target / rel
            p.parent.mkdir(parents=True, exist_ok=True)
            busy = rel
            try: install_contract.create_file(p, data, src)
            except FileExistsError:   # not this setup's file: neither the setup nor its undo may touch it (INST-6)
                busy = None
                raise FileExistsError(f"{rel} appeared after the report; it is not changed. Move it before the undo") from None
            written[rel] = planned[rel]
        install_contract.write_record(target, report, dirs, written, now=now)
        # the generated status blocks: first the block itself, so the record knows the files before the step writes them
        r = docs_step(target)
        if r.returncode == 0:
            block = r.stdout.removesuffix("\n")
            later = {rel: hashlib.sha256(with_block(data, block)).hexdigest() for rel, data, _ in plan if rel in targets}
            install_contract.write_record(target, report, dirs, written, now=now, planned=later)
            r = docs_step(target, "--write")
            if r.returncode == 0:
                written.update(later)
                install_contract.write_record(target, report, dirs, written, now=now, finished=True)
    except BaseException as e:
        if not os.path.lexists(target / record):   # nothing to undo (review L-2)
            raise SystemExit(f"{mode} stopped before its first file ({type(e).__name__}: {e}); no file is written. Fix the cause, then run {mode} again") from e
        # a stop just after a write, before this setup noted it: the file is its own when it holds the planned content (review L-5)
        with contextlib.suppress(OSError, install_contract.Undone):
            if busy and install_contract.file_entry(target, busy)[1] == planned[busy]: written.setdefault(busy, planned[busy])
        for rel in planned:   # the record then names only the files that this setup wrote and that are there (review H-1)
            if rel not in written or not os.path.lexists(target / rel):
                written.pop(rel, None); report.leave(rel, "this setup did not write it")
        try: install_contract.write_record(target, report, dirs, written, now=now, planned=later)
        except BaseException: pass   # the record before stays, and its planned digests name the files of this setup
        raise SystemExit(f"{mode} stopped before it finished ({type(e).__name__}: {e}); written so far:\n  "
                         + "\n  ".join(written or ["nothing"]) + f"\nto recover: {undo_command(target)}, then run {mode} again") from e
    if r.returncode != 0:
        raise SystemExit(f"sdd_docs.py --write failed:\n{r.stdout}{r.stderr}\nevery other file is written; fix the cause, then the only"
                         f" remaining step is: {status_step(target)}" + ("" if later else
                         f"\nthat step changes {' and '.join(targets)}, so an undo after it needs --force: {undo_command(target)} --force"))
    return target, list(written), aside, skipped


def toml_list_text(v, name=""):
    """A list given programmatically, as it would be typed: [] is "none", or "any" for the approvers."""
    return ",".join(v) if v else ("any" if name == "approvers" else "none")


def init(target, values=None, now=None, **kw):
    """Scaffold a new or empty directory. Returns (target, written)."""
    t, written, _, _ = scaffold(target, "init", values, now, **kw)
    return t, written


def adopt(target, values=None, now=None, **kw):
    """Add the kit to an existing repository without changing any existing file. Returns (target, written, aside, skipped)."""
    return scaffold(target, "adopt", values, now, **kw)


def set_keys(text, updates):
    """Insert `key = value` lines into their [section] (created at the end when absent). updates: {sec: {key: value}}."""
    lines = text.splitlines()
    for sec, kv in updates.items():
        start = next((i for i, l in enumerate(lines) if re.fullmatch(rf"\[{re.escape(sec)}\]\s*(#.*)?", l.strip())), None)
        new = [f"{k} = {toml_value(val)}" for k, val in kv.items()]
        if start is None:
            if lines and lines[-1].strip(): lines.append("")
            lines += [f"[{sec}]"] + new; continue
        end = next((i for i in range(start + 1, len(lines)) if lines[i].lstrip().startswith("[")), len(lines))
        # before the blank lines and comments that lead into the next section
        while end > start + 1 and (not lines[end - 1].strip() or lines[end - 1].lstrip().startswith("#")): end -= 1
        lines[end:end] = new
    return "\n".join(lines) + "\n"


def configure(root=None, values=None, interactive=False, ask=input, out=print):
    """Ask for every project value missing from root/sdd/sdd.toml and write it. Returns the keys written."""
    root = Path(root).resolve() if root else sdd_config.ROOT
    path = root / "sdd/sdd.toml"
    if not path.exists(): raise SystemExit(f"{path} not found; use `sdd_init.py adopt` (existing repository) or `init` (new)")
    _, problems = sdd_config.load(path)
    other = [p for p in problems if " — a project value" not in p]
    if other: raise SystemExit("fix these first:\n  " + "\n  ".join(other))
    missing = sdd_config.missing_keys(problems)
    if not missing: out("every project value is set"); return []
    given = {k: (toml_list_text(v, k) if isinstance(v, list) else v) for k, v in (values or {}).items()}
    defaults = {}
    cur = git_out(root, "symbolic-ref", "-q", "--short", "HEAD")
    if cur: defaults["branch"] = (cur, "the repository's current branch")
    got = collect([FIELDS[k][0] for k in missing], given, defaults, root, interactive, ask, out)
    updates = {}
    for key in missing:
        sec, k = key.split(".")
        updates.setdefault(sec, {})[k] = got[FIELDS[key][0]]
    path.write_text(set_keys(path.read_text(encoding="utf-8"), updates), encoding="utf-8")
    return missing


def github_checks(cfg, repo, runner=None):
    """(problems, notes): each login in [review] exists on GitHub and has access to `repo` (gh api)."""
    run = runner or (lambda args: subprocess.run(["gh", "api", *args], capture_output=True, text=True, timeout=30))
    problems, notes = [], []
    logins = sorted({*cfg["review"]["approvers"], *cfg["review"]["approval_optional_authors"]}, key=str.casefold)
    for login in logins:
        if login.endswith("[bot]"): continue
        try: r = run([f"users/{login}"])
        except Exception as e: notes.append(f"could not check {login} on GitHub ({e})"); continue
        if r.returncode != 0:
            (problems if "Not Found" in (r.stdout + r.stderr) else notes).append(
                f"{login}: " + ("no such GitHub account" if "Not Found" in (r.stdout + r.stderr) else f"could not check ({(r.stderr or r.stdout).strip()[:80]})"))
            continue
        r = run([f"repos/{repo}/collaborators/{login}/permission", "--jq", ".permission"])
        if r.returncode != 0: notes.append(f"{login}: could not read the access to {repo} ({(r.stderr or r.stdout).strip()[:80]})")
        elif r.stdout.strip() in ("", "none"): problems.append(f"{login} has no access to {repo}")
        else: notes.append(f"{login}: {r.stdout.strip()} access to {repo}")
    return problems, notes


def verify(root=None, github=None, out=print, runner=None):
    """Print the project values and every problem with them; returns the number of problems."""
    root = Path(root).resolve() if root else sdd_config.ROOT
    path = root / "sdd/sdd.toml"
    cfg, problems = sdd_config.load(path)
    vp, notes = sdd_config.check_values(cfg, sdd_config.missing_keys(problems))
    problems = problems + vp + (sdd_config.verify_paths(cfg, root) if path.exists() else [])
    if path.exists(): problems += sdd_config.scaffold_drift(cfg, root)   # audit4-F132: workflows of another release
    if github and path.exists():
        gp, gn = github_checks(cfg, github, runner); problems += gp; notes += gn
    r, rv = cfg["roles"], cfg["review"]
    out(f"project values in {path}:")
    out(f"  project: {cfg['project']['name'] or '(not set)'}, owner {cfg['project']['owner'] or '(not set)'}")
    out(f"  designated approver: {r['approver'] or '(not set)'}; evidence reviewer: {r['evidence_reviewer'] or '(not set)'}")
    out(f"  GOD role holders: {', '.join(r['god']) or 'none'}")
    out(f"  approvers (GitHub): {', '.join(rv['approvers']) or 'any account other than the author'}; exempt from approval: {', '.join(rv['approval_optional_authors']) or 'nobody'}")
    im = cfg["implementation"]
    out(f"  working branch: {im['branch'] or '(not set)'}; implementation: {im['dir'] or 'none'}; migrations: {im['migrations'] or 'none'}")
    import review_evidence   # the state that the checks read, not the working file's (REQ-KITOFF-04)
    ref, _ = review_evidence.kit_ref(sdd_config.working_branches(im), root)
    since, why = review_evidence.kit_state(ref, root)
    if since: out(f"  kit off since {since} (read at {ref})")
    # why the kit is on although the file sets off (a shallow clone, for example); a folder with no commit has no state yet
    if git_out(root, "rev-parse", "-q", "--verify", ref + "^{commit}"): notes += why
    for n in notes: out(f"  note: {n}")
    for p in problems: out(f"  PROBLEM: {p}")
    out(f"{len(problems)} problem(s)" + (f" — fix them in sdd/sdd.toml (or run `python3 {sdd_config.TOOLS_REL}/sdd_init.py configure` for missing ones)" if problems else ""))
    return len(problems)


def add_value_flags(ap):
    ap.add_argument("--name", help="project name (default asked; the directory name is offered)")
    ap.add_argument("--owner", help="owner of the project (adopts the constitution)")
    ap.add_argument("--approver", help="designated approver: signs the gate verdicts")
    ap.add_argument("--evidence-reviewer", dest="evidence_reviewer", help="evidence reviewer: the second person at the gates")
    ap.add_argument("--god", help="GOD role holders, comma-separated, or none")
    ap.add_argument("--approvers", help="GitHub logins whose approval counts, comma-separated, or any")
    ap.add_argument("--exempt-authors", dest="exempt", help="GitHub logins whose pull requests need no approval, or none")
    ap.add_argument("--branch", help="working branch (default asked; a git repository's current branch is offered)")
    ap.add_argument("--impl-dir", dest="impl_dir", help="implementation directory, or none")
    ap.add_argument("--migrations", help="migrations directory, or none")
    ap.add_argument("--legacy-tip", dest="legacy_tip", help="adopt: last commit before SDD, or none")
    ap.add_argument("--schema-snapshot", dest="schema_snapshot", help="configure: schema dump compared between releases, or none")
    ap.add_argument("--package-prefix", dest="package_prefix", help="configure: work-package id prefix (the kit's own: SDD)")
    ap.add_argument("--no-input", action="store_true", help="never prompt; a missing value is an error")


def main(argv=None):
    sdd_config.show_each_letter()
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv and argv[0] not in ("init", "adopt", "configure", "verify", "undo", "-h", "--help"): argv.insert(0, "init")
    ap = argparse.ArgumentParser(prog=f"python3 {sdd_config.TOOLS_REL}/sdd_init.py",
                                 description="Set up the SDD kit, ask for the project values and verify them.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    for name, hlp in (("init", "scaffold a new or empty directory"), ("adopt", "add the kit to an existing repository")):
        p = sub.add_parser(name, help=hlp); p.add_argument("target"); add_value_flags(p)
    p = sub.add_parser("configure", help="ask for the project values missing from sdd/sdd.toml")
    p.add_argument("target", nargs="?"); add_value_flags(p)
    p = sub.add_parser("verify", help="check the project values")
    p.add_argument("target", nargs="?"); p.add_argument("--github", metavar="OWNER/REPO", help="also check the logins on GitHub (gh api)")
    p = sub.add_parser("undo", help="remove what init or adopt wrote and check the tree before setup")
    p.add_argument("target"); p.add_argument("--force", action="store_true", help="remove the written files also when one changed since setup")
    a = ap.parse_args(argv)
    if a.cmd == "verify": return 1 if verify(a.target, a.github) else 0
    if a.cmd == "undo":
        try: install_contract.undo(Path(a.target).resolve(), a.force)
        except install_contract.Undone as e: print(e, file=sys.stderr); return 1
        except OSError as e:
            there = os.path.lexists(Path(a.target).resolve() / install_contract.RECORD)
            print(f"the undo stopped ({e}); " + ("the setup record stays: fix the cause, then run the undo again" if there else
                  "the setup record is gone: every file of the setup is removed already"), file=sys.stderr)
            return 1
        return 0
    interactive = sys.stdin.isatty() and not a.no_input
    values = {n: getattr(a, n) for n in FLAGS if getattr(a, n, None) is not None}
    if a.cmd == "configure":
        keys = configure(a.target, values, interactive)
        if keys: print("written:", ", ".join(keys))
        return 1 if verify(a.target) else 0
    release = running_release()
    target, written, aside, skipped = scaffold(a.target, a.cmd, values, interactive=interactive, release=release)
    print(f"{'scaffolded' if a.cmd == 'init' else 'adopted'} {target}:")
    for w in written: print("  ", w)
    for d, alt in aside.items(): print(f"   kept your {d}; the kit's version is {alt} — link it from yours")
    for s in skipped: print(f"   kept your {s}; the kit's version was not written" + (f" ({ignore_hint(release)})" if s == ".gitignore" else ""))
    problems = verify(target)
    print(next_steps(release, target, values.get("branch")))
    return 1 if problems else 0


def ignore_hint(release):
    """What an existing .gitignore must gain: above all .sdd/ in the installed form, or `git add -A` stages the kit."""
    if release: return "add .sdd/ to it before you commit, or `git add -A` stages the installed kit; also .sdd-view/, __pycache__/ and *.pyc"
    return "add .sdd/, .sdd-view/, __pycache__/ and *.pyc to it"


def next_steps(release, target=None, branch=None):
    """The closing `next:` line of init and adopt; it starts with `git init` when the target is no git repository yet,
    since neither command runs git (review 6095984543, L-1)."""
    checks = "on GitHub make both `gate` and `review-evidence` required checks of the working branch"
    git_init = (f"git init -b {branch or '<working branch>'};"
                if target is not None and not (Path(target) / ".git").exists() else "")
    if release:
        return (f"next: {git_init + ' ' if git_init else ''}python3 sdd/kit.py install (fetches the release pinned under [kit] into .sdd/kit/ and verifies it);"
                f" git add -A && git commit -m 'sdd: kit'; then python3 .sdd/kit/sdd/tools/status.py --check; {checks},"
                " and store a read-only token for the kit package only (kit.md section 2) as the secret SDD_KIT_TOKEN when the package is not public")
    return f"next: {git_init + ' ' if git_init else ''}git add -A && git commit -m 'sdd: kit'; then python3 sdd/tools/status.py --check; {checks}"


if __name__ == "__main__":
    sys.exit(main())
