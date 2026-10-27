#!/usr/bin/env python3
"""Build and verify a release of SDD as a self-hosted package (T-DIST01-03; ADR-009 Decision 1; AC-DIST-05, AC-DIST-06).
CyberOS only: an installation never runs this.

  python3 sdd/tools/sdd_release.py build --version X.Y.Z --app-build DIR --catalog FILE --notes FILE [--rev REV]
                                         [--candidate] [--out DIR]
      write DIR/sdd-X.Y.Z.tar.gz (default DIR: .sdd-release) from the commit REV (default HEAD) and print its SHA-256.
      Everything taken from the repository comes from git at REV, never the working tree; the prebuilt application
      output (DIR, the Vercel build output), the privilege catalog (app/scripts/privilege-catalog-json.mjs) and the
      release notes (sdd/tools/release_notes.py) are built by the caller from the same commit and passed in.
  python3 sdd/tools/sdd_release.py verify --archive A --signature S --signer PUB
      verify S (an SSH signature, namespace sdd-release) over A against the public key line PUB, then every file of A
      against release.json; exits non-zero on the first failure. The installer (T-DIST01-04) verifies the same way.

The archive (ADR-009 Decision 1):
  app/...                  the prebuilt application output, built output only (U-08 A)
  migrations/NNNN_*.sql    every file of app/supabase/migrations, in order
  schema.snapshot.sql      app/supabase/schema.snapshot.sql
  privilege-catalog.json   generated from app/tests/privilege-catalog.ts (ADR-008 point 5)
  kit.json                 the pinned kit release reference (package and version)
  installer/...            app/installer (T-DIST01-04)
  guide/operator.md        docs/guide/operator.md (T-DIST01-08)
  release-notes.md         generated from the records (T-QUAL01-05)
  licence-notice.md        docs/releases/licence-notice.md, or until Stephen's terms are recorded (T-DIST01-11) a
                           placeholder that grants nothing
  release.json             every other file with its SHA-256 and size, the version, the schema version, the commit
The build refuses: a path outside the allow-list; anything from sdd/records/, an approved-subject file, an .env file or a
.git directory, wherever it sits; a CyberSkill value from the deny-list in any file; a missing installer or operator
guide, unless --candidate (a release candidate, marked so in release.json, for CyberSkill's own and test installations
only). Signing is the workflow's step, by the kit's procedure: ssh-keygen -Y sign -n sdd-release with a key held in a
protected environment (T-DIST01-12). Standard library only.
"""
import argparse, hashlib, io, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kit
from kit_release import tracked, build_archive_from, PACKAGE as KIT_PACKAGE

NAMESPACE = "sdd-release"
FORMAT = "cyberos/sdd-release/v1"
MIGRATIONS = "app/supabase/migrations"
INSTALLER = "app/installer"
GUIDE = "docs/guide/operator.md"
LICENCE = "docs/releases/licence-notice.md"
PLACEHOLDER = (
    "# Licence notice\n\n"
    "This is a placeholder. It grants no licence: no right to use, copy, modify or distribute this release is given by\n"
    "it. CyberSkill's terms are not yet recorded (T-DIST01-11, licence-terms-u11). Until they are, this release is for\n"
    "CyberSkill's own and test installations only.\n")

# Every archive path matches one of these (AC-DIST-06: the archive's list equals the allow-list).
ALLOW = [re.compile(p) for p in (
    r"app/[A-Za-z0-9_@()\[\]+.,=~-][A-Za-z0-9_@()\[\]+.,=~/-]*",
    r"migrations/\d{4}_[a-z0-9_]+\.sql",
    r"installer/[A-Za-z0-9_.-][A-Za-z0-9_./-]*",
    r"schema\.snapshot\.sql", r"privilege-catalog\.json", r"kit\.json", r"guide/operator\.md",
    r"release-notes\.md", r"licence-notice\.md", r"release\.json")]
# Refused wherever they appear in a path (ADR-009 Decision 1): the records, the approved subject, secrets, history.
APPROVED = ("sdd/constitution.md", "sdd/specs/", "sdd/plan/", "sdd/tasks/")
# CyberSkill values no release may carry (ADR-009 Decision 1, REQ-DIST-08): its domain and its Supabase project refs
# (the main project and the staging branch, sdd/plan/ops/environment.md). Matched case-insensitively in every byte.
DENY = (b"cyberskill.world", b"prkbpllelbuiuqntyelk", b"aizqfuyuyghzzwgyiffm")


