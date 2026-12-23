#!/usr/bin/env python3
"""Evidence custody for test reports (ADR-007 §8, plan §3.1a; T-EVID01-02; REC-AUDIT-002 F-06).

Every CI or staging report that a task row or a Gate 2 record cites is kept byte-exact in the repository with its
SHA-256 in the manifest, before the CI artifact expires (90-day retention):

  sdd/records/evidence/ci/<commit>/vitest.json        CI push/pull-request runs (artifact vitest-report-<commit>)
  sdd/records/evidence/staging/<commit>/vitest.json   remote-mode runs on the staging branch
  sdd/records/evidence/ci/MANIFEST.md                 one row per stored report (CI table, then the staging table)

Rows cite a stored report as `report-sha256:<digest>`; status.py --check fails when a cited digest is not stored and
when a task of a package listed in [evidence] packages (sdd/sdd.toml) is reported complete without one.

  archive_evidence.py archive --kind ci --commit <40-hex> --report <file> [--run-id N] [--artifact-id N]
                              [--run-created <ISO time>] [--head-matches yes|no]
  archive_evidence.py archive --kind staging --commit <40-hex> --report <file> --run "<when, what>" --progress PRG-nnn
  archive_evidence.py fetch --commit <40-hex> [--repo owner/name]
        downloads the artifact vitest-report-<commit> with the GitHub CLI (`gh`, read-only API calls) and archives it
  archive_evidence.py verify
        re-verifies every manifest digest against the stored bytes; every stored file must have a manifest row

Before a report is stored, gitleaks scans its bytes (pr369-review-lows, PR #371 review L2: a failure message can carry a
fixture or a secret). A finding refuses the report, and so does a scanner that is missing or that cannot run: the store
is in the repository, so it fails closed. GITLEAKS names the binary (default: gitleaks on PATH); the repository's
.github/gitleaks.toml is its configuration when it exists.

Archived files are never edited: archiving the same commit again with identical bytes is a no-op when the manifest
lists the file under that digest (otherwise it adds the missing row, creating the manifest if needed: the repair of a
run stopped after the copy), with different bytes it is refused (a correction is a new file and a new manifest row, by hand, with the reason). Paths come from
sdd/sdd.toml ([evidence] dir, manifest) through sdd_config.py. Standard library only, Python 3.10+.
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sdd_config

HEX40 = re.compile(r"[0-9a-f]{40}")
HEX64 = re.compile(r"[0-9a-f]{64}")
CI_HEADER = "| Commit | head = name |"
STAGING_HEADER = "| Run | Tested commit |"
CI_COLUMNS = "| Commit | head = name | Run created (UTC) | Run id | Artifact id | SHA-256 | Tests | Passed | Failed | Success |"
STAGING_COLUMNS = "| Run | Tested commit | File | SHA-256 | Tests | Passed | Failed | Recorded in |"
REPORT = "vitest.json"


def sha256_file(p): return hashlib.sha256(Path(p).read_bytes()).hexdigest()
cells = sdd_config.cells   # the shared table-row parser (REC-AUDIT-004 F-106)
def unquote(c): return c.strip().strip("`").strip()


def paths(root=None, cfg=None):
    """(evidence dir, manifest path) for a repository root, from [evidence] in sdd/sdd.toml."""
    root = Path(root) if root else sdd_config.ROOT
    cfg = cfg or sdd_config.CONFIG
    ev = cfg["evidence"]
    return root / ev["dir"], (root / ev["manifest"]) if ev["manifest"] else None


def tables(text):
    """{'ci': [(lineno, cells)], 'staging': [...]} — data rows of the two manifest tables."""
    out, cur = {"ci": [], "staging": []}, None
    for n, line in enumerate(text.splitlines(), 1):
        if line.startswith(CI_HEADER): cur = "ci"; continue
        if line.startswith(STAGING_HEADER): cur = "staging"; continue
        if not line.startswith("|"): cur = None; continue   # a Markdown table ends at the first non-table line
        if cur and not re.match(r"^\|\s*-", line): out[cur].append((n, cells(line)))
    return out


def load_index(manifest, evidence_dir, listed=None):
    """(index, problems). index: digest -> [stored file paths]; problems: custody failures — a manifest row whose file
    is missing or whose bytes no longer have the recorded digest, a stored file without a manifest row. If the
    caller gives a set as listed, load_index adds to it each stored file that a manifest row names, whatever digest the
    row records."""
    index, problems, listed = {}, [], set() if listed is None else listed
    if manifest is None or not manifest.exists():
        stored = [p for sub in ("ci", "staging") for p in (evidence_dir / sub).rglob("*") if p.is_file()] if evidence_dir.exists() else []
        if stored: problems.append(f"{len(stored)} stored report(s) under {evidence_dir.name}/ but no manifest")
        return index, problems
    base = manifest.parent
    t = tables(manifest.read_text(encoding="utf-8"))
    for n, c in t["ci"]:
        if len(c) < 6: problems.append(f"{manifest.name}:{n} CI row has {len(c)} cells, expected 10"); continue
        commit, digest = unquote(c[0]), unquote(c[5])
        if not HEX64.fullmatch(digest): problems.append(f"{manifest.name}:{n} CI row {commit}: SHA-256 cell is not a digest"); continue
        dirs = [d for d in base.iterdir() if d.is_dir() and d.name.startswith(commit)] if re.fullmatch(r"[0-9a-f]{7,40}", commit) else []
        if len(dirs) != 1:
            problems.append(f"{manifest.name}:{n} CI row {commit}: {'no stored directory' if not dirs else 'ambiguous commit prefix'} under {base.name}/"); continue
        f = dirs[0] / REPORT
        if not f.exists():
            files = [x for x in dirs[0].iterdir() if x.is_file()]
            f = files[0] if len(files) == 1 else f
        _record(f, digest, f"{manifest.name}:{n} CI row {commit}", index, problems, listed)
    for n, c in t["staging"]:
        if len(c) < 4: problems.append(f"{manifest.name}:{n} staging row has {len(c)} cells, expected 8"); continue
        rel, digest = unquote(c[2]), unquote(c[3])
        if not HEX64.fullmatch(digest): problems.append(f"{manifest.name}:{n} staging row: SHA-256 cell is not a digest"); continue
        _record((base / rel).resolve(), digest, f"{manifest.name}:{n} staging row {unquote(c[1])}", index, problems, listed)
    for sub in ("ci", "staging"):
        d = evidence_dir / sub
        if not d.exists(): continue
        for p in sorted(d.rglob("*")):
            if p.is_file() and p.resolve() != manifest.resolve() and p.resolve() not in listed:
                problems.append(f"stored file without a manifest row: {p.relative_to(evidence_dir.parent)}")
    return index, problems


def _record(f, digest, where, index, problems, listed):
    if not f.exists(): problems.append(f"{where}: stored file {f.name} is missing"); return
    listed.add(f.resolve())
    actual = sha256_file(f)
    if actual != digest: problems.append(f"{where}: digest mismatch — {f.parent.name}/{f.name} is {actual[:16]}…, manifest says {digest[:16]}…"); return
    index.setdefault(digest, []).append(f)


def counts(report):
    """(tests, passed, failed, success) from a Vitest JSON report; '?' when the field is absent."""
    try:
        r = json.loads(Path(report).read_text(encoding="utf-8"))
    except (ValueError, UnicodeDecodeError) as e:
        raise SystemExit(f"{report}: not a JSON report ({e})")
    g = lambda k: r.get(k, "?")
    return g("numTotalTests"), g("numPassedTests"), g("numFailedTests"), g("success")


def insert_row(manifest, kind, row):
    """Append a row at the end of the CI or staging table (the table is created at the end when absent)."""
    lines = manifest.read_text(encoding="utf-8").splitlines() if manifest.exists() else ["# CI test reports in custody", ""]   # RW-SAFE-03
    header = CI_HEADER if kind == "ci" else STAGING_HEADER
    start = next((i for i, l in enumerate(lines) if l.startswith(header)), None)
    if start is None:
        if kind == "staging": lines += ["", "## Staging-branch runs (remote mode)", ""]
        lines += ["", CI_COLUMNS if kind == "ci" else STAGING_COLUMNS, "|" + "---|" * (10 if kind == "ci" else 8)]
        start = len(lines) - 2
    end = start + 1
    while end + 1 < len(lines) and lines[end + 1].startswith("|"): end += 1
    lines.insert(end + 1, row)
    manifest.parent.mkdir(parents=True, exist_ok=True)
    manifest.write_text("\n".join(lines) + "\n", encoding="utf-8")


def secret_scan(report, root=None, gitleaks=None):
    """Refuse (SystemExit) unless gitleaks finds no secret in the bytes of `report`. A missing scanner, or one that exits
    with another code than 0 (clean) or 1 (a finding), refuses too: the scan did not run."""
    root = Path(root) if root else sdd_config.ROOT
    exe = gitleaks or os.environ.get("GITLEAKS") or shutil.which("gitleaks")
    if not exe: raise SystemExit("[archive-evidence:no_scanner] gitleaks is not installed, so the report is not scanned for secrets and is not stored; run sdd/tools/setup_scanners.sh, or set GITLEAKS")
    cmd = [exe, "stdin", "--no-banner", "--redact", "--exit-code", "1"]
    config = root / ".github" / "gitleaks.toml"
    if config.is_file(): cmd += ["--config", str(config)]
    try: r = subprocess.run(cmd, input=Path(report).read_bytes(), capture_output=True, timeout=300)
    except (OSError, subprocess.TimeoutExpired) as e:
        raise SystemExit(f"[archive-evidence:scan_failed] gitleaks did not run ({type(e).__name__}), so the report is not stored") from None
    if r.returncode == 1: raise SystemExit(f"[archive-evidence:secret_found] gitleaks finds a secret in {report} (the value is redacted); the report is not stored")
    if r.returncode != 0: raise SystemExit(f"[archive-evidence:scan_failed] gitleaks exited {r.returncode}, so the report is not stored")


def archive(kind, commit, report, *, root=None, run_id="", artifact_id="", run_created="", head_matches="yes", run="", progress=""):
    """Copy the report byte-exact to <dir>/<kind>/<commit>/vitest.json and add its manifest row. Returns (path, digest, added)."""
    if kind not in ("ci", "staging"): raise SystemExit("--kind must be ci or staging")
    if not HEX40.fullmatch(commit or ""): raise SystemExit("--commit must be the full 40-hex commit id the report tested")
    report = Path(report)
    if not report.is_file(): raise SystemExit(f"{report}: no such report")
    if kind == "staging" and not (run.strip() and re.fullmatch(r"PRG-\d{3,}", progress or "")):
        raise SystemExit("a staging report needs --run (when, what) and --progress PRG-nnn (the check row that cites it)")
    evidence_dir, manifest = paths(root)
    if manifest is None: raise SystemExit("[evidence] manifest is not configured in sdd/sdd.toml")
    digest = sha256_file(report)
    dest = evidence_dir / kind / commit / REPORT
    stored = dest.exists()
    if stored:
        if sha256_file(dest) != digest:
            raise SystemExit(f"{dest} exists with other bytes — archived files are never edited; a correction is a new file and a new manifest row")
        # REC-AUDIT-005 tools-ci-2#2: identical bytes are a no-op only when the manifest lists this file under this
        # digest; otherwise (a run stopped after the copy, the manifest perhaps not yet created) the rerun adds the row
        listed = set()
        if dest.resolve() in [p.resolve() for p in load_index(manifest, evidence_dir, listed)[0].get(digest, [])]:
            return dest, digest, False   # already archived, identical bytes
        # a row names the file under another digest: custody is broken, and a second row would hide it
        # (sm-mediums-c-review-lows 6)
        if dest.resolve() in listed:
            raise SystemExit(f"{dest}: a manifest row names this file under another digest — custody is broken; "
                             "fix the record by hand before archiving again")
    tests, passed, failed, success = counts(report)
    secret_scan(report, root)   # before the copy and the row: a report with a secret is never stored
    if not stored:
        dest.parent.mkdir(parents=True, exist_ok=True)
        try: shutil.copyfile(report, dest)
        except BaseException:
            dest.unlink(missing_ok=True)   # a torn copy never blocks the rerun as "exists with other bytes"
            raise
        if sha256_file(dest) != digest:
            dest.unlink()   # a bad copy never blocks the rerun as "exists with other bytes"
            raise SystemExit(f"{dest}: copy does not match the source digest")
    if kind == "ci":
        row = f"| `{commit}` | {head_matches} | {run_created or '—'} | {run_id or '—'} | {artifact_id or '—'} | `{digest}` | {tests} | {passed} | {failed} | {success} |"
    else:
        rel = os.path.relpath(dest, manifest.parent).replace(os.sep, "/")
        row = f"| {run.strip()} | `{commit}` | `{rel}` | `{digest}` | {tests} | {passed} | {failed} | {progress} |"
    insert_row(manifest, kind, row)
    return dest, digest, True


def fetch(commit, repo=None, root=None, gh="gh"):
    """Download artifact vitest-report-<commit> with the GitHub CLI and archive it as a CI report."""
    if not HEX40.fullmatch(commit or ""): raise SystemExit("--commit must be the full 40-hex commit id")
    def api(path, out=None):
        r = subprocess.run([gh, "api", path], capture_output=True, timeout=120)
        if r.returncode != 0: raise SystemExit(f"gh api {path} failed: {r.stderr.decode('utf-8', 'replace').strip()}")
        if out: Path(out).write_bytes(r.stdout); return None
        return json.loads(r.stdout)
    repo = repo or "{owner}/{repo}"   # gh fills these from the current repository's remote
    arts = [a for a in api(f"repos/{repo}/actions/artifacts?name=vitest-report-{commit}&per_page=100").get("artifacts", []) if not a.get("expired")]
    if not arts: raise SystemExit(f"no unexpired artifact vitest-report-{commit} — it may have expired (90 days) or the run never uploaded one")
    a = sorted(arts, key=lambda x: x.get("created_at", ""))[-1]
    run = a.get("workflow_run") or {}
    with tempfile.TemporaryDirectory(prefix="evidence-") as tmp:
        z = Path(tmp) / "artifact.zip"
        api(f"repos/{repo}/actions/artifacts/{a['id']}/zip", out=z)
        with zipfile.ZipFile(z) as zf:
            names = [n for n in zf.namelist() if not n.endswith("/")]
            if names != [REPORT]: raise SystemExit(f"artifact {a['id']} holds {names}, expected exactly {REPORT}")
            zf.extract(REPORT, tmp)
        return archive("ci", commit, Path(tmp) / REPORT, root=root, run_id=str(run.get("id", "")), artifact_id=str(a["id"]),
                       run_created=a.get("created_at", ""), head_matches="yes" if run.get("head_sha") == commit else "no")


def verify(root=None):
    evidence_dir, manifest = paths(root)
    index, problems = load_index(manifest, evidence_dir)
    return sum(len(v) for v in index.values()), problems


def main(argv=None):
    ap = argparse.ArgumentParser(prog=f"python3 {sdd_config.TOOLS_REL}/archive_evidence.py",
                                 description="Store CI and staging test reports with their SHA-256.")   # ADR-007 §8
    sub = ap.add_subparsers(dest="cmd", required=True)
    a = sub.add_parser("archive", help="store one report for a commit")
    a.add_argument("--kind", choices=["ci", "staging"], required=True)
    a.add_argument("--commit", required=True); a.add_argument("--report", required=True)
    a.add_argument("--run-id", default=""); a.add_argument("--artifact-id", default=""); a.add_argument("--run-created", default="")
    a.add_argument("--head-matches", choices=["yes", "no"], default="yes")
    a.add_argument("--run", default="", help="staging: when and what ran"); a.add_argument("--progress", default="", help="staging: the PRG row citing it")
    f = sub.add_parser("fetch", help="download the CI artifact of a commit with gh and store it")
    f.add_argument("--commit", required=True); f.add_argument("--repo", default=None)
    sub.add_parser("verify", help="re-verify every stored report against the manifest")
    o = ap.parse_args(argv)
    for p in sdd_config.PROBLEMS: print("config problem:", p, file=sys.stderr)
    if o.cmd == "verify":
        n, problems = verify()
        for p in problems: print("FAIL —", p)
        print(f"{n} stored report(s) verified; {len(problems)} problem(s)")
        return 1 if problems else 0
    if o.cmd == "fetch": dest, digest, added = fetch(o.commit, o.repo)
    else: dest, digest, added = archive(o.kind, o.commit, o.report, run_id=o.run_id, artifact_id=o.artifact_id, run_created=o.run_created,
                                       head_matches=o.head_matches, run=o.run, progress=o.progress)
    rel = dest.relative_to(sdd_config.ROOT) if dest.is_relative_to(sdd_config.ROOT) else dest
    print(f"{'stored' if added else 'already stored (identical bytes)'}: {rel}\nreport-sha256:{digest}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
