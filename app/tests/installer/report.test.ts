// Install report (T-DIST01-05; AC-DIST-02, plan §6 DIST-02): the report lists release version, file digests, schema version
// and configuration digest; it is secret-scanned before it is written, and a seeded secret stops the write; it is never
// overwritten. Fixtures shaped like credentials are assembled here at run time and never appear in a test title.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { REPORT_FORMAT, ReportError, buildReport, configDigest, secretFindings, writeReport } from "../../installer/report.mjs";
import { secretsIn } from "./_secrets";
import { HIDING, UNSEEN, withoutHidden, withoutUnseen } from "../../installer/unseen.mjs";
import unseen from "../support/note_unseen_cases.json";
import { release } from "./_release";
import { DB_PASSWORD, HAS_GITLEAKS, jwt, scanReports, tmp, values, FIXTURE_DOMAIN } from "./_world";

const base = () => {
  const r = release();
  return buildReport({ mode: "install", outcome: "installed", operator: "Test Operator", startedAt: "2026-10-29T00:00:00.000Z", finishedAt: "2026-10-29T00:01:00.000Z",
    manifest: r.manifest as never, archiveSha256: "a".repeat(64), schemaVersion: "0003", values: values(),
    steps: [{ step: "push", result: "ok", detail: "3 migrations applied", at: "2026-10-29T00:00:30.000Z" }], checks: [{ name: "migrations", ok: true, detail: "3 applied" }] });
};
const secrets = () => ({ SUPABASE_SERVICE_ROLE_KEY: values().SUPABASE_SERVICE_ROLE_KEY, SDD_DATABASE_URL: values().SDD_DATABASE_URL,
  GOOGLE_OAUTH_CLIENT_SECRET: values().GOOGLE_OAUTH_CLIENT_SECRET, password: DB_PASSWORD });

describe("the report's fields (AC-DIST-02)", () => {
  it("names the release, every file's digest, the schema version, the configuration digest, the steps, the checks and the operator", () => {
    const rep = base();
    expect(rep.format).toBe(REPORT_FORMAT);
    expect(rep.release).toEqual({ version: "1.0.0", candidate: true, candidate_number: 1, commit: "0".repeat(40), schema_version: "0003", archive_sha256: "a".repeat(64) });
    expect(rep.schema_version).toBe("0003");
    expect(rep.configuration_digest).toMatch(/^[0-9a-f]{64}$/);
    expect(rep.files.length).toBe(release().files.size);
    expect(rep.files.every((f) => /^[0-9a-f]{64}$/.test(f.sha256))).toBe(true);
    expect(rep.operator).toBe("Test Operator");
    expect(rep.configuration).toContain("SDD_DATABASE_URL");
    expect(JSON.stringify(rep).includes(values().ORGANIZATION_NAME)).toBe(false);
  });
  it("the configuration digest changes with a non-secret value and not with a secret one", () => {
    const d = configDigest(values());
    expect(configDigest(values())).toBe(d);
    expect(configDigest({ ...values(), APP_ORIGIN: `https://other.${FIXTURE_DOMAIN}` })).not.toBe(d);
    expect(configDigest({ ...values(), SUPABASE_SERVICE_ROLE_KEY: "sb_secret_differentvalue" })).toBe(d);
    expect(configDigest({ ...values(), GOOGLE_OAUTH_CLIENT_SECRET: "another-client-secret" })).toBe(d);
  });
});

