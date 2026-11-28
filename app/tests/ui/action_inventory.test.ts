// T-UX01-02 (plan §6 row 71, first part; REQ-UI-06): the requests the screens can send, read from the source by
// scripts/action-inventory.mjs, equal as a set the inventory stored before the UX round (action_inventory.before.txt, stored
// with its SHA-256 in the e2e evidence of T-UX01-02's commit). Self-test: on a seeded source, each form of call is read with
// its method, and removing one call makes the comparison name it.
import { describe, it, expect } from "vitest";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { difference, inventory } from "../../scripts/action-inventory.mjs";

const BEFORE = fileURLToPath(new URL("./action_inventory.before.txt", import.meta.url));
const before = readFileSync(BEFORE, "utf8").split("\n").filter(Boolean);
/** Requests added by work packages after the round, each with its task: the stored inventory stays as it was stored. */
const ADDED_SINCE = [
  "DELETE /api/v1/admin/profiles/:param/organization-key", "POST /api/v1/admin/profiles/:param/organization-key",   // T-KEYS01-02 (REQ-KEY-04)
  "POST /api/v1/admin/profiles/:param/member-keys",   // T-KEYS01-02 (REQ-KEY-02)
  "DELETE /api/v1/admin/users/:param/admission", "DELETE /api/v1/admin/profiles/:param/member-keys/:param",   // T-KEYS01-06 (REQ-KEY-09, REQ-KEY-10)
  "DELETE /api/v1/keys", "POST /api/v1/keys",   // T-KEYS01-03 (REQ-KEY-03)
  "PUT /api/v1/admin/separation",   // T-TEAM01-01 (REQ-TEAM-07)
  "POST /api/v1/revisions/:param/independent-reviews", "POST /api/v1/submissions/:param/independent-reviews",   // T-TEAM01-02 (REQ-TEAM-05)
  "DELETE /api/v1/admin/projects/:param/members/:param",   // T-TEAM01-05 (REQ-TEAM-08)
  "GET /api/v1/me/turn",   // T-DAY01-04 (REQ-DAY-04, the count's read; REQ-DAY-12)
  "PUT /api/v1/me/notices",   // T-DAY01-05 (REQ-DAY-05)
];

describe("action inventory (AC-71)", () => {
  it("every route literal of the screens is read as a request with its method", () => {
    expect(inventory().filter((l) => l.startsWith("? "))).toEqual([]);
  });
  it("the screens send the same set of requests as before the round", () => {
    expect(difference([...before, ...ADDED_SINCE], inventory())).toEqual({ removed: [], added: [] });
  });
});

describe("action inventory self-test (seeded source)", () => {
  const seed = (ui: string) => {
    const app = mkdtempSync(join(tmpdir(), "inventory-"));
    mkdirSync(join(app, "src/app/api/v1"), { recursive: true }); mkdirSync(join(app, "src/ui"), { recursive: true });
    writeFileSync(join(app, "src/app/api/v1/route.ts"), 'export const x = "/api/v1/receiver";');   // a route handler, not a screen
    writeFileSync(join(app, "src/ui/x.tsx"), ui);
    return app;
  };
  const calls = [
    'api(`/api/v1/things/${id}`);',
    'api("/api/v1/things", { a: 1 });',
    'api(`/api/v1/things/${id}?requestId=${rid()}`, undefined, "DELETE");',
    'call(`/api/v1/assumptions/${id}`, { status }, "PATCH");',
    'del(`/api/v1/devices/${id}`, "Revoked.");',
    'run({ url: `/api/v1/packages/${p}/progress`, body: {} });',
    'run({ url: "/api/v1/admin/god", body: {}, method: "PUT" });',
    'api(`/api/v1/god/${g ? "revocations" : "grants"}`, {});',
    'fetch(upload, { method: "PUT" });',
    'const F = () => <><form method="post" action="/auth/signout"><button>Sign out</button></form><a href="/auth/signin">Sign in</a></>;',
  ];
  it("reads each form of call with its method, and skips route handlers", () => {
    expect(inventory(seed(calls.join("\n")))).toEqual([
      "DELETE /api/v1/devices/:param", "DELETE /api/v1/things/:param", "FETCH PUT {upload}", "GET /api/v1/things/:param", "GET /auth/signin",
      "PATCH /api/v1/assumptions/:param", "POST /api/v1/god/grants", "POST /api/v1/god/revocations", "POST /api/v1/packages/:param/progress",
      "POST /api/v1/things", "POST /auth/signout", "PUT /api/v1/admin/god",
    ]);
  });
  it("a removed call is named by the comparison, and a literal in an unknown place is marked", () => {
    const all = inventory(seed(calls.join("\n")));
    const without = inventory(seed(calls.filter((c) => !c.includes("progress")).join("\n")));
    expect(difference(all, without)).toEqual({ removed: ["POST /api/v1/packages/:param/progress"], added: [] });
    expect(() => expect(difference(all, without)).toEqual({ removed: [], added: [] })).toThrow();
    expect(inventory(seed('const u = "/api/v1/loose"; send(u);'))).toEqual(["? /api/v1/loose"]);
  });
});
