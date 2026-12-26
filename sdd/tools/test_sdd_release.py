#!/usr/bin/env python3
"""Tests of the SDD release builder (T-DIST01-03; AC-DIST-06, AC-DIST-05 signing part):
  python3 -m unittest sdd/tools/test_sdd_release.py
The archive's list equals the allow-list; a seeded sdd/records/ file, approved-subject file, .env file, .git directory or
deny-listed value fails the build; release.json's digests match the files; a test key signs, the verifier accepts, and a
changed byte is refused. The builds read this repository's own migrations at HEAD, as a release candidate."""
import argparse, base64, gzip, hashlib, io, json, os, re, shutil, subprocess, sys, tarfile, tempfile, time, unittest
from unittest import mock
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import kit_release, sdd_release
from sdd_release import ReleaseError
from test_kit_install import keygen, sign, SSH_KEYGEN

CATALOG = [{"grantee": "authenticated", "kind": "table", "object": "public.users", "privilege": "SELECT", "reason": "test"}]


def archive_files(data):
    """Regular members only (symlinks are checked through sdd_release.read_archive)."""
    with tarfile.open(fileobj=io.BytesIO(gzip.decompress(data)), mode="r:") as tar:
        return {m.name: tar.extractfile(m).read() for m in tar.getmembers() if m.isfile()}


def rebuild(files, links):
    return sdd_release.archive_bytes({n: (d, False) for n, d in files.items()}, links)


