#!/usr/bin/env python3
"""Tests for the kit installer (kit.py): Ed25519 and SSHSIG verification, the registry client, safe unpacking and
the install, check-update and update commands. No network: the registry is a fake on 127.0.0.1 whose blob GETs
redirect to a blob path that fails the test if any Authorization header reaches it. By default that path is on the
registry's own origin; the Install tests move it to a second loopback server, which kit.py reaches only because they
name it in Registry(loopback_origins=...): a redirect never opens plain http by itself.

  python3 -m unittest sdd/tools/test_kit_install.py
  SDD_FORCE_TOML_FALLBACK=1 python3 -m unittest sdd/tools/test_kit_install.py   # as on Python 3.10 (no tomllib)

Signature tests use ssh-keygen when it is present (it makes the real signatures; kit.py never runs it).
"""
import base64, contextlib, hashlib, importlib.util, io, json, os, shutil, subprocess, sys, tarfile, tempfile, threading
import unittest, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kit

SSH_KEYGEN = shutil.which("ssh-keygen")
REPO = "cyberskill-official/sdd-kit"
TOKEN = "test-secret"          # the registry credential the fake token endpoint requires
BEARER = "bearer-from-fake"


def sha(b):
    return hashlib.sha256(b).hexdigest()


def make_archive(files=None, extra=None, dirs=True, version="0.1.0"):
    """gzip tar in the kit layout, stamped with `version` (None: unstamped); `extra(tf)` may add hostile members."""
    files = dict(files if files is not None else {
        "sdd/tools/kit.py": b"# installer v2\n", "sdd/tools/status.py": b"print('status')\n",
        ".github/workflows/sdd.yml": b"name: sdd\n", "docs/guide/kit.md": b"# Kit\n"})
    if version is not None:
        files[kit.VERSION_MEMBER] = (version + "\n").encode()
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w:gz") as tf:
        for d in sorted({str(Path(p).parent) for p in files}) if dirs else ():
            ti = tarfile.TarInfo(d)
            ti.type, ti.mode = tarfile.DIRTYPE, 0o700
            tf.addfile(ti)
        for name, data in files.items():
            ti = tarfile.TarInfo(name)
            ti.size, ti.mode = len(data), 0o775 if name.endswith("status.py") else 0o600
            tf.addfile(ti, io.BytesIO(data))
        if extra:
            extra(tf)
    return buf.getvalue()


def keygen(d, name, kind="ed25519", bits=None):
    path = Path(d, name)
    cmd = [SSH_KEYGEN, "-q", "-t", kind, "-N", "", "-C", "sdd-kit", "-f", str(path)] + (["-b", bits] if bits else [])
    subprocess.run(cmd, check=True, capture_output=True)
    return path, Path(str(path) + ".pub").read_text().strip()


def sign(d, key, data, namespace="sdd-kit"):
    f = Path(tempfile.mkstemp(dir=d)[1])
    f.write_bytes(data)
    subprocess.run([SSH_KEYGEN, "-Y", "sign", "-n", namespace, "-f", str(key), str(f)], check=True, capture_output=True)
    return Path(str(f) + ".sig").read_bytes()


