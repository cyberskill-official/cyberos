// T-DIST01-08 (REQ-DIST-13, AC-DIST-01 guide part): the operator guide names only commands and settings that exist, and names
// every one the installer has. Commands: the installer's modes and options (installer/cli.mjs). Settings: the configuration
// values the installer asks for (installer/config.mjs FIELDS) and the application's hosting variables (app/.env.example).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIELDS } from "../installer/config.mjs";

const APP = join(__dirname, "..");
const guide = readFileSync(join(APP, "..", "docs", "guide", "operator.md"), "utf8");
const cli = readFileSync(join(APP, "installer", "cli.mjs"), "utf8");
const MODES = Object.keys(Function(`return ${/const MODE_OPTIONS = (\{[^\n]*\});/.exec(cli)![1]}`)());
const OPTIONS = [...(/const OPTIONS = \{([\s\S]*?)\};/.exec(cli)![1]).matchAll(/"(--[a-z0-9-]+)"/g)].map((m) => m[1]);
const ENV = [...readFileSync(join(APP, ".env.example"), "utf8").matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]);
const commandLines = guide.split("\n").filter((l) => l.includes("installer/cli.mjs"));
const backticked = [...guide.matchAll(/`([A-Z][A-Z0-9_]{2,})`/g)].map((m) => m[1]);

describe("the operator guide names what exists (REQ-DIST-13)", () => {
  it("found the installer's modes and options", () => {
    expect(MODES).toEqual(expect.arrayContaining(["install", "upgrade", "restore", "diagnostics"]));
    expect(OPTIONS).toContain("--archive");
  });
  it("every installer command it gives is a mode of the installer, and every mode is in it", () => {
    const named = new Set(commandLines.flatMap((l) => [...l.matchAll(/installer\/cli\.mjs (\w+)/g)].map((m) => m[1])));
    expect([...named].filter((m) => !MODES.includes(m))).toEqual([]);
    expect(MODES.filter((m) => !named.has(m))).toEqual([]);
  });
  it("every option it gives is an installer option, and every installer option is in it", () => {
    const named = new Set([...guide.matchAll(/(?<![\w-])(--[a-z][a-z0-9-]*)/g)].map((m) => m[1]));
    const onCommands = new Set(commandLines.flatMap((l) => [...l.matchAll(/(?<![\w-])(--[a-z][a-z0-9-]*)/g)].map((m) => m[1])));
    expect([...onCommands].filter((o) => !OPTIONS.includes(o))).toEqual([]);
    expect(OPTIONS.filter((o) => !named.has(o))).toEqual([]);
  });
  it("every setting it names is a configuration value or a hosting variable, and every configuration value is in it", () => {
    const known = new Set([...FIELDS.map((f) => f.name), ...ENV, "DATABASE_URL", "PGHOST", "PGPASSWORD", "NODE_OPTIONS"]);   // the last four: refused ambient variables
    expect([...new Set(backticked)].filter((n) => !known.has(n))).toEqual([]);
    expect(FIELDS.map((f) => f.name).filter((n) => !backticked.includes(n))).toEqual([]);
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
