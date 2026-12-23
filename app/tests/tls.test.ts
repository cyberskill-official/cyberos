// T-SEC01-03 — AC-40 encrypted, verified database connections (REQ-SEC-04; ADR-008 §3).
// 1. Helper (scripts/pg-connect.mjs): toward a non-localhost host, TLS disabled or a non-verifying sslmode/option is
//    refused before any connection; localhost and in-process PGlite are exempt.
// 2. Local TLS rehearsal (needs the openssl CLI): a fake Postgres server presents a certificate for
//    db.fake-staging.test signed by CA A. With a pinned CA that did not sign it (CA B), or a wrong host name, the
//    connection fails at the TLS handshake and is never retried without TLS; with CA A the handshake succeeds; a server
//    that refuses TLS is not retried in plaintext.
// 3. Remote (STAGING_DATABASE_URL set): the pinned CA connects and the client socket is TLS verified against it; a CA that did not sign the staging certificate
//    fails to connect; non-verifying settings are refused before connecting.
// 4. Source check: no `pg` client opened outside the helper, no `rejectUnauthorized: false` and no non-verifying sslmode
//    in app/ and sdd/tools, no direct Postgres client in app/src.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync, rmSync } from "node:fs";
import { createServer, Socket, type Server } from "node:net";
import { TLSSocket, rootCertificates } from "node:tls";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { CONNECT_TIMEOUT_MS, DEFAULT_CA_FILE, InsecureConnectionError, connectClient, connectPool, isLocalHost, pgConfig } from "../scripts/pg-connect.mjs";
import { open } from "./db";

const REMOTE_HOST_URL = "postgresql://postgres.abcdefghijklmnopqrst:pw@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres";
const PEM = "-----BEGIN CERTIFICATE-----\nMIIBfake\n-----END CERTIFICATE-----\n";
const off = { rejectUnauthorized: false };

describe("AC-40 helper: refused before connecting, localhost and PGlite exempt", () => {
  it.each(["disable", "allow", "prefer", "require", "no-verify", "verify-ca"])("sslmode=%s toward a non-localhost host is refused", (mode) => {
    expect(() => pgConfig(`${REMOTE_HOST_URL}?sslmode=${mode}`, { ca: PEM })).toThrow(InsecureConnectionError);
  });
  it("TLS switched off or verification disabled by option is refused; so is ssl=false in the URL and a custom identity check", () => {
    expect(() => pgConfig(REMOTE_HOST_URL, { ca: PEM, ssl: false as never })).toThrow(/ssl option false/);
    expect(() => pgConfig(REMOTE_HOST_URL, { ca: PEM, ssl: off })).toThrow(/rejectUnauthorized is false/);
    expect(() => pgConfig(`${REMOTE_HOST_URL}?ssl=false`, { ca: PEM })).toThrow(/ssl disabled/);
    expect(() => pgConfig(REMOTE_HOST_URL, { ca: PEM, ssl: { checkServerIdentity: () => undefined } })).toThrow(/checkServerIdentity/);
    expect(() => connectPool(REMOTE_HOST_URL, { ca: PEM, ssl: off })).toThrow(InsecureConnectionError);   // refused before a pool exists
  });
  it("a missing pinned CA file fails closed (no fallback to an unverified connection)", () => {
    expect(() => pgConfig(REMOTE_HOST_URL, { caFile: join(tmpdir(), "no-such-ca.crt") })).toThrow(/pinned CA file not found/);
    expect(DEFAULT_CA_FILE).toMatch(/app[\\/]supabase[\\/]prod-ca-2021\.crt$/);
  });
  it("verify-full: TLS with the pinned CA and rejectUnauthorized, and no URL parameter can override it in pg", () => {
    for (const url of [REMOTE_HOST_URL, `${REMOTE_HOST_URL}?sslmode=verify-full&sslrootcert=/tmp/x.crt`]) {
      const cfg = pgConfig(url, { ca: PEM, max: 3 });
      expect(cfg.ssl).toEqual({ ca: PEM, rejectUnauthorized: true });
      expect(cfg.connectionString).not.toMatch(/ssl/);
      const client = connectClient(url, { ca: PEM }) as unknown as { connectionParameters: { ssl: unknown; host: string } };
      expect(client.connectionParameters.ssl).toEqual({ ca: PEM, rejectUnauthorized: true });   // what pg will actually use
      expect(client.connectionParameters.host).toBe("aws-0-ap-southeast-1.pooler.supabase.com");
    }
  });
  it("a connection timeout is always set (30 s unless the caller passes one), so a silent server cannot hang the installer", () => {
    expect(CONNECT_TIMEOUT_MS).toBe(30000);
    expect(pgConfig(REMOTE_HOST_URL, { ca: PEM }).connectionTimeoutMillis).toBe(30000);
    expect(pgConfig("postgresql://u:p@localhost:54322/postgres").connectionTimeoutMillis).toBe(30000);
    expect(pgConfig(REMOTE_HOST_URL, { ca: PEM, connectionTimeoutMillis: 15000 }).connectionTimeoutMillis).toBe(15000);
    const client = connectClient(REMOTE_HOST_URL, { ca: PEM }) as unknown as { _connectionTimeoutMillis: number };
    expect(client._connectionTimeoutMillis).toBe(30000);   // what pg will actually use
  });
  it("localhost is exempt (no TLS required), with or without sslmode", () => {
    for (const h of ["localhost", "127.0.0.1", "[::1]"]) {
      expect(isLocalHost(new URL(`postgresql://u:p@${h}:54322/postgres`).hostname)).toBe(true);
      expect(pgConfig(`postgresql://u:p@${h}:54322/postgres`).ssl).toBe(false);
      expect(() => pgConfig(`postgresql://u:p@${h}:54322/postgres?sslmode=disable`)).not.toThrow();
    }
    expect(isLocalHost("db.abcdefghijklmnopqrst.supabase.co")).toBe(false);
    expect(() => pgConfig("postgresql://u:p@localhost.evil.example:5432/postgres?sslmode=disable", { ca: PEM })).toThrow(InsecureConnectionError);
  });
  it.skipIf(!!process.env.STAGING_DATABASE_URL)("PGlite (in-process) opens no network connection: exempt", async () => {
    const db = await open();
    expect((await db.query<{ ok: number }>("select 1 as ok")).rows[0].ok).toBe(1);
  });
});

