// Support diagnostics (T-DIST01-07; REQ-DIST-08, AC-DIST-07 diagnostics part): on PGlite with every migration applied and
// records seeded, the output names the release, the schema version, the checks and the configuration digest, and carries no
// record content and no configured value; a fresh installation reports no enabled inference profile. The CLI mode reads only:
// no report, no push, no deploy, no write.
import { createHash } from "node:crypto";
import { readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { DIAGNOSTICS_FORMAT, DiagnosticsError, SERVING_APPLICATION, diagnose, diagnosticsText, parseUpgradeReport } from "../../installer/diagnostics.mjs";
import { receiptBytes, receiptPath } from "../../installer/god-anchor.mjs";
import { PRODUCTION, notServing } from "../../installer/deploy.mjs";
import { REPORT_FORMAT, buildReport, configDigest } from "../../installer/report.mjs";
import { readOnly, verifySignIn } from "../../installer/verify.mjs";
import { PRIVILEGE_CATALOG } from "../../supabase/privilege-catalog";
import { AUTH_STAND_IN, seed } from "../db";
import { MIGRATIONS, archiveOf, makeSigner, release } from "./_release";
import { secretsIn } from "./_secrets";
import { DB_PASSWORD, configFile, hideAlso, tmp, values, world, FIXTURE_DOMAIN } from "./_world";
import { OWNER, RELEASE_MIGRATIONS, installed } from "./_installed";

const MANIFEST = { format: "x", version: "1.2.3", schema_version: RELEASE_MIGRATIONS[RELEASE_MIGRATIONS.length - 1].version, files: [] };
const run = async (db: Awaited<ReturnType<typeof installed>>) =>
  readOnly(db, (q) => diagnose(q, { manifest: MANIFEST, migrations: RELEASE_MIGRATIONS, catalog: PRIVILEGE_CATALOG, values: { ...values(), FIRST_OWNER_EMAIL: OWNER },
    signIn: { name: "sign-in", ok: true, detail: "Google sign-in enabled" } }));

describe("diagnostics on an installation (REQ-DIST-08)", () => {
  // T-GOD02-06 (REQ-GOD-07; ADR-016 point 5): the GOD record's chain against the anchor, the check the nightly job runs; each tamper
  // on its own installation, so each is found alone and named by its own first bad entry (review round 1, M3)
  const identity = "0123456789abcdef";
  const godDiagnose = (db: Awaited<ReturnType<typeof installed>>, godStore?: { list(prefix: string): AsyncIterable<{ path: string }>; read(path: string): Promise<Uint8Array | null> }) =>
    readOnly(db, (q) => diagnose(q, { manifest: MANIFEST, migrations: RELEASE_MIGRATIONS, catalog: PRIVILEGE_CATALOG,
      values: { ...values(), FIRST_OWNER_EMAIL: OWNER }, signIn: { name: "sign-in", ok: true, detail: "Google sign-in enabled" }, ...(godStore ? { godStore, godIdentity: identity } : {}) }));
  /** The manifest's tables for a backup `id` made now, as the export writes them: the god_record file, the record's own rows in every
   *  column's text form, put into the store (a backup whose own copy cannot be read warns backup_not_chain; review round 2 of v0.26.4,
   *  M-1). */
  const godTables = async (db: Awaited<ReturnType<typeof installed>>, id: string, put: (path: string, bytes: Uint8Array) => void) => {
    const t = (await db.query<{ t: { columns: Array<{ name: string }>; rows: Array<Array<string | null>> } }>(
      `select t from jsonb_array_elements(export_snapshot() -> 'tables') t where t ->> 'name' = 'god_record'`)).rows[0].t;
    const file = new TextEncoder().encode(t.rows.map((r) => `${JSON.stringify(r)}\n`).join(""));
    put(`exports/${identity}/${id}/tables/god_record.ndjson`, file);
    return [{ name: "god_record", file: "tables/god_record.ndjson", columns: t.columns, rows: t.rows.length, sha256: createHash("sha256").update(file).digest("hex") }];
  };
  /** An installation with four GOD record entries and a store whose one backup records its head and its own copy of the record. */
  const godInstallation = async () => {
    const db = await installed();
    await seed(db);
    for (let i = 0; i < 4; i++) await db.query(`select append_god_entry('grant', jsonb_build_object('holder_id', gen_random_uuid()::text, 'holder_kind', 'person'))`);
    const head = (await db.query<{ seq: string; entry_sha256: string }>(`select seq, entry_sha256 from god_record_head()`)).rows[0];
    const files = new Map<string, Uint8Array>();
    const tables = await godTables(db, "20260101T000000000Z", (p, b) => files.set(p, b));
    files.set(`exports/${identity}/20260101T000000000Z/manifest.json`,
      new TextEncoder().encode(JSON.stringify({ tables, god_record: { head: { seq: Number(head.seq), entry_sha256: head.entry_sha256 } } })));
    const godStore = { async *list(prefix: string) { for (const path of [...files.keys()].sort()) if (path.startsWith(prefix)) yield { path }; },
      read: async (p: string) => files.get(p) ?? null };
    return { db, godStore };
  };
  const tamper = (db: Awaited<ReturnType<typeof installed>>, change: string) =>
    db.exec(`alter table god_record disable trigger god_record_no_change; ${change}; alter table god_record enable always trigger god_record_no_change;`);
  it("checks the GOD record: verified from the first entry without a store, and against the backup's head with one", async () => {
    const { db, godStore } = await godInstallation();
    const ok = await godDiagnose(db);
    expect(ok.checks.find((c) => c.name === "GOD record")).toMatchObject({ ok: true, detail: expect.stringMatching(/^verified from the first entry: 4 entries; no backup store given/) });
    expect(ok.god_record).toMatchObject({ ok: true, head_seq: 4, anchor_source: "none", first_bad_seq: null });
    const anchored = await godDiagnose(db, godStore);
    expect(anchored.checks.find((c) => c.name === "GOD record")).toMatchObject({ ok: true, detail: `verified: 4 entries, against the backup ${identity}/20260101T000000000Z (entry 4)` });
  });
  for (const [what, change, first] of [["an altered entry", `update god_record set holder_kind = 'service' where seq = 2`, 2],
    ["a removed middle entry", `delete from god_record where seq = 3`, 3], ["the newest two entries removed", `delete from god_record where seq > 2`, 3]] as const)
    it(`${what}: reported by the number of the first bad entry, against the backup's head`, async () => {
      const { db, godStore } = await godInstallation();
      await tamper(db, change);
      const bad = await godDiagnose(db, godStore);
      expect(bad.checks.find((c) => c.name === "GOD record")).toMatchObject({ ok: false, detail: expect.stringMatching(new RegExp(`^the chain is broken at entry ${first} \\(an entry changed, removed or missing`)) });
      expect(bad.god_record).toMatchObject({ ok: false, anchor_source: "backup", anchor_seq: 4, backup: `${identity}/20260101T000000000Z`, first_bad_seq: first, reason: "chain" });
    });
  // review round 4, M2: the diagnostics raise retention_pinned as the nightly job does (the reviewer's P5 state, with the retention's
  // default settings): restores each citing the then-newest backup, more than four of those backups kept only for that
  it("more than four backups kept only because a restore entry cites them: retention_pinned, as the nightly job raises it", async () => {
    const db = await installed();
    await seed(db);
    for (let i = 0; i < 4; i++) await db.query(`select append_god_entry('grant', jsonb_build_object('holder_id', gen_random_uuid()::text, 'holder_kind', 'person'))`);
    const files = new Map<string, Uint8Array>();
    const headNow = async () => { const h = (await db.query<{ seq: string; entry_sha256: string }>(`select seq, entry_sha256 from god_record_head()`)).rows[0]; return { seq: Number(h.seq), entry_sha256: h.entry_sha256 }; };
    const restores: Array<{ seq: number; entry_sha256: string }> = [];
    const backup = async (d: number) => {
      const id = `2026${String(Math.floor((d - 1) / 28) + 1).padStart(2, "0")}${String(((d - 1) % 28) + 1).padStart(2, "0")}T000000000Z`;
      const tables = await godTables(db, id, (p, b) => files.set(p, b));
      const bytes = new TextEncoder().encode(JSON.stringify({ export_id: id, tables, god_record: { head: await headNow(), restores } }));
      files.set(`exports/${identity}/${id}/manifest.json`, bytes);
      return { name: `${identity}/${id}`, sha256: createHash("sha256").update(bytes).digest("hex") };
    };
    for (let d = 1; d <= 5; d++) {   // each restore cites the newest backup, whose head is the record's
      const b = await backup(d); const h = await headNow();
      await db.query(`select record_god_restore($1, $2, $3, $4)`, [b.name, b.sha256, h.seq, h.entry_sha256]);
      const r = await headNow(); restores.push(r);
      // each restore confirmed by its receipt, with no manifest copy beside it, so the cited backups stay pinned (reading 11)
      files.set(receiptPath(identity, r.seq, r.entry_sha256), receiptBytes({ seq: r.seq, entry_sha256: r.entry_sha256, backup: b.name,
        manifest_sha256: b.sha256, source_identity: null, identity }));
    }
    for (let d = 6; d <= 55; d++) await backup(d);   // 48 half-hourly and 30 daily kept: the five cited backups only for the restores
    const godStore = { async *list(prefix: string) { for (const path of [...files.keys()].sort()) if (path.startsWith(prefix)) yield { path }; },
      read: async (path: string) => files.get(path) ?? null };
    const d = await godDiagnose(db, godStore);
    expect(d.god_record).toMatchObject({ ok: true, first_bad_seq: null, warnings: [{ reason: "retention_pinned", count: 5 }] });
    expect(d.checks.find((c) => c.name === "GOD record")).toMatchObject({ ok: false,
      detail: expect.stringMatching(/^retention_pinned: 5 backups are kept only because a restore entry lacking its receipt or manifest copy cites them \(more than 4\): entry \d+ /) });
  });
  it("a fresh installation: every check passes and no inference profile is enabled", async () => {
    const d = await run(await installed());
    expect(d.format).toBe(DIAGNOSTICS_FORMAT);
    expect(d.release_named).toEqual({ version: "1.2.3", candidate: false, schema_version: MANIFEST.schema_version });
    expect(d.installed_release).toMatch(/^not recorded/);
    expect(d.schema_version).toBe(MANIFEST.schema_version);
    expect(d.configuration_digest).toBe(configDigest({ ...values(), FIRST_OWNER_EMAIL: OWNER }));
    expect(d.checks.filter((c) => !c.ok)).toEqual([]);
    expect(d.checks.find((c) => c.name === "inference profiles")?.detail).toBe("none enabled: AI is off");
    const db = await installed();
    expect((await db.query<{ n: number }>(`select count(*)::int as n from profiles where enabled`)).rows[0].n).toBe(0);
  });
  it("carries no record content and no configured value", async () => {
    const db = await installed();
    const u = (await db.query<{ id: string }>(`insert into users (id, email, display_name) values (gen_random_uuid(), 'person.marker@${FIXTURE_DOMAIN}', 'Person Marker') returning id`)).rows[0].id;
    await db.query(`insert into projects (name, created_by) values ('Project Name Marker', $1)`, [u]);
    await db.query(`insert into profiles (name, runtime, route_class, model_id, enabled) values ('profile-name-marker', 'ollama', 'local', 'model-marker', true)`);
    const d = await run(db);
    const text = diagnosticsText(d);
    for (const s of ["person.marker", "Person Marker", "Project Name Marker", "profile-name-marker", "model-marker", OWNER, values().ORGANIZATION_NAME, values().APP_ORIGIN])
      expect(text).not.toContain(s);
    expect(d.checks.find((c) => c.name === "inference profiles")?.detail).toBe("1 enabled");
  });
  // T-OWNER01-02 (REQ-DIST-15, AC-65): a pending owner recovery is shown by its time and method, never its email
  it("shows a pending owner recovery by its time and method only, never its email", async () => {
    const db = await installed();
    expect((await run(db)).owner_recovery).toEqual({ pending: false });
    await seed(db); await db.exec(AUTH_STAND_IN);   // start_owner_recovery reads the owner's auth account
    const named = `recovered.marker@${FIXTURE_DOMAIN}`;
    const r = (await db.query<{ r: { started_at: string; expires_at: string } }>(`select start_owner_recovery($1, 'Operator Marker', 'Reason Marker', gen_random_uuid()) as r`, [named])).rows[0].r;
    const d = await run(db);
    expect(d.owner_recovery).toEqual({ pending: true, method: "owner-recovery-started", started_at: r.started_at, expires_at: r.expires_at });
    const text = diagnosticsText(d);
    for (const s of [named, "recovered.marker", "Operator Marker", "Reason Marker"]) expect(text).not.toContain(s);
  });
  it("refuses to print a configured secret or a credential shape", () => {
    expect(() => diagnosticsText({ format: "x", release_named: { version: "1", candidate: false }, installed_release: "", schema_version: DB_PASSWORD, configuration_digest: "", serving_application: "", upgrade_report: null, checks: [], owner_recovery: null, email_notices: null }, { password: DB_PASSWORD }))
      .toThrow(DiagnosticsError);
  });
});

// dist01-run3-guide-fixes-lows: with sign-up off, diagnostics says so and still passes the sign-in check (an installation whose
// members joined may close sign-up), while install requires sign-up and refuses with the setting's name
describe("the sign-in check with sign-up off", () => {
  it("diagnostics names it and passes; install's form of the check fails and names the setting", async () => {
    const off = world({ signup: false });
    expect(await verifySignIn(values(), off.io.fetch!)).toEqual({ name: "sign-in", ok: true, detail: "Google sign-in enabled; sign-up is off, so a new person cannot sign in" });
    const install = await verifySignIn(values(), off.io.fetch!, { requireSignup: true });
    expect(install.ok).toBe(false);
    expect(install.detail).toMatch(/^"Allow new users to sign up" is off in the project's Auth settings; /);
    expect(await verifySignIn(values(), world().io.fetch!)).toEqual({ name: "sign-in", ok: true, detail: "Google sign-in enabled" });
  });
});

describe("cli.mjs diagnostics", () => {
  it("prints the diagnostics and changes nothing: no report, no CLI, no deploy, no write", async () => {
    const signer = makeSigner(); const r = release(); const dir = tmp();
    const a = join(dir, "sdd.tar.gz"); const archive = archiveOf(r);
    writeFileSync(a, archive);
    const { sshsig } = await import("./_release");
    writeFileSync(`${a}.sig`, sshsig(archive, signer));
    const w = world({ applied: MIGRATIONS.map((m) => ({ version: m.slice(0, 4), name: m.slice(5) })) });
    w.io.signer = signer.line;
    let stdout = ""; w.io.stdout = { write: (t: string) => { stdout += t; } };
    const code = await main(["diagnostics", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir)], w.io);
    const out = w.output() + stdout;
    expect(secretsIn(out)).toEqual([]);
    const diag = JSON.parse(stdout) as { checks: { ok: boolean }[] };   // stdout is the JSON alone; progress lines go to stderr
    expect(w.output()).toMatch(/^preflight: /);
    expect(code).toBe(diag.checks.every((c) => c.ok) ? 0 : 1);
    expect(diag.checks.some((c) => !c.ok)).toBe(true);   // this world's database answers no catalog privileges: verify fails, exit 1
    expect(out).toContain(DIAGNOSTICS_FORMAT);
    expect(out).toContain(configDigest(values()));
    expect(readdirSync(dir).filter((f) => f.endsWith("report.json"))).toEqual([]);
    expect([w.calls.cli.length, w.calls.vercel.length]).toEqual([0, 0]);
    expect(w.calls.queries).toContain("begin read only");
    expect(w.calls.queries.filter((q) => /^\s*(insert|update|delete|truncate)\b|set_first_owner_email|set_maintenance/i.test(q))).toEqual([]);
  });
  it("an installation that passes every check: exit 0, stdout the JSON alone", async () => {
    // a release whose migrations are this repository's and whose catalog is the repository's, against PGlite with them applied
    const r = release({ migrations: RELEASE_MIGRATIONS.map((m) => `${m.version}_${m.name}`), edit: (x) => {
      const bytes = Buffer.from(JSON.stringify(PRIVILEGE_CATALOG) + "\n");
      x.files.set("privilege-catalog.json", bytes);
      const f = (x.manifest.files as { path: string; sha256: string; size: number }[]).find((e) => e.path === "privilege-catalog.json")!;
      Object.assign(f, { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length });
    } });
    const signer = makeSigner(); const dir = tmp();
    const a = join(dir, "sdd.tar.gz"); const archive = archiveOf(r);
    writeFileSync(a, archive);
    const { sshsig } = await import("./_release");
    writeFileSync(`${a}.sig`, sshsig(archive, signer));
    const db = await installed();
    const w = world();
    w.io.signer = signer.line;
    w.io.connect = () => ({ connect: async () => {}, query: (sql: string, params?: unknown[]) => db.query(sql, params) as never, end: async () => {} });
    let stdout = ""; w.io.stdout = { write: (t: string) => { stdout += t; } };
    const code = await main(["diagnostics", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir)], w.io);
    const diag = JSON.parse(stdout) as { schema_version: string; checks: { name: string; ok: boolean; detail: string }[] };
    expect(diag.checks.filter((c) => !c.ok)).toEqual([]);
    expect(code).toBe(0);
    expect(diag.schema_version).toBe(RELEASE_MIGRATIONS[RELEASE_MIGRATIONS.length - 1].version);
    expect(diag.checks.find((c) => c.name === "inference profiles")?.detail).toBe("none enabled: AI is off");
  });
  it("takes no --report and no --operator", async () => {
    const w = world();
    expect(await main(["diagnostics", "--archive", "a", "--signature", "s", "--report", "r.json"], w.io)).toBe(2);
    expect(await main(["diagnostics", "--archive", "a", "--signature", "s", "--operator", "Op"], w.io)).toBe(2);
  });
});