describe("secret scan before the write", () => {
  it("a clean report is written, and its digest is that of the written bytes", async () => {
    const p = join(tmp(), "install-report.json");
    const digest = writeReport(p, base(), secrets());
    const { createHash } = await import("node:crypto");
    expect(createHash("sha256").update(readFileSync(p)).digest("hex")).toBe(digest);
    expect(secretFindings(readFileSync(p, "utf8"), secrets())).toEqual([]);
  });
  const seeded: [string, () => string, RegExp][] = [
    ["a configured secret", () => values().GOOGLE_OAUTH_CLIENT_SECRET, /the value of GOOGLE_OAUTH_CLIENT_SECRET/],
    ["the database password", () => DB_PASSWORD, /the value of password/],
    ["a JWT", () => jwt({ role: "service_role", ref: "unconfigured" }), /a JWT/],
    ["a Supabase secret key", () => ["sb", "secret", "abcdefghijklmnop"].join("_"), /a Supabase secret key/],
    ["a database URL with a password", () => `postgresql://someone:${"pw" + "1234"}@db.${FIXTURE_DOMAIN}/postgres`, /a database URL with a password/],
    ["a private key", () => `-----BEGIN ${"PRIVATE"} KEY-----\nMIIB\n-----END ${"PRIVATE"} KEY-----`, /a private key/],
    ["a Google OAuth client secret", () => ["GOCSPX", "abcdefghijklmn"].join("-"), /a Google OAuth client secret/],
  ];
  it.each(seeded.map(([label], i) => [label, i] as const))("stops the write when the report would carry %s", (_label, i) => {
    const [, value, reason] = seeded[i];
    const rep = base();
    rep.steps.push({ step: "seeded", result: "failed", detail: `carried ${value()}`, at: rep.finished_at });
    const p = join(tmp(), "install-report.json");
    let err: unknown;
    try { writeReport(p, rep, secrets()); } catch (e) { err = e; }
    expect(err).toBeInstanceOf(ReportError);
    expect(secretsIn((err as Error).message, { "tested value": value() })).toEqual([]);
    expect((err as Error).message).toMatch(reason);
    expect(existsSync(p)).toBe(false);
  });
  it("never overwrites an earlier report", () => {
    const p = join(tmp(), "install-report.json");
    writeFileSync(p, "earlier\n");
    expect(() => writeReport(p, base(), secrets())).toThrow(/already exists; a report is never overwritten/);
    expect(readFileSync(p, "utf8")).toBe("earlier\n");
  });
  it("finds a configured secret written escaped by JSON (a quote or backslash in the value)", () => {
    const value = 'abc"def\\ghi-secret';
    expect(secretFindings(JSON.stringify({ x: value }), { GOOGLE_OAUTH_CLIENT_SECRET: value })).toEqual(["the value of GOOGLE_OAUTH_CLIENT_SECRET"]);
  });
  it("finds a secret with a character inside that draws nothing: each shape and a configured value (unseen-other-scans)", () => {
    const points = [...unseen.ranges.map(([from]) => parseInt(from, 16)), ...HIDING.map(([from]) => from || 1), 0x0c, 0x0d, 0x1b, 0x202e, 0xe0041];
    const configured = "synthetic-configured-value";
    const texts: Array<[string, string]> = [...seeded.map(([label, value]) => [label, value()] as [string, string]), ["configured", configured]];
    for (const n of points) for (const [label, value] of texts) {
      const c = String.fromCodePoint(n); const i = 3; const hidden = value.slice(0, i) + c + value.slice(i);
      const want = secretFindings(JSON.stringify({ reason: value }), { ...secrets(), OTHER: configured }); expect(want, label).not.toEqual([]);
      expect([label, n, secretFindings(JSON.stringify({ reason: hidden }), { ...secrets(), OTHER: configured })]).toEqual([label, n, want]);
    }
    // a real backslash in the value before a letter that JSON uses for a control character (review of bd75992e4, L-2)
    for (const sample of ["pa\\bss-synthetic", "pa\\fss-synthetic", "x\\u0007-synthetic", "C:\\\\files-synth"]) for (let i = 1; i < sample.length; i++) for (const c of ["", "\u200b", "\f"])
      expect([sample, i, secretFindings(JSON.stringify({ reason: sample.slice(0, i) + c + sample.slice(i) }), { OTHER: sample })]).toEqual([sample, i, ["the value of OTHER"]]);
    expect(secretFindings(JSON.stringify({ operator: "Ng\u01b0\u1eddi v\u1eadn h\u00e0nh \u200d", reason: "an ordinary reason\r\nC:\\bin\\file" }), secrets())).toEqual([]);
  });
  it("the list of characters is the shared one, and each character of it is removed (note_unseen_cases.json)", () => {
    expect(UNSEEN.map(([a, b]) => [a, b])).toEqual(unseen.ranges.map(([a, b]) => [parseInt(a, 16), parseInt(b, 16)]));
    for (const c of unseen.cases) expect([c.name, withoutUnseen(c.text)]).toEqual([c.name, c.without]);
    for (const [from, to] of HIDING) for (const n of [from, to]) expect([n, withoutHidden(`a${String.fromCodePoint(n)}b`)]).toEqual([n, "ab"]);
    expect(withoutHidden("a\tb\nc")).toBe("a\tb\nc");
  });
});

describe("plan §6 DIST-02: the scan over every report the tests produce", () => {
  it("catches a report that carries a secret (the scanner works)", () => {
    const seeded = mkdtempSync(join(tmpdir(), "sdd-installer-seeded-"));
    try {   // not tmp(): the last test of this file reads every directory of tmp() and must find nothing
      writeFileSync(join(seeded, "install-report.json"), JSON.stringify({ leaked: values().SUPABASE_SERVICE_ROLE_KEY }));
      const s = scanReports([seeded]);
      expect(s.findings.length).toBeGreaterThanOrEqual(HAS_GITLEAKS ? 2 : 1);
    } finally { rmSync(seeded, { recursive: true, force: true }); }
  });
  it("in CI the gitleaks rules run, never only the configured-value scan (ci-gitleaks-reports)", () => {
    if (process.env.GITHUB_ACTIONS === "true") expect(HAS_GITLEAKS).toBe(true);
  });
  it("every report this file wrote passes the gitleaks rules and the configured-value scan", () => {
    const s = scanReports();
    expect(s.reports).toBeGreaterThan(0);
    expect(s.findings).toEqual([]);
  });
});