// ---------- 2. local TLS rehearsal ----------
const hasOpenssl = (() => { try { execFileSync("openssl", ["version"], { stdio: "ignore" }); return true; } catch { return false; } })();
describe.skipIf(!hasOpenssl)("AC-40 local TLS rehearsal: unverifiable certificate fails, never retried without TLS", () => {
  let dir = ""; let caA = ""; let caB = ""; let key = ""; let cert = "";
  const stats = { connections: 0, sslRequests: 0, plaintext: 0, handshakes: 0 };
  let mode: "tls" | "refuse" = "tls";
  let server: Server; let port = 0;
  // Every connection the fake server accepts resolves one of these when its socket has closed (REC-AUDIT-004 F-115).
  const serverClosed: Array<Promise<void>> = [];
  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "tls-rehearsal-"));
    const ossl = (...a: string[]) => execFileSync("openssl", a, { cwd: dir, stdio: "ignore" });
    for (const ca of ["caA", "caB"]) ossl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", `${ca}.key`, "-out", `${ca}.crt`, "-days", "2", "-subj", `/CN=Test ${ca}`);
    ossl("req", "-newkey", "rsa:2048", "-nodes", "-keyout", "srv.key", "-out", "srv.csr", "-subj", "/CN=db.fake-staging.test");
    writeFileSync(join(dir, "ext.cnf"), "subjectAltName=DNS:db.fake-staging.test\n");
    ossl("x509", "-req", "-in", "srv.csr", "-CA", "caA.crt", "-CAkey", "caA.key", "-CAcreateserial", "-out", "srv.crt", "-days", "2", "-extfile", "ext.cnf");
    [caA, caB, key, cert] = ["caA.crt", "caB.crt", "srv.key", "srv.crt"].map((f) => readFileSync(join(dir, f), "utf8"));
    server = createServer((sock) => {
      stats.connections++;
      serverClosed.push(new Promise<void>((r) => sock.once("close", () => r())));
      sock.on("error", () => {});
      sock.once("data", (buf) => {
        if (buf.length >= 8 && buf.readInt32BE(4) === 80877103) {             // SSLRequest
          stats.sslRequests++;
          if (mode === "refuse") { sock.end("N"); return; }
          sock.write("S");
          const t = new TLSSocket(sock, { isServer: true, key, cert });
          t.on("secure", () => { stats.handshakes++; t.end(); });
          t.on("error", () => {});
          t.resume();   // a stream that nobody reads never gives its end, so this socket would stay open (Node 26, or TLS 1.2 on Node 24)
        } else { stats.plaintext++; sock.end(); }                            // a plaintext startup message
      });
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
    port = (server.address() as { port: number }).port;
  });
  afterAll(() => { server?.close(); if (dir) rmSync(dir, { recursive: true, force: true }); });

  // pg resolves and dials the host itself; this stream sends the dial to the local fake server while TLS still checks
  // the certificate against the non-localhost name in the URL.
  // Every stream pg asks for is recorded, so a second connection (a retry, with or without TLS) is counted on the client side too.
  const streams: Socket[] = [];
  const toFake = () => { const s = new Socket(); streams.push(s); const dial = s.connect.bind(s) as (p: number, h: string) => Socket; (s as unknown as { connect: () => Socket }).connect = () => dial(port, "127.0.0.1"); return s; };
  const closed = (s: Socket) => new Promise<void>((r) => { if (s.closed) r(); else s.once("close", () => r()); });
  const attempt = async (host: string, ca: string) => {
    const before = { ...stats }; const firstStream = streams.length; const firstServer = serverClosed.length;
    const c = connectClient(`postgresql://u:p@${host}:5432/postgres`, { ca, stream: toFake as never, connectionTimeoutMillis: 5000 });
    const err = await c.connect().then(() => null, (e: Error & { code?: string }) => e);
    await c.end().catch(() => {});
    // The end of the attempt is a signal, not a timing window (F-115): the client has ended, so it opens nothing more; every
    // stream it asked for is closed; and the server has seen each of its connections close, so its counts are final.
    await Promise.all(streams.slice(firstStream).map(closed));
    await Promise.all(serverClosed.slice(firstServer));
    return { err, delta: { streams: streams.length - firstStream, connections: stats.connections - before.connections, sslRequests: stats.sslRequests - before.sslRequests,
      plaintext: stats.plaintext - before.plaintext, handshakes: stats.handshakes - before.handshakes } };
  };

  it("pinned CA that did not sign the certificate: the TLS handshake fails, one attempt, no plaintext retry", async () => {
    mode = "tls";
    const { err, delta } = await attempt("db.fake-staging.test", caB);
    expect(err?.message ?? "").toMatch(/self[- ]signed|unable to (get|verify)|certificate/i);
    expect(delta).toEqual({ streams: 1, connections: 1, sslRequests: 1, plaintext: 0, handshakes: 0 });
  });
  it("certificate for another host name: fails (verify-full checks the name), no retry", async () => {
    mode = "tls";
    const { err, delta } = await attempt("other.fake-staging.test", caA);
    expect(err?.message ?? "").toMatch(/altnames|hostname|does not match/i);
    expect(delta).toEqual({ streams: 1, connections: 1, sslRequests: 1, plaintext: 0, handshakes: 0 });
  });
  it("control: with the CA that signed it the handshake succeeds (the failure above is the verification)", async () => {
    mode = "tls";
    const { err, delta } = await attempt("db.fake-staging.test", caA);
    expect(delta.handshakes).toBe(1);
    expect(err?.message ?? "").not.toMatch(/certificate|altnames/i);   // the fake server then hangs up
  });
  it("a server that refuses TLS: the connection fails and is not retried in plaintext", async () => {
    mode = "refuse";
    const { err, delta } = await attempt("db.fake-staging.test", caA);
    expect(err?.message ?? "").toMatch(/does not support SSL/);
    expect(delta).toEqual({ streams: 1, connections: 1, sslRequests: 1, plaintext: 0, handshakes: 0 });
  });
});

