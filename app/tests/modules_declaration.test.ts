// T-MOD01-01 deciding evidence, plan §6 rows MOD-01 and 85 (declaration part; spec REQ-MOD-01, REQ-MOD-02, REQ-MOD-09, AC-MOD-01,
// AC-85; ADR-014 point 1; DEC-248 clause 1): the modules are declared once in app/src/domain/modules.ts; every page file, route
// file and `vercel.json` job matches exactly one entry, and every entry matches something; the record kinds are the schema's tables,
// each declared once; the event kinds name declared record kinds and their columns; the core writers exist. The database's ids,
// record-kind triggers and core writers' table are compared with this file by T-MOD01-02 and T-MOD01-03, whose migrations add them.
import { describe, it, expect } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { MODULES, MODULE_CODES, MODULE_CODE_TEXT, MODULE_STATES, entriesOf, moduleOf, moduleOffCode, moduleOffMessage, pathMatches, switchableIds, type EntryKind, type ModuleEntry } from "@/domain/modules";
import { fromPostgres } from "@/domain/errors";
import { TERMS } from "@/ui/terms";

const APP = join(__dirname, "..");
const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
const tables = new Map([...snapshot.matchAll(/^CREATE TABLE public\.([a-z_0-9]+) \(\n([\s\S]*?)^\);/gm)].map((m) => [m[1], m[2]]));
const functions = new Set([...snapshot.matchAll(/^CREATE (?:OR REPLACE )?FUNCTION public\.([a-z_0-9]+)\(/gm)].map((m) => m[1]));

const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]);
const appDir = join(APP, "src/app");
/** A page or route file's path as the router serves it: route groups dropped, `[name]` segments kept. */
const served = (file: string) => "/" + relative(appDir, file).split(sep).slice(0, -1).filter((s) => !/^\(.*\)$/.test(s)).join("/");
const files = walk(appDir);
const pages = files.filter((f) => /\/page\.tsx?$/.test(f)).map(served);
const routes = files.filter((f) => /\/route\.ts$/.test(f)).map(served);
const crons = (JSON.parse(readFileSync(join(APP, "vercel.json"), "utf8")) as { crons: Array<{ path: string }> }).crons.map((c) => c.path);
const patterns = (kinds: readonly EntryKind[], modules: readonly ModuleEntry[] = MODULES) => modules.flatMap((m) => kinds.flatMap((k) => m[k].map((p) => ({ module: m.id, kind: k, p }))));

