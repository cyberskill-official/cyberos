#!/usr/bin/env python3
"""Build and verify a release of SDD as a self-hosted package (T-DIST01-03; ADR-009 Decision 1; AC-DIST-05, AC-DIST-06).
CyberOS only: an installation never runs this.

  python3 sdd/tools/sdd_release.py build --version X.Y.Z --app-build DIR --notes-from REV --published FILE --tag-message FILE
                                          [--candidate N] [--at ISO] [--out DIR]
      write DIR/sdd-X.Y.Z.tar.gz, or DIR/sdd-X.Y.Z-candidate.N.tar.gz for a candidate, from HEAD (default DIR:
      .sdd-release) and print its SHA-256. X.Y.Z is YEAR.MONTH.BUILD
      (spec §22): before anything else, release_names.name_problems checks it, with the candidate suffix, against the
      published sdd-v* releases FILE lists (one tag name per line, as release_names.py says) and this build's clock in
      UTC, and refuses it with every problem named (T-VER01-01); the tag's annotated message (--tag-message) must begin
      with the operator-action line, which becomes the release notes' first line (T-VER01-03). It runs only in a clean
      checkout of HEAD. Everything from the repository comes from git at HEAD; the tool itself generates the privilege
      catalog (app/scripts/privilege-catalog-json.mjs, from the checkout, which is HEAD) and the release notes
      (release_notes.build over REV..HEAD with the ledger at HEAD, its tested set included: the kit version kit.json
      carries and the shells' release it was tested with, T-MOD01-07). The one input built outside it, the application
      output (DIR, the Vercel build output, built by the workflow's build job from the same commit), is refused when any file in it is
      older than HEAD's commit (a stale build output; review M1 of 141c5907).
  python3 sdd/tools/sdd_release.py unpack-app --tar T --project DIR
      unpack T, the application build that the workflow's build job packed (.vercel/output and .next of DIR), into DIR.
      The job that runs vercel build also runs the application's source, which is an ordinary change. So the archive job
      gets only this file from it, and no member of it may change anything else in DIR (unpack_app).
  python3 sdd/tools/sdd_release.py verify --archive A --signature S --signer PUB
      verify S (an SSH signature, namespace sdd-release) over A against the public key line PUB, then every member of A
      against the allow-list and against release.json (name, SHA-256 and size; none missing, none extra), and the manifest's
      format and version. The installer (T-DIST01-04) verifies the same way.

The archive (ADR-009 Decision 1):
  app/...                  the prebuilt application output, the Vercel Build Output API's tree only (config.json, static/,
                           functions/, and its optional flags.json; vercel build's records of the build are left out):
                           built output, never
                           source (U-08 A). A symlink inside it (vercel build links the routes that share a function to
                           one .func) is stored once as a symlink member, listed in release.json with its target
  app-files/...            the project files the prebuilt functions name in their .vc-config.json filePathMap (vercel
                           build lists a function's traced files, its node_modules and .next/server files, by their path
                           in the project, not inside the output, so the output alone does not deploy); each stored once,
                           the set equal to the functions' filePathMap paths (T-DIST01-09 first run, PRG-1402)
  migrations/NNNN_*.sql    every file of app/supabase/migrations, in order
  schema.snapshot.sql      app/supabase/schema.snapshot.sql
  privilege-catalog.json   generated from app/supabase/privilege-catalog.ts (ADR-008 point 5)
  kit.json                 the pinned kit release (name and version; the channel is the installer's pinned configuration)
  installer/...            app/installer (T-DIST01-04)
  cli/...                  app/cli, the CLI that a person gets from the operator (ADR-017 point 5; T-CH01-06)
  guide/operator.md        docs/guide/operator.md (T-DIST01-08)
  release-notes.md         generated from the records (T-QUAL01-05), naming the kit version and the shells' release (T-MOD01-07)
  licence-notice.md        docs/releases/licence-notice.md, or until Stephen's terms are recorded (T-DIST01-11) a
                           placeholder that grants nothing
  release.json             every other file with its SHA-256 and size, the version, the schema version, the commit
The build refuses:
  - A path outside the allow-list.
  - Anything from sdd/records/, an approved-subject file, an .env file, a .git or .vercel directory, at each place and in
    each case.
  - A special file, symlink or hard link in the application output.
  - A CyberSkill value from the deny-list in any file, also UTF-16, escaped, gzip-compressed or base64-encoded. The
    payload of a Supabase key is included.
  - A Supabase service-role key.
  - A known private mail or postal address in any file, and any other mail address in one of our own files
    (address_refusal).
  - A file of the checkout that only a local exclude rule hides (clean_checkout).
  - A missing installer, CLI or operator guide, unless --candidate N is given. N is the number of the release candidate of the
    version (DEC-247), and release.json then says candidate true and candidate_number N. A candidate is only for
    CyberSkill's own installations and test installations (DEC-245).
Signing
is the workflow's step, by the kit's procedure: ssh-keygen -Y sign -n sdd-release with a key held in a protected
environment. Standard library only.
The value checks do not find:
  - A value that is encoded two times, or a value in UTF-32 or quoted-printable.
  - A mail address on a domain with letters outside ASCII.
  - A postal address with a tag or a named reference such as &nbsp; between its words, or with a space in its house number.
  - An unknown mail address in a short run of text (less than 16 characters) in a binary file.
"""
import argparse, base64, gzip, hashlib, io, json, os, posixpath, re, subprocess, sys, tarfile, unicodedata, zlib
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import kit
from kit_release import tracked
import release_notes
import release_names
import sdd_config

NAMESPACE = "sdd-release"
FORMAT = "cyberos/sdd-release/v1"
MIGRATIONS = "app/supabase/migrations"
INSTALLER = "app/installer"
CLI = "app/cli"          # the CLI package, published with the release (ADR-017 point 5; plan row DIST-06)
GUIDE = "docs/guide/operator.md"
LICENCE = "docs/releases/licence-notice.md"
PLACEHOLDER = (
    "# Licence notice\n\n"
    "This is a placeholder. It grants no licence: no right to use, copy, modify or distribute this release is given by\n"
    "it. The publisher's terms are not yet recorded (T-DIST01-11, licence-terms-u11). Until they are, this release is for\n"
    "the publisher's own and test installations only.\n")
MAX_MEMBER = 512 * 1024 * 1024        # bytes per decompressed member, and per archive below: a signed bomb still stops
MAX_ARCHIVE = 2 * 1024 * 1024 * 1024

TRACED = "app-files"   # the functions' traced project files (filePathMap), written beside .vercel/output at deploy
# Every archive path matches one of these (AC-DIST-06: the archive's list equals the allow-list). app/ is the Vercel
# Build Output API's tree (review M2): its own top-level names only, so a source directory passed by mistake is refused.
NAME = r"[A-Za-z0-9_@()\[\]+,=~-][A-Za-z0-9_@()\[\]+.,=~-]*"
# the Build Output tree as `vercel build` writes it: dotfiles such as functions/*.func/.vc-config.json and .next/server,
# .well-known, spaces and percent signs (PR #367 re-review H1); the forbidden names below still apply inside it
OUTPUT = r"[^/\x00-\x1f\x7f]+"
ALLOW = [re.compile(p) for p in (
    rf"app/(config|flags)\.json", rf"app/(static|functions)(/{OUTPUT})+", rf"{TRACED}(/{OUTPUT})+",
    r"migrations/\d{4}_[a-z0-9_]+\.sql",
    rf"installer(/{NAME})+", rf"cli(/{NAME})+",
    r"schema\.snapshot\.sql", r"privilege-catalog\.json", r"kit\.json", r"guide/operator\.md",
    r"release-notes\.md", r"licence-notice\.md", r"release\.json")]
