// Installer preflight (T-DIST01-04; AC-DIST-05, plan §6 DIST-05): a release that fails its signature against the pinned
// signer, an archive with one changed byte, a manifest with a missing or extra file, ambient DATABASE_URL/PG* and
// TLS-weakening variables, a non-verifying TLS setting and wrong tool versions are each refused with no connection opened
// (no database client, no HTTPS request). A release older than the database is refused after the read-only comparison,
// before anything is written. Interop: signatures made by ssh-keygen and archives checked by sdd/tools/sdd_release.py.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { MAX_MEMBER, PreflightError, RELEASE_NAME, compareMigrations, readArchive, releaseName, verifyRelease, type Manifest } from "../../installer/preflight.mjs";
import { SignatureError, pinnedSigner, verifySshsig } from "../../installer/signature.mjs";
import { secretsIn } from "./_secrets";
import { archiveOf, makeSigner, release, sshsig, tarGz, type Release, type Signer } from "./_release";
import { configFile, scanReports, tmp, values, world, FIXTURE_DOMAIN } from "./_world";

const SIGNER = makeSigner();
const ROOT = fileURLToPath(new URL("../../..", import.meta.url));

/** Write the archive and signature for `r` (signed by `by` over `archive`, or over the archive when not given). */
function files(dir: string, archive: Buffer, by: Signer = SIGNER, signedBytes: Buffer = archive) {
  const a = join(dir, "sdd-1.0.0.tar.gz"), s = `${a}.sig`;
  writeFileSync(a, archive);
  writeFileSync(s, sshsig(signedBytes, by));
  return { a, s };
}

async function run(argvFor: (a: string, s: string, c: string) => string[], archive: Buffer, opts: { by?: Signer; signedBytes?: Buffer; env?: Record<string, string>;
  vals?: Record<string, string>; signer?: string | null; w?: ReturnType<typeof world> } = {}) {
  const dir = tmp();
  const { a, s } = files(dir, archive, opts.by, opts.signedBytes);
  const c = configFile(dir, opts.vals);
  const w = opts.w ?? world();
  w.io.env = opts.env ?? {};
  if (opts.signer !== null) w.io.signer = opts.signer ?? SIGNER.line;
  const code = await main(argvFor(a, s, c), w.io);
  return { code, w, out: w.output() };
}
const install = (a: string, s: string, c: string) => ["install", "--archive", a, "--signature", s, "--config", c, "--operator", "Test Operator",
  "--report", join(dirname(a), "install-report.json")];
const upgrade = (a: string, s: string, c: string) => ["upgrade", "--archive", a, "--signature", s, "--config", c, "--operator", `owner@${FIXTURE_DOMAIN}`,
  "--target", "1.0.0-candidate.1", "--backup", join(dirname(a), "backup"), "--report", join(dirname(a), "upgrade-report.json")];

function refusedWithoutConnection(r: { code: number; w: ReturnType<typeof world>; out: string }, reason: RegExp) {
  expect(r.code).toBe(1);
  expect(r.out).toMatch(/refused: /);
  expect(r.out).toMatch(reason);
  expect(r.w.calls.connect).toBe(0);
  expect(r.w.calls.fetch).toEqual([]);
}

