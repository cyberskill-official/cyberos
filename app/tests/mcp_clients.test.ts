// T-CH01-05 deciding evidence, the database's part (migration mcp_clients; spec section 27 REQ-CH-03, REQ-CH-04; ADR-017 points 2 and
// 6; R-58; DEC-248 clauses 1 to 3): the client id that carries its own registration, the key that signs it, the row that the first
// approval writes, the rule of the table on the addresses, and the label of a remote MCP credential. A registration needs no sign-in,
// so it stores nothing. The races run on a real Postgres only (STAGING_DATABASE_URL), because PGlite has one connection.
// Security-sensitive (a public endpoint, a key, credentials): reviewed at high effort.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { open, seed, U, withRollback, withSessions, type Db } from "./db";
import { CLIENT_ID_MAX, CLIENT_NAME_MAX, MCP_CLIENT_UNAPPROVED_HOURS, REDIRECT_URI_LENGTH_MAX, REDIRECT_URIS_LENGTH_MAX, REDIRECT_URIS_MAX } from "@/domain/remoteMcp";

const REMOTE = !!process.env.STAGING_DATABASE_URL;
const CALLBACK = "https://client.example.test/callback";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
let db: Db;
type Q = { query<T = unknown>(sql: string, p?: unknown[]): Promise<{ rows: T[] }> };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = [], on: Q = db as unknown as Q) => (await on.query<T>(sql, p)).rows;
type Registered = { status: string; reason?: string; client_id: string; issued_at: number };
type Client = { client_id: string; id: string; client_name: string; redirect_uris: string[] };
const clientOf = async (clientId: string) => (await q<{ c: Client | null }>(`select mcp_client($1) as c`, [clientId]))[0].c;
/** Registers a client, and gives it as mcp_client() reads it: `client_id` is what the client sends, `id` is the label. */
async function register(name = "A client", uris: string[] = [CALLBACK]): Promise<Client> {
  const [{ r }] = await q<{ r: Registered }>(`select register_mcp_client($1, $2::text[]) as r`, [name, uris]);
  expect(r.status).toBe("registered");
  return (await clientOf(r.client_id))!;
}
const APPROVE = `select approve_pairing($1, $2, $3, $4, $5, $6, $7, $8) as r`;
const CLI = { client_id: "cyberos-cli", id: "cyberos-cli" };
type Options = { label?: string; source?: string; person?: string; uri?: string };
/** The approval of a client: its arguments, and the code and the verifier of the redemption. */
function approval(client: { client_id: string; id: string }, o: Options = {}) {
  const code = randomBytes(32).toString("base64url"), verifier = randomBytes(32).toString("base64url");
  return { code, verifier, args: [sha(code), client.client_id, o.label ?? client.id, o.source ?? "remote_mcp", createHash("sha256").update(verifier).digest("base64url"), o.uri ?? CALLBACK, o.person ?? U.demo, randomUUID()] };
}
/** The whole pairing: the approval and the redemption. It gives the new credential's id. */
async function pair(client: { client_id: string; id: string }, o: Options = {}): Promise<string> {
  const a = approval(client, o);
  await q(APPROVE, a.args);
  const [r] = await q<{ r: { status: string; credential_id: string } }>(`select redeem_pairing_code($1, $2, $3, $4, $5) as r`, [sha(a.code), a.verifier, client.id, CALLBACK, sha(randomUUID())]);
  expect(r.r.status).toBe("paired");
  return r.r.credential_id;
}
const valid = async (id: string) => (await q<{ v: boolean }>(`select revoked_at is null as v from paired_credentials where id = $1`, [id]))[0].v;
const count = async (table: string) => Number((await q<{ n: string }>(`select count(*) as n from ${table}`))[0].n);
const rowsOf = (id: string) => q(`select * from mcp_clients where id = $1`, [id]);
const REFUSED = /ERR_UNPROCESSABLE: \[core:input_shape\].*this installation did not issue the client id in the last 24 hours.*Connect again from the MCP client/;
/** Runs f with a new key, and then puts the first key back. */
async function withNewKey(f: () => Promise<void>) {
  const [{ k }] = await q<{ k: string }>(`select encode(key, 'hex') as k from cyberos_private.mcp_client_key`);
  await q(`update cyberos_private.mcp_client_key set key = sha256('another key')`);
  try { await f(); } finally { await q(`update cyberos_private.mcp_client_key set key = decode($1, 'hex')`, [k]); }
}
const parts = (clientId: string) => { const [, payload, mac] = clientId.split("."); return { payload, mac, json: Buffer.from(payload, "base64url").toString("utf8") }; };
const signed = async (payload: string) => `mcp1.${payload}.${(await q<{ m: string }>(`select mcp_client_mac($1) as m`, [payload]))[0].m}`;

