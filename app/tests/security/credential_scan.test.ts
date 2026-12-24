// T-CH01-01 deciding evidence, the secret part (spec §27 REQ-CH-03; ADR-017 point 2; plan §6 row CH-01): a paired credential, a
// pairing code and its PKCE verifier are never stored and never written to the console. Only their SHA-256 digests are kept. The
// test pairs devices, uses the credentials on a route, presents a wrong one and one on an approval route, then reads each table of
// the schema and every console line for the raw values. Security-sensitive (key handling): reviewed at high effort.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { boot, as, ctx, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
import { newPairedCredential, newPairingCode, secretDigest } from "@/domain/pairing";
vi.mock("@/db/server", () => serverMock());
import { GET as turn } from "@/app/api/v1/me/turn/route";
import { POST as approveAct } from "@/app/api/v1/god/acts/[actId]/approval/route";

const q = <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => state.db!.query<T>(sql, p).then((r) => r.rows);
const lines: string[] = [];
const spies: { mockRestore: () => void }[] = [];
const secrets: string[] = [];

beforeAll(async () => {
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    spies.push(vi.spyOn(console, level).mockImplementation((...a: unknown[]) => {
      lines.push(a.map((x) => (x instanceof Error ? `${x.message} ${x.stack}` : typeof x === "string" ? x : JSON.stringify(x))).join(" "));
    }));
  }
  await boot();
});
afterAll(() => { for (const s of spies) s.mockRestore(); });

describe("no raw credential, code or verifier is kept or written (REQ-CH-03; ADR-017 point 2)", () => {
  it("after pairing, use, a wrong credential and a credential on an approval route, no table and no console line holds a raw value", async () => {
    for (const [person, device, source] of [[U.demo, "scan laptop", "cli"], [U.demo, "scan laptop", "cli"], [U.stephen, "scan mcp", "remote_mcp"]] as const) {
      const code = newPairingCode(), verifier = randomBytes(32).toString("base64url"), credential = newPairedCredential();
      secrets.push(code, verifier, credential);
      // the label of a remote MCP credential is the short id of its registered client (T-CH01-05)
      const client = source === "cli" ? { client_id: "cyberos cli", id: "cyberos cli" } : (await q<{ c: { client_id: string; id: string } }>(`select mcp_client(mcp_client_issue($1, array['http://127.0.0.1:5000/callback'])) as c`, [device]))[0].c;
      await q(`select approve_pairing($1, $2, $3, $4, $5, 'http://127.0.0.1:5000/callback', $6, $7)`,
        [secretDigest(code), client.client_id, source === "cli" ? device : client.id, source, createHash("sha256").update(verifier).digest("base64url"), person, randomUUID()]);
      const [r] = await q<{ r: { status: string } }>(`select redeem_pairing_code($1, $2, $4, 'http://127.0.0.1:5000/callback', $3) as r`,
        [secretDigest(code), verifier, secretDigest(credential), client.id]);
      expect(r.r.status).toBe("paired");
      as(null);
      try {
        await res(turn(new Request("http://test.local/api/v1/me/turn", { headers: { authorization: `Bearer ${credential}` } })));
        const actId = randomUUID();
        const out = await res(approveAct(new Request(`http://test.local/api/v1/god/acts/${actId}/approval`, {
          method: "POST", headers: { authorization: `Bearer ${credential}`, "content-type": "application/json" }, body: "{}" }), ctx({ actId })));
        expect(out.status).toBe(403);
      } finally { as(U.stephen); }
    }
    const wrong = newPairedCredential();
    secrets.push(wrong);
    as(null);
    try { expect((await res(turn(new Request("http://test.local/api/v1/me/turn", { headers: { authorization: `Bearer ${wrong}` } })))).status).toBe(401); }
    finally { as(U.stephen); }

    const tables = await q<{ t: string }>(`select format('%I.%I', schemaname, tablename) as t from pg_tables where schemaname in ('public', 'auth')`);
    expect(tables.length).toBeGreaterThan(10);
    const found: string[] = [];
    for (const { t } of tables) {
      const rows = await q<{ x: string }>(`select x::text as x from ${t} x`);
      for (const { x } of rows) for (const s of secrets) if (x.includes(s)) found.push(`${t} holds a raw value`);
    }
    for (const line of lines) for (const s of secrets) if (line.includes(s)) found.push(`a console line holds a raw value`);
    expect(found).toEqual([]);
    const [kept] = await q<{ n: number }>(`select count(*)::int as n from paired_credentials where hash = any($1::text[])`, [secrets.map(secretDigest)]);
    expect(kept.n).toBe(3);
  });
});