describe("AC-DIST-05: refused before any connection", () => {
  it("a release signed by another key than the pinned signer", async () => {
    refusedWithoutConnection(await run(install, archiveOf(release()), { by: makeSigner("someone-else") }), /different key than the pinned signer/);
  });
  it("a signer file with no key line refuses every release, before any connection", async () => {
    const f = join(tmp(), "signer.pub"); writeFileSync(f, "# no key pinned yet\n");
    expect(() => pinnedSigner(f)).toThrow(SignatureError);
    const w = world(); w.io.signerFile = f;
    refusedWithoutConnection(await run(install, archiveOf(release()), { signer: null, w }), /no release signer is pinned/);
  });
  it("the pinned signer is the SDD release key of DEC-242, by its fingerprint; a release it did not sign is refused", async () => {
    const line = pinnedSigner();
    const blob = Buffer.from(line.split(" ")[1], "base64");
    expect(`SHA256:${createHash("sha256").update(blob).digest("base64").replace(/=+$/, "")}`).toBe("SHA256:g98AYDWw4HItwqLcwa2Q9p7mh6SGznH7eQ6uF6CxOac");
    refusedWithoutConnection(await run(install, archiveOf(release()), { signer: null }), /different key than the pinned signer/);
  });
  it("an archive with one changed byte after signing", async () => {
    const good = archiveOf(release());
    const bad = Buffer.from(good);
    bad[bad.length >> 1] ^= 0x01;
    refusedWithoutConnection(await run(install, bad, { signedBytes: good }), /does not verify with the pinned signer/);
  });
  it("a signed archive whose member differs from release.json", async () => {
    const r = release({ edit: (x) => x.files.set("schema.snapshot.sql", Buffer.from("-- changed\n")) });
    refusedWithoutConnection(await run(install, archiveOf(r)), /schema\.snapshot\.sql does not match its SHA-256 and size/);
  });
  it("a manifest listing a file the archive lacks", async () => {
    const r = release({ edit: (x) => x.files.delete("kit.json") });
    refusedWithoutConnection(await run(install, archiveOf(r)), /release\.json and the archive differ: kit\.json/);
  });
  it("an archive holding a file the manifest does not list", async () => {
    const r = release({ edit: (x) => x.files.set("installer/extra.mjs", Buffer.from("// extra\n")) });
    refusedWithoutConnection(await run(install, archiveOf(r)), /release\.json and the archive differ: installer\/extra\.mjs/);
  });
  it("functions whose traced project files (filePathMap) the archive lacks, or that name a path outside it", async () => {
    const relist = (x: Release) => {
      x.manifest.files = [...x.files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
    };
    const lacking = release({ edit: (x) => { x.files.delete("app-files/node_modules/dep/index.js"); relist(x); } });
    refusedWithoutConnection(await run(install, archiveOf(lacking)), /traced files and app-files\/ differ: missing node_modules\/dep\/index\.js/);
    const escaping = release({ edit: (x) => { x.files.set("app/functions/api.func/.vc-config.json", Buffer.from('{"filePathMap":{"x":"../x"}}\n')); relist(x); } });
    refusedWithoutConnection(await run(install, archiveOf(escaping)), /filePathMap names "\.\.\/x", which is not a plain relative path/);
  });
  it("a symlink the manifest does not list", async () => {
    const r = release({ edit: (x) => x.links.set("app/static/alias.html", "index.html") });
    refusedWithoutConnection(await run(install, archiveOf(r)), /symlinks differ/);
  });
  it.each([
    ["DATABASE_URL", `postgresql://u:p@db.${FIXTURE_DOMAIN}/postgres`, /DATABASE_URL is set/],
    ["PGHOST", `db.${FIXTURE_DOMAIN}`, /PGHOST is set/],
    ["PGSSLMODE", "dis" + "able", /PGSSLMODE is set/],
    ["PGPASSWORD", "x", /PGPASSWORD is set/],
    ["NODE_TLS_REJECT_UNAUTHORIZED", "0", /NODE_TLS_REJECT_UNAUTHORIZED turns off certificate verification/],
    ["NODE_EXTRA_CA_CERTS", "/tmp/ca.pem", /NODE_EXTRA_CA_CERTS adds trusted certificate authorities/],
    ["SSL_CERT_FILE", "/tmp/ca.pem", /SSL_CERT_FILE adds trusted/],
    ["NODE_OPTIONS", "--use-openssl-ca", /NODE_OPTIONS weakens TLS/],
    ["NODE_OPTIONS", "--tls-min-v1.0", /NODE_OPTIONS weakens TLS/],
    ["NODE_OPTIONS", "--use-system-ca", /NODE_OPTIONS weakens TLS/],
    ["NODE_OPTIONS", "--use_system_ca", /NODE_OPTIONS weakens TLS/],
    ["NODE_OPTIONS", "--tls_min_v1.0", /NODE_OPTIONS weakens TLS/],
    ["NODE_OPTIONS", "--openssl_config=/tmp/x.cnf", /NODE_OPTIONS weakens TLS/],
    ["OPENSSL_CONF", "/tmp/openssl.cnf", /OPENSSL_CONF changes how OpenSSL checks certificates/],
  ])("the ambient variable %s", async (name, value, reason) => {
    const r = await run(install, archiveOf(release()), { env: { [name]: value } });
    expect(secretsIn(r.out, value.length >= 4 ? { "tested value": value } : {})).toEqual([]);
    refusedWithoutConnection(r, reason);
  });
  it("leaves harmless ambient variables alone (NODE_TLS_REJECT_UNAUTHORIZED=1, PATH, HOME)", async () => {
    const r = await run(install, archiveOf(release()), { env: { NODE_TLS_REJECT_UNAUTHORIZED: "1", PATH: "/usr/bin", HOME: "/home/op" } });
    expect(r.code).toBe(0);
  });
  it.each([
    ["sslmode=" + "require", /SDD_DATABASE_URL is malformed/],
    ["sslmode=" + "verify-ca", /SDD_DATABASE_URL is malformed/],
    ["sslmode=" + "no-verify", /SDD_DATABASE_URL is malformed/],
    ["ssl=false", /SDD_DATABASE_URL is malformed/],
  ])("a non-verifying TLS setting in the database URL (%s)", async (param, reason) => {
    const vals = { ...values() };
    vals.SDD_DATABASE_URL = `${vals.SDD_DATABASE_URL}?${param}`;
    refusedWithoutConnection(await run(install, archiveOf(release()), { vals }), reason);
  });
  it("a Supabase CLI of another version, a missing one, and an old Node", async () => {
    refusedWithoutConnection(await run(install, archiveOf(release()), { w: world({ supabaseVersion: "2.118.0" }) }), /supabase is version 2\.118\.0; version 2\.119\.0 is needed/);
    const missing = world();
    missing.io.run = () => ({ status: null, stdout: "" });
    refusedWithoutConnection(await run(install, archiveOf(release()), { w: missing }), /supabase is not installed/);
    const old = world();
    old.io.nodeVersion = "20.18.0";
    refusedWithoutConnection(await run(install, archiveOf(release()), { w: old }), /node 20\.18\.0 is older than 22/);
  });
  it("an archive member outside the allow-list or with a parent path", async () => {
    for (const [name, reason] of [["../outside.sql", /not a plain relative path/], ["sdd/records/progress.md", /sdd\/records/], ["app/.env", /\.env file/],
      // T-CONST01-02: the allow-list accepts these two paths, so only the approved-subject check refuses them
      ["installer/docs/constitution.md", /is an approved-subject file/], ["installer/sdd/constitution.md", /is an approved-subject file/],
      ["installer/.hidden", /outside the release allow-list/], ["cli/.hidden", /outside the release allow-list/], ["app/builds.json", /record of the build/],
      ["app/static/_next/__private/trace", /record of the build/], ["app/diagnostics/trace", /record of the build/]] as const) {
      const archive = tarGz([{ name, data: Buffer.from("x") }]);
      refusedWithoutConnection(await run(install, archive), reason);
    }
  });
  it("a symlink out of its top directory, and a cycle", async () => {
    const out = release({ edit: (x) => { x.links.set("app/static/up", "../functions/api.func"); x.manifest.links = [...x.links].sort().map(([path, target]) => ({ path, target })); } });
    refusedWithoutConnection(await run(install, archiveOf(out)), /symlink/);
    const loop = release({ edit: (x) => { x.links.set("app/static/a", "b"); x.links.set("app/static/b", "a"); x.manifest.links = [...x.links].sort().map(([path, target]) => ({ path, target })); } });
    refusedWithoutConnection(await run(install, archiveOf(loop)), /link cycle|does not resolve/);
    // a loop through two directory links, neither pointing above itself, as sdd_release.py refuses it (review 6450259306 L1)
    const two = release({ edit: (x) => {
      x.files.set("app/functions/a/x.func/index.js", Buffer.from("1\n")); x.files.set("app/functions/b.func/index.js", Buffer.from("2\n"));
      x.links.set("app/functions/a/l", "../b.func"); x.links.set("app/functions/b.func/m", "../a");
      x.manifest.files = [...x.files].sort(([p], [q]) => (p < q ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
      x.manifest.links = [...x.links].sort().map(([path, target]) => ({ path, target }));
    } });
    refusedWithoutConnection(await run(install, archiveOf(two)), /loop of directory links/);
  });
  it("a signature with the wrong namespace (a kit signature is not a release signature)", () => {
    const archive = archiveOf(release());
    expect(() => verifySshsig(archive, sshsig(archive, SIGNER, { namespace: "sdd-kit" }), SIGNER.line)).toThrow(/namespace is not sdd-release/);
    expect(() => verifySshsig(archive, sshsig(archive, SIGNER, { hash: "sha256" }), SIGNER.line)).not.toThrow();
  });
});

describe("a release or numbered candidate N (DEC-247)", () => {
  const signed = (edit: (r: Release) => void) => { const a = archiveOf(release({ edit })); return () => verifyRelease(a, sshsig(a, SIGNER), SIGNER.line); };
  it("names a candidate with its number and a release without one", () => {
    expect(releaseName(signed(() => {})().manifest)).toBe("1.0.0-candidate.1");
    expect(releaseName(signed((r) => { r.manifest.candidate_number = 12; })().manifest)).toBe("1.0.0-candidate.12");
    expect(releaseName(signed((r) => { r.manifest.candidate = false; delete r.manifest.candidate_number; })().manifest)).toBe("1.0.0");
  });
  it("refuses a candidate without a number from 1 to 999999, and a release or other value that names one", () => {
    const wrong = (shown: string) => new RegExp(`^\\[installer:bad_candidate_number\\] .* Detail: the file writes ${shown}$`);
    const neither = /^\[installer:not_release_or_candidate\] /;
    for (const [edit, message] of [[(r: Release) => { delete r.manifest.candidate_number; }, /^\[installer:no_candidate_number\] /],
      [(r: Release) => { r.manifest.candidate_number = 0; }, wrong("0")], [(r: Release) => { r.manifest.candidate_number = "1"; }, wrong('"1"')],
      [(r: Release) => { r.manifest.candidate_number = 1.5; }, wrong("1\\.5")], [(r: Release) => { r.manifest.candidate_number = 1_000_000; }, wrong("1000000")],
      [(r: Release) => { r.manifest.candidate = false; }, neither], [(r: Release) => { r.manifest.candidate = 1; }, neither],
      [(r: Release) => { delete r.manifest.candidate; delete r.manifest.candidate_number; }, neither]] as [(r: Release) => void, RegExp][])
      expect(signed(edit)).toThrow(message);
  });
  it("shows a number too large for JSON.parse as Infinity, as Python does (review round 3 L-1)", () => {
    let edited = 0;
    const a = archiveOf(release(), (t) => { const r = t.replace(/"candidate_number": 1\b/, '"candidate_number": 1e400'); edited += Number(r !== t); return r; });
    expect(edited).toBe(1);
    expect(() => verifyRelease(a, sshsig(a, SIGNER), SIGNER.line)).toThrow(/^\[installer:bad_candidate_number\] .* Detail: the file writes Infinity$/);
  });
  it("refuses a candidate_number key in an escaped form, which the text check cannot read (review round 2 F-1)", () => {
    let edited = 0;
    const a = archiveOf(release(), (t) => { const r = t.replace(/"candidate_number": 1\b/, '"candidate\\u005fnumber": 1'); edited += Number(r !== t); return r; });
    expect(edited).toBe(1);
    expect(() => verifyRelease(a, sshsig(a, SIGNER), SIGNER.line)).toThrow(/^\[installer:escaped_candidate_number\] /);
  });
  it("refuses a candidate number written as 1.0 or 1e0, which the Python tools refuse too (candidate-numbering-lows)", () => {
    for (const w of ["1.0", "1e0"]) {
      let edited = 0;
      const a = archiveOf(release(), (t) => { const r = t.replace(/"candidate_number": 1\b/, `"candidate_number": ${w}`); edited += Number(r !== t); return r; });
      expect(edited, w).toBe(1);
      expect(() => verifyRelease(a, sshsig(a, SIGNER), SIGNER.line), w).toThrow(new RegExp(`^\\[installer:bad_candidate_number\\] .* Detail: the file writes ${w.replace(".", "\\.")}$`));
    }
  });
});

describe("the version comparison with the database (read only, after every other check)", () => {
  const applied = (...m: string[]) => m.map((x) => ({ version: x.slice(0, 4), name: x.slice(5) }));
  it("refuses a release older than the database before anything is written", async () => {
    const w = world({ applied: applied("0001_init", "0002_members", "0003_first_owner", "0004_later") });
    const r = await run(upgrade, archiveOf(release()), { w });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/the database is newer than this release \(database at 0004, release at 0003\)/);
    expect(w.calls.queries.length).toBeGreaterThan(0);
    expect(w.calls.queries.every((q) => /^select /.test(q))).toBe(true);
  });
  it("refuses a database whose migrations are not a prefix of the release's", async () => {
    const w = world({ applied: applied("0001_init", "0002_other") });
    const r = await run(upgrade, archiveOf(release()), { w });
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/not a prefix of this release's \(first difference at 0002\)/);
  });
  it("install on an empty database: every check passes, the pending migrations are listed, then applied (T-DIST01-05)", async () => {
    const w = world();
    const r = await run(install, archiveOf(release()), { w });
    expect(r.out).toMatch(/preflight: sdd 1\.0\.0-candidate\.1 release candidate verified \(schema 0003, \d+ files\)/);
    expect(r.out).toMatch(/3 migrations of this release pending \(0001 to 0003\)/);
    expect(r.out).toMatch(/installed: database verified and application deployed \(sdd 1\.0\.0-candidate\.1\)/);
    expect(r.code).toBe(0);
  });
  it("install on a database that already holds migrations is refused (use upgrade); upgrade on an empty one too", async () => {
    const r1 = await run(install, archiveOf(release()), { w: world({ applied: applied("0001_init") }) });
    expect(r1.code).toBe(1);
    expect(r1.out).toMatch(/already holds 1 migrations; use upgrade/);
    const r2 = await run(upgrade, archiveOf(release()), { w: world() });
    expect(r2.code).toBe(1);
    expect(r2.out).toMatch(/holds no migrations; use install/);
  });
  it("upgrade lists what is pending before it starts (its order is tested in upgrade.test.ts)", async () => {
    const r1 = await run(upgrade, archiveOf(release()), { w: world({ applied: applied("0001_init") }) });
    expect(r1.out).toMatch(/at 0001; 2 migrations of this release pending \(0002 to 0003\)/);
  });
  it("compareMigrations: a prefix is accepted, its pending tail returned", () => {
    const rel = applied("0001_a", "0002_b", "0003_c");
    expect(compareMigrations(rel, applied("0001_a"))).toEqual(applied("0002_b", "0003_c"));
    expect(compareMigrations(rel, [])).toEqual(rel);
    expect(() => compareMigrations(rel, applied("0001_a", "0002_x"))).toThrow(PreflightError);
    expect(() => compareMigrations(rel, applied("0001_a", "0002_b", "0003_c", "0004_d"))).toThrow(/newer/);
  });
});

describe("a target named YEAR.MONTH.BUILD (T-VER01-04; spec §22 REQ-VER-04; plan §6 row 79)", () => {
  const applied = (...m: string[]) => m.map((x) => ({ version: x.slice(0, 4), name: x.slice(5) }));
  const named = archiveOf(release({ version: "2027.1.1", edit: (r) => { r.manifest.candidate_number = 2; } }));
  const target = (t: string) => (a: string, s: string, c: string) => upgrade(a, s, c).map((x) => (x === "1.0.0-candidate.1" ? t : x));
  it("upgrade accepts --target 2027.1.1-candidate.2 and compares migrations as before", async () => {
    const r = await run(target("2027.1.1-candidate.2"), named, { w: world({ applied: applied("0001_init") }) });
    expect(r.out).toMatch(/preflight: sdd 2027\.1\.1-candidate\.2 release candidate verified \(schema 0003, \d+ files\)/);
    expect(r.out).toMatch(/at 0001; 2 migrations of this release pending \(0002 to 0003\)/);
    const newer = await run(target("2027.1.1-candidate.2"), named, { w: world({ applied: applied("0001_init", "0002_members", "0003_first_owner", "0004_later") }) });
    expect(newer.code).toBe(1);
    expect(newer.out).toMatch(/the database is newer than this release \(database at 0004, release at 0003\)/);
  });
  it("refuses a target with a leading zero, and one that is not this release", async () => {
    expect(await main(target("2027.01.1-candidate.2")("a", "s", "c"), world().io)).toBe(2);
    const other = await run(target("2027.1.1-candidate.1"), named, { w: world({ applied: applied("0001_init") }) });
    expect(other.code).toBe(1);
    expect(other.out).toMatch(/\[installer:target_not_release\] .* Detail: --target 2027\.1\.1-candidate\.1, archive sdd 2027\.1\.1-candidate\.2/);
  });
});

describe("usage", () => {
  it.each([[[]], [["install"]], [["deploy", "--archive", "a", "--signature", "s"]], [["install", "--archive", "a"]], [["install", "--archive", "a", "--signature", "s", "--signer", "k"]]])(
    "refuses %j with the usage line (no --signer: the signer is pinned)", async (argv) => {
      const w = world();
      expect(await main(argv as string[], w.io)).toBe(2);
      expect(w.output()).toMatch(/^usage: /);
    });
});

describe("archive format", () => {
  it("reads names longer than 100 bytes (USTAR prefix), as the release tool writes them", () => {
    const long = `app/static/${"d".repeat(90)}/${"f".repeat(60)}.js`;
    const { files } = readArchive(tarGz([{ name: long, data: Buffer.from("x") }]));
    expect([...files.keys()]).toEqual([long]);
  });
  it("refuses pax and GNU long-name headers, names that differ only in case, and a file beneath a symlink member", () => {
    expect(() => readArchive(tarGz([{ name: "installer/x", type: "x" }]))).toThrow(/not a regular file or symlink/);
    expect(() => readArchive(tarGz([{ name: "installer/x", type: "L" }]))).toThrow(/not a regular file or symlink/);
    expect(() => readArchive(tarGz([{ name: "installer/A.mjs", data: Buffer.from("a") }, { name: "installer/a.mjs", data: Buffer.from("b") }]))).toThrow(/listed twice \(in any case\)/);
    const beneath = release({ edit: (x) => {
      x.files.set("app/functions/other.func/extra.js", Buffer.from("x"));
      x.manifest.files = [...x.files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, d]) => ({ path, sha256: createHash("sha256").update(d).digest("hex"), size: d.length }));
    } });
    const archive = archiveOf(beneath);
    expect(() => verifyRelease(archive, sshsig(archive, SIGNER), SIGNER.line)).toThrow(/lies beneath a symlink member/);
  });
  it("refuses a manifest whose version is not a string", () => {
    const archive = archiveOf(release({ edit: (x) => { x.manifest.version = ["1.0.0"]; } }));
    expect(() => verifyRelease(archive, sshsig(archive, SIGNER), SIGNER.line)).toThrow(/not a cyberos\/sdd-release\/v1 manifest with a version/);
  });
  it("refuses a directory member, a hard link, a bad header checksum and a non-gzip file", () => {
    expect(() => readArchive(tarGz([{ name: "installer", type: "5" }]))).toThrow(/not a regular file or symlink/);
    expect(() => readArchive(tarGz([{ name: "installer/x", type: "1", link: "installer/y" }]))).toThrow(/not a regular file or symlink/);
    expect(() => readArchive(Buffer.from("not gzip"))).toThrow(/not a gzip tar/);
  });
  // pr369-review-lows L-3: the three size bounds. A member header that claims MAX_MEMBER + 1 bytes is refused before its data is
  // read, so it needs none; the archive bound and the gunzip output bound are tested with smaller bounds of the same code
  it("refuses a member over the member bound, members over the archive bound and a gzip whose output passes its bound", () => {
    const header = (name: string, size: number) => {
      const h = Buffer.alloc(512);
      h.write(name, 0, "utf8"); h.write("0000644\0", 100); h.write("0000000\0", 108); h.write("0000000\0", 116);
      h.write(`${size.toString(8).padStart(11, "0")}\0`, 124); h.write("00000000000\0", 136); h.write("0", 156); h.write("ustar\0", 257); h.write("00", 263);
      h.fill(32, 148, 156);
      let sum = 0; for (const b of h) sum += b;
      h.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);
      return h;
    };
    const big = gzipSync(Buffer.concat([header("installer/big", MAX_MEMBER + 1), Buffer.alloc(1024)]));
    expect(() => readArchive(big)).toThrow(/^\[installer:archive_too_large\] .* Detail: installer\/big$/);
    const at = gzipSync(Buffer.concat([header("installer/at", 0), Buffer.alloc(1024)]));
    expect(readArchive(at).files.get("installer/at")).toEqual(Buffer.alloc(0));   // the same header, a size inside the bound: read
    const three = tarGz([{ name: "installer/a", data: Buffer.alloc(600) }, { name: "installer/b", data: Buffer.alloc(600) }, { name: "installer/c", data: Buffer.alloc(600) }]);
    expect(readArchive(three, { maxMember: 600, maxArchive: 1800 }).files.size).toBe(3);
    expect(() => readArchive(three, { maxMember: 599, maxArchive: 1800 })).toThrow(/^\[installer:archive_too_large\] .* Detail: installer\/a$/);
    expect(() => readArchive(three, { maxMember: 600, maxArchive: 1799 })).toThrow(/^\[installer:archive_too_large\] .* Detail: installer\/c$/);
    const zeros = gzipSync(Buffer.alloc(64 * 1024 * 1024 + 4096));   // a small gzip whose output passes the gunzip bound
    expect(() => readArchive(zeros, { maxArchive: 1024 })).toThrow(/^\[installer:archive_too_large\] The archive exceeds its size bound\.$/);
  });
});