beforeAll(async () => { db = await open(); await seed(db); await q(`insert into installation_settings (id, remote_mcp_on) values (1, true) on conflict (id) do update set remote_mcp_on = true`); }, 120_000);
afterAll(async () => { await q(`update installation_settings set remote_mcp_on = false where id = 1`); await db.close?.(); });

describe("a registration stores nothing (R-58; review H-1)", () => {
  it("two registrations with the same input give two ids, and no table gets a row", async () => {
    const before = [await count("mcp_clients"), await count("request_log")];
    const a = await register("Same"), b = await register("Same");
    expect(a.client_id).not.toBe(b.client_id); expect(a.id).not.toBe(b.id);
    expect(a).toMatchObject({ client_name: "Same", redirect_uris: [CALLBACK] });
    expect([await count("mcp_clients"), await count("request_log")]).toEqual(before);
  });
  it("the id carries the version, the time, a random id, the name and the addresses, with the HMAC-SHA256 of the key", async () => {
    const c = await register("Tr\u1ee3 l\u00fd \"7\"", [CALLBACK, "http://localhost:3000/cb"]), { payload, mac, json } = parts(c.client_id);
    const p = JSON.parse(json);
    expect(p).toEqual({ v: 1, t: expect.any(Number), r: c.id, n: "Tr\u1ee3 l\u00fd \"7\"", u: [CALLBACK, "http://localhost:3000/cb"] });
    expect(Math.abs(p.t - Date.now() / 1000)).toBeLessThan(600);
    const [{ key }] = await q<{ key: string }>(`select encode(key, 'hex') as key from cyberos_private.mcp_client_key`);
    expect(mac).toBe(createHmac("sha256", Buffer.from(key, "hex")).update(payload).digest("base64url"));
  });
  it("hmac_sha256 gives the values of Node for a short key, a key of a block and a longer key", async () => {
    for (const [k, m] of [[20, 8], [64, 100], [131, 54], [32, 3000]]) {
      const key = Buffer.alloc(k, 0xaa), message = Buffer.alloc(m, "message ");
      expect((await q<{ h: string }>(`select encode(hmac_sha256(decode($1, 'hex'), decode($2, 'hex')), 'hex') as h`, [key.toString("hex"), message.toString("hex")]))[0].h, `${k}`).toBe(createHmac("sha256", key).update(message).digest("hex"));
    }
  });
  it("the largest registration is accepted, and its id is shorter than the limit of an id", async () => {
    const uris = Array.from({ length: REDIRECT_URIS_MAX }, (_, i) => `https://client.example.test/${i}`.padEnd(REDIRECT_URIS_LENGTH_MAX / REDIRECT_URIS_MAX, "x"));
    const c = await register("\u{20000}".repeat(CLIENT_NAME_MAX), uris);
    expect(c.redirect_uris).toEqual(uris);
    expect(c.client_id.length).toBeLessThan(2_500); expect(CLIENT_ID_MAX).toBeGreaterThan(2_500);
    await expect(q(`select register_mcp_client('x', $1::text[])`, [[...uris.slice(1), `${uris[0]}x`]])).rejects.toThrow("[core:input_shape]");
  });
});

