#!/usr/bin/env python3
"""Build and publish a release of the SDD kit (DEC-105, DEC-107, DEC-108). CyberOS only: projects never run this.

  python3 sdd/tools/kit_release.py build --version X.Y.Z --published FILE --tag-message FILE --notes-from REV [--at ISO] [--out DIR]
                                         [--note-config FILE]
      write DIR/sdd-kit-X.Y.Z.tar.gz (default DIR: .sdd-release) and print its SHA-256. The archive is reproducible:
      the same commit and inputs give the same bytes: files come from git at HEAD, never the working tree (sorted members, fixed times and owners, gzip without a timestamp).
      X.Y.Z is YEAR.MONTH.BUILD (spec §22, T-VER01-02): release_names.name_problems checks it against the published
      kit-v* releases FILE lists and this build's month in UTC (the kit builds no candidates, so its release build is
      its first candidate, and a kit-version committed in another month is refused: the maintainer commits the corrected
      name), and the tag's annotated message must begin with the operator-action line. The archive carries
      release-notes.md, from release_notes.py over REV..HEAD with that line first.
      --note-config: the release configuration of the module-improvement notes (sdd_note.read_config), a file outside this
      repository. The archive then carries it as sdd/tools/note-release.json. Without it, the kit names no origin and no
      address, and its notes tool tells the person to ask the operator (REQ-NOTE-02, DEC-589).
  python3 sdd/tools/kit_release.py push --version X.Y.Z --archive A --signature S [--package P] [--revision SHA]
      verify S (ssh-keygen -Y sign -n sdd-kit) against sdd/tools/kit-signer.pub, then push the archive, the signature
      and the manifest to the registry under the tag X.Y.Z (token: GITHUB_TOKEN). A version already published with
      other content is refused: a release is never replaced, so a pinned SHA-256 stays valid. The same manifest again
      pushes nothing and succeeds (REC-AUDIT-006 TOOL-1). The release workflow does not run this
      command: its publish job runs kit.publish_release from the verified archive itself (audit4-F067).

The version a release may carry is declared in sdd/tools/kit-version (as committed): build and push refuse any other, so
the tag kit-vX.Y.Z and the tree agree. Bump that file in the pull request that prepares the next release.

The archive holds the tools, their templates, the approval workflows, the signer's public key, docs/guide/kit.md and
the gate's secret-scan rules .github/gitleaks.toml (archive_evidence.py scans a report with them before it stores it, and
sdd_note.py scans a note);
never CyberOS's records, plans or implementation (DEC-103). Standard library only; the registry client and the
manifest format come from kit.py, so release and install cannot disagree.
"""
import argparse, gzip, hashlib, io, json, os, subprocess, sys, tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import kit
from sdd_init import TOOLS, WORKFLOWS, INSTALLER, SIGNER
import release_names, release_notes, sdd_note
from datetime import datetime, timezone

PACKAGE = "ghcr.io/cyberskill-official/sdd-kit"
SOURCE = "https://github.com/cyberskill-official/cyberos"
# the secret-scan rules of the gate, shipped at the same path so that archive_evidence.py and sdd_note.py in a project scan with them
# (plan section 26: the rules exported once into the release; T-NOTE01-02 review M1)
RULES = ".github/gitleaks.toml"


def tracked(paths, rev="HEAD"):
    """{path: (bytes, executable)} for the files under `paths` as committed at `rev`: the archive is built from git, so
    an untracked file, an uncommitted edit or a symlink's target never reaches a release (review 6066329394, nit c)."""
    out, found = {}, []
    git = ["git", "--no-replace-objects", "-C", str(ROOT)]   # a refs/replace entry never swaps in other content (6078274992)
    ls = subprocess.run([*git, "ls-tree", "-r", "-z", rev, "--", *paths], capture_output=True, check=True).stdout
    for entry in filter(None, ls.split(b"\0")):
        meta, path = entry.split(b"\t", 1)
        mode, kind, obj = meta.split()
        name = path.decode()
        if kind != b"blob" or mode not in (b"100644", b"100755"):
            raise SystemExit(f"{name}: not a regular file in git (mode {mode.decode()}); a release holds regular files only")
        found.append((name, obj, mode == b"100755"))
    if not found: return out
    # one git process reads each file: a process for each file made a test of the archive reach its time limit
    command = [*git, "cat-file", "--batch"]
    r = subprocess.run(command, input=b"".join(obj + b"\n" for _, obj, _ in found), capture_output=True, check=True)
    at = 0
    for name, obj, executable in found:   # for each object in this order: "<id> blob <size>", its bytes, a line end
        end = r.stdout.find(b"\n", at); head = r.stdout[at:end].split() if end >= 0 else []
        if len(head) != 3 or head[:2] != [obj, b"blob"]:   # for example "<id> missing", which git does not count as an error
            raise subprocess.CalledProcessError(1, command, stderr=r.stderr + f"{name}: git cannot read {obj.decode()}".encode())
        start, stop = end + 1, end + 1 + int(head[2])
        if r.stdout[stop:stop + 1] != b"\n":
            raise subprocess.CalledProcessError(1, command, stderr=r.stderr + f"{name}: git gave a part of {obj.decode()}".encode())
        out[name] = (r.stdout[start:stop], executable)
        at = stop + 1
    return out