class Builder(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp())
        self.app = self.d / "output"; (self.app / "static").mkdir(parents=True)
        (self.app / "config.json").write_text('{"version": 3}\n')   # the Vercel Build Output API tree
        (self.app / "static" / "page.js").write_text("console.log('a fictitious organization on example.org')\n")
        self.catalog = json.dumps(CATALOG).encode(); self.notes = b"# Release notes\n"

    def tearDown(self): shutil.rmtree(self.d)

    def build(self, **kw):
        args = dict(version="1.0.0", rev="HEAD", app_build=self.app, catalog=self.catalog, notes=self.notes, candidate=1)
        args.update(kw)
        files, links = sdd_release.members(**args)
        self.links = links
        return files, sdd_release.archive_bytes(files, links)

    def test_the_build_records_stay_out_and_a_release_is_built_on_ci(self):
        # dist01-09-build-host: vercel build's records name the build host's paths and command line
        (self.app / "builds.json").write_text('{"argv": ["/Users/someone/.nvm/bin/node"]}\n')
        (self.app / "diagnostics").mkdir(); (self.app / "diagnostics" / "cli_traces.json").write_text("[]\n")
        (self.app / "static" / "_next" / "__private").mkdir(parents=True); (self.app / "static" / "_next" / "__private" / "trace").write_text("[]\n")
        files, _ = self.build()
        self.assertFalse([n for n in files if n.startswith(("app/builds.json", "app/diagnostics/", "app/static/_next/__private/"))])
        # a failed vercel build still writes config.json; builds.json is where it says so (review 5726958278 M1)
        for failed in ('{"error": {"message": "x"}}', '{"builds": [{"use": "@vercel/next", "error": {"message": "x"}}]}', "not json",
                       '{"error": {}}', '{"builds": {"x": {"error": 1}}}'):   # an empty error, a builds that is not a list (review 5726966986 L7)
            (self.app / "builds.json").write_text(failed)
            with self.assertRaisesRegex(ReleaseError, "failed vercel build|not JSON"): self.build()
        (self.app / "builds.json").write_text('{"builds": [{"use": "@vercel/next"}]}')
        files, _ = self.build()   # a successful build's record passes (review 5726966986 L6), and stays out (review 5728398799 L2)
        self.assertNotIn("app/builds.json", files)
        self.assertIn("app/static/page.js", files)
        for bad in ("app/builds.json", "app/diagnostics/x", "app/static/_next/__private/trace"):
            self.assertIsNotNone(sdd_release.path_refusal(bad), bad)
        with mock.patch.dict(os.environ, clear=False) as env:
            env.pop("GITHUB_ACTIONS", None)
            with self.assertRaisesRegex(ReleaseError, r"^\[sdd-release:not_on_ci\] .*built on CI"): self.build(candidate=False)

    def test_the_archive_list_equals_the_allow_list_and_release_json(self):
        files, data = self.build()
        names = set(archive_files(data))
        self.assertEqual(names, set(files))
        for n in names: self.assertIsNone(sdd_release.path_refusal(n), n)
        manifest = json.loads(files["release.json"][0])
        self.assertEqual({f["path"] for f in manifest["files"]}, names - {"release.json"})
        top = {n.split("/", 1)[0] if "/" in n else n for n in names}
        self.assertEqual(top, {"app", "migrations", "installer", "cli", "schema.snapshot.sql", "privilege-catalog.json", "kit.json", "release-notes.md",
                               "licence-notice.md", "release.json", "guide"})   # the operator guide since T-DIST01-08
        self.assertEqual(files["guide/operator.md"][0], (HERE.parents[1] / "docs/guide/operator.md").read_bytes())
        installer = sorted(n[len("installer/"):] for n in names if n.startswith("installer/"))
        self.assertEqual(installer, sorted(n[len("app/installer/"):] for n in sdd_release.git("ls-files", "app/installer").split()))
        # the CLI is published with the release (ADR-017 point 5, plan row DIST-06; T-CH01-06): each file of app/cli, as committed
        cli = sorted(sdd_release.git("ls-files", "app/cli").split())
        self.assertIn("app/cli/cyberos.mjs", cli); self.assertIn("app/cli/package.json", cli)
        self.assertEqual(sorted(n for n in names if n.startswith("cli/")), [n[len("app/"):] for n in cli])
        for bad in ("cli", "cli/.npmrc", "cli/../x", "client/x", "cli/a/.env"): self.assertIsNotNone(sdd_release.path_refusal(bad), bad)
        migs = sorted(p.name for p in (HERE.parents[1] / "app/supabase/migrations").glob("*.sql"))
        self.assertEqual(sorted(n[len("migrations/"):] for n in names if n.startswith("migrations/")), migs)
        self.assertEqual(manifest["schema_version"], migs[-1][:4])
        self.assertEqual((manifest["version"], manifest["candidate"], manifest["candidate_number"], manifest["format"]), ("1.0.0", True, 1, sdd_release.FORMAT))

    def test_the_notes_name_the_kit_the_release_contains_and_the_shells_it_was_tested_with(self):   # T-MOD01-07, plan §6 MOD-06
        # the generated notes carry the tested set read at the release's commit: the kit version is the one kit.json
        # carries (one file, sdd/tools/kit-version), the shells' release the one release_notes.tested_set reads from the
        # apps-v* tags (seeded tags: test_release_notes.py)
        import release_notes
        head = sdd_release.git("rev-parse", "HEAD").strip()
        with mock.patch.object(release_notes, "tested_set", wraps=release_notes.tested_set) as seen:
            notes = sdd_release.generated_notes(f"{head}~1", head, "Operator action: none.")
        seen.assert_called_once_with(head)
        files, _ = self.build(rev=head, notes=notes)
        text = files["release-notes.md"][0].decode()
        self.assertTrue(text.startswith("Operator action: none.\n\n# Release note"), text[:120])
        kit_version = json.loads(files["kit.json"][0])["version"]
        self.assertEqual(kit_version, (HERE / "kit-version").read_text().strip())
        self.assertIn(f"## Tested set\n\n- Kit it contains: `sdd-kit {kit_version}` (sdd/tools/kit-version at `{head[:12]}`).\n", text)
        shells = release_notes.tested_set(head)["shells"]
        self.assertIn(f"- Shells it was tested with: `{shells}`," if shells else "- Shells it was tested with: none (", text)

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
                p = self.app / "static" / seeded
                if seeded.startswith(".."):
                    with self.assertRaises(ReleaseError): sdd_release.check({"app/" + seeded: (b"x", False)})
                    continue
                p.parent.mkdir(parents=True, exist_ok=True); p.write_text("x\n")
                try:
                    with self.assertRaises(ReleaseError): self.build()
                finally:
                    p.unlink()
        # T-CONST01-02: the allow-list accepts these two paths, so only the approved-subject check refuses them
        for seeded in ("docs/constitution.md", "sdd/constitution.md"):
            with self.subTest(seeded=seeded, reason="approved-subject"):
                p = self.app / "static" / seeded
                p.parent.mkdir(parents=True, exist_ok=True); p.write_text("x\n")
                try:
                    with self.assertRaisesRegex(ReleaseError, "is an approved-subject file"): self.build()
                finally:
                    p.unlink()
        for name in ("sdd/records/progress.md", "docs/guide/kit.md", "README.md", "migrations/notes.txt", "installer", "app/src/x.ts",
                     "app/static/.ENV", "app/static/.envrc", "app/static/.env-production", "app/static/.GIT/config",
                     "app/static/SDD/Records/x", "app/static/.vercel/project.json", "/abs/y", "./app/config.json", "app//x"):
            self.assertIsNotNone(sdd_release.path_refusal(name), name)

    def test_the_application_shells_source_never_enters_the_release(self):
        # T-APPS01-03 (REQ-APP-07, AC-DIST-06 allow-list unchanged; ADR-011 point 7): a file of app/apple/ seeded into the build
        # output fails the build, and no archive path under app/apple/ passes, whatever its name
        seeded = self.app / "apple" / "Shell" / "ShellApp.swift"
        seeded.parent.mkdir(parents=True); seeded.write_text("import SwiftUI\n")
        try:
            with self.assertRaisesRegex(ReleaseError, "allow-list"): self.build()
        finally:
            seeded.unlink(); seeded.parent.rmdir(); seeded.parent.parent.rmdir()
        self.build()   # the clean tree still builds
        for name in ("app/apple/Shell/ShellApp.swift", "app/apple/CyberOSSDD.xcodeproj/project.pbxproj", "app/apple/CyberOSSDD.entitlements",
                     "app/apple/scripts/check_build.sh", "apple/Shell/ShellApp.swift", "app/APPLE/x"):
            self.assertIsNotNone(sdd_release.path_refusal(name), name)

    def test_a_deny_listed_cyberskill_value_fails_the_build_in_any_case(self):
        for value in ("https://sdd.CyberSkill.World/app", "prkbpllelbuiuqntyelk.supabase.co", "AIZQFUYUYGHZZWGYIFFM",
                      "https://fyqovubdjxlukxogjwoj.supabase.co", "ykjpbrmkqikzgddcccir", "https://cyberos-preview.vercel.app"):
            with self.subTest(value=value):
                (self.app / "static" / "leak.js").write_text(f"const u = '{value}';\n")
                with self.assertRaisesRegex(ReleaseError, "deny-list"): self.build()
        (self.app / "static" / "leak.js").unlink()
        with self.assertRaisesRegex(ReleaseError, "release-notes.md carries"): self.build(notes=b"see https://cyberskill.world\n")

    def test_a_value_hidden_by_escaping_utf16_gzip_or_base64_and_a_service_role_key_fail(self):
        import base64 as b64
        jwt = lambda payload: ".".join(b64.urlsafe_b64encode(json.dumps(x).encode()).rstrip(b"=").decode() for x in ({"alg": "HS256"}, payload)) + ".sig"
        for name, data in (("escaped", b"const u = 'sdd.cyberskill\\u002eworld';"), ("utf16", "x cyberskill.world y".encode("utf-16-le")),
                           ("braced", b"x cyberskill\\u{2e}world"), ("percent", b"x cyberskill%2Eworld"), ("gzip", gzip.compress(b"see prkbpllelbuiuqntyelk")), ("b64", b"k=" + b64.b64encode(b"ab fyqovubdjxlukxogjwoj cd")),
                           ("anon-jwt", f"key='{jwt({'ref': 'prkbpllelbuiuqntyelk', 'role': 'anon'})}'".encode()),
                           ("service-role", f"key='{jwt({'ref': 'abcdefghijklmnopqrst', 'role': 'service_role'})}'".encode())):
            with self.subTest(name=name):
                self.assertIsNotNone(sdd_release.value_refusal(data), name)
        self.assertIsNone(sdd_release.value_refusal(b"a fictitious organization on example.org; CyberSkill names the publisher", "licence-notice.md"))
        # an escape that is not one value (\u002e followed by hex) or beyond U+10FFFF is read as written, never a crash
        self.assertIsNone(sdd_release.value_refusal(b"x \\u002eab \\u{110000} \\ud800 y"))
        # pr367-review-lows: an HTML numeric character reference, hex or decimal, with or without its ";", hides no value
        for data in (b"ykjpbrmk&#113;ikzgddcccir", b"ykjpbrmk&#x71;ikzgddcccir", b"ykjpbrmk&#X071ikzgddcccir", b"ykjpbrmk&#0113ikzgddcccir"):
            with self.subTest(data=data): self.assertEqual(sdd_release.value_refusal(data, "licence-notice.md"), "ykjpbrmkqikzgddcccir")
        self.assertIsNone(sdd_release.value_refusal(b"&#9999999; &#x110000; &#xd800; ok"))   # beyond U+10FFFF or a surrogate: read as written

    def test_a_mail_address_or_a_known_postal_address_fails_in_every_document(self):   # DEC-540 Q3, pr367-review-lows
        # fictitious postal address; the real list holds only digests (DENY_POSTAL_SHA256), never the text
        postal = (5, sdd_release.deny_digest("postal", "12B Example Road, \u0110\u1ed1ng \u0110a"))
        with mock.patch.object(sdd_release, "DENY_POSTAL_SHA256", (postal,)):
            for name, data in (("postal", "at 12b example road, \u0111\u1ed1ng \u0111a ward".encode()), ("postal plain", b"12B  Example-Road Dong Da"),
                               ("postal utf16", "12B Example Road Dong Da".encode("utf-16-le"))):
                for doc in ("app/static/a.js", "licence-notice.md"):
                    with self.subTest(name=name, doc=doc):
                        why = sdd_release.value_refusal(data, doc)
                        self.assertIn("hashed deny list", why or ""); self.assertNotIn("example", (why or "").lower())
            # the Vietnamese form: a street-type word between the house number and the street name
            for data in ("12B \u0111\u01b0\u1eddng Example Road, \u0110\u1ed1ng \u0110a", "12B \u0110. Example Road Dong Da", "12B ph\u1ed1 Example Road Dong Da"):
                with self.subTest(form=data): self.assertIn("[sdd-release:postal_address]", sdd_release.value_refusal(data.encode(), "app/static/a.js") or "")
            for data in (b"12B Example Road", b"13B Example Road Dong Da", b"Example Road Dong Da 12B"):
                with self.subTest(other=data): self.assertIsNone(sdd_release.value_refusal(data, "app/static/a.js"))
        # every mail address outside the reserved example domains is refused, in every form, and only its domain is named
        for name, data in (("plain", b"write to someone@mail-host.net today"), ("upper", b"<SOMEONE@MAIL-HOST.NET>"),
                           ("escaped", b"someone\\u0040mail-host.net"), ("utf16", "someone@mail-host.net".encode("utf-16-le")),
                           ("entities", b"someone&commat;mail-host&period;net"), ("base64", base64.b64encode(b"write to someone@mail-host.net")),
                           ("a data URL", b"url(data:text/plain;base64," + base64.b64encode(b"write to someone@mail-host.net") + b")"),
                           ("text in a binary file", b"\xff\x00 write to someone@mail-host.net \x00")):
            for doc in ("app/static/a.js", "guide/operator.md"):
                with self.subTest(name=name, doc=doc):
                    why = sdd_release.value_refusal(data, doc) or ""
                    self.assertIn("a mail address at mail-host.net", why); self.assertNotIn("someone", why)
        for data in (b"owner@example.com", b"a@sub.example.org", b"x@host.test", b"x@mail.example", b"see example@email.com in node_modules/@supabase/auth-js/dist/module/GoTrueClient.js",
                     b"vercel@58.5.1", b"@cyberskill/design", b"user@localhost"):
            with self.subTest(allowed=data): self.assertIsNone(sdd_release.value_refusal(data, "app/static/a.js"))
        for data in (b"example@email.com", b"other@email.com in node_modules/@supabase/auth-js/x.js"):   # a sample needs its library
            with self.subTest(sample=data): self.assertIn("a mail address at email.com", sdd_release.value_refusal(data, "app/static/a.js") or "")
        # random bytes that look like an address do not stop a release: only a run of printable text is read in a binary file
        for data in (b"\xff\xfe\x00a@b.cd\x00\xff", b"wOF2\x00\xc3k~x@q.gv\x01\x9f"):
            with self.subTest(binary=data): self.assertIsNone(sdd_release.value_refusal(data, "app/static/media/a.woff2"))
        # a file of a third-party package: only a known address is refused, in each form, a binary file included
        lib = "app-files/node_modules/next/dist/compiled/next-server/server.runtime.prod.js"
        self.assertTrue(sdd_release.third_party(lib)); self.assertFalse(sdd_release.third_party("app/static/node_modules.js"))
        self.assertIsNone(sdd_release.value_refusal(b"dotenv://:key_1234@dotenv.org/vault author@library.io", lib))
        with mock.patch.object(sdd_release, "DENY_MAIL_SHA256", (sdd_release.deny_digest("mail", " Private.Person@Mail-Host.net "),)):
            text = b"by private.person@mail-host.NET"
            for name, data in (("plain", text), ("base64", base64.b64encode(text)), ("binary", b"\xff\x00private.person@mail-host.net\x00")):
                for doc in (lib, "app/static/a.js", "release-notes.md"):
                    with self.subTest(known=name, doc=doc):
                        why = sdd_release.value_refusal(data, doc) or ""
                        self.assertIn("a known private mail address at mail-host.net", why); self.assertNotIn("person", why.lower())
        # an escaped line break or tab directly before an address: "\\n12B ..." in the text of a script (review 2 of D1, M-3)
        with mock.patch.object(sdd_release, "DENY_POSTAL_SHA256", (postal,)), \
                mock.patch.object(sdd_release, "DENY_MAIL_SHA256", (sdd_release.deny_digest("mail", "person@mail-host.net"),)):
            for esc in ("\\n", "\\r", "\\t", "\\r\\n", "\\f", "\\v", "\\b"):
                for text, code in ((f'"Floor 1{esc}12B Example Road Dong Da"', "[sdd-release:postal_address]"),
                                   (f'"by{esc}person@mail-host.net"', "[sdd-release:mail_address] a known")):
                    for doc in (lib, "app/static/a.js"):
                        with self.subTest(esc=esc, doc=doc, code=code): self.assertIn(code if doc == lib else code.split()[0], sdd_release.value_refusal(text.encode(), doc) or "")
            for text in ("_person@mail-host.net_", "*person@mail-host.net*", "person@mail-host.net\u0111", "person@mail-host.net-"):
                with self.subTest(known=text): self.assertIn("a known", sdd_release.value_refusal(text.encode(), lib) or "")
        # the end of an address: an underscore (Markdown emphasis), a hyphen or a letter outside ASCII (review 2 of D1, L-7)
        for text in ("_someone@mail-host.net_", "someone@mail-host.net-", "someone@mail-host.net\u0111"):
            with self.subTest(end=text): self.assertIn("at mail-host.net", sdd_release.value_refusal(text.encode(), "guide/operator.md") or "")
        self.assertIsNone(sdd_release.value_refusal(b"pkg@mail-host.v2", "app/static/a.js"))
        # a folder named node_modules in our own part of the archive, or our own package, is not third-party (review 2 of D1, L-3)
        for name, other in ((lib, True), ("app/functions/a.func/node_modules/next/x.js", True), ("app/static/node_modules/x.js", False),
                            ("installer/node_modules/a.mjs", False), ("app-files/node_modules/@cyberskill/design/x.js", False),
                            ("app-files/app/lib/a.js", False), ("app-files/node_modules/a/node_modules/b/x.js", True)):
            with self.subTest(name=name):
                self.assertEqual(sdd_release.third_party(name), other)
                self.assertEqual(sdd_release.value_refusal(b"by someone@mail-host.net", name) is None, other)
        # the refusal of a file starts with the code and names the file, not a CyberSkill value (DEC-540 Q4)
        with self.assertRaises(sdd_release.ReleaseError) as e: sdd_release.check({"app/static/a.js": (b"someone@mail-host.net", False)})
        self.assertRegex(str(e.exception), r"^\[sdd-release:mail_address\] app/static/a\.js carries a mail address at mail-host\.net \(")
        # the shipped lists hold digests only
        for h in sdd_release.DENY_MAIL_SHA256: self.assertRegex(h, r"^[0-9a-f]{64}$")
        for n, h in sdd_release.DENY_POSTAL_SHA256: self.assertGreater(n, 0); self.assertRegex(h, r"^[0-9a-f]{64}$")
        out = io.StringIO()
        with mock.patch.object(sys, "stdout", out): self.assertEqual(sdd_release.main(["deny-hash", "--postal", "12B Example Road, \u0110\u1ed1ng \u0110a"]), 0)
        self.assertIn(f'({postal[0]}, "{postal[1]}")', out.getvalue())
        err = io.StringIO()
        with mock.patch.object(sys, "stderr", err): self.assertEqual(sdd_release.main(["deny-hash", "--postal", "Example Road 12B"]), 1)
        self.assertIn("[sdd-release:postal_form]", err.getvalue())
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.object(sys, "stdout", out): self.assertEqual(sdd_release.main(["deny-hash", "--mail", "Someone@mail-host.net"]), 0)
        self.assertIn(sdd_release.deny_digest("mail", "someone@mail-host.net"), out.getvalue())
        with mock.patch.object(sys, "stderr", err): self.assertEqual(sdd_release.main(["deny-hash", "--mail", "someone"]), 1)
        self.assertIn("[sdd-release:mail_form]", err.getvalue())

    def test_a_provider_key_or_a_set_key_encryption_key_fails_the_build(self):
        # T-KEYS01-07 (REQ-KEY-08, ADR-010 point 6): a seeded key in plain, escaped, UTF-16, gzip or base64 form, an Anthropic key's
        # shape, a key-encryption key's name with a value; the empty configuration line of .env.example and the name in prose pass
        seeded = b"sk-ant-scan-" + b"Q" * 40
        kek = b"PROVIDER_KEY_ENCRYPTION_KEY_V1=" + base64.b64encode(b"\x07" * 32)
        for data in (seeded, b"x " + seeded + b" y", seeded.decode().encode("utf-16-le"), gzip.compress(seeded), base64.b64encode(b"..." + seeded),
                     b"sk-ant-api03-" + b"a" * 40, kek, b'PROVIDER_KEY_ENCRYPTION_KEY_CURRENT="12345"'):
            self.assertIsNotNone(sdd_release.value_refusal(data), data[:40])
        for data in (b"PROVIDER_KEY_ENCRYPTION_KEY_CURRENT=\nPROVIDER_KEY_ENCRYPTION_KEY_V1=\n", b"set `PROVIDER_KEY_ENCRYPTION_KEY_V1` in the hosting store",
                     b"keys start with sk-ant- and are typed once"):
            self.assertIsNone(sdd_release.value_refusal(data), data[:40])

    def test_the_release_deny_list_holds_every_value_of_the_source_check(self):
        src = (HERE.parents[1] / "app/tests/no_cyberskill_values.test.ts").read_text()
        values = {re.sub(r"\\(.)", r"\1", v).lower() for v in re.findall(r'\[\s*"[^"]*",\s*/(.+?)/i\s*\]', src)}
        self.assertIn("cyberskill", values)
        self.assertEqual(values, {v.decode() for v in sdd_release.DENY} - {"cyberskill.world"})

    def test_the_application_output_is_built_output_only(self):
        (self.app / "config.json").unlink()
        with self.assertRaisesRegex(ReleaseError, "not a Vercel build output"): self.build()
        (self.app / "config.json").write_text("{}\n")
        with self.assertRaisesRegex(ReleaseError, "version 3"): self.build()
        (self.app / "config.json").write_text('{"version": 3}\n')
        (self.app / "src").mkdir(); (self.app / "src" / "page.tsx").write_text("x\n")
        with self.assertRaisesRegex(ReleaseError, "allow-list"): self.build()
        (self.app / "src" / "page.tsx").unlink(); (self.app / "src").rmdir()
        import os
        (self.d / "outside.txt").write_text("x\n"); (self.app / "static" / "out").symlink_to(self.d / "outside.txt")
        with self.assertRaisesRegex(ReleaseError, "symlink out of the build output"): self.build()
        (self.app / "static" / "out").unlink()
        os.link(self.d / "outside.txt", self.app / "static" / "hard.txt")
        with self.assertRaisesRegex(ReleaseError, "hard link to a file outside"): self.build()
        (self.app / "static" / "hard.txt").unlink()
        os.link(self.app / "config.json", self.app / "static" / "same.json")   # both names inside the tree: allowed
        self.assertIn("app/static/same.json", self.build()[0])
        (self.app / "static" / "same.json").unlink()
        os.mkfifo(self.app / "static" / "pipe")
        with self.assertRaisesRegex(ReleaseError, "not a regular file"): self.build()

    def test_a_real_vercel_build_tree_is_accepted(self):
        f = self.app / "functions" / "api" / "v1" / "health.func"
        (f / ".next" / "server" / "app").mkdir(parents=True)
        (f / ".vc-config.json").write_text('{"runtime": "nodejs22.x", "handler": "index.js"}\n')
        (f / "index.js").write_text("module.exports = () => 'ok'\n")
        (f / ".next" / "server" / "app" / "page.js").write_text("export default 1\n")
        (self.app / "functions" / "api" / "v1" / "health.rsc.func").symlink_to(f)   # vercel links function directories
        (self.app / "static" / ".well-known").mkdir(); (self.app / "static" / ".well-known" / "security.txt").write_text("x\n")
        (self.app / "static" / "a file%20name.css").write_text("x{}\n")
        files, data = self.build()
        self.assertIn("app/functions/api/v1/health.func/.vc-config.json", files)
        # a function shared by two routes is stored once: the second is a symlink member, listed in release.json
        self.assertEqual(self.links, {"app/functions/api/v1/health.rsc.func": "health.func"})
        self.assertNotIn("app/functions/api/v1/health.rsc.func/index.js", files)
        self.assertEqual(json.loads(files["release.json"][0])["links"], [{"path": "app/functions/api/v1/health.rsc.func", "target": "health.func"}])
        with tarfile.open(fileobj=io.BytesIO(gzip.decompress(data))) as tar:
            self.assertTrue(tar.getmember("app/functions/api/v1/health.rsc.func").issym())
        self.assertIn("app/static/.well-known/security.txt", files)

    def test_the_functions_traced_project_files_travel_in_app_files(self):
        # T-DIST01-09 first run (PRG-1402): vercel build names each function's node_modules and .next files by their
        # project path (filePathMap), outside the output; the archive must carry them or vercel deploy --prebuilt refuses it
        proj = self.d / "proj"; shutil.copytree(self.app, proj / ".vercel" / "output"); self.app = proj / ".vercel" / "output"
        f = self.app / "functions" / "api.func"; f.mkdir(parents=True)
        cfg = {"handler": "index.js", "filePathMap": {"node_modules/dep/index.js": "node_modules/dep/index.js", ".next/server/app/page.js": ".next/server/app/page.js"}}
        (f / ".vc-config.json").write_text(json.dumps(cfg) + "\n"); (f / "index.js").write_text("module.exports = 1\n")
        (proj / "node_modules" / "dep").mkdir(parents=True); (proj / "node_modules" / "dep" / "index.js").write_text("module.exports = 2\n")
        (proj / ".next" / "server" / "app").mkdir(parents=True); (proj / ".next" / "server" / "app" / "page.js").write_text("export default 3\n")
        files, _ = self.build()
        self.assertEqual(files["app-files/node_modules/dep/index.js"][0], b"module.exports = 2\n")
        self.assertEqual({n for n in files if n.startswith("app-files/")}, {"app-files/node_modules/dep/index.js", "app-files/.next/server/app/page.js"})
        self.assertIsNone(sdd_release.traced_mismatch({n: d for n, (d, _) in files.items()}))
        lacking = {n: d for n, (d, _) in files.items() if n != "app-files/.next/server/app/page.js"}
        self.assertRegex(sdd_release.traced_mismatch(lacking), r"missing \['\.next/server/app/page\.js'\]")
        (proj / ".next" / "server" / "app" / "page.js").unlink()
        with self.assertRaisesRegex(ReleaseError, r"not a file in the project"): self.build()
        # the Vercel Next builder adds the project's top-level .env files to every function: taken out, never carried
        (proj / ".env.example").write_text("SUPABASE_SERVICE_ROLE_KEY=\n")
        with_env = dict(cfg, filePathMap={**cfg["filePathMap"], ".env.example": ".env.example"})
        (proj / ".next" / "server" / "app" / "page.js").write_text("export default 3\n")
        (f / ".vc-config.json").write_text(json.dumps(with_env) + "\n")
        files, _ = self.build()
        self.assertNotIn(".env.example", json.loads(files["app/functions/api.func/.vc-config.json"][0])["filePathMap"])
        self.assertFalse([n for n in files if ".env" in n])
        (proj / ".next" / "server" / "app" / "page.js").unlink()
        (proj / ".env.production").write_text("X=1\n")   # one Next.js would read: never dropped silently, refused
        (f / ".vc-config.json").write_text(json.dumps(dict(cfg, filePathMap={".env.production": ".env.production"})) + "\n")
        with self.assertRaisesRegex(ReleaseError, "an .env file"): self.build()
        for bad, why in (("../outside.js", "not a plain relative path"), ("config/.env", "an .env file")):
            (f / ".vc-config.json").write_text(json.dumps({"filePathMap": {"x": bad}}) + "\n")
            with self.assertRaisesRegex(ReleaseError, why): self.build()
        # a symlink or hard link in node_modules would carry another file (a pooler URL, a key) under its name (review 5726211128)
        secret = proj / "supabase" / ".temp" / "pooler-url"; secret.parent.mkdir(parents=True); secret.write_text("postgres://x\n")
        page = proj / ".next" / "server" / "app" / "page.js"
        (f / ".vc-config.json").write_text(json.dumps(cfg) + "\n")
        for link in (lambda: page.symlink_to(secret), lambda: page.hardlink_to(secret)):
            link()
            with self.assertRaisesRegex(ReleaseError, "symlink or hard link"): self.build()
            page.unlink()
        page.write_text("export default 3\n"); (proj / ".next").rename(proj / "real-next"); (proj / ".next").symlink_to("real-next")
        with self.assertRaisesRegex(ReleaseError, "symlink or hard link"): self.build()   # a linked parent directory
        (proj / ".next").unlink(); (proj / "real-next").rename(proj / ".next")
        loose = self.d / "loose"; shutil.copytree(self.app, loose)
        with self.assertRaisesRegex(ReleaseError, r"<project>/\.vercel/output"): self.build(app_build=loose)

    def test_a_stale_build_output_is_refused(self):
        import os, time
        old = time.time() - 3600
        os.utime(self.app / "static" / "page.js", (old, old))
        with self.assertRaisesRegex(ReleaseError, "stale build output"): self.build(not_before=time.time() - 60)
        self.assertTrue(self.build(not_before=old - 60)[0])

    def test_a_release_over_the_size_bound_verify_enforces_is_refused_at_build(self):
        real = sdd_release.MAX_ARCHIVE
        try:
            sdd_release.MAX_ARCHIVE = 1000
            with self.assertRaisesRegex(ReleaseError, "size bound"): self.build()
        finally: sdd_release.MAX_ARCHIVE = real

    def test_vercel_hard_links_from_next_static_are_accepted_others_refused(self):
        import os
        nxt = self.d / "checkout" / ".next" / "static"; nxt.mkdir(parents=True)
        (nxt / "chunk.js").write_text("export const c = 1\n")
        os.link(nxt / "chunk.js", self.app / "static" / "chunk.js")          # what writeStaticFile does
        files, _ = sdd_release.app_output(self.app, linked_from=[self.d / "checkout" / ".next"])
        self.assertIn("app/static/chunk.js", files)
        with self.assertRaisesRegex(ReleaseError, "hard link to a file outside"):
            sdd_release.app_output(self.app, linked_from=[self.d / "checkout" / "public"])

    def test_links_resolve_as_the_os_does_through_other_links(self):
        files = {"app/static/index.html", "app/functions/f.func/index.js", "migrations/0001_x.sql"}
        def refused(links):
            for n, t in links.items():
                if sdd_release.link_refusal(n, t, files | set(links), links, files): return True
            return bool(sdd_release.beneath_link(list(files | set(links)), links))
        self.assertFalse(refused({"app/functions/g.func": "f.func"}))
        self.assertTrue(refused({"app/static/a": "../../../static", "app/static/b": "a/../../../../static/index.html"}))   # chained out
        self.assertTrue(refused({"app/static/a": "b", "app/static/b": "a"}))                                             # a cycle
        self.assertTrue(refused({"app/static/s": "../functions/f.func/index.js"}))                                      # static into functions
        self.assertTrue(refused({"app/static/s": "../../app/static/index.html"}))                                       # out of app/ and back
        self.assertTrue(refused({"app/static/b": "."}))                                                                 # a loop
        self.assertTrue(refused({"app/functions/f.func/up": ".."}))
        # a loop through two links, neither pointing above itself (review 6450259306 L1)
        files3 = {"app/functions/a/x.func/index.js", "app/functions/b.func/index.js"}
        two = {"app/functions/a/l": "../b.func", "app/functions/b.func/m": "../a"}
        self.assertTrue(any(sdd_release.link_refusal(n, t, files3 | set(two), two, files3) for n, t in two.items()))
        one = {"app/functions/a/l": "../b.func", "app/functions/b.func/m": "index.js"}   # the inner link ends at a file: no loop
        self.assertFalse(any(sdd_release.link_refusal(n, t, files3 | set(one), one, files3) for n, t in one.items()))
        files2 = files | {"app/functions/g.func/x.js"}
        self.assertTrue(sdd_release.beneath_link(list(files2 | {"app/functions/g.func"}), {"app/functions/g.func": "f.func"}))

    def test_a_link_that_points_outside_app_or_at_nothing_is_refused(self):
        names = {"app/static/a.js"}
        for name, target, why in (("app/static/l", "../../migrations/x", "outside its top directory"), ("app/static/l", "/etc/passwd", "absolute"),
                                  ("app/static/l", "missing.js", "nothing"), ("migrations/l", "x", "outside app/")):
            with self.subTest(target=target):
                self.assertRegex(sdd_release.link_refusal(name, target, names) or "", why)
        self.assertIsNone(sdd_release.link_refusal("app/static/l", "a.js", names))

    def test_the_bare_name_is_refused_in_the_application_but_allowed_in_the_documents_a_reader_gets(self):
        for leak in ("ghcr.io/cyberskill-official/sdd-kit", "/Users/someone/Projects/CyberSkill/cyberos/app", "github.com/cyberskill-official"):
            with self.subTest(leak=leak):
                (self.app / "static" / "leak.js").write_text(f"'{leak}'\n")
                with self.assertRaisesRegex(ReleaseError, "deny-list"): self.build()
        (self.app / "static" / "leak.js").unlink()
        files, _ = self.build(notes=b"Released by CyberSkill.\n")
        self.assertIn(b"CyberSkill", files["release-notes.md"][0])
        self.assertIsNotNone(sdd_release.value_refusal(b"CyberSkill at cyberskill.world", "release-notes.md"))

    def test_only_the_design_systems_exact_name_is_allowed_and_its_subpath_is_scanned(self):
        # plan §13, DEC-239 (T-UI01-01): `@cyberskill/design` before "/", a quote, an escaped quote or the end of the text
        traced = "app/functions/index.func/node_modules/@cyberskill/design/dist/styles.css"
        (self.app / "static" / "package.json").write_text('{"dependencies": {"@cyberskill/design": "2.6.0", "next": "15.5.0"}}\n')
        (self.app / "static" / "trace.json").write_text(json.dumps({"files": [traced]}) + "\n")
        (self.app / "static" / "mod.js").write_text('const p = "{\\"@cyberskill/design\\":\\"2.6.0\\"}"; //# @cyberskill/design')
        self.assertIn("app/static/package.json", self.build()[0])
        for name in ("package.json", "trace.json", "mod.js"): (self.app / "static" / name).unlink()
        for leak in ('{"dependencies": {"@cyberskill/design": "2.6.0"}, "repository": "github.com/cyberskill-official/design"}',
                     '"@cyberskill/design": "2.6.0", "homepage": "https://cyberskill.world"',
                     '"@cyberskill/design/prkbpllelbuiuqntyelk/x.css"', '"@cyberskill/design/sdd.cyberskill.world/x.css"',
                     '"@CyberSkill/design"', '"@cyberskill/DESIGN/x.css"', '"@cyberskill/design-x"', '"@cyberskill/designer"',
                     "k='" + __import__("base64").b64encode(b'"@cyberskill/design"').decode() + "'"):
            with self.subTest(leak=leak):
                (self.app / "static" / "leak.json").write_text(leak + "\n")
                with self.assertRaisesRegex(ReleaseError, "deny-list"): self.build()
        self.assertEqual(sdd_release.DENY[0], b"cyberskill")   # the allowance is in the scan; the list keeps the bare name

    def test_two_names_that_differ_only_in_case_are_refused(self):
        with self.assertRaisesRegex(ReleaseError, "differ only in case"):
            sdd_release.check({"app/static/A.js": (b"x", False), "app/static/a.js": (b"y", False)})

    def test_a_release_is_built_from_a_clean_checkout_of_the_commit_it_names(self):
        real = sdd_release.git
        try:
            fake = {"status": "", "ls-files -v": "H app/package.json\n", "ls-files --others": ""}
            def g(*a):
                for k, v in fake.items():
                    if " ".join(a).startswith(k): return v
                return real(*a)
            sdd_release.git = g
            self.assertRegex(sdd_release.clean_checkout(), r"^[0-9a-f]{40}$")
            for key, value, why in (("status", " M app/supabase/privilege-catalog.ts\n", "changes or untracked"),
                                    ("status", "?? app/src/app/extra/page.tsx\n", "changes or untracked"),
                                    ("ls-files -v", "h app/src/app/page.tsx\n", "assume-unchanged"),
                                    ("ls-files -v", "S app/src/app/page.tsx\n", "skip-worktree"),
                                    ("ls-files --others", "app/.env.local\n", "ignored .env")):
                with self.subTest(why=why):
                    saved = fake[key]; fake[key] = value
                    with self.assertRaisesRegex(ReleaseError, why): sdd_release.clean_checkout()
                    fake[key] = saved
        finally:
            sdd_release.git = real

    def test_a_file_that_only_a_local_exclude_rule_hides_fails_the_build(self):   # pr367-review-lows
        real = sdd_release.git
        try:
            local = {"--exclude-standard": "app/.next/\napp/.vercel/\n", "--exclude-per-directory=.gitignore": "app/.next/\n"}
            def g(*a):
                j = " ".join(a)
                if j == "status --porcelain --untracked-files=all": return ""
                if j == "ls-files -v": return "H app/package.json\n"
                if j.startswith("ls-files --others --ignored --directory "): return local[a[-1]]
                if j.startswith("ls-files --others"): return ""
                return real(*a)
            sdd_release.git = g
            self.assertRegex(sdd_release.clean_checkout(), r"^[0-9a-f]{40}$")   # the unpacked build alone: allowed
            for hidden in ("app/src/app/extra/page.tsx", "app/src/", "app/.vercel-x/"):
                with self.subTest(hidden=hidden):
                    local["--exclude-standard"] = f"app/.next/\napp/.vercel/\n{hidden}\n"
                    with self.assertRaisesRegex(ReleaseError, r"^\[sdd-release:locally_ignored\] .*" + re.escape(hidden)): sdd_release.clean_checkout()
        finally:
            sdd_release.git = real

    def test_only_a_candidate_may_lack_the_installer_the_cli_and_the_operator_guide(self):
        ci = mock.patch.dict(os.environ, {"GITHUB_ACTIONS": "true"}); ci.start(); self.addCleanup(ci.stop)
        self.build(candidate=False)   # both committed (T-DIST01-08): a release builds
        real = sdd_release.GUIDE
        try:
            sdd_release.GUIDE = "docs/guide/no-such-guide.md"   # as if the guide were not committed
            with self.assertRaisesRegex(ReleaseError, "only a release candidate"): self.build(candidate=False)
            files, _ = self.build()
            self.assertNotIn("guide/operator.md", files)
        finally:
            sdd_release.GUIDE = real
        real = sdd_release.CLI
        try:
            sdd_release.CLI = "app/no-such-cli"
            with self.assertRaisesRegex(ReleaseError, "app/no-such-cli; only a release candidate"): self.build(candidate=False)
            self.assertFalse([n for n in self.build()[0] if n.startswith("cli/")])
        finally:
            sdd_release.CLI = real

    def test_until_terms_are_recorded_the_licence_notice_is_a_placeholder_that_grants_nothing(self):
        files, _ = self.build()
        self.assertIn(b"grants no licence", files["licence-notice.md"][0])
        self.assertEqual(json.loads(files["release.json"][0])["licence"], "placeholder")

    def test_bad_inputs_are_refused_by_name(self):
        with self.assertRaisesRegex(ReleaseError, "privilege catalog"): self.build(catalog=b'{"not": "a list"}')
        with self.assertRaisesRegex(ReleaseError, "--app-build"): self.build(app_build=self.d / "absent")
        with self.assertRaisesRegex(ReleaseError, "not X.Y.Z"): self.build(version="1.0")
        for bad in (True, 0, -1, 1_000_000, "1", None):   # a candidate is numbered (DEC-247)
            with self.subTest(candidate=bad), self.assertRaisesRegex(ReleaseError, "not a candidate number"): self.build(candidate=bad)
        (self.app / "static" / "link").symlink_to("/etc/hosts")
        with self.assertRaisesRegex(ReleaseError, "symlink out of the build output"): self.build()


