// T-DIST01-08 (REQ-DIST-13, AC-DIST-01 guide part): the operator guide names only commands and settings that exist, and names
// every one the installer has. Commands: the installer's modes and options (installer/cli.mjs). Settings: the configuration
// values the installer asks for (installer/config.mjs FIELDS) and the application's hosting variables (app/.env.example).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../installer/cli.mjs";
import { parseKeysArgs } from "../installer/keys.mjs";
import { FIELDS } from "../installer/config.mjs";
import { NODE_MAJOR_MIN, TOOLS } from "../installer/preflight.mjs";

const APP = join(__dirname, "..");
const guide = readFileSync(join(APP, "..", "docs", "guide", "operator.md"), "utf8");
const cli = readFileSync(join(APP, "installer", "cli.mjs"), "utf8");
const literal = (name: string) => Function(`return ${new RegExp(`const ${name} = (\\{[^\\n]*\\});`).exec(cli)![1]}`)() as Record<string, string[]>;
const MODE_OPTIONS = literal("MODE_OPTIONS");
// the provider key commands (installer/keys.mjs, T-KEYS01-01): `keys rotate` and `keys reset --cause …`, read from its parser
const keysSrc = readFileSync(join(APP, "installer", "keys.mjs"), "utf8");
const MODES = [...Object.keys(MODE_OPTIONS), "keys"];
const OPTION_KEYS = Object.fromEntries([...(/const OPTIONS = \{([\s\S]*?)\};/.exec(cli)![1]).matchAll(/"(--[a-z0-9-]+)": "(\w+)"/g)].map((m) => [m[1], m[2]]));
const OPTIONS = [...new Set([...Object.keys(OPTION_KEYS), ...[...keysSrc.matchAll(/"(--[a-z]+)": "\w+"/g)].map((m) => m[1])])];
const ENV = [...readFileSync(join(APP, ".env.example"), "utf8").matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]);
// the variables preflight refuses by exact name (installer/preflight.mjs ambientRefusals); PG* is refused by prefix
const REFUSED = [...new Set([...readFileSync(join(APP, "installer", "preflight.mjs"), "utf8").matchAll(/name === "([A-Z_]+)"/g)].map((m) => m[1]))];
const commandLines = guide.split("\n").filter((l) => l.includes("installer/cli.mjs"));
// variables Vercel adds with the Blob store that the application does not read; the guide names them as unused (dist01-run3 V5)
const VERCEL_ADDED = ["BLOB_STORE_ID", "BLOB_WEBHOOK_PUBLIC_KEY"];
const backticked = [...guide.matchAll(/`([A-Z][A-Z0-9_]{2,})`/g)].map((m) => m[1]);