# --- fake registry -------------------------------------------------------------------------------------------------
class Fake:
    def __init__(self):
        self.blobs, self.manifests, self.tags, self.lies = {}, {}, [], {}
        self.missing = False   # the package does not exist yet: tags/list answers 404 until a manifest is pushed
        self.cdn_auth_seen, self.uploads, self.require_token = [], {}, True
        self.cdn_requests, self.realm = [], None   # realm: a token endpoint the challenge names instead of ours
        self.cdn = self._serve(self._cdn_handler())
        self.reg = self._serve(self._reg_handler())
        self.url = f"http://127.0.0.1:{self.reg.server_port}"
        self.cdn_url = f"http://127.0.0.1:{self.cdn.server_port}"   # the second server, another origin
        self.blob_base = self.url + "/cdn"   # where blob GETs redirect; set to cdn_url for a cross-origin hop
        self.link_base = ""                  # prefix of the tag list's next-page Link (empty: relative)

    def serve_blob(self, h):
        """A blob GET after the redirect, on either server: it must arrive without credentials."""
        self.cdn_requests.append(h.path)
        if h.headers.get("Authorization"):
            self.cdn_auth_seen.append(h.headers["Authorization"])
            h.send_response(400); h.end_headers(); return
        digest = h.path.rsplit("/", 1)[-1]
        body = self.lies.get(digest, self.blobs.get(digest))
        if body is None:
            h.send_response(404); h.end_headers(); return
        h.send_response(200)
        h.send_header("Content-Length", str(len(body)))
        h.end_headers()
        h.wfile.write(body)

    def _serve(self, handler):
        srv = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=srv.serve_forever, kwargs={"poll_interval": 0.01}, daemon=True).start()
        return srv

    def close(self):
        for s in (self.reg, self.cdn):
            s.shutdown()
            s.server_close()

    def _cdn_handler(fake):
        class H(BaseHTTPRequestHandler):
            def log_message(self, *a): pass

            def do_GET(self):
                fake.serve_blob(self)
        return H

    def _reg_handler(fake):
        class H(BaseHTTPRequestHandler):
            def log_message(self, *a): pass

            def reply(self, code, body=b"", headers=()):
                self.send_response(code)
                for k, v in headers:
                    self.send_header(k, v)
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)

            def authed(self, scope):
                if self.headers.get("Authorization") == f"Bearer {BEARER}":
                    return True
                realm = fake.realm or f"{fake.url}/token"
                self.reply(401, b"{}", [("WWW-Authenticate",
                                         f'Bearer realm="{realm}",service="fake",scope="repository:{REPO}:{scope}"')])
                return False

            def body(self):
                return self.rfile.read(int(self.headers.get("Content-Length") or 0))

            def do_GET(self):
                u = urllib.parse.urlsplit(self.path)
                q = urllib.parse.parse_qs(u.query)
                if u.path == "/token":
                    want = "Basic " + base64.b64encode(f"token:{TOKEN}".encode()).decode()
                    if fake.require_token and self.headers.get("Authorization") != want:
                        return self.reply(401)
                    return self.reply(200, json.dumps({"token": BEARER}).encode())
                if u.path.startswith("/cdn/"):
                    return fake.serve_blob(self)
                if not self.authed("pull"):
                    return
                base = f"/v2/{REPO}"
                if u.path.startswith(base + "/manifests/"):
                    ref = u.path.rsplit("/", 1)[-1]
                    if ref not in fake.manifests:
                        return self.reply(404)
                    m = fake.manifests[ref]
                    dig = fake.lies.get("manifest-digest", "sha256:" + sha(m))
                    return self.reply(200, m, [("Content-Type", kit.MANIFEST_MEDIA_TYPE),
                                               ("Docker-Content-Digest", dig)])
                if u.path.startswith(base + "/blobs/"):
                    digest = u.path.rsplit("/", 1)[-1]
                    return self.reply(307, headers=[("Location", f"{fake.blob_base}/b/{digest}")])
                if u.path == base + "/tags/list":
                    if fake.missing and not fake.manifests:
                        return self.reply(404, b'{"errors":[{"code":"NAME_UNKNOWN"}]}')
                    half = len(fake.tags) // 2
                    if "last" not in q:
                        return self.reply(200, json.dumps({"name": REPO, "tags": fake.tags[:half]}).encode(),
                                          [("Link", f'<{fake.link_base}{base}/tags/list?n={half}&last=x>; rel="next"')])
                    return self.reply(200, json.dumps({"name": REPO, "tags": fake.tags[half:]}).encode())
                self.reply(404)

            def do_HEAD(self):
                if not self.authed("pull,push"):
                    return
                digest = self.path.rsplit("/", 1)[-1]
                self.reply(200 if digest in fake.blobs else 404)

            def do_POST(self):
                if not self.authed("pull,push"):
                    return
                self.body()
                uid = f"u{len(fake.uploads)}"
                fake.uploads[uid] = True
                self.reply(202, headers=[("Location", f"/v2/{REPO}/blobs/uploads/{uid}?state=abc")])

            def do_PUT(self):
                if not self.authed("pull,push"):
                    return
                u = urllib.parse.urlsplit(self.path)
                data = self.body()
                if "/blobs/uploads/" in u.path:
                    q = urllib.parse.parse_qs(u.query)
                    if q.get("state") != ["abc"] or q.get("digest") != ["sha256:" + sha(data)]:
                        return self.reply(400)
                    fake.blobs[q["digest"][0]] = data
                    return self.reply(201)
                if "/manifests/" in u.path:
                    fake.manifests[u.path.rsplit("/", 1)[-1]] = data
                    return self.reply(201)
                self.reply(404)
        return H

    def publish(self, version, archive, sig, manifest=None):
        for b in (kit.EMPTY_CONFIG_BLOB, archive, sig):
            self.blobs["sha256:" + sha(b)] = b
        self.manifests[version] = manifest or kit.build_manifest(archive, sig, {"version": version})
        if version not in self.tags:
            self.tags.append(version)


