#!/usr/bin/env python3
"""Tests of the SDD release builder (T-DIST01-03; AC-DIST-06, AC-DIST-05 signing part):
  python3 -m unittest sdd/tools/test_sdd_release.py
The archive's list equals the allow-list; a seeded sdd/records/ file, approved-subject file, .env file, .git directory or
deny-listed value fails the build; release.json's digests match the files; a test key signs, the verifier accepts, and a
changed byte is refused. The builds read this repository's own migrations at HEAD, as a release candidate."""
import gzip, hashlib, io, json, shutil, subprocess, sys, tarfile, tempfile, unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kit_release, sdd_release
from sdd_release import ReleaseError
from test_kit_install import keygen, sign, SSH_KEYGEN

CATALOG = [{"grantee": "authenticated", "kind": "table", "object": "public.users", "privilege": "SELECT", "reason": "test"}]


def archive_files(data):
    with tarfile.open(fileobj=io.BytesIO(gzip.decompress(data)), mode="r:") as tar:
        return {m.name: tar.extractfile(m).read() for m in tar.getmembers()}


class Builder(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp())
        self.app = self.d / "output"; (self.app / "static").mkdir(parents=True)
        (self.app / "config.json").write_text('{"version": 3}\n')
        (self.app / "static" / "page.js").write_text("console.log('a fictitious organization on example.org')\n")
        (self.d / "catalog.json").write_text(json.dumps(CATALOG))
        (self.d / "notes.md").write_text("# Release notes\n")

    def tearDown(self): shutil.rmtree(self.d)

    def build(self, **kw):
        args = dict(version="1.0.0", rev="HEAD", app_build=self.app, catalog=self.d / "catalog.json", notes=self.d / "notes.md", candidate=True)
        args.update(kw)
        files = sdd_release.members(**args)
        return files, kit_release.build_archive_from(sorted((n, d, x) for n, (d, x) in files.items()))

    def test_the_archive_list_equals_the_allow_list_and_release_json(self):
        files, data = self.build()
        names = set(archive_files(data))
        self.assertEqual(names, set(files))
        for n in names: self.assertIsNone(sdd_release.path_refusal(n), n)
        manifest = json.loads(files["release.json"][0])
        self.assertEqual({f["path"] for f in manifest["files"]}, names - {"release.json"})
        top = {n.split("/", 1)[0] if "/" in n else n for n in names}
        self.assertEqual(top, {"app", "migrations", "schema.snapshot.sql", "privilege-catalog.json", "kit.json", "release-notes.md",
                               "licence-notice.md", "release.json"})   # a candidate: no installer or operator guide yet
        migs = sorted(p.name for p in (HERE.parents[1] / "app/supabase/migrations").glob("*.sql"))
        self.assertEqual(sorted(n[len("migrations/"):] for n in names if n.startswith("migrations/")), migs)
        self.assertEqual(manifest["schema_version"], migs[-1][:4])
        self.assertEqual((manifest["version"], manifest["candidate"], manifest["format"]), ("1.0.0", True, sdd_release.FORMAT))

    def test_release_json_digests_match_the_files_and_the_build_is_reproducible(self):
        files, data = self.build()
        got = archive_files(data)
        manifest = json.loads(got["release.json"])
        for f in manifest["files"]:
            self.assertEqual(hashlib.sha256(got[f["path"]]).hexdigest(), f["sha256"], f["path"])
            self.assertEqual(len(got[f["path"]]), f["size"])
        self.assertEqual(self.build()[1], data)

    def test_a_seeded_records_approved_env_git_file_or_unlisted_path_fails_the_build(self):
        for seeded in ("sdd/records/progress.md", "sdd/specs/sdd-first-gui/spec.md", "sdd/constitution.md", "sdd/tasks/tasks.md",
                       "sdd/plan/plan.md", ".env", ".env.local", "nested/.env.production", ".git/HEAD", "x/.git/config",
                       "../escape.txt"):
            with self.subTest(seeded=seeded):
                p = self.app / seeded
                if seeded.startswith(".."):
                    with self.assertRaises(ReleaseError): sdd_release.check({"app/" + seeded: (b"x", False)})
                    continue
                p.parent.mkdir(parents=True, exist_ok=True); p.write_text("x\n")
                try:
                    with self.assertRaises(ReleaseError): self.build()
                finally:
                    p.unlink()
        for name in ("sdd/records/progress.md", "docs/guide/kit.md", "README.md", "migrations/notes.txt", "installer"):
            self.assertIsNotNone(sdd_release.path_refusal(name), name)

    def test_a_deny_listed_cyberskill_value_fails_the_build_in_any_case(self):
        for value in ("https://sdd.CyberSkill.World/app", "prkbpllelbuiuqntyelk.supabase.co", "AIZQFUYUYGHZZWGYIFFM"):
            with self.subTest(value=value):
                (self.app / "static" / "leak.js").write_text(f"const u = '{value}';\n")
                with self.assertRaisesRegex(ReleaseError, "deny-list"): self.build()
        (self.app / "static" / "leak.js").unlink()
        (self.d / "notes.md").write_text("see https://cyberskill.world\n")
        with self.assertRaisesRegex(ReleaseError, "release-notes.md carries"): self.build()

    def test_only_a_candidate_may_lack_the_installer_and_operator_guide(self):
        with self.assertRaisesRegex(ReleaseError, "only a release candidate"): self.build(candidate=False)

    def test_until_terms_are_recorded_the_licence_notice_is_a_placeholder_that_grants_nothing(self):
        files, _ = self.build()
        self.assertIn(b"grants no licence", files["licence-notice.md"][0])
        self.assertEqual(json.loads(files["release.json"][0])["licence"], "placeholder")

    def test_bad_inputs_are_refused_by_name(self):
        (self.d / "bad.json").write_text('{"not": "a list"}')
        with self.assertRaisesRegex(ReleaseError, "--catalog"): self.build(catalog=self.d / "bad.json")
        with self.assertRaisesRegex(ReleaseError, "--app-build"): self.build(app_build=self.d / "absent")
        with self.assertRaisesRegex(ReleaseError, "not X.Y.Z"): self.build(version="1.0")
        (self.app / "link").symlink_to(self.app / "config.json")
        with self.assertRaisesRegex(ReleaseError, "symlink"): self.build()