# Refused wherever they appear in a path, in any case (ADR-009 Decision 1, review L1): the records, the approved subject,
# secrets, history and a deployment's own project link. The constitution has two paths: docs/constitution.md now, and
# sdd/constitution.md before revision v0.42 (DEC-564).
APPROVED = ("docs/constitution.md", "sdd/constitution.md", "sdd/specs/", "sdd/plan/", "sdd/tasks/")
# CyberSkill values no release may carry (ADR-009 Decision 1 "its domain, its Supabase project references, its addresses";
# REQ-DIST-08): the source check's list (app/tests/no_cyberskill_values.test.ts), which test_sdd_release.py keeps in step
# (review H1). The bare name also catches its GitHub and registry names and its people's paths (re-review M1); only the
# documents a reader receives about the release may name the publisher (NAMED below): there the specific values still apply.
# Matched case-insensitively.
DENY = (b"cyberskill", b"cyberskill.world", b"ykjpbrmkqikzgddcccir", b"prkbpllelbuiuqntyelk", b"aizqfuyuyghzzwgyiffm", b"fyqovubdjxlukxogjwoj",
        b"cyberos-preview.vercel.app")


NAMED = ("licence-notice.md", "release-notes.md", "guide/operator.md")
# The private addresses that no release may carry (DEC-540 Q3, pr367-review-lows), in every file, NAMED ones included. The
# repository is public, so each is held only as a salted SHA-256 (deny_digest). `deny-hash` prints the entry for an address.
# The hash does not keep an address secret: a program that tries many street names or mail names can find it in a short
# time. Put only an address that is already public on these lists. Never add a home address.
DENY_SALT = b"sdd-release deny v1\0"
# Each entry is (WORDS, digest): the house number and the street name, as WORDS words (deny_words). The comparison starts at
# a word with a digit. A Vietnamese street-type word (STREET_TYPES) directly after the house number is left out, and the
# words after the street name are not compared. So one entry finds the English and the Vietnamese form.
DENY_POSTAL_SHA256 = (
    (4, "50873972021ed17db39215de18e8bbccd8a9c3479abaae49711b503540fe900e"),   # the office
)
STREET_TYPES = ("duong", "d", "pho")
# The known mail addresses of CyberSkill that DENY does not find by their domain, each as the digest of the address in lower case.
DENY_MAIL_SHA256 = ("0afe22b165ab977107e5f070a42257a73bdc52e6cdbeea17bfccb3fc3e19b5a1",)
# In our own files, an unknown mail address is refused too, because it can be a private one that no list has. Two cases are
# accepted: an address on a reserved example domain (RFC 2606, RFC 6761), and a sample address of a bundled library
# (MAIL_SAMPLES). In a file of a third-party package (third_party) only the known addresses are refused. DEC-540 Q3 says that
# the author addresses of open-source libraries must not stop a release. A refusal names the domain only, never the whole
# address, because the build log is public.
MAIL = re.compile(r"[A-Za-z0-9._%+-]{1,64}@((?:[A-Za-z0-9-]{1,63}\.)+[A-Za-z]{2,63})(?![A-Za-z0-9])")
MAIL_EXAMPLE_DOMAINS = ("example.com", "example.org", "example.net")
MAIL_EXAMPLE_SUFFIXES = (".example", ".test", ".invalid", ".localhost")
# The sample addresses that a bundled library prints in its own documentation comments, each allowed only in a document
# that also names the source path of that library (a source map lists it). One exact address each, never a domain: a new
# address in a later build fails the check until it is added here with its library.
MAIL_SAMPLES = {
    "example@email.com": "@supabase/auth-js/",   # GoTrueClient and GoTrueAdminApi comments
    "email@email.com": "@supabase/auth-js/",
    "user@email.com": "@supabase/auth-js/",
    "new@email.com": "@supabase/auth-js/",
}
# In a binary file, random bytes can look like an unknown mail address. So the check reads only its runs of printable text.
PRINTABLE = re.compile(rb"[\t\n\r\x20-\x7e]{16,}")


def third_party(name):
    """True for a file of a third-party package: a path under a node_modules directory of the traced files or of a function.
    A folder with that name at another place, and our own packages (@cyberskill/), are not third-party."""
    return (name.startswith(("app-files/", "app/functions/")) and "node_modules" in name.split("/")
            and "/node_modules/@cyberskill/" not in name)


def known_mail(address):
    """True when `address` is on the list of known mail addresses, also with a mark such as the _ of Markdown before it."""
    return any(deny_digest("mail", a) in DENY_MAIL_SHA256 for a in {address, address.lstrip("._%+-")})


def mail_refusal(text):
    """The domain of the first unknown mail address in `text` that one of our own files may not carry, or None."""
    for m in MAIL.finditer(text):
        address, domain = m.group(0).lower(), m.group(1).lower()
        if domain.endswith(MAIL_EXAMPLE_SUFFIXES): continue
        if any(domain == d or domain.endswith("." + d) for d in MAIL_EXAMPLE_DOMAINS): continue
        if address in MAIL_SAMPLES and MAIL_SAMPLES[address] in text: continue
        return domain
    return None


def deny_words(text):
    """The words of `text` as the postal deny list compares them: no accents (d for the Vietnamese d with stroke), lower case."""
    text = unicodedata.normalize("NFKD", text.replace("\u0111", "d").replace("\u0110", "D"))
    return re.findall(r"[a-z0-9]+", "".join(c for c in text if not unicodedata.combining(c)).lower())


def postal_words(words):
    """The words from a house number on, with the street-type word after the number left out."""
    return words[:1] + words[2:] if words[1:2] and words[1] in STREET_TYPES else words


def deny_digest(kind, text):
    """The deny-list digest of an address: of the words of a postal address (kind `postal`), or of a mail address in lower
    case (kind `mail`)."""
    value = " ".join(postal_words(deny_words(text))) if kind == "postal" else text.strip().lower()
    return hashlib.sha256(DENY_SALT + kind.encode() + b"\0" + value.encode()).hexdigest()


def address_refusal(data, own=True):
    """The refusal, with its code, of the first address in the text `data` that a release may not carry, or None: a known
    mail or postal address, and in one of our own files (`own`) an unknown mail address too. Never the whole address."""
    text = data.decode("utf-8", "ignore")
    known = next((m.group(1).lower() for m in MAIL.finditer(text) if known_mail(m.group(0))), None)
    if known: return f"[sdd-release:mail_address] a known private mail address at {known} (hashed deny list)"
    if own:
        try: data.decode("utf-8")
        except UnicodeDecodeError: runs = b"\0".join(PRINTABLE.findall(data)).decode("ascii")
        else: runs = text
        domain = mail_refusal(runs)
        if domain: return f"[sdd-release:mail_address] a mail address at {domain} (use an address on a reserved example domain, such as example.org)"
    words, sizes, want = deny_words(text) if DENY_POSTAL_SHA256 else [], {n for n, _ in DENY_POSTAL_SHA256}, {h for _, h in DENY_POSTAL_SHA256}
    for i, w in enumerate(words):
        if any(c.isdigit() for c in w):
            at = postal_words(words[i:i + max(sizes) + 1])
            for n in sizes:
                if n <= len(at) and hashlib.sha256(DENY_SALT + b"postal\0" + " ".join(at[:n]).encode()).hexdigest() in want:
                    return "[sdd-release:postal_address] a known CyberSkill postal address (hashed deny list)"
    return None