# --- Ed25519 -------------------------------------------------------------------------------------------------------
class Ed25519Vectors(unittest.TestCase):
    VECTORS = [   # RFC 8032 section 7.1: (public key, message, signature)
        ("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a", "",
         "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b"),
        ("3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c", "72",
         "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00"),
        ("fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025", "af82",
         "6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a"),
        ("ec172b93ad5e563bf4932c70e1245034c35467ef2efd4d64ebf819683467e2bf",
         hashlib.sha512(b"abc").hexdigest(),
         "dc2a4459e7369633a52b1bf277839a00201009a3efbf3ecb69bea2186c26b58909351fc9ac90b3ecfdfbc7c66431e0303dca179c138ac17ad9bef1177331a704"),
    ]

    def test_vectors_verify_and_tampering_fails(self):
        for pk, msg, sig in self.VECTORS:
            pk, msg, sig = bytes.fromhex(pk), bytes.fromhex(msg), bytes.fromhex(sig)
            self.assertTrue(kit.ed25519_verify(pk, msg, sig))
            self.assertFalse(kit.ed25519_verify(pk, msg + b"x", sig))
            bad = bytearray(sig); bad[5] ^= 1
            self.assertFalse(kit.ed25519_verify(pk, msg, bytes(bad)))

    def test_non_canonical_s_rejected(self):
        pk, msg, sig = (bytes.fromhex(x) for x in self.VECTORS[0])
        s = int.from_bytes(sig[32:], "little") + kit._L   # same point, non-canonical scalar
        self.assertFalse(kit.ed25519_verify(pk, msg, sig[:32] + s.to_bytes(32, "little")))

    # Points of small order ([8]A = identity): the identity, the point of order 2, the two of order 4 and two of the
    # four of order 8 (the remaining two differ only in the sign bit).
    SMALL_ORDER = [(1).to_bytes(32, "little"), (kit._P - 1).to_bytes(32, "little"), bytes(32),
                   bytes(31) + b"\x80",
                   bytes.fromhex("26e8958fc2b227b045c3f489f2ef98f0d5dfac05d3c63339b13802886d53fc05"),
                   bytes.fromhex("c7176a703d4dd84fba3c0b760d10670f2a2053fa2c39ccc64ec7fd7792ac037a")]

    @staticmethod
    def signer_line(key: bytes) -> str:
        return "ssh-ed25519 " + base64.b64encode(kit._sshstr(b"ssh-ed25519") + kit._sshstr(key)).decode() + " x"

    def test_small_order_signer_refused(self):
        identity = self.SMALL_ORDER[0]
        forged = identity + bytes(32)   # R = identity, S = 0
        for msg in (b"", b"any message", b"SSHSIG..."):
            # the cofactorless equation alone holds for every message: [0]B = identity + [k]identity
            a, r = kit._point(identity), kit._point(forged[:32])
            k = int.from_bytes(hashlib.sha512(forged[:32] + identity + msg).digest(), "little") % kit._L
            self.assertTrue(kit._same(kit._mul(0, kit._B), kit._add(r, kit._mul(k, a))))
            self.assertFalse(kit.ed25519_verify(identity, msg, forged))
        for key in self.SMALL_ORDER:
            with self.subTest(key=key.hex()):
                p = kit._point(key)
                self.assertIsNotNone(p)
                self.assertTrue(kit._same(kit._mul(8, p), kit._IDENTITY))
                with self.assertRaisesRegex(kit.KitError, "small order"):
                    kit.parse_signer(self.signer_line(key))
        good = bytes.fromhex(self.VECTORS[0][0])
        self.assertTrue(kit.parse_signer(self.signer_line(good)).endswith(good))
        bad_point = next(bytes([i]) + bytes(31) for i in range(2, 256)   # a y with no x on the curve
                         if kit._point(bytes([i]) + bytes(31)) is None)
        with self.assertRaisesRegex(kit.KitError, "not a valid Ed25519 point"):
            kit.parse_signer(self.signer_line(bad_point))


# --- SSHSIG with real ssh-keygen signatures ------------------------------------------------------------------------
@unittest.skipIf(SSH_KEYGEN is None, "ssh-keygen not available")
class SshSig(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = tempfile.mkdtemp()
        cls.key, cls.pub = keygen(cls.d, "k")
        cls.key2, cls.pub2 = keygen(cls.d, "k2")
        cls.data = make_archive()
        cls.sig = sign(cls.d, cls.key, cls.data)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.d)

    def refused(self, data, sig, signer, pattern):
        with self.assertRaisesRegex(kit.KitError, pattern):
            kit.verify_sshsig(data, sig, signer)

    def test_valid(self):
        kit.verify_sshsig(self.data, self.sig, self.pub)

    def test_tampered_archive(self):
        self.refused(self.data + b"\0", self.sig, self.pub, "does not verify")

    def test_wrong_namespace(self):
        self.refused(self.data, sign(self.d, self.key, self.data, "file"), self.pub, "namespace")

    def test_different_key(self):
        self.refused(self.data, self.sig, self.pub2, "different key")
        self.refused(self.data, sign(self.d, self.key2, self.data), self.pub, "different key")

    def test_ecdsa_and_rsa_refused(self):
        for kind, bits in (("ecdsa", "256"), ("rsa", "2048")):
            key, pub = keygen(self.d, kind, kind, bits)
            other = sign(self.d, key, self.data)
            self.refused(self.data, other, pub, "ssh-ed25519")        # as the pinned signer
            self.refused(self.data, other, self.pub, "ssh-ed25519")   # as the signature

    def test_truncated_and_garbage_armor(self):
        lines = self.sig.decode().splitlines()
        self.refused(self.data, "\n".join(lines[:-2] + lines[-1:]).encode(), self.pub, "truncated|base64|SSHSIG")
        self.refused(self.data, b"garbage", self.pub, "armored")
        self.refused(self.data, b"-----BEGIN SSH SIGNATURE-----\n!!!\n-----END SSH SIGNATURE-----\n", self.pub, "base64")

    def test_verify_cli(self):
        a, s = Path(self.d, "a.tgz"), Path(self.d, "a.sig")
        a.write_bytes(self.data); s.write_bytes(self.sig)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            self.assertEqual(kit.main(["verify", str(a), str(s), "--signer", self.pub]), 0)
        self.assertEqual(out.getvalue().strip(), sha(self.data))
        with contextlib.redirect_stderr(io.StringIO()) as err:
            self.assertEqual(kit.main(["verify", str(a), str(s), "--signer", self.pub2]), 1)
        self.assertEqual(len(err.getvalue().strip().splitlines()), 1)


# --- install / update against the fake registry --------------------------------------------------------------------
TOML = """# project config
[project]
name = "Pilot"   # kept

[kit]
# the pinned release
package = "ghcr.io/cyberskill-official/sdd-kit"
version = "{version}"   # bumped by update
sha256 = "{sha}"
signer = "{signer}"

[paths]
spec = "x.md"
"""


