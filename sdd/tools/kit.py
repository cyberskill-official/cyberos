#!/usr/bin/env python3
"""SDD kit installer: fetch the pinned sdd-kit release from its OCI registry, verify it and unpack it (DEC-107, DEC-108).

A project commits its records, sdd/sdd.toml with a [kit] table and this one file (as sdd/kit.py; in the kit itself it
lives at sdd/tools/kit.py). Everything else comes from the release, unpacked into the git-ignored .sdd/kit:

  [kit]
  package = "ghcr.io/cyberskill-official/sdd-kit"   # registry host/repository
  version = "0.1.0"                                   # strict X.Y.Z, also the OCI tag
  sha256 = "<64 lowercase hex>"                       # SHA-256 of the kit archive blob
  signer = "ssh-ed25519 AAAA... sdd-kit"              # the release signing public key
  off = true                                          # optional: the kit is off (REQ-KITOFF-01); never a pin key

  python3 sdd/kit.py install       [--root DIR] [--config PATH]   fetch, verify and unpack the pinned release; the setup
                                                                  report of the install contract goes to stderr first
  python3 sdd/kit.py check-update  [--root DIR] [--config PATH]   print {"version", "sha256"} of a newer release
  python3 sdd/kit.py update        [--root DIR] [--config PATH]   re-pin to the newer release, replace this file
                                                                  (writes nothing while the kit is off)
  python3 sdd/kit.py state         [--root DIR] [--config PATH] [--ref REF]
                                   print "on", or "off since <commit>": the newest commit on REF's first-parent history
                                   whose change of the file set [kit] off. Without --ref, REF is the revision that
                                   status.py reads: on a person's machine origin/<implementation.branch>, as last fetched.
                                   The revision goes to stderr
  python3 sdd/kit.py verify ARCHIVE SIGNATURE --signer "<key line>"   offline check (release workflow)

A release is an OCI artifact: an empty config, the archive (gzip tar) and an SSHSIG signature over the archive made
with `ssh-keygen -Y sign -n sdd-kit`. The archive is trusted only when its SHA-256 equals both the manifest's
descriptor and the pin, the signature verifies with the pinned key, and its sdd/tools/kit-version member names the
version that was asked for. Ed25519 is implemented here because the
installer may use nothing but the standard library (Python 3.10+): no ssh-keygen, oras or openssl at run time.
Registry credentials come from SDD_KIT_TOKEN, else (for a package on ghcr.io only) GITHUB_TOKEN, else anonymous;
they are sent only to the registry's own origin and its token endpoint, never across a redirect. Every URL is https;
plain http is reachable only through an explicit loopback base_url given to Registry (the tests' fake registry).
Exit 0 ok, 1 refused or failed (one line; check-update and update also report each newer release they refuse).
"""
from __future__ import annotations

import argparse, base64, binascii, hashlib, io, json, os, re, secrets, shlex, shutil, subprocess, sys, tarfile, tempfile, zlib
import urllib.error, urllib.parse, urllib.request
from pathlib import Path

# --- artifact format (shared with the release tool) ---------------------------------------------------------------
MANIFEST_MEDIA_TYPE = "application/vnd.oci.image.manifest.v1+json"
ARTIFACT_TYPE = "application/vnd.cyberskill.sdd-kit.v1"
EMPTY_CONFIG = b"{}"           # the config blob; EMPTY_CONFIG_DESCRIPTOR is its descriptor in every manifest
EMPTY_CONFIG_BLOB = EMPTY_CONFIG
EMPTY_CONFIG_DESCRIPTOR = {"mediaType": "application/vnd.oci.empty.v1+json",
                "digest": "sha256:44136fa355b3678a1146ad16f7e8649e94fb4fc21fe77e8310c060f61caaff8a", "size": 2}
ARCHIVE_MEDIA_TYPE = "application/vnd.cyberskill.sdd-kit.archive.v1.tar+gzip"
SIGNATURE_MEDIA_TYPE = "application/vnd.cyberskill.sdd-kit.signature.v1"
SIG_NAMESPACE = "sdd-kit"
INSTALLER_MEMBER = "sdd/tools/kit.py"   # the archive member `update` copies over the running installer
# The signature covers the archive, not the tag: this member ("X.Y.Z\n") binds the archive to its version, so a
# registry writer cannot tag an older signed archive as a newer release.
VERSION_MEMBER = "sdd/tools/kit-version"
KIT_DIR = ".sdd/kit"
DIR_MODE = 0o700        # every directory of the installed kit
KIT_ARCHIVE = ".archive.tar.gz"   # the verified archive, kept in .sdd/kit so a re-install can check the tree offline
CONFIG_PATH = "sdd/sdd.toml"

MANIFEST_MAX = 1 << 20          # download caps: a hostile registry cannot fill memory or disk
ARCHIVE_MAX = 64 << 20
SIGNATURE_MAX = 64 << 10
UNPACKED_MAX = 256 << 20        # decompressed tar size: bounds a gzip bomb before tarfile sees a byte
MEMBERS_MAX = 10000
TIMEOUT = 30
MAX_REDIRECTS = 5

VERSION_RE = re.compile(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)")
SIGNER_RE = re.compile(r"ssh-ed25519 [A-Za-z0-9+/]+={0,2}(?: \S.*)?")   # shape only; parse_signer checks the blob
SHA256_RE = re.compile(r"[0-9a-f]{64}")
_COMPONENT = r"[a-z0-9]+(?:(?:[._]|__|-+)[a-z0-9]+)*"
PACKAGE_RE = re.compile(rf"([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::[0-9]+)?)/({_COMPONENT}(?:/{_COMPONENT})*)")


class KitError(Exception):
    """An expected refusal or failure: reported as one line, never a traceback."""


def _sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


# --- [kit] pin ----------------------------------------------------------------------------------------------------
_HEADER = re.compile(r"\s*\[\[?\s*([^\]]*?)\s*\]\]?\s*(?:#.*)?$")
_PAIR = re.compile(r'\s*([A-Za-z0-9_-]+)\s*=\s*"([^"\\\x00-\x1f]*)"\s*(?:#.*)?$')
_BOOL_PAIR = re.compile(r'\s*([A-Za-z0-9_-]+)\s*=\s*(true|false)\s*(?:#.*)?$')
_PIN_KEYS = ("package", "version", "sha256", "signer")
# The kit's off setting sits in [kit] beside the pin and is never one of its keys: read_pin does not return it and
# update never rewrites it. Only `off = true` is accepted; a missing key is on (REQ-KITOFF-01). sdd_config.kit_off() is
# the reader every other tool calls; this file stands alone in a project (sdd/kit.py), so it reads the key itself, by
# the same rule (test_sdd_config.py holds the two readers to the same answers).
OFF_KEY = "off"


def _opens_triple(line: str) -> bool:
    """True when the code part of a line (its `#` comment left out) opens a multi-line string: a triple quote
    outside any one-line string. A triple quote inside a one-line string or a comment opens nothing."""
    q, i = None, 0
    while i < len(line):
        c = line[i]
        if q:
            if c == "\\" and q == '"':
                i += 2
                continue
            if c == q:
                q = None
        elif c == "#":
            return False
        elif c in "\"'":
            if line.startswith(c * 3, i):
                return True
            q = c
        i += 1
    return False


def _toml_lines(text: str) -> list[str]:
    """The lines of an sdd.toml where TOML has them: split on "\n" alone, one trailing "\r" dropped. Every line reader
    here, in sdd_config (_kit_off_problems) and in review_evidence (_without_off_lines) splits the same way, so none
    sees a line boundary, or a comment's end, that tomllib does not (str.splitlines also breaks on U+2028 and others)."""
    return [line[:-1] if line.endswith("\r") else line for line in text.split("\n")]


# Without tomllib (Python 3.10) nothing checks the characters TOML refuses, and str.splitlines-style breaks are not
# TOML's: the fallback refuses a control character other than tab and a "\r\n" line end (a NUL, a DEL, a lone "\r"),
# a byte order mark, and the line separators U+0085, U+2028 and U+2029, anywhere in the file. With tomllib, tomllib
# judges the characters (sdd_config.loads_subset refuses the same set).
_FALLBACK_REFUSED = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\x85\u2028\u2029\ufeff]|\r(?!\n)")


def _fallback_refusals(text: str, where) -> None:
    odd = sorted({m.group(0) for m in _FALLBACK_REFUSED.finditer(text)})
    if odd:
        raise KitError(f"{where}: a {', '.join(f'U+{ord(c):04X}' for c in odd)} character (outside a \"\\r\\n\" line end) "
                       "is not taken in sdd.toml without tomllib (Python 3.10)")


_KIT_HEADER_LIKE = re.compile(r"""\s*\[\[?\s*["']?kit["']?\s*(?:[.\]])""")
_OFF_KEY_LIKE = re.compile(r"""\s*(?:["']?kit["']?\s*\.\s*)?["']?off["']?\s*=""")