# Provider keys no release may carry (T-KEYS01-07; REQ-KEY-08, ADR-010 point 6), apart from DENY, which stays in step with the source
# check: a key-encryption key's configuration name with a value set (an empty one, as in app/.env.example, is allowed), an Anthropic
# API key's shape, and the seeded key pattern of the scan test (app/tests/keys_scan.test.ts). Matched in every form DENY is.
KEY_PATTERNS = (
    (re.compile(rb"PROVIDER_KEY_ENCRYPTION_KEY_(?:V[0-9]+|CURRENT)[\t ]*[=:][\t ]*[\"']?[A-Za-z0-9+/]{4,}"), "a provider key-encryption key value"),
    (re.compile(rb"sk-ant-(?:api|admin)[0-9]{2}-[A-Za-z0-9_-]{20,}"), "an Anthropic API key"),
    (re.compile(rb"sk-ant-scan-[A-Za-z0-9]{8,}"), "the scan test's seeded provider key"),
)
# The one allowed name (plan §13, DEC-239): the design system's package, in lower case exactly as written, where the
# character after it is "/", a quote (an escaped quote included) or the end of the text. Each scan removes that name alone
# and applies the deny-list to the rest, its subpath included; DENY stays unchanged.
ALLOWED_NAME = re.compile(rb"@cyberskill/design(?=[/\"']|\\\"|\Z)")


class ReleaseError(Exception):
    pass


def path_refusal(path):
    """Why `path` may not be in a release, or None."""
    parts = path.split("/")
    low = path.lower(); lparts = low.split("/")
    if any(x in ("", ".", "..") for x in parts): return "is not a plain relative path"
    if ".git" in lparts: return "is repository history (.git)"
    if any(x.startswith(".env") for x in lparts): return "is an .env file"
    if ".vercel" in lparts: return "is a deployment's project link (.vercel)"
    if "/sdd/records/" in "/" + low + "/": return "is from sdd/records/"
    if BUILD_RECORDS.fullmatch(path): return "is a record of the build, not part of the application"
    if any(("/" + a) in ("/" + low) for a in APPROVED): return "is an approved-subject file"
    if not any(p.fullmatch(path) for p in ALLOW): return "is outside the release allow-list"
    return None


# the escapes a value can hide behind: \\u{...}, \\uXXXX, \\xXX, %XX, and an HTML numeric character reference in hex
# (&#x2e;) or in decimal (&#46;), with or without its ";" (pr367-review-lows), and the named references of the two
# characters that a mail address needs (&commat; and &period;). An escaped control character (\n, \r, \t, \b, \f, \v) is
# read as a space. In the text of a script it can come directly before an address.
_ESC = re.compile(rb"\\u\{0*([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})|\\x([0-9a-fA-F]{2})|%([0-9a-fA-F]{2})|&#[xX]0*([0-9a-fA-F]{1,6});?|&#0*([0-9]{1,7});?|&(commat|period);|\\([bfnrtv])")


def _unescape(m):
    g = m.groups()
    if g[7] is not None: return b" "
    if g[6] is not None: return b"@" if g[6] == b"commat" else b"."
    cp = int(g[5], 10) if g[5] is not None else int(next(x for x in g[:5] if x is not None), 16)
    return chr(cp).encode("utf-8", "ignore") if cp <= 0x10FFFF and not 0xD800 <= cp <= 0xDFFF else b""
_B64 = re.compile(rb"[A-Za-z0-9+/_-]{16,}={0,2}")


