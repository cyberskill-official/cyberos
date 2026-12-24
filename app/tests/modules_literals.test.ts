// mod01-audit-monthly L-2 (audit of e7f79ab5f; DEC-248 clause 1): some SQL functions and server files gate on a module by its literal
// id. This maps each literal to the declared module (src/domain/modules.ts) of the record kinds or the paths that it guards, so a
// record kind or a path that moves to another module fails here until the literal moves too; and a new literal fails until it is
// listed here with what it guards.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { MODULES, moduleOf, pathMatches } from "@/domain/modules";
import { ADMISSION_END_SDD_ACTS } from "@/domain/membership";

const APP = join(__dirname, "..");
const read = (f: string) => readFileSync(join(APP, f), "utf8");
const moduleOfKind = (table: string) => MODULES.filter((m) => m.recordKinds.includes(table)).map((m) => m.id);
const moduleOfPath = (path: string) => moduleOf(path, ["operations", "jobs"])?.id;

/** Each function of the schema that asks for a module's state by a literal: the record kinds whose rows the answer guards. */
const SQL: Record<string, string[]> = {
  is_member_here: ["memberships"],
  set_profile_enabled: ["inference_jobs", "allowance_reservations"],   // expire_jobs ends the profile's queued requests
  resume_view: ["projects", "memberships", "approver_assignments", "evidence_reviewer_designations"],
  org_admin_view: ["projects", "memberships", "approver_assignments", "evidence_reviewer_designations"],
};
/** Each server file that asks for one module's state by a literal: the record kinds and the request paths that it guards. */
const FILES: Record<string, { kinds: string[]; paths: string[] }> = {
  "src/domain/notices.ts": { kinds: ["sent_notices", "notice_observations", "person_notice_settings"], paths: ["/api/v1/cron/notices"] },
  "src/app/api/v1/admin/users/[userId]/admission/route.ts": { kinds: ["approver_assignments", "evidence_reviewer_designations"], paths: [] },
  "src/domain/membership.ts": { kinds: ["approver_assignments", "evidence_reviewer_designations"], paths: [] },
};
/** The body of a function as the snapshot has it (the snapshot names a function once for each overload). */
const functionsOf = (sql: string) => [...sql.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\([\s\S]*?^AS (\$[a-z_]*\$)([\s\S]*?)\2/gm)].map((m) => ({ name: m[1], body: m[3].replace(/--[^\n]*/g, "") }));

describe("a module named by a literal guards records and paths of that declared module", () => {
  const gates = functionsOf(read("supabase/schema.snapshot.sql")).map((f) => ({ name: f.name, ids: [...f.body.matchAll(/\bmodule_(?:state|readable)\('([a-z]+)'/g)].map((m) => m[1]) })).filter((f) => f.ids.length > 0);
  it("in the schema: every function that asks by a literal is listed, and each kind that it guards is declared by that module", () => {
    expect([...new Set(gates.map((g) => g.name))].sort()).toEqual(Object.keys(SQL).sort());
    for (const g of gates) for (const kind of SQL[g.name]) for (const id of g.ids) expect(moduleOfKind(kind), `${g.name}: ${kind}`).toEqual([id]);
  });
  it("each function reads or writes the kinds listed for it", () => {
    const all = new Map(functionsOf(read("supabase/schema.snapshot.sql")).map((f) => [f.name, f.body]));
    // the functions through which the gated part reaches a kind
    const through: Record<string, string[]> = { is_member_here: ["is_current_member"], set_profile_enabled: ["expire_jobs", "settle_job_reservation"], resume_view: ["is_current_member"], org_admin_view: ["current_evidence_reviewer", "project_members_json"] };
    for (const [name, kinds] of Object.entries(SQL)) {
      const text = [name, ...through[name]].map((n) => all.get(n) ?? "").join("\n");
      for (const kind of kinds) expect(new RegExp(`\\b${kind}\\b`).test(text), `${name}: ${kind}`).toBe(true);
    }
  });
  it("in the server: every file that asks for one module by a literal is listed, and what it guards is declared by that module", () => {
    const files = readdirSync(join(APP, "src"), { recursive: true }).map((f) => join("src", String(f))).filter((f) => /\.tsx?$/.test(f));
    const asks = /moduleStatus\(\w+, "([a-z]+)"\)|(?:module|screen)States\([^;\n]*\["([a-z]+)"\]\)|shownState\([^;\n]*, "([a-z]+)"\)|\bm\.id === "([a-z]+)"/g;
    const found = files.map((f) => ({ f, ids: [...read(f).matchAll(asks)].map((m) => m[1] ?? m[2] ?? m[3] ?? m[4]) })).filter((x) => x.ids.length > 0);
    expect(found.map((x) => x.f).sort()).toEqual(Object.keys(FILES).sort());
    for (const { f, ids } of found) for (const id of ids) {
      for (const kind of FILES[f].kinds) expect(moduleOfKind(kind), `${f}: ${kind}`).toEqual([id]);
      for (const path of FILES[f].paths) expect(moduleOfPath(path), `${f}: ${path}`).toBe(id);
    }
  });
  it("the acts that clear an admission's refusal are routes of the module that the message names", () => {
    const route: Record<string, string> = { "core:person_is_approver": "/api/v1/projects/[projectId]/approver", "core:person_is_evidence_reviewer": "/api/v1/projects/[projectId]/evidence-reviewer" };
    expect(Object.keys(ADMISSION_END_SDD_ACTS).sort()).toEqual(Object.keys(route).sort());
    for (const path of Object.values(route)) {
      expect(readFileSync(join(APP, "src/app", path, "route.ts"), "utf8"), path).toContain("export const POST");
      expect(MODULES.filter((m) => m.operations.some((p) => pathMatches(p, path))).map((m) => m.id), path).toEqual(["sdd"]);
    }
  });
});