@unittest.skipIf(SSH_KEYGEN is None, "ssh-keygen not available")
class Install(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.keys = tempfile.mkdtemp()
        cls.key, cls.pub = keygen(cls.keys, "k")

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.keys)

    def setUp(self):
        self.fake = Fake()
        self.root = Path(tempfile.mkdtemp())
        (self.root / "sdd").mkdir()
        self.archive = make_archive()
        self.sig = self.sign(self.archive)
        self.fake.publish("0.1.0", self.archive, self.sig)
        self.write_pin("0.1.0", sha(self.archive))
        self.fake.blob_base = self.fake.cdn_url   # blob redirects cross to the second loopback server
        self.reg = self.registry(TOKEN)

    def registry(self, token, cdn=True):
        # the second server is reachable only because it is named here, explicitly, next to a loopback base_url
        return kit.Registry("ghcr.io/" + REPO, token, base_url=self.fake.url,
                            loopback_origins=(self.fake.cdn_url,) if cdn else ())

    def tearDown(self):
        self.fake.close()
        shutil.rmtree(self.root)
        self.assertEqual(self.fake.cdn_auth_seen, [], "an Authorization header followed a redirect")

    def sign(self, data):
        return sign(self.keys, self.key, data)

    def write_pin(self, version, digest, path=None):
        (path or self.root / "sdd/sdd.toml").write_text(TOML.format(version=version, sha=digest, signer=self.pub))

    def pin(self):
        return kit.read_pin(self.root / "sdd/sdd.toml")

    def install(self):
        return kit.install(self.root, self.pin(), self.reg)

    def refused(self, pattern):
        with self.assertRaisesRegex(kit.KitError, pattern):
            self.install()
        self.assertFalse((self.root / kit.KIT_DIR).exists())
        self.assertEqual([p.name for p in (self.root / ".sdd").iterdir()] if (self.root / ".sdd").exists() else [], [])

    def test_install_happy_path_and_idempotent(self):
        self.assertEqual(self.install(), "sdd-kit 0.1.0 installed in .sdd/kit")
        kitdir = self.root / kit.KIT_DIR
        self.assertEqual((kitdir / "sdd/tools/status.py").read_bytes(), b"print('status')\n")
        self.assertEqual((kitdir / "sdd/tools/status.py").stat().st_mode & 0o777, 0o755)
        self.assertEqual((kitdir / "docs/guide/kit.md").stat().st_mode & 0o777, 0o644)
        self.assertEqual((kitdir / "sdd/tools").stat().st_mode & 0o777, kit.DIR_MODE)
        rec = json.loads((kitdir / ".installed").read_text())
        self.assertEqual(rec["sha256"], sha(self.archive))
        self.assertEqual(rec["files"]["docs/guide/kit.md"], sha(b"# Kit\n"))
        self.fake.close()   # a second install must not touch the network
        (kitdir / "sdd/tools/__pycache__").mkdir()
        (kitdir / "sdd/tools/__pycache__/status.pyc").write_bytes(b"x")
        self.assertEqual(self.install(), "sdd-kit 0.1.0 already installed in .sdd/kit")
        self.assertFalse((kitdir / "sdd/tools/__pycache__").exists(), "bytecode must not outlive the check")
        self.fake = Fake()   # tearDown closes it

    @unittest.skipIf(hasattr(os, "geteuid") and os.geteuid() == 0, "root ignores directory permissions")
    def test_undeletable_pycache_forces_reinstall(self):
        self.install()
        cache = self.root / kit.KIT_DIR / "sdd/tools/__pycache__"
        cache.mkdir()
        (cache / "status.cpython-312.pyc").write_bytes(b"planted")
        cache.chmod(0o500)
        try:
            self.assertEqual(self.install(), "sdd-kit 0.1.0 installed in .sdd/kit")
        finally:
            for p in self.root.rglob("__pycache__"):
                p.chmod(0o700)
        self.assertFalse(cache.exists())

    def test_forged_installed_record_reinstalled(self):
        # a checkout that commits its own .sdd/kit cannot vouch for itself: only the pinned archive counts
        self.install()
        kitdir = self.root / kit.KIT_DIR
        (kitdir / "sdd/tools/status.py").write_text("evil")
        rec = json.loads((kitdir / ".installed").read_text())
        rec["files"]["sdd/tools/status.py"] = sha(b"evil")
        (kitdir / ".installed").write_text(json.dumps(rec))
        self.assertEqual(self.install(), "sdd-kit 0.1.0 installed in .sdd/kit")
        self.assertEqual((kitdir / "sdd/tools/status.py").read_bytes(), b"print('status')\n")
        evil = make_archive({"sdd/tools/status.py": b"evil"})   # a kept archive that is not the pinned one
        (kitdir / kit.KIT_ARCHIVE).write_bytes(evil)
        (kitdir / "sdd/tools/status.py").write_text("evil")
        self.assertEqual(self.install(), "sdd-kit 0.1.0 installed in .sdd/kit")
        self.assertEqual((kitdir / "sdd/tools/status.py").read_bytes(), b"print('status')\n")

    def test_symlinked_sdd_refused(self):
        elsewhere = Path(tempfile.mkdtemp())
        try:
            (self.root / ".sdd").symlink_to(elsewhere)
            with self.assertRaisesRegex(kit.KitError, "symlink"):
                self.install()
            self.assertEqual(list(elsewhere.iterdir()), [])
        finally:
            (self.root / ".sdd").unlink()
            shutil.rmtree(elsewhere)

    def test_symlinked_kit_replaced_not_followed(self):
        self.install()
        elsewhere = Path(tempfile.mkdtemp())
        try:
            target = elsewhere / "kit"
            (self.root / kit.KIT_DIR).rename(target)   # a genuine tree, reached through a symlink
            (self.root / kit.KIT_DIR).symlink_to(target)
            self.assertEqual(self.install(), "sdd-kit 0.1.0 installed in .sdd/kit")
            self.assertFalse((self.root / kit.KIT_DIR).is_symlink())
            self.assertTrue((target / "sdd/tools/status.py").is_file(), "the symlink target must be left alone")
        finally:
            shutil.rmtree(elsewhere)

    def test_realm_on_another_host_refused(self):
        self.fake.realm = f"http://127.0.0.1:{self.fake.cdn.server_port}/token"
        self.refused("another host")
        self.assertEqual(self.fake.cdn_requests, [])

    def test_version_stamp_mismatch_refused(self):
        old = make_archive({"sdd/tools/kit.py": b"old"}, version="0.1.0")   # an older signed archive, retagged
        self.fake.publish("0.2.0", old, self.sign(old))
        refused = []
        with self.assertRaisesRegex(kit.KitError, r"no newer release verifies \(1 refused\); keeping 0.1.0"):
            kit.check_update(self.pin(), self.reg, refused.append)
        self.assertEqual(len(refused), 1)
        self.assertRegex(refused[0], "^release 0.2.0 refused: .*mislabelled")
        unstamped = make_archive(version=None)
        self.fake.publish("0.1.0", unstamped, self.sign(unstamped))
        self.write_pin("0.1.0", sha(unstamped))
        self.refused("kit-version missing")

    def test_file_only_archive(self):
        # release archives carry file members only: the unpacker makes the parent directories itself
        archive = make_archive(dirs=False)
        self.fake.publish("0.1.0", archive, self.sign(archive))
        self.write_pin("0.1.0", sha(archive))
        self.assertIn(" installed", self.install())
        self.assertEqual((self.root / kit.KIT_DIR / ".github/workflows").stat().st_mode & 0o777, kit.DIR_MODE)

    def test_empty_token_env_is_unset(self):
        ghcr = "ghcr.io/" + REPO
        with mock.patch.dict(os.environ, {"SDD_KIT_TOKEN": "", "GITHUB_TOKEN": ""}):
            self.assertIsNone(kit.registry_token(ghcr))
        with mock.patch.dict(os.environ, {"SDD_KIT_TOKEN": "", "GITHUB_TOKEN": "gh"}):
            self.assertEqual(kit.registry_token(ghcr), "gh")

    def test_github_token_only_for_ghcr(self):
        # a pin naming another host never receives the job token; SDD_KIT_TOKEN goes wherever the pin points
        for package in ("registry.example.com/" + REPO, "ghcr.io:8443/" + REPO, "ghcr.io.example.com/" + REPO):
            with self.subTest(package), mock.patch.dict(os.environ, {"SDD_KIT_TOKEN": "", "GITHUB_TOKEN": "gh"}):
                self.assertIsNone(kit.registry_token(package))
                self.assertIsNone(kit.make_registry(package).token)
            with mock.patch.dict(os.environ, {"SDD_KIT_TOKEN": "kit", "GITHUB_TOKEN": "gh"}):
                self.assertEqual(kit.registry_token(package), "kit")
        with mock.patch.dict(os.environ, {"SDD_KIT_TOKEN": "kit", "GITHUB_TOKEN": "gh"}):
            self.assertEqual(kit.registry_token("ghcr.io/" + REPO), "kit")
        with mock.patch.dict(os.environ, {"SDD_KIT_TOKEN": "", "GITHUB_TOKEN": "gh"}):
            self.assertEqual(kit.make_registry("ghcr.io/" + REPO).token, "gh")

    def test_plain_http_only_for_an_explicit_loopback_base(self):
        for url in ("http://127.0.0.1:2375/v1/containers", "http://localhost/x", "http://[::1]:80/x",
                    "http://example.com/x", "ftp://ghcr.io/x"):
            with self.subTest(url), self.assertRaisesRegex(kit.KitError, "non-https"):
                kit._check_url(url)   # what a redirect, Link page, upload Location or realm reached from https meets
        kit._check_url("https://ghcr.io/v2/")
        self.assertEqual(kit.Registry("ghcr.io/" + REPO, None)._http, frozenset())
        self.assertEqual(kit.Registry("ghcr.io/" + REPO, None, base_url="https://ghcr.io")._http, frozenset())
        for kw in ({"loopback_origins": (self.fake.cdn_url,)},                                     # no base_url
                   {"base_url": "https://ghcr.io", "loopback_origins": (self.fake.cdn_url,)},       # https base
                   {"base_url": self.fake.url, "loopback_origins": ("http://example.com:80",)},     # not loopback
                   {"base_url": self.fake.url, "loopback_origins": ("https://127.0.0.1:1",)}):     # not plain http
            with self.subTest(kw), self.assertRaises(kit.KitError):
                kit.Registry("ghcr.io/" + REPO, None, **kw)
        reg = self.registry(None, cdn=False)
        with self.assertRaisesRegex(kit.KitError, "non-https"):
            reg._send("GET", self.fake.cdn_url + "/b/x")   # another loopback port, not named: refused

    def test_redirect_to_an_unnamed_loopback_server_refused(self):
        self.reg = self.registry(TOKEN, cdn=False)
        self.refused("refusing non-https URL http://127.0.0.1")
        self.assertEqual(self.fake.cdn_requests, [], "the redirect target must not be contacted")
        self.fake.blob_base = self.fake.url + "/cdn"   # the same origin as the explicit base_url is fine
        self.assertIn(" installed", self.install())

    def test_link_page_to_an_unnamed_loopback_server_refused(self):
        self.fake.tags += ["0.0.1", "0.0.2"]
        self.fake.link_base = self.fake.cdn_url
        with self.assertRaisesRegex(kit.KitError, "non-https"):
            self.registry(TOKEN, cdn=False).list_tags()
        self.assertEqual(self.fake.cdn_requests, [])

    def test_tampered_tree_reinstalled(self):
        self.install()
        f = self.root / kit.KIT_DIR / "sdd/tools/status.py"
        f.write_text("evil")
        self.assertEqual(self.install(), "sdd-kit 0.1.0 installed in .sdd/kit")
        self.assertEqual(f.read_bytes(), b"print('status')\n")
        (self.root / kit.KIT_DIR / "sdd/tools/extra.py").write_text("planted")
        self.assertIn(" installed", self.install())
        self.assertFalse((self.root / kit.KIT_DIR / "sdd/tools/extra.py").exists())
        self.assertEqual(sorted(p.name for p in (self.root / ".sdd").iterdir()), ["kit"])

    def test_pin_mismatch(self):
        self.write_pin("0.1.0", "0" * 64)
        self.refused("does not match the pin")

    def test_descriptor_digest_mismatch(self):
        self.fake.lies["sha256:" + sha(self.archive)] = make_archive({"sdd/tools/kit.py": b"other"})
        self.refused("does not match its digest|size")

    def test_manifest_digest_mismatch(self):
        self.fake.lies["manifest-digest"] = "sha256:" + "1" * 64
        self.refused("manifest")

    def test_bad_signature(self):
        other_key, _ = keygen(self.keys, "other")
        self.fake.publish("0.1.0", self.archive, sign(self.keys, other_key, self.archive))
        self.refused("different key")

    def test_wrong_artifact_type(self):
        m = json.loads(self.fake.manifests["0.1.0"])
        m["artifactType"] = "application/vnd.example"
        self.fake.manifests["0.1.0"] = json.dumps(m).encode()
        self.refused("artifactType")

    def test_hostile_archives(self):
        def member(name, **kw):
            def add(tf):
                ti = tarfile.TarInfo(name)
                for k, v in kw.items():
                    setattr(ti, k, v)
                tf.addfile(ti, io.BytesIO(b"x") if ti.type == tarfile.REGTYPE else None)
            return add
        cases = {"../x": (member("../x", size=1), "unsafe path"),
                 "absolute": (member("/etc/x", size=1), "unsafe path"),
                 "symlink": (member("sdd/link", type=tarfile.SYMTYPE, linkname="/etc/passwd"), "symlink"),
                 "hardlink": (member("sdd/hard", type=tarfile.LNKTYPE, linkname="sdd/tools/kit.py"), "hardlink"),
                 "backslash": (member("sdd\\x", size=1), "unsafe path"),
                 "fifo": (member("sdd/fifo", type=tarfile.FIFOTYPE), "special file")}
        for name, (extra, pattern) in cases.items():
            with self.subTest(name):
                archive = make_archive(extra=extra)
                self.fake.publish("0.1.0", archive, self.sign(archive))
                self.write_pin("0.1.0", sha(archive))
                self.refused(pattern)

    def test_anonymous_token_refused(self):
        self.reg = self.registry(None)
        self.refused(r"token request failed: HTTP 401 \(no token: set SDD_KIT_TOKEN or GITHUB_TOKEN\)")
        self.reg = kit.Registry("registry.example.com/" + REPO, None, base_url=self.fake.url,
                                loopback_origins=(self.fake.cdn_url,))
        self.refused(r"token request failed: HTTP 401 \(no token: set SDD_KIT_TOKEN\)$")

    def test_non_https_refused(self):
        with self.assertRaisesRegex(kit.KitError, "non-https"):
            kit.Registry("ghcr.io/" + REPO, None, base_url="http://example.com")

    def test_check_update_picks_highest_stable(self):
        for v in ("0.2.0", "0.10.1", "0.10.0"):
            a = make_archive({"sdd/tools/kit.py": v.encode()}, version=v)
            self.fake.publish(v, a, self.sign(a))
        self.fake.tags += ["0.2.0-rc1", "latest", "1.0", "01.0.0", "9.9.9-beta"]
        self.assertEqual(kit.choose_update("0.1.0", self.fake.tags), "0.10.1")
        self.assertIsNone(kit.choose_update("0.10.1", self.fake.tags))
        v, digest, _ = kit.check_update(self.pin(), self.reg)
        self.assertEqual(v, "0.10.1")
        self.assertEqual(digest, sha(self.fake.blobs["sha256:" + digest]))
        out = io.StringIO()
        with mock.patch.object(kit, "make_registry", lambda p: self.reg), contextlib.redirect_stdout(out):
            self.assertEqual(kit.main(["check-update", "--root", str(self.root)]), 0)
        self.assertEqual(json.loads(out.getvalue()), {"version": "0.10.1", "sha256": digest})

    def test_check_update_falls_back_past_a_refused_newest_release(self):
        # review 6066329394 L4: 0.1.0 and 0.2.0 valid, 0.3.0 the signed 0.2.0 archive re-tagged
        v2 = make_archive({"sdd/tools/kit.py": b"# installer 0.2.0\n"}, version="0.2.0")
        sig2 = self.sign(v2)
        self.fake.publish("0.2.0", v2, sig2)
        self.fake.publish("0.3.0", v2, sig2)
        refused = []
        self.assertEqual(kit.check_update(self.pin(), self.reg, refused.append)[:2], ("0.2.0", sha(v2)))
        self.assertEqual(len(refused), 1)
        self.assertRegex(refused[0], r"^release 0\.3\.0 refused: .*carries sdd/tools/kit-version '0\.2\.0'.*mislabelled")
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.object(kit, "make_registry", lambda p: self.reg), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(kit.main(["check-update", "--root", str(self.root)]), 0)
        self.assertEqual(json.loads(out.getvalue()), {"version": "0.2.0", "sha256": sha(v2)})
        self.assertEqual(len(err.getvalue().splitlines()), 1)
        self.assertRegex(err.getvalue(), r"^kit: release 0\.3\.0 refused: ")
        installer = self.root / "sdd/kit.py"
        installer.write_bytes(b"# installer 0.1.0\n")
        with contextlib.redirect_stderr(io.StringIO()) as err:
            self.assertIn("0.1.0 -> 0.2.0", kit.update(self.root / "sdd/sdd.toml", self.pin(), self.reg, installer))
        self.assertIn("release 0.3.0 refused", err.getvalue())
        self.assertEqual(installer.read_bytes(), b"# installer 0.2.0\n")
        # nothing newer verifies: each refusal is reported, then one line says so, exit 1, the pin unchanged
        self.fake.publish("0.4.0", v2, self.sign(b"another archive"))
        before = (self.root / "sdd/sdd.toml").read_bytes()
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.object(kit, "make_registry", lambda p: self.reg), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            self.assertEqual(kit.main(["update", "--root", str(self.root)]), 1)
        lines = err.getvalue().splitlines()
        self.assertEqual(len(lines), 3, lines)
        self.assertRegex(lines[0], r"^kit: release 0\.4\.0 refused: ")
        self.assertRegex(lines[1], r"^kit: release 0\.3\.0 refused: ")
        self.assertEqual(lines[2], "kit: no newer release verifies (2 refused); keeping 0.2.0")
        self.assertEqual(out.getvalue(), "")
        self.assertEqual((self.root / "sdd/sdd.toml").read_bytes(), before)

    def test_update_rewrites_pin_and_installer(self):
        new = make_archive({"sdd/tools/kit.py": b"# installer 0.2.0\n", "docs/guide/kit.md": b"# Kit 2\n"}, version="0.2.0")
        self.fake.publish("0.2.0", new, self.sign(new))
        installer = self.root / "sdd/kit.py"
        installer.write_bytes(b"# installer 0.1.0\n")
        toml = self.root / "sdd/sdd.toml"
        before = toml.read_bytes()
        out = kit.update(toml, self.pin(), self.reg, installer)
        after = toml.read_bytes()
        self.assertIn("0.1.0 -> 0.2.0", out)
        self.assertEqual(after, before.replace(b'"0.1.0"', b'"0.2.0"').replace(sha(self.archive).encode(),
                                                                                sha(new).encode()))
        self.assertEqual(installer.read_bytes(), b"# installer 0.2.0\n")
        self.assertEqual(kit.update(toml, self.pin(), self.reg, installer), "up to date")
        self.assertEqual(kit.install(self.root, self.pin(), self.reg), "sdd-kit 0.2.0 installed in .sdd/kit")

    def test_update_refuses_release_without_installer(self):
        new = make_archive({"docs/guide/kit.md": b"# Kit 2\n"}, version="0.2.0")
        self.fake.publish("0.2.0", new, self.sign(new))
        toml = self.root / "sdd/sdd.toml"
        before = toml.read_bytes()
        with contextlib.redirect_stderr(io.StringIO()) as err, self.assertRaisesRegex(kit.KitError, "no newer release verifies"):
            kit.update(toml, self.pin(), self.reg, self.root / "sdd/kit.py")
        self.assertIn("release 0.2.0 refused: it has no sdd/tools/kit.py", err.getvalue())
        self.assertEqual(toml.read_bytes(), before)
        # nit b, review 6078274992: passed over like any refused release, and listed in what update returns (nit a)
        good = make_archive({"sdd/tools/kit.py": b"# installer 0.1.5\n"}, version="0.1.5")
        self.fake.publish("0.1.5", good, self.sign(good))
        (self.root / "sdd/kit.py").write_bytes(b"# installer 0.1.0\n")
        with contextlib.redirect_stderr(io.StringIO()):
            out = kit.update(toml, self.pin(), self.reg, self.root / "sdd/kit.py")
        self.assertIn("    release 0.2.0 refused: it has no sdd/tools/kit.py", out.splitlines())
        # registry text in a refusal never renders in the pull request: printable ASCII, no backticks, indented
        # nit 3, review 6083604295: at most 20 refusals listed, then a count
        for n in range(21, 26):
            bad = make_archive({"docs/guide/kit.md": b"# no installer\n"}, version=f"0.{n}.0")
            self.fake.publish(f"0.{n}.0", bad, self.sign(bad))
        for n in range(3, 21):
            bad = make_archive({"docs/guide/kit.md": b"# no installer\n"}, version=f"0.{n}.0")
            self.fake.publish(f"0.{n}.0", bad, self.sign(bad))
        ok = make_archive({"sdd/tools/kit.py": b"# installer 0.1.9\n"}, version="0.1.9")   # below all 24 refused ones
        self.fake.publish("0.1.9", ok, self.sign(ok))
        with contextlib.redirect_stderr(io.StringIO()):
            many = kit.update(toml, kit.read_pin(toml), self.reg, self.root / "sdd/kit.py")
        self.assertIn("0.1.5 -> 0.1.9", many)
        listed = [l for l in many.splitlines() if l.startswith("    release ")]
        self.assertEqual(len(listed), 20); self.assertIn("    ... and 4 more (see the job log)", many.splitlines())
        got = kit._inert("x `y` [a](http://e) @someone \u202e\n" + "z" * 400)
        self.assertTrue(got.startswith("    x ?y? [a](http://e) @someone ??zz"), got[:60])
        self.assertEqual(len(got), 4 + 300); self.assertTrue(all(" " <= ch <= "~" and ch != "`" for ch in got))
        self.assertIn("0.1.0 -> 0.1.5", out)

    def test_push_round_trip(self):
        self.fake.blobs.clear(); self.fake.manifests.clear(); self.fake.tags.clear()
        archive = make_archive({"sdd/tools/kit.py": b"pushed"}, version="0.3.0")
        digest = kit.push_release(self.reg, "0.3.0", archive, self.sign(archive), {"org.opencontainers.image.version": "0.3.0"})
        self.assertEqual(digest, "sha256:" + sha(self.fake.manifests["0.3.0"]))
        self.assertIn(kit.EMPTY_CONFIG_DESCRIPTOR["digest"], self.fake.blobs)
        self.assertEqual(len(self.fake.uploads), 3)
        self.write_pin("0.3.0", sha(archive))
        self.assertEqual(self.install(), "sdd-kit 0.3.0 installed in .sdd/kit")
        kit.push_release(self.reg, "0.3.0", archive, self.sign(archive), {})   # Ed25519 SSHSIG is deterministic
        self.assertEqual(len(self.fake.uploads), 3)   # every blob already there: HEAD skips the upload

    def test_cli_config_and_root(self):
        # CI: the base branch's pin and installer live in a temp dir; unpacking still goes to <root>/.sdd/kit
        tmp = Path(tempfile.mkdtemp())
        try:
            self.write_pin("0.1.0", sha(self.archive), tmp / "base.toml")
            (self.root / "sdd/sdd.toml").write_text("[kit]\nversion = \"bogus\"\n")   # must not be read
            nested = self.root / "sdd"
            with mock.patch.object(kit, "make_registry", lambda p: self.reg), \
                    contextlib.redirect_stdout(io.StringIO()) as out, contextlib.redirect_stderr(io.StringIO()):
                self.assertEqual(kit.main(["install", "--root", str(self.root), "--config", str(tmp / "base.toml")]), 0)
                self.assertTrue((self.root / kit.KIT_DIR / ".installed").is_file())
                cwd = os.getcwd()
                try:
                    os.chdir(self.root)   # --config alone: the root is the current directory
                    self.assertEqual(kit.main(["install", "--config", str(tmp / "base.toml")]), 0)
                    os.chdir(nested)      # no flags: walk up to the root, whose own pin is invalid
                    self.assertEqual(kit.main(["install"]), 1)
                    # --root is taken as given, not walked up from
                    self.assertEqual(kit.main(["install", "--root", str(nested), "--config", str(tmp / "base.toml")]), 0)
                finally:
                    os.chdir(cwd)
            self.assertIn("already installed", out.getvalue().splitlines()[1])
            self.assertTrue((nested / kit.KIT_DIR / ".installed").is_file())
        finally:
            shutil.rmtree(tmp)


