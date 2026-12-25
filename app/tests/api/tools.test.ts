// T-CH01-03 deciding evidence (plan §6 rows CH-01, the tool list, and CH-03; spec §27 REQ-CH-02, REQ-CH-05, REQ-CH-06; ADR-017
// point 3): each declared tool names a route file of its own entry's operations, with the method of its kind; no tool names an
// approval route or a route that reads through sessionClient(); GET /api/v1/tools lists to each caller the tools their rights
// allow: the same for a person's session and the person's paired credential, the note tools for an agent account, none to a person
// who is not admitted, and 401 to an anonymous caller. Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { boot, as, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { isApprovalRoute, moduleOf, MODULES, TOOL_RIGHTS } from "@/domain/modules";
import { credentialDigest, newCredential } from "@/domain/identities";
import { newPairedCredential, newPairingCode, secretDigest } from "@/domain/pairing";
vi.mock("@/db/server", () => serverMock());
import { GET as listTools } from "@/app/api/v1/tools/route";

const APP = join(__dirname, "../..");
const declared = MODULES.flatMap((m) => (m.tools ?? []).map((t) => ({ ...t, module: m.id })));
const routeFile = (route: string) => join(APP, "src/app", route, "route.ts");
const list = (headers: Record<string, string> = {}) => res(listTools(new Request("http://test.local/api/v1/tools", { headers })));
const names = (body: { tools: { name: string }[] }) => body.tools.map((t) => t.name).sort();

beforeAll(async () => { await boot(); });