const has = (cmd: string, args: string[]) => spawnSync(cmd, args, { encoding: "utf8" }).status !== null;
describe.skipIf(!has("ssh-keygen", ["-?"]))("interop with ssh-keygen and the release tool", () => {
  it("a signature made by ssh-keygen -Y sign verifies; the release tool verifies the same archive", () => {
    const dir = tmp();
    const key = join(dir, "release_key");
    expect(spawnSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "test", "-f", key]).status).toBe(0);
    const archive = archiveOf(release({ edit: (r: Release) => { r.manifest.candidate = false; delete r.manifest.candidate_number; } }));
    const a = join(dir, "sdd-1.0.0.tar.gz");
    writeFileSync(a, archive);
    expect(spawnSync("ssh-keygen", ["-Y", "sign", "-q", "-f", key, "-n", "sdd-release", a]).status).toBe(0);
    const signer = readFileSync(`${key}.pub`, "utf8").trim();
    const { manifest, links } = verifyRelease(archive, readFileSync(`${a}.sig`), signer);
    expect(manifest.version).toBe("1.0.0");
    expect([...links]).toEqual([["app/functions/other.func", "api.func"]]);
    if (has("python3", ["--version"])) {
      const py = spawnSync("python3", [join(ROOT, "sdd/tools/sdd_release.py"), "verify", "--archive", a, "--signature", `${a}.sig`, "--signer", `${key}.pub`], { encoding: "utf8" });
      expect(py.stderr).toBe("");
      expect(py.stdout).toMatch(/^verified sdd 1\.0\.0 release /);
      expect(py.status).toBe(0);
    }
  });
  // skipped, and so reported, where python3 is missing: an early return passed with nothing tested (pr500-review-lows N-5)
  it.skipIf(!has("python3", ["--version"]))("the installer and the release tool agree on every release kind (DEC-247, the state rule of DEC-248)", () => {
    const dir = tmp();
    const key = join(dir, "release_key");
    expect(spawnSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "test", "-f", key]).status).toBe(0);
    const signer = readFileSync(`${key}.pub`, "utf8").trim();
    const kinds: [string, (r: Release) => void][] = [
      ["release", (r) => { r.manifest.candidate = false; delete r.manifest.candidate_number; }], ["candidate 1", () => {}],
      ["candidate 999999", (r) => { r.manifest.candidate_number = 999999; }], ["no number", (r) => { delete r.manifest.candidate_number; }],
      ["number 0", (r) => { r.manifest.candidate_number = 0; }], ["number 1000000", (r) => { r.manifest.candidate_number = 1_000_000; }],
      ["number as text", (r) => { r.manifest.candidate_number = "1"; }], ["release with a number", (r) => { r.manifest.candidate = false; }],
      ["candidate 1 as a number", (r) => { r.manifest.candidate = 1; }]];
    for (const [i, [kind, edit]] of kinds.entries()) {
      const archive = archiveOf(release({ edit }));
      const a = join(dir, `k${i}.tar.gz`);
      writeFileSync(a, archive);
      expect(spawnSync("ssh-keygen", ["-Y", "sign", "-q", "-f", key, "-n", "sdd-release", a]).status).toBe(0);
      let js: string | null = null;
      try { js = releaseName(verifyRelease(archive, readFileSync(`${a}.sig`), signer).manifest); } catch { /* refused */ }
      const py = spawnSync("python3", [join(ROOT, "sdd/tools/sdd_release.py"), "verify", "--archive", a, "--signature", `${a}.sig`, "--signer", `${key}.pub`], { encoding: "utf8" });
      const pyName = py.status === 0 ? /^verified sdd (\S+) /.exec(py.stdout)?.[1] ?? "?" : null;
      expect([kind, pyName], py.stderr).toEqual([kind, js]);
      if (js !== null) expect(js).toMatch(RELEASE_NAME);   // cli.mjs takes as --target each name that verifies
    }
  });
});

describe("RELEASE_NAME, the form cli.mjs takes for --target (pr500-review-lows L-1)", () => {
  const named = (edit: (m: Manifest) => void) => { const m = { version: "2027.1.1", candidate: true, candidate_number: 1 } as Manifest; edit(m); return releaseName(m); };
  it("takes the name of a release and of candidates 1 and 999999, the range verifyRelease accepts", () => {
    for (const name of [named((m) => { m.candidate = false; }), named(() => {}), named((m) => { m.candidate_number = 999999; })])
      expect(name).toMatch(RELEASE_NAME);
  });
  it("refuses the names of candidate numbers outside that range, and the unnumbered and leading-zero forms", () => {
    for (const name of [named((m) => { m.candidate_number = 0; }), named((m) => { m.candidate_number = 1_000_000; }), "2027.1.1-candidate", "2027.1.1-candidate.01", "2027.01.1"])
      expect(name).not.toMatch(RELEASE_NAME);
  });
});

describe("plan §6 DIST-02", () => {
  it("every report this file wrote passes the gitleaks rules and the configured-value scan", () => {
    const s = scanReports();
    expect(s.reports).toBeGreaterThan(0);
    expect(s.findings).toEqual([]);
  });
});