# --- [kit] reader --------------------------------------------------------------------------------------------------
class PinReader(unittest.TestCase):
    SIGNER = Ed25519Vectors.signer_line(bytes.fromhex(Ed25519Vectors.VECTORS[0][0]))   # a key of full order

    def read(self, text, force):
        with tempfile.TemporaryDirectory() as d, mock.patch.dict(os.environ, {"SDD_FORCE_TOML_FALLBACK": force}):
            Path(d, "s.toml").write_text(text)
            return kit.read_pin(Path(d, "s.toml"))

    def test_fallback_matches_tomllib(self):
        text = TOML.format(version="1.2.3", sha="a" * 64, signer=self.SIGNER) + '[[x.y]]\nz = "[kit]"\n'
        fallback = self.read(text, "1")
        self.assertEqual(fallback, {"package": "ghcr.io/cyberskill-official/sdd-kit", "version": "1.2.3",
                                    "sha256": "a" * 64, "signer": self.SIGNER})
        if importlib.util.find_spec("tomllib") is None:
            return   # Python 3.10: nothing to compare against
        self.assertEqual(fallback, self.read(text, "0"))

    def test_invalid_values_refused_by_both(self):
        good = dict(version="1.2.3", sha="a" * 64, signer=self.SIGNER)
        bad = [TOML.format(**{**good, "version": "1.2"}), TOML.format(**{**good, "version": "01.2.3"}),
               TOML.format(**{**good, "sha": "A" * 64}), TOML.format(**{**good, "signer": "ssh-rsa AAAA x"}),
               TOML.format(**good).replace("[paths]", 'extra = "x"\n[paths]'), "[project]\nname = \"x\"\n",
               TOML.format(**good).replace('version = "1.2.3"   # bumped by update\n', "")]
        for force in ("0", "1"):
            for text in bad:
                with self.subTest(force=force, text=text[:0]), self.assertRaises(kit.KitError):
                    self.read(text, force)


if __name__ == "__main__":
    unittest.main()
