// local-e2e-entitlement: the local stand-in of the e2e smoke installs the harness entitlement of the vitest suite, so SDD is on
// in the local walks (since migration 0175 a database with no entitlement file has every module off). It installs it only on its
// own in-memory database.
import { describe, it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { entitleLocal, start } from "../e2e/support/local-supabase.mjs";
import { TEST_SIGNER_FINGERPRINT } from "./test-entitlement.mjs";

describe("the local e2e stand-in is an entitled installation", () => {
  it("starts with SDD entitled and on, through install_entitlement with the harness key", async () => {
    const s = await start({ port: 0, quiet: true });
    try {
      const r = (await s.db.query<{ e: boolean; k: string; n: number }>(`select is_entitled('sdd') as e, entitlement_signer_at(clock_timestamp()) as k,
        (select count(*)::int from entitlement_files) as n`)).rows[0];
      expect(r).toEqual({ e: true, k: TEST_SIGNER_FINGERPRINT, n: 1 });
    } finally { await s.close(); await s.db.close(); }
  }, 120_000);
  it("refuses any database that is not its own in-memory one", async () => {
    const onDisk = new PGlite("memory://named");   // a database named by a data address, as a file-backed one is
    try { await expect(entitleLocal(onDisk)).rejects.toThrow(/only on the in-memory database of this stand-in/); } finally { await onDisk.close(); }
    const server = { query: async () => ({ rows: [] }) };   // a connection to a database server
    await expect(entitleLocal(server)).rejects.toThrow(/only on the in-memory database of this stand-in/);
  });
});