describe("the operator guide names what exists (REQ-DIST-13)", () => {
  it("found the installer's modes and options", () => {
    expect(MODES).toEqual(expect.arrayContaining(["install", "upgrade", "restore", "diagnostics"]));
    expect(OPTIONS).toContain("--archive");
  });
  it("every installer command it gives is a mode of the installer, and every mode is in it", () => {
    const named = new Set(commandLines.flatMap((l) => [...l.matchAll(/installer\/cli\.mjs ([\w-]+)/g)].map((m) => m[1])));
    expect([...named].filter((m) => !MODES.includes(m))).toEqual([]);
    expect(MODES.filter((m) => !named.has(m))).toEqual([]);
  });
  it("every option it gives is an installer option, and every installer option is in it", () => {
    const named = new Set([...guide.matchAll(/(?<![\w-])(--[a-z][a-z0-9-]*)/g)].map((m) => m[1]));
    const onCommands = new Set(commandLines.flatMap((l) => [...l.matchAll(/(?<![\w-])(--[a-z][a-z0-9-]*)/g)].map((m) => m[1])));
    expect([...onCommands].filter((o) => !OPTIONS.includes(o))).toEqual([]);
    expect(OPTIONS.filter((o) => !named.has(o))).toEqual([]);
  });
  it("each command it gives is one the installer accepts (its own argument parser)", () => {
    for (const l of commandLines) {
      // the guide's placeholders, given sample values of their kind
      const filled = l.replaceAll("YEAR.MONTH.BUILD", "2027.1.1").replace(/\bHEX\b/, "0".repeat(64));
      const argv = [...filled.slice(filled.indexOf("installer/cli.mjs") + "installer/cli.mjs".length).matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);
      expect(argv[0] === "keys" ? parseKeysArgs(argv) : parseArgs(argv), l).not.toBeNull();
    }
  });
  it("the tool versions, the Node.js minimum, the default report names and the job schedule are the code's", () => {
    for (const t of TOOLS) expect(guide).toContain(`version ${t.version} (\`${t.name} --version\`)`);
    expect(guide).toContain(`Node.js ${NODE_MAJOR_MIN} or later`);
    expect(cli).toContain("`${opts.mode}-report.json`");   // the default report name, per mode
    for (const m of MODES.filter((x) => x !== "diagnostics" && x !== "keys")) expect(guide).toContain(`\`${m}-report.json\``);
    const crons = (JSON.parse(readFileSync(join(APP, "vercel.json"), "utf8")) as { crons: { path: string; schedule: string }[] }).crons;
    expect(crons.find((c) => c.path === "/api/v1/cron/export")?.schedule).toBe("*/30 * * * *");
    expect(crons.find((c) => c.path === "/api/v1/ops/health-check")?.schedule).toBe("*/15 * * * *");
    expect(guide).toMatch(/every 30 minutes/);
    expect(guide).toMatch(/every 15 minutes/);
  });
  it("every setting it names is a configuration value or a hosting variable, and every configuration value is in it", () => {
    const known = new Set([...FIELDS.map((f) => f.name), ...ENV, ...REFUSED, ...VERCEL_ADDED]);
    // the key-encryption keys are a family, V<n> for each version (installer/config.mjs KEK_VERSION, T-KEYS01-01)
    expect([...new Set(backticked)].filter((n) => !known.has(n) && !/^PROVIDER_KEY_ENCRYPTION_KEY_V[1-9][0-9]*$/.test(n))).toEqual([]);
    expect(FIELDS.map((f) => f.name).filter((n) => !backticked.includes(n))).toEqual([]);
  });
  it("names every ambient variable the installer refuses by name, and the PG prefix", () => {
    expect(REFUSED.filter((n) => !backticked.includes(n))).toEqual([]);
    expect(guide).toContain("no variable starting with\n`PG`");
  });
  it("every hosting variable the deployed application needs in production is in it", () => {
    const local = ["SUPABASE_CA_FILE", "TRUST_PROXY_HEADERS"];   // local runs and self-run proxies only, not a Vercel installation
    expect(ENV.filter((n) => !local.includes(n) && !backticked.includes(n))).toEqual([]);
  });
  it("covers install, configuration, upgrade, recovery, diagnostics, the settings on the customer's side, uninstall and versions", () => {
    for (const h of ["## 3. The configuration file", "## 5. Install", "## 6. Upgrade", "## 7. Recover: export, restore, drill", "## 8. Support diagnostics",
      "## 10. Security settings on your side", "## 11. Uninstall", "## 12. Versions and security fixes"]) expect(guide).toContain(h);
    for (const s of ["Key rotation", "Sign-in settings", "Hosting access", "Row-level security by default"]) expect(guide).toContain(`**${s}.**`);
  });
});

// T-KEYS01-08 (REQ-KEY-08, REQ-DIST-13 guide part): the guides name AI keys only by the screens, controls and commands that exist.
describe("the guides' AI keys parts name what exists (T-KEYS01-08)", () => {
  const docs = (f: string) => readFileSync(join(APP, "..", "docs", "guide", f), "utf8");
  const code = (p: string) => readFileSync(join(APP, "src", "app", p), "utf8");
  it("the operator guide covers the configuration value, rotation, a lost key or a restore, cloud profiles and member keys", () => {
    for (const s of ["`PROVIDER_KEY_ENCRYPTION_KEY_V1`", "`PROVIDER_KEY_ENCRYPTION_KEY_CURRENT=1`", "node installer/cli.mjs keys rotate", "keys reset --cause kek_unavailable",
      "keys reset --cause restored", "Organization → AI → AI keys", "Anthropic's Messages API", "the organization does not check the training and"]) expect(guide).toContain(s);
  });
  it("each control the organization owner's guide names for keys and admission is on the administration screen", () => {
    const g = docs("org-admin.md"), admin = code("admin/AdminActions.tsx") + code("admin/page.tsx");
    for (const c of ["Save key", "Replace key", "Remove key", "Allow member keys for", "Withdraw member keys for", "Remove the key of", "End admission of", "AI keys"]) {
      expect(g, c).toContain(c); expect(admin, c).toContain(c);
    }
  });
  it("the member guide's My AI keys screen and its controls exist, and the frame links it", () => {
    const g = docs("member.md"), keys = code("keys/page.tsx") + code("keys/KeyActions.tsx");
    for (const c of ["Save key", "Replace key", "Remove key"]) { expect(g, c).toContain(c); expect(keys, c).toContain(c); }
    expect(g).toContain("My AI keys");
    expect(readFileSync(join(APP, "src", "ui", "Shell.tsx"), "utf8")).toContain("My AI keys");
  });
});

