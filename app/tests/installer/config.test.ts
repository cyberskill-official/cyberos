// Installer configuration (T-DIST01-04; AC-DIST-05 configuration part, REQ-DIST-05): every value is required and has no
// default; each missing or invalid value is named and stops the run; the values are verified (HTTPS origin, keys accepted,
// database over verified TLS, email inside the sign-in domain); no secret reaches stdout or stderr. The installer agrees
// with the application's own configuration module (T-DIST01-01) on every value they share.
import { chmodSync, existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CYBEROS_RELEASE, entitlementEndpoint, entitlementEndpointState, installationConfig, releaseFeed, releaseFeedState, runningRelease } from "@/config/installation";
import { main } from "../../installer/cli.mjs";
import { ConfigError, FEED_GROUP, FIELDS, OPTIONAL_GROUP, isReservedName, loadConfig, parseConfigFile, readConfigFile, secretValues, verifyConfig } from "../../installer/config.mjs";
import { secretsIn } from "./_secrets";
import { archiveOf, makeSigner, release, sshsig } from "./_release";
import { DB_PASSWORD, SECRET_NAMES, configFile, hideAlso, hideSecrets, jwt, scanReports, tmp, values, world, FIXTURE_DOMAIN } from "./_world";

const REQUIRED = FIELDS.filter((f) => !f.optional);
const NOTICE = ["NOTICE_SMTP_HOST", "NOTICE_SMTP_PORT", "NOTICE_SMTP_USER", "NOTICE_SMTP_PASSWORD", "NOTICE_FROM"];
const MAIL = { NOTICE_SMTP_HOST: `smtp.${FIXTURE_DOMAIN}`, NOTICE_SMTP_PORT: "587", NOTICE_SMTP_USER: "resend", NOTICE_SMTP_PASSWORD: "pppppppp", NOTICE_FROM: `sdd@${FIXTURE_DOMAIN}` };
hideAlso({ "mail password": MAIL.NOTICE_SMTP_PASSWORD });

async function problems(p: Promise<unknown>): Promise<string[]> {
  try { await p; } catch (e) { if (e instanceof ConfigError) return e.message.split("; "); throw e; }
  return [];
}

describe("every value is required, with no default", () => {
  it("lists exactly the installation values and the installer's own", () => {
    expect(FIELDS.map((f) => f.name)).toEqual([
      "APP_ORIGIN", "GOOGLE_WORKSPACE_DOMAIN", "ORGANIZATION_NAME", "FIRST_OWNER_EMAIL", "NEXT_PUBLIC_SUPABASE_URL",
      "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY", "SDD_DATABASE_URL", "SDD_DATABASE_CA_FILE",
      "GOOGLE_OAUTH_CLIENT_ID", "GOOGLE_OAUTH_CLIENT_SECRET", "VERCEL_TOKEN", "VERCEL_ORG_ID", "VERCEL_PROJECT_ID",
      "NOTICE_SMTP_HOST", "NOTICE_SMTP_PORT", "NOTICE_SMTP_USER", "NOTICE_SMTP_PASSWORD", "NOTICE_FROM", "ENTITLEMENT_ENDPOINT",
      "RELEASE_FEED", "RELEASE_FEED_TOKEN"]);
    expect(FIELDS.filter((f) => f.optional).map((f) => f.name)).toEqual([...NOTICE, "ENTITLEMENT_ENDPOINT", "RELEASE_FEED", "RELEASE_FEED_TOKEN"]);
    expect(FEED_GROUP).toEqual(["RELEASE_FEED", "RELEASE_FEED_TOKEN"]);
    expect(OPTIONAL_GROUP).toEqual(NOTICE);   // only these five go together
    expect(FIELDS.filter((f) => f.secret).map((f) => f.name)).toEqual([...SECRET_NAMES, "NOTICE_SMTP_PASSWORD", "RELEASE_FEED_TOKEN"]);
  });
  it("accepts the full set", async () => {
    expect(await problems(loadConfig({ file: values() }))).toEqual([]);
  });
  it.each(REQUIRED.map((f) => f.name))("names %s when it is missing (and when it is blank)", async (name) => {
    const v = values();
    delete v[name];
    expect((await problems(loadConfig({ file: v }))).some((p) => p.includes(`${name} is not set`))).toBe(true);
    expect((await problems(loadConfig({ file: { ...values(), [name]: "   " } }))).some((p) => p.includes(`${name} is not set`))).toBe(true);
  });
  it("names every missing value at once, not only the first", async () => {
    expect(await problems(loadConfig({}))).toHaveLength(REQUIRED.length);
  });
  it("asks for a missing value when a terminal is there, and takes the answer", async () => {
    const v = values();
    delete v.ORGANIZATION_NAME;
    const asked: string[] = [];
    const got = await loadConfig({ file: v, ask: async (f) => { asked.push(f.name); return "Asked Organization"; } });
    expect(asked).toEqual(["ORGANIZATION_NAME"]);
    expect(got.ORGANIZATION_NAME).toBe("Asked Organization");
  });
  it("reads from the environment, and refuses a value set differently in the file and the environment", async () => {
    expect(await problems(loadConfig({ env: values() }))).toEqual([]);
    const p = await problems(loadConfig({ file: values(), env: { APP_ORIGIN: `https://other.${FIXTURE_DOMAIN}` } }));
    expect(p).toEqual(["configuration: APP_ORIGIN is set in both the file and the environment, differently"]);
  });
});