// Agent review M2 (ADR-010 point 2, REQ-KEY-07; 0119): a provider key whose key-encryption key version is not configured is named
// in the diagnostics by slot and saved time, never by a key or a ciphertext; with every version configured the check passes.
describe("diagnostics name provider keys that cannot be read", () => {
  hideAlso({ V1: Buffer.alloc(32, 1).toString("base64"), V3: Buffer.alloc(32, 3).toString("base64") });
  it("a row under an unconfigured version fails the check by slot and time; configured, it passes; never a ciphertext", async () => {
    const db = await installed(); await seed(db);
    const p = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ('c', 'cloud:anthropic', 'cloud', 'm', repeat('a', 64)) returning id`)).rows[0].id;
    await db.query(`insert into provider_keys (id, profile_id, owner_kind, provider, state, ciphertext, nonce, kek_version, saved_by)
      values (gen_random_uuid(), $1, 'organization', 'anthropic', 'saved', repeat('Z', 40), repeat('Y', 16), 3, (select id from users limit 1))`, [p]);
    const check = (d: { checks: Array<{ name: string; ok: boolean; detail: string }> }) => d.checks.find((c) => c.name === "provider keys")!;
    // no key-encryption key in this configuration (they may live only in the hosting store): not checked, never a reset advised (review N1)
    expect(check(await run(db))).toEqual({ name: "provider keys", ok: true, detail: "1 saved; no key-encryption key in this configuration, so their versions are not checked here" });
    const bad = check(await readOnly(db, (q) => diagnose(q, { manifest: MANIFEST, migrations: RELEASE_MIGRATIONS, catalog: PRIVILEGE_CATALOG,
      values: { ...values(), FIRST_OWNER_EMAIL: OWNER, PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 1).toString("base64") } })));
    expect(bad.ok).toBe(false);
    expect(bad.detail).toMatch(new RegExp(`1 of 1 cannot be read with this configuration: version 3 not configured \\(${p}/organization saved .*\\); configure it here and in the hosting store, and run keys reset --cause kek_unavailable only if that value is lost`));
    expect(bad.detail).not.toMatch(/ZZZZ|YYYY/);
    const good = check(await readOnly(db, (q) => diagnose(q, { manifest: MANIFEST, migrations: RELEASE_MIGRATIONS, catalog: PRIVILEGE_CATALOG,
      values: { ...values(), FIRST_OWNER_EMAIL: OWNER, PROVIDER_KEY_ENCRYPTION_KEY_V3: Buffer.alloc(32, 3).toString("base64") } })));
    expect(good).toEqual({ name: "provider keys", ok: true, detail: "1 saved, every key-encryption key version configured" });
  });
});

// T-DAY01-06 (ADR-012 point 5; AC-78 diagnostics part): diagnostics read the state the notice job recorded, never the configuration
// file's mail values: not configured, verified at <time>, or changed since verification (seen <time>); never a setting or the digest.
describe("email notices in diagnostics (T-DAY01-06)", () => {
  const MAIL = { NOTICE_SMTP_HOST: `smtp.${FIXTURE_DOMAIN}`, NOTICE_SMTP_PORT: "587", NOTICE_SMTP_USER: "resend", NOTICE_SMTP_PASSWORD: "pppppppp", NOTICE_FROM: `sdd@${FIXTURE_DOMAIN}` };
  hideAlso({ "mail password": MAIL.NOTICE_SMTP_PASSWORD });
  const mailRun = async (db: Awaited<ReturnType<typeof installed>>, extra: Record<string, string> = {}) =>
    readOnly(db, (q) => diagnose(q, { manifest: MANIFEST, migrations: RELEASE_MIGRATIONS, catalog: PRIVILEGE_CATALOG, values: { ...values(), FIRST_OWNER_EMAIL: OWNER, ...extra } }));
  it("not configured, verified at, changed since verification (seen), read from what the job recorded", async () => {
    const db = await installed();
    expect((await mailRun(db, MAIL)).email_notices).toBe("not configured");   // values in the file do not make it configured
    await db.query(`select record_mail_verification('smtp.${FIXTURE_DOMAIN}', 587, 'resend', 'sdd@${FIXTURE_DOMAIN}', repeat('a', 64), repeat('b', 32), '{"N":1024,"r":8,"p":1,"keylen":32}')`);
    const at = (await db.query<{ t: Date }>(`select mail_verified_at as t from installation_settings`)).rows[0].t;
    expect((await mailRun(db)).email_notices).toBe(`verified at ${new Date(at).toISOString()}`);
    await db.query(`select record_mail_state('verified', '2026-11-28T10:15:00Z')`);
    expect((await mailRun(db)).email_notices).toBe(`verified at ${new Date(at).toISOString()}`);
    await db.query(`select record_mail_state('changed_since_verification', '2026-11-28T10:30:00Z')`);
    const d = await mailRun(db, MAIL);
    expect(d.email_notices).toBe("changed since verification (seen 2026-11-28T10:30:00.000Z)");
    const text = diagnosticsText(d, { NOTICE_SMTP_PASSWORD: MAIL.NOTICE_SMTP_PASSWORD });
    for (const s of [`smtp.${FIXTURE_DOMAIN}`, "resend", `sdd@${FIXTURE_DOMAIN}`, "aaaa"]) expect(text).not.toContain(s);
    expect(text.includes(MAIL.NOTICE_SMTP_PASSWORD)).toBe(false);
  });
});

// T-DIST01-13 (revision v0.36, DEC-544; REQ-DIST-08; plan section 6 DIST-04): the diagnostics print the words and the time of the
// operator's upgrade report, say whether it is still the last known change, and never say which application serves.
describe("diagnostics with the operator's upgrade report (T-DIST01-13)", () => {
  const VALUES = { ...values(), FIRST_OWNER_EMAIL: OWNER };
  const FINISHED = "2027-01-02T03:04:05.000Z"; const LAST = MANIFEST.schema_version;
  const FAILED_DEPLOY = "upgrade failed to deploy; the database is upgraded, the old application keeps serving read-only";
  // the report as the installer builds it, so that a field that changes its name fails here
  const report = (over: Record<string, unknown> = {}, outcome = FAILED_DEPLOY) => ({ ...JSON.parse(JSON.stringify(buildReport({ mode: "upgrade", outcome, operator: "Op", startedAt: FINISHED, finishedAt: FINISHED,
    manifest: { ...MANIFEST, candidate: false, commit: "c" }, archiveSha256: "a", schemaVersion: LAST, values: VALUES, steps: [], checks: [] }))), recovery_flag_on: false, ...over });
  const diagWith = async (db: Awaited<ReturnType<typeof installed>>, r: Record<string, unknown> | null, manifest: typeof MANIFEST & { candidate?: boolean; candidate_number?: number } = MANIFEST) =>
    readOnly(db, (q) => diagnose(q, { manifest, migrations: RELEASE_MIGRATIONS, catalog: PRIVILEGE_CATALOG, values: VALUES, upgradeReport: r && parseUpgradeReport(JSON.stringify(r)) }));
  const LAST_KNOWN = "this report is still the last known change of the installation";
  const NOT_LAST = "this report is not the last known change of the installation: ";

  it("prints each outcome of the upgrade and of its deploy step word for word, with its finished_at, and never says what serves", async () => {
    const db = await installed();
    const outcomes = ["upgraded", FAILED_DEPLOY, "upgrade failed before apply; nothing was changed", "resume refused; nothing was changed by this run",
      "resume refused; nothing was changed by this run; run 0a1b2c3d's recovery window stays open", "upgrade failed after the push started; the database may have been changed",
      "upgrade failed verify after apply; the new application was not deployed", "upgrade stopped by an unexpected error after apply; the database may have been changed",
      ...[PRODUCTION.NOT_PROMOTED, PRODUCTION.UNVERIFIED].map((s) => `upgrade ${notServing(s)}; the database is upgraded, the recovery flag stays on until --resume`),
      "upgraded and deployed; the recovery flag is still on (S clears it in the GUI)", "upgraded and deployed; another recovery window is open; S ends it first",
      "upgraded and deployed; the entitlement file was not installed, so only the core is on: run cli.mjs entitlement FILE"];
    for (const outcome of outcomes) {
      const d = await diagWith(db, report({}, outcome));
      expect(d.upgrade_report).toEqual({ outcome, finished_at: FINISHED, last_known_change: true, statement: LAST_KNOWN });
      expect(d.serving_application).toBe(SERVING_APPLICATION);
    }
  });
  it("with no report it says that it cannot see which application serves", async () => {
    const d = await diagWith(await installed(), null);
    expect(d.upgrade_report).toBeNull();
    expect(d.serving_application).toBe("not known: diagnostics cannot see which application the hosting serves now");
  });
  it("names each condition that fails, alone and together; a report that is out of date is not refused", async () => {
    const db = await installed();
    const said = async (over: Record<string, unknown>) => { const u = (await diagWith(db, report(over))).upgrade_report!; expect(u.last_known_change).toBe(false); expect(u.outcome).toBe(FAILED_DEPLOY); return u.statement; };
    const RELEASE = "the release of the report is not the release named (1.2.3)"; const SCHEMA = `the last migration of the database (${LAST}) is not the schema version of the report`;
    const CONFIG = "the configuration digest is not the digest of the report"; const FLAG = "the recovery flag is off, not as the report left it";
    expect(await said({ release: { version: "1.2.2", candidate: false } })).toBe(NOT_LAST + RELEASE);
    expect(await said({ release: { version: "1.2.3", candidate: true, candidate_number: 4 } })).toBe(NOT_LAST + RELEASE);
    expect(await said({ schema_version: "0001" })).toBe(NOT_LAST + SCHEMA);
    expect(await said({ configuration_digest: "0".repeat(64) })).toBe(NOT_LAST + CONFIG);
    expect(await said({ recovery_flag_on: true })).toBe(NOT_LAST + FLAG);
    // a report of an older installer that lacks a field fails the condition that reads it
    const old = { release: undefined, schema_version: undefined, configuration_digest: undefined, recovery_flag_on: undefined };
    expect(await said(old)).toBe(NOT_LAST + [RELEASE, SCHEMA, CONFIG, FLAG].join("; "));
    // another candidate of the same release is another release
    const candidate = await diagWith(db, report({ release: { version: "1.2.3", candidate: true, candidate_number: 4 } }), { ...MANIFEST, candidate: true, candidate_number: 5 });
    expect(candidate.upgrade_report!.statement).toBe(`${NOT_LAST}the release of the report is not the release named (1.2.3-candidate.5)`);
  });
  it("reads the recovery flag from the database: on as the report left it, then cleared by S", async () => {
    const db = await installed(); await seed(db);
    const s = (await db.query<{ id: string }>(`select id from users where is_org_admin(id) limit 1`)).rows[0].id;
    await db.query(`select set_maintenance(true, 'upgrade', $1, gen_random_uuid())`, [s]);
    expect((await diagWith(db, report({ recovery_flag_on: true }))).upgrade_report!.statement).toBe(LAST_KNOWN);
    expect((await diagWith(db, report({ recovery_flag_on: false }))).upgrade_report!.statement).toBe(`${NOT_LAST}the recovery flag is on, not as the report left it`);
    await db.query(`select set_maintenance(false, null, $1, gen_random_uuid())`, [s]);
    expect((await diagWith(db, report({ recovery_flag_on: true }))).upgrade_report!.statement).toBe(`${NOT_LAST}the recovery flag is off, not as the report left it`);
  });
  it("refuses a file that is not an upgrade report of this installer, with the reason", () => {
    const why = (v: unknown) => { try { parseUpgradeReport(typeof v === "string" ? v : JSON.stringify(v)); } catch (e) { expect(e).toBeInstanceOf(DiagnosticsError); return (e as Error).message; } return "accepted"; };
    const lead = "diagnostics: --upgrade-report is not an upgrade report of this installer: ";
    expect(why("{no")).toBe(`${lead}the file is not JSON`);
    for (const v of [[], null, 1]) expect(why(v)).toBe(`${lead}the file does not hold one JSON object`);
    expect(why(report({ format: "cyberos/other/v1" }))).toBe(`${lead}its format is not ${REPORT_FORMAT}`);
    expect(why(report({ mode: "install" }))).toBe(`${lead}its mode is not upgrade`);
    expect(why(report({ outcome: undefined }))).toBe(`${lead}it has no outcome`);
    expect(why(report({ finished_at: null }))).toBe(`${lead}it has no finished_at`);
    expect(why(report())).toBe("accepted");
  });
  it("the text stays secret-scanned: an outcome that carries a secret is not printed", async () => {
    const d = await diagWith(await installed(), report({}, `x ${DB_PASSWORD}`));
    expect(() => diagnosticsText(d, { password: DB_PASSWORD })).toThrow(DiagnosticsError);
  });
  it("cli.mjs diagnostics --upgrade-report prints it, changes no exit code and writes nothing; a refused or absent file opens no connection", async () => {
    const signer = makeSigner(); const dir = tmp(); const a = join(dir, "sdd.tar.gz"); const archive = archiveOf(release());
    writeFileSync(a, archive);
    const { sshsig } = await import("./_release");
    writeFileSync(`${a}.sig`, sshsig(archive, signer));
    const cli = async (extra: string[]) => {
      const w = world({ applied: MIGRATIONS.map((m) => ({ version: m.slice(0, 4), name: m.slice(5) })) }); w.io.signer = signer.line;
      let stdout = ""; w.io.stdout = { write: (t: string) => { stdout += t; } };
      const code = await main(["diagnostics", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir), ...extra], w.io);
      return { code, stdout, err: w.output(), queries: w.calls.queries };
    };
    const file = join(dir, "upgrade-report.json"); writeFileSync(file, JSON.stringify(report()));
    const plain = await cli([]); const given = await cli(["--upgrade-report", file]);
    expect(given.code).toBe(plain.code);
    expect(JSON.parse(plain.stdout)).toMatchObject({ serving_application: SERVING_APPLICATION, upgrade_report: null });
    expect(JSON.parse(given.stdout)).toMatchObject({ serving_application: SERVING_APPLICATION, upgrade_report: { outcome: FAILED_DEPLOY, finished_at: FINISHED, last_known_change: false } });
    expect(given.queries.filter((q) => /^\s*(insert|update|delete|truncate)\b|set_maintenance/i.test(q))).toEqual([]);
    const other = join(dir, "other.json"); writeFileSync(other, JSON.stringify(report({ mode: "restore" })));
    const refused = await cli(["--upgrade-report", other]);
    expect([refused.code, refused.stdout, refused.queries]).toEqual([1, "", []]);
    expect(refused.err).toContain("failed: diagnostics: --upgrade-report is not an upgrade report of this installer: its mode is not upgrade");
    const absent = await cli(["--upgrade-report", join(dir, "absent.json")]);
    expect([absent.code, absent.stdout, absent.queries]).toEqual([1, "", []]);
    expect(absent.err).toContain("refused: the file of --upgrade-report cannot be read");
  });
  it("only diagnostics take --upgrade-report", async () => {
    const w = world();
    expect(await main(["install", "--archive", "a", "--signature", "s", "--operator", "Op", "--upgrade-report", "r.json"], w.io)).toBe(2);
  });
});