def _read_kit_table(text: str, where: str) -> dict | None:
    # Minimal reader for Python 3.10 (no tomllib): only the [kit] table, only `key = "basic string"` lines.
    # Escapes are refused rather than half-supported: no pin value needs one. A line reader would read a [kit] header
    # or an off line inside a multi-line string as the real thing, so once a line's code (not its comment, not a
    # one-line string) opens one, any later [kit] header or off key is refused. A multi-line string inside [kit]
    # itself is refused below as a line that is not `key = "string"`.
    # Lines are what TOML calls lines (_toml_lines), and _parse_kit has refused the characters tomllib would
    # (_fallback_refusals), so this reader never sees a line boundary, or a comment's end, that tomllib does not.
    opened = False
    table, inside = None, False
    for n, line in enumerate(_toml_lines(text), 1):
        s = line.strip()
        if opened and (_KIT_HEADER_LIKE.match(line) or _OFF_KEY_LIKE.match(line)):
            raise KitError(f"{where}:{n}: a [kit] header or an off key after a multi-line string is outside what this "
                           "reader takes (Python 3.10 without tomllib)")
        if not opened and _opens_triple(line):
            opened = True
        if s.startswith("["):
            m = _HEADER.match(line)
            name = m.group(1) if m else ""
            if name == "kit" and not s.startswith("[["):
                if table is not None:
                    raise KitError(f"{where}:{n}: [kit] defined twice")
                table, inside = {}, True
            elif name.startswith("kit."):
                raise KitError(f"{where}:{n}: unknown key in [kit]: {name[4:]}")
            else:
                inside = False
            continue
        if not inside or not s or s.startswith("#"):
            continue
        m = _PAIR.match(line)
        b = None if m else _BOOL_PAIR.match(line)
        if not m and not b:
            raise KitError(f'{where}:{n}: [kit] holds only key = "string" lines and off = true')
        key = (m or b).group(1)
        if key in table:
            raise KitError(f"{where}:{n}: [kit] key {key} defined twice")
        table[key] = m.group(2) if m else b.group(2) == "true"
    return table


def _toml_value(v) -> str:
    return json.dumps(v) if isinstance(v, (bool, int, float, str)) else f"a {type(v).__name__}"


# The off setting has one written form, a bare `off = true` line under the [kit] header, so that removing that line is
# the whole of turning the kit on (review-evidence lets a change of that line alone through while the kit is off).
# sdd_config._kit_off_problems applies the same rule; test_sdd_config.py holds the two to the same answers.
_BARE_OFF = re.compile(r"\s*off\s*=\s*true\s*(?:#.*)?$")
_QUOTED_OFF = re.compile(r"""\s*["']off["']\s*=""")
_OTHER_OFF = re.compile(r"""\s*(?:["']?kit["']?\s*\.\s*["']?off["']?\s*=|["']?kit["']?\s*=\s*\{[^#]*\boff\b)""")


def _off_lines(text: str, where) -> int:
    """How many bare `off = true` lines stand directly under a [kit] header; any other way of writing the setting
    (a quoted key, a dotted key, an inline table) is refused."""
    bare, table = 0, None
    for n, line in enumerate(_toml_lines(text), 1):
        s = line.strip()
        if s.startswith("["):
            m = _HEADER.match(line)
            table = m.group(1) if m and not s.startswith("[[") else None
            continue
        if table == "kit" and _BARE_OFF.match(line):
            bare += 1
        elif (table == "kit" and _QUOTED_OFF.match(line)) or _OTHER_OFF.match(line):
            raise KitError(f"{where}:{n}: [kit] off is written only as a bare `off = true` line under [kit]")
    return bare


def _parse_kit(text: str, where) -> dict | None:
    """The [kit] table of an sdd.toml's text (None when it has none), its keys and its off value checked."""
    tomllib = None
    if os.environ.get("SDD_FORCE_TOML_FALLBACK") != "1":
        try:
            import tomllib   # 3.11+; imported here so the module loads on 3.10
        except ImportError:
            pass
    if tomllib is None:
        _fallback_refusals(text, where)
    bare = _off_lines(text, where)
    if tomllib is not None:
        try:
            table = tomllib.loads(text).get("kit")
        except tomllib.TOMLDecodeError as e:
            raise KitError(f"{where}: {e}") from None
    else:
        table = _read_kit_table(text, str(where))
    if table is None:
        return None
    if not isinstance(table, dict):
        raise KitError(f"{where}: kit must be a table")
    unknown = sorted(set(table) - set(_PIN_KEYS) - {OFF_KEY})
    if unknown:
        raise KitError(f"{where}: unknown key in [kit]: {', '.join(unknown)}")
    if OFF_KEY in table and table[OFF_KEY] is not True:
        raise KitError(f"{where}: [kit] off must be true (remove the key to turn the kit on), got {_toml_value(table[OFF_KEY])}")
    if OFF_KEY in table and (bare != 1 or '"""' in text or "'''" in text):
        raise KitError(f"{where}: [kit] off is written only as one bare `off = true` line under [kit], in a file with no "
                       "multi-line string")
    return table


def _read_text(path: Path) -> str:
    try:
        return path.read_bytes().decode("utf-8")   # no newline translation: a lone "\r" stays one (_toml_lines)
    except (OSError, UnicodeDecodeError) as e:
        raise KitError(f"cannot read {path}: {e}") from None


def kit_off(path) -> bool:
    """True when the [kit] table of the sdd.toml at `path` sets off = true; a missing key or table is on. Any other
    off value, and any unknown [kit] key, is refused (KitError)."""
    path = Path(path)
    table = _parse_kit(_read_text(path), path)
    return table is not None and table.get(OFF_KEY) is True


def read_pin(path) -> dict:
    """Read and validate the [kit] table of an sdd.toml; returns {package, version, sha256, signer}, never off."""
    path = Path(path)
    table = _parse_kit(_read_text(path), path)
    if table is None:
        raise KitError(f"{path} has no [kit] table")
    for k in _PIN_KEYS:
        if not isinstance(table.get(k), str):
            raise KitError(f"{path}: [kit] {k} must be set to a string")
    if not PACKAGE_RE.fullmatch(table["package"]):
        raise KitError(f"{path}: [kit] package must be host/repository, got {table['package']!r}")
    if not VERSION_RE.fullmatch(table["version"]):
        raise KitError(f"{path}: [kit] version must be strict X.Y.Z, got {table['version']!r}")
    if not SHA256_RE.fullmatch(table["sha256"]):
        raise KitError(f"{path}: [kit] sha256 must be 64 lowercase hex digits")
    parse_signer(table["signer"])
    return {k: table[k] for k in _PIN_KEYS}


def rewrite_pin(raw: bytes, version: str, sha256: str) -> bytes:
    """Replace only the version and sha256 values inside [kit]; every other byte is kept. Lines are TOML's (split on
    "\n" alone, as _toml_lines), so a U+2028 in a comment or a string is no line break here either."""
    lines = [line for line in re.split(r"(?<=\n)", raw.decode("utf-8")) if line]
    inside, hits = False, {"version": 0, "sha256": 0}
    for i, line in enumerate(lines):
        if line.lstrip().startswith("["):
            m = _HEADER.match(_toml_lines(line)[0])
            inside = bool(m) and m.group(1) == "kit" and not line.lstrip().startswith("[[")
            continue
        if not inside:
            continue
        for key, value in (("version", version), ("sha256", sha256)):
            m = re.match(rf'(\s*{key}\s*=\s*")([^"\\]*)(".*)$', line, re.DOTALL)
            if m:
                lines[i] = m.group(1) + value + m.group(3)
                hits[key] += 1
    if hits != {"version": 1, "sha256": 1}:
        raise KitError("cannot rewrite the pin: [kit] must hold exactly one version and one sha256 line")
    return "".join(lines).encode("utf-8")