describe("the release feed of the update check (T-ENT01-04; ADR-018 point 7; REQ-CH-08)", () => {
  const TOKEN = ["grant", "token", "value"].join("-");   // built at runtime: no key-like literal in the source
  const FEED = `https://registry.${FIXTURE_DOMAIN}/releases/cyberos`;
  const BAD = [`http://registry.${FIXTURE_DOMAIN}/releases/cyberos`, `https://registry.${FIXTURE_DOMAIN}`, `https://registry.${FIXTURE_DOMAIN}/`, `${FEED}/`, `${FEED}?a=1`, `${FEED}#a`,
    `https://user:word@registry.${FIXTURE_DOMAIN}/releases`, `https://registry.${FIXTURE_DOMAIN}/Releases`, `https://registry.${FIXTURE_DOMAIN}/a%2Fb`, `https://registry.${FIXTURE_DOMAIN}/${"a".repeat(256)}`, "not an address"];
  it("is optional, both values or none, never asked for; the token is a secret of the output filter", async () => {
    const asked: string[] = [];
    const none = await loadConfig({ file: values(), ask: async (f) => { asked.push(f.name); return ""; } });
    expect([asked, "RELEASE_FEED" in none, "RELEASE_FEED_TOKEN" in none]).toEqual([[], false, false]);
    const both = await loadConfig({ file: { ...values(), RELEASE_FEED: FEED, RELEASE_FEED_TOKEN: TOKEN } });
    expect([both.RELEASE_FEED, both.RELEASE_FEED_TOKEN]).toEqual([FEED, TOKEN]);
    expect(secretValues(both)).toContain(TOKEN);
    expect(await problems(loadConfig({ file: { ...values(), RELEASE_FEED: FEED } }))).toEqual([expect.stringMatching(/RELEASE_FEED_TOKEN is not set \(RELEASE_FEED and RELEASE_FEED_TOKEN are set together or not at all/)]);
    expect(await problems(loadConfig({ file: { ...values(), RELEASE_FEED_TOKEN: TOKEN } }))).toEqual([expect.stringMatching(/RELEASE_FEED is not set/)]);
  });
  it("the installer and the application accept and refuse the same values, by name and with no echo", async () => {
    expect(releaseFeed({ RELEASE_FEED: FEED, RELEASE_FEED_TOKEN: TOKEN })).toEqual({ origin: new URL(FEED).origin, repository: "releases/cyberos", token: TOKEN });
    expect(releaseFeedState({ RELEASE_FEED: FEED, RELEASE_FEED_TOKEN: TOKEN })).toBe("set");
    for (const v of BAD) {
      const p = await problems(loadConfig({ file: { ...values(), RELEASE_FEED: v, RELEASE_FEED_TOKEN: TOKEN } }));
      expect(p, v).toEqual([expect.stringMatching(/^configuration: RELEASE_FEED is malformed/)]);
      expect(p[0]).not.toContain(v);
      expect(() => releaseFeed({ RELEASE_FEED: v, RELEASE_FEED_TOKEN: TOKEN }), v).toThrow(/RELEASE_FEED is malformed/);
      expect(releaseFeedState({ RELEASE_FEED: v, RELEASE_FEED_TOKEN: TOKEN }), v).toBe("malformed");
    }
    for (const t of ["short", `${TOKEN} two`, "a".repeat(2001)]) {
      const p = await problems(loadConfig({ file: { ...values(), RELEASE_FEED: FEED, RELEASE_FEED_TOKEN: t } }));
      expect(p, t.slice(0, 20)).toEqual([expect.stringMatching(/RELEASE_FEED_TOKEN is malformed/)]);
      expect(p[0]).not.toContain(t);
      expect(() => releaseFeed({ RELEASE_FEED: FEED, RELEASE_FEED_TOKEN: t })).toThrow(/RELEASE_FEED_TOKEN is malformed/);
    }
    for (const env of [{}, { RELEASE_FEED: " ", RELEASE_FEED_TOKEN: "" }]) expect([releaseFeed(env), releaseFeedState(env)]).toEqual([null, "not_set"]);
    for (const env of [{ RELEASE_FEED: FEED }, { RELEASE_FEED_TOKEN: TOKEN }]) expect(releaseFeedState(env)).toBe("malformed");
    expect(await problems(loadConfig({ file: { ...values(), RELEASE_FEED: "https://registry.example.org/releases", RELEASE_FEED_TOKEN: TOKEN } }))).toEqual([expect.stringMatching(/RELEASE_FEED is a reserved example name/)]);
  });
  it("CYBEROS_RELEASE is no value of the configuration file: the installer writes it from the release (ADR-009 point 2; tests/installer/release_env.test.ts)", () => {
    expect(FIELDS.map((f) => f.name)).not.toContain(CYBEROS_RELEASE);
    for (const v of ["2027.1.1", "2026.12.408", "2026.12.408-candidate.2"]) expect(runningRelease({ CYBEROS_RELEASE: v })).toBe(v);
    for (const v of [undefined, "", "latest", "v2027.1.1", "2027.01.1", "2027.13.1", "2027.1.0", "2027.1.1 <b>"]) expect(runningRelease({ CYBEROS_RELEASE: v }), String(v)).toBeNull();
  });
});

describe("the address of the entitlement endpoint (T-ENT01-03; ADR-018 point 6; REQ-UPD-03)", () => {
  const GOOD = [`https://entitlement.${FIXTURE_DOMAIN}`, `https://entitlement.${FIXTURE_DOMAIN}:8443/issuer/`];
  const BAD = [`http://entitlement.${FIXTURE_DOMAIN}`, "not an address", `https://user:word@entitlement.${FIXTURE_DOMAIN}`, `https://entitlement.${FIXTURE_DOMAIN}/?a=1`, `https://entitlement.${FIXTURE_DOMAIN}/#a`];
  it("is optional and on its own: not asked for, no default, and set without the NOTICE_ values", async () => {
    const asked: string[] = [];
    expect(await loadConfig({ file: values(), ask: async (f) => { asked.push(f.name); return ""; } })).not.toHaveProperty("ENTITLEMENT_ENDPOINT");
    expect(asked).toEqual([]);
    expect((await loadConfig({ file: { ...values(), ENTITLEMENT_ENDPOINT: GOOD[0] } })).ENTITLEMENT_ENDPOINT).toBe(GOOD[0]);
    expect((await loadConfig({ file: { ...values(), ...MAIL } })).NOTICE_FROM).toBe(MAIL.NOTICE_FROM);
  });
  it("the installer and the application accept and refuse the same forms, by name and with no echo; the reserved example names are the installer's (the next test)", async () => {
    for (const v of GOOD) {
      expect((await loadConfig({ env: { ...values(), ENTITLEMENT_ENDPOINT: v } })).ENTITLEMENT_ENDPOINT, v).toBe(v);
      expect(entitlementEndpoint({ ENTITLEMENT_ENDPOINT: v })?.href, v).toBe(new URL(v).href);
      expect(entitlementEndpointState({ ENTITLEMENT_ENDPOINT: v })).toBe("set");
    }
    for (const v of BAD) {
      const p = await problems(loadConfig({ file: { ...values(), ENTITLEMENT_ENDPOINT: v } }));
      expect(p, v).toEqual([expect.stringMatching(/ENTITLEMENT_ENDPOINT is malformed \(the issuer's entitlement endpoint, an https address/)]);
      expect(p[0]).not.toContain(v);
      expect(() => entitlementEndpoint({ ENTITLEMENT_ENDPOINT: v }), v).toThrow(/ENTITLEMENT_ENDPOINT is malformed/);
      expect(entitlementEndpointState({ ENTITLEMENT_ENDPOINT: v }), v).toBe("malformed");
    }
    for (const env of [{}, { ENTITLEMENT_ENDPOINT: "  " }]) expect(entitlementEndpointState(env)).toBe("not_set");
  });
  it("the installer also refuses a reserved example name, which the application takes", async () => {
    expect(await problems(loadConfig({ file: { ...values(), ENTITLEMENT_ENDPOINT: "https://entitlement.example.org/" } }))).toEqual([expect.stringMatching(/ENTITLEMENT_ENDPOINT is a reserved example name/)]);
    expect(entitlementEndpointState({ ENTITLEMENT_ENDPOINT: "https://entitlement.example.org/" })).toBe("set");
  });
});

describe("the email-notice values (T-DAY01-06; REQ-DIST-05, ADR-012 point 5)", () => {
  it("are optional: none, or all five; never asked for on a terminal", async () => {
    const asked: string[] = [];
    expect(Object.keys(await loadConfig({ file: values(), ask: async (f) => { asked.push(f.name); return ""; } }))).not.toContain("NOTICE_SMTP_HOST");
    expect(asked).toEqual([]);
    const got = await loadConfig({ file: { ...values(), ...MAIL } });
    expect(Object.entries(MAIL).filter(([k, v]) => got[k] !== v).map(([k]) => k)).toEqual([]);
  });
  it("some without the others: each missing one is named", async () => {
    const { NOTICE_SMTP_USER: _u, NOTICE_FROM: _f, ...three } = MAIL;
    const p = await problems(loadConfig({ file: { ...values(), ...three } }));
    expect(p.map((x) => x.replace(/^configuration: /, "").split(" ")[0])).toEqual(["NOTICE_SMTP_USER", "NOTICE_FROM"]);
    expect(p.join("; ")).toMatch(/set together or not at all/);
  });
  it("host, port, user and sender are trimmed; the password is kept exactly as configured, and never printed in a problem", async () => {
    const file = parseConfigFile(Object.entries({ ...values(), ...MAIL, NOTICE_SMTP_HOST: `  smtp.${FIXTURE_DOMAIN} `, NOTICE_SMTP_PORT: " 465 ", NOTICE_SMTP_PASSWORD: '"  pppppppp  "' })
      .map(([k, v]) => `${k}=${v}`).join("\n"));
    const got = await loadConfig({ file });
    expect([got.NOTICE_SMTP_HOST, got.NOTICE_SMTP_PORT, got.NOTICE_SMTP_PASSWORD === "  pppppppp  "]).toEqual([`smtp.${FIXTURE_DOMAIN}`, "465", true]);
    expect((await loadConfig({ env: { ...values(), ...MAIL, NOTICE_SMTP_PASSWORD: " pppppppp " } })).NOTICE_SMTP_PASSWORD === " pppppppp ").toBe(true);
    const bad = await problems(loadConfig({ file: { ...values(), ...MAIL, NOTICE_SMTP_PORT: "25", NOTICE_SMTP_PASSWORD: "pp\npp", NOTICE_FROM: "not-an-address" } }));
    expect(bad.map((x) => x.replace(/^configuration: /, "").split(" ")[0])).toEqual(["NOTICE_SMTP_PORT", "NOTICE_SMTP_PASSWORD", "NOTICE_FROM"]);
    expect(bad.join("; ").includes("pp\npp")).toBe(false);
  });
});

describe("each malformed value is named", () => {
  const cases: [string, string][] = [
    ["APP_ORIGIN", `http://sdd.${FIXTURE_DOMAIN}`], ["APP_ORIGIN", `https://sdd.${FIXTURE_DOMAIN}/path`], ["APP_ORIGIN", `https://u:p@sdd.${FIXTURE_DOMAIN}`],
    ["GOOGLE_WORKSPACE_DOMAIN", "nodotdomain"], ["GOOGLE_WORKSPACE_DOMAIN", `-bad.${FIXTURE_DOMAIN}`],
    ["ORGANIZATION_NAME", "Line\nbreak"], ["ORGANIZATION_NAME", "x".repeat(201)],
    ["FIRST_OWNER_EMAIL", "owner@other.example"], ["FIRST_OWNER_EMAIL", "not-an-email"], ["FIRST_OWNER_EMAIL", `.owner@${FIXTURE_DOMAIN}`],
    ["NEXT_PUBLIC_SUPABASE_URL", "http://abcdefghijklmnopqrst.supabase.co"],
    ["NEXT_PUBLIC_SUPABASE_ANON_KEY", jwt({ role: "service_role" })], ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_secret_abcdefghijkl"], ["NEXT_PUBLIC_SUPABASE_ANON_KEY", "nonsense"],
    ["SUPABASE_SERVICE_ROLE_KEY", jwt({ role: "anon" })], ["SUPABASE_SERVICE_ROLE_KEY", "sb_publishable_abcdefghijkl"],
    ["SDD_DATABASE_URL", `mysql://u:${DB_PASSWORD}@db.${FIXTURE_DOMAIN}/x`], ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@localhost:5432/postgres`],
    ["SDD_DATABASE_URL", `postgresql://postgres@db.${FIXTURE_DOMAIN}/postgres`],
    ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@127.0.0.2:5432/postgres`], ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@0.0.0.0:5432/postgres`],
    ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@127.1:5432/postgres`], ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@0x7f.1:5432/postgres`],
    ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@0x7f000001:5432/postgres`], ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@[::127.0.0.1]:5432/postgres`],
    ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@localhost.:5432/postgres`], ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@[::ffff:127.0.0.1]:5432/postgres`],
    ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@db.${FIXTURE_DOMAIN}/postgres?host=127.0.0.2`], ["SDD_DATABASE_URL", `postgresql://u%zz:${DB_PASSWORD}@db.${FIXTURE_DOMAIN}/postgres`], ["SDD_DATABASE_URL", `postgresql://u:${DB_PASSWORD}@db.${FIXTURE_DOMAIN}/postgres?sslmode=` + "prefer"],
    ["SDD_DATABASE_CA_FILE", "/nonexistent/ca.pem"], ["SDD_DATABASE_CA_FILE", join(__dirname, "config.test.ts")],
    ["GOOGLE_OAUTH_CLIENT_ID", "client-id"], ["GOOGLE_OAUTH_CLIENT_SECRET", "has a space"],
  ];
  // the title names the case by number, never by value: a test report is stored as evidence and secret-scanned, and a
  // fixture shaped like a key (a JWT) in a title would read as a leaked credential
  it.each(cases)("%s, malformed case %#", async (name, value) => {
    const p = await problems(loadConfig({ file: { ...values(), [name]: value } }));
    expect(secretsIn(p.join(" "), value.length >= 4 ? { "tested value": value } : {})).toEqual([]);
    expect(p.some((x) => x.includes(`${name} is malformed`))).toBe(true);
  });
  // the cases above carry a 12-character password, so each is refused by its own rule, not the length rule; without its
  // trigger the same URL is accepted (review L1 of PR #373)
  it("accepts each SDD_DATABASE_URL case above without its trigger", () => {
    const check = FIELDS.find((f) => f.name === "SDD_DATABASE_URL")!.check;
    const refused = [`postgresql://u:${DB_PASSWORD}@db.${FIXTURE_DOMAIN}:5432/postgres`, `postgresql://u:${DB_PASSWORD}@db.${FIXTURE_DOMAIN}/postgres`,
      `postgresql://u:${DB_PASSWORD}@db.${FIXTURE_DOMAIN}/postgres?host=db.${FIXTURE_DOMAIN}`, `postgresql://u:${DB_PASSWORD}@db.${FIXTURE_DOMAIN}/postgres?sslmode=verify-full`]
      .flatMap((url, i) => check(url, values()) === url ? [] : [i]);
    expect(refused).toEqual([]);   // the numbers of the refused URLs: a URL holds the password
  });
  it("refuses a database password shorter than 12 characters (the report's scan would match it by chance)", async () => {
    const short = `postgresql://postgres:${"2026"}@db.${values().NEXT_PUBLIC_SUPABASE_URL.slice(8, 28)}.supabase.co:5432/postgres`;
    const p = await problems(loadConfig({ file: { ...values(), SDD_DATABASE_URL: short } }));
    expect(p.some((x) => x.includes("SDD_DATABASE_URL is malformed") && x.includes("12 characters or more"))).toBe(true);
  });
  // the boundary, on the decoded password: "%2B" is one character (review L2 of PR #373)
  it.each([["a".repeat(11), false], ["a".repeat(12), true], ["%2B".repeat(4) + "a".repeat(7), false], ["%2B".repeat(4) + "a".repeat(8), true]])(
    "password length case %#: 11 or 12 characters, decoded", (pw, ok) => {
      const url = `postgresql://postgres:${pw}@db.${values().NEXT_PUBLIC_SUPABASE_URL.slice(8, 28)}.supabase.co:5432/postgres`;
      expect(FIELDS.find((f) => f.name === "SDD_DATABASE_URL")!.check(url, values()) === (ok ? url : null)).toBe(true);
    });
  it("accepts the new key formats (sb_publishable_, sb_secret_)", async () => {
    expect(await problems(loadConfig({ file: { ...values(), NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_abcdefghijkl", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_abcdefghijkl" } }))).toEqual([]);
  });
  it("refuses a database or key of another Supabase project than NEXT_PUBLIC_SUPABASE_URL", async () => {
    const other = "zyxwvutsrqponmlkjihg";
    const p1 = await problems(loadConfig({ file: { ...values(), SDD_DATABASE_URL: `postgresql://postgres:${DB_PASSWORD}@db.${other}.supabase.co:5432/postgres` } }));
    expect(p1).toEqual(["configuration: SDD_DATABASE_URL names another Supabase project than NEXT_PUBLIC_SUPABASE_URL"]);
    const p2 = await problems(loadConfig({ file: { ...values(), SDD_DATABASE_URL: `postgresql://postgres.${other}:${DB_PASSWORD}@aws-0-eu-west-1.pooler.supabase.com:5432/postgres` } }));
    expect(p2).toEqual(["configuration: SDD_DATABASE_URL names another Supabase project than NEXT_PUBLIC_SUPABASE_URL"]);
    const p3 = await problems(loadConfig({ file: { ...values(), SUPABASE_SERVICE_ROLE_KEY: jwt({ role: "service_role", ref: other }) } }));
    expect(p3).toEqual(["configuration: SUPABASE_SERVICE_ROLE_KEY belongs to another Supabase project than NEXT_PUBLIC_SUPABASE_URL"]);
  });
});

describe("refuses the reserved example names (installer-example-values; RFC 2606, RFC 6761)", () => {
  const reserved: [string, string][] = [
    ["GOOGLE_WORKSPACE_DOMAIN", "example.org"], ["GOOGLE_WORKSPACE_DOMAIN", "Example.COM"], ["GOOGLE_WORKSPACE_DOMAIN", "mail.example.net"],
    ["GOOGLE_WORKSPACE_DOMAIN", "corp.example"], ["GOOGLE_WORKSPACE_DOMAIN", "corp.test"], ["GOOGLE_WORKSPACE_DOMAIN", "corp.invalid"],
    ["GOOGLE_WORKSPACE_DOMAIN", "corp.localhost"], ["NOTICE_SMTP_HOST", "smtp.example.org."],
    ["APP_ORIGIN", "https://sdd.example.org"], ["APP_ORIGIN", "https://sdd.test:8443"],
    ["NEXT_PUBLIC_SUPABASE_URL", "https://abcdefghijklmnopqrst.supabase.example"],
    ["SDD_DATABASE_URL", `postgresql://postgres:${DB_PASSWORD}@db.example.com:5432/postgres`],
  ];
  it.each(reserved)("%s, reserved case %#, is refused with the code, the value never in the message", async (name, value) => {
    const p = await problems(loadConfig({ file: { ...values(), [name]: value } }));
    if (name === "SDD_DATABASE_URL") expect(secretsIn(p.join("\n"))).toEqual([]);
    expect(p.some((x) => x.includes(`${name} is a reserved example name [installer:example_value]`))).toBe(true);
  });
  it("refuses a reserved owner address and mail values, and names each variable", async () => {
    const domain = "example.org";
    const p = await problems(loadConfig({ file: { ...values(), GOOGLE_WORKSPACE_DOMAIN: domain, FIRST_OWNER_EMAIL: `owner@${domain}`, ...MAIL,
      NOTICE_SMTP_HOST: "smtp.example.com", NOTICE_FROM: "sdd@mail.test" } }));
    for (const n of ["GOOGLE_WORKSPACE_DOMAIN", "FIRST_OWNER_EMAIL", "NOTICE_SMTP_HOST", "NOTICE_FROM"])
      expect(p.some((x) => x.includes(`${n} is a reserved example name [installer:example_value]`))).toBe(true);
  });
  it("keeps the present rule for local development: localhost stays accepted where it was", async () => {
    for (const [n, v] of [["APP_ORIGIN", "https://localhost:8443"], ["NOTICE_SMTP_HOST", "localhost"]] as const) {
      const got = await loadConfig({ file: { ...values(), ...MAIL, [n]: v } });
      expect(got[n]).toBe(v);
    }
    expect(isReservedName("app.localhost")).toBe(true); expect(isReservedName("app.localhost", { localhost: true })).toBe(false);
    for (const h of [FIXTURE_DOMAIN, "examples.org", "example.org.real-domain.net", "notexample.com", "testing.dev"]) expect(isReservedName(h)).toBe(false);
  });
});

describe("agrees with the application's configuration module (T-DIST01-01)", () => {
  const app = (v: Record<string, string>) => {
    try { return installationConfig({ APP_ORIGIN: v.APP_ORIGIN, GOOGLE_WORKSPACE_DOMAIN: v.GOOGLE_WORKSPACE_DOMAIN, ORGANIZATION_NAME: v.ORGANIZATION_NAME,
      FIRST_OWNER_EMAIL: v.FIRST_OWNER_EMAIL, NEXT_PUBLIC_SUPABASE_URL: v.NEXT_PUBLIC_SUPABASE_URL }); } catch { return null; }
  };
  const shared: [string, string][] = [
    ["GOOGLE_WORKSPACE_DOMAIN", FIXTURE_DOMAIN.toUpperCase()], ["GOOGLE_WORKSPACE_DOMAIN", `a.b.${FIXTURE_DOMAIN}`], ["GOOGLE_WORKSPACE_DOMAIN", "example.o"],
    ["GOOGLE_WORKSPACE_DOMAIN", "exa_mple.org"], ["ORGANIZATION_NAME", "Ünïcode Org"], ["ORGANIZATION_NAME", "tab\there"],
    ["FIRST_OWNER_EMAIL", `Owner@${FIXTURE_DOMAIN.toUpperCase()}`], ["FIRST_OWNER_EMAIL", `a..b@${FIXTURE_DOMAIN}`], ["FIRST_OWNER_EMAIL", `owner@sub.${FIXTURE_DOMAIN}`],
    ["APP_ORIGIN", `https://sdd.${FIXTURE_DOMAIN}:8443`], ["APP_ORIGIN", `https://sdd.${FIXTURE_DOMAIN}/?x`],
  ];
  it.each(shared)("%s = %j: both accept or both refuse, with the same normalized value", async (name, value) => {
    const v = { ...values(), [name]: value };
    const mine = await loadConfig({ file: v }).catch(() => null);
    const theirs = app(v);
    expect(mine === null).toBe(theirs === null);
    if (mine && theirs) {
      expect(mine.GOOGLE_WORKSPACE_DOMAIN).toBe(theirs.signInDomain);
      expect(mine.FIRST_OWNER_EMAIL).toBe(theirs.firstOwnerEmail);
      expect(mine.APP_ORIGIN).toBe(theirs.appOrigin);
    }
  });
});

describe("the configuration file", () => {
  it("refuses an unknown key, a repeated key and a line that is not KEY=VALUE, by name", () => {
    expect(() => parseConfigFile(`APP_ORIGN=https://x.${FIXTURE_DOMAIN}\n`)).toThrow(/APP_ORIGN is not a configuration value the installer knows/);
    expect(() => parseConfigFile("APP_ORIGIN=a\nAPP_ORIGIN=b\n")).toThrow(/APP_ORIGIN is set twice/);
    expect(() => parseConfigFile("just text\n")).toThrow(/line 1 is not KEY=VALUE/);
    expect(parseConfigFile('# comment\n\nORGANIZATION_NAME="Quoted Org"\n')).toEqual({ ORGANIZATION_NAME: "Quoted Org" });
  });
  it("refuses a file others can read (it holds secrets)", () => {
    const p = configFile(tmp());
    expect(() => readConfigFile(p)).not.toThrow();
    chmodSync(p, 0o644);
    expect(() => readConfigFile(p)).toThrow(/others can read; chmod 600 it/);
    expect(() => readConfigFile(join(tmp(), "absent.env"))).toThrow(/cannot be read/);
  });
});

describe("the values are verified against the world", () => {
  it("passes when the origin answers over HTTPS, both keys are accepted and the database accepts a verified connection", async () => {
    const w = world();
    await verifyConfig(values(), { fetch: w.io.fetch!, connect: w.io.connect! });
    expect(w.calls.fetch).toEqual([`https://sdd.${FIXTURE_DOMAIN}`, `${values().NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`,
      `${values().NEXT_PUBLIC_SUPABASE_URL}/auth/v1/admin/users?page=1&per_page=1`,
      `https://api.vercel.com/v9/projects/${values().VERCEL_PROJECT_ID}?teamId=${values().VERCEL_ORG_ID}`]);
    expect(JSON.stringify(w.calls.headers[3]) === JSON.stringify({ Authorization: `Bearer ${values().VERCEL_TOKEN}` })).toBe(true);
    expect(w.calls.headers[1].apikey === values().NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe(true);
    expect(w.calls.headers[2].apikey === values().SUPABASE_SERVICE_ROLE_KEY).toBe(true);
    expect(w.calls.connect).toBe(1);
    expect(w.calls.queries).toEqual(["select 1"]);
  });
  it("sends an sb_ key as apikey only (it is not a JWT bearer)", async () => {
    const w = world();
    await verifyConfig({ ...values(), SUPABASE_SERVICE_ROLE_KEY: "sb_secret_abcdefghijkl" }, { fetch: w.io.fetch!, connect: w.io.connect! });
    expect(JSON.stringify(w.calls.headers[2]) === JSON.stringify({ apikey: "sb_secret_abcdefghijkl" })).toBe(true);
  });
  it("names the keys the project did not accept", async () => {
    const w = world({ status: 401 });
    const p = await problems(verifyConfig(values(), { fetch: w.io.fetch!, connect: w.io.connect! }));
    expect(p.join("; ")).toMatch(/NEXT_PUBLIC_SUPABASE_ANON_KEY was not accepted .*\(HTTP 401\)/);
    expect(p.join("; ")).toMatch(/SUPABASE_SERVICE_ROLE_KEY was not accepted .*\(HTTP 401\)/);
  });
  it("names an origin that does not answer over verified HTTPS, and a database that refuses the verified connection", async () => {
    const w = world({ connectError: Object.assign(new Error("self-signed certificate in certificate chain"), { code: "SELF_SIGNED_CERT_IN_CHAIN" }) });
    const failing = (async (url: string | URL) => { if (String(url) === `https://sdd.${FIXTURE_DOMAIN}`) throw new TypeError("fetch failed"); return w.io.fetch!(url); }) as typeof fetch;
    const p = (await problems(verifyConfig(values(), { fetch: failing, connect: w.io.connect! }))).join("; ");
    expect(p).toMatch(/APP_ORIGIN is not reachable over HTTPS with a verified certificate/);
    expect(p).toMatch(/SDD_DATABASE_URL did not accept a connection verified against SDD_DATABASE_CA_FILE, SELF_SIGNED_CERT_IN_CHAIN/);
  });
});

describe("no secret in stdout or stderr", () => {
  const SIGNER = makeSigner();
  async function runAll(w: ReturnType<typeof world>, vals = values()) {
    const dir = tmp();
    const archive = archiveOf(release());
    const a = join(dir, "sdd.tar.gz");
    writeFileSync(a, archive);
    writeFileSync(`${a}.sig`, sshsig(archive, SIGNER));
    w.io.signer = SIGNER.line;
    const report = join(dir, "install-report.json");
    const code = await main(["install", "--archive", a, "--signature", `${a}.sig`, "--config", configFile(dir, vals), "--operator", "Test Operator", "--report", report], w.io);
    return { code, out: w.output(), report: existsSync(report) ? readFileSync(report, "utf8") : "" };
  }
  const found = (text: string) => secretsIn(text, { "service marker": "service-secret-marker" });
  // A stored test report must not get a secret from a failure message (pr369-review-lows, #371 L1). A check of a secret comes
  // before a check that shows the text. Thus the text of a failure holds no secret.
  it("a failed check names the secret and never shows its value, and no installer test has one of the known old forms", () => {
    let message = "";
    try { expect(secretsIn(`x ${DB_PASSWORD} y`)).toEqual([]); } catch (e) { message = String((e as Error).message) + JSON.stringify(e); }
    expect(message).toContain("database password");
    expect(message.includes(DB_PASSWORD)).toBe(false);
    const every = [...SECRET_NAMES.map((n) => values()[n]), DB_PASSWORD, "one-more-secret"].join("\n");
    expect(secretsIn(every, { more: "one-more-secret" })).toEqual([...SECRET_NAMES, "database password", "more"]);
    // the text of each failure goes through hideSecrets (_world.ts), also when a colour code divides the value
    const cause = { message: `inner ${DB_PASSWORD}` };
    hideSecrets({ message: "outer", cause });
    expect(cause.message === "inner [database password]").toBe(true);
    // a list of errors inside a cause, and an object that holds itself
    const deep: Record<string, unknown> = { cause: new AggregateError([new Error(`one ${DB_PASSWORD}`), { list: [`two ${DB_PASSWORD}`] }], "agg") }; deep.self = deep;
    hideSecrets(deep);
    const [first, second] = (deep.cause as AggregateError).errors;
    expect([first.message === "one [database password]", secretsIn(String(first.stack)), second.list[0] === "two [database password]"]).toEqual([true, [], true]);
    const error = { message: `got ${values().SDD_DATABASE_URL}`, diff: `- ${DB_PASSWORD.slice(0, 4)}\u001b[7m${DB_PASSWORD.slice(4)}\u001b[27m`, stack: "at a.ts:1" };
    hideSecrets(error);
    expect(Object.values(error).join("; ") === "got [SDD_DATABASE_URL]; - [database password]; at a.ts:1").toBe(true);
    // the forms that show a secret when they fail: a matcher that gets a secret as its argument, a password, or a list of calls
    // Limit: this reads one line at a time and knows these names and matchers only. It cannot find a new form. hideSecrets is the second guard.
    const secret = String.raw`(?:\b\w*PASSWORD\b(?!\s*:)|values\(\)\[\w+\]|values\(\)\.(?:${SECRET_NAMES.join("|")})\b|\b(?:value|SHORT|short|KEY|V1|V2)\b(?!\s*:)|\w+_FIXTURE\b)`;
    const matcher = String.raw`\.(?:toContain|toMatch|toBe|toEqual|toMatchObject|toStrictEqual|toContainEqual)\(`;
    const own = new RegExp(String.raw`${matcher}[^\n]*?${secret}|of secrets\(\)\) expect|\.password\)${matcher}|calls\.(?:cli|vercel|headers)\)(?:\.not)?${matcher}`);
    const code = (l: string) => l.replace(/`[^`]*`/g, (s) => (s.match(/\$\{[^}]*\}/g) ?? []).join(" ")).replace(/"[^"]*"|\/(?:\\.|[^/\\\s])(?:\\.|[^/\\])*\//g, " ");   // without strings and patterns
    for (const old of ["expect(t).not.toContain(value)", "expect(t).not.toContain(value.length >= 4 ? value : 0)", "expect(t).not.toContain(SHORT)", "expect(t).not.toContain(short)",
      "expect(t).not.toContain(values().VERCEL_TOKEN)", "expect(t).not.toContain(values()[n])", "expect(t).not.toMatch(DB_PASSWORD)", "expect(t).not.toContain(VERCEL_TOKEN_FIXTURE)",
      "expect(e).toMatchObject({ VERCEL_TOKEN: values().VERCEL_TOKEN })", "expect(e.PGPASSWORD).toBe(DB_PASSWORD)", "expect(k).toEqual({ KEY: V1 })", "expect(u).toBe(`x:${DB_PASSWORD}`)", "expect(url.password).toBe(0)",
      "expect(w.calls.cli).toEqual([])", "expect(w.calls.vercel).toEqual([])", "expect(w.calls.headers).toEqual([])", "expect(k).toBe(KEY)", "expect(k).not.toContain(V2.toString(0))"])
      expect(own.test(code(old)), old).toBe(true);
    const files = readdirSync(__dirname).filter((f) => f.endsWith(".test.ts"));
    const lines = files.flatMap((f) => readFileSync(join(__dirname, f), "utf8").split("\n").map((l, i) => ({ at: `${f}:${i + 1}`, l })));
    expect(lines.filter(({ l }) => own.test(code(l))).map(({ at }) => at)).toEqual([]);
  });
  // the hook in _world.ts reads each failed test: this test must fail, and the next one reads the text that stays of it
  let kept = "";
  it.fails("a failed test goes through hideSecrets", ({ task, onTestFinished }) => {
    onTestFinished(() => { kept = JSON.stringify(task.result?.errors); });
    if (DB_PASSWORD) throw new Error(`outer ${DB_PASSWORD}`, { cause: new AggregateError([new Error(`inner ${DB_PASSWORD}`)], "more") });
  });
  it("the text of that failure names the secret and does not hold its value", () => {
    expect(kept.includes("outer [database password]") && kept.includes("inner [database password]")).toBe(true);
    expect(secretsIn(kept)).toEqual([]);
  });
  it("on success, in the output, the report and the Supabase CLI's arguments", async () => {
    const w = world();
    const r = await runAll(w);
    expect(r.code).toBe(0);
    for (const text of [r.out, r.report, ...w.calls.cli.map((c) => c.args.join(" "))]) expect(found(text)).toEqual([]);
    expect(r.report).toMatch(/"outcome": "installed"/);
    expect(w.calls.cli.every((c) => c.env.PGPASSWORD === DB_PASSWORD)).toBe(true);
  });
  it("when the database refuses with a message that quotes the password", async () => {
    const r = await runAll(world({ connectError: new Error(`password ${DB_PASSWORD} rejected for postgres`) }));
    expect(r.code).toBe(1);
    expect(found(r.out)).toEqual([]);
    expect(r.out).toMatch(/SDD_DATABASE_URL did not accept a connection/);
  });
  it("when an unexpected error carries a secret in its message", async () => {
    const w = world();
    w.io.connect = () => { throw new Error(`boom ${values().SDD_DATABASE_URL}`); };
    const r = await runAll(w);
    expect(r.code).toBe(1);
    expect(found(r.out)).toEqual([]);
  });
  it("when every value is malformed", async () => {
    const bad = Object.fromEntries(Object.entries(values()).map(([k, v]) => [k, `${v} x`]));
    const r = await runAll(world(), bad);
    expect(r.code).toBe(1);
    expect(found(r.out)).toEqual([]);
  });
  it("when an error quotes the database password alone", async () => {
    const w = world();
    w.io.connect = () => { throw new Error(`auth failed with ${DB_PASSWORD}`); };
    const r = await runAll(w);
    expect(found(r.out)).toEqual([]);
  });
  // pr369-review-lows L-2: the test above passes without the password in the filter, because verifyConfig prints no error
  // message. Here the password reaches the output: the Supabase CLI quotes it alone, and the output filter masks it
  it("when the Supabase CLI quotes the database password alone, the output filter masks it", async () => {
    const w = world();
    const run = w.io.runCli!;
    w.io.runCli = async (args, o) => {
      const r = await run(args, o);
      return { ...r, stdout: `${r.stdout ?? ""}\nnotice: connected with password ${DB_PASSWORD}` };
    };
    const r = await runAll(w);
    expect(found(r.out)).toEqual([]);
    expect(r.out).toContain("supabase: notice: connected with password [secret]");
    expect(secretValues(values()).includes(DB_PASSWORD)).toBe(true);   // the filter's list holds the password alone, not only the URL
  });
  it("plan §6 DIST-02: every report this file wrote passes the gitleaks rules and the configured-value scan", () => {
    const s = scanReports();
    expect(s.reports).toBeGreaterThan(0);
    expect(s.findings).toEqual([]);
  });
});

// T-KEYS01-01 (ADR-010 point 2; plan §6 row 73): the provider key-encryption keys are optional; when present each is checked and a
// problem names the variable, never the value; the installer and the application accept the same values (tests/keys_crypto.test.ts).
describe("the provider key-encryption keys: optional, checked when present, never printed", () => {
  const V1 = Buffer.alloc(32, 1).toString("base64"), SHORT = Buffer.alloc(16, 7).toString("base64");
  hideAlso({ V1, "short key": SHORT });
  it("a configuration without them is complete; with them, they are read from the file or the environment", async () => {
    expect(await problems(loadConfig({ file: values() }))).toEqual([]);
    const got = await loadConfig({ file: { ...values(), PROVIDER_KEY_ENCRYPTION_KEY_V1: V1 }, env: { PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" } });
    expect([got.PROVIDER_KEY_ENCRYPTION_KEY_V1 === V1, got.PROVIDER_KEY_ENCRYPTION_KEY_CURRENT]).toEqual([true, "1"]);
    const { PROVIDER_KEY_ENCRYPTION_KEY_V12: read, ...rest } = parseConfigFile(`PROVIDER_KEY_ENCRYPTION_KEY_V12=${V1}\nPROVIDER_KEY_ENCRYPTION_KEY_CURRENT=12`);
    expect([read === V1, Object.keys(rest), rest.PROVIDER_KEY_ENCRYPTION_KEY_CURRENT === "12"]).toEqual([true, ["PROVIDER_KEY_ENCRYPTION_KEY_CURRENT"], true]);
  });
  it("a short one, a CURRENT naming no configured version and a malformed CURRENT are refused by name, the value never echoed", async () => {
    const p = await problems(loadConfig({ file: { ...values(), PROVIDER_KEY_ENCRYPTION_KEY_V1: SHORT, PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" } }));
    expect(secretsIn(p.join(" "), { "short key": SHORT })).toEqual([]);
    expect(p.some((x) => x.includes("PROVIDER_KEY_ENCRYPTION_KEY_V1 is malformed"))).toBe(true);
    expect(await problems(loadConfig({ file: { ...values(), PROVIDER_KEY_ENCRYPTION_KEY_V1: V1, PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "2" } })))
      .toEqual([expect.stringContaining("PROVIDER_KEY_ENCRYPTION_KEY_V2 is not set")]);
    expect((await problems(loadConfig({ file: { ...values(), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "v1" } }))).join(" ")).toMatch(/PROVIDER_KEY_ENCRYPTION_KEY_CURRENT is malformed/);
  });
  it("a key-encryption key is a secret: the output filter and the report scan know it", async () => {
    const { secretValues } = await import("../../installer/config.mjs");
    expect(secretValues({ ...values(), PROVIDER_KEY_ENCRYPTION_KEY_V1: V1, PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" }).includes(V1)).toBe(true);
  });
});