class ReleaseError(Exception):
    pass


def path_refusal(path):
    """Why `path` may not be in a release, or None."""
    parts = path.split("/")
    if not any(p.fullmatch(path) for p in ALLOW) or any(x in ("", ".", "..") for x in parts):
        return "is outside the release allow-list"
    if ".git" in parts: return "is repository history (.git)"
    if any(x == ".env" or x.startswith(".env.") for x in parts): return "is an .env file"
    if "/sdd/records/" in "/" + path: return "is from sdd/records/"
    if any(("/" + a) in ("/" + path) for a in APPROVED): return "is an approved-subject file"
    return None


def value_refusal(data):
    """The deny-listed value `data` carries, or None."""
    low = data.lower()
    return next((v.decode() for v in DENY if v in low), None)


def check(files):
    """Raise ReleaseError on the first file a release may not hold (path, then content)."""
    for name in sorted(files):
        why = path_refusal(name)
        if why: raise ReleaseError(f"{name} {why}")
    for name in sorted(files):
        v = value_refusal(files[name][0])
        if v: raise ReleaseError(f"{name} carries the CyberSkill value {v!r} (deny-list)")


def app_output(root):
    """{app/<path>: (bytes, executable)} for the prebuilt application output at `root`: regular files only."""
    root = Path(root)
    if not root.is_dir(): raise ReleaseError(f"--app-build {root} is not a directory")
    out = {}
    for p in sorted(root.rglob("*")):
        if p.is_symlink(): raise ReleaseError(f"app build output {p.relative_to(root)} is a symlink; a release holds regular files only")
        if p.is_file(): out["app/" + p.relative_to(root).as_posix()] = (p.read_bytes(), bool(p.stat().st_mode & 0o111))
    if not out: raise ReleaseError(f"--app-build {root} holds no files")
    return out


def catalog_json(path):
    """The privilege catalog as canonical JSON bytes, after a shape check (a list of grantee, kind, object, privilege)."""
    try: entries = json.loads(Path(path).read_text(encoding="utf-8"))
    except (OSError, ValueError) as e: raise ReleaseError(f"--catalog {path}: {e}") from None
    if not isinstance(entries, list) or not entries or any(
            not isinstance(e, dict) or not all(isinstance(e.get(k), str) and e.get(k) for k in ("grantee", "kind", "object", "privilege"))
            for e in entries):
        raise ReleaseError(f"--catalog {path} is not a list of privilege catalog entries (grantee, kind, object, privilege)")
    return (json.dumps(entries, indent=2, sort_keys=True, ensure_ascii=False) + "\n").encode()


def members(version, rev, app_build, catalog, notes, candidate=False):
    """{archive path: (bytes, executable)} for a release, release.json included, after every check."""
    if not kit.VERSION_RE.fullmatch(version): raise ReleaseError(f"{version!r} is not X.Y.Z")
    src = tracked([MIGRATIONS, "app/supabase/schema.snapshot.sql", "sdd/tools/kit-version", GUIDE, LICENCE, INSTALLER], rev)
    files = {}
    migs = sorted(n for n in src if n.startswith(MIGRATIONS + "/") and n.endswith(".sql"))
    if not migs: raise ReleaseError(f"{MIGRATIONS} holds no migrations at {rev}")
    for n in migs: files["migrations/" + n.rsplit("/", 1)[1]] = (src[n][0], False)
    if "app/supabase/schema.snapshot.sql" not in src: raise ReleaseError(f"app/supabase/schema.snapshot.sql is not committed at {rev}")
    files["schema.snapshot.sql"] = (src["app/supabase/schema.snapshot.sql"][0], False)
    installer = {n: v for n, v in src.items() if n.startswith(INSTALLER + "/")}
    missing = ([INSTALLER] if not installer else []) + ([GUIDE] if GUIDE not in src else [])
    if missing and not candidate:
        raise ReleaseError(f"not committed at {rev}: {', '.join(missing)}; only a release candidate (--candidate) may lack them")
    for n, v in installer.items(): files["installer/" + n[len(INSTALLER) + 1:]] = v
    if GUIDE in src: files["guide/operator.md"] = (src[GUIDE][0], False)
    files["licence-notice.md"] = (src[LICENCE][0], False) if LICENCE in src else (PLACEHOLDER.encode(), False)
    kit_version = src.get("sdd/tools/kit-version", (b"", False))[0].decode().strip()
    if not kit.VERSION_RE.fullmatch(kit_version): raise ReleaseError(f"sdd/tools/kit-version at {rev} is not X.Y.Z")
    files["kit.json"] = (json.dumps({"package": KIT_PACKAGE, "version": kit_version}, indent=2, sort_keys=True).encode() + b"\n", False)
    files["privilege-catalog.json"] = (catalog_json(catalog), False)
    try: files["release-notes.md"] = (Path(notes).read_bytes(), False)
    except OSError as e: raise ReleaseError(f"--notes {notes}: {e}") from None
    for n, v in app_output(app_build).items(): files[n] = v
    check(files)   # before the manifest, so a refused file never gets a digest
    schema = migs[-1].rsplit("/", 1)[1][:4]
    manifest = {"format": FORMAT, "version": version, "schema_version": schema, "commit": commit_of(rev), "candidate": bool(candidate),
                "licence": "notice" if LICENCE in src else "placeholder",
                "files": [{"path": n, "sha256": hashlib.sha256(d).hexdigest(), "size": len(d)} for n, (d, _) in sorted(files.items())]}
    files["release.json"] = (json.dumps(manifest, indent=2, sort_keys=True).encode() + b"\n", False)
    check({"release.json": files["release.json"]})
    return files