@unittest.skipUnless(SSH_KEYGEN, "ssh-keygen is needed to sign test releases")
class Signing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = Path(tempfile.mkdtemp())
        cls.key, cls.signer = keygen(cls.d, "release")
        cls.other, cls.other_signer = keygen(cls.d, "other")
        app = cls.d / "output"; app.mkdir(); (app / "index.html").write_text("<p>example.org</p>\n")
        (cls.d / "catalog.json").write_text(json.dumps(CATALOG)); (cls.d / "notes.md").write_text("# notes\n")
        files = sdd_release.members("1.0.0", "HEAD", app, cls.d / "catalog.json", cls.d / "notes.md", candidate=True)
        cls.archive = kit_release.build_archive_from(sorted((n, d, x) for n, (d, x) in files.items()))

    @classmethod
    def tearDownClass(cls): shutil.rmtree(cls.d)

    def test_a_test_key_signs_and_the_verifier_accepts(self):
        sig = sign(self.d, self.key, self.archive, sdd_release.NAMESPACE)
        m = sdd_release.verify(self.archive, sig, self.signer)
        self.assertEqual(m["version"], "1.0.0")

    def test_a_changed_byte_another_key_or_the_kit_namespace_is_refused(self):
        sig = sign(self.d, self.key, self.archive, sdd_release.NAMESPACE)
        changed = bytearray(self.archive); changed[len(changed) // 2] ^= 1
        with self.assertRaisesRegex(ReleaseError, "signature"): sdd_release.verify(bytes(changed), sig, self.signer)
        with self.assertRaisesRegex(ReleaseError, "signature"): sdd_release.verify(self.archive, sig, self.other_signer)
        kit_sig = sign(self.d, self.key, self.archive, "sdd-kit")
        with self.assertRaisesRegex(ReleaseError, "namespace"): sdd_release.verify(self.archive, kit_sig, self.signer)

    def test_a_signed_archive_whose_files_differ_from_release_json_is_refused(self):
        files = archive_files(self.archive)
        files["app/index.html"] = b"<p>changed after release.json</p>\n"
        forged = kit_release.build_archive_from(sorted((n, d, False) for n, d in files.items()))
        sig = sign(self.d, self.key, forged, sdd_release.NAMESPACE)   # even signed by the right key
        with self.assertRaisesRegex(ReleaseError, "does not match its SHA-256"): sdd_release.verify(forged, sig, self.signer)

    def test_the_command_line_builds_and_verifies(self):
        out = self.d / "out"
        r = subprocess.run([sys.executable, str(HERE / "sdd_release.py"), "build", "--version", "1.0.0", "--candidate",
                            "--app-build", str(self.d / "output"), "--catalog", str(self.d / "catalog.json"),
                            "--notes", str(self.d / "notes.md"), "--out", str(out)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        data = (out / "sdd-1.0.0.tar.gz").read_bytes()
        self.assertIn(hashlib.sha256(data).hexdigest(), r.stdout)
        sig = self.d / "a.sig"; sig.write_bytes(sign(self.d, self.key, data, sdd_release.NAMESPACE))
        pub = self.d / "signer.pub"; pub.write_text(self.signer + "\n")
        r = subprocess.run([sys.executable, str(HERE / "sdd_release.py"), "verify", "--archive", str(out / "sdd-1.0.0.tar.gz"),
                            "--signature", str(sig), "--signer", str(pub)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr); self.assertIn("verified sdd 1.0.0", r.stdout)


if __name__ == "__main__":
    unittest.main()
