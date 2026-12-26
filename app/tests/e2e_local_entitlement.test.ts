// local-e2e-entitlement: the local stand-in of the e2e smoke installs the harness entitlement of the vitest suite, so SDD is on
// in the local walks (since migration 0175 a database with no entitlement file has every module off). It installs it only on its
// own in-memory database.
import { describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { entitleLocal, LOCAL, start } from "../e2e/support/local-supabase.mjs";
import { TEST_SIGNER_FINGERPRINT } from "./test-entitlement.mjs";

describe("the local e2e stand-in is an entitled installation", () => {
  it("starts with SDD entitled and on, through install_entitlement with the harness key", async () => {
    const s = await start({ port: 0, quiet: true });
    try {
      const r = (await s.db.query<{ e: boolean; k: string; n: number }>(`select is_entitled('sdd') as e, entitlement_signer_at(clock_timestamp()) as k,
        (select count(*)::int from entitlement_files) as n`)).rows[0];
      expect(r).toEqual({ e: true, k: TEST_SIGNER_FINGERPRINT, n: 1 });
      // a select with a cast, as the export reads the GOD record (installer/god-anchor.mjs GOD_RECORD_SELECT): the column keeps its name
      const port = (s.server.address() as { port: number }).port;
      const get = (select: string) => fetch(`http://127.0.0.1:${port}/rest/v1/installation?select=${select}`, { headers: { apikey: LOCAL.serviceKey, authorization: `Bearer ${LOCAL.serviceKey}` } });
      const cast = await get("id::text");
      expect(cast.status).toBe(200);
      expect(await cast.json()).toEqual([{ id: expect.any(String) }]);
      expect((await get("id::regclass")).status).toBe(400);   // a type outside the stand-in's list is refused
      // the service key acts as service_role and has only that role's rights (state audit L-13)
      await s.db.query(`create function stand_in_role() returns text language sql as $$ select current_user::text $$`);
      const role = await fetch(`http://127.0.0.1:${port}/rest/v1/rpc/stand_in_role`, { method: "POST", body: "{}", headers: { "content-type": "application/json", apikey: LOCAL.serviceKey, authorization: `Bearer ${LOCAL.serviceKey}` } });
      expect(await role.json()).toBe("service_role");
      const readable = async () => (await s.db.query<{ n: number }>(`select count(*)::int as n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v') and has_table_privilege('authenticated', oid, 'select')`)).rows[0].n;
      const now = await readable();
      const closed = (await s.db.query<{ n: number }>(`select count(*)::int as n from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`)).rows[0].n;
      expect(now).toBeLessThan(closed);   // the stand-in adds no right to read every table
    } finally { await s.close(); await s.db.close(); }
  }, 120_000);
  it("keeps the session id over a refresh, and a new sign-in has a new one (state audit L-16)", async () => {
    const s = await start({ port: 0, quiet: true });
    try {
      const base = `http://127.0.0.1:${(s.server.address() as { port: number }).port}/auth/v1`;
      const post = async (path: string, body: object) => (await (await fetch(`${base}${path}`, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json", apikey: LOCAL.serviceKey, authorization: `Bearer ${LOCAL.serviceKey}` } })).json()) as { access_token: string; refresh_token: string };
      const sid = (t: { access_token: string }) => (JSON.parse(Buffer.from(t.access_token.split(".")[1], "base64url").toString("utf8")) as { session_id: string }).session_id;
      const who = { email: "refresh@cyberos.test", password: "synthetic-user-only" };
      await post("/admin/users", who);
      const first = await post("/token?grant_type=password", who);
      const second = await post("/token?grant_type=refresh_token", { refresh_token: first.refresh_token });
      expect(second.refresh_token).not.toBe(first.refresh_token);
      expect(sid(second)).toBe(sid(first));
      expect(sid(await post("/token?grant_type=password", who))).not.toBe(sid(first));
    } finally { await s.close(); await s.db.close(); }
  }, 120_000);
  it("refuses any database that is not its own in-memory one", async () => {
    const onDisk = new PGlite("memory://named");   // a database named by a data address, as a file-backed one is
    try { await expect(entitleLocal(onDisk)).rejects.toThrow(/only on the in-memory database of this stand-in/); } finally { await onDisk.close(); }
    const server = { query: async () => ({ rows: [] }) };   // a connection to a database server
    await expect(entitleLocal(server)).rejects.toThrow(/only on the in-memory database of this stand-in/);
  });
});