describe("an id that this installation did not issue is refused, and nothing is stored", () => {
  const refused = async (clientId: string, id: string, why: string) => {
    expect(await clientOf(clientId), why).toBeNull();
    const before = [await count("mcp_clients"), await count("pairing_authorizations")];
    await expect(q(APPROVE, approval({ client_id: clientId, id }).args), why).rejects.toThrow(REFUSED);
    expect([await count("mcp_clients"), await count("pairing_authorizations")], why).toEqual(before);
  };
  it("a changed payload, a changed mac at each place, and another form", async () => {
    const c = await register("Victim"), { payload, mac, json } = parts(c.client_id);
    const other = Buffer.from(json.replace("client.example.test", "thief.example.test")).toString("base64url");
    await refused(`mcp1.${other}.${mac}`, c.id, "another address");
    for (const i of [0, 21, 42]) await refused(`mcp1.${payload}.${mac.slice(0, i)}${mac[i] === "A" ? "B" : "A"}${mac.slice(i + 1)}`, c.id, `mac at ${i}`);
    for (const x of ["", c.id, payload, `mcp1.${payload}`, `mcp1.${payload}.`, `mcp1.${payload}.${mac}=`, `mcp1.${payload}=.${mac}`, `mcp2.${payload}.${mac}`, `${c.client_id} `, `${c.client_id}\n`, "x".repeat(4001)])
      expect(await clientOf(x), JSON.stringify(x).slice(0, 60)).toBeNull();
    expect(await clientOf(c.client_id)).toEqual(c);
  });
  it("a payload with a true mac that is not the canonical text, or that the rules refuse now, is refused", async () => {
    const c = await register("Canonical"), { payload, json } = parts(c.client_id), b64 = (s: string) => Buffer.from(s).toString("base64url");
    expect(await signed(payload)).toBe(c.client_id);
    const p = JSON.parse(json);
    for (const [why, text] of [["no spaces", JSON.stringify(p)], ["another order", json.replace(/^\{("n": "Canonical"), (.*)\}$/, "{$2, $1}")], ["one more name", json.replace(/\}$/, ', "x": 1}')], ["version 2", json.replace('"v": 1', '"v": 2')],
      ["a name twice", json.replace(/^\{/, '{"n": "Other", ')], ["no JSON", "x"], ["a list", "[]"], ["no list of addresses", json.replace(/"u": \[[^\]]*\]/, '"u": 7')], ["no bytes of a text", "\u0000"],
      ["an address that the rule refuses now", json.replace("https://", "http://")], ["a name that the rule refuses now", json.replace("Canonical", " Canonical")]])
      await refused(await signed(b64(text)), c.id, why);
  });
  it("the database takes only an address of the client, and only its short id as the label", async () => {
    const c = await register("Work laptop");
    await expect(q(APPROVE, approval(c, { uri: `${CALLBACK}?x=1` }).args)).rejects.toThrow(REFUSED);
    await expect(q(APPROVE, approval(c, { label: "Work laptop" }).args)).rejects.toThrow(REFUSED);
    await expect(q(APPROVE, approval(CLI).args)).rejects.toThrow(REFUSED);
    expect(await rowsOf(c.id)).toEqual([]);
  });
});

