// Migration 0121 stops before any change when a cloud profile has no estimated cost per request (DEC-318; REQ-AI-07; review of
// PR #585, finding 4; keys01-delivery-lows EV1-11). The database is one of its own at 0120, as an installation before the fix.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openLocalAt } from "./db";

const M0121 = readFileSync(join(__dirname, "../supabase/migrations/0121_cloud_profile_estimate.sql"), "utf8");
describe("migration 0121 on a database that holds an unestimated cloud profile", () => {
  it("stops with the profile's name and the remedy and changes nothing; with the estimate set it applies", async () => {
    const db = await openLocalAt("0120");
    try {
      const has = async (name: string) => (await db.query(`select 1 from pg_constraint where conname = $1`, [name])).rows.length > 0;
      const overloads = async () => (await db.query<{ args: string }>(`select pg_get_function_identity_arguments(oid) as args from pg_proc where proname = 'add_catalog_profile' order by 1`)).rows;
      await db.query(`insert into profiles (name, runtime, route_class, model_id, adapter, endpoint, evaluation_sha256)
        values ('unestimated-cloud', 'cloud:anthropic', 'cloud', 'm', 'anthropic', 'https://api.anthropic.com/v1/messages', repeat('a', 64))`);
      const before = await overloads();
      await expect(db.exec(M0121)).rejects.toThrow(/without an estimated cost per request: unestimated-cloud\. Set each one's estimate .* then apply 0121 again/);
      expect(await has("profiles_cloud_estimate_check")).toBe(false);
      expect(await overloads()).toEqual(before);
      await db.query(`update profiles set paid = true, est_cost_usd = 0.05 where name = 'unestimated-cloud'`);
      await db.exec(M0121);
      expect(await has("profiles_cloud_estimate_check")).toBe(true);
    } finally { await db.close(); }
  });
});
