#!/usr/bin/env python3
"""Build and publish a release of the SDD kit (DEC-105, DEC-107, DEC-108). CyberOS only: projects never run this.

  python3 sdd/tools/kit_release.py build --version X.Y.Z [--out DIR]
      write DIR/sdd-kit-X.Y.Z.tar.gz (default DIR: .sdd-release) and print its SHA-256. The archive is reproducible:
      the same commit gives the same bytes: files come from git at HEAD, never the working tree (sorted members, fixed times and owners, gzip without a timestamp).
  python3 sdd/tools/kit_release.py push --version X.Y.Z --archive A --signature S [--package P] [--revision SHA]
      verify S (ssh-keygen -Y sign -n sdd-kit) against sdd/tools/kit-signer.pub, then push the archive, the signature
      and the manifest to the registry under the tag X.Y.Z (token: GITHUB_TOKEN). A version already published is
      refused: a release is never replaced, so a pinned SHA-256 stays valid.

The version a release may carry is declared in sdd/tools/kit-version (as committed): build and push refuse any other, so
the tag kit-vX.Y.Z and the tree agree. Bump that file in the pull request that prepares the next release.

The archive holds the tools, their templates, the approval workflows, the signer's public key and docs/guide/kit.md;
never CyberOS's records, plans or implementation (DEC-103). Standard library only; the registry client and the
manifest format come from kit.py, so release and install cannot disagree.
"""
import argparse, gzip, hashlib, io, os, subprocess, sys, tarfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import kit
from sdd_init import TOOLS, WORKFLOWS, INSTALLER, SIGNER

PACKAGE = "ghcr.io/cyberskill-official/sdd-kit"
SOURCE = "https://github.com/cyberskill-official/cyberos"


def tracked(paths, rev="HEAD"):
    """{path: (bytes, executable)} for the files under `paths` as committed at `rev`: the archive is built from git, so
    an untracked file, an uncommitted edit or a symlink's target never reaches a release (review 6066329394, nit c)."""
    out = {}
    git = ["git", "--no-replace-objects", "-C", str(ROOT)]   # a refs/replace entry never swaps in other content (6078274992)
    ls = subprocess.run([*git, "ls-tree", "-r", "-z", rev, "--", *paths], capture_output=True, check=True).stdout
    for entry in filter(None, ls.split(b"\0")):
        meta, path = entry.split(b"\t", 1)
        mode, kind, obj = meta.split()
        name = path.decode()
        if kind != b"blob" or mode not in (b"100644", b"100755"):
            raise SystemExit(f"{name}: not a regular file in git (mode {mode.decode()}); a release holds regular files only")
        data = subprocess.run([*git, "cat-file", "blob", obj.decode()], capture_output=True, check=True).stdout
        out[name] = (data, mode == b"100755")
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


def members(signer, version):
    """(archive path, bytes, executable) for every file of a release, in archive order. The version is a member, so the
    signature covers it: a registry cannot serve an older signed archive under a newer tag (kit.py checks it)."""
    # the kit's tests run in its own repository before a release is signed; inside a project they would fail (they
    # scaffold from and compare against the kit's repository), so a release ships none (a vendored scaffold keeps them)
    want = [f"sdd/tools/{t}" for t in TOOLS + [INSTALLER] if not is_test(t)] + [f".github/workflows/{w}" for w in WORKFLOWS] + ["docs/guide/kit.md"]
    files = tracked(want + ["sdd/tools/templates"])
    missing = [w for w in want if w not in files]
    if missing: raise SystemExit(f"not committed: {', '.join(missing)}")
    out = [(name, data, exe) for name, (data, exe) in files.items() if "__pycache__" not in name and not is_test(name)]
    out.append((f"sdd/tools/{SIGNER}", signer.strip().encode() + b"\n", False))
    out.append(("sdd/tools/kit-version", version.encode() + b"\n", False))
    return sorted(out)


def build_archive(signer, version):
    """The release archive's bytes for the current tree, with `signer` (an OpenSSH public key line) and `version` inside it."""
    if not kit.SIGNER_RE.fullmatch(signer.strip()): raise SystemExit("the signer is not an OpenSSH ed25519 public key line")
    if not kit.VERSION_RE.fullmatch(version): raise SystemExit(f"{version!r} is not X.Y.Z")
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for name, data, exe in members(signer, version):
            ti = tarfile.TarInfo(name)
            ti.size, ti.mtime, ti.mode, ti.uid, ti.gid, ti.uname, ti.gname = len(data), 0, 0o755 if exe else 0o644, 0, 0, "", ""
            tar.addfile(ti, io.BytesIO(data))
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out, mode="wb", filename="", mtime=0, compresslevel=9) as gz: gz.write(raw.getvalue())
    return out.getvalue()


def publish(registry, version, archive, signature, signer, revision=""):
    """Verify, then push one release; returns the manifest's digest. Refuses a version that is already published."""
    kit.verify_signature(archive, signature, signer)
    # a package that does not exist yet answers 404: it holds no version, so the first release may go ahead
    # both the tag list and the manifest under the tag: a list that lags or is cut short never lets a version be pushed
    # over (audit4-F127). This is the publisher's own guard only; the registry's package permissions are the last line
    if version in registry.list_tags(missing_ok=True) or registry.has_manifest(version):
        raise kit.KitError(f"{version} is already published; a release is never replaced")
    manifest = kit.build_manifest(archive, signature, {
        "org.opencontainers.image.version": version, "org.opencontainers.image.source": SOURCE,
        "org.opencontainers.image.revision": revision, "org.opencontainers.image.title": "sdd-kit"})
    for blob in (kit.EMPTY_CONFIG, archive, signature): registry.push_blob(blob)
    registry.push_manifest(version, manifest)
    return "sha256:" + hashlib.sha256(manifest).hexdigest()


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build and publish an SDD kit release.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build"); b.add_argument("--version", required=True); b.add_argument("--out", default=".sdd-release")
    p = sub.add_parser("push"); p.add_argument("--version", required=True); p.add_argument("--archive", required=True)
    p.add_argument("--signature", required=True); p.add_argument("--package", default=PACKAGE); p.add_argument("--revision", default="")
    a = ap.parse_args(argv)
    if not kit.VERSION_RE.fullmatch(a.version): ap.error(f"--version {a.version!r} is not X.Y.Z")
    declared = declared_version()
    if a.version != declared:   # audit4-F129: the tag names the release the reviewed tree prepares, nothing else
        raise SystemExit(f"--version {a.version} is not the version this tree declares ({DECLARED}: {declared})")
    # the signer key comes from git like every other member, never from the working tree (nit-c-R, review 6078274992)
    key = tracked([f"sdd/tools/{SIGNER}"]).get(f"sdd/tools/{SIGNER}")
    if key is None: raise SystemExit(f"sdd/tools/{SIGNER} is not committed: commit the release signer's public key first")
    signer = key[0].decode("utf-8").strip()
    try:
        if a.cmd == "build":
            data = build_archive(signer, a.version)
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