describe("the modules (REQ-MOD-01, REQ-MOD-02)", () => {
  it("are the core, sdd and evolve; the core is never switchable; each identifier is its name in lower case", () => {
    expect(MODULES.map((m) => m.id)).toEqual(["core", "sdd", "evolve"]);
    expect(switchableIds()).toEqual(["sdd", "evolve"]);
    for (const m of MODULES.filter((x) => x.switchable)) expect(m.id, m.name).toBe(m.name.toLowerCase());
    expect(MODULES.find((m) => m.id === "sdd")!.fullName).toBe("Spec-Driven Delivery");
  });
  it("evolve holds its identifier and name and nothing else until revision v0.27", () => {
    const e = MODULES.find((m) => m.id === "evolve")!;
    expect([e.screens, e.operations, e.jobs, e.recordKinds, e.eventKinds, e.streamReaders, e.terms, e.coreWriters ?? []].every((x) => x.length === 0)).toBe(true);
  });
  it("declares the states on and off and the codes module_off, not_owner and stream_not_permitted (AC-85)", () => {
    expect([...MODULE_STATES]).toEqual(["on", "off"]);
    expect([...MODULE_CODES]).toEqual(["module_off", "not_owner", "stream_not_permitted"]);
    expect(moduleOffCode("sdd")).toBe("[module:sdd:off]");
  });
  // audit M-1 (T-MOD01-08 audit): plan section 22 clause 1, the raised codes are tested equal to the declaration
  it("the codes the database raises are the declared codes, in both directions, and each module-off text is the declared one", () => {
    const raises = [...snapshot.matchAll(/raise exception '([^']*(?:''[^']*)*)'([^;]*);/g)].map((m) => ({ text: m[1].replace(/''/g, "'"), rest: m[2] }));
    const coded = raises.filter((r) => r.text.includes("[module:"));
    // every module code anywhere in the schema sits in one of these raises
    expect(coded.length).toBe([...snapshot.matchAll(/\[module:/g)].length);
    const codeOf = (t: string) => {
      const m = /^ERR_[A-Z_]+: \[module:(?:(%):off|([a-z_]+))\] /.exec(t);
      expect(m, t).not.toBeNull();
      return m![1] ? "module_off" : m![2];
    };
    expect([...new Set(coded.map((r) => codeOf(r.text)))].sort()).toEqual([...MODULE_CODES].sort());
    // the module-off raises: the same text in every place (0144's guard, 0145's read_module_events), and reaching a person as
    // the declared message of each switchable module
    const off = coded.filter((r) => codeOf(r.text) === "module_off");
    expect(off.length).toBeGreaterThanOrEqual(2);
    expect(new Set(off.map((r) => r.text)).size).toBe(1);
    for (const m of MODULES.filter((x) => x.switchable)) {
      const e = fromPostgres({ message: off[0].text.replace("%", m.id) });
      expect(e, m.id).toMatchObject({ code: "UNPROCESSABLE", reason: "module:module_off", module: m.id, message: moduleOffMessage(m) });
    }
    // not_owner carries its declared sentence wherever it is raised
    const owner = coded.filter((r) => codeOf(r.text) === "not_owner");
    expect(owner.length).toBeGreaterThan(0);
    for (const r of owner) expect(r.text).toBe(`ERR_FORBIDDEN: [module:not_owner] ${MODULE_CODE_TEXT.not_owner.sentence}`);
  });
  it("help's glossary terms: every term is SDD's, the core gives none, each term once (REQ-MOD-02, AC-MOD-01; review round 4, M-1)", () => {
    const of = (id: string) => MODULES.find((m) => m.id === id)!.terms;
    expect(of("core")).toEqual([]);
    expect(of("sdd")).toEqual(TERMS);
    expect(of("evolve")).toEqual([]);
    const all = MODULES.flatMap((m) => m.terms);
    expect(all).toHaveLength(TERMS.length);
    expect(new Set(all)).toEqual(new Set(TERMS));
    expect(TERMS.filter((t) => /\bGOD\b|holder/i.test(t.term))).toEqual([]);   // no GOD holder term to declare under the core
  });
  it("no module permits a reader of its events in the first release, and only declared modules could be named (D-048)", () => {
    // streamReaders is the publisher's list of the modules that may read its events (REQ-MOD-02); the test reader `probe` is
    // declared only in tests/module_events_reader.test.ts
    const ids = MODULES.map((m) => m.id);
    for (const m of MODULES) { expect(m.streamReaders).toEqual([]); for (const r of m.streamReaders) expect(ids).toContain(r); }
    expect(ids).not.toContain("probe");
  });
});

describe("a path pattern", () => {
  it("is exact segment by segment, `[name]` matching any one segment, and `/*` covering the path and everything below", () => {
    expect(pathMatches("/", "/")).toBe(true);
    expect(pathMatches("/", "/admin")).toBe(false);
    expect(pathMatches("/help", "/help/example")).toBe(false);
    expect(pathMatches("/projects/*", "/projects")).toBe(true);
    expect(pathMatches("/projects/*", "/projects/abc/packages/def")).toBe(true);
    expect(pathMatches("/projects/*", "/projectsx")).toBe(false);
    expect(pathMatches("/api/v1/projects/[projectId]/members", "/api/v1/projects/0f/members")).toBe(true);
    expect(pathMatches("/api/v1/projects/[projectId]/members", "/api/v1/projects/0f/members/1")).toBe(false);
  });
});

describe("every page, route and job is declared to exactly one entry (AC-85, REQ-MOD-02)", () => {
  it("finds the application's pages, routes and jobs", () => {
    expect(pages.length).toBeGreaterThanOrEqual(15);
    expect(routes.length).toBeGreaterThanOrEqual(100);
    expect(crons).toHaveLength(9);   // 0149 (T-GOD02-06): the GOD record check; 0175 (T-ENT01-03): the entitlement fetch; 0255 (T-ENT01-04): the update check
  });
  it("each page file matches exactly one screen pattern", () => {
    for (const p of pages) expect(patterns(["screens"]).filter((x) => pathMatches(x.p, p)).map((x) => `${x.module}:${x.p}`), p).toHaveLength(1);
  });
  it("each route file matches exactly one operation or job pattern, and no screen pattern", () => {
    for (const r of routes) {
      expect(patterns(["operations", "jobs"]).filter((x) => pathMatches(x.p, r)).map((x) => `${x.module}:${x.p}`), r).toHaveLength(1);
      expect(entriesOf(r, ["screens"]), r).toEqual([]);
    }
  });
  it("each vercel.json job matches exactly one job pattern, which serves it as a route", () => {
    for (const c of crons) {
      expect(patterns(["jobs"]).filter((x) => pathMatches(x.p, c)).map((x) => `${x.module}:${x.p}`), c).toHaveLength(1);
      expect(routes, c).toContain(c);
    }
    for (const j of patterns(["jobs"])) expect(crons, j.p).toContain(j.p);
  });
  it("every declared pattern matches a page, a route or a job, so the declaration names nothing that does not exist", () => {
    for (const x of patterns(["screens"])) expect(pages.some((p) => pathMatches(x.p, p)), x.p).toBe(true);
    for (const x of patterns(["operations"])) expect(routes.some((r) => pathMatches(x.p, r)), x.p).toBe(true);
  });
  it("a path no entry declares fails, and one two entries declare is seen as two", () => {
    expect(moduleOf("/nowhere", ["screens", "operations", "jobs"])).toBeNull();
    const twice: ModuleEntry = { ...MODULES[2], id: "twice", name: "TWICE", screens: ["/keys"] };
    expect(entriesOf("/keys", ["screens"], [...MODULES, twice]).map((m) => m.id)).toEqual(["sdd", "twice"]);
  });
  it("assigns as REQ-MOD-02 says: SDD's screens, routes and jobs, the core's sign-in, admission, owner, GOD, AI tab, operator and backup", () => {
    const of = (p: string) => moduleOf(p, ["screens", "operations", "jobs"])?.id;
    for (const p of ["/projects/[projectId]", "/devices", "/keys", "/help/example", "/api/v1/exports", "/api/v1/admin/projects/[projectId]/members/[userId]",
      "/api/v1/cron/inference", "/api/v1/cron/notices", "/api/v1/ops/journal-check"]) expect(of(p), p).toBe("sdd");
    for (const p of ["/", "/admin", "/help", "/auth/signin", "/api/v1/admin/users/[userId]/admission", "/api/v1/admin/owner/handover",
      "/api/v1/admin/god/grants", "/api/v1/admin/maintenance", "/api/v1/admin/profiles", "/api/v1/health", "/api/v1/cron/export",
      "/api/v1/cron/mirror", "/api/v1/ops/health-check", "/api/v1/ops/god-check", "/god", "/api/v1/god/record", "/api/v1/god/record/export",
      "/api/v1/god/projects/[projectId]/entries"]) expect(of(p), p).toBe("core");
  });
});

describe("record kinds, event kinds and core writers (ADR-014 points 1 and 4, ADR-015 point 2)", () => {
  it("each record kind is a table of the schema, declared to one module only", () => {
    const all = MODULES.flatMap((m) => m.recordKinds);
    expect(new Set(all).size).toBe(all.length);
    for (const k of all) expect(tables.has(k), k).toBe(true);
  });
  it("each event kind is declared once; a record kind's event names a kind of its own module and columns of its table", () => {
    const kinds = MODULES.flatMap((m) => m.eventKinds.map((e) => e.kind));
    expect(new Set(kinds).size).toBe(kinds.length);
    for (const m of MODULES) for (const e of m.eventKinds) {
      if (!("recordKind" in e.source)) { expect(e.source.fn, e.kind).toMatch(/^[a-z_]+$/); continue; }
      expect(m.recordKinds, e.kind).toContain(e.source.recordKind);
      const body = tables.get(e.source.recordKind)!;
      const on = e.source.on;
      const cols = "insert" in on ? Object.keys(on.where ?? {}) : [on.column];
      for (const c of cols) expect(body, `${e.kind}: ${c}`).toMatch(new RegExp(`^  ${c} `, "m"));
      // the subject is the row's id; the actor a user column; a stored digest a text column (ADR-015 point 2)
      expect(body, `${e.kind}: id`).toMatch(/^ {2}id uuid /m);
      expect(body, `${e.kind}: ${e.source.actor}`).toMatch(new RegExp(`^  ${e.source.actor} uuid`, "m"));
      if (e.source.digest) expect(body, `${e.kind}: ${e.source.digest}`).toMatch(new RegExp(`^  ${e.source.digest} text NOT NULL`, "m"));
    }
  });
  it("the core publishes module_switched from set_module_state and god_record_entry from append_god_entry, and SDD the kinds of REQ-MOD-08", () => {
    expect(MODULES.find((m) => m.id === "core")!.eventKinds).toEqual([{ kind: "module_switched", source: { fn: "set_module_state" } },
      { kind: "god_record_entry", source: { fn: "append_god_entry" } }]);   // T-GOD02-01
    const sdd = MODULES.find((m) => m.id === "sdd")!.eventKinds.map((e) => e.kind);
    for (const k of ["revision_ready", "gate1_verdict", "gate2_verdict", "delivery_submitted", "assessment_recorded", "regeneration_proof_recorded",
      "review_recorded", "independent_review_recorded", "finding_raised", "finding_resolution_recorded", "release_recorded",
      "membership_started", "membership_ended", "approver_assigned", "evidence_reviewer_designated", "evidence_reviewer_ended"]) expect(sdd).toContain(k);
    expect(sdd).not.toContain("approver_ended");   // an approver change is approver_assigned (T-MOD01-05)
  });
  it("the core writers are the core's alone: end_admission, the owner's handover, the ends of a person's and of an identity's rights, the revocation of GOD, the retirement and its trigger, a person's own notices off (functions), the export log's entitlement trigger (a row trigger), the restore and the upgrade (owner sessions), each existing", () => {
    expect(MODULES.filter((m) => m.coreWriters?.length).map((m) => m.id)).toEqual(["core"]);
    const w = MODULES.find((m) => m.id === "core")!.coreWriters!;
    expect(w.map((x) => [x.name, x.by])).toEqual([["end_admission", "function"], ["hand_over_org_admin", "function"],
      ["end_admission_rights", "function"], ["end_identity_rights", "function"], ["revoke_god", "function"], ["retire_service_identity", "function"],
      ["service_identity_retired_memberships", "function"], ["turn_notices_off", "function"], ["exports_entitled_export", "row trigger"], ["restore", "owner session"], ["upgrade", "owner session"]]);
    expect(w.filter((x) => x.by === "owner session").map((x) => x.path)).toEqual(["installer/restore-export.mjs", "installer/apply.mjs"]);
    for (const x of w) if (x.by !== "owner session") expect(functions.has(x.name), x.name).toBe(true); else expect(existsSync(join(APP, x.path)), x.path).toBe(true);
  });
});

describe("a module added to the declaration (AC-MOD-01)", () => {
  it("is in the list of switchable modules with no other edit", () => {
    const synthetic: ModuleEntry = { id: "rehearsal", name: "REHEARSAL", switchable: true, screens: [], operations: [], jobs: [], recordKinds: [],
      eventKinds: [], streamReaders: [], terms: [] };
    expect(switchableIds([...MODULES, synthetic])).toEqual(["sdd", "evolve", "rehearsal"]);
  });
});