describe("the first approval writes the row (ADR-017 point 6)", () => {
  it("one row for all approvals of a client, with the time of the registration; the pairing keeps the short id", async () => {
    const c = await register("Stored", [CALLBACK, "http://localhost/cb"]);
    const a = approval(c);
    const first = (await q<{ r: unknown }>(APPROVE, a.args))[0].r;
    const [row] = await rowsOf(c.id);
    expect(row).toMatchObject({ id: c.id, client_name: "Stored", redirect_uris: [CALLBACK, "http://localhost/cb"] });
    expect(new Date(row.created_at as string).getTime() / 1000).toBe(JSON.parse(parts(c.client_id).json).t);
    expect((await q<{ r: unknown }>(APPROVE, a.args))[0].r).toEqual(first);   // a repeated request gets its first answer
    await q(APPROVE, approval(c, { person: U.stephen }).args);
    expect(await rowsOf(c.id)).toEqual([row]);
    expect((await q(`select client, device_label from pairing_authorizations where client = $1`, [c.id])).length).toBe(2);
    expect(await q(`select 1 from pairing_authorizations where length(client) > 200`)).toEqual([]);
    expect(await q(`select 1 from request_log where response::text like '%mcp1.%'`)).toEqual([]);   // no log holds the client id
  });
  it("after a new key, a client that no person approved is refused, and an approved client works, also for a new approval", async () => {
    const known = await register("Known"), fresh = await register("Fresh");
    await pair(known);
    await withNewKey(async () => {
      expect(await clientOf(fresh.client_id)).toBeNull();
      await expect(q(APPROVE, approval(fresh).args)).rejects.toThrow(REFUSED);
      expect(await clientOf(known.client_id)).toEqual(known);
      await pair(known, { person: U.stephen });
      expect((await rowsOf(known.id)).length).toBe(1);
    });
    expect(await clientOf(fresh.client_id)).toEqual(fresh);
  });
  it("an id that no person approved ends 24 hours after its issue; an approved one does not", async () => {
    expect(MCP_CLIENT_UNAPPROVED_HOURS).toBe(24);
    const aged = async (hours: number) => {
      const id = randomUUID(), at = Math.floor(Date.now() / 1000 - hours * 3600);
      return { client_id: await signed((await q<{ p: string }>(`select mcp_client_payload($1, $2, 'Aged', array[$3]) as p`, [id, at, CALLBACK]))[0].p), id };
    };
    const old = await aged(MCP_CLIENT_UNAPPROVED_HOURS + 0.1), young = await aged(MCP_CLIENT_UNAPPROVED_HOURS - 0.1);
    expect(await clientOf(old.client_id)).toBeNull();
    await expect(q(APPROVE, approval(old).args)).rejects.toThrow(REFUSED);
    expect(await rowsOf(old.id)).toEqual([]);
    await pair(young);
    await q(`insert into mcp_clients (id, client_name, redirect_uris, created_at) values ($1, 'Aged', array[$2], now() - interval '400 days')`, [old.id, CALLBACK]);   // approved long ago
    expect((await clientOf(old.client_id))?.id).toBe(old.id);
    await pair(old);
  });
  it("an approved client is found by the primary key, not by a read of each row", async () => {
    const c = await register("By key"); await pair(c);
    const scans = async () => (await q<{ s: string; i: string }>(`select pg_stat_get_xact_numscans('mcp_clients'::regclass) as s, pg_stat_get_xact_numscans('mcp_clients_pkey'::regclass) as i`))[0];
    await withRollback(db, async () => {
      await q(`set local enable_seqscan = off`);   // the table is small here: only a lookup that cannot use the key still reads each row
      const before = await scans();
      expect((await clientOf(c.client_id))?.id).toBe(c.id);
      const after = await scans();
      expect([Number(after.s) - Number(before.s), Number(after.i) - Number(before.i)]).toEqual([0, 1]);
    });
  });
  it("the row decides for an approved client: a changed name, address or mac in its id gives nothing", async () => {
    const c = await register("Row decides"), { payload, mac, json } = parts(c.client_id); await pair(c);
    const thief = Buffer.from(json.replace("Row decides", "Trusted").replace("client.example.test", "thief.example.test")).toString("base64url");
    for (const id of [`mcp1.${thief}.${mac}`, `mcp1.${payload}.${"A".repeat(43)}`]) {
      expect(await clientOf(id)).toMatchObject({ id: c.id, client_name: "Row decides", redirect_uris: [CALLBACK] });
      await expect(q(APPROVE, approval({ client_id: id, id: c.id }, { uri: CALLBACK.replace("client.", "thief.") }).args)).rejects.toThrow(REFUSED);
    }
    await q(`update mcp_clients set client_name = 'The name of the row' where id = $1`, [c.id]);   // also for the true id, before its 24 hours end
    expect((await clientOf(c.client_id))?.client_name).toBe("The name of the row");
  });
});