// ---------- 3. remote (staging) ----------
const STAGING = process.env.STAGING_DATABASE_URL;
describe.skipIf(!STAGING)("AC-40 remote: the staging host", () => {
  // The staging URL is the Supavisor pooler: TLS ends at the pooler, so pg_stat_ssl (the pooler→Postgres session) says
  // nothing about this hop (PRG-280, tls-remote-pooler). The client's own socket is checked instead.
  it("with the pinned Supabase CA: connects, and the client's socket is TLS verified against that CA", async () => {
    const c = connectClient(STAGING!);
    await c.connect();
    try {
      expect((await c.query<{ one: number }>("select 1 as one")).rows[0].one).toBe(1);
      const stream = (c as unknown as { connection: { stream: unknown } }).connection.stream;
      expect(stream).toBeInstanceOf(TLSSocket);
      const tls = stream as TLSSocket;
      expect(tls.encrypted).toBe(true);
      expect(tls.authorized).toBe(true);
      let cert = tls.getPeerCertificate(true);
      while (cert.issuerCertificate && cert.issuerCertificate !== cert) cert = cert.issuerCertificate;
      expect(cert.subject.CN).toBe("Supabase Root 2021 CA");
    } finally { await c.end(); }
  });
  it("with a CA that did not sign the staging certificate: fails to connect (no retry without verification)", async () => {
    const wrong = rootCertificates.find((c) => !/Supabase/i.test(c))!;
    const c = connectClient(STAGING!, { ca: wrong, connectionTimeoutMillis: 10_000 });
    await expect(c.connect()).rejects.toThrow(/self[- ]signed|unable to (get|verify)|certificate/i);
    await c.end().catch(() => {});
  });
  it("TLS disabled or not verified toward the staging host: refused before connecting", () => {
    const u = new URL(STAGING!);
    for (const mode of ["disable", "require", "no-verify"]) { u.searchParams.set("sslmode", mode); expect(() => pgConfig(u.toString())).toThrow(InsecureConnectionError); }
    u.searchParams.delete("sslmode");
    expect(() => pgConfig(u.toString(), { ssl: off })).toThrow(InsecureConnectionError);
  });
});