describe("the declaration's tools (REQ-CH-05, REQ-CH-06)", () => {
  it("the core and SDD declare tools, read and write both; each name is unique and in snake case; each summary is one sentence", () => {
    expect(declared.some((t) => t.module === "core")).toBe(true);
    expect(declared.some((t) => t.module === "sdd")).toBe(true);
    expect(new Set(declared.map((t) => t.kind))).toEqual(new Set(["read", "write"]));
    expect(new Set(declared.map((t) => t.name)).size).toBe(declared.length);
    for (const t of declared) {
      expect(t.name, t.name).toMatch(/^[a-z][a-z0-9_]*$/);
      expect(t.summary, t.name).toMatch(/^[A-Z][^.]*\.$/);
      expect(TOOL_RIGHTS, t.name).toContain(t.rights);
    }
  });
  it("each tool names a route file of its own entry's operations that exports its method; a read tool calls GET, a write tool another", () => {
    for (const t of declared) {
      expect(existsSync(routeFile(t.route)), t.route).toBe(true);
      expect(readFileSync(routeFile(t.route), "utf8"), `${t.name} ${t.method}`).toMatch(new RegExp(`^export (?:const|async function) ${t.method}\\b`, "m"));
      expect(moduleOf(t.route, ["operations"])?.id, t.name).toBe(t.module);
      expect(t.kind === "read", t.name).toBe(t.method === "GET");
    }
  });
  it("each tool has an input schema: an object of declared fields; each parameter of the route's path is a required field", () => {
    for (const t of declared) {
      expect(t.inputSchema, t.name).toMatchObject({ type: "object", additionalProperties: false });
      const fields = Object.keys(t.inputSchema.properties);
      for (const r of t.inputSchema.required) expect(fields, `${t.name} ${r}`).toContain(r);
      for (const m of t.route.matchAll(/\[(\w+)\]/g)) expect(t.inputSchema.required, `${t.name} ${m[1]}`).toContain(m[1]);
      for (const [f, d] of Object.entries(t.inputSchema.properties)) {
        expect(d.type, `${t.name} ${f}`).toBe("string");
        expect(d.description, `${t.name} ${f}`).toMatch(/^[A-Z][^]*\.$/);
      }
      // a write tool sends a request id, as each write route requires
      if (t.kind === "write") expect(t.inputSchema.required, t.name).toContain("requestId");
    }
  });
  it("the enums and the text limits of the finding tools are the route's own value sets and limits (review L-e)", () => {
    const deliveries = readFileSync(join(APP, "src/domain/deliveries.ts"), "utf8");
    const body = (fn: string) => new RegExp(`export const ${fn} = [^]*?\n};?\n`).exec(deliveries)![0];
    /** The values the route accepts for a field: the literals of its `b.field !== "x" && b.field !== "y"` check. */
    const accepted = (fn: string, field: string) =>
      [...new RegExp(`if \\((b\\.${field} !== "[a-z_]+"(?: && )?)+\\)`).exec(body(fn))![0].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
    const tool = (name: string) => declared.find((t) => t.name === name)!.inputSchema.properties;
    expect([...tool("finding_add").severity.enum!]).toEqual(accepted("raiseFinding", "severity"));
    expect([...tool("finding_resolve").status.enum!]).toEqual(accepted("resolveFinding", "status"));
    // deliveries.ts `text` refuses empty text and text over its default limit
    const max = Number(/const text = \(v: unknown, name: string, max = (\d+)\)/.exec(deliveries)![1]);
    expect(/!v\.trim\(\)/.test(/const text = [^\n]*\n[^\n]*/.exec(deliveries)![0])).toBe(true);
    for (const [t, f] of [["finding_add", "text"], ["finding_resolve", "rationale"]] as const) {
      expect(tool(t)[f], `${t} ${f}`).toMatchObject({ minLength: 1, maxLength: max });
    }
    expect(body("raiseFinding")).toContain('text(b.text, "text")');
    expect(body("resolveFinding")).toContain('text(b.rationale, "rationale")');
  });
  it("no tool names an approval route, and no tool's route reads through sessionClient()", () => {
    for (const t of declared) {
      expect(isApprovalRoute(t.method, t.route), `${t.method} ${t.route}`).toBe(false);   // the route and the method (revision v0.27.1)
      expect(readFileSync(routeFile(t.route), "utf8"), t.name).not.toMatch(/\bsessionClient\b/);
    }
  });
});

describe("GET /api/v1/tools lists what the caller's rights allow (REQ-CH-02, REQ-CH-05)", () => {
  const all = (rights: readonly string[]) => declared.filter((t) => rights.includes(t.rights)).map((t) => t.name).sort();
  it("the organization owner sees every tool; a member sees the tools for an admitted person, not the owner's", async () => {
    as(U.stephen);
    const s = await list();
    expect(s.status).toBe(200);
    expect(names(s.body)).toEqual(all(["admitted", "owner", "admitted_or_agent"]));
    expect(s.body.tools.find((t: { name: string }) => t.name === "projects_list")).toEqual(
      { name: "projects_list", module: "sdd", kind: "read", method: "GET", route: "/api/v1/projects", summary: "Lists the projects you are a member of.",
        inputSchema: { type: "object", properties: {}, required: [], additionalProperties: false } });
    as(U.demo);
    expect(names((await list()).body)).toEqual(all(["admitted", "admitted_or_agent"]));
    as(U.stephen);
  });
  it("a person not admitted sees no tool; an anonymous caller is answered 401", async () => {
    as(U.pending);
    expect(await list()).toMatchObject({ status: 200, body: { tools: [] } });
    as(null);
    expect((await list()).status).toBe(401);
    as(U.stephen);
  });
  it("an agent account with a current credential sees the tools whose routes it can use, and none after the credential ends (REQ-CH-05)", async () => {
    const credential = newCredential();
    const id = ((await state.db!.query<{ r: { identity_id: string } }>(`select register_service_identity('Tools agent', $1, false, 'agent', now() + interval '1 day', $2, $1, $3, 'session') as r`,
      [U.stephen, credentialDigest(credential), randomUUID()])).rows[0].r).identity_id;
    const agentList = async () => { as(null); try { return await list({ authorization: `Bearer ${credential}` }); } finally { as(U.stephen); } };
    const s = await agentList(); expect(s.status).toBe(200);
    expect(names(s.body)).toEqual(all(["admitted_or_agent"])); expect(names(s.body)).toEqual(["note_edit", "note_preview", "note_write", "notes_list"]);
    // no tool sends a note: a send needs the signed-in browser session
    expect(MODULES.flatMap((m) => m.tools ?? []).filter((t) => t.route === "/api/v1/notes/send")).toEqual([]);
    as(id); expect(names((await list()).body)).toEqual(names(s.body));
    await state.db!.query(`update service_credentials set ended_at = now() where identity = $1`, [id]);
    expect(names((await list()).body)).toEqual([]); as(U.stephen); expect((await agentList()).status).toBe(401);
  });
  it("a person's paired credential lists what the person's session lists", async () => {
    const code = newPairingCode(), verifier = randomBytes(32).toString("base64url"), credential = newPairedCredential();
    await state.db!.query(`select approve_pairing($1, 'cyberos cli', 'tools laptop', 'cli', $2, 'http://127.0.0.1:5000/callback', $3, $4)`,
      [secretDigest(code), createHash("sha256").update(verifier).digest("base64url"), U.demo, randomUUID()]);
    await state.db!.query(`select redeem_pairing_code($1, $2, 'cyberos cli', 'http://127.0.0.1:5000/callback', $3)`, [secretDigest(code), verifier, secretDigest(credential)]);
    as(U.demo);
    const bySession = names((await list()).body);
    as(null);
    try {
      const byCredential = await list({ authorization: `Bearer ${credential}` });
      expect(byCredential.status).toBe(200);
      expect(names(byCredential.body)).toEqual(bySession);
    } finally { as(U.stephen); }
  });
});