describe("the client key (security: no role reads it, no copy and no act holds it)", () => {
  it("one row of 32 bytes; a second row and another length are refused; each installation makes its own", async () => {
    expect(await q(`select id, octet_length(key) as n from cyberos_private.mcp_client_key`)).toEqual([{ id: 1, n: 32 }]);
    await expect(q(`insert into cyberos_private.mcp_client_key (key) values (sha256('x'))`)).rejects.toThrow(/mcp_client_key/);
    await expect(q(`insert into cyberos_private.mcp_client_key (id, key) values (2, sha256('x'))`)).rejects.toThrow(/mcp_client_key_id_check/);
    await expect(q(`update cyberos_private.mcp_client_key set key = 'short'`)).rejects.toThrow(/mcp_client_key_key_check/);
  });
  it("no role of the API reads the table or calls a function that reads it", async () => {
    const roles = ["anon", "authenticated", "service_role"];
    for (const role of roles) {
      expect((await q<{ a: boolean }>(`select has_schema_privilege($1, 'cyberos_private', 'usage, create') or has_table_privilege($1, 'cyberos_private.mcp_client_key', 'select, insert, update, delete, truncate, references, trigger') or has_any_column_privilege($1, 'cyberos_private.mcp_client_key', 'select, insert, update, references') as a`, [role]))[0].a, role).toBe(false);
      for (const f of ["mcp_client_mac(text)", "mcp_client_issue(text, text[])", "mcp_client_open(text)", "hmac_sha256(bytea, bytea)"])
        expect((await q<{ a: boolean }>(`select has_function_privilege($1, $2, 'execute') as a`, [role, f]))[0].a, `${role} ${f}`).toBe(false);
    }
    expect((await q<{ s: boolean }>(`select relrowsecurity as s from pg_class where oid = 'cyberos_private.mcp_client_key'::regclass`))[0].s).toBe(true);
    expect(await q(`select 1 from pg_policies where tablename = 'mcp_client_key'`)).toEqual([]);
    // one function names the table, and it is not one that a role can call
    expect(await q(`select proname, provolatile::text as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosrc like '%mcp_client_key%'`)).toEqual([{ proname: "mcp_client_mac", v: "s" }]);   // stable: it cannot write the key or lock its row, so the tests of the lock order leave the table out
  });
  it("the export leaves the table out, and no byte of the key is in it", async () => {
    await pair(await register("Exported"));
    const [{ s }] = await q<{ s: { tables: Array<{ name: string }> } }>(`select export_snapshot() as s`), text = JSON.stringify(s);
    const [{ hex, b64 }] = await q<{ hex: string; b64: string }>(`select encode(key, 'hex') as hex, encode(key, 'base64') as b64 from cyberos_private.mcp_client_key`);
    const names = s.tables.map((t) => t.name);
    expect(names).toContain("mcp_clients"); expect(names).not.toContain("mcp_client_key");
    expect(text).not.toContain(hex); expect(text).not.toContain(b64);
  });
  it("a GOD act names no row of it, so no act reads, changes or deletes the key", async () => {
    for (const k of ["mcp_client_key", "cyberos_private.mcp_client_key"]) {
      expect((await q<{ n: boolean }>(`select god_kind_named($1) as n`, [k]))[0].n, k).toBe(false);
      // the fingerprint of the subject, which each proposal of an act needs, and the read of an act
      await expect(q(`select god_subject_sha256($1, '1')`, [k]), k).rejects.toThrow(`names a record of a declared kind by its id; ${k} is not one`);
    }
    expect(await q(`select 1 from pg_tables where schemaname = 'public' and tablename = 'mcp_client_key'`)).toEqual([]);
    expect((await q<{ n: boolean }>(`select god_kind_named('mcp_clients') as n`))[0].n).toBe(true);
  });
});

describe("the table keeps the rule of the addresses, whoever writes (DEC-248 clause 3)", () => {
  it("refuses an address of another form, a null, no address and too many, on an insert and on an update", async () => {
    const c = await register(); await pair(c);
    const INSERT = `insert into mcp_clients (id, client_name, redirect_uris, created_at) values (gen_random_uuid(), 'x', `, END = `, now())`;
    for (const bad of [["javascript:alert(1)//"], [CALLBACK, null], [], Array(REDIRECT_URIS_MAX + 1).fill(CALLBACK), ["http://client.example.test/cb"], ["https://\u4f8b.example.test/"], [`https://client.example.test/${"a".repeat(REDIRECT_URI_LENGTH_MAX)}`],
      Array(3).fill(`https://client.example.test/${"a".repeat(REDIRECT_URI_LENGTH_MAX - 100)}`)]) {
      await expect(q(`update mcp_clients set redirect_uris = $2::text[] where id = $1`, [c.id, bad]), JSON.stringify(bad).slice(0, 80)).rejects.toThrow(/mcp_clients_redirect_uris_check/);
      await expect(q(`${INSERT}$1::text[]${END}`, [bad])).rejects.toThrow(/mcp_clients_redirect_uris_check/);
    }
    await expect(q(`${INSERT}array[array[$1::text], array[$1::text]]${END}`, [CALLBACK])).rejects.toThrow(/mcp_clients_redirect_uris_check/);
  });
});