// ---------- 4. source check ----------
describe("AC-40 source check (app/ and sdd/tools)", () => {
  const APP = join(__dirname, "..");
  const TOOLS = join(APP, "..", "sdd", "tools");
  const SKIP_DIRS = new Set(["node_modules", ".git", "reports", "__pycache__"]);
  const TEXT = /\.(ts|tsx|mts|cts|js|mjs|cjs|json|toml|ya?ml|sh|py|sql|md|example|txt)$|^\.env\.example$/;
  // Parallel tests (slice_proof_harness) create and delete temp folders under app/: a path listed
  // here may vanish before it is stat'ed or read, so ENOENT means "gone, nothing to scan".
  const gone = <T>(fn: () => T, absent: T): T => {
    try { return fn(); } catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return absent; throw e; }
  };
  const walk = (dir: string): string[] => gone(() => readdirSync(dir), [] as string[]).flatMap((f) => {
    const p = join(dir, f);
    if (gone(() => statSync(p).isDirectory(), false)) return SKIP_DIRS.has(f) || f.startsWith(".next") ? [] : walk(p);
    return TEXT.test(f) && f !== "package-lock.json" ? [p] : [];
  });
  const rel = (p: string) => relative(join(APP, ".."), p).split("\\").join("/");
  const files = [...walk(APP), ...walk(TOOLS)];
  const HELPER = new Set(["app/installer/pg-connect.mjs", "app/installer/pg-connect.d.mts"]);   // scripts/ re-exports it
  const THIS = "app/tests/tls.test.ts";   // states the refused settings on purpose (section 1)
  const scan = (re: RegExp, keep: (f: string) => boolean) =>
    files.filter((p) => keep(rel(p))).flatMap((p) => gone(() => readFileSync(p, "utf8"), "").split("\n").map((l, i) => [l, i] as const)
      .filter(([l]) => re.test(l)).map(([, i]) => `${rel(p)}:${i + 1}`));

  it("scans the expected trees", () => {
    expect(files.map(rel)).toEqual(expect.arrayContaining(["app/tests/db.ts", "app/scripts/readonly-checks.mjs", "app/scripts/pg-connect.mjs", "app/installer/pg-connect.mjs"]));
    expect(files.some((p) => rel(p).startsWith("sdd/tools/"))).toBe(true);
  });
  it("no `rejectUnauthorized: false` anywhere", () => {
    expect(scan(/rejectUnauthorized\s*:\s*false/, (f) => f !== THIS)).toEqual([]);
  });
  it("no non-verifying sslmode anywhere", () => {
    expect(scan(/sslmode\s*[=:]\s*["']?(disable|allow|prefer|require|no-verify|verify-ca)\b/i, (f) => f !== THIS)).toEqual([]);
  });
  it("no `pg` client or pool opened outside the helper", () => {
    const outside = (f: string) => !HELPER.has(f);
    expect(scan(/\bnew\s+(?:pg\.)?(?:Client|Pool)\s*\(/, outside)).toEqual([]);
    expect(scan(/^\s*import\s+(?!type\b)[^;]*\bfrom\s+["']pg["']|require\(\s*["']pg["']\s*\)/, outside)).toEqual([]);
  });
  it("no direct Postgres client in app/src (the runtime talks to the database only through supabase-js over HTTPS)", () => {
    expect(scan(/(?:from\s+|require\(\s*|import\(\s*)["'](?:pg|postgres|pg-promise|@electric-sql\/pglite|@neondatabase\/serverless|@vercel\/postgres)["']/, (f) => f.startsWith("app/src/"))).toEqual([]);
  });
});
