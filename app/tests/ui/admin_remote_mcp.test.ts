// T-CH01-05 deciding evidence, the screen's part (plan section 6 row CH-02, remote MCP; spec section 27 REQ-CH-04, REQ-CH-06, AC-CH-02; ADR-017
// point 6; DEC-248 clauses 2, 4 and 5): the Maintenance tab of the Organization screen shows S's switch with the statement of R-58
// and the state that the server holds. The control goes through the shared action hook. The lists of paired credentials say that a
// remote MCP credential is refused while the switch is off. Real pages and route on PGlite.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock, req, res } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import ConnectPage from "@/app/connect/page";
import { RemoteMcpSwitch, remoteMcpSwitched } from "@/app/admin/AdminActions";
import { credentialText, REMOTE_MCP_OFF_NOTE } from "@/app/connect/text";
import { PUT } from "@/app/api/v1/admin/remote-mcp/route";
import { REMOTE_MCP_OFF_STATEMENT, REMOTE_MCP_STATEMENT } from "@/domain/remoteMcp";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const admin = async (tab: string) => renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({ tab }) }));
const connect = async () => renderToStaticMarkup(await ConnectPage());
const section = (html: string) => /<section id="remote-mcp">[\s\S]*?<\/section>/.exec(html)?.[0] ?? "";
const set = (s: string) => { as(U.stephen); return res(PUT(req("PUT", { state: s, requestId: randomUUID() }))); };

beforeAll(async () => { vi.stubEnv("APP_ORIGIN", "https://cyberos.example.test"); await boot(); as(U.stephen); });
afterAll(() => vi.unstubAllEnvs());

describe("the switch on the Maintenance tab", () => {
  it("shows the statement of R-58, what the off state does, and the state that the server holds: off at first", async () => {
    const html = await admin("maintenance");
    expect(html.split('aria-label="Maintenance tab"')[1].split('aria-label="Modules tab"')[0]).toContain('<section id="remote-mcp">');
    const s = section(html);
    expect(s).toContain(REMOTE_MCP_STATEMENT); expect(s).toContain(REMOTE_MCP_OFF_STATEMENT);
    expect(REMOTE_MCP_STATEMENT).toMatch(/public address[\s\S]*R-58[\s\S]*credential[\s\S]*same checks as the API/);
    expect(s).toContain("Remote MCP is <strong>off</strong>.");
    expect(s).toContain(">Turn remote MCP on</button>");
  });
  it("after a switch the tab reads the new state from the server", async () => {
    expect((await set("on")).body).toMatchObject({ status: "set", state: "on" });
    const s = section(await admin("maintenance"));
    expect(s).toContain("Remote MCP is <strong>on</strong>."); expect(s).toContain(">Turn remote MCP off</button>");
    await set("off");
    expect(section(await admin("maintenance"))).toContain("Remote MCP is <strong>off</strong>.");
  });
  it("a state that cannot be read is said, with no switch", async () => {
    await state.db!.query(`alter function remote_mcp_state() rename to remote_mcp_state_away`);
    try {
      const s = section(await admin("maintenance"));
      expect(s).toContain("The state of remote MCP is unavailable right now; try again shortly."); expect(s).not.toContain("<button");
    } finally { await state.db!.query(`alter function remote_mcp_state_away() rename to remote_mcp_state`); }
  });
  it("the control goes through the shared action hook and names the state the route answers", () => {
    const actions = readFileSync(join(__dirname, "../../src/app/admin/AdminActions.tsx"), "utf8");
    const control = actions.slice(actions.indexOf("export function RemoteMcpSwitch"), actions.indexOf("/** The words of a role change"));
    expect(control).toContain("useAdminAction()");
    expect(control).toContain('run({ url: "/api/v1/admin/remote-mcp", key: `remote-mcp:${next}`, stateful: true, body: { state: next }, method: "PUT" }');
    expect(renderToStaticMarkup(createElement(RemoteMcpSwitch, { state: "on" }))).toContain("Turn remote MCP off");
    expect(remoteMcpSwitched({ status: "set", state: "off" })).toBe("Remote MCP is now off.");
    expect(remoteMcpSwitched({ status: "unchanged", state: "on" })).toBe("Remote MCP was already on; nothing changed.");
    expect(remoteMcpSwitched({})).toContain("the server did not say its state");
  });
});

describe("the name of a remote MCP credential in the two lists (REQ-CH-03)", () => {
  it("each list shows the client's name and never its id; two clients with one name have controls that differ by the time", async () => {
    const ids: string[] = [], times = [10, 20].map((d) => new Date(Date.now() - d * 86_400_000).toISOString());
    for (const [hash, at] of [["b", times[0]], ["c", times[1]]]) {
      const [{ id }] = await state.db!.query<{ id: string }>(`insert into mcp_clients (id, client_name, redirect_uris, created_at) values (gen_random_uuid(), 'Twin client', array['https://client.example.test/cb'], now()) returning id`).then((r) => r.rows);
      ids.push(id);
      await state.db!.query(`insert into paired_credentials (user_id, device_label, source, hash, created_at, expires_at) values ($1, $2, 'remote_mcp', $3, $4, now() + interval '30 days')`, [U.stephen, id, hash.repeat(64), at]);
    }
    for (const html of [await connect(), await admin("people")]) {
      expect(html.split("<strong>Twin client</strong>").length).toBe(3);
      for (const id of ids) expect(html).not.toContain(id);
      for (const at of times) expect(html).toContain(credentialText({ name: "Twin client", source: "remote_mcp", created_at: at }));
    }
    expect(credentialText({ name: "laptop", source: "cli", created_at: "2026-01-02T03:04:00Z" })).toBe("laptop");
    await state.db!.query(`delete from paired_credentials where device_label = any($1::text[])`, [ids]);
  });
});

describe("the lists of paired credentials while the switch is off", () => {
  it("say that a valid remote MCP credential is refused, and say nothing without one or while the switch is on", async () => {
    expect(await connect()).not.toContain(REMOTE_MCP_OFF_NOTE);
    await state.db!.query(`insert into paired_credentials (user_id, device_label, source, hash, expires_at) values ($1, 'Desk client', 'remote_mcp', $2, now() + interval '30 days')`, [U.stephen, "a".repeat(64)]);
    for (const html of [await connect(), await admin("people")]) expect(html).toContain(REMOTE_MCP_OFF_NOTE);
    await set("on");
    const c = await connect();
    expect(c).not.toContain(REMOTE_MCP_OFF_NOTE);
    expect(c).toContain("https://cyberos.example.test/api/v1/mcp");
    expect(await admin("people")).not.toContain(REMOTE_MCP_OFF_NOTE);
  });
});