describe("the label of a remote MCP credential is its client, not its name (REQ-CH-03)", () => {
  it("two registrations with one name keep two credentials of one person; the lists give the name, and the label is the id", async () => {
    const a = await register("Desk client"), b = await register("Desk client");
    const [ca, cb] = [await pair(a), await pair(b)];
    expect([await valid(ca), await valid(cb)]).toEqual([true, true]);
    const mine = (await q<{ r: Array<{ id: string; name: string; device_label: string }> }>(`select my_paired_credentials($1) as r`, [U.demo]))[0].r;
    const all = (await q<{ r: Array<{ id: string; name: string; device_label: string }> }>(`select paired_credentials_admin_view($1) as r`, [U.stephen]))[0].r;
    for (const list of [mine, all]) for (const [id, client] of [[ca, a], [cb, b]] as const)
      expect(list.find((c) => c.id === id)).toMatchObject({ name: "Desk client", device_label: client.id });
  });
  it("a client with the name of a CLI credential, and a CLI credential with the id of a client as its label, end nothing", async () => {
    const cli = await pair(CLI, { source: "cli", label: "Work laptop" });
    const c = await register("Work laptop");
    const remote = await pair(c);
    expect([await valid(cli), await valid(remote)]).toEqual([true, true]);
    const same = await pair(CLI, { source: "cli", label: c.id });
    expect([await valid(cli), await valid(remote), await valid(same)]).toEqual([true, true, true]);
    const row = (await q<{ r: Array<{ id: string; name: string }> }>(`select my_paired_credentials($1) as r`, [U.demo]))[0].r.find((x) => x.id === same);
    expect(row?.name).toBe(c.id);   // the label of a CLI credential is its own text, never the name of a client
  });
  it("the same client approved twice replaces its earlier credential, for that person only; the CLI's label works as before", async () => {
    const c = await register();
    const first = await pair(c), other = await pair(c, { person: U.stephen }), second = await pair(c);
    expect([await valid(first), await valid(other), await valid(second)]).toEqual([false, true, true]);
    const one = await pair(CLI, { source: "cli", label: "One laptop" }), two = await pair(CLI, { source: "cli", label: "One laptop" });
    expect([await valid(one), await valid(two)]).toEqual([false, true]);
  });
});

describe.skipIf(!REMOTE)("two sessions at once, on a real Postgres", () => {
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  /** Waits until the session `b` waits for the session `a`. A call that ends without a wait fails the test. */
  async function waits(a: number, b: number, done: () => boolean) {
    for (let t = 0; ; t += 50) {
      if (done()) throw new Error("the second call did not wait: no lock orders the two");
      if ((await q<{ w: boolean }>(`select $1::int = any(pg_blocking_pids($2::int)) as w`, [a, b]))[0].w) return;
      if (t > 15_000) throw new Error("timed out");
      await sleep(50);
    }
  }
  it("two people approve one new client at once: the second waits, one row is stored, and both get a credential", async () => {
    const c = await register("Raced"), x = approval(c), y = approval(c, { person: U.stephen });
    await withSessions(db, 2, async ([a, b]) => {
      await a.query("begin");
      await a.query(APPROVE, x.args);
      let done = false;
      const pb = b.query<{ r: { status: string } }>(APPROVE, y.args).finally(() => { done = true; });
      await waits(a.pid, b.pid, () => done);
      await a.query("commit");
      expect((await pb).rows[0].r.status).toBe("approved");
    });
    expect((await rowsOf(c.id)).length).toBe(1);
    for (const z of [x, y]) expect((await q<{ r: { status: string } }>(`select redeem_pairing_code($1, $2, $3, $4, $5) as r`, [sha(z.code), z.verifier, c.id, CALLBACK, sha(randomUUID())]))[0].r.status).toBe("paired");
    expect((await q(`select distinct user_id from paired_credentials where device_label = $1 and revoked_at is null`, [c.id])).length).toBe(2);
  });
  it("the first approval is rolled back: the second one writes the row", async () => {
    const c = await register("Rolled back");
    await withSessions(db, 2, async ([a, b]) => {
      await a.query("begin");
      await a.query(APPROVE, approval(c).args);
      let done = false;
      const pb = b.query(APPROVE, approval(c, { person: U.stephen }).args).finally(() => { done = true; });
      await waits(a.pid, b.pid, () => done);
      await a.query("rollback"); await pb;
    });
    expect((await rowsOf(c.id)).length).toBe(1);
  });
  it("a second copy of one request that waited for the row gets the first answer, and one pairing is stored", async () => {
    const c = await register("Copied"), x = approval(c);
    await withSessions(db, 2, async ([a, b]) => {
      await a.query("begin");
      const first = (await a.query<{ r: unknown }>(APPROVE, x.args)).rows[0].r;
      let done = false;
      const pb = b.query<{ r: unknown }>(APPROVE, x.args).finally(() => { done = true; });
      await waits(a.pid, b.pid, () => done);
      await a.query("commit");
      expect((await pb).rows[0].r).toEqual(first);
    });
    expect((await q(`select 1 from pairing_authorizations where client = $1`, [c.id])).length).toBe(1);
  });
});
