// T-DIST01-08 (REQ-DIST-13, AC-DIST-01 guide part): the operator guide names only commands and settings that exist, and names
// every one the installer has. Commands: the installer's modes and options (installer/cli.mjs). Settings: the configuration
// values the installer asks for (installer/config.mjs FIELDS) and the application's hosting variables (app/.env.example).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { parseArgs } from "../installer/cli.mjs";
import { parseKeysArgs } from "../installer/keys.mjs";
import { parseNoticesArgs } from "../installer/notices.mjs";
import { parseEntitlementArgs } from "../installer/entitlement.mjs";
import { parseScanArgs } from "../installer/god-secret-scan.mjs";
import { FIELDS } from "../installer/config.mjs";
import { RELEASE_VARIABLE } from "../installer/deploy.mjs";
import { NODE_MAJOR_MIN, TOOLS } from "../installer/preflight.mjs";
import { configuredKeks } from "@/domain/keys";
import { ATTESTATION_NEVER_SET_ASIDE, GOD_NEVER_SET_ASIDE } from "@/domain/god";
import { RETAIN_DAILY, RETAIN_HALF_HOURLY } from "@/domain/export";

const APP = join(__dirname, "..");
const guide = readFileSync(join(APP, "..", "docs", "guide", "operator.md"), "utf8");
const cli = readFileSync(join(APP, "installer", "cli.mjs"), "utf8");
const literal = (name: string) => Function(`return ${new RegExp(`const ${name} = (\\{[^\\n]*\\});`).exec(cli)![1]}`)() as Record<string, string[]>;
const MODE_OPTIONS = literal("MODE_OPTIONS");
// the provider key commands (installer/keys.mjs, T-KEYS01-01): `keys rotate` and `keys reset --cause …`, read from its parser
const keysSrc = readFileSync(join(APP, "installer", "keys.mjs"), "utf8");
// the mail verification (installer/notices.mjs, T-DAY01-06): `notices verify --to …`, read from its parser
const noticesSrc = readFileSync(join(APP, "installer", "notices.mjs"), "utf8");
// the entitlement commands (installer/entitlement.mjs, T-ENT01-02): `entitlement FILE` and `entitlement id`, read by its parser
const MODES = [...Object.keys(MODE_OPTIONS), "keys", "notices", "entitlement", "god-secret-scan"];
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
      expect(argv[0] === "keys" ? parseKeysArgs(argv) : argv[0] === "notices" ? parseNoticesArgs(argv) : argv[0] === "entitlement" ? parseEntitlementArgs(argv) : argv[0] === "god-secret-scan" ? parseScanArgs(argv) : parseArgs(argv), l).not.toBeNull();
    }
  });
  it("the tool versions, the Node.js minimum, the default report names and the job schedule are the code's", () => {
    for (const t of TOOLS) expect(guide).toContain(`version ${t.version} (\`${t.name} --version\`)`);
    expect(guide).toContain(`Node.js ${NODE_MAJOR_MIN} or later`);
    expect(cli).toContain("`${opts.mode}-report.json`");   // the default report name, per mode
    for (const m of MODES.filter((x) => x !== "diagnostics" && x !== "keys" && x !== "notices" && x !== "entitlement" && x !== "god-secret-scan")) expect(guide).toContain(`\`${m}-report.json\``);
    const crons = (JSON.parse(readFileSync(join(APP, "vercel.json"), "utf8")) as { crons: { path: string; schedule: string }[] }).crons;
    expect(crons.find((c) => c.path === "/api/v1/cron/export")?.schedule).toBe("*/30 * * * *");
    expect(crons.find((c) => c.path === "/api/v1/ops/health-check")?.schedule).toBe("*/15 * * * *");
    expect(guide).toMatch(/every 30 minutes/);
    // the per-minute sweep runs in every installation (keys01-delivery-lows EV1-13)
    expect(crons.find((c) => c.path === "/api/v1/cron/inference")?.schedule).toBe("* * * * *");
    expect(guide).toMatch(/every minute \(`\/api\/v1\/cron\/inference`/);
    expect(guide).toMatch(/every 15 minutes/);
  });
  it("every setting it names is a configuration value or a hosting variable, and every configuration value is in it", () => {
    const known = new Set([...FIELDS.map((f) => f.name), ...ENV, ...REFUSED, ...VERCEL_ADDED, RELEASE_VARIABLE]);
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
  it("the operator guide says that a page is refused for each value but the optional key-encryption values, as the application does (EV1-12)", () => {
    expect(guide).toMatch(/refuses to start a page with a missing or malformed value and names it; it has no defaults\. The optional key-encryption values are the exception/);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(configuredKeks({})).toBeNull();
      expect(configuredKeks({ PROVIDER_KEY_ENCRYPTION_KEY_V1: "malformed", PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" })).toBeNull();
      expect(log.mock.calls.flat().join(" ")).toBe("provider keys unavailable: PROVIDER_KEY_ENCRYPTION_KEY_V1 malformed");
    } finally { log.mockRestore(); }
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

// T-MOD01-08 (REQ-MOD-03, REQ-MOD-05, REQ-DIST-13 guide part): the guides' module parts name what exists. The organization owner's
// Modules section names the tab, its buttons, its result, the refusals and the statements as the code words them; the operator's
// section names each job by the module the declaration gives it, the job's skip log, the module_off answer the route layer gives,
// the restore and the upgrade as the core's owner-session writers (revision v0.26.1) and the unread statement.
describe("the guides' module parts name what exists (T-MOD01-08)", () => {
  const docs = (f: string) => readFileSync(join(APP, "..", "docs", "guide", f), "utf8");
  const code = (p: string) => readFileSync(join(APP, "src", p), "utf8");
  const section = (g: string, heading: string) => { const at = g.indexOf(heading); expect(at, heading).toBeGreaterThan(-1); const rest = g.slice(at + heading.length); const end = rest.search(/\n## /); return end < 0 ? rest : rest.slice(0, end); };
  it("the organization owner's guide: the Modules tab, its buttons and result, the refusals, the statements and what each module owns", async () => {
    const { MODULES, MODULE_CODE_TEXT, moduleLabel, moduleOffCode, moduleOffStatement, moduleUnreadStatement } = await import("@/domain/modules");
    const { moduleSwitched } = await import("@/app/admin/AdminActions");
    const g = section(docs("org-admin.md"), "## Modules (SDD-MOD-01)");
    const admin = code("app/admin/page.tsx"), actions = code("app/admin/AdminActions.tsx");
    const sdd = MODULES.find((m) => m.id === "sdd")!, evolve = MODULES.find((m) => m.id === "evolve")!, core = MODULES.find((m) => m.id === "core")!;
    // the guide's tab list is the screen's (admin/page.tsx TABS), in its order (review round 6, M4)
    const tabs = [...(/const TABS: Array<\[string, string\]> = \[(.*)\];/.exec(admin)![1]).matchAll(/\["[a-z]+", "([A-Za-z]+)"\]/g)].map((m) => m[1]);
    expect(tabs).toEqual(["People", "Projects", "AI", "Maintenance", "Modules"]);
    const line = docs("org-admin.md").split("\n").find((l) => l.includes("Home > Organization (`/admin`)"))!;
    const words = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven"];
    expect(line).toContain(`${words[tabs.length]} tabs: `);
    expect([...line.slice(line.indexOf(" tabs: ")).matchAll(/\*\*([A-Za-z]+)\*\* \(/g)].map((m) => m[1])).toEqual(tabs);
    // the tab: its address and its place after Maintenance
    expect(g).toContain("Home > Organization > Modules (`/admin?tab=modules`), the tab after Maintenance");
    expect(admin).toContain('["maintenance", "Maintenance"], ["modules", "Modules"]]');
    // every switchable module is named as the screens name it, and the buttons and the result are the control's words
    for (const m of MODULES.filter((x) => x.switchable)) expect(g, m.id).toContain(moduleLabel(m) === m.name ? m.name : moduleLabel(m));
    expect(actions).toContain("`Switch ${name} ${next}`");
    for (const b of [`Switch ${sdd.name} off`, `Switch ${evolve.name} on`]) expect(g, b).toContain(`"${b}"`);
    expect(g).toContain(`"${moduleSwitched(sdd.name, { status: "set", state: "off" })}"`);
    expect(g).toContain(`\`not_owner\` and the sentence "${MODULE_CODE_TEXT.not_owner.sentence}"`);
    // the module-off statement and its code, as the screens show them (ModuleStatement.tsx: "module_off {moduleOffCode(id)}")
    expect(g).toContain(`"${moduleOffStatement(sdd)}"`);
    expect(g).toContain(`\`module_off ${moduleOffCode(sdd.id)}\``);
    expect(code("ui/ModuleStatement.tsx")).toContain("<code>module_off {moduleOffCode(m.id)}</code>");
    // the unread state: the Modules tab's line and the screens' statement
    expect(g).toContain('"its state is unavailable right now; try again shortly."'); expect(admin).toContain("its state is unavailable right now; try again shortly.");
    expect(g).toContain(`"${moduleUnreadStatement(sdd)}"`);
    // what SDD owns and what stays: the screens, the Projects tab and the core's tabs, as the declaration gives them
    for (const p of ["/devices", "/keys"]) { expect(sdd.screens, p).toContain(p); expect(g, p).toContain(`(\`${p}\`)`); }
    expect(sdd.tabs).toEqual(["/admin?tab=projects"]); expect(g).toContain("the Organization screen's Projects tab");
    expect(g).toContain("the People, AI, Maintenance and Modules tabs");
    expect(core.screens).toEqual(expect.arrayContaining(["/", "/admin", "/help"]));
    expect(sdd.jobs).toEqual(["/api/v1/cron/inference", "/api/v1/cron/notices", "/api/v1/ops/journal-check"]);
    expect(g).toContain("Its jobs are the AI requests, the email notices and the nightly journal check.");
    expect(evolve.screens.length + evolve.jobs.length + evolve.recordKinds.length).toBe(0);
    expect(g).toContain("EVOLVE holds only its name in this release");
    expect(g).toContain("Your installation shows only the core until your operator installs an entitlement file. With a file that names SDD, SDD is on and EVOLVE off.");   // REQ-ENT-06 (T-ENT01-05)
    // the stream's switch event and the help roles that stay
    expect(core.eventKinds.map((e) => e.kind)).toContain("module_switched"); expect(g).toContain("`module_switched`");
    expect(g).toContain("nothing is replayed"); expect(g).toContain("Switching off deletes nothing");
  });
  it("the operator's guide: each job by its module, the skip log, the module_off answer, the restore and upgrade writers and the unread state", async () => {
    const { MODULES, moduleOffCode, moduleOffMessage, moduleOffStatement, moduleUnreadStatement } = await import("@/domain/modules");
    const { DomainError } = await import("@/domain/errors");
    const g = section(guide, "## 14. Modules switched off");
    const sdd = MODULES.find((m) => m.id === "sdd")!, core = MODULES.find((m) => m.id === "core")!;
    const jobs = (para: string) => [...para.matchAll(/`(\/api\/v1\/[a-z/-]+)`/g)].map((m) => m[1]);
    const para = g.split("\n").find((l) => l.startsWith("**Jobs.**"))!;
    const [coreText, sddText] = para.split("SDD's jobs");
    expect(jobs(coreText).sort()).toEqual([...core.jobs].sort());
    expect(jobs(sddText).sort()).toEqual([...sdd.jobs].sort());
    // each job the guide names is a scheduled job, at the schedule the guide gives it (vercel.json; review round 6, L3)
    const crons = new Map((JSON.parse(readFileSync(join(APP, "vercel.json"), "utf8")) as { crons: { path: string; schedule: string }[] }).crons.map((c) => [c.path, c.schedule]));
    for (const j of jobs(para)) expect(crons.has(j), j).toBe(true);
    const when: Array<[string, string, RegExp]> = [["/api/v1/cron/export", "every 30 minutes", /^\*\/30 \* \* \* \*$/], ["/api/v1/cron/mirror", "hourly", /^\d+ \* \* \* \*$/],
      ["/api/v1/ops/health-check", "every 15 minutes", /^\*\/15 \* \* \* \*$/], ["/api/v1/ops/journal-check", "nightly", /^\d+ \d+ \* \* \*$/],
      ["/api/v1/ops/god-check", "nightly", /^\d+ \d+ \* \* \*$/]];
    for (const [j, words, cron] of when) { expect(crons.get(j), j).toMatch(cron); expect(para, j).toMatch(new RegExp(`${words}[^.]*\`${j}\`|\`${j}\`, ${words}`)); }
    // the skip log and the job's answer, as the route layer gives them
    const lib = code("app/api/_lib.ts");
    expect(lib).toContain("console.log(`skipped: module ${m.id} off`)");
    expect(g).toContain(`\`skipped: module ${sdd.id} off\``);
    // the refusal: status, error, reason, module and state, and the message's code and sentence
    const e = new DomainError("UNPROCESSABLE", moduleOffMessage(sdd));
    expect([e.status, e.code, e.reason, e.module]).toEqual([422, "UNPROCESSABLE", "module:module_off", sdd.id]);
    expect(lib).toContain('{ module: e.module, state: "off" }');
    // the route layer's guard throws exactly this refusal for a module that is off (review round 6, L3)
    expect(lib).toContain('throw new DomainError("UNPROCESSABLE", moduleOffMessage(m));');
    expect(g).toContain(`status 422`);
    for (const f of [`"error": "${e.code}"`, `"reason": "${e.reason}"`, `"module": "${sdd.id}"`, `"state": "off"`]) expect(g, f).toContain(`\`${f}\``);
    expect(g).toContain(`\`${moduleOffCode(sdd.id)}\` followed by "${moduleOffStatement(sdd)}"`);
    expect(new DomainError("FORBIDDEN", "[module:not_owner]").reason).toBe("module:not_owner");
    expect(g).toContain('status 403 and `"reason": "module:not_owner"`');
    // backups leave the AI key table out (0118's export_excluded_tables): no sentence of the whole operator guide that speaks of a
    // backup, an export or a restore says "every table" without that exception, or a form that is true of what a copy holds
    // (review round 6, M3; review round 7, the scan widened to the whole guide). The guide's hard-wrapped lines are joined first.
    const excluded = readFileSync(join(APP, "supabase", "migrations", "0118_export_excludes_keys.sql"), "utf8");
    expect(excluded).toMatch(/the tables no copy may hold: provider_keys/);
    const sentences = guide.split(/\n\s*\n/).flatMap((p) => p.replace(/\s*\n\s*/g, " ").split(/(?<=\.) /));
    const copies = sentences.filter((x) => /every table/.test(x) && /backup|export|restore/i.test(x));
    expect(copies.length).toBeGreaterThanOrEqual(4);   // the upgrade's backup, the exports, the restore's check and section 14
    for (const sentence of copies)
      expect(sentence, sentence).toMatch(/every table (except the AI key table|the backup holds|against the manifest)/);
    expect(g).toContain("cover every table except the AI key table (section 7");
    // the restore and the upgrade are the core's declared owner-session writers (revision v0.26.1); the guide says so, and that
    // an upgrade with SDD off applies a migration writing SDD's records, with no known limit left (DEC-361)
    expect(core.coreWriters).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: "restore", by: "owner session", path: "installer/restore-export.mjs" }),
      expect.objectContaining({ name: "upgrade", by: "owner session", path: "installer/apply.mjs" })]));
    expect(g).toContain("the restore is one of the core's declared writers, run in your session as the database's owner, whose writes the module guard lets through");
    const upgrade = g.split("\n").find((l) => l.startsWith("**The upgrade with SDD off.**"))!;
    expect(upgrade).toContain("The upgrade is one of the core's declared writers: its migrations run in your session as the database's owner");
    expect(upgrade).toContain("a migration that inserts, updates or deletes rows of SDD's tables applies with SDD off");
    expect(upgrade).toContain("SDD is still off afterwards");
    expect(upgrade).not.toMatch(/known limit|switch SDD on before the upgrade/i);
    expect(g).not.toMatch(/Known limit/);
    // the owner's role is what the guard accepts (0144's module_write_allowed), so the guide's statement holds for the operator's SQL too
    const guard = readFileSync(join(APP, "supabase", "migrations", "0144_module_record_guards.sql"), "utf8");
    expect(guard).toMatch(/pg_has_role\(v_role, \(select relowner from pg_class where oid = p_table\), 'MEMBER'\)/);
    expect(upgrade).toContain("the switch limits the application's requests, not your own SQL");
    // a request's write is refused by the database with the same code
    expect(g).toContain(`The database refuses a request's write of SDD's records with the same code`);
    // the unread state: the route answers 500 INTERNAL (_lib's guard throws a plain Error), the screens' statement
    expect(lib).toContain('throw new Error(`module guard: the state of ${m.id} could not be read`)');
    expect(lib).toContain('{ error: "INTERNAL" }, { status: 500 }');
    expect(g).toContain('answer 500 (`"error": "INTERNAL"`)');
    expect(g).toContain(`"${moduleUnreadStatement(sdd)}"`);
  });
  it("both guides keep one line per paragraph in their module sections (no hard wrap)", () => {
    for (const [f, h] of [["org-admin.md", "## Modules (SDD-MOD-01)"], ["operator.md", "## 14. Modules switched off"]] as const) {
      const s = section(docs(f), h);
      const lines = s.split("\n").filter((l) => l.trim());
      // a paragraph is one line: no line ends inside a sentence
      expect(lines.filter((l) => !/[.:)"]$/.test(l.trim())), f).toEqual([]);
      expect(s, f).not.toMatch(/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u00a0]/);
    }
  });
});

// T-GOD02-08's operator guide (revision v0.26.4): the restore receipt, its runs and the removals after review, named as the restore
// tool and the checks have them
describe("the operator guide's restore receipts (T-GOD02-08; revision v0.26.4)", () => {
  const tool = readFileSync(join(APP, "installer", "restore-export.mjs"), "utf8");
  const anchor = readFileSync(join(APP, "installer", "god-anchor.mjs"), "utf8");
  const toolLines = guide.split("\n").filter((l) => l.includes("installer/restore-export.mjs") && l.includes("--target"));
  it("every restore tool command it gives uses only the tool's options, and it names the receipt's options", () => {
    const usage = /usage: restore-export\.mjs[\s\S]*?process\.exit\(2\)/.exec(tool)![0];
    const toolOptions = new Set([...usage.matchAll(/(--[a-z][a-z0-9-]*)/g)].map((m) => m[1]));
    expect(toolLines.length).toBeGreaterThanOrEqual(2);
    for (const l of toolLines) expect([...l.matchAll(/(?<![\w-])(--[a-z][a-z0-9-]*)/g)].map((m) => m[1]).filter((o) => !toolOptions.has(o)), l).toEqual([]);
    for (const o of ["--receipt", "--carry-from", "--pending-dir"]) { expect(toolOptions.has(o), o).toBe(true); expect(guide, o).toContain(`\`${o}`); }
  });
  it("names the pending file as the tool writes it, the store's paths, and every receipt rule the checks raise", () => {
    expect(tool).toContain("pendingName(fields.seq, fields.entry_sha256)");
    expect(anchor).toContain("export const pendingName = (seq, sha) => `god-restore-pending-${seq}-${sha}.json`;");
    expect(guide).toContain("`god-restore-pending-<entry>-<digest>.json`");
    expect(anchor).toContain("export const markerPath = (target, from) => `${RESTORES_PREFIX}${target}/carried-from-${from}.json`;");
    expect(guide).toContain("`god-restores/<new>/carried-from-<old>.json`");
    for (const reason of ["restore_unconfirmed", "restore_receipt_superseded", "anchor_missing", "backup_not_held", "retention_pinned", "restore_below_backup"]) {
      expect(anchor, reason).toContain(`"${reason}"`);
      expect(guide, reason).toContain(`\`${reason}\``);
    }
    // the steps an operator needs: keep the file, the descendant target, a restore in place by other means, the second carry, the marker, the removals
    for (const s of ["Keep that file, or save the printed contents as a file, until the receipt is confirmed", "Run the new restore's pending file with `--receipt` again",
      "A restore in place by other means (a Supabase daily backup restored over the project) is not used once the GOD record exists",
      "run the same `--carry-from <the old identity>` into the later project as well", "run the carry again to bring that receipt over",
      "A carry marker is no receipt", "Retention never removes a receipt, a manifest copy or a carry marker", "(remove those first)", "runbook's section 3"])
      expect(guide, s).toContain(s);
  });
  it("the runbook's restore steps name the receipt", () => {
    const runbook = readFileSync(join(APP, "..", "sdd", "plan", "ops", "runbook.md"), "utf8");
    const s3 = runbook.slice(runbook.indexOf("## 3."), runbook.indexOf("## 4."));
    for (const s of ["--receipt", "--carry-from", "god-restore-pending-", "docs/guide/operator.md"]) expect(s3, s).toContain(s);
  });
});

// review round 1 of v0.26.4 (L1, L2): the guide says what the export and the diagnostics do
describe("the operator guide's GOD record check, as the code does it (review round 1 of v0.26.4)", () => {
  const exportTs = readFileSync(join(APP, "src", "domain", "export.ts"), "utf8");
  const diagnostics = readFileSync(join(APP, "installer", "diagnostics.mjs"), "utf8");
  it("the export checks for a recovery once, before its snapshot, so a restore in that window shows as held: false (L1)", () => {
    expect(guide).not.toContain("no restore can run in between");
    expect(guide).toContain("The export checks for a recovery in progress once, before its snapshot, not between the snapshot and this check, so a restore begun in that window also shows as `held: false`");
    expect(exportTs).not.toMatch(/no restore can run in between/);
  });
  it("section 8 says when the diagnostics run the GOD record check and what fails it (L2)", () => {
    expect(diagnostics).toContain(`export const GOD_RECORD_MIGRATION = "0146";`);
    const s8 = guide.slice(guide.indexOf("\n## 8."), guide.indexOf("\n## 9."));
    for (const s of ["runs whenever the release you named has the GOD record (its migrations include 0146 or a later one)", "fails it (\"could not run\")",
      "Without the token the check passes when the chain verifies", "names no project reference (a custom domain), fails the check"])
      expect(s8, s).toContain(s);
  });
});

// review round 2 of v0.26.4 (M-1, L-3)
describe("the operator guide and the runbook, review round 2 of v0.26.4", () => {
  it("the order of the pending files when the new restore had no token, in the guide and the runbook (L-3)", () => {
    const runbook = readFileSync(join(APP, "..", "sdd", "plan", "ops", "runbook.md"), "utf8");
    // the guide states the new restore's second run once (GOD06 guide low): no "then the new one again" before the step that says it
    expect(guide).toContain("run the new restore's pending file first, then the earlier one. Run the new restore's pending file with `--receipt` again: it now carries the earlier receipt and removes itself.");
    expect(guide).not.toContain("then the earlier one, then the new one again");
    expect(guide).toContain("the new restore still writes its own receipt, using the store's token, names the earlier entry");
    expect(runbook).toContain("when the new restore had no token, run its pending file first, then the earlier one, then the new one again");
  });
  it("a backup's copy that cannot be read is backup_not_chain (M-1)", () => {
    expect(guide).toContain(`or that it "cannot be read" when the file is missing or has another digest than its manifest records`);
    expect(guide).not.toContain("copy of the record reads but is not a whole verified chain");
  });
});

// T-GOD02-08's guides (REQ-GOD-01, REQ-GOD-04, REQ-GOD-05, REQ-GOD-07, REQ-GOD-09, REQ-DIST-06, REQ-DIST-13): the organization owner's
// identities, credentials and grants, the approver's badge, and the operator's maintenance window and R-56, each named as the code has it
describe("the guides' GOD parts name what exists (T-GOD02-08)", () => {
  const docs = (f: string) => readFileSync(join(APP, "..", "docs", "guide", f), "utf8");
  const code = (p: string) => readFileSync(join(APP, "src", p), "utf8");
  const snapshot = readFileSync(join(APP, "supabase", "schema.snapshot.sql"), "utf8");
  // a paragraph of a guide that starts with its bold title
  const para = (g: string, title: string) => { const i = g.indexOf(title); expect(i, title).toBeGreaterThanOrEqual(0); return g.slice(i, g.indexOf("\n", i)); };
  // a control the guide quotes with "..." in place of the name the screen puts in it: each part around the name is in the screen
  const parts = (quoted: string) => quoted.split("...").map((p) => p.trim()).filter(Boolean);

  it("the organization owner's guide: the identity, credential and grant controls, the marks and the refusals", () => {
    const g = docs("org-admin.md"), admin = code("app/admin/AdminActions.tsx") + code("app/admin/page.tsx");
    const ids = para(g, "- **Agents and service identities**"), grants = para(g, "- **Granting the override right**");
    for (const [p, c] of [[ids, "Credential expires"], [ids, "Runs unattended, as a scheduled job"], [ids, "Register the identity"], [ids, "runs unattended"],
      [ids, "directed by a person"], [ids, "New credential expires"], [ids, "Rotate the credential of ..."], [ids, "Retire ..."], [grants, "Grant override right"],
      [grants, "Standing statement of the risks of ... acting where no person directs the session"], [grants, "Approve the statement and grant the override right to ..."],
      [grants, "Revoke override right"], [grants, "Revoke the override right of ..."]] as const) {
      expect(p, c).toContain(`"${c}"`);
      for (const part of parts(c)) expect(admin, part).toContain(part);
    }
    expect(ids).toContain("`Authorization: Bearer cyos_svc_...`");
    expect(code("domain/identities.ts")).toContain(`export const CREDENTIAL_PREFIX = "cyos_svc_";`);
    expect(code("domain/identities.ts")).toContain("[god:credential_expired]");
    expect(ids).toContain("`god:credential_expired`");
    for (const c of ["god:not_owner", "god:standing_statement_missing", "god:identity_retired"]) {
      expect(ids + grants, c).toContain(`\`${c}\``);
      expect(snapshot, c).toContain(`[${c}]`);
    }
    // only the organization owner registers an identity or rotates a credential (god:not_owner, never set aside)
    expect(snapshot).toContain("[god:not_owner] Only the organization owner rotates the credential of an agent or service identity.");
    expect(snapshot).toContain("[god:standing_statement_missing] A grant of GOD to an agent or service identity needs the standing statement");
  });

  it("the six GOD controls of the Organization screen send one request id for each intent (state audit of T-GOD02-08, M-3)", () => {
    const admin = code("app/admin/AdminActions.tsx");
    const fn = (name: string) => { const i = admin.indexOf(`export function ${name}(`); expect(i, name).toBeGreaterThanOrEqual(0); return admin.slice(i, admin.indexOf("\nexport ", i + 1)); };
    for (const name of ["IdentityRegister", "IdentityControls", "GodToggle"]) {
      const f = fn(name);
      expect(f, name).not.toContain("rid()");          // no request id made in the click: useAction's intent sender gives it
      expect(f, name).not.toMatch(/run\(api\(/);       // a promise skips the intent sender
      expect(f, name).toMatch(/run\(\{ url: /);
    }
  });

  it("the approver's guide: the badge as the delivery screen shows it, and the entry it opens", () => {
    const g = para(docs("approver.md"), "**The override badge (REQ-GOD-07; AC-GOD-02).**"), entries = code("app/god/GodEntries.tsx");
    expect(g).toContain("`<decision> — <the rules, in plain words> set aside by an override act of <holder>, approved by <approver> (<time>)`");
    expect(entries).toContain("{decision} — {e.rule_codes.map(ruleText).join(\"; \")} set aside by an override act of {who(e.holder, e.holder_kind)}, approved by {who(e.approver)} ({when(e.occurred_at)})");
    expect(g).toContain(`"(an agent)"`); expect(entries).toContain(`" (an agent)"`);
    expect(g).toContain(`"Statement, codes and fingerprints"`); expect(entries).toContain("Statement, codes and fingerprints");
    expect(code("app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page.tsx")).toContain("<GodBadges ");
    expect(code("app/projects/[projectId]/page.tsx")).toContain(`label: "Records"`);
  });

  it("the operator's guide: an act applied or used in a window names core:maintenance, and what can be lost to the restore (DEC-386, DEC-387)", () => {
    const title = "**Override acts and direction tokens during a maintenance window (REQ-GOD-05, REQ-GOD-09; DEC-386, DEC-387).**";
    const w = para(guide, title);
    for (const s of ["the application refuses every write with `core:maintenance`", "Only an act that names `core:maintenance` is applied or used during a window",
      "A restore can lose or overwrite the write of an act applied during a window", "A proposal, a cancellation, a direction token and a revocation made during a window can also be lost to the restore"])
      expect(w, s).toContain(s);
    // the three places where an act is applied or used refuse it in a window unless it names the maintenance rule: the approval, the
    // proposal of an identity that runs unattended (applied at once), and the use by a gate. Each function body is checked by name.
    const body = (name: string) => { const m = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?\\$function\\$;`).exec(snapshot); expect(m, name).not.toBeNull(); return m![0]; };
    // an act that names core:maintenance takes maintenance_guard's ROW SHARE lock in its place (T-CH01-01, review of 8b9dc7e84, L-1)
    expect(body("approve_god_act")).toContain("if not ('core:maintenance' = any(a.rule_codes)) then perform maintenance_guard(); else lock table maintenance_windows in row share mode; end if;");
    expect(body("propose_god_act")).toMatch(/if v_unattended then\s+if not \('core:maintenance' = any\(v_codes\)\) then perform maintenance_guard\(\); else lock table maintenance_windows in row share mode; end if;\s+end if;/);
    expect(body("use_god_act")).toContain("v_codes := god_act_usable_codes(");
    expect(body("god_act_usable_codes")).toContain("if not ('core:maintenance' = any(v_codes)) then perform maintenance_window_check(); end if;");
    expect(snapshot).toContain("raise exception 'ERR_MAINTENANCE: [core:maintenance]");
    // section 6's recovery flag and section 7's recovery mode point to it
    const s6 = guide.slice(guide.indexOf("\n## 6."), guide.indexOf("\n## 7."));
    expect(s6).toContain(`section 7 ("Override acts and direction tokens during a maintenance window")`);
    expect(guide).toContain("and end it there. Recovery mode is a maintenance window: the override act and direction token writes above stay open in it. The revocation of a paired credential also stays open.");
    // the runbook's restore steps say it too, and point to the guide's paragraph
    const runbook = readFileSync(join(APP, "..", "sdd", "plan", "ops", "runbook.md"), "utf8");
    const s3 = runbook.slice(runbook.indexOf("## 3."), runbook.indexOf("## 4."));
    for (const s of ["only an override act that names `core:maintenance` is applied or used", `section 7 ("Override acts and direction tokens during a maintenance window")`]) expect(s3, s).toContain(s);
  });

  it("the operator's guide: the revocation of a paired credential during a window, and the restore that undoes it (REQ-CH-03; DEC-452)", () => {
    const r = para(guide, "**Revoking a paired credential during a maintenance window (REQ-CH-03; DEC-452).**");
    for (const s of ["The application does not refuse this write", "The credential is refused at its next request",
      "A restore from a backup that was made before the revocation undoes it",
      "Then the credential is valid again until someone revokes it again or it expires",
      "As the organization owner, you can also revoke it yourself. The person does this on Connected devices (`/connect`). The organization owner does it on the Organization screen, People tab, \"Paired credentials\"."])
      expect(r, s).toContain(s);
  });

  it("the operator's guide: what the GOD record check cannot find (R-56)", () => {
    const r = para(guide, "**What the GOD record check cannot find (R-56).**");
    for (const s of ["the entries added after the newest backup", "can forge a confirmed restore", "make the manifest of the GOD record export or of the complete project archive read as intact",
      "the nightly job, the installer's diagnostics or the 30-minute export's own check"])
      expect(r, s).toContain(s);
  });

  it("the new GOD paragraphs are one line each and use plain keyboard characters outside quoted screen text", () => {
    const paragraphs = [para(docs("org-admin.md"), "- **Agents and service identities**"), para(docs("org-admin.md"), "- **Granting the override right**"),
      para(guide, "**What the GOD record check cannot find (R-56).**"), para(guide, "**Override acts and direction tokens during a maintenance window"),
      para(guide, "**Revoking a paired credential during a maintenance window"),
      para(docs("approver.md"), "**The override badge (REQ-GOD-07; AC-GOD-02).**").replace(/`[^`]*`/g, "")];
    for (const p of paragraphs) {
      expect(p.trim(), p.slice(0, 40)).toMatch(/[.)]$/);
      expect(p, p.slice(0, 40)).not.toMatch(/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u00a0]/);
    }
  });
});

describe("the lock-out recovery, the restore after an override act, and developer mode (T-GOD03-09; REQ-GOD-01, REQ-GOD-04, REQ-DIST-14; baseline R-78)", () => {
  const read = (...p: string[]) => readFileSync(join(APP, ...p), "utf8");
  const part = (g: string, title: string) => { const i = g.indexOf(title); expect(i, title).toBeGreaterThan(-1); const n = g.indexOf("\n## ", i + 1); return g.slice(i, n < 0 ? undefined : n); };
  const s16 = part(guide, "## 16. After an override act: the lock-out recovery and the restore");
  const dev = part(read("..", "docs", "guide", "org-admin.md"), "## The override right is developer mode (T-GOD03-09)");
  const snapshot = read("supabase", "schema.snapshot.sql");
  const body = (name: string) => { const m = new RegExp(`CREATE OR REPLACE FUNCTION public\\.${name}\\([\\s\\S]*?\\$function\\$;`).exec(snapshot); expect(m, name).not.toBeNull(); return m![0]; };

  it("each screen name and control that the two sections quote is in the screens", () => {
    const screens = [read("src", "app", "admin", "AdminActions.tsx"), read("src", "app", "admin", "page.tsx"), read("src", "app", "god", "page.tsx"), read("src", "ui", "Shell.tsx"), read("src", "ui", "DirectionTokens.tsx")].join("\n").replaceAll("&apos;", "'");
    const headings = [guide, read("..", "docs", "guide", "org-admin.md")].join("\n");
    const quoted = [...`${s16}\n${dev}`.matchAll(/"([^"\n]+)"/g)].map((m) => m[1]);
    expect(quoted).toEqual(expect.arrayContaining(["Recovery mode", "Start recovery (read-only)", "Export the override record", "End admission of ...", "Retire ...", "Revoke override right", "Revoke the override right of ...", "Admit this person again", "Grant override right"]));
    for (const q of quoted) {
      if (q === "developer mode") continue;   // the name of the idea, not of a control
      const parts = q.split("...").map((x) => x.trim()).filter(Boolean);
      const isHeading = new RegExp(`(^## |\\*\\*)${q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "m").test(headings);
      expect(isHeading || parts.every((x) => screens.includes(x)), q).toBe(true);
    }
    expect(read("src", "app", "god", "page.tsx")).toContain("Export the override record");
  });
  it("the sections of the guide that the two sections point to are there", () => {
    for (const [n, title] of [["5", "Install"], ["7", "Recover: export, restore, drill"], ["8", "Support diagnostics"], ["16", "After an override act"]]) expect(guide).toContain(`## ${n}. ${title}`);
    for (const t of ["**When no owner can sign in (owner recovery).**", "**After a failed upgrade.**", "**Drill.**", "**Restore**"]) expect(guide, t).toContain(t);
    expect(dev).toContain("operator guide, section 16"); expect(read("..", "sdd", "plan", "ops", "runbook.md")).toContain("`recover-owner`; `docs/guide/operator.md`, section 16");
  });
  it("the lock-out recovery is what the command and the database do", () => {
    expect(s16).toContain("Run `recover-owner` with that address"); expect(MODES).toContain("recover-owner");
    // the owner's own address is refused only while the owner is admitted and signs in with the recorded address
    expect(s16).toContain("the command refuses it only while that owner is still admitted and their address in the records is the address that they sign in with");
    expect(body("start_owner_recovery")).toMatch(/a\.effective_to is null and u\.admitted_at is not null\s+and lower\(btrim\(u\.email\)\) = coalesce\(lower\(btrim\(au\.email\)\)/);
    // the maintenance window: ended by the command, and named by the report; no window starts while the recovery is pending
    expect(s16).toContain("The command also ends an open maintenance window, and the report names the window.");
    expect(cli).toContain("select public.end_maintenance_for_owner_recovery($1, $2) as r"); expect(cli).toContain("maintenance_window_ended:");
    expect(s16).toContain("Nobody can start recovery mode while the recovery is pending, also not by an override act.");
    expect(body("set_maintenance")).toMatch(/if not found and exists \(select 1 from owner_recovery_pending\(\)\) then\s+raise exception 'ERR_CONFLICT: \[god:recovery_cancel_not_owner\]/);
    // no act stops it, and no handover runs while it waits
    expect(s16).toContain("No override act stops, changes or deletes the pending recovery, and the owner of that time cannot hand the role over. Only the command `stop-owner-recovery` stops it (section 5).");
    expect(body("hand_over_org_admin")).toMatch(/exists \(select 1 from owner_recovery_pending\(\)\) then[^\n]*\s+raise exception 'ERR_FORBIDDEN: \[god:recovery_cancel_not_owner\]/); expect(cli).toContain("select public.stop_owner_recovery($1, $2, $3) as r"); expect(body("installation_settings_recovery_fixed")).toContain("god:recovery_cancel_not_owner");
    // an owner whose own holding, admission or recorded address changed keeps the owner's acts: who is S asks for none of them, and the
    // owner grants the right to themselves again (tests/ui/organization_screen.test.ts does it on the screen)
    for (const t of ["**The owner's admission ended.**", "**The owner's override right ended.**", "**The owner's address in the records changed.**", "**Recovery mode is on.** It stops most writes (section 7)."]) expect(s16, t).toContain(t);
    expect(body("is_org_admin")).not.toMatch(/god_revoked_at|god_owner_row_holds|admitted_at|email/);
    // the two guides say the same: only the loss of the role is a lock-out, and the admission comes before the right
    expect(s16).toContain("When the admission also ended, the owner does that step first, because each other act of the owner waits for it.");
    const locked = dev.split("\n").find((l) => l.includes("**You can be locked out.**"))!;
    expect(locked).toContain("**You can be locked out.** An override act can give your role to another person or to an agent.");
    expect(locked).toContain('When an act ends only your admission or your override right, you still have that screen, and you need no recovery. On your own row of the People tab, press "Admit this person again" first, and then "Grant override right".');
    expect(s16).not.toContain("hands it back"); expect(s16).toContain("(`current-owner`)");
    expect(body("move_org_admin")).toContain("insert into org_admins (user_id, created_by) values (p_to, p_actor);");
    // it ends each other holding, and nothing else
    expect(s16).toContain("the override right of each other holder has ended. Nothing else ends");
    expect(body("move_org_admin")).toContain("update god_holders set effective_to = now(), revoked_by = p_to where effective_to is null and user_id <> p_to");
  });
  it("the restore: what the store keeps, and what the restored database holds again", () => {
    // the deleted rows are read from the export's own files: each table has one (export.ts), these three included
    for (const t of ["request_log", "god_acts", "god_direction_tokens"]) expect(s16, t).toContain(`\`tables/${t}.ndjson\``);
    expect(read("src", "domain", "export.ts")).toContain("`tables/${t.name}.ndjson`");
    expect(s16).toContain("Choose the newest complete export whose `snapshot_at` is before the act.");
    expect(s16).toContain(`the newest ${RETAIN_HALF_HOURLY} exports, which is about one day, and one export of each day for ${RETAIN_DAILY} days`);
    for (const s of ["it loses each change that people made after the export", "The restored database does not hold the entries that came after the export", "can hold the override right again", "a credential that somebody revoked after the export is valid again"]) expect(s16, s).toContain(s);
  });
  it("developer mode: what stays outside an override act, and each risk with its way back", () => {
    for (const s of ["An override act cannot change or delete an entry of the override record.", "No act skips the statement of the risks and its approval.", "it does not stop a pending owner recovery", "it does not send an improvement note", "it does not make a workstation confirmation valid for more than 30 days", "An act with a secret value in its inputs is refused."]) expect(dev, s).toContain(s);
    expect(ATTESTATION_NEVER_SET_ASIDE).toHaveProperty(["sdd:attestation_too_long"]);
    for (const c of ["god:god_record_append_only", "god:statement_not_approved", "god:recovery_cancel_not_owner", "god:secret_in_input"]) expect(GOD_NEVER_SET_ASIDE).toContain(c);
    for (const s of ["**You can be locked out.**", "**A part of the audit trail can go.**", "**Records can break.**", "**A restore loses data.**", "**An agent can act when nobody is present.**", "**A holder can act for you.**"]) expect(dev, s).toContain(s);
    // the kinds of row that are the audit trail outside the override record
    expect(body("god_audit_trail_kinds")).toMatch(/god_acts[\s\S]*god_direction_tokens[\s\S]*request_log/);
    for (const t of [dev, s16]) expect(t).toContain("An override act can delete other override acts, direction tokens and entries of the request log, or replace or empty a value in them.");
    // a change has the same warning since 0249, and the old value is gone
    expect(dev).toContain("A warning in strong text means that the act can lock you out, can delete a part of the audit trail, or can replace or empty a value in it.");
    expect(s16).toContain("the deleted rows and the old values are gone");
  });
  it("one line for each paragraph, and plain keyboard characters", () => {
    for (const t of [dev, s16]) {
      expect(t).not.toMatch(/[\u2013\u2014\u2018\u2019\u201c\u201d\u2026\u00a0]/);
      for (const l of t.split("\n").filter((x) => x.trim() && !x.startsWith("#"))) expect(l, l.slice(0, 60)).toMatch(/[.:]\**$/);
    }
  });
});
