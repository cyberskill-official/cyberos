// T-ENT01-06 deciding evidence, plan section 6 row ENT-01 (REQ-ENT-05, AC-ENT-01; constitution v0.19 C-06 and C-07; DEC-593): while
// SDD is not entitled, the organization owner exports the archive of each project, also of a project they are not a member of, from the
// list on the Modules tab, and the application records each export. This is the one exception to the membership rule, so most tests
// here are on what stays closed: each other person, each other request of SDD, each other export, and the same export while SDD is
// entitled. Security-sensitive. Real page, routes and guard on a PGlite of its own: the entitlement's tables are append-only.
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { ReactElement } from "react";
import { as, ctx, req, res, rpcCalls, state, serverMock } from "./_harness";
import { entitleModules, openLocal, seed, U, withRollback } from "../db";
import { rid, teamFixtures } from "../team-fixtures";
import { MODULES, moduleOf } from "@/domain/modules";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import * as Exports from "@/app/api/v1/exports/route";
import AdminPage from "@/app/admin/page";
import { ARCHIVE_HAS } from "@/app/admin/ExportAfterEnd";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const f = teamFixtures(() => state.db!);
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const URL_ = "http://test.local/api/v1/exports";
const post = (who: string, kind: string, scope: object, requestId = randomUUID()) => { as(who); return res(Exports.POST(req("POST", { kind, scope, requestId }, URL_))); };
const archive = (who: string, projectId: string, requestId: ReturnType<typeof randomUUID> = randomUUID()) => post(who, "project-archive", { projectId }, requestId);
const exportsOf = (p: string) => q<{ id: string; created_by: string; kind: string }>(`select id, created_by, kind from exports where project_id = $1 order by created_at`, [p]);
const list = async (who: string) => (await q<{ r: { open: boolean; projects: Array<{ project_id: string; name: string; last_exported_at: string | null }> } }>(`select projects_for_final_export($1) as r`, [who]))[0].r;
const panel = async () => { as(U.stephen); const h = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab: "modules" }) })); return h.split('aria-label="Modules tab"')[1] ?? ""; };
const message = (p: Promise<unknown>) => p.then(() => "not refused", (e: Error) => e.message);

/** `other`: a project whose approver is `approver`; S is no member of it. */
let approver: string, member: string, holder: string, other: string, pkg: string, rev: { id: string; sha: string };
beforeAll(async () => {
  state.db = await openLocal(); ({ project: state.project } = await seed(state.db));
  approver = await f.person("Approver"); member = await f.person("Member"); holder = await f.person("Holder");
  ({ project: other, pkg } = await f.project(approver, [member]));
  await q(`update projects set name = 'Other project' where id = $1`, [other]);
  rev = await f.revision(pkg, approver); await f.review(rev, member); await f.approve(rev, approver);
  await f.rpc("grant_god", [holder, U.stephen, rid()]);
}, 120_000);
beforeEach(() => as(U.stephen));

describe("while SDD is entitled", () => {
  it("the export of a project that the owner is not a member of is refused as not found, and nothing is stored", async () => {
    rpcCalls.length = 0;
    const r = await archive(U.stephen, other);
    expect([r.status, r.body.error]).toEqual([404, "NOT_FOUND"]);
    // refused by the right alone: the route goes on to no read of the GOD record and to no export
    expect(rpcCalls.map((c) => c.fn).slice(-3)).toEqual(["is_current_approver", "owner_export_after_end", "is_current_member"]);
    expect(await message(f.rpc("export_project_archive", [other, U.stephen, rid()]))).toMatch(/\[C-06-membership\]/);
    expect(await exportsOf(other)).toEqual([]);
    expect((await archive(approver, other)).status).toBe(201);   // the approver exports as before
  });
  it("the Modules tab has no list, and the database names no project", async () => {
    expect(await list(U.stephen)).toEqual({ open: false, projects: [] });
    const html = await panel();
    expect(html).not.toContain("Export your projects"); expect(html).not.toContain("Other project");
  });
  it("an entitled SDD that the owner switched off opens nothing", async () => {
    await f.rpc("set_module_state", ["sdd", "off", U.stephen, rid()]);
    try {
      expect((await archive(U.stephen, other)).body.reason).toBe("module:module_off");
      expect(await message(f.rpc("export_project_archive", [other, U.stephen, rid()]))).toMatch(/\[C-06-membership\]/);
      expect((await list(U.stephen)).open).toBe(false);
    } finally { await f.rpc("set_module_state", ["sdd", "on", U.stephen, rid()]); }
  });
});