@unittest.skipUnless(SSH_KEYGEN, "ssh-keygen is needed to sign test releases")
class Signing(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = Path(tempfile.mkdtemp())
        cls.key, cls.signer = keygen(cls.d, "release")
        cls.other, cls.other_signer = keygen(cls.d, "other")
        app = cls.d / "output"; (app / "static").mkdir(parents=True); (app / "config.json").write_text('{"version": 3}\n')
        (app / "static" / "index.html").write_text("<p>example.org</p>\n")
        (app / "functions" / "a.func").mkdir(parents=True); (app / "functions" / "a.func" / "index.js").write_text("1\n")
        (app / "functions" / "b.func").symlink_to("a.func")
        files, links = sdd_release.members("1.0.0", "HEAD", app, json.dumps(CATALOG).encode(), b"# notes\n", candidate=1)
        cls.archive = sdd_release.archive_bytes(files, links)

    @classmethod
    def tearDownClass(cls): shutil.rmtree(cls.d)

    def test_a_test_key_signs_and_the_verifier_accepts(self):
        sig = sign(self.d, self.key, self.archive, sdd_release.NAMESPACE)
        m = sdd_release.verify(self.archive, sig, self.signer)
        self.assertEqual(m["version"], "1.0.0")

    def test_a_candidate_names_its_number_and_a_release_none(self):
        self.assertEqual(sdd_release.release_name({"version": "1.0.0", "candidate": True, "candidate_number": 12}), "1.0.0-candidate.12")
        self.assertEqual(sdd_release.release_name({"version": "1.0.0", "candidate": False}), "1.0.0")
        for edit in ({"candidate_number": None}, {"candidate_number": 0}, {"candidate_number": "1"}, {"candidate": False},
                     {"candidate": 1}, {"candidate": None}):
            with self.subTest(edit=edit):
                files = archive_files(self.archive)
                manifest = json.loads(files["release.json"]); manifest.update(edit)
                manifest = {k: v for k, v in manifest.items() if v is not None}
                files["release.json"] = json.dumps(manifest).encode()
                forged = rebuild(files, {"app/functions/b.func": "a.func"})
                sig = sign(self.d, self.key, forged, sdd_release.NAMESPACE)
                # DEC-540 Q4: each refusal begins with its code
                expected = {"None": r"^\[sdd-release:no_candidate_number\] .*without its candidate_number",
                            "0": r"^\[sdd-release:bad_candidate_number\] .*writes candidate_number as 0; write it as an integer from 1 to 999999",
                            "'1'": r'^\[sdd-release:bad_candidate_number\] .*writes candidate_number as "1"; write it as an integer'}.get(
                    repr(edit.get("candidate_number", "-")), r"^\[sdd-release:[a-z_]+\] .*candidate")
                with self.assertRaisesRegex(ReleaseError, expected): sdd_release.verify(forged, sig, self.signer)

    def test_a_changed_byte_another_key_or_the_kit_namespace_is_refused(self):
        sig = sign(self.d, self.key, self.archive, sdd_release.NAMESPACE)
        changed = bytearray(self.archive); changed[len(changed) // 2] ^= 1
        with self.assertRaisesRegex(ReleaseError, "signature"): sdd_release.verify(bytes(changed), sig, self.signer)
        with self.assertRaisesRegex(ReleaseError, "signature"): sdd_release.verify(self.archive, sig, self.other_signer)
        kit_sig = sign(self.d, self.key, self.archive, "sdd-kit")
        with self.assertRaisesRegex(ReleaseError, "namespace"): sdd_release.verify(self.archive, kit_sig, self.signer)

    def test_a_signed_archive_whose_files_differ_from_release_json_is_refused(self):
        files = archive_files(self.archive)
        files["app/static/index.html"] = b"<p>changed after release.json</p>\n"
        forged = rebuild(files, {"app/functions/b.func": "a.func"})
        sig = sign(self.d, self.key, forged, sdd_release.NAMESPACE)   # even signed by the right key
        with self.assertRaisesRegex(ReleaseError, "does not match its SHA-256"): sdd_release.verify(forged, sig, self.signer)

    def test_verify_refuses_a_symlink_not_listed_or_pointing_out_even_when_signed(self):
        files = archive_files(self.archive)
        for links in ({"app/functions/b.func": "a.func", "app/functions/c.func": "a.func"},   # not in release.json
                      {"app/functions/b.func": "../../migrations"}):                             # resolves outside app/
            with self.subTest(links=links):
                forged = rebuild(files, links)
                sig = sign(self.d, self.key, forged, sdd_release.NAMESPACE)
                with self.assertRaises(ReleaseError): sdd_release.verify(forged, sig, self.signer)

    def test_verify_refuses_a_member_outside_the_allow_list_even_when_listed_and_signed(self):
        for bad in ("../../etc/x", "/abs/y", "./app/config.json", "notes.txt"):
            with self.subTest(bad=bad):
                files = archive_files(self.archive); files[bad] = b"x\n"
                manifest = json.loads(files["release.json"])
                manifest["files"].append({"path": bad, "sha256": hashlib.sha256(b"x\n").hexdigest(), "size": 2})
                files["release.json"] = json.dumps(manifest).encode()
                forged = rebuild(files, {"app/functions/b.func": "a.func"})
                sig = sign(self.d, self.key, forged, sdd_release.NAMESPACE)
                with self.assertRaises(ReleaseError): sdd_release.verify(forged, sig, self.signer)

    def test_the_command_line_builds_and_verifies(self):
        out = self.d / "out"
        real = (sdd_release.clean_checkout, sdd_release.generated_catalog, sdd_release.generated_notes, sdd_release.now)
        sdd_release.clean_checkout = lambda: sdd_release.git("rev-parse", "HEAD").strip()   # this test checkout may have edits
        sdd_release.generated_catalog = lambda: json.dumps(CATALOG).encode()                 # node is not on the tool-test runners
        sdd_release.generated_notes = lambda start, head, operator: f"{operator}\n\n# notes\n".encode()
        sdd_release.now = lambda: datetime(2027, 1, 15, tzinfo=timezone.utc)                # a fake build clock (UTC)
        published = self.d / "published.txt"; published.write_text("sdd-v1.0.0-candidate.3\nsdd-v2027.1.1-candidate.11\n")
        message = self.d / "tag-message"; message.write_text("Operator action: none; no migration.\n\nCandidate 12.\n")
        try:
            buf = io.StringIO(); old, sys.stdout = sys.stdout, buf
            try:
                rc = sdd_release.main(["build", "--version", "2027.1.1", "--candidate", "12", "--app-build", str(self.d / "output"),
                                       "--notes-from", "HEAD~1", "--published", str(published), "--tag-message", str(message), "--out", str(out)])
            finally: sys.stdout = old
        finally: sdd_release.clean_checkout, sdd_release.generated_catalog, sdd_release.generated_notes, sdd_release.now = real
        self.assertEqual(rc, 0)
        # candidate-numbering-lows: one archive name for each tag; a candidate's names its number, as the workflow's archive job does
        self.assertEqual(sorted(p.name for p in out.iterdir()), ["sdd-2027.1.1-candidate.12.tar.gz"])
        data = (out / "sdd-2027.1.1-candidate.12.tar.gz").read_bytes()
        self.assertIn("sdd-2027.1.1-candidate.12.tar.gz sha256 ", buf.getvalue())
        with tarfile.open(fileobj=io.BytesIO(data)) as t:   # T-VER01-03: the notes begin with the tag's operator-action line
            self.assertTrue(t.extractfile("release-notes.md").read().startswith(b"Operator action: none; no migration.\n\n"))
        self.assertIn(hashlib.sha256(data).hexdigest(), buf.getvalue())
        sig = self.d / "a.sig"; sig.write_bytes(sign(self.d, self.key, data, sdd_release.NAMESPACE))
        pub = self.d / "signer.pub"; pub.write_text("# the pinned signer, commented as app/installer/signer.pub is\n" + self.signer + "\n")
        r = subprocess.run([sys.executable, str(HERE / "sdd_release.py"), "verify", "--archive", str(out / "sdd-2027.1.1-candidate.12.tar.gz"),
                            "--signature", str(sig), "--signer", str(pub)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr); self.assertIn("verified sdd 2027.1.1-candidate.12 release candidate", r.stdout)
        pub.write_text(self.signer + "\n" + self.other_signer + "\n")   # two key lines: which one is meant is not guessed
        r = subprocess.run([sys.executable, str(HERE / "sdd_release.py"), "verify", "--archive", str(out / "sdd-2027.1.1-candidate.12.tar.gz"),
                            "--signature", str(sig), "--signer", str(pub)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 1); self.assertIn("exactly one key line", r.stderr)
        pub.write_text("\ufeff# saved with a byte-order mark, as some editors do\n" + self.signer + "\n", encoding="utf-8")
        r = subprocess.run([sys.executable, str(HERE / "sdd_release.py"), "verify", "--archive", str(out / "sdd-2027.1.1-candidate.12.tar.gz"),
                            "--signature", str(sig), "--signer", str(pub)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        pub.write_text("# only comments\n")
        r = subprocess.run([sys.executable, str(HERE / "sdd_release.py"), "verify", "--archive", str(out / "sdd-2027.1.1-candidate.12.tar.gz"),
                            "--signature", str(sig), "--signer", str(pub)], capture_output=True, text=True)
        self.assertEqual(r.returncode, 1); self.assertIn("no key line", r.stderr)


    def test_a_name_that_is_not_the_next_build_is_refused_before_anything_is_built(self):   # T-VER01-01, plan §6 VER-01
        published = self.d / "published.txt"
        published.write_text("sdd-v1.0.0-candidate.3\nsdd-v2027.1.1-candidate.2\nsdd-v2027.1.1\n")
        real = (sdd_release.clean_checkout, sdd_release.now)
        def built(): raise AssertionError("the build started")
        sdd_release.clean_checkout, sdd_release.now = built, (lambda: datetime(2027, 2, 1, 1, tzinfo=timezone.utc))
        try:
            for version, cand, why in (("2027.02.2", False, "is not YEAR.MONTH.BUILD"), ("2027.13.2", False, "the month 13"),
                                       ("2027.2.3", "1", "BUILD must be 2"), ("2027.1.2", "1", "the build's month in UTC, 2027.2"),
                                       ("1.0.0", "4", "old X.Y.Z form")):
                with self.subTest(version=version):
                    err = io.StringIO(); old, sys.stderr = sys.stderr, err
                    try:
                        args = ["build", "--version", version, "--app-build", "x", "--notes-from", "HEAD", "--published", str(published),
                                "--tag-message", "unread"]
                        rc = sdd_release.main(args + (["--candidate", cand] if cand else []))
                    finally: sys.stderr = old
                    self.assertEqual(rc, 1); self.assertIn(why, err.getvalue())
            with self.assertRaisesRegex(ReleaseError, "--published"): sdd_release.name_refusal("2027.2.2", False, str(self.d / "none"))
            sdd_release.name_refusal("2027.2.2", 1, str(published))   # the next build, in the build's month: no refusal
            # ver01-review-lows N-1: --at, the clock the workflow read once for the name check, replaces now()
            sdd_release.name_refusal("2027.1.2", 1, str(published), "2027-01-31T23:59:59Z")
            with self.assertRaisesRegex(ReleaseError, re.escape("[release:wrong_month]")):
                sdd_release.name_refusal("2027.2.2", 1, str(published), "2027-01-31T23:59:59Z")
            with self.assertRaisesRegex(ReleaseError, re.escape("[release:bad_at]")):
                sdd_release.name_refusal("2027.2.2", 1, str(published), "2027-02-01")
        finally: sdd_release.clean_checkout, sdd_release.now = real

    def test_candidate_number_takes_no_leading_zero(self):   # pr500-review-lows
        self.assertEqual(sdd_release.candidate_number("12"), 12)
        for bad in ("01", "0", "-1", "1.0", "1000000", ""):
            with self.subTest(bad=bad), self.assertRaises(argparse.ArgumentTypeError): sdd_release.candidate_number(bad)

    def test_a_tag_message_without_the_operator_action_line_is_refused_before_anything_is_built(self):   # T-VER01-03, VER-02
        published = self.d / "published.txt"; published.write_text("")
        message = self.d / "tag-message"
        real = (sdd_release.clean_checkout, sdd_release.now)
        def built(): raise AssertionError("the build started")
        sdd_release.clean_checkout, sdd_release.now = built, (lambda: datetime(2027, 1, 2, tzinfo=timezone.utc))
        try:
            for text in ("Release 2027.1.1\nOperator action: none\n", "Operator action:\n", "", None):
                with self.subTest(text=text):
                    if text is None: message.unlink()
                    else: message.write_text(text)
                    err = io.StringIO(); old, sys.stderr = sys.stderr, err
                    try:
                        rc = sdd_release.main(["build", "--version", "2027.1.1", "--candidate", "1", "--app-build", "x", "--notes-from", "HEAD",
                                               "--published", str(published), "--tag-message", str(message)])
                    finally: sys.stderr = old
                    self.assertEqual(rc, 1); self.assertIn("--tag-message", err.getvalue())
        finally: sdd_release.clean_checkout, sdd_release.now = real


class Workflow(unittest.TestCase):
    """.github/workflows/sdd-release.yml, by its text, as test_kit_release.py checks kit-release.yml (release-ci-build,
    dist01-03-workflow, DEC-225, DEC-242): the job that holds the key runs no repository code; publishing waits for the
    release channel (T-DIST01-12)."""
    ROOT = HERE.parents[1]

    def setUp(self):
        self.rel = (self.ROOT / ".github/workflows/sdd-release.yml").read_text()
        jobs = self.rel[self.rel.index("\njobs:\n"):]
        self.test = jobs[jobs.index("\n  test:\n"):jobs.index("\n  names:\n")]
        self.names = jobs[jobs.index("\n  names:\n"):jobs.index("\n  build:\n")]
        self.build = jobs[jobs.index("\n  build:\n"):jobs.index("\n  archive:\n")]
        self.archive = jobs[jobs.index("\n  archive:\n"):jobs.index("\n  sign:\n")]
        self.sign = jobs[jobs.index("\n  sign:\n"):jobs.index("\n  verify:\n")]
        self.verify = jobs[jobs.index("\n  verify:\n"):]

    def test_the_tests_run_in_a_job_of_their_own_and_the_build_runs_no_unit_test(self):   # Stephen's answer of 2026-12-10, as DEC-471
        """A test file is an ordinary change (REQ-MERGE-01). So the release tests run in the job test, on a hosted runner of
        their own. The job test declares no artifact, no output and no cache. The job names starts only after test
        passes, and build only after names. Each job makes its own checkout of the tagged commit. It reads nothing from
        test. It runs no unit test. The job sign needs test, names and archive. An artifact of test can only stop the
        run, because sign and verify check the SHA-256."""
        jobs = self.rel[self.rel.index("\njobs:\n"):]
        self.assertEqual(re.findall(r"(?m)^  ([a-z]+):$", jobs), ["test", "names", "build", "archive", "sign", "verify"])
        units = "python3 -m unittest sdd/tools/test_sdd_release.py sdd/tools/test_release_notes.py sdd/tools/test_release_names.py"
        self.assertIn(units, self.test); self.assertIn("python3 sdd/tools/status.py --check", self.test)
        self.assertIn("    permissions:\n      contents: read\n    steps:", self.test)   # contents: read only. No step gets a token.
        self.assertIn("persist-credentials: false", self.test)
        for absent in ("upload-artifact", "actions/cache", "outputs:", "environment:", "secrets.", "github.token", "GITHUB_OUTPUT", "needs:"):
            self.assertNotIn(absent, self.test, absent)
        self.assertIn("\n    needs: test\n", self.names); self.assertIn("\n    needs: names\n", self.build)
        for job in (self.test, self.names, self.build, self.archive): self.assertIn("\n    runs-on: ubuntu-24.04\n", job)   # a fresh runner each
        for job in (self.names, self.build, self.archive): self.assertEqual(job.count("uses: actions/checkout@"), 1)   # a checkout of its own
        for absent in ("unittest", "test_", "status.py", "pytest", "download-artifact", "actions/cache", "needs.test"):
            for job in (self.names, self.build): self.assertNotIn(absent, job, absent)
        for absent in ("unittest", "test_", "status.py", "pytest", "actions/cache", "needs.test"): self.assertNotIn(absent, self.archive, absent)
        self.assertIn("\n    needs: [test, names, build]\n", self.archive)
        self.assertIn("\n    needs: [test, names, archive]\n", self.sign)
        # No condition lets a later job run after test fails. test cannot pass when a step fails.
        for job in (self.names, self.build, self.archive, self.sign): self.assertNotRegex(job, r"(?m)^    if:", job[:40])
        self.assertNotIn("continue-on-error", self.test + self.names + self.build + self.archive)
        self.assertNotIn("One exception stays open", self.rel)   # the move of the catalog closed sdd-release-privilege-catalog
        self.assertIn("This closed the exception sdd-release-privilege-catalog", self.rel)
        self.assertEqual(self.rel.count("name: sdd-archive\n"), 3)   # archive uploads it. sign and verify download it.

    def test_only_the_sign_job_holds_the_release_key_through_its_environment(self):
        flows = sorted([*(self.ROOT / ".github/workflows").glob("*.y*ml")])
        self.assertEqual([p.name for p in flows if "SDD_RELEASE_SIGNING_KEY" in p.read_text()], ["sdd-release.yml"])
        # an environment secret reaches any job naming the environment, through toJSON(secrets) too
        # in each form YAML gives it: a scalar, quoted or not, a block mapping and a flow mapping with name (pr493-review-lows L-4)
        env = re.compile(r"""(?m)^(?P<k>[ \t]*)environment:[ \t]*(?:["']?release["']?[ \t]*(?:#|$)|\{[^}\n]*\bname:[ \t]*["']?release["']?|[ \t]*(?:#[^\n]*)?\n(?:(?P=k)[ \t]+[^#\s][^\n]*\n|[ \t]*(?:#[^\n]*)?\n)*?(?P=k)[ \t]+name:[ \t]*["']?release["']?[ \t]*(?:#|$))""")   # inside the mapping only
        for form in ("environment: release", "environment: 'release'", 'environment: "release" # key', "environment:\n      name: release", "environment:\n      url: https://x\n      name: release",
                     "environment: # the key\n\n      name: release", "    environment:\n      # c\n      url: x\n\n      name: release\n",
                     "environment: { name: release, url: x }", "environment: {name: 'release'}"):
            self.assertRegex(form, env)
        for form in ("environment: releases", "environment: staging", "environment:\n      name: release-notes",
                     "jobs:\n  build:\n    environment:\n      name: staging\n    steps:\n      - uses: actions/upload-artifact@v4\n        with:\n          name: release\n",
                     "jobs:\n  a:\n    environment:\n      name: staging\n  b:\n    name: release\n"): self.assertNotRegex(form, env)
        # comment and blank lines each match one branch only, so a long block with no match ends at once (re-review L-C)
        slow = time.monotonic(); self.assertNotRegex("    environment:\n" + "      # c\n\n" * 30 + "      name: staging\n", env)
        self.assertLess(time.monotonic() - slow, 1.0)
        self.assertEqual([p.name for p in flows if env.search(p.read_text())], ["sdd-release.yml"])
        self.assertEqual(len(env.findall(self.rel)), 1)
        self.assertIn('tags: ["sdd-v*"]', self.rel)
        self.assertIn("permissions: {}\nconcurrency:", self.rel)   # nothing by default; each job names its own
        self.assertEqual(self.rel.count("environment: release"), 1); self.assertIn("    environment: release", self.sign)
        self.assertEqual(self.rel.count("secrets.SDD_RELEASE_SIGNING_KEY"), 1); self.assertIn("secrets.SDD_RELEASE_SIGNING_KEY", self.sign)
        self.assertNotIn("secrets.", self.build + self.verify)

    def test_the_job_holding_the_key_runs_no_repository_code(self):
        sign = self.sign
        self.assertIn("permissions: {}", sign)
        for no in ("actions/checkout", "python3", "sdd/tools", "npm", "npx", "node "): self.assertNotIn(no, sign)
        self.assertEqual(sorted(set(re.findall(r"uses: (\S+)", sign))), ["actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333",
                         "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9"])
        self.assertIn("/usr/bin/ssh-keygen -Y sign -n sdd-release -f", sign); self.assertIn("needs.archive.outputs.sha256", sign)
        self.assertLess(sign.index('rm -f "$a.sig"'), sign.index("ssh-keygen -Y sign"))   # a .sig from the artifact is never kept
        self.assertIn('"$a" </dev/null', sign)
        self.assertIn("umask 077", sign); self.assertLess(sign.index("trap '/usr/bin/rm -f \"$key\"' EXIT"), sign.index('> "$key"'))
        self.assertLess(sign.index("/usr/bin/grep -Eqx"), sign.index('a="$RUNNER_TEMP'))   # the version is checked before any path

    CLI = '"$RUNNER_TEMP/vercel-cli/node_modules/.bin/vercel" build --yes'

    def test_the_build_is_from_a_full_clone_of_a_commit_of_impl_first_wave(self):
        b, n = self.build, self.names
        self.assertIn("fetch-depth: 0", n); self.assertNotIn("git fetch", n)
        for job in (n, b, self.archive): self.assertIn("persist-credentials: false", job)
        # the full ref, so a tag named origin/<branch> cannot shadow the branch; the branch is the repository's default
        # branch, and the tagged commit's sdd.toml lists it (DEC-453)
        # pr493-review-lows L-1: the commit is on the branch's first-parent line, so a commit merged in from another branch is refused
        self.assertIn('git rev-list --first-parent "refs/remotes/origin/$DEFAULT_BRANCH" | grep -Fx -- "$GITHUB_SHA" >/dev/null', n)
        self.assertIn("DEFAULT_BRANCH: ${{ github.event.repository.default_branch }}", n)
        self.assertIn('git show "$GITHUB_SHA:sdd/sdd.toml" | python3 -I -c', n)
        self.assertNotIn("sdd/tools/sdd_config.py", n)
        a = self.archive
        self.assertIn("python3 -I -B sdd/tools/sdd_release.py build --version", a); self.assertIn("--app-build app/.vercel/output", a)
        self.assertIn("fetch-depth: 0", a); self.assertIn("persist-credentials: false", a)
        # the CLI comes from its lock file, and no command downloads another one (vercel-cli-lockfile)
        self.assertIn('npm ci --prefix "$RUNNER_TEMP/vercel-cli" --ignore-scripts', b); self.assertIn(self.CLI, b)
        for absent in ("npx", "vercel@"): self.assertNotIn(absent, b, absent)
        self.assertIn('"installCommand":""', b)   # vercel's own install rewrites package-lock.json; the build needs a clean checkout
        self.assertNotIn("sdd_release.py", b)   # the job that runs the application's source makes no part of the archive
        # the notes start at the previous sdd-v* tag, or at the Gate 1 subject that authorized SDD-DIST-01 (DEC-180)
        self.assertIn("tags=$(git tag -l 'sdd-v*' --merged \"$GITHUB_SHA^\" --sort=-v:refname)\n", n)   # its own assignment: a failure fails
        self.assertNotIn("|| echo ef1722a7", n); self.assertIn("ef1722a7d2c1215abf018820ae602317807ddab4", n); self.assertNotIn("head -n", n)
        self.assertIn('flag=; if [ -n "$CANDIDATE" ]; then flag="--candidate $CANDIDATE"; fi', a)
        # candidate-numbering-lows: the job names the archive as sdd_release.py main writes it
        self.assertIn('file="sdd-$VERSION.tar.gz"; if [ -n "$CANDIDATE" ]; then file="sdd-$VERSION-candidate.$CANDIDATE.tar.gz"; fi', a)
        self.assertIn('sha256sum "$RUNNER_TEMP/release/$file"', a); self.assertIn("file: ${{ steps.archive.outputs.file }}", a)

    def test_the_vercel_cli_and_all_its_packages_are_locked(self):   # vercel-cli-lockfile (DEC-549 Q8)
        """sdd/tools/vercel-cli holds the lock file of the version that the installer's preflight pins. Each package has its
        SHA-512 and comes from the public npm registry, so a change of the version alone fails here."""
        root = Path(__file__).resolve().parents[2]; cli = root / "sdd/tools/vercel-cli"
        want = re.search(r'name: "vercel",[^}]*version: "([0-9.]+)"', (root / "app/installer/preflight.mjs").read_text(encoding="utf-8")).group(1)
        lock = json.loads((cli / "package-lock.json").read_text(encoding="utf-8")); packages = dict(lock["packages"])
        self.assertEqual(json.loads((cli / "package.json").read_text(encoding="utf-8"))["dependencies"], {"vercel": want})
        self.assertEqual(lock["lockfileVersion"], 3); self.assertEqual(packages.pop("")["dependencies"], {"vercel": want})
        self.assertEqual(packages["node_modules/vercel"]["version"], want); self.assertGreater(len(packages), 100)
        for name, p in packages.items():
            self.assertRegex(p.get("integrity", ""), r"^sha512-[A-Za-z0-9+/]{86}==$", name)
            self.assertTrue(p.get("resolved", "").startswith("https://registry.npmjs.org/"), name)
        # vercel-cli-newer: the overrides replace each version that has a critical or high advisory, in every folder of the lock file
        number = lambda v: tuple(int(n) for n in v.split("-")[0].split("."))
        overrides = json.loads((cli / "package.json").read_text(encoding="utf-8"))["overrides"]
        self.assertEqual(overrides.pop("@vercel/sandbox"), {"undici": "^7.30.5"})   # it needs undici 7, so it does not get the 6 of the others
        self.assertGreaterEqual(number(packages["node_modules/@vercel/sandbox/node_modules/undici"]["version"]), (7, 30, 5))
        self.assertEqual(set(overrides), {"js-yaml", "minimatch@10", "path-to-regexp@6", "path-to-regexp@8", "smol-toml", "tar", "undici", "zod"})
        for key, least in overrides.items():
            name, _, major = key.partition("@")
            found = [(path, p["version"]) for path, p in packages.items() if path.rsplit("node_modules/", 1)[-1] == name
                     and (not major or p["version"].startswith(major + "."))]
            self.assertTrue(found, key)   # an override that changes no package is not needed
            for path, version in found: self.assertGreaterEqual(number(version), number(least.lstrip("^")), path)
        # the operator guide and the fake CLI of the installer tests name the same version, at each place
        guide = (root / "docs/guide/operator.md").read_text(encoding="utf-8")
        named = re.findall(r"vercel@([0-9.]+[0-9])|Vercel CLI at exactly version ([0-9.]+[0-9])|requires exactly version ([0-9.]+[0-9])", guide)
        self.assertGreaterEqual(len(named), 5); self.assertEqual({"".join(n) for n in named}, {want})
        self.assertIn(f'vercelVersion = "{want}"', (root / "app/tests/installer/_world.ts").read_text(encoding="utf-8"))

    def test_the_archive_job_runs_no_application_code_before_the_catalog(self):   # review round 2 of the catalog, M-2
        """vercel build runs the application's source, an ordinary change. It runs in build, which passes only a tar of
        .vercel/output and .next to archive. archive installs the locked packages, checks that typescript resolves to the
        installed package, checks the inputs that build kept before any application code ran, unpacks the tar with
        unpack-app and runs sdd_release.py with python3 -I -B."""
        n, b, a = self.names, self.build, self.archive
        for absent in ("vercel@", "vercel build", "npx", "npm run", "next build"): self.assertNotIn(absent, a, absent)
        self.assertIn('tar -cf "$RUNNER_TEMP/app-build.tar" --exclude=.next/cache .vercel/output .next', b)
        self.assertLess(b.index(self.CLI), b.index("app-build.tar"))
        # the inputs are kept, with their SHA-256 as a step output, before setup-node and before any application code
        # names runs no application code, and it gives every value that archive uses (review of f49a6da75, M-1)
        for absent in ("setup-node", "npm", "npx", "node ", "vercel"): self.assertNotIn(absent, n, absent)
        self.assertNotIn("outputs:", b); self.assertNotIn("needs.build.", self.rel)
        self.assertLess(n.index("release_names.py check"), n.index("id: inputs"))
        for out in ("version", "candidate", "notes_from", "inputs_sha256"): self.assertIn(f"      {out}: ${{{{ steps.", n)
        self.assertIn("INPUTS: ${{ needs.names.outputs.inputs_sha256 }}", a)
        for key in ("VERSION", "CANDIDATE", "NOTES_FROM", "AT"): self.assertIn(f"{key}: ${{{{ needs.names.outputs.", a)
        # ver01-review-lows N-1: one clock, read once in names, for the name check and the build
        self.assertEqual(self.rel.count("date -u"), 1); self.assertIn("      at: ${{ steps.tag.outputs.at }}", n)
        self.assertIn('--message "$RUNNER_TEMP/tag-message.txt" --at "$AT"', n); self.assertIn('--at "$AT"', a)
        # build checks that vercel build left the checkout clean (review of f49a6da75, M-2)
        self.assertLess(b.index(self.CLI), b.index("git status --porcelain --untracked-files=all"))
        self.assertLess(b.index("git ls-files --others --ignored --exclude-standard"), b.index("app-build.tar"))
        # build runs application code: no token and contents: read only (review round 2 of f49a6da75, L-a)
        self.assertIn("    permissions:\n      contents: read\n    steps:", b)
        for absent in ("github.token", "secrets.", "environment:", "actions: ", "GH_TOKEN"): self.assertNotIn(absent, b, absent)
        self.assertIn('if [ -n "$envs" ]; then echo "::error::the checkout holds ignored .env files: $envs"; exit 1; fi', b)
        # archive: no token, no secret, contents: read only, and .vercel/ excluded before the clean-checkout check (L-4)
        self.assertIn("    permissions:\n      contents: read\n    outputs:", a)
        for absent in ("github.token", "secrets.", "environment:", "actions: ", "GH_TOKEN"): self.assertNotIn(absent, a, absent)
        self.assertLess(a.index("echo '.vercel/' >> \"$(git rev-parse --git-path info/exclude)\""), a.index("sdd_release.py unpack-app"))
        order = ["npm ci --no-audit --no-fund", 'require.resolve("typescript")', "name: sdd-release-inputs", "name: sdd-app-build",
                 'if [ "$got" != "$INPUTS" ]', "sdd_release.py unpack-app", "sdd_release.py build"]
        self.assertEqual([a.index(x) for x in order], sorted(a.index(x) for x in order))
        self.assertIn('case "$got" in "$want"*) ;;', a); self.assertIn('want="$PWD/node_modules/typescript/"', a)
        self.assertEqual(a.count("python3 "), a.count("python3 -I -B "))
        self.assertIn('--published "$RUNNER_TEMP/inputs/published.txt" --tag-message "$RUNNER_TEMP/inputs/tag-message.txt"', a)
        self.assertIn("sha256: ${{ steps.archive.outputs.sha256 }}", a)
        for job in (self.sign, self.verify):
            self.assertIn("WANT: ${{ needs.archive.outputs.sha256 }}", job); self.assertNotIn("needs.build.outputs.sha256", job)

    def test_the_notes_start_at_the_newest_release_tag_never_a_candidate_or_stray_tag(self):
        b = self.names
        script = b[b.index("tags=$(git tag -l"):b.index('          echo "notes_from=$from"')]
        repo = Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, repo)
        temp = Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, temp)
        g = lambda *a: subprocess.run(["git", "-C", str(repo), *a], check=True, capture_output=True, text=True).stdout.strip()
        g("init", "-q"); g("-c", "user.name=t", "-c", "user.email=t@example.org", "commit", "-q", "--allow-empty", "-m", "a")
        def run(published, cwd):
            (temp / "published.txt").write_text("".join(f"{t}\n" for t in published))
            env = {**os.environ, "GITHUB_SHA": g("rev-parse", "HEAD"), "RUNNER_TEMP": str(temp)}
            return subprocess.run(["bash", "-euo", "pipefail", "-c", script + 'echo "$from"'], cwd=cwd, env=env, capture_output=True, text=True)
        def start(*tags, published=None):
            for t in tags: g("tag", "-f", t)
            g("-c", "user.name=t", "-c", "user.email=t@example.org", "commit", "-q", "--allow-empty", "-m", "b")
            r = run(tags if published is None else published, repo)
            self.assertEqual(r.returncode, 0, r.stderr); return r.stdout.strip()
        self.assertEqual(start(), "ef1722a7d2c1215abf018820ae602317807ddab4")   # no release yet
        self.assertEqual(start("sdd-v1.0.0-candidate.1", "sdd-v1.0.0-candidate", "sdd-v1.0.0-rc1", "sdd-v1.0"), "ef1722a7d2c1215abf018820ae602317807ddab4")
        self.assertEqual(start("sdd-v1.0.0"), "sdd-v1.0.0")
        self.assertEqual(start("sdd-v1.0.10", "sdd-v1.0.9", "sdd-v1.1.0-candidate.2", published=("sdd-v1.0.0", "sdd-v1.0.10", "sdd-v1.0.9")), "sdd-v1.0.10")
        # candidate-numbering-lows, ver01-review-lows L-3: a stray or refused tag with a higher number (no successful run)
        # never starts the notes; the newest published release does
        self.assertEqual(start("sdd-v1.0.99", published=("sdd-v1.0.0", "sdd-v1.0.10", "sdd-v1.0.9")), "sdd-v1.0.10")
        # a failed tag listing fails the step (its own assignment): never the Gate 1 subject fallback
        r = run(("sdd-v1.0.10",), temp)   # not a git repository: git tag -l exits 128
        self.assertNotEqual(r.returncode, 0); self.assertNotIn("ef1722a7d2c1215abf018820ae602317807ddab4", r.stdout)

    def test_the_verify_job_reads_the_signer_line_as_the_installer_does(self):   # pr493-review-lows N-1
        v = self.verify
        script = v[v.index("n=$(/usr/bin/grep -c -v"):v.index('allowed="$RUNNER_TEMP/allowed_signers"')] + 'printf "%s|" "$keys"\n'
        d = Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, d); (d / "app/installer").mkdir(parents=True)
        def keys(text):
            (d / "app/installer/signer.pub").write_text(text)
            r = subprocess.run(["bash", "-euo", "pipefail", "-c", script], cwd=d, capture_output=True, text=True)
            return r.stdout if r.returncode == 0 else None
        self.assertEqual(keys("# the pinned signer\n  ssh-ed25519 AAAA key  \n"), "ssh-ed25519 AAAA key|")
        self.assertEqual(keys("   # an indented comment\n\n\tssh-ed25519 AAAA key\t\n"), "ssh-ed25519 AAAA key|")
        for text in ("# only comments\n", "ssh-ed25519 A one\nssh-ed25519 B two\n", ""):
            with self.subTest(text=text): self.assertIsNone(keys(text))

    def test_the_tag_names_a_release_or_a_numbered_candidate(self):
        # DEC-247: sdd-vX.Y.Z or sdd-vX.Y.Z-candidate.N (N 1 to 999999, no leading zero); the step's own parsing, run
        b = self.names
        script = b[b.index('v="${GITHUB_REF_NAME#sdd-v}"'):b.index("# no fetch")]
        def parse(tag):
            r = subprocess.run(["bash", "-euo", "pipefail", "-c", script + 'echo "$v|$candidate"'], env={**os.environ, "GITHUB_REF_NAME": tag},
                               capture_output=True, text=True)
            return r.stdout.strip() if r.returncode == 0 else None
        for tag, want in (("sdd-v1.0.0", "1.0.0|"), ("sdd-v1.0.0-candidate.1", "1.0.0|1"), ("sdd-v1.0.0-candidate.12", "1.0.0|12"),
                          ("sdd-v10.20.30-candidate.999999", "10.20.30|999999")):
            with self.subTest(tag=tag):
                self.assertEqual(parse(tag), want)
                n = want.split("|")[1]   # every number the tag step takes is one the builder takes (the state rule, DEC-248)
                if n: self.assertTrue(sdd_release.candidate_number_ok(int(n)))
        for tag in ("sdd-v1.0.0-candidate", "sdd-v1.0.0-candidate.0", "sdd-v1.0.0-candidate.01", "sdd-v1.0.0-rc1", "sdd-v1.0.0-candidate.1000000",
                    "sdd-v1.0.0-candidate.1-candidate.2", "sdd-v1.0.0-candidate.", "sdd-v1.0.0-candidate.1a", "sdd-v01.0.0", "sdd-v1.0"):
            with self.subTest(tag=tag): self.assertIsNone(parse(tag))

    def test_the_name_is_checked_against_published_releases_before_anything_is_built(self):   # T-VER01-01
        b = self.names
        self.assertIn("      actions: read", b)
        self.assertIn('actions/workflows/sdd-release.yml/runs?event=push&status=success"', b)   # published = a run that succeeded
        self.assertIn("--jq '.workflow_runs[].head_branch' > \"$RUNNER_TEMP/published.txt\"", b)
        check = ('python3 sdd/tools/release_names.py check --module sdd --name "${GITHUB_REF_NAME#sdd-v}" --published "$RUNNER_TEMP/published.txt"'
                 ' --message "$RUNNER_TEMP/tag-message.txt"')
        self.assertIn(check, b)
        self.assertIn("\n    needs: names\n", self.build)   # nothing is built before names passes
        self.assertIn('--published "$RUNNER_TEMP/inputs/published.txt"', self.archive[self.archive.index("sdd_release.py build"):])
        self.assertIn("GH_TOKEN: ${{ github.token }}", b); self.assertNotIn("github.token", self.sign)
        step = b[b.rindex("      - name:", 0, b.index(check)):b.index(check)]   # L-9: the step running the tagged commit's code has no token
        self.assertNotIn("GH_TOKEN", step)   # its env holds the clock of the run (AT) only, no token or secret
        self.assertNotIn("github.token", step); self.assertNotIn("secrets.", step)
        if "env:" in step: self.assertEqual(re.findall(r"^ {10}([A-Z_]+):", step, re.M), ["AT"])

    def test_the_tag_message_is_read_from_the_annotated_tag_and_passed_to_the_notes(self):   # T-VER01-03
        b = self.names
        script = b[b.index('ref=$(gh api'):b.index("gh api --paginate")]
        bindir = Path(tempfile.mkdtemp()); self.addCleanup(shutil.rmtree, bindir)
        (bindir / "gh").write_text('#!/bin/bash\ncase "$2" in\n  */git/ref/tags/*) echo "$REF" ;;\n'
                                    '  */git/tags/*) if [ "$4" = .message ]; then printf "Operator action: none.\\n"; else echo "$TARGET"; fi ;;\nesac\n')
        (bindir / "gh").chmod(0o755)
        def run(ref, target):
            env = {**os.environ, "PATH": f"{bindir}:{os.environ['PATH']}", "REF": ref, "TARGET": target, "GITHUB_SHA": "c" * 40,
                   "GITHUB_REPOSITORY": "o/r", "GITHUB_REF_NAME": "sdd-v2027.1.1", "RUNNER_TEMP": str(bindir)}
            r = subprocess.run(["bash", "-euo", "pipefail", "-c", script], env=env, capture_output=True, text=True)
            return r.returncode, r.stdout + r.stderr
        rc, out = run("tag " + "a" * 40, "commit " + "c" * 40)
        self.assertEqual(rc, 0, out); self.assertEqual((bindir / "tag-message.txt").read_text(), "Operator action: none.\n")
        rc, out = run("commit " + "c" * 40, ""); self.assertEqual(rc, 1); self.assertIn("is not an annotated tag", out)
        rc, out = run("tag " + "a" * 40, "commit " + "d" * 40); self.assertEqual(rc, 1); self.assertIn("not commit", out)
        self.assertNotIn("npm ci", b)
        self.assertIn('--tag-message "$RUNNER_TEMP/inputs/tag-message.txt"', self.archive[self.archive.index("sdd_release.py build"):])

    def test_verify_checks_the_pinned_signer_and_publishes_nothing(self):
        v = self.verify
        self.assertIn("      contents: read", v); self.assertNotIn("packages: write", self.rel); self.assertNotIn("contents: write", self.rel)
        self.assertIn("persist-credentials: false", v); self.assertIn("sparse-checkout: app/installer/signer.pub", v); self.assertIn("sparse-checkout-cone-mode: false", v)
        self.assertNotRegex(v, r"(?m)^\s+(/usr/bin/)?python3 "); self.assertNotIn("sdd/tools", v)
        self.assertIn("/usr/bin/ssh-keygen -Y verify -f \"$allowed\" -I sdd-release -n sdd-release", v)
        self.assertIn("needs.archive.outputs.sha256", v)
        self.assertLess(v.index("ssh-keygen -Y verify"), v.index("retention-days: 90"))

    def test_the_installer_pins_the_release_key_of_dec_242(self):
        keys = [l for l in (self.ROOT / "app/installer/signer.pub").read_text().splitlines() if l.strip() and not l.startswith("#")]
        self.assertEqual(len(keys), 1)
        fp = "SHA256:" + base64.b64encode(hashlib.sha256(base64.b64decode(keys[0].split()[1])).digest()).decode().rstrip("=")
        self.assertEqual(fp, "SHA256:g98AYDWw4HItwqLcwa2Q9p7mh6SGznH7eQ6uF6CxOac")
        self.assertIn(fp, (self.ROOT / "sdd/plan/ops/environment.md").read_text())   # the read-back of PRG-1776

class UnpackApp(unittest.TestCase):   # review round 2 of the catalog, M-2: the archive job unpacks what vercel build made
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp()); self.project = self.tmp / "app"; self.project.mkdir()
        (self.project / "src.ts").write_text("x")

    def tearDown(self): shutil.rmtree(self.tmp)

    def tar(self, entries):
        """entries: (name, kind, data): kind 'f' file, 'd' folder, 'l' symlink (data = target), 'h' hard link, 'c' device."""
        p = self.tmp / f"app-{len(list(self.tmp.iterdir()))}.tar"
        with tarfile.open(p, "w") as t:
            for name, kind, data in entries:
                i = tarfile.TarInfo(name); i.mtime = 2_000_000_000
                if kind == "f": i.size = len(data); i.mode = 0o4755; t.addfile(i, io.BytesIO(data)); continue   # setuid: stripped
                i.mode = 0o755; i.type = {"d": tarfile.DIRTYPE, "l": tarfile.SYMTYPE, "h": tarfile.LNKTYPE, "c": tarfile.CHRTYPE}[kind]
                if kind in "lh": i.linkname = data
                t.addfile(i)
        return p

    GOOD = [(".vercel", "d", None), (".vercel/output", "d", None), (".vercel/output/config.json", "f", b'{"version": 3}'),
            (".vercel/output/functions/a.func", "d", None), (".vercel/output/functions/a.func/index.js", "f", b"x"),
            (".vercel/output/functions/b.func", "l", "a.func"), (".next", "d", None), (".next/server/page.js", "f", b"y"),
            (".next/link", "l", "../node_modules/x"), (".vercel/output/static/p.js", "h", ".next/server/page.js")]

    def test_a_build_is_unpacked_with_its_links_modes_and_times(self):
        self.assertEqual(sdd_release.unpack_app(self.tar(self.GOOD), self.project), len(self.GOOD))
        out = self.project / ".vercel/output"
        self.assertEqual((out / "config.json").read_bytes(), b'{"version": 3}')
        self.assertEqual(os.readlink(out / "functions/b.func"), "a.func")
        self.assertTrue(os.access(out / "functions/a.func/index.js", os.X_OK))
        self.assertEqual(int((out / "config.json").stat().st_mtime), 2_000_000_000)   # the stale-build check reads the times
        self.assertEqual((self.project / ".next/server/page.js").read_bytes(), b"y")
        self.assertEqual((out / "static/p.js").stat().st_ino, (self.project / ".next/server/page.js").stat().st_ino)   # LINKED_FROM
        # the high mode bits go, and a ./ name is the same name (review of f49a6da75, L-4)
        p = self.tmp / "app3"
        sdd_release.unpack_app(self.tar([("./.next", "d", None), ("./.next/s", "f", b"z")]), p)
        sdd_release.unpack_app(self.tar([(".next/s", "f", b"z")]), self.tmp / "app4")
        self.assertEqual((p / ".next/s").read_bytes(), b"z")
        mode = (p / ".next/s").stat().st_mode
        self.assertTrue(mode & 0o100); self.assertFalse(mode & 0o4000)
        self.assertEqual(sdd_release.main(["unpack-app", "--tar", str(self.tar(self.GOOD)), "--project", str(self.tmp / "app2")]), 0)   # the command
        self.assertTrue((self.tmp / "app2/.vercel/output/config.json").is_file())

    def test_a_member_that_writes_outside_its_place_is_refused_and_nothing_is_written(self):
        for entries, why in (
                ([("src.ts", "f", b"evil")], "not a path under"),                                # a project file
                ([("../sdd/tools/kit.py", "f", b"evil")], "not a path under"),
                ([("/etc/x", "f", b"evil")], "not a path under"),
                ([(".vercel/output/../../node_modules/typescript/x.js", "f", b"evil")], "not a path under"),
                ([("node_modules/typescript/lib/typescript.js", "f", b"evil")], "not a path under"),
                ([(".vercel/project.json", "f", b"{}")], "not a path under"),
                ([(".vercel", "f", b"x")], "not a folder"),
                ([(".next/a", "f", b"1"), (".next/a", "f", b"2")], "twice"),
                ([(".next/l", "l", "../../sdd/tools")], "outside the project"),
                ([(".next/l", "l", "/usr/lib")], "outside the project"),
                ([(".next/l", "l", "../node_modules"), (".next/l/typescript/lib/typescript.js", "f", b"evil")], "under the symbolic link"),
                ([(".next/h", "h", "src.ts")], "not a file before it"),                        # a project file
                ([(".next/h", "h", "../node_modules/typescript/lib/typescript.js")], "not a file before it"),
                ([(".next/d", "d", None), (".next/h", "h", ".next/d")], "not a file before it"),
                ([(".next/h", "h", ".next/f"), (".next/f", "f", b"x")], "not a file before it"),   # review of f49a6da75, L-2
                # review of f49a6da75, L-1: a target that leaves the project only through another link of the tar
                ([(".next/a/b/c/up", "l", "../../../.."), (".next/esc", "l", "a/b/c/up/../..")], "outside the project"),
                ([(".next/x", "l", "y"), (".next/y", "l", "x")], "in a loop of links"),
                ([(".next/x", "l", "x")], "in a loop of links"),
                ([("./.next/f", "f", b"x"), ("./.next/f", "f", b"y")], "twice"),                   # the ./ form is the same name
                ([(".next/c", "c", None)], "not a folder, a file or a link")):
            with self.subTest(why=why, first=entries[0][0]):
                with self.assertRaisesRegex(ReleaseError, why): sdd_release.unpack_app(self.tar(entries), self.project)
                self.assertEqual(sorted(p.name for p in self.project.iterdir()), ["src.ts"])
                self.assertEqual((self.project / "src.ts").read_text(), "x")

    def test_it_unpacks_only_into_a_new_checkout(self):
        for top in (".vercel", ".next"):
            with self.subTest(top):
                (self.project / top).symlink_to(self.tmp)   # a tracked link would send the members to another folder
                with self.assertRaisesRegex(ReleaseError, "exists already"): sdd_release.unpack_app(self.tar(self.GOOD), self.project)
                (self.project / top).unlink()
        bad = self.tmp / "bad.tar"; bad.write_bytes(b"not a tar")
        with self.assertRaisesRegex(ReleaseError, "not a tar"): sdd_release.unpack_app(bad, self.project)


class GeneratedCatalog(unittest.TestCase):   # review round 2 of the catalog, M-2: a catalog run that does not stop is refused
    def test_a_run_that_does_not_stop_is_refused(self):
        with mock.patch.object(sdd_release.subprocess, "run", side_effect=subprocess.TimeoutExpired(["node"], 1)) as run:
            with self.assertRaisesRegex(ReleaseError, r"did not stop in \d+ seconds"):
                sdd_release.generated_catalog()
        self.assertEqual(run.call_args.kwargs["timeout"], sdd_release.CATALOG_TIMEOUT)


if __name__ == "__main__":
    unittest.main()