def commit_of(rev):
    import subprocess
    return subprocess.run(["git", "--no-replace-objects", "-C", str(HERE.parents[1]), "rev-parse", "--verify", f"{rev}^{{commit}}"],
                          capture_output=True, text=True, check=True).stdout.strip()


def verify(archive, signature, signer):
    """Raise ReleaseError unless `signature` is the signer's SSH signature (namespace sdd-release) over `archive` and
    every file of the archive matches release.json exactly (no file missing, none extra). Returns the manifest."""
    try: kit.verify_sshsig(archive, signature, signer, NAMESPACE)
    except kit.KitError as e: raise ReleaseError(f"signature: {e}") from None
    files = read_archive(archive)
    if "release.json" not in files: raise ReleaseError("the archive has no release.json")
    try: manifest = json.loads(files.pop("release.json"))
    except ValueError: raise ReleaseError("release.json is not JSON") from None
    listed = {f["path"]: f["sha256"] for f in manifest.get("files", [])}
    if set(listed) != set(files): raise ReleaseError(f"release.json and the archive differ: {sorted(set(listed) ^ set(files))[:5]}")
    for n, d in files.items():
        if hashlib.sha256(d).hexdigest() != listed[n]: raise ReleaseError(f"{n} does not match its SHA-256 in release.json")
    return manifest


def read_archive(archive):
    import gzip, tarfile
    out = {}
    try:
        with tarfile.open(fileobj=io.BytesIO(gzip.decompress(archive)), mode="r:") as tar:
            for m in tar.getmembers():
                if not m.isfile(): raise ReleaseError(f"{m.name}: not a regular file")
                if m.name in out: raise ReleaseError(f"{m.name}: listed twice")
                out[m.name] = tar.extractfile(m).read()
    except (OSError, EOFError, tarfile.TarError) as e: raise ReleaseError(f"the archive is not a gzip tar: {e}") from None
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build or verify an SDD self-hosted release.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    for k in ("--version", "--app-build", "--catalog", "--notes"): b.add_argument(k, required=True)
    b.add_argument("--rev", default="HEAD"); b.add_argument("--candidate", action="store_true"); b.add_argument("--out", default=".sdd-release")
    v = sub.add_parser("verify")
    for k in ("--archive", "--signature", "--signer"): v.add_argument(k, required=True)
    a = ap.parse_args(argv)
    try:
        if a.cmd == "build":
            data = build_archive_from(sorted((n, d, x) for n, (d, x) in members(a.version, a.rev, a.app_build, a.catalog, a.notes, a.candidate).items()))
            out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
            (out / f"sdd-{a.version}.tar.gz").write_bytes(data)
            print(f"sdd-{a.version}.tar.gz sha256 {hashlib.sha256(data).hexdigest()}")
        else:
            m = verify(Path(a.archive).read_bytes(), Path(a.signature).read_bytes(), Path(a.signer).read_text().strip())
            print(f"verified sdd {m.get('version')} (schema {m.get('schema_version')}, {len(m.get('files', []))} files)")
    except ReleaseError as e:
        print(f"sdd_release: {e}", file=sys.stderr); return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
