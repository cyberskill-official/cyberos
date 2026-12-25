// T-KEYS01-07 deciding evidence, restore part (spec REQ-KEY-08, AC-KEY-03; ADR-010 point 6; plan §6 row KEY-03; migration 0118): an
// export taken with seeded keys restores with an empty key table (the restore's table comparison leaves provider_keys out through
// export_excluded_tables(), and an export that holds that table is refused); and the restore procedure for a platform backup — a
// database restored with its key rows — deletes them with `keys reset --cause restored` before the application serves, each
// removal recorded with the cause restored. PGlite with every migration applied stands in for the databases.
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildExport, type Snapshot } from "@/domain/export";
import { fingerprint } from "../../installer/backup.mjs";
import { main } from "../../installer/cli.mjs";
import { dirSource, restoreExport } from "../../installer/restore-export.mjs";
import { openLocal, seed, U, openRestoreTarget } from "../db";
import { installed } from "./_installed";
import { configFile, tmp, values, world } from "./_world";
import { mkdtempSync as mkdtempPending } from "node:fs";
import { tmpdir as tmpdirPending } from "node:os";
import { join as joinPending } from "node:path";
/** The restore's target in the tests: an identity as one derived from a project reference, and a directory of its own for the
 *  pending receipt file (revision v0.26.4 reading 2). */
const RESTORE_TARGET = () => ({ identity: "0123456789abcdef", pendingDir: mkdtempPending(joinPending(tmpdirPending(), "god-pending-")) });