DECLARED = "sdd/tools/kit-version"   # the release this tree prepares; the archive's member of the same name is the tag's


def declared_version(rev="HEAD"):
    """The version sdd/tools/kit-version declares at `rev`, as git holds it (never the working tree)."""
    got = tracked([DECLARED], rev).get(DECLARED)
    if got is None: raise SystemExit(f"{DECLARED} is not committed: declare the release this tree prepares (X.Y.Z)")
    v = got[0].decode("utf-8").strip()
    if not kit.VERSION_RE.fullmatch(v): raise SystemExit(f"{DECLARED} holds {v!r}, not X.Y.Z")
    return v


def is_test(path):
    """A test module of the kit (test_*.py), which a release does not ship."""
    name = path.rsplit("/", 1)[-1]
    return name.startswith("test_") and name.endswith(".py")


def note_config(path):
    """The bytes of the release configuration of the notes, in one form. Refused when it is not correct, and when the file is in this
    repository: the address stands in no commit (REQ-NOTE-02). A refusal does not name the value."""
    p = Path(path).resolve()
    if p.is_relative_to(ROOT.resolve()): raise SystemExit("--note-config: the file is in the repository; put it outside, so that no commit holds the address")
    try: c = sdd_note.read_config(p.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError): raise SystemExit("--note-config: the file cannot be read") from None
    except ValueError as e: raise SystemExit(f"--note-config: {e}") from None
    return (json.dumps({k: v for k, v in c.items() if v}, indent=2, sort_keys=True) + "\n").encode("utf-8")


def members(signer, version, notes=None, config=None):
    """(archive path, bytes, executable) for every file of a release, in archive order. The version is a member, so the
    signature covers it: a registry cannot serve an older signed archive under a newer tag (kit.py checks it)."""
    # the kit's tests run in its own repository before a release is signed; inside a project they would fail (they
    # scaffold from and compare against the kit's repository), so a release ships none (a vendored scaffold keeps them)
    want = [f"sdd/tools/{t}" for t in TOOLS + [INSTALLER] if not is_test(t)] + [f".github/workflows/{w}" for w in WORKFLOWS] + ["docs/guide/kit.md", RULES]
    files = tracked(want + ["sdd/tools/templates"])
    missing = [w for w in want if w not in files]
    if missing: raise SystemExit(f"not committed: {', '.join(missing)}")
    out = [(name, data, exe) for name, (data, exe) in files.items() if "__pycache__" not in name and not is_test(name)]
    out.append((f"sdd/tools/{SIGNER}", signer.strip().encode() + b"\n", False))
    out.append(("sdd/tools/kit-version", version.encode() + b"\n", False))
    if notes is not None: out.append(("release-notes.md", notes, False))   # T-VER01-02: the operator-action line first
    if config is not None: out.append((f"sdd/tools/{sdd_note.CONFIG}", config, False))   # a value of the release, never of git
    return sorted(out)


def build_archive(signer, version, notes=None, config=None):
    """The release archive's bytes for the current tree, with `signer` (an OpenSSH public key line) and `version` inside it."""
    if not kit.SIGNER_RE.fullmatch(signer.strip()): raise SystemExit("the signer is not an OpenSSH ed25519 public key line")
    if not kit.VERSION_RE.fullmatch(version): raise SystemExit(f"{version!r} is not X.Y.Z")
    return build_archive_from(members(signer, version, notes, config))


def now():
    """The build's clock (the tests replace it)."""
    return datetime.now(timezone.utc)