describe("while SDD is not entitled", () => {
  const first = randomUUID(); let made: { export_id: string; manifest_sha256: string };
  beforeAll(async () => { await entitleModules(state.db!, ["evolve"]); });

  it("the Modules tab lists each project with an export button, and says which ones the owner exported", async () => {
    const l = await list(U.stephen);
    expect(l.open).toBe(true);
    expect(l.projects.map((p) => [p.project_id, p.name, p.last_exported_at])).toEqual([[state.project, "First project", null], [other, "Other project", null]]);
    const html = await panel();
    expect(html).toContain("<h2>Export your projects</h2>");
    for (const n of ["First project", "Other project"]) expect(html).toContain(`aria-label="Export this project: ${n}"`);
    expect(html.match(/not exported by you yet/g)).toHaveLength(2);
  });
  it("the owner exports a project they are not a member of: the complete records, one row in the export log and one in the request log", async () => {
    const before = (await exportsOf(other)).length;
    const r = await archive(U.stephen, other, first);
    expect(r.status).toBe(201); made = r.body;
    expect(r.body.manifest.project).toEqual({ id: other, name: "Other project" });
    const records = r.body.manifest.records as Array<{ type: string; id: string; path: string; sha256: string }>;
    expect(records.map((x) => x.type).sort()).toEqual(["decision", "package_revision", "review"]);
    for (const x of records) expect((await q<{ s: string }>(`select canonical_sha256($1::jsonb) as s`, [JSON.stringify(r.body.files[x.path])]))[0].s, x.path).toBe(x.sha256);
    // the types of the archive, as the text of the screen and of the guide names them; a change here changes both texts
    const source = (await q<{ s: string }>(`select pg_get_functiondef('export_project_archive(uuid, uuid, uuid)'::regprocedure) as s`))[0].s;
    const types = [...source.matchAll(/'type', '(\w+)'/g)].map((m) => m[1].replaceAll("_", " "));
    expect(types.sort()).toEqual(["decision", "draft version", "independent review", "package revision", "review"]);
    for (const t of types) expect(ARCHIVE_HAS, t).toContain(`${t}s`);
    const rows = await exportsOf(other);
    expect(rows).toHaveLength(before + 1);
    expect(rows.at(-1)).toEqual({ id: made.export_id, created_by: U.stephen, kind: "project-archive" });
    expect(await q(`select operation, actor_id from request_log where request_id = $1`, [first])).toEqual([{ operation: "export_project_archive", actor_id: U.stephen }]);
    expect((await list(U.stephen)).projects.find((p) => p.project_id === other)!.last_exported_at).not.toBeNull();
    const html = await panel();
    expect(html.match(/last exported by you/g)).toHaveLength(1); expect(html.match(/not exported by you yet/g)).toHaveLength(1);
  });
  it("the same request again gets the first answer and stores no second export", async () => {
    const n = (await exportsOf(other)).length;
    const r = await archive(U.stephen, other, first);
    expect([r.status, r.body.export_id, r.body.manifest_sha256]).toEqual([201, made.export_id, made.manifest_sha256]);
    expect(await exportsOf(other)).toHaveLength(n);
  });
  it("the owner exports a project they are a member of, also when they are not its approver", async () => {
    expect((await archive(U.stephen, state.project)).status).toBe(201);
    await withRollback(state.db!, async () => {
      await q(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $2)`, [other, U.stephen]);
      expect((await archive(U.stephen, other)).status).toBe(201);
    });
  });
  it("an unknown project is not found, and nothing is stored", async () => {
    const n = (await q(`select 1 from exports`)).length;
    expect((await archive(U.stephen, randomUUID())).status).toBe(404);
    expect(await q(`select 1 from exports`)).toHaveLength(n);
  });
  it("nobody else exports: the approver, a member, a holder of the override right, a person of no project", async () => {
    const n = (await exportsOf(other)).length;
    for (const [who, name] of [[approver, "approver"], [member, "member"], [holder, "holder"], [U.outsider, "outsider"]]) {
      const r = await archive(who, other);
      expect([r.status, r.body.reason], name).toEqual([422, "entitlement:entitlement_missing"]);
      expect(await message(f.rpc("export_project_archive", [other, who, rid()])), name).toMatch(/\[(C-06-membership|sdd:not_approver|entitlement:entitlement_missing)\]/);
      expect(await message(list(who)), name).toMatch(/\[core:not_owner\]/);
      // an export that the owner made is not read by another person either; the approver keeps the read of the project's own exports
      if (who !== approver) expect(await message(f.rpc("export_archive_response", [made.export_id, who])), name).toMatch(/\[sdd:not_approver\]/);
    }
    as(null); expect((await res(Exports.POST(req("POST", { kind: "project-archive", scope: { projectId: other }, requestId: randomUUID() }, URL_)))).status).toBe(401);
    expect(await exportsOf(other)).toHaveLength(n);
  });
  it("the exception follows the owner's role: after a handover the earlier owner exports nothing more, and an owner whose admission ended neither", async () => {
    await withRollback(state.db!, async () => {
      await q(`update org_admins set effective_to = now() where user_id = $1`, [U.stephen]);
      await q(`insert into org_admins (user_id, created_by) values ($1, $1)`, [U.demo]);
      expect(await q(`select owner_export_after_end($1) as earlier, owner_export_after_end($2) as new`, [U.stephen, U.demo])).toEqual([{ earlier: false, new: true }]);
      expect((await archive(U.stephen, other)).status).toBe(422);
      expect((await archive(U.demo, other)).status).toBe(201);
    });
    await withRollback(state.db!, async () => {
      await q(`update users set admitted_at = null where id = $1`, [U.stephen]);
      expect(await q(`select owner_export_after_end($1) as r`, [U.stephen])).toEqual([{ r: false }]);
    });
    expect(await q(`select owner_export_after_end(null) as r`)).toEqual([{ r: false }]);
  });
  it("the owner's other exports of such a project stay closed: the task bundle and the review bundle", async () => {
    for (const [kind, scope] of [["task-bundle", { revisionId: rev.id }], ["review-bundle", { revisionId: rev.id }]] as const)
      expect((await post(U.stephen, kind, scope)).status, kind).toBe(404);
    expect((await exportsOf(other)).every((e) => e.kind === "project-archive")).toBe(true);
  });
  it("each other request of SDD stays refused for the owner; the trace and the handoff pass the guard and refuse a project they are not in", async () => {
    const APP = join(__dirname, "../../src/app");
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
    const ids: Record<string, string> = { projectId: other, packageId: pkg, revisionId: rev.id };
    const sdd = MODULES.find((m) => m.id === "sdd")!; let refused = 0;
    for (const file of walk(join(APP, "api")).filter((x) => x.endsWith(`${sep}route.ts`))) {
      const segs = relative(APP, file).split(sep).slice(0, -1), pattern = `/${segs.join("/")}`;
      if (moduleOf(pattern, ["operations"])?.id !== "sdd") continue;
      const params: Record<string, string> = {};
      const path = `/${segs.map((s) => { const m = /^\[(\w+)\]$/.exec(s); return m ? (params[m[1]] = ids[m[1]] ?? randomUUID()) : s; }).join("/")}`;
      const source = readFileSync(file, "utf8"), mod = await import(/* @vite-ignore */ file) as Record<string, (r: Request, c?: unknown) => Promise<Response>>;
      for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"].filter((m) => new RegExp(`export (const|async function) ${m}\\b`).test(source))) {
        if (pattern === "/api/v1/exports") continue;   // the tests above
        const body = method === "GET" || method === "DELETE" ? undefined : JSON.stringify({ requestId: randomUUID() });
        as(U.stephen);
        const r = await res(mod[method](new Request(`http://test.local${path}?requestId=${randomUUID()}`, { method, body, headers: { "content-type": "application/json" } }), ctx(params)));
        if ((sdd.exports as readonly string[]).includes(`${method} ${pattern}`)) expect(r.status, `${method} ${pattern}`).toBe(404);
        else { expect(r.status, `${method} ${pattern}`).toBeGreaterThanOrEqual(400); refused += r.body?.reason === "entitlement:entitlement_missing" ? 1 : 0; }
      }
    }
    expect(refused).toBeGreaterThan(50);
  });
  it("the reads of the project give the owner nothing: the views, and the tables under row security", async () => {
    for (const [fn, id] of [["project_view", other], ["package_view", pkg], ["revision_view", rev.id], ["trace_revision", rev.id]] as const)
      expect(await message(f.rpc(fn, [id, U.stephen])), fn).toMatch(/ERR_NOT_FOUND/);
    as(U.stephen);
    const own = await serverMock().sessionClient();
    for (const t of ["packages", "package_revisions", "decisions", "exports"]) {
      const { data } = await own.from(t).select("project_id") as unknown as { data: Array<{ project_id: string }> };
      expect(data.filter((x) => x.project_id === other), t).toEqual([]);
    }
  });
  it("a maintenance window refuses the export, as before", async () => {
    await withRollback(state.db!, async () => {
      await f.rpc("set_maintenance", [true, "a test window", U.stephen, rid()]);
      expect(await message(f.rpc("export_project_archive", [other, U.stephen, rid()]))).toMatch(/maintenance/i);
    });
  });
  it("a file that names SDD again closes it at once: the list, a new export, and a repeat of the owner's earlier export", async () => {
    await entitleModules(state.db!, ["sdd"]);
    const n = (await exportsOf(other)).length;
    expect(await list(U.stephen)).toEqual({ open: false, projects: [] });
    for (const s of ["off", "on"] as const) {
      await f.rpc("set_module_state", ["sdd", s, U.stephen, rid()]);
      expect((await archive(U.stephen, other)).status, s).toBe(s === "off" ? 422 : 404);
      expect((await archive(U.stephen, other, first)).status, s).toBe(s === "off" ? 422 : 404);
      expect(await message(f.rpc("export_project_archive", [other, U.stephen, first])), s).toMatch(/\[sdd:not_approver\]/);
    }
    expect(await exportsOf(other)).toHaveLength(n);
    expect((await panel())).not.toContain("Export your projects");
  });
});
