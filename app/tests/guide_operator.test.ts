// T-DIST01-08 (REQ-DIST-13, AC-DIST-01 guide part): the operator guide names only commands and settings that exist, and names
// every one the installer has. Commands: the installer's modes and options (installer/cli.mjs). Settings: the configuration
// values the installer asks for (installer/config.mjs FIELDS) and the application's hosting variables (app/.env.example).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../installer/cli.mjs";
import { parseKeysArgs } from "../installer/keys.mjs";
import { parseNoticesArgs } from "../installer/notices.mjs";
import { FIELDS } from "../installer/config.mjs";
import { NODE_MAJOR_MIN, TOOLS } from "../installer/preflight.mjs";

const APP = join(__dirname, "..");
const guide = readFileSync(join(APP, "..", "docs", "guide", "operator.md"), "utf8");
const cli = readFileSync(join(APP, "installer", "cli.mjs"), "utf8");
const literal = (name: string) => Function(`return ${new RegExp(`const ${name} = (\\{[^\\n]*\\});`).exec(cli)![1]}`)() as Record<string, string[]>;
const MODE_OPTIONS = literal("MODE_OPTIONS");
// the provider key commands (installer/keys.mjs, T-KEYS01-01): `keys rotate` and `keys reset --cause …`, read from its parser
const keysSrc = readFileSync(join(APP, "installer", "keys.mjs"), "utf8");
// the mail verification (installer/notices.mjs, T-DAY01-06): `notices verify --to …`, read from its parser
const noticesSrc = readFileSync(join(APP, "installer", "notices.mjs"), "utf8");
const MODES = [...Object.keys(MODE_OPTIONS), "keys", "notices"];
const OPTION_KEYS = Object.fromEntries([...(/const OPTIONS = \{([\s\S]*?)\};/.exec(cli)![1]).matchAll(/"(--[a-z0-9-]+)": "(\w+)"/g)].map((m) => [m[1], m[2]]));
const OPTIONS = [...new Set([...Object.keys(OPTION_KEYS), ...[...keysSrc.matchAll(/"(--[a-z]+)": "\w+"/g)].map((m) => m[1]),
  ...[...noticesSrc.matchAll(/"(--[a-z]+)": "\w+"/g)].map((m) => m[1])])];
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
      expect(argv[0] === "keys" ? parseKeysArgs(argv) : argv[0] === "notices" ? parseNoticesArgs(argv) : parseArgs(argv), l).not.toBeNull();
    }
  });
  it("the tool versions, the Node.js minimum, the default report names and the job schedule are the code's", () => {
    for (const t of TOOLS) expect(guide).toContain(`version ${t.version} (\`${t.name} --version\`)`);
    expect(guide).toContain(`Node.js ${NODE_MAJOR_MIN} or later`);
    expect(cli).toContain("`${opts.mode}-report.json`");   // the default report name, per mode
    for (const m of MODES.filter((x) => x !== "diagnostics" && x !== "keys" && x !== "notices")) expect(guide).toContain(`\`${m}-report.json\``);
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


// T-TEAM01-09 (REQ-TEAM-09, REQ-DIST-13 guide part): the guides describe the review rules by team size in the screens' own words:
// each control they name is in the screen's code, each sentence they quote is team.ts's declaration, each code is a declared one.
describe("the guides' team-size parts name what exists (T-TEAM01-09)", () => {
  const docs = (f: string) => readFileSync(join(APP, "..", "docs", "guide", f), "utf8");
  const src = (p: string) => readFileSync(join(APP, "src", p), "utf8");
  const quoted = (g: string, s: string) => expect(g, s).toContain(`"${s}"`);
  it("the approver guide covers the three cases, the independent review, the review bundle and the label", async () => {
    const { CASE_TEXT, LABEL_TEXT, TEAM_CODES } = await import("@/domain/team");
    const g = docs("approver.md"), form = src("ui/IndependentReviewForm.tsx"), rev = src("app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions.tsx");
    for (const c of Object.values(CASE_TEXT)) expect(g, c).toContain(`**${c}**`);
    for (const c of ["Download for the independent reviewer", "Reviewer identity", "What was examined", "Report (uploaded and bound to this project)", "Independent review"]) {
      quoted(g, c); expect(form, c).toContain(c);
    }
    expect(g).toContain('"Record the independent review of …"'); expect(form).toContain("Record the independent review of {");
    quoted(g, "Before approval"); expect(rev).toContain('<Panel title="Before approval">');
    expect(src("app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx")).toContain("<h3>Decision</h3>");
    for (const c of ["independent_review_missing", "independent_review_names_actor", "other_person_not_member", "removal_lowers_case"] as const) quoted(g, TEAM_CODES[c].sentence);
    expect(g).toContain(`"${LABEL_TEXT.one}; ${LABEL_TEXT.oneByReview("<identity>")}"`);
    expect(g).toContain(`"…; ${LABEL_TEXT.oneByOverride}"`);
    for (const s of [LABEL_TEXT.twoAssessed("<name>"), LABEL_TEXT.alsoReviewed("<name>"), LABEL_TEXT.twoReviewed("<name>")]) quoted(g, s);
  });
  it("the evidence reviewer guide covers the two-person case, and its codes are declared ones", async () => {
    const { TEAM_CODES, STATEMENT_TEXT } = await import("@/domain/team");
    const g = docs("reviewer.md");
    expect(g).toContain("also when you contributed, submitted or created the run; the approver never does");
    expect(STATEMENT_TEXT.two("a", "b")).toContain("also of what they contributed, submitted or ran");
    const codes = [...g.matchAll(/`team:([a-z_]+)`/g)].map((m) => m[1]);
    expect(codes).toEqual(["assessor_not_allowed", "proof_not_allowed"]);
    for (const c of codes) expect(Object.keys(TEAM_CODES)).toContain(c);
  });
  it("the organization owner guide's setting, removal and statement are on the administration screen", async () => {
    const { SEPARATION_STATEMENT } = await import("@/domain/team");
    const g = docs("org-admin.md"), admin = src("app/admin/AdminActions.tsx") + src("app/admin/page.tsx");
    for (const c of ["Require full separation", "Stop requiring full separation", "Remove from project", "Full separation", "Project roles", "History"]) { quoted(g, c); expect(admin, c).toContain(c); }
    expect(g).toContain(SEPARATION_STATEMENT.slice("When on, ".length, SEPARATION_STATEMENT.indexOf(" It governs")));
    expect(admin).toContain("<TeamStatement");
  });
  it("the member guide says who counts and where the People tab states it", async () => {
    const { STATEMENT_TEXT } = await import("@/domain/team");
    const g = docs("member.md");
    // the statement has no visible heading, only its section's accessible name (review G-1 of the SDD-TEAM-01 delivery)
    expect(g).toContain("the statement of who counts, above the project's approver and members"); expect(src("ui/TeamStatement.tsx")).toContain("data-team-statement");
    quoted(g, STATEMENT_TEXT.reason(2, 0));
    for (const s of ["current or former", "member or not", "the independent reviewer", "never lowers the case"]) expect(g, s).toContain(s);
    expect(src("app/projects/[projectId]/page.tsx")).toContain("<TeamStatement");
  });
});

// T-DAY01-13 (REQ-DAY-07, REQ-DIST-13 guide part): each role guide's "First day" section names only screens and words that exist:
// every quoted phrase in it is shown by the application's source.
import { readdirSync, statSync } from "node:fs";
const srcText = (() => {
  const out: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (/\.tsx?$/.test(f)) out.push(readFileSync(p, "utf8")); } };
  walk(join(APP, "src")); return out.join("\n");
})();
describe("the role guides' first-day sections name what exists (T-DAY01-13)", () => {
  it.each(["member.md", "approver.md", "reviewer.md", "org-admin.md"])("%s", (file) => {
    const text = readFileSync(join(APP, "..", "docs", "guide", file), "utf8");
    const section = text.slice(text.indexOf("## First day (SDD-DAY-01)"));
    expect(section.startsWith("## First day")).toBe(true);
    const quoted = [...section.matchAll(/"([^"]+)"/g)].map((m) => m[1].replace(/\s+/g, " ")).filter((q) => /[A-Za-z]/.test(q));
    expect(quoted.length).toBeGreaterThan(0);
    expect(quoted.filter((q) => !srcText.includes(q))).toEqual([]);
  });
});