def name_refusal(version, published, at=None):
    """Refuse a kit release name that is not the next kit build in this build's month (release_names.name_problems)."""
    try: tags = release_names.read_lines(published)
    except (OSError, UnicodeDecodeError) as e: raise SystemExit(f"--published {published}: {e}") from None
    try: built_at = release_names.parse_at(at) if at else now()
    except ValueError as e: raise SystemExit(str(e)) from None
    problems = release_names.name_problems("kit", version, tags, built_at)
    if problems: raise SystemExit("; ".join(problems))


def kit_notes(start, version, tag_message):
    """The kit release's notes for start..HEAD (the ledger at HEAD), beginning with the tag message's operator-action line."""
    try: operator = release_names.operator_line(Path(tag_message).read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, ValueError) as e: raise SystemExit(f"--tag-message: {e}") from None
    text, _ = release_notes.build(start, "HEAD", "HEAD", f"sdd-kit {version} ({start}..HEAD)", operator)
    return text.encode("utf-8")


def build_archive_from(entries):
    """A reproducible gzip tar of (archive path, bytes, executable) entries, in the order given: fixed times and owners,
    gzip without a timestamp, so the same entries give the same bytes (the SDD release builder uses it too, T-DIST01-03)."""
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for name, data, exe in entries:
            ti = tarfile.TarInfo(name)
            ti.size, ti.mtime, ti.mode, ti.uid, ti.gid, ti.uname, ti.gname = len(data), 0, 0o755 if exe else 0o644, 0, 0, "", ""
            tar.addfile(ti, io.BytesIO(data))
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out, mode="wb", filename="", mtime=0, compresslevel=9) as gz: gz.write(raw.getvalue())
    return out.getvalue()


def publish(registry, version, archive, signature, signer, revision=""):
    """Verify, then push one release; returns the manifest's digest. Refuses a version already published with other
    content; the same manifest again pushes nothing (REC-AUDIT-006 TOOL-1). The
    logic is kit.publish_release, which the release workflow runs from the verified archive's own installer."""
    return kit.publish_release(registry, version, archive, signature, signer, revision, SOURCE)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build and publish an SDD kit release.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build"); b.add_argument("--out", default=".sdd-release")
    for k in ("--version", "--published", "--tag-message", "--notes-from"): b.add_argument(k, required=True)
    b.add_argument("--note-config", metavar="FILE", help="the origins and the receiving address of the module-improvement notes (JSON, outside the repository)")
    b.add_argument("--at", help="the build's clock, ISO 8601 with an offset, as the workflow read it once for the name check too (default: now)")
    p = sub.add_parser("push"); p.add_argument("--version", required=True); p.add_argument("--archive", required=True)
    p.add_argument("--signature", required=True); p.add_argument("--package", default=PACKAGE); p.add_argument("--revision", default="")
    a = ap.parse_args(argv)
    if not kit.VERSION_RE.fullmatch(a.version): ap.error(f"--version {a.version!r} is not X.Y.Z")
    declared = declared_version()
    if a.version != declared:   # audit4-F129: the tag names the release the reviewed tree prepares, nothing else
        raise SystemExit(f"--version {a.version} is not the version this tree declares ({DECLARED}: {declared})")
    if a.cmd == "build": name_refusal(a.version, a.published, a.at)
    # the signer key comes from git like every other member, never from the working tree (nit-c-R, review 6078274992)
    key = tracked([f"sdd/tools/{SIGNER}"]).get(f"sdd/tools/{SIGNER}")
    if key is None: raise SystemExit(f"sdd/tools/{SIGNER} is not committed: commit the release signer's public key first")
    signer = key[0].decode("utf-8").strip()
    try:
        if a.cmd == "build":
            config = note_config(a.note_config) if a.note_config else None
            data = build_archive(signer, a.version, kit_notes(a.notes_from, a.version, a.tag_message), config)
            out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
            (out / f"sdd-kit-{a.version}.tar.gz").write_bytes(data)
            print(f"sdd-kit-{a.version}.tar.gz sha256 {hashlib.sha256(data).hexdigest()}")
        else:
            reg = kit.Registry(a.package, os.environ.get("GITHUB_TOKEN", ""))
            archive, sig = Path(a.archive).read_bytes(), Path(a.signature).read_bytes()
            digest = publish(reg, a.version, archive, sig, signer, a.revision)
            print(f"published {a.package}:{a.version} (manifest {digest}); pin: version = \"{a.version}\", "
                  f"sha256 = \"{hashlib.sha256(archive).hexdigest()}\"")
    except kit.KitError as e:
        print(f"kit_release: {e}", file=sys.stderr); return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