# --- Ed25519 (RFC 8032) -------------------------------------------------------------------------------------------
_P = 2 ** 255 - 19
_L = 2 ** 252 + 27742317777372353535851937790883648493
_D = -121665 * pow(121666, _P - 2, _P) % _P
_SQRTM1 = pow(2, (_P - 1) // 4, _P)


def _recover_x(y: int, sign: int) -> int | None:
    if y >= _P:
        return None   # non-canonical encoding
    x2 = (y * y - 1) * pow(_D * y * y + 1, _P - 2, _P) % _P
    if x2 == 0:
        return None if sign else 0
    x = pow(x2, (_P + 3) // 8, _P)
    if (x * x - x2) % _P:
        x = x * _SQRTM1 % _P
    if (x * x - x2) % _P:
        return None
    return _P - x if (x & 1) != sign else x


def _point(s: bytes):
    y = int.from_bytes(s, "little")
    x = _recover_x(y & ((1 << 255) - 1), y >> 255)
    return None if x is None else (x, y & ((1 << 255) - 1), 1, x * (y & ((1 << 255) - 1)) % _P)


def _add(p, q):   # extended twisted Edwards coordinates; the formula is unified, so it also doubles
    a = (p[1] - p[0]) * (q[1] - q[0]) % _P
    b = (p[1] + p[0]) * (q[1] + q[0]) % _P
    c = 2 * p[3] * q[3] * _D % _P
    d = 2 * p[2] * q[2] % _P
    e, f, g, h = b - a, d - c, d + c, b + a
    return (e * f % _P, g * h % _P, f * g % _P, e * h % _P)


def _mul(s: int, p):
    q = (0, 1, 1, 0)
    while s:
        if s & 1:
            q = _add(q, p)
        p, s = _add(p, p), s >> 1
    return q


def _same(p, q) -> bool:
    return (p[0] * q[2] - q[0] * p[2]) % _P == 0 and (p[1] * q[2] - q[1] * p[2]) % _P == 0


_IDENTITY = (0, 1, 1, 0)


def _small_order(p) -> bool:
    return _same(_mul(8, p), _IDENTITY)   # [8]A is the identity: A is one of the 8 points of small order


_GY = 4 * pow(5, _P - 2, _P) % _P
_B = (_recover_x(_GY, 0), _GY, 1, _recover_x(_GY, 0) * _GY % _P)


def ed25519_verify(public: bytes, message: bytes, signature: bytes) -> bool:
    if len(public) != 32 or len(signature) != 64:
        return False
    a, r = _point(public), _point(signature[:32])
    s = int.from_bytes(signature[32:], "little")
    if a is None or r is None or s >= _L:   # undecodable points and non-canonical S are rejected (5.1.7 step 1)
        return False
    if _small_order(a):   # such a key verifies R = identity, S = 0 for every message
        return False
    k = int.from_bytes(hashlib.sha512(signature[:32] + public + message).digest(), "little") % _L
    # Cofactorless check [S]B = R + [k]A, the equation OpenSSH (ref10) checks, so every honestly made signature
    # passes here as it does there. kit.py is stricter in two places: it refuses a non-canonical S (S >= L), which
    # OpenSSH accepts as S + L, and a signer key of small order, which OpenSSH does not look at.
    return _same(_mul(s, _B), _add(r, _mul(k, a)))


# --- SSHSIG -------------------------------------------------------------------------------------------------------
class _Wire:
    def __init__(self, data: bytes):
        self.data, self.pos = data, 0

    def take(self, n: int) -> bytes:
        if self.pos + n > len(self.data):
            raise KitError("truncated SSH data")
        self.pos += n
        return self.data[self.pos - n:self.pos]

    def u32(self) -> int:
        return int.from_bytes(self.take(4), "big")

    def string(self) -> bytes:
        return self.take(self.u32())

    def end(self):
        if self.pos != len(self.data):
            raise KitError("trailing bytes in SSH data")


def _sshstr(b: bytes) -> bytes:
    return len(b).to_bytes(4, "big") + b


def parse_signer(line: str) -> bytes:
    """The key blob of an OpenSSH `ssh-ed25519 AAAA... comment` line; every other key type is refused."""
    parts = line.split()
    if len(parts) < 2 or parts[0] != "ssh-ed25519":
        raise KitError("signer must be an ssh-ed25519 public key line (no other key type is accepted)")
    try:
        blob = base64.b64decode(parts[1], validate=True)
    except binascii.Error:
        raise KitError("signer key is not valid base64") from None
    w = _Wire(blob)
    if w.string() != b"ssh-ed25519" or len(w.string()) != 32:
        raise KitError("signer key blob is not an ssh-ed25519 key")
    w.end()
    point = _point(blob[-32:])
    if point is None:
        raise KitError("signer key is not a valid Ed25519 point")
    if _small_order(point):
        raise KitError("signer key is a point of small order; it would verify a forged signature for any message")
    return blob


def verify_sshsig(message: bytes, armored: bytes, signer: str, namespace: str = SIG_NAMESPACE) -> None:
    """Raise KitError unless `armored` is an SSHSIG by `signer` over `message` in `namespace`."""
    key = parse_signer(signer)
    try:
        lines = armored.decode("ascii").strip().splitlines()
    except UnicodeDecodeError:
        raise KitError("signature is not an armored SSH signature") from None
    if len(lines) < 3 or lines[0].strip() != "-----BEGIN SSH SIGNATURE-----" \
            or lines[-1].strip() != "-----END SSH SIGNATURE-----":
        raise KitError("signature is not an armored SSH signature")
    try:
        blob = base64.b64decode("".join(x.strip() for x in lines[1:-1]), validate=True)
    except binascii.Error:
        raise KitError("signature armor is not valid base64") from None
    w = _Wire(blob)
    if w.take(6) != b"SSHSIG" or w.u32() != 1:
        raise KitError("signature is not an SSHSIG version 1 blob")
    public, ns, reserved, hash_alg, sig = w.string(), w.string(), w.string(), w.string(), w.string()
    w.end()
    if _Wire(public).string() != b"ssh-ed25519":
        raise KitError("signature key type is not ssh-ed25519")
    if public != key:
        raise KitError("signature was made with a different key than the pinned signer")
    if ns != namespace.encode():
        raise KitError(f"signature namespace is {ns.decode('ascii', 'replace')!r}, expected {namespace!r}")
    if hash_alg not in (b"sha512", b"sha256"):
        raise KitError("signature hash algorithm must be sha512 or sha256")
    s = _Wire(sig)
    sig_type, raw = s.string(), s.string()
    s.end()
    if sig_type != b"ssh-ed25519" or len(raw) != 64:
        raise KitError("signature type is not ssh-ed25519")
    signed = b"SSHSIG" + _sshstr(ns) + _sshstr(reserved) + _sshstr(hash_alg) \
        + _sshstr(hashlib.new(hash_alg.decode(), message).digest())
    if not ed25519_verify(key[-32:], signed, raw):
        raise KitError("signature does not verify with the pinned signer")


verify_signature = verify_sshsig   # name the release tool imports


# --- OCI manifest -------------------------------------------------------------------------------------------------
def _descriptor(media_type: str, data: bytes) -> dict:
    return {"mediaType": media_type, "digest": "sha256:" + _sha256(data), "size": len(data)}


def build_manifest(archive_bytes: bytes, signature_bytes: bytes, annotations: dict) -> bytes:
    """Canonical manifest bytes for a release; the release tool and the installer agree on them."""
    m = {"schemaVersion": 2, "mediaType": MANIFEST_MEDIA_TYPE, "artifactType": ARTIFACT_TYPE,
         "config": dict(EMPTY_CONFIG_DESCRIPTOR),
         "layers": [_descriptor(ARCHIVE_MEDIA_TYPE, archive_bytes), _descriptor(SIGNATURE_MEDIA_TYPE, signature_bytes)]}
    if annotations:
        m["annotations"] = {str(k): str(v) for k, v in annotations.items()}
    return json.dumps(m, sort_keys=True, separators=(",", ":")).encode()


def _check_manifest(raw: bytes) -> tuple[dict, dict]:
    try:
        m = json.loads(raw)
    except ValueError:
        raise KitError("manifest is not JSON") from None
    if not isinstance(m, dict) or m.get("schemaVersion") != 2 or m.get("mediaType") != MANIFEST_MEDIA_TYPE:
        raise KitError("manifest is not an OCI image manifest (schemaVersion 2)")
    if m.get("artifactType") != ARTIFACT_TYPE:
        raise KitError(f"artifactType is {m.get('artifactType')!r}, expected {ARTIFACT_TYPE!r}")
    if m.get("config") != EMPTY_CONFIG_DESCRIPTOR:
        raise KitError("manifest config is not the OCI empty descriptor")
    layers = m.get("layers")
    if not isinstance(layers, list) or len(layers) != 2 or not all(isinstance(x, dict) for x in layers):
        raise KitError("manifest must have exactly two layers (archive, signature)")
    if layers[0].get("mediaType") != ARCHIVE_MEDIA_TYPE or layers[1].get("mediaType") != SIGNATURE_MEDIA_TYPE:
        raise KitError("manifest layers are not the kit archive and signature types")
    return layers[0], layers[1]


def _check_digest(data: bytes, digest, size=None, what="blob") -> None:
    if not isinstance(digest, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
        raise KitError(f"{what}: unsupported digest {digest!r}")
    if size is not None and len(data) != size:
        raise KitError(f"{what}: size {len(data)} does not match the descriptor ({size})")
    if "sha256:" + _sha256(data) != digest:
        raise KitError(f"{what}: content does not match its digest {digest}")


# --- registry client ----------------------------------------------------------------------------------------------
class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None   # redirects come back as HTTPError and are followed by hand, without credentials


def _origin(url: str) -> tuple:
    u = urllib.parse.urlsplit(url)
    return (u.scheme, u.hostname, u.port or (443 if u.scheme == "https" else 80))


LOOPBACK = ("127.0.0.1", "::1", "localhost")


def _check_url(url: str, http_origins=frozenset()) -> None:
    """Refuse every URL but https, except plain http to a loopback origin in `http_origins`. A Registry fills that
    set only from its explicit base_url (and the tests' loopback_origins), so a redirect, a Link page, an upload
    Location or a token realm can never open plain http by itself."""
    u = urllib.parse.urlsplit(url)
    if u.scheme == "https":
        return
    if u.scheme == "http" and u.hostname in LOOPBACK and _origin(url) in http_origins:
        return
    raise KitError(f"refusing non-https URL {u.scheme}://{u.hostname}")


def registry_token(package: str) -> str | None:
    """SDD_KIT_TOKEN, else GITHUB_TOKEN when the package is on ghcr.io: a job token is never sent to another host."""
    # an empty value counts as unset: GitHub Actions passes "" for a secret that does not exist
    m = PACKAGE_RE.fullmatch(package)
    github = os.environ.get("GITHUB_TOKEN") if m and m.group(1) == "ghcr.io" else None
    return os.environ.get("SDD_KIT_TOKEN") or github or None


class Registry:
    """OCI distribution client for one repository: pull, tag listing and monolithic push.

    `base_url` replaces https://<host>. Plain http is accepted only for an explicit base_url on loopback, and then
    only for that origin. `loopback_origins` (tests only; it needs such a base_url) names further plain-http loopback
    origins its requests may reach, such as the fake registry's second server that blob redirects lead to."""

    def __init__(self, package: str, token: str | None, *, base_url: str | None = None, loopback_origins=()):
        m = PACKAGE_RE.fullmatch(package)
        if not m:
            raise KitError(f"package must be host/repository, got {package!r}")
        self.host, self.repo, self.token = m.group(1), m.group(2), token
        self.base = (base_url or f"https://{self.host}").rstrip("/")
        self._http = frozenset([_origin(self.base)]) if base_url is not None else frozenset()
        _check_url(self.base, self._http)
        if urllib.parse.urlsplit(self.base).scheme != "http":
            self._http = frozenset()
        if loopback_origins and not self._http:
            raise KitError("loopback_origins needs an explicit plain-http loopback base_url")
        for o in loopback_origins:
            if urllib.parse.urlsplit(o).scheme != "http":
                raise KitError(f"loopback_origins holds {o!r}, which is not a plain-http loopback origin")
            _check_url(o, frozenset([_origin(o)]))   # refuses a host that is not loopback
            self._http |= {_origin(o)}
        self._bearer = None
        self._opener = urllib.request.build_opener(_NoRedirect())

    def _send(self, method, url, data=None, headers=None, cap=MANIFEST_MAX, authorization=None):
        """One request, following redirects by hand (credentials dropped on every hop). Returns (status, headers, body)."""
        for _ in range(MAX_REDIRECTS + 1):
            _check_url(url, self._http)
            req = urllib.request.Request(url, data=data, method=method)
            for k, v in (headers or {}).items():
                req.add_header(k, v)
            if authorization:
                req.add_unredirected_header("Authorization", authorization)
            try:
                resp = self._opener.open(req, timeout=TIMEOUT)
            except urllib.error.HTTPError as e:
                resp = e
            except (urllib.error.URLError, OSError) as e:
                raise KitError(f"cannot reach {urllib.parse.urlsplit(url).hostname}: "
                               f"{getattr(e, 'reason', e)}") from None
            with resp:
                status, hdrs = resp.status if hasattr(resp, "status") else resp.code, resp.headers
                if status in (301, 302, 303, 307, 308) and method in ("GET", "HEAD"):
                    if not hdrs.get("Location"):
                        raise KitError(f"redirect without a Location from {url}")
                    url, authorization = urllib.parse.urljoin(url, hdrs["Location"]), None
                    continue
                length = hdrs.get("Content-Length")
                if length and length.isdigit() and int(length) > cap:
                    raise KitError(f"response from {urllib.parse.urlsplit(url).hostname} exceeds {cap} bytes")
                try:
                    body = b"" if method == "HEAD" else resp.read(cap + 1)
                except OSError as e:
                    raise KitError(f"reading from {urllib.parse.urlsplit(url).hostname} failed: {e}") from None
                if len(body) > cap:
                    raise KitError(f"response from {urllib.parse.urlsplit(url).hostname} exceeds {cap} bytes")
                return status, hdrs, body
        raise KitError(f"too many redirects from {url}")

    def _authenticate(self, challenge: str | None) -> None:
        if not challenge or not challenge.strip().lower().startswith("bearer "):
            raise KitError("registry refused access without a Bearer challenge")
        params = dict(re.findall(r'(\w+)="([^"]*)"', challenge))
        if not params.get("realm"):
            raise KitError("registry Bearer challenge has no realm")
        # the credential goes only to the registry's own origin (ghcr.io's realm is https://ghcr.io/token)
        if _origin(params["realm"]) != _origin(self.base):
            raise KitError(f"registry token realm is on another host ({urllib.parse.urlsplit(params['realm']).hostname});"
                           " refusing to send credentials there")
        query = {k: params[k] for k in ("service", "scope") if params.get(k)}
        url = params["realm"] + ("&" if "?" in params["realm"] else "?") + urllib.parse.urlencode(query)
        basic = "Basic " + base64.b64encode(f"token:{self.token}".encode()).decode() if self.token else None
        status, _, body = self._send("GET", url, cap=SIGNATURE_MAX, authorization=basic)
        if status != 200:
            hint = "" if self.token else \
                f" (no token: set SDD_KIT_TOKEN{' or GITHUB_TOKEN' if self.host == 'ghcr.io' else ''})"
            raise KitError(f"registry token request failed: HTTP {status}{hint}")
        try:
            got = json.loads(body)
            token = got.get("token") or got.get("access_token")
        except (ValueError, AttributeError):
            token = None
        if not isinstance(token, str) or not token:
            raise KitError("registry token response carries no token")
        self._bearer = token

    def _call(self, method, target, *, data=None, headers=None, cap=MANIFEST_MAX, ok=(200,)):
        url = target if "://" in target else self.base + target
        for attempt in (0, 1):
            same = _origin(url) == _origin(self.base)
            auth = f"Bearer {self._bearer}" if self._bearer and same else None
            status, hdrs, body = self._send(method, url, data, headers, cap, auth)
            if status == 401 and attempt == 0:
                self._authenticate(hdrs.get("WWW-Authenticate"))
                continue
            break
        if status not in ok:
            raise KitError(f"{method} {urllib.parse.urlsplit(url).path}: HTTP {status}")
        return status, hdrs, body

    def get_manifest(self, ref: str) -> bytes:
        _, hdrs, body = self._call("GET", f"/v2/{self.repo}/manifests/{ref}", cap=MANIFEST_MAX,
                                   headers={"Accept": MANIFEST_MEDIA_TYPE})
        if hdrs.get("Docker-Content-Digest"):
            _check_digest(body, hdrs["Docker-Content-Digest"].strip(), what="manifest")
        if ref.startswith("sha256:"):
            _check_digest(body, ref, what="manifest")
        return body

    def has_manifest(self, ref: str) -> bool:
        """Whether the registry serves a manifest under `ref` (200) or none (404); any other answer is an error. The
        release tool asks before a push: a tag list can lag or be cut short, the manifest under the tag cannot."""
        status, _, _ = self._call("GET", f"/v2/{self.repo}/manifests/{ref}", cap=MANIFEST_MAX,
                                  headers={"Accept": MANIFEST_MEDIA_TYPE}, ok=(200, 404))
        return status == 200

    def get_blob(self, descriptor: dict, cap: int) -> bytes:
        size = descriptor.get("size")
        if not isinstance(size, int) or isinstance(size, bool) or not 0 <= size <= cap:
            raise KitError(f"blob size {size!r} is outside the limit of {cap} bytes")
        digest = descriptor.get("digest")
        if not isinstance(digest, str) or not re.fullmatch(r"sha256:[0-9a-f]{64}", digest):
            raise KitError(f"unsupported blob digest {digest!r}")
        _, _, body = self._call("GET", f"/v2/{self.repo}/blobs/{digest}", cap=cap)
        _check_digest(body, digest, size, what=descriptor.get("mediaType", "blob"))
        return body

    def list_tags(self, missing_ok: bool = False) -> list[str]:
        """The package's tags. missing_ok: a 404 on the first page means the package has no version yet, as before its
        first push (run 38022388249); only the release tool asks for that, so install and update still refuse it."""
        tags, target = [], f"/v2/{self.repo}/tags/list"
        for page_no in range(100):
            status, hdrs, body = self._call("GET", target, cap=MANIFEST_MAX, ok=(200, 404) if missing_ok and page_no == 0 else (200,))
            if status == 404:
                return []
            try:
                page = json.loads(body).get("tags") or []
            except (ValueError, AttributeError):
                raise KitError("tag list is not JSON") from None
            tags += [t for t in page if isinstance(t, str)]
            m = re.search(r'<([^>]+)>\s*;\s*rel="?next"?', hdrs.get("Link", ""))
            if not m:
                return tags
            target = urllib.parse.urljoin(self.base + target if "://" not in target else target, m.group(1))
        raise KitError("tag list has too many pages")

    def blob_exists(self, digest: str) -> bool:
        status, _, _ = self._call("HEAD", f"/v2/{self.repo}/blobs/{digest}", ok=(200, 404))
        return status == 200

    def push_blob(self, data: bytes) -> str:
        digest = "sha256:" + _sha256(data)
        if self.blob_exists(digest):
            return digest
        _, hdrs, _ = self._call("POST", f"/v2/{self.repo}/blobs/uploads/", data=b"", ok=(202,))
        if not hdrs.get("Location"):
            raise KitError("upload session has no Location")
        loc = urllib.parse.urljoin(self.base + f"/v2/{self.repo}/blobs/uploads/", hdrs["Location"])
        loc += ("&" if "?" in loc else "?") + urllib.parse.urlencode({"digest": digest})
        self._call("PUT", loc, data=data, ok=(201,),
                   headers={"Content-Type": "application/octet-stream", "Content-Length": str(len(data))})
        return digest

    def push_manifest(self, tag: str, manifest: bytes) -> None:
        self._call("PUT", f"/v2/{self.repo}/manifests/{tag}", data=manifest, ok=(201,),
                   headers={"Content-Type": MANIFEST_MEDIA_TYPE})


def make_registry(package: str) -> Registry:
    return Registry(package, registry_token(package))


def push_release(reg: Registry, version: str, archive: bytes, signature: bytes, annotations: dict) -> str:
    """Push config, archive, signature and manifest under tag `version`; returns the manifest digest."""
    for blob in (EMPTY_CONFIG_BLOB, archive, signature):
        reg.push_blob(blob)
    manifest = build_manifest(archive, signature, annotations)
    reg.push_manifest(version, manifest)
    return "sha256:" + _sha256(manifest)


def publish_release(reg: Registry, version: str, archive: bytes, signature: bytes, signer: str, revision: str = "",
                    source: str = "") -> str:
    """Verify `signature` over `archive` with `signer`, then push the release under the tag `version`. Return the
    manifest digest. A release is never replaced, so this refuses a version that the registry already holds.

    One exception applies (REC-AUDIT-006 TOOL-1). The manifest under the tag can be byte for byte the manifest that
    this call would push: the same archive, signature, version, revision and source. Then the release is already
    there. This pushes nothing and returns that digest. A re-run of a publish whose read-back failed after the PUT
    then ends green. The list of successful runs (release_names.py counts BUILD numbers from it) then includes the
    release. A re-run gives the same bytes, because the archive is reproducible and an Ed25519 signature is
    deterministic. Any other content is refused.

    A version in the tag list with no manifest under the tag is refused with its own message. The registry is then
    not in a state that this function can judge.

    The release workflow runs this from the installer inside the archive it has just verified. So the job that may
    write packages runs no other code of the repository (audit4-F067). The registry's package permissions remain the
    last line.

    Not atomic (review4-lows-rest-2): the blobs go first and the manifest PUT under the tag is the one step that makes a
    release, so a publish cut short leaves no tag and a rerun completes it. But the registry offers no create-only PUT:
    a second publisher of the same version between the check and the PUT replaces the tag. The workflow's concurrency
    group serializes releases; the read-back after the PUT reports a replacement it sees, not one landing later."""
    if not VERSION_RE.fullmatch(version):
        raise KitError(f"{version!r} is not X.Y.Z")
    verify_sshsig(archive, signature, signer)
    annotations = {"org.opencontainers.image.version": version, "org.opencontainers.image.source": source,
                   "org.opencontainers.image.revision": revision, "org.opencontainers.image.title": "sdd-kit"}
    if reg.has_manifest(version):
        manifest = build_manifest(archive, signature, annotations)
        if reg.get_manifest(version) == manifest:
            print(f"{version} is already published with the same archive, signature and revision: nothing pushed",
                  file=sys.stderr)
            return "sha256:" + _sha256(manifest)
        raise KitError(f"{version} is already published with other content; a release is never replaced")
    if version in reg.list_tags(missing_ok=True):   # review round 1 L-7: listed, but no manifest is served under it
        raise KitError(f"{version} is already published: the tag list shows it, but the registry serves no manifest under "
                       "it; nothing is pushed, and a release is never replaced (ask the package's owner to check it)")
    digest = push_release(reg, version, archive, signature, annotations)
    if "sha256:" + _sha256(reg.get_manifest(version)) != digest:
        raise KitError(f"{version} under the tag is not the manifest just pushed ({digest}); a concurrent publish replaced it")
    return digest


def _fetch(reg: Registry, version: str, signer: str, pin_sha256: str | None):
    archive_desc, sig_desc = _check_manifest(reg.get_manifest(version))
    if pin_sha256 is not None and archive_desc.get("digest") != "sha256:" + pin_sha256:
        # refused before downloading: the manifest is untrusted, the pin is not
        raise KitError(f"archive descriptor {archive_desc.get('digest')} does not match the pin sha256:{pin_sha256}")
    archive = reg.get_blob(archive_desc, ARCHIVE_MAX)   # checked against the descriptor digest and size
    sha = _sha256(archive)
    if pin_sha256 is not None and sha != pin_sha256:
        raise KitError(f"archive sha256 {sha} does not match the pin {pin_sha256}")
    verify_sshsig(archive, reg.get_blob(sig_desc, SIGNATURE_MAX), signer)
    entries = read_archive(archive)
    stamped = next((d for p, is_dir, d, _ in entries if p == VERSION_MEMBER and not is_dir), None)
    if stamped != (version + "\n").encode():
        got = "missing" if stamped is None else repr(stamped.decode("utf-8", "replace").strip()[:40])
        raise KitError(f"release tagged {version} carries {VERSION_MEMBER} {got}; refusing a mislabelled release")
    return archive, sha, entries


def fetch_release(reg: Registry, version: str, signer: str, pin_sha256: str | None = None) -> tuple[bytes, str]:
    """Download and verify one release; returns (archive bytes, archive sha256)."""
    return _fetch(reg, version, signer, pin_sha256)[:2]


# --- archive ------------------------------------------------------------------------------------------------------
def read_archive(archive: bytes) -> list[tuple[str, bool, bytes | None, int]]:
    """Validated members as (path, is_dir, data, mode). Refuses anything but plain files and directories."""
    d = zlib.decompressobj(wbits=31)
    try:
        raw = d.decompress(archive, UNPACKED_MAX + 1)
    except zlib.error:
        raise KitError("archive is not gzip data") from None
    if len(raw) > UNPACKED_MAX or d.unconsumed_tail:
        raise KitError(f"archive unpacks to more than {UNPACKED_MAX} bytes")
    if not d.eof or d.unused_data:
        raise KitError("archive gzip stream is truncated or has trailing data")
    out, seen = [], set()
    try:
        with tarfile.open(fileobj=io.BytesIO(raw), mode="r:") as tf:
            for m in tf:
                name = m.name
                parts = name.rstrip("/").split("/") if m.isdir() else name.split("/")
                if not name or name.startswith("/") or "\\" in name or any(p in ("", ".", "..") for p in parts):
                    raise KitError(f"archive member {name!r} has an unsafe path")
                path = "/".join(parts)
                if path in seen or len(seen) >= MEMBERS_MAX:
                    raise KitError(f"archive member {name!r} is duplicated or over the member limit")
                seen.add(path)
                if m.isdir():
                    out.append((path, True, None, 0o755))
                elif m.type in (tarfile.REGTYPE, tarfile.AREGTYPE):
                    out.append((path, False, tf.extractfile(m).read(), 0o755 if m.mode & 0o111 else 0o644))
                else:
                    kind = "symlink" if m.issym() else "hardlink" if m.islnk() else "special file"
                    raise KitError(f"archive member {name!r} is a {kind}; only files and directories are allowed")
    except tarfile.TarError as e:
        raise KitError(f"archive is not a valid tar: {e}") from None
    return out


def _tree_hashes(kit: Path) -> dict | None:
    files = {}
    for dirpath, dirnames, filenames in os.walk(kit):
        dirnames[:] = [x for x in dirnames if x != "__pycache__"]   # bytecode; removed by installed_matches
        for name in dirnames + filenames:
            p = Path(dirpath, name)
            if p.is_symlink() or not (p.is_dir() or p.is_file()):
                return None
        for name in filenames:
            rel = Path(dirpath, name).relative_to(kit).as_posix()
            if rel not in (".installed", KIT_ARCHIVE):
                files[rel] = _sha256(Path(dirpath, name).read_bytes())
    return files


def _drop_pycache(kit: Path) -> bool:
    # A planted .pyc whose header matches the source's mtime and size would run instead of the verified source.
    try:
        for dirpath, dirnames, _ in os.walk(kit):
            for name in [x for x in dirnames if x == "__pycache__"]:
                p = Path(dirpath, name)
                p.unlink() if p.is_symlink() else shutil.rmtree(p)
                dirnames.remove(name)
    except OSError:
        return False
    return True


def installed_matches(root: Path, pin: dict) -> bool:
    """True when .sdd/kit holds exactly the pinned release, untouched (its __pycache__ directories are removed).

    Nothing in the tree vouches for itself: .installed is a note, and the tree is compared with the kept archive,
    which counts only when its SHA-256 equals the pin. A checkout that commits a forged .sdd/kit therefore gets a
    fresh install, not a pass."""
    sdd, kit = root / ".sdd", root / KIT_DIR
    if sdd.is_symlink() or kit.is_symlink() or not kit.is_dir():
        return False
    try:
        kept = kit / KIT_ARCHIVE
        if kept.is_symlink() or kept.stat().st_size > ARCHIVE_MAX:
            return False
        archive = kept.read_bytes()
    except OSError:
        return False
    if _sha256(archive) != pin["sha256"]:
        return False
    try:
        expected = {p: _sha256(d) for p, is_dir, d, _ in read_archive(archive) if not is_dir}
    except KitError:
        return False
    return _tree_hashes(kit) == expected and _drop_pycache(kit)


def _mkdirs(base: Path, d: Path) -> None:
    """Create d and its missing parents below base, each owner-only (DIR_MODE). os.mkdir sets the mode at creation, so
    no directory is ever chmod-ed: a chmod to any mode from 0o650 up is a blocking Semgrep finding in CyberOS's gate
    (insecure-file-permissions, review 6066329394 B1), and the kit is read only by the account that installed it."""
    p = base
    for part in d.relative_to(base).parts:
        p = p / part
        if not p.is_dir():
            os.mkdir(p, DIR_MODE)


def unpack(root: Path, entries, pin: dict, archive: bytes | None = None) -> None:
    """Write `entries` (and the verified `archive`) to a fresh directory under .sdd/, then swap it in as .sdd/kit."""
    sdd = root / ".sdd"
    if sdd.is_symlink() or (sdd.exists() and not sdd.is_dir()):
        # a checkout could point .sdd elsewhere and have the kit written (and an old tree removed) outside the root
        raise KitError(f"{sdd} is a symlink or not a directory; refusing to unpack through it")
    sdd.mkdir(exist_ok=True)
    tmp = Path(tempfile.mkdtemp(prefix=".kit-new-", dir=sdd))
    try:
        files = {}
        for path, is_dir, data, mode in entries:
            target = tmp.joinpath(*path.split("/"))
            if is_dir:
                _mkdirs(tmp, target)
                continue
            _mkdirs(tmp, target.parent)
            fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_NOFOLLOW", 0), 0o600)
            with os.fdopen(fd, "wb") as f:
                f.write(data)
            os.chmod(target, mode)
            files[path] = _sha256(data)
        record = {"package": pin["package"], "version": pin["version"], "sha256": pin["sha256"], "files": files}
        (tmp / ".installed").write_text(json.dumps(record, indent=1, sort_keys=True) + "\n", encoding="utf-8")
        if archive is not None:
            (tmp / KIT_ARCHIVE).write_bytes(archive)
            os.chmod(tmp / KIT_ARCHIVE, 0o644)
        # tmp itself comes from mkdtemp, which creates it owner-only (0o700)
        kit, old = root / KIT_DIR, None
        if kit.exists() or kit.is_symlink():
            old = sdd / f".kit-old-{secrets.token_hex(6)}"
            os.rename(kit, old)
        try:
            os.rename(tmp, kit)
        except OSError:
            if old:
                os.rename(old, kit)
            raise
        tmp = None
        if old:
            old.unlink() if old.is_symlink() else shutil.rmtree(old, ignore_errors=True)
    except OSError as e:
        raise KitError(f"cannot unpack into {KIT_DIR}: {e}") from None
    finally:
        if tmp is not None:
            shutil.rmtree(tmp, ignore_errors=True)


# --- commands -----------------------------------------------------------------------------------------------------
def _version_key(v: str) -> tuple:
    return tuple(int(x) for x in v.split("."))


def newer_versions(current: str, tags: list[str]) -> list[str]:
    """Every strict X.Y.Z tag above `current`, highest first, each once."""
    return sorted({t for t in tags if VERSION_RE.fullmatch(t) and _version_key(t) > _version_key(current)},
                  key=_version_key, reverse=True)


def choose_update(current: str, tags: list[str]) -> str | None:
    """The highest strict X.Y.Z tag above `current`, or None."""
    newer = newer_versions(current, tags)
    return newer[0] if newer else None


# --- the install contract (install_contract.py, T-INST01-01) -------------------------------------------------------
# This file is committed alone into a project as sdd/kit.py, so it cannot import install_contract.py there. These are
# its own copies of the contract's actions, report lines and one refusal; test_install_contract.py checks that they
# agree with install_contract.py.
SETUP_ACTIONS = ("create", "change", "leave")
SETUP_REFUSALS = {"kit-dir-unsafe": ".sdd is a symbolic link or not a directory; move it away, then run the command again"}


def setup_case(root: Path) -> str:
    """greenfield, brownfield or bluefield, as install_contract.detect_case decides it."""
    if os.path.lexists(root / CONFIG_PATH):
        return "bluefield"
    if not root.is_dir() or all(p.name in (".git", ".sdd") for p in root.iterdir()):
        return "greenfield"
    return "brownfield"


def setup_undo(root: Path) -> str:
    """The undo command of the report, to paste from any directory: it names the kit of `root` (INST-7)."""
    return "rm -r " + shlex.quote(str(root / KIT_DIR))


def setup_report(root: Path, action: str, refusals: list) -> str:
    """The setup report of `install`, in the form of install_contract.render. It writes only the git-ignored .sdd/kit,
    so the tree before setup is the tree after it."""
    assert action in SETUP_ACTIONS, action
    out = [f"setup report: kit.py install in {root} (case: {setup_case(root)})", "tree before setup: this setup does not change it"]
    if refusals:
        out.append("paths: none, because a refusal stops this setup before it writes")
    else:
        out += ["paths:", f"  {action:<6}  {KIT_DIR}/ (the pinned release, git-ignored)"]
    out.append("refusals: none" if not refusals else "refusals:")
    out += [f"  [setup:{code}] {SETUP_REFUSALS[code]}" + (f": {detail}" if detail else "") for code, detail in refusals]
    out.append("nothing is written" if refusals else f"undo: {setup_undo(root)}")
    return "\n".join(out)


def install(root: Path, pin: dict, registry: Registry | None = None, report=None) -> str:
    """Install the pinned release. The setup report goes to `report` (default: stderr) before any write; stdout keeps
    the one result line."""
    report = report or (lambda text: print(text, file=sys.stderr))
    if installed_matches(root, pin):   # nothing to write: one line, not the whole report (review L4, less noise for agents)
        report(f"setup: {KIT_DIR}/ already holds the pinned release; nothing is written")
        return f"sdd-kit {pin['version']} already installed in {KIT_DIR}"
    reg = registry or make_registry(pin["package"])
    archive, _, entries = _fetch(reg, pin["version"], pin["signer"], pin["sha256"])
    sdd = root / ".sdd"
    refusals = [("kit-dir-unsafe", str(sdd))] if sdd.is_symlink() or (sdd.exists() and not sdd.is_dir()) else []
    action = "change" if os.path.lexists(root / KIT_DIR) else "create"
    report(setup_report(root, action, refusals))
    if refusals:
        raise KitError(f"[setup:kit-dir-unsafe] {sdd} is a symlink or not a directory; refusing to unpack through it; nothing is written")
    unpack(root, entries, pin, archive)
    return f"sdd-kit {pin['version']} installed in {KIT_DIR}"


def _report_stderr(line: str) -> None:
    print(f"kit: {line}", file=sys.stderr)


def check_update(pin: dict, registry: Registry | None = None, report=None, accept=None) -> tuple[str, str, bytes] | None:
    """(version, sha256, archive) of the newest verified release above the pin, or None when no tag is newer.

    The newer strict X.Y.Z tags are tried from the highest down, so one broken or mislabelled tag does not block
    every update: each refused release goes to `report` (default: one line on stderr) with its reason, and the first
    that verifies is returned. `accept(archive)` may refuse a verified release too, by returning the reason (update
    passes over one without the installer the same way, nit b of review 6078274992). When newer tags exist but none
    verifies, KitError says so."""
    report = report or _report_stderr
    reg = registry or make_registry(pin["package"])
    newer = newer_versions(pin["version"], reg.list_tags())
    for new in newer:
        try:
            archive, sha = fetch_release(reg, new, pin["signer"])   # signed by the PINNED key, never a key it names
            why = accept(archive) if accept else None
        except KitError as e:
            why = str(e)
        if why:
            report(f"release {new} refused: {why}")
            continue
        return new, sha, archive
    if newer:
        raise KitError(f"no newer release verifies ({len(newer)} refused); keeping {pin['version']}")
    return None


def _atomic_write(path: Path, data: bytes) -> None:
    mode = path.stat().st_mode & 0o777 if path.exists() else 0o644
    fd, tmp = tempfile.mkstemp(prefix=f".{path.name}.", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(data)
        os.chmod(tmp, mode)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def _installer_of(archive: bytes) -> bytes | None:
    return next((d for p, is_dir, d, _ in read_archive(archive) if p == INSTALLER_MEMBER and not is_dir), None)


def _inert(line: str, limit: int = 300) -> str:
    """A refusal reason as plain text for a pull-request body: a registry can put text into it (an error, a field), so
    only printable ASCII without backticks is kept, cut to `limit`, and it is shown indented as a code block, where
    links, mentions and markup do not render."""
    return "    " + "".join(ch if " " <= ch <= "~" and ch != "`" else "?" for ch in line)[:limit]


def update(config: Path, pin: dict, registry: Registry | None = None, installer: Path | None = None) -> str:
    # While the kit is off, update asks no registry and writes nothing: the pin and this file stay byte for byte
    # (REQ-KITOFF-02, REQ-KITOFF-07). Read from the file update would rewrite, before anything else.
    if kit_off(config):
        return f"{config}: [kit] off = true: the kit is off, update writes nothing"
    refused = []   # also in the returned lines, so the update pull request's body shows what was passed over (nit a)
    def report(line):
        refused.append(_inert(line)); _report_stderr(line)
    found = check_update(pin, registry, report, lambda a: None if _installer_of(a) is not None else f"it has no {INSTALLER_MEMBER}")
    if found is None:
        return "up to date"
    new, sha, archive = found
    member = _installer_of(archive)
    raw = config.read_bytes()
    rewritten = rewrite_pin(raw, new, sha)
    installer = Path(installer or __file__).resolve()
    changed = installer.read_bytes() != member
    _atomic_write(config, rewritten)
    if changed:
        _atomic_write(installer, member)
    # at most 20 listed, so a registry with many refused tags cannot push the body past GitHub's limit (nit 3, 6083604295)
    shown = refused[:20] + ([f"    ... and {len(refused) - 20} more (see the job log)"] if len(refused) > 20 else [])
    head = (["Releases passed over (registry text, shown as code):", ""] + shown + [""]) if refused else []
    return "\n".join(head + [f"{config}: [kit] version {pin['version']} -> {new}",
                      f"{config}: [kit] sha256 {pin['sha256']} -> {sha}",
                      f"{installer}: " + (f"replaced with the release's {INSTALLER_MEMBER}" if changed else "unchanged")])


def _git(root: Path, *args: str) -> str | None:
    """stdout of one git command in `root`, or None when it fails or git is missing."""
    out = _git_bytes(root, *args)
    return None if out is None else out.decode("utf-8", "replace")


def _git_bytes(root: Path, *args: str) -> bytes | None:
    try:
        r = subprocess.run(["git", "-C", str(root), *args], capture_output=True, timeout=TIMEOUT)
    except (OSError, subprocess.SubprocessError):
        return None
    return r.stdout if r.returncode == 0 else None


def _committed_text(root: Path, rev: str, rel: str) -> str | None:
    """The file `rel` as committed in `rev`, decoded as install reads a file (_read_text: strict UTF-8, no newline
    translation); None when the revision has no such file. KitError when it is not UTF-8."""
    raw = _git_bytes(root, "cat-file", "blob", f"{rev}:{rel}")
    if raw is None:
        return None
    try:
        return raw.decode("utf-8")
    except UnicodeDecodeError as e:
        raise KitError(f"{rev}:{rel} is not UTF-8: {e}") from None


def _repo_rel(root: Path, config: Path) -> str:
    """The configuration file's path inside the git repository holding `root`."""
    top = _git(root, "rev-parse", "--show-toplevel")
    if top is None:
        raise KitError(f"{root} is not a git repository: cannot read the history of {config.name}")
    try:
        return config.resolve().relative_to(Path(top.strip()).resolve()).as_posix()
    except ValueError:
        raise KitError(f"{config} is outside the repository {top.strip()}") from None


def _off_at(root: Path, commit: str, rel: str) -> bool:
    """Whether the file `rel` as committed in `commit` sets [kit] off = true. A revision without the file, or whose
    [kit] table (or text: not UTF-8) is refused, was not off."""
    try:
        text = _committed_text(root, commit, rel)
        if text is None:
            return False
        table = _parse_kit(text, f"{commit[:12]}:{rel}")
    except KitError:
        return False
    return table is not None and table.get(OFF_KEY) is True


def _check_ref(ref: str) -> None:
    """A revision git cannot take for an option."""
    if not ref or ref.startswith("-") or any(c.isspace() or c == "\0" for c in ref):
        raise KitError(f"{ref!r} is not a revision")


def off_since(root: Path, config: Path, ref: str = "HEAD") -> str:
    """The commit that turned the kit off: the newest commit on `ref`'s first-parent history whose change of the
    configuration file, against its first parent, set [kit] off = true (on a base branch, the merge that turned it
    off; REQ-KITOFF-02). Needs the whole history: a shallow clone is refused, since its oldest commit would look like
    the one that set the key."""
    _check_ref(ref)
    rel = _repo_rel(root, config)
    if (_git(root, "rev-parse", "--is-shallow-repository") or "").strip() == "true":
        raise KitError("the clone is shallow: finding the commit that turned the kit off needs the base branch's "
                       "whole history (fetch it, e.g. actions/checkout with fetch-depth: 0)")
    # rev-list, not log: with log.showSignature on, git log prints the signature before the id (audit KO-9)
    log = _git(root, "rev-list", "--first-parent", ref, "--", rel)
    if log is None:
        raise KitError(f"cannot read the history of {rel} on {ref}")
    for commit in log.split():
        if not _off_at(root, commit, rel):
            break   # the newest committed state is on: the off being asked about is not committed
        parent = _git(root, "rev-parse", "--verify", "--quiet", f"{commit}^1")
        if parent is None or not _off_at(root, parent.strip(), rel):
            return commit
    raise KitError(f"the kit is off, but no commit on the first-parent history of {ref} sets [kit] off in {rel}"
                   " (is the change not committed yet?)")


def state(root: Path, config: Path, ref: str | None = None) -> str:
    """"on", or "off since <commit>". With `ref`, the file is read as committed there and the commit is looked for
    on its history (a check reads the base branch, REQ-KITOFF-04). A `ref` that holds no such file is on: no kit is set
    up there. Without `ref`, the working file and HEAD's history (the command does this only when git cannot read a commit).
    This file stands alone, so it judges only the [kit] table (and, with tomllib, that the file is TOML): a
    configuration with a problem elsewhere still reads off here, where review_evidence.kit_state, which loads the
    whole configuration with sdd_config, reads it as on. The update job, the only user of this reading in CI, then
    writes nothing, which errs on the side of writing nothing."""
    if ref is None:
        off = kit_off(config)
    else:
        _check_ref(ref)
        rel = _repo_rel(root, config)
        text = _committed_text(root, ref, rel)   # strict, as install reads it: invalid UTF-8 is refused, never "off"
        if text is None:
            if (_git(root, "rev-parse", "--verify", "--quiet", f"{ref}^{{tree}}") is None
                    or _git(root, "rev-parse", "--verify", "--quiet", f"{ref}:{rel}") is not None):
                raise KitError(f"cannot read {rel} at {ref}")   # no such revision, or a file whose object is missing
            return "on"
        table = _parse_kit(text, f"{ref}:{rel}")
        off = table is not None and table.get(OFF_KEY) is True
    return f"off since {off_since(root, config, ref or 'HEAD')}" if off else "on"


# The names of the working branch and the revision that a check reads. This file stands alone (a project runs it before the
# kit is installed), so it reads the two keys of [implementation] itself: sdd_config.working_branches() gives the same
# names, and test_kit.py holds the two to the same answers. default_ref() is the one function that selects the revision:
# review_evidence.kit_ref() gives it to status.py and to sdd_init.py (audit KO-3).
_NAME = r'"([^"\\]*)"'
_BRANCH_LINE = re.compile(rf"branch\s*=\s*{_NAME}$")
_ALIASES_LINE = re.compile(rf"branch_aliases\s*=\s*(\[\s*(?:{_NAME}\s*,\s*)*(?:{_NAME}\s*)?\])$")
_STRING = re.compile(r'"(?:[^"\\]|\\.)*"' r"|'[^']*'")
_CODE = re.compile(rf"({_STRING.pattern})|#.*")
_BARE = r"[A-Za-z0-9_-]+(?:\s*\.\s*[A-Za-z0-9_-]+)*"
_BARE_HEADER = re.compile(rf"\[\s*({_BARE})\s*\]$|\[\[\s*({_BARE})\s*\]\]$")
_NAMES_LIKE = re.compile(r"""\s*["']?(?:branch|branch_aliases)["']?\s*=""")
_IMPLEMENTATION_LIKE = re.compile(r"""\s*["']?implementation["']?\s*[.=]""")


def _read_names(text: str, where) -> dict:
    """The keys branch and branch_aliases of [implementation], for Python 3.10 (no tomllib). A form that this reader does
    not take is refused, never read as a key that is not set."""
    def refuse(n):
        raise KitError(f"{where}:{n}: this form of implementation.branch or branch_aliases cannot be read without tomllib "
                       "(Python 3.10); name the revision with --ref")
    _fallback_refusals(text, where)
    out, table, lines, i = {}, None, _toml_lines(text), 0
    while i < len(lines):
        if _opens_triple(lines[i]): refuse(i + 1)
        line = _CODE.sub(lambda m: m.group(1) or "", lines[i]).strip(); i += 1   # without its comment
        if line.startswith("["):
            m = _BARE_HEADER.match(line)
            if not m: refuse(i)   # a quoted name, or a header that is broken
            table = re.sub(r"\s", "", m.group(1) or m.group(2))
            if table == "implementation" and (m.group(2) or "" in out): refuse(i)   # twice, or an array of tables
            if table == "implementation": out[""] = True
            continue
        if table is None and _IMPLEMENTATION_LIKE.match(line): refuse(i)
        first = i
        while (code := _STRING.sub("", line)).count("[") > code.count("]"):   # an array on more than one line
            if i == len(lines): refuse(first)
            if _opens_triple(lines[i]): refuse(i + 1)
            line += " " + _CODE.sub(lambda m: m.group(1) or "", lines[i]).strip(); i += 1
        if code.count("[") > 1: refuse(first)   # an array in an array
        if table != "implementation" or not _NAMES_LIKE.match(line): continue
        m, a = _BRANCH_LINE.match(line), _ALIASES_LINE.match(line)
        if not (m or a) or ("branch" if m else "branch_aliases") in out: refuse(first)   # another form, or a key twice
        if m: out["branch"] = m.group(1)
        else: out["branch_aliases"] = re.findall(_NAME, a.group(1))
    out.pop("", None)
    return out


def working_names(config: Path) -> list[str]:
    """The names of the working branch in the file `config`: implementation.branch, then each name of branch_aliases that
    is not empty and not a repeat. Empty when implementation.branch is not set."""
    text, tomllib = _read_text(config), None
    if os.environ.get("SDD_FORCE_TOML_FALLBACK") != "1":
        try:
            import tomllib
        except ImportError:
            pass
    if tomllib is None:
        table = _read_names(text, config)
    else:
        try:
            table = tomllib.loads(text).get("implementation")
        except tomllib.TOMLDecodeError as e:
            raise KitError(f"{config}: {e}") from None
    if not isinstance(table, dict): return []
    branch, aliases = table.get("branch"), table.get("branch_aliases")
    if not isinstance(branch, str) or not branch: return []
    return list(dict.fromkeys([branch, *(a for a in (aliases if isinstance(aliases, list) else []) if isinstance(a, str) and a)]))


def default_ref(root: Path, names: list[str]) -> tuple[str, str | None]:
    """(revision, note): the revision where the kit's state is read when a caller names none. SDD_KIT_REF comes first, and
    the gate sets it. Next comes the remote base branch of a pull-request run. Next, a run in CI reads HEAD, because a push
    run checks what it pushed. Any other run is local: it reads origin/<name> for the first of `names` (the working
    branch's) that resolves, and it reads HEAD when none does. The note is the line that a local run prints; else None.
    git is not asked to fetch: a remote branch is read as the last fetch left it."""
    if os.environ.get("SDD_KIT_REF"): return os.environ["SDD_KIT_REF"], None
    if os.environ.get("GITHUB_BASE_REF"): return f"origin/{os.environ['GITHUB_BASE_REF']}", None
    if os.environ.get("GITHUB_ACTIONS") == "true": return "HEAD", None
    if not names: return "HEAD", "kit state read at HEAD: implementation.branch is not set"
    refs = [f"refs/remotes/origin/{n}" for n in names]
    for ref in refs:
        if _git(root, "rev-parse", "--verify", "--quiet", ref + "^{commit}"): return ref, f"kit state read at {ref}"
    return "HEAD", (f"kit state read at HEAD: {' and '.join(refs)} do{'es' if len(refs) == 1 else ''} not resolve here. The"
                    f" gate reads the base branch. To read it here, run {' or '.join(f'git fetch origin {n}' for n in names)},"
                    " for the name that origin holds")


def _state_ref(root: Path, config: Path, ref: str | None) -> tuple[str | None, str]:
    """(revision, the line that names it) for the command `state`. None: git cannot read a commit (no commit yet, no git,
    or a folder that git refuses), so only the working file can be read."""
    if ref is not None: return ref, f"kit state read at {ref}"
    ref, note = default_ref(root, working_names(config))
    commit = (_git(root, "rev-parse", "--verify", "--quiet", ref + "^{commit}") or "").strip()
    if ref == "HEAD" and not commit: return None, "kit state read in the working file: git cannot read a commit here"
    note = note or f"kit state read at {ref}"
    return ref, note + (f" (commit {commit[:12]}, as this clone last fetched it)" if ref.startswith("refs/remotes/") else "")


def find_root(root: str | None, config: str | None) -> tuple[Path, Path]:
    """(project root, config path). --root is taken as given; --config alone means the current directory."""
    if root is not None or config is not None:
        r = Path(root if root is not None else ".").resolve()
        return r, Path(config).resolve() if config is not None else r / CONFIG_PATH
    here = Path.cwd().resolve()
    for d in (here, *here.parents):
        if (d / CONFIG_PATH).is_file():
            return d, d / CONFIG_PATH
    raise KitError(f"no {CONFIG_PATH} in {here} or any parent; pass --root")


class _Parser(argparse.ArgumentParser):
    def error(self, message):
        raise KitError(message)


def main(argv=None) -> int:
    p = _Parser(prog="kit.py", description="Install and update the pinned sdd-kit release.")
    sub = p.add_subparsers(dest="cmd", required=True)
    for name in ("install", "check-update", "update", "state"):
        s = sub.add_parser(name)
        s.add_argument("--root", help="project root (default: nearest directory above holding sdd/sdd.toml)")
        s.add_argument("--config", help="sdd.toml holding the [kit] pin (default: <root>/sdd/sdd.toml)")
        if name == "state":
            s.add_argument("--ref", help="read the file as committed at REF and search REF's history (default: the "
                                         "revision that status.py reads, origin/<implementation.branch> on your machine)")
    v = sub.add_parser("verify")
    v.add_argument("archive")
    v.add_argument("signature")
    v.add_argument("--signer", required=True)
    try:
        a = p.parse_args(argv)
        if a.cmd == "verify":
            archive, sig = Path(a.archive), Path(a.signature)
            if archive.stat().st_size > ARCHIVE_MAX or sig.stat().st_size > SIGNATURE_MAX:
                raise KitError("archive or signature exceeds the size limit")
            data = archive.read_bytes()
            verify_sshsig(data, sig.read_bytes(), a.signer)
            print(_sha256(data))
            return 0
        root, config = find_root(a.root, a.config)
        if a.cmd == "state":
            ref, line = _state_ref(root, config, a.ref)
            print(line, file=sys.stderr)
            print(state(root, config, ref))
            return 0
        pin = read_pin(config)
        if a.cmd == "install":
            print(install(root, pin))
        elif a.cmd == "check-update":
            found = check_update(pin)
            print(json.dumps({"version": found[0], "sha256": found[1]}) if found else "up to date")
        else:
            print(update(config, pin))
        return 0
    except KitError as e:
        print(f"kit: {e}", file=sys.stderr)
    except OSError as e:
        print(f"kit: {e.filename or ''}{': ' if e.filename else ''}{e.strerror or e}", file=sys.stderr)
    return 1


if __name__ == "__main__":
    sys.exit(main())