type Q = { query<T = Record<string, unknown>>(sql: string, p?: unknown[]): Promise<{ rows: T[] }> };
async function withKeys(db: Q) {
  const p = (await db.query<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256) values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64)) returning id`, [`c-${randomUUID()}`])).rows[0].id;
  for (const [kind, owner] of [["organization", null], ["member", U.demo]] as const)
    await db.query(`insert into provider_keys (id, profile_id, owner_kind, owner_user, provider, state, ciphertext, nonce, kek_version, saved_by) values ($1, $2, $3, $4, 'anthropic', 'saved', repeat('C', 40), repeat('N', 16), 1, $5)`,
      [randomUUID(), p, kind, owner, owner ?? U.stephen]);
}
/** The export's files written to a directory, as the 30-minute export stores them. */
function writeExport(dir: string, snap: Snapshot) {
  const meta = { identity: "x", exportId: "20261127T000000000Z", startedAt: "2026-11-27T00:00:00.000Z" };
  const e = buildExport(snap, meta);
  const at = e.files[0].path.indexOf("tables/");
  for (const f of e.files) { const p = join(dir, f.path.slice(at)); mkdirSync(join(p, ".."), { recursive: true }); writeFileSync(p, f.bytes); }
  writeFileSync(join(dir, "manifest.json"), e.manifestBytes);
  return e;
}
const sha = async (p: string) => (await import("node:crypto")).createHash("sha256").update(readFileSync(p)).digest("hex");

describe("an export taken with seeded keys restores with an empty key table", () => {
  it("export_snapshot leaves provider_keys out, and the restore into an empty database leaves its key table empty", async () => {
    const db = await openLocal(); await seed(db); await withKeys(db);
    const snap = (await db.query<{ s: Snapshot }>(`select export_snapshot() as s`)).rows[0].s;
    expect(snap.tables.map((t) => t.name)).not.toContain("provider_keys");
    const dir = join(tmp(), "export"); writeExport(dir, snap);
    expect(snap.tables.find((t) => t.name === "schema_migrations")).toBeUndefined();
    const target = await openRestoreTarget();
    await restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: target, log: () => {}, manifestSha256: await sha(join(dir, "manifest.json")) });
    expect((await target.query(`select count(*)::int as n from provider_keys`)).rows).toEqual([{ n: 0 }]);
  });
  it("the client key of remote MCP is in no export: the target keeps its own key, and a client that a person approved still works (T-CH01-05)", async () => {
    const db = await openLocal(); await seed(db);
    const q = async <T,>(on: { query<X>(sql: string, p?: unknown[]): Promise<{ rows: X[] }> }, sql: string, p: unknown[] = []) => (await on.query<T>(sql, p)).rows[0];
    const KEY = `select encode(key, 'hex') as k from cyberos_private.mcp_client_key`, CLIENT = `select mcp_client($1) as c`;
    const issue = async (name: string) => (await q<{ c: { client_id: string; id: string } }>(db, `select mcp_client(mcp_client_issue($1, array['https://client.example.test/cb'])) as c`, [name])).c;
    const approved = await issue("Approved"), waiting = await issue("Waiting");
    await db.query(`select approve_pairing(repeat('a', 64), $1, $2, 'remote_mcp', repeat('c', 43), 'https://client.example.test/cb', $3, gen_random_uuid())`, [approved.client_id, approved.id, U.demo]);
    const snap = (await db.query<{ s: Snapshot }>(`select export_snapshot() as s`)).rows[0].s;
    expect(JSON.stringify(snap).includes((await q<{ k: string }>(db, KEY)).k)).toBe(false);   // a failure does not show the key
    expect(Object.keys(await fingerprint(db as never)).filter((x) => x.includes("mcp_client_key"))).toEqual([]);   // the backup covers public only too
    const dir = join(tmp(), "export-mcp"); writeExport(dir, snap);
    const target = await openRestoreTarget();
    await target.query(`update cyberos_private.mcp_client_key set key = sha256('the target makes its own')`);   // the test databases are copies of one build, so they start with one key
    const own = await q<{ k: string }>(target, KEY);
    await restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: target, log: () => {}, manifestSha256: await sha(join(dir, "manifest.json")) });
    expect(await q(target, KEY)).toEqual(own);
    expect((await q<{ c: unknown }>(target, CLIENT, [approved.client_id])).c).toEqual(approved);
    expect((await q<{ c: unknown }>(target, CLIENT, [waiting.client_id])).c).toBeNull();
  });
  it("an export that holds provider_keys was not made by this application and is refused, the target left empty", async () => {
    const db = await openLocal(); await seed(db); await withKeys(db);
    const snap = (await db.query<{ s: Snapshot }>(`select export_snapshot() as s`)).rows[0].s;
    const keys = (await db.query<{ r: string[] }>(`select to_jsonb(array[id::text, profile_id::text, owner_kind, owner_user::text, provider, state, ciphertext, nonce, kek_version::text, saved_at::text, saved_by::text]) as r from provider_keys`)).rows.map((x) => x.r);
    const cols = (await db.query<{ name: string; type: string }>(`select a.attname as name, format_type(a.atttypid, a.atttypmod) as type from pg_attribute a where a.attrelid = 'public.provider_keys'::regclass and a.attnum > 0 and not a.attisdropped order by a.attnum`)).rows;
    snap.tables.push({ name: "provider_keys", columns: cols, key: ["id"], rows: keys, omitted: 0 } as never);
    snap.tables.sort((a, b) => (a.name < b.name ? -1 : 1));
    const dir = join(tmp(), "export-with-keys"); writeExport(dir, snap);
    const target = await openRestoreTarget();
    await expect(restoreExport({ ...RESTORE_TARGET(), source: dirSource(dir), db: target, log: () => {}, manifestSha256: await sha(join(dir, "manifest.json")) })).rejects.toThrow(/holds provider_keys, which no copy may hold/);
    expect((await target.query(`select count(*)::int as n from provider_keys`)).rows).toEqual([{ n: 0 }]);
  });
});

describe("after a restore from a platform backup: keys reset --cause restored before the application serves", () => {
  it("a database restored with its key rows: the command deletes every one, each recorded with the cause restored and no actor", async () => {
    const db = await installed(); await seed(db); await withKeys(db);   // as a platform backup brings them back
    const w = world();
    w.io.connect = () => ({ connect: async () => {}, query: (sql: string, params?: unknown[]) => db.query(sql, params) as never, end: async () => {} });
    expect(await main(["keys", "reset", "--cause", "restored", "--config", configFile(tmp(), values())], w.io)).toBe(0);
    expect((await db.query(`select count(*)::int as n from provider_keys`)).rows).toEqual([{ n: 0 }]);
    expect((await db.query(`select cause, actor_id from provider_key_events where event = 'removed'`)).rows).toEqual([{ cause: "restored", actor_id: null }, { cause: "restored", actor_id: null }]);
  });
  it("a copy whose maintenance window is open: the command deletes every key and leaves the window; with another cause it is refused (AC-107)", async () => {
    const db = await installed(); await seed(db); await withKeys(db);
    await db.query(`select set_maintenance(true, 'The backup was taken in a window.', $1, gen_random_uuid())`, [U.stephen]);
    const w = world();
    w.io.connect = () => ({ connect: async () => {}, query: (sql: string, params?: unknown[]) => db.query(sql, params) as never, end: async () => {} });
    const reset = (cause: string) => main(["keys", "reset", "--cause", cause, "--config", configFile(tmp(), values())], w.io);
    const n = async (from: string) => (await db.query<{ n: number }>(`select count(*)::int as n from ${from}`)).rows[0].n;
    expect(await reset("kek_unavailable")).toBe(1); expect(await n("provider_keys")).toBe(2);
    expect(await reset("restored")).toBe(0); expect(await n("provider_keys")).toBe(0);
    expect(await n("maintenance_windows where ended_at is null")).toBe(1);
  });
  it("the runbook and the operator guide carry the step and its order, word for word", () => {
    for (const line of ["after any restore from a platform backup, run `keys reset --cause restored` before the application serves",
      "run it on the restored project before you point hosting at that project", "also runs while recovery is in progress"])
      for (const f of ["../../../sdd/plan/ops/runbook.md", "../../../docs/guide/operator.md"])
        expect(readFileSync(join(__dirname, f), "utf8").toLowerCase().replace(/\s+/g, " "), f).toContain(line);
  });
});