def _b64_needles(value):
    """The parts of `value`'s base64 forms that stay the same whatever comes before it (three alignments, both alphabets)."""
    out = set()
    for pad in range(3):
        enc = base64.b64encode(b"\0" * pad + value)
        core = enc[(pad * 4 + 2) // 3 + 1:-3] if len(enc) > 8 else enc   # drop the characters the prefix or suffix touch
        if len(core) >= 8:
            out.add(core); out.add(core.replace(b"+", b"-").replace(b"/", b"_"))
    return out


_NEEDLES = {v: _b64_needles(v) | _b64_needles(v.upper()) | _b64_needles(v.capitalize()) for v in DENY}


def _texts(data, depth=0):
    """The forms of `data` the deny-list is matched in: the bytes, unescaped, as UTF-16, and decompressed when gzip."""
    yield data
    yield _ESC.sub(_unescape, data)
    for enc in ("utf-16-le", "utf-16-be"):
        if data.count(b"\0") * 4 >= len(data) > 0:
            yield data.decode(enc, "ignore").encode("utf-8", "ignore")
    if depth == 0 and data[:2] == b"\x1f\x8b":
        rest, inner = data, b""
        try:   # every gzip member, within the size bound
            while rest[:2] == b"\x1f\x8b" and len(inner) < MAX_MEMBER:
                d = zlib.decompressobj(16 + zlib.MAX_WBITS); inner += d.decompress(rest, MAX_MEMBER - len(inner)); rest = d.unused_data
        except zlib.error:
            pass
        if inner: yield from _texts(inner, 1)


def value_refusal(data, name=""):
    """The deny-listed value that `data` carries in any of its forms, or a Supabase service-role key, or the refusal of an
    address with its code (address_refusal), or None. In a document that names the publisher (NAMED) the bare name is
    allowed and every other value is still refused."""
    deny = tuple(v for v in DENY if not (name in NAMED and v == b"cyberskill"))
    own = not third_party(name)
    for t in _texts(data):
        t = ALLOWED_NAME.sub(b"", t)
        low = t.lower()
        v = next((v.decode() for v in deny if v in low), None)
        if v: return v
        k = next((why for rx, why in KEY_PATTERNS if rx.search(t)), None)
        if k: return k
        for v, needles in _NEEDLES.items():
            if v not in deny: continue
            if any(n in t for n in needles): return f"{v.decode()} (base64)"
        for tok in _B64.findall(t):   # a JWT's payload, or any base64 run: decode and look again
            try: raw = base64.urlsafe_b64decode(tok.replace(b"+", b"-").replace(b"/", b"_") + b"=" * (-len(tok) % 4))
            except (ValueError, base64.binascii.Error): continue
            rl = raw.lower()
            if b'"role":"service_role"' in rl.replace(b" ", b""): return "a Supabase service-role key"
            v = next((v.decode() for v in deny if v in rl), None)
            if v: return f"{v} (base64)"
            k = next((why for rx, why in KEY_PATTERNS if rx.search(raw)), None)
            if k: return f"{k} (base64)"
            try: raw.decode("utf-8")   # bytes that are not UTF-8 are no text, so the address check does not read them
            except UnicodeDecodeError: continue
            h = address_refusal(raw, own)
            if h: return f"{h} (base64)"
        h = address_refusal(t, own)
        if h: return h
    return None


def check(files, links=None):
    """Raise ReleaseError on the first file or link a release may not hold (path, then content, then link target)."""
    links = links or {}
    seen = {}
    for name in sorted([*files, *links]):
        why = path_refusal(name)
        if why: raise ReleaseError(f"{name} {why}")
        if name.lower() in seen: raise ReleaseError(f"{name} and {seen[name.lower()]} differ only in case")
        seen[name.lower()] = name
    for name in sorted(files):
        v = value_refusal(files[name][0], name)
        if v and v.startswith("[sdd-release:"):   # an address (address_refusal): the code first, then the file
            code, what = v.split(" ", 1)
            raise ReleaseError(f"{code} {name} carries {what}")
        if v: raise ReleaseError(f"{name} carries the CyberSkill value {v!r} (deny-list)")
    for name, target in sorted(links.items()):
        why = link_refusal(name, target, set(files) | set(links), links, set(files))
        if why: raise ReleaseError(f"{name} {why}")
    under = beneath_link([*files, *links], links)
    if under: raise ReleaseError(f"{under} lies beneath a symlink member")
    total = sum(len(d) for d, _ in files.values())
    big = next((n for n, (d, _) in files.items() if len(d) > MAX_MEMBER), None)
    if big or total > MAX_ARCHIVE: raise ReleaseError(f"{big or 'the release'} exceeds the size bound verify enforces")


def resolve_link(name, links, files):
    """Where the operating system lands following `name`, one component at a time through every link (a link used as a
    directory component included), as a path in the archive; ReleaseError when that leaves app/, cycles or ends at
    nothing the archive holds (PR #367 fourth review M1: a target checked as text alone could chain out)."""
    parts, done, hops = name.split("/"), [], 0
    while parts:
        part = parts.pop(0)
        if part in ("", "."): continue
        if part == "..":
            if len(done) <= 2: raise ReleaseError(f"{name}: a link resolves outside its top directory")   # never above app/<top>
            done.pop(); continue
        cur = "/".join(done + [part])
        if cur in links:
            hops += 1
            if hops > 40: raise ReleaseError(f"{name}: a link cycle")
            t = links[cur]
            if not t or t.startswith("/") or "\\" in t or "\0" in t: raise ReleaseError(f"{cur}: a link with an absolute or odd target")
            parts = t.split("/") + parts
            continue
        done.append(part)
    out = "/".join(done)
    if not out.startswith("app/"): raise ReleaseError(f"{name}: a link resolves outside app/")
    if name == out or name.startswith(out + "/"): raise ReleaseError(f"{name}: a link to itself or a directory above it (a loop)")
    if out not in files and not any(n.startswith(out + "/") for n in files):
        raise ReleaseError(f"{name}: a link to nothing in the release")
    return out


def link_refusal(name, target, names, links=None, files=None):
    """Why the symlink `name` -> `target` may not be in a release: only under app/static or app/functions, relative,
    resolving (as the OS does, through other links) to a file or directory the archive holds, in the same top directory,
    so a static link never publishes server code (fourth review L2)."""
    links = dict(links or {}); links.setdefault(name, target)
    files = set(files) if files is not None else set(names) - set(links)
    top = "/".join(name.split("/")[:2])
    if top not in ("app/static", "app/functions"): return "is a symlink outside app/static and app/functions"
    if not target or target.startswith("/") or "\\" in target or "\0" in target: return "is a symlink with an absolute or odd target"
    try: out = resolve_link(name, links, files)
    except ReleaseError as e: return f"is a symlink that does not resolve inside the release ({e})"
    if out != top and not out.startswith(top + "/"): return f"is a symlink out of {top}/"
    if out not in files and _dir_link_loop(name, links, files): return "is a symlink in a loop of directory links"
    return None


def _dir_link_loop(name, links, files):
    """True when the directory link `name` shows, at any depth through other links, a link that leads back to `name`: a
    walker following directory links would never end (PR #367 review 6450259306 L1: a loop through two links)."""
    def target_dir(l):
        try: o = resolve_link(l, links, files)
        except ReleaseError: return None   # refused on its own
        return None if o in files else o
    seen, todo = set(), [name]
    while todo:
        o = target_dir(todo.pop())
        if o is None: continue
        for m in links:
            if m.startswith(o + "/") and m not in seen:
                if m == name: return True
                seen.add(m); todo.append(m)
    return False


def beneath_link(names, links):
    """A member whose path runs through a link member (a file written through a link), or None."""
    return next((n for n in sorted(names) for i in range(1, n.count("/") + 1) if "/".join(n.split("/")[:i]) in links), None)


LINKED_FROM = ("app/.next", "app/public")   # where vercel build hard-links static/ files from (fs.link in writeStaticFile)


def _inode_names(dirs):
    """{(st_dev, st_ino): set of paths} for the regular files under `dirs` (missing ones skipped)."""
    out = {}
    for d in dirs:
        d = Path(d)
        if not d.is_dir(): continue
        for p in d.rglob("*"):
            if p.is_file() and not p.is_symlink():
                st = p.stat(); out.setdefault((st.st_dev, st.st_ino), set()).add(p.resolve())
    return out


def app_output(root, not_before=None, linked_from=None):
    """({app/<path>: (bytes, executable)}, {app/<path>: link target}) for the prebuilt application output at `root`. A
    symlink inside the tree is kept as a symlink (vercel build links the routes that share a function to one .func: a copy
    each would multiply the archive, review H of 141c5907); one that leaves the tree, a special file and a hard link to a
    file outside it are refused; config.json must be the Build Output API's version 3; with `not_before` (HEAD's commit
    time) a file older than it is refused as a stale build output."""
    root = Path(root).resolve()
    if not root.is_dir(): raise ReleaseError(f"--app-build {root} is not a directory")
    out, links, inodes = {}, {}, {}

    def walk(d, rel, depth):
        if depth > 64: raise ReleaseError(f"app build output {rel or '.'} nests too deep")
        for p in sorted(d.iterdir()):
            r = f"{rel}{p.name}"
            if p.is_symlink():
                target = p.resolve()
                if target != root and root not in target.parents:
                    raise ReleaseError(f"app build output {r} is a symlink out of the build output")
                links["app/" + r] = os.path.relpath(target, p.parent.resolve()).replace(os.sep, "/")
                continue
            target = p
            if target.is_dir(): walk(target, r + "/", depth + 1)
            elif target.is_file():
                st = target.stat()
                if not_before is not None and st.st_mtime < not_before:
                    raise ReleaseError(f"app build output {r} is older than the commit: a stale build output, not this commit's")
                inodes.setdefault((st.st_dev, st.st_ino), (st.st_nlink, set()))[1].add(target)
                out["app/" + r] = (target.read_bytes(), bool(st.st_mode & 0o111))
            else: raise ReleaseError(f"app build output {r} is not a regular file")
    walk(root.resolve(), "", 0)
    # a hard link is taken only when every name of that file is inside the build output: a link to a file elsewhere (a
    # records file, a key) would carry content under an innocent name (security review of 141c5907)
    # vercel build hard-links each static/ file to its source under .next/ or public/ (fourth review H1): those names count
    extra = _inode_names([ROOT / d for d in LINKED_FROM] if linked_from is None else linked_from) if any(n > len(s) for n, s in inodes.values()) else {}
    for key, (n_links, seen) in inodes.items():
        if n_links > len(seen | extra.get(key, set())):
            raise ReleaseError(f"app build output {sorted(seen)[0].relative_to(root)} is a hard link to a file outside the build output")
    try: version = json.loads(out["app/config.json"][0]).get("version")
    except (KeyError, ValueError, AttributeError): version = None
    if version != 3:
        raise ReleaseError(f"--app-build {root} is not a Vercel build output (config.json of version 3 at its top): built output only")
    return out, links


def traced_paths(items):
    """The project paths the prebuilt functions name in their filePathMap, from (name, bytes) of the output's
    app/functions/**/.vc-config.json; a path that is not a plain relative path a release may hold is refused."""
    out = set()
    for name, data in items:
        if not (name.startswith("app/functions/") and name.endswith("/.vc-config.json")): continue
        try: cfg = json.loads(data.decode("utf-8"))   # strict UTF-8 JSON, as the installer reads it (preflight.tracedPaths)
        except (ValueError, UnicodeDecodeError): cfg = None
        if not isinstance(cfg, dict): raise ReleaseError(f"{name} is not a JSON object")
        fmap = cfg.get("filePathMap")
        fmap = {} if fmap is None else fmap
        if not isinstance(fmap, dict): raise ReleaseError(f"{name}: filePathMap is not an object")
        for v in fmap.values():
            why = path_refusal(f"{TRACED}/{v}") if isinstance(v, str) and v else "is not a path"
            if why: raise ReleaseError(f"{name}: filePathMap names {v!r}, which {why}")
            out.add(v)
    return out


def drop_env_files(app):
    """Take the project's top-level .env files out of each function's filePathMap in `app` ({name: (bytes, executable)}),
    in place: the Vercel Next builder adds every top-level .env* file of the project to every function, but Next.js never
    reads .env.example, an installation's values come from its hosting settings, and a release carries no .env file
    (ADR-009 Decision 1). Only .env.example is taken out: any other .env file (one Next.js would read) stays and is
    refused. Returns the paths taken out."""
    gone = set()
    for name, (data, exe) in list(app.items()):
        if not (name.startswith("app/functions/") and name.endswith("/.vc-config.json")): continue
        try: cfg = json.loads(data)
        except ValueError: continue   # traced_paths refuses it
        fmap = cfg.get("filePathMap") if isinstance(cfg, dict) else None
        if not isinstance(fmap, dict): continue
        env = [k for k, v in fmap.items() if v == ".env.example"]
        if not env: continue
        gone.update(fmap[k] for k in env)
        for k in env: del fmap[k]
        app[name] = ((json.dumps(cfg, indent=2) + "\n").encode(), exe)
    return gone


# vercel build's own records of the build, which vercel deploy --prebuilt does not need (builds.json is optional to it):
# they name the build host's paths and command line (__private/trace more than a thousand times; dist01-09-build-host)
BUILD_RECORDS = re.compile(r"app/(builds\.json|diagnostics/.*|static/_next/__private/.*)")


def drop_build_records(app, links):
    """Remove BUILD_RECORDS members from `app` and `links` in place, after refusing a build that builds.json says failed:
    vercel build writes config.json even then, and vercel deploy --prebuilt refused it only by that file (review
    5726958278 M1)."""
    try: rec = json.loads(app["app/builds.json"][0]) if "app/builds.json" in app else {}
    except ValueError: raise ReleaseError("app/builds.json is not JSON: is this a finished vercel build?") from None
    # any "error" key, even empty, and a builds that is not a list are refused (review 5726966986 L7)
    builds = rec.get("builds") if isinstance(rec, dict) else None
    if not isinstance(rec, dict) or "error" in rec or not isinstance(builds, (list, type(None))) or \
            any(isinstance(b, dict) and "error" in b for b in builds or []):
        raise ReleaseError("app/builds.json records a failed vercel build: build again before a release")
    for m in (app, links):
        for name in [n for n in m if BUILD_RECORDS.fullmatch(n)]: del m[name]


def traced_files(app_build, items):
    """{app-files/<path>: (bytes, executable)} for the traced_paths of `items`, read from the build's project directory
    (the parent of <project>/.vercel/output); a path missing there, or resolving outside it, is refused."""
    paths = traced_paths(items)
    if not paths: return {}
    out_dir = Path(app_build).resolve()
    if out_dir.parent.name != ".vercel":
        raise ReleaseError(f"--app-build {out_dir}: its functions name project files (filePathMap), so it must be the "
                           "<project>/.vercel/output that vercel build wrote, next to that project")
    project = out_dir.parent.parent
    files = {}
    for v in sorted(paths):
        p = (project / v).resolve()
        if project not in p.parents: raise ReleaseError(f"filePathMap names {v}, which resolves outside the project {project}")
        if not p.is_file(): raise ReleaseError(f"filePathMap names {v}, which is not a file in the project {project}")
        # a link would carry another file's content under an innocent name, as in build_output (review 5726211128)
        if p != project / v or p.stat().st_nlink > 1:
            raise ReleaseError(f"filePathMap names {v}, which is a symlink or hard link: traced files are taken only as plain files")
        files[f"{TRACED}/{v}"] = (p.read_bytes(), bool(p.stat().st_mode & 0o111))
    return files


def traced_mismatch(files):
    """Why the archive's app-files/ differ from the paths its functions name (missing ones first), or None."""
    need = traced_paths(files.items())
    have = {n[len(TRACED) + 1:] for n in files if n.startswith(TRACED + "/")}
    if need == have: return None
    return f"the functions' traced files and {TRACED}/ differ: missing {sorted(need - have)[:3]}, extra {sorted(have - need)[:3]}"


def catalog_json(data):
    """The privilege catalog as canonical JSON bytes, after a shape check (a list of grantee, kind, object, privilege)."""
    try: entries = json.loads(data)
    except ValueError as e: raise ReleaseError(f"the privilege catalog is not JSON: {e}") from None
    if not isinstance(entries, list) or not entries or any(
            not isinstance(e, dict) or not all(isinstance(e.get(k), str) and e.get(k) for k in ("grantee", "kind", "object", "privilege"))
            for e in entries):
        raise ReleaseError("the privilege catalog is not a list of entries (grantee, kind, object, privilege)")
    return (json.dumps(entries, indent=2, sort_keys=True, ensure_ascii=False) + "\n").encode()


def git(*args):
    r = sdd_config.run_git(ROOT, *args)
    if r.returncode: raise ReleaseError(f"git {' '.join(args)}: {sdd_config.git_text(r.stderr, 'replace').strip() or 'failed'}")
    return sdd_config.git_text(r.stdout, "replace")   # "replace": a refusal prints the names


def clean_checkout():
    """The full id of HEAD, refusing a checkout that is not exactly that commit (the caller's inputs read the working tree):
    a tracked change, an untracked file outside .gitignore, a file marked assume-unchanged or skip-worktree, or an ignored
    .env file, which the application build would read (re-review M2)."""
    changed = git("status", "--porcelain", "--untracked-files=all")
    if changed.strip():
        raise ReleaseError("the checkout has changes or untracked files; a release is built from a clean checkout of the commit it names:\n" + changed[:500])
    hidden = [l[2:] for l in sdd_config.git_lines(git("ls-files", "-v")) if l[:1].islower() or l[:1] == "S"]
    if hidden: raise ReleaseError(f"files are marked assume-unchanged or skip-worktree: {', '.join(hidden[:5])}")
    envs = [l for l in sdd_config.git_lines(git("ls-files", "--others", "--ignored", "--exclude-standard"))
            if "node_modules" not in l.split("/") and any(x.lower().startswith(".env") for x in l.split("/"))]
    if envs: raise ReleaseError(f"the checkout holds ignored .env files the build would read: {', '.join(envs[:5])}")
    # a file that only a local rule ignores (.git/info/exclude or core.excludesFile, which no commit holds) is not shown
    # by the status above, and the build can read it. Only the unpacked application build (app/.vercel/, which the
    # archive job excludes this way and app_output checks on its own) may be ignored by a local rule alone (pr367-review-lows)
    ignored = lambda rule: set(sdd_config.git_lines(git("ls-files", "--others", "--ignored", "--directory", rule)))
    local = sorted(p for p in ignored("--exclude-standard") - ignored("--exclude-per-directory=.gitignore")
                   if p.rstrip("/") != "app/.vercel" and not p.startswith("app/.vercel/"))
    if local: raise ReleaseError(f"[sdd-release:locally_ignored] the checkout holds files that only a local exclude rule (.git/info/exclude or core.excludesFile) hides: {', '.join(local[:5])}")
    return git("rev-parse", "--verify", "HEAD^{commit}").strip()


CATALOG_TIMEOUT = 120   # seconds; the catalog is data, so a run that does not stop is refused (review round 2 of the catalog, M-2)


def generated_catalog():
    """PRIVILEGE_CATALOG as JSON, generated from the checkout's app/supabase/privilege-catalog.ts (HEAD, by clean_checkout)."""
    try: r = subprocess.run(["node", "scripts/privilege-catalog-json.mjs"], cwd=ROOT / "app", capture_output=True, timeout=CATALOG_TIMEOUT)
    except OSError as e: raise ReleaseError(f"privilege-catalog-json needs node: {e}") from None
    except subprocess.TimeoutExpired: raise ReleaseError(f"privilege-catalog-json did not stop in {CATALOG_TIMEOUT} seconds") from None
    if r.returncode: raise ReleaseError(f"privilege-catalog-json: {r.stderr.decode(errors='replace').strip() or 'failed'}")
    return r.stdout


def operator_line(path):
    """The operator-action line of the tag's message in `path` (release_names.operator_line), refused before anything is built."""
    try: return release_names.operator_line(Path(path).read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, ValueError) as e: raise ReleaseError(f"--tag-message: {e}") from None


def generated_notes(start, head, operator):
    """The release notes for start..head, the ledger read at head (never the working tree), the operator-action line first,
    with the tested set read at head: the kit version kit.json is made from and the shells' release (T-MOD01-07)."""
    try: text, _ = release_notes.build(start, head, head, f"{start}..{head[:8]}", operator, tested=True)
    except SystemExit as e: raise ReleaseError(f"release notes: {e}") from None
    return text.encode("utf-8")


def tracked_at(paths, rev):
    try: return tracked(paths, rev)
    except subprocess.CalledProcessError as e: raise ReleaseError(f"git cannot read {rev}: {e.stderr.decode(errors='replace').strip()}") from None
    except SystemExit as e: raise ReleaseError(str(e)) from None


def candidate_number_ok(n):
    """N of sdd-vX.Y.Z-candidate.N: an int from 1 to 999999 (the workflow's tag pattern; the installer's too)."""
    return type(n) is int and 1 <= n <= 999999


def now():
    """The build's clock (the tests replace it)."""
    return datetime.now(timezone.utc)


def name_refusal(version, candidate, published, at=None):
    """Refuse a release name that is not the next sdd build (release_names.name_problems), before anything is built."""
    name = version + (f"-candidate.{candidate}" if candidate is not False else "")
    try: tags = release_names.read_lines(published)
    except (OSError, UnicodeDecodeError) as e: raise ReleaseError(f"--published {published}: {e}") from None
    try: built_at = release_names.parse_at(at) if at else now()
    except ValueError as e: raise ReleaseError(str(e)) from None
    problems = release_names.name_problems("sdd", name, tags, built_at)
    if problems: raise ReleaseError("; ".join(problems))


def release_name(manifest):
    """X.Y.Z for a release, X.Y.Z-candidate.N for candidate N: the version as its tag names it."""
    return manifest["version"] + (f"-candidate.{manifest['candidate_number']}" if manifest.get("candidate") else "")


def members(version, rev, app_build, catalog, notes, candidate=False, not_before=None):
    """({archive path: (bytes, executable)}, {archive path: link target}) for a release, release.json included, after
    every check. `catalog` and `notes` are the generated bytes."""
    if not kit.VERSION_RE.fullmatch(version): raise ReleaseError(f"{version!r} is not X.Y.Z")
    if candidate is not False and not candidate_number_ok(candidate):
        raise ReleaseError(f"[sdd-release:bad_candidate] candidate {candidate!r} is not a candidate number (1 to 999999, DEC-247)")
    src = tracked_at([MIGRATIONS, "app/supabase/schema.snapshot.sql", release_notes.KIT_VERSION, GUIDE, LICENCE, INSTALLER, CLI], rev)
    files = {}
    in_dir = sorted(n for n in src if n.startswith(MIGRATIONS + "/"))
    odd = [n for n in in_dir if not re.fullmatch(re.escape(MIGRATIONS) + r"/\d{4}_[a-z0-9_]+\.sql", n)]
    if odd: raise ReleaseError(f"{MIGRATIONS} holds files that are not a top-level NNNN_name.sql migration: {', '.join(odd[:5])}")
    if not in_dir: raise ReleaseError(f"{MIGRATIONS} holds no migrations at {rev}")
    numbers = [n.rsplit("/", 1)[1][:4] for n in in_dir]
    if len(set(numbers)) != len(numbers): raise ReleaseError(f"{MIGRATIONS} holds two migrations with one number")
    for n in in_dir: files["migrations/" + n.rsplit("/", 1)[1]] = (src[n][0], False)
    if "app/supabase/schema.snapshot.sql" not in src: raise ReleaseError(f"app/supabase/schema.snapshot.sql is not committed at {rev}")
    files["schema.snapshot.sql"] = (src["app/supabase/schema.snapshot.sql"][0], False)
    installer = {n: v for n, v in src.items() if n.startswith(INSTALLER + "/")}
    cli = {n: v for n, v in src.items() if n.startswith(CLI + "/")}
    missing = ([INSTALLER] if not installer else []) + ([CLI] if not cli else []) + ([GUIDE] if GUIDE not in src else [])
    if missing and not candidate:
        raise ReleaseError(f"not committed at {rev}: {', '.join(missing)}; only a release candidate (--candidate N) may lack them")
    for n, v in installer.items(): files["installer/" + n[len(INSTALLER) + 1:]] = v
    for n, v in cli.items(): files["cli/" + n[len(CLI) + 1:]] = v
    if GUIDE in src: files["guide/operator.md"] = (src[GUIDE][0], False)
    files["licence-notice.md"] = (src[LICENCE][0], False) if LICENCE in src else (PLACEHOLDER.encode(), False)
    kit_version = src.get(release_notes.KIT_VERSION, (b"", False))[0].decode().strip()
    if not kit.VERSION_RE.fullmatch(kit_version): raise ReleaseError(f"{release_notes.KIT_VERSION} at {rev} is not X.Y.Z")
    files["kit.json"] = (json.dumps({"name": "sdd-kit", "version": kit_version}, indent=2, sort_keys=True).encode() + b"\n", False)
    files["privilege-catalog.json"] = (catalog_json(catalog), False)
    files["release-notes.md"] = (notes, False)
    app, links = app_output(app_build, not_before)
    drop_build_records(app, links)
    drop_env_files(app)
    # the output names the directory it was built in: a release (not a candidate) is built on CI, never on a person's
    # machine, so it carries the runner's path rather than someone's home directory (dist01-09-build-host)
    if not candidate and os.environ.get("GITHUB_ACTIONS") != "true":
        raise ReleaseError("[sdd-release:not_on_ci] a release that is not a candidate is built on CI (GITHUB_ACTIONS=true), not on a person's machine")
    files.update(app)
    files.update(traced_files(app_build, ((n, d) for n, (d, _) in app.items())))
    check(files, links)   # before the manifest, so a refused file never gets a digest
    manifest = {"format": FORMAT, "version": version, "schema_version": in_dir[-1].rsplit("/", 1)[1][:4],
                "commit": git("rev-parse", "--verify", f"{rev}^{{commit}}").strip(), "candidate": bool(candidate),
                **({"candidate_number": candidate} if candidate else {}),
                "licence": "notice" if LICENCE in src else "placeholder",
                "files": [{"path": n, "sha256": hashlib.sha256(d).hexdigest(), "size": len(d)} for n, (d, _) in sorted(files.items())],
                "links": [{"path": n, "target": t} for n, t in sorted(links.items())]}
    files["release.json"] = (json.dumps(manifest, indent=2, sort_keys=True).encode() + b"\n", False)
    check({"release.json": files["release.json"]})
    return files, links


def archive_bytes(files, links):
    """A reproducible gzip tar of the files and symlinks, sorted by name: fixed times and owners, no gzip timestamp
    (the kit's writer, kit_release.build_archive_from, extended with symlink members)."""
    raw = io.BytesIO()
    with tarfile.open(fileobj=raw, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for name in sorted([*files, *links]):
            ti = tarfile.TarInfo(name)
            ti.mtime, ti.uid, ti.gid, ti.uname, ti.gname = 0, 0, 0, "", ""
            if name in links:
                ti.type, ti.linkname, ti.mode = tarfile.SYMTYPE, links[name], 0o777
                tar.addfile(ti)
            else:
                data, exe = files[name]
                ti.size, ti.mode = len(data), 0o755 if exe else 0o644
                tar.addfile(ti, io.BytesIO(data))
    out = io.BytesIO()
    with gzip.GzipFile(fileobj=out, mode="wb", filename="", mtime=0, compresslevel=9) as gz: gz.write(raw.getvalue())
    return out.getvalue()


def verify(archive, signature, signer):
    """Raise ReleaseError unless `signature` is the signer's SSH signature (namespace sdd-release) over `archive`, every
    member is an allowed path listed once in release.json with its SHA-256 and size, nothing listed is missing, and the
    manifest is this format with a version. Returns the manifest."""
    try: kit.verify_sshsig(archive, signature, signer, NAMESPACE)
    except kit.KitError as e: raise ReleaseError(f"signature: {e}") from None
    files, links = read_archive(archive)
    if "release.json" not in files: raise ReleaseError("the archive has no release.json")
    try: manifest = json.loads(files.pop("release.json"))
    except ValueError: raise ReleaseError("release.json is not JSON") from None
    if not isinstance(manifest, dict) or manifest.get("format") != FORMAT or not kit.VERSION_RE.fullmatch(str(manifest.get("version", ""))):
        raise ReleaseError(f"release.json is not a {FORMAT} manifest with a version")
    # a candidate names its number, a release names none (DEC-247)
    if manifest.get("candidate") is True:
        if "candidate_number" not in manifest: raise ReleaseError("[sdd-release:no_candidate_number] release.json marks a candidate without its candidate_number")
        if not candidate_number_ok(manifest["candidate_number"]):
            raise ReleaseError(f"[sdd-release:bad_candidate_number] release.json writes candidate_number as {json.dumps(manifest['candidate_number'])}; write it as an integer from 1 to 999999")
    elif manifest.get("candidate") is not False or "candidate_number" in manifest:
        raise ReleaseError("[sdd-release:not_release_or_candidate] release.json is neither a release nor a numbered candidate")
    entries = manifest.get("files")
    if not isinstance(entries, list) or any(not isinstance(f, dict) or not isinstance(f.get("path"), str) for f in entries):
        raise ReleaseError("release.json lists no files")
    listed = {}
    for f in entries:
        if f["path"] in listed or f["path"] == "release.json": raise ReleaseError(f"release.json lists {f['path']} wrongly (twice, or itself)")
        listed[f["path"]] = f
    if set(listed) != set(files): raise ReleaseError(f"release.json and the archive differ: {sorted(set(listed) ^ set(files))[:5]}")
    for n, d in files.items():
        if hashlib.sha256(d).hexdigest() != listed[n].get("sha256") or len(d) != listed[n].get("size"):
            raise ReleaseError(f"{n} does not match its SHA-256 and size in release.json")
    want = manifest.get("links", [])
    if not isinstance(want, list) or any(not isinstance(l, dict) for l in want) or \
            {l.get("path"): l.get("target") for l in want} != links or len(want) != len(links):
        raise ReleaseError("release.json and the archive's symlinks differ")
    for n, t in links.items():
        why = link_refusal(n, t, set(files) | set(links), links, set(files) | {"release.json"})
        if why: raise ReleaseError(f"{n} {why}")
    under = beneath_link([*files, *links], links)
    if under: raise ReleaseError(f"{under} lies beneath a symlink member")
    why = traced_mismatch(files)
    if why: raise ReleaseError(why)
    return manifest


def read_archive(archive):
    """{member name: bytes}, refusing a member that is not a regular file, a name outside the allow-list or listed twice,
    and more than the size bounds (review M4, L5)."""
    out, links, lower, total = {}, {}, set(), 0
    try:
        with tarfile.open(fileobj=gzip.GzipFile(fileobj=io.BytesIO(archive)), mode="r|") as tar:
            for m in tar:
                if not (m.isfile() or m.issym()): raise ReleaseError(f"{m.name}: not a regular file or symlink")
                why = path_refusal(m.name)
                if why: raise ReleaseError(f"{m.name} {why}")
                if m.name.lower() in lower: raise ReleaseError(f"{m.name}: listed twice (in any case)")
                lower.add(m.name.lower())
                if m.issym(): links[m.name] = m.linkname; continue
                if m.size > MAX_MEMBER or total + m.size > MAX_ARCHIVE: raise ReleaseError(f"{m.name}: the archive exceeds its size bound")
                total += m.size
                out[m.name] = tar.extractfile(m).read()
    except (OSError, EOFError, tarfile.TarError, zlib.error) as e: raise ReleaseError(f"the archive is not a gzip tar: {e}") from None
    return out, links


APP_TOPS = (".vercel/output", ".next")   # the parts of the project that `vercel build` writes and that the release reads


def unpack_app(tar_path, project):
    """Unpack the application build `tar_path` into the project folder `project` (review round 2 of the catalog, M-2).
    The tar comes from a job that ran the application's source, so each member is checked before anything is written:
    - its name is a plain relative path under one of APP_TOPS, with no `..`, no absolute path and no name twice;
    - it is a folder, a regular file, a symbolic link or a hard link. A hard link names a regular file that comes before
      it in the tar (vercel build hard-links static files to .next: LINKED_FROM). A special file is refused;
    - a symbolic link has a relative target. Resolved through the links of the tar, it stays inside the project;
    - no member lies under a symbolic link of the tar, so no member writes through a link;
    - .vercel and .next do not exist in the project yet, not even as a link.
    Returns the number of members."""
    project = Path(project)
    if not hasattr(tarfile, "tar_filter"):   # the extraction filters: Python 3.12, 3.11.4 or 3.10.12 and later
        raise ReleaseError("unpack-app needs the tarfile extraction filters: Python 3.12, or 3.11.4 or 3.10.12 and later")
    for top in (".vercel", ".next"):   # also not as a link: a tracked link would send the members to another folder
        if os.path.lexists(project / top):
            raise ReleaseError(f"{project / top} exists already: the application build is unpacked only into a new checkout")
    try:
        with tarfile.open(tar_path, "r:*") as tar:
            members = tar.getmembers()
            names, links, files = set(), {}, set()
            for m in members:
                name = m.name[2:] if m.name.startswith("./") else m.name
                parts = name.split("/")
                if (not name or name.startswith("/") or "\\" in name or any(p in ("", ".", "..") for p in parts)
                        or not (name == ".vercel" or any(name == t or name.startswith(t + "/") for t in APP_TOPS))):
                    raise ReleaseError(f"the application build holds {m.name!r}, which is not a path under {' or '.join(APP_TOPS)}")
                if name == ".vercel" and not m.isdir(): raise ReleaseError("the application build holds .vercel, which is not a folder")
                if name in names: raise ReleaseError(f"the application build holds {name} twice")
                names.add(name)
                if m.issym():
                    if m.linkname.startswith("/"): raise ReleaseError(f"the application build links {name} to {m.linkname}, outside the project")
                    links[name] = m.linkname
                elif m.islnk():
                    target = m.linkname[2:] if m.linkname.startswith("./") else m.linkname
                    if target not in files:
                        raise ReleaseError(f"the application build hard-links {name} to {m.linkname}, which is not a file before it in the tar")
                    m.linkname = target
                elif m.isreg(): files.add(name)
                elif not m.isdir(): raise ReleaseError(f"the application build holds {name}, which is not a folder, a file or a link")
                m.name = name

            def outside(path):
                """Why `path`, resolved through the links of the tar, does not stay inside the project, or None when it
                stays inside (review of f49a6da75, L-1)."""
                todo, out = path.split("/"), []
                for _ in range(1000):
                    if not todo: return None
                    p = todo.pop(0)
                    if p in ("", "."): continue
                    if p == "..":
                        if not out: return "outside the project"
                        out.pop(); continue
                    out.append(p)
                    if "/".join(out) in links: todo = links["/".join(out)].split("/") + todo; out.pop()
                return "in a loop of links"
            for name, target in links.items():
                why = outside(name)
                if why: raise ReleaseError(f"the application build links {name} to {target}, {why}")
            for name in names:
                parts = name.split("/")
                for i in range(1, len(parts)):
                    if "/".join(parts[:i]) in links: raise ReleaseError(f"the application build holds {name}, under the symbolic link {'/'.join(parts[:i])}")
            tar.extractall(project, members, filter="tar")
    except (OSError, EOFError, tarfile.TarError, zlib.error) as e: raise ReleaseError(f"the application build is not a tar: {e}") from None
    return len(members)


def candidate_number(text):
    """--candidate N: a number written as the tag writes it, 1 to 999999 with no leading zero, so "01" is refused and
    never names candidate 1 (pr500-review-lows)."""
    if not re.fullmatch(r"[1-9][0-9]{0,5}", text): raise argparse.ArgumentTypeError(f"{text!r} is not a candidate number (1 to 999999, no leading zero)")
    return int(text)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build or verify an SDD self-hosted release.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("build")
    for k in ("--version", "--app-build", "--notes-from", "--published", "--tag-message"): b.add_argument(k, required=True)
    b.add_argument("--candidate", type=candidate_number, default=False, metavar="N"); b.add_argument("--out", default=".sdd-release")
    b.add_argument("--at", help="the build's clock, ISO 8601 with an offset, as the workflow read it once for the name check too (default: now)")
    u = sub.add_parser("unpack-app")
    for k in ("--tar", "--project"): u.add_argument(k, required=True)
    v = sub.add_parser("verify")
    for k in ("--archive", "--signature", "--signer"): v.add_argument(k, required=True)
    h = sub.add_parser("deny-hash", help="print the deny-list entry of an address that is already public (never a home address)")
    one = h.add_mutually_exclusive_group(required=True); one.add_argument("--postal"); one.add_argument("--mail")
    a = ap.parse_args(argv)
    if a.cmd == "deny-hash" and a.mail is not None:
        if not MAIL.fullmatch(a.mail.strip()):
            print("sdd_release: [sdd-release:mail_form] this is not one mail address", file=sys.stderr); return 1
        print(f'"{deny_digest("mail", a.mail)}",   # add to DENY_MAIL_SHA256')
        return 0
    if a.cmd == "deny-hash":
        words = postal_words(deny_words(a.postal))
        if not words or not any(c.isdigit() for c in words[0]):
            print("sdd_release: [sdd-release:postal_form] a postal address starts with its house number (a word with a digit)", file=sys.stderr); return 1
        print(f'({len(words)}, "{deny_digest("postal", a.postal)}"),   # add to DENY_POSTAL_SHA256')
        return 0
    try:
        if a.cmd == "build":
            name_refusal(a.version, a.candidate, a.published, a.at)
            operator = operator_line(a.tag_message)
            head = clean_checkout()
            since = int(git("show", "-s", "--format=%ct", head).strip())
            files, links = members(a.version, head, a.app_build, generated_catalog(), generated_notes(a.notes_from, head, operator), a.candidate, since)
            data = archive_bytes(files, links)
            out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
            # one archive name for each tag (candidate-numbering-lows): sdd-X.Y.Z.tar.gz for a release and
            # sdd-X.Y.Z-candidate.N.tar.gz for candidate N, as the workflow's archive job names it
            name = f"sdd-{a.version}" + (f"-candidate.{a.candidate}" if a.candidate is not False else "") + ".tar.gz"
            (out / name).write_bytes(data)
            print(f"{name} sha256 {hashlib.sha256(data).hexdigest()}")
        elif a.cmd == "unpack-app":
            print(f"unpacked {unpack_app(a.tar, a.project)} members of the application build into {a.project}")
        else:
            try: archive, sig, keys = Path(a.archive).read_bytes(), Path(a.signature).read_bytes(), Path(a.signer).read_text(encoding="utf-8-sig")
            except OSError as e: raise ReleaseError(str(e)) from None
            # one key line; `#` comment lines are skipped, as the installer reads its pinned app/installer/signer.pub
            keys = [l.strip() for l in keys.split("\n") if l.strip() and not l.strip().startswith("#")]
            if not keys: raise ReleaseError("--signer holds no key line")
            if len(keys) != 1: raise ReleaseError("--signer must hold exactly one key line")
            signer = keys[0]
            m = verify(archive, sig, signer)
            kind = "release candidate" if m.get("candidate") else "release"
            print(f"verified sdd {release_name(m)} {kind} (schema {m.get('schema_version')}, {len(m.get('files', []))} files)")
    except ReleaseError as e:
        print(f"sdd_release: {e}", file=sys.stderr); return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
