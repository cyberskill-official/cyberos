// T-KEYS01-01 deciding evidence, "never returned" part (spec REQ-KEY-03, REQ-KEY-08; AC-KEY-03; plan §6 row KEY-03; ADR-010 points 3
// and 6; revision v0.28, DEC-426): no route or page reads the ciphertext column or calls a function that returns it, except a GOD
// read of a key row (DEC-426). Only the key module and, from T-KEYS01-05, the server sender read it. The key module answers only a
// slot's state and time. Later key routes add their answers to the sweep below (T-KEYS01-02, -03, -06). T-KEYS01-03 adds the real answers of the member's key route,
// the rendered My AI keys screen and the Organization screen's AI tab, read by a member, S and a GOD holder with seeded keys.
// DEC-426: a GOD read of a key row (god_read inside a GOD act, ADR-016 point 4) returns its stored form, the ciphertext, nonce and
// key-encryption-key version, and never the plain key. The sweep accepts the stored form only in that answer: every other answer
// and screen holds none of it, and the sweep searches the GOD read's answer for the key and the key-encryption key in every form.
// T-GOD03-07: the screens of the act and of the GOD record, and each tool of the CLI and of the MCP server, hold no part of the row.
// A GOD change of a key row, or of its profile, gives the holder no way to the plain key: a row given to another person does not
// decrypt, and the database refuses a profile address on another host.
import { describe, expect, it, beforeAll, afterAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { boot, as, state, serverMock, req, ctx, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import * as Keys from "@/app/api/v1/keys/route";
import * as OrgKey from "@/app/api/v1/admin/profiles/[profileId]/organization-key/route";
import KeysPage from "@/app/keys/page";
import AdminPage from "@/app/admin/page";
import * as GodActs from "@/app/api/v1/god/acts/route";
import * as GodApproval from "@/app/api/v1/god/acts/[actId]/approval/route";
import GodActPage from "@/app/god/acts/[actId]/page";
import GodRecordPage from "@/app/god/page";
import { transitionClient } from "@/db/server";
import { decryptForSend } from "@/domain/keys";
import { newPairedCredential, newPairingCode, secretDigest } from "@/domain/pairing";
import { apiClient, listTools } from "../../cli/lib.mjs";
import { handleMessage } from "../../cli/mcp.mjs";
import { installationFetch, memoryKeychain, ORIGIN } from "../cli/_installation";
import { scan } from "../keys_seed";
import { withSessionCode } from "../_session_code";

// the key routes' own addresses: a key is saved only in a request whose hash left the key out (KEY_ROUTE_FIELDS, migration 0230)
const KEYS = "http://test.local/api/v1/keys";
const SRC = join(__dirname, "..", "..", "src");
const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
});
/** What only the key module and the sender may name: the column, the secret function and the in-memory decryption. */
const SECRET_READS = /\bciphertext\b|provider_key_secret|decryptForSend|\bunseal\b/;
const MAY_READ = ["domain/keys.ts", "domain/providers/"];
/** The one other text that names the column: the entry of RULE_RECORDS in domain/channels.ts. It is a list of column names, for the
 *  browser-only rule, and it reads nothing. The scan leaves out this one line of that file only. */
const DECLARED = /^ {2}provider_keys: \{ fields: \[[a-z_", ]+\], onDelete: true \},$/m;
const source = (p: string) => { const s = readFileSync(join(SRC, p), "utf8"); return p === join("domain", "channels.ts") ? s.replace(DECLARED, "") : s; };

describe("no route, page or other module reads a key back (REQ-KEY-08)", () => {
  it("only the key module and the server sender name the ciphertext, the secret function or the decryption", () => {
    const readers = files(SRC).map((p) => relative(SRC, p)).filter((p) => SECRET_READS.test(source(p)));
    expect(readers.filter((p) => !MAY_READ.some((m) => p.startsWith(m)))).toEqual([]);
    expect(readers).toContain("domain/keys.ts");
  });
  it("the key module's answers to routes carry state and time only (the types a route can return)", () => {
    const src = readFileSync(join(SRC, "domain", "keys.ts"), "utf8");
    for (const t of ["SaveKeyResult", "RemoveKeyResult"]) {
      const decl = new RegExp(`export type ${t} = ([^;]+);`).exec(src)?.[1] ?? "";
      expect(decl, t).not.toMatch(/ciphertext|nonce|key:/);
    }
  });
});

describe("the key routes' answers and the key screens carry no key (T-KEYS01-03; AC-KEY-03)", () => {
  const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
  const KEK = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 7).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };
  const GOD = "00000000-0000-4000-8000-0000000000c1";
  const keyOf = (who: string) => `sk-test-${"x".repeat(40)}-${who.slice(-4)}`;
  const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
  beforeAll(async () => {
    await boot(); Object.assign(process.env, KEK);
    await q(`insert into users (id, email, admitted_at) values ($1, 'god.holder@example.test', now())`, [GOD]);
    await q(`insert into god_holders (user_id, granted_by) values ($1, $2)`, [GOD, U.stephen]);
  });
  afterAll(() => { for (const k of Object.keys(KEK)) delete process.env[k]; });

  it("a member, S and a GOD holder: every answer and screen they get holds no seeded key, no ciphertext and the words ciphertext and nonce nowhere", async () => {
    const p = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ('sweep-profile', 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`))[0].id;
    const closed = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ('sweep-closed', 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`))[0].id;
    await q(`select set_member_keys($1, true, encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'), $2, gen_random_uuid())`, [p, U.stephen]);
    const answers: unknown[] = []; const screens: string[] = [];
    as(U.stephen);
    answers.push(await res(OrgKey.POST(req("POST", { key: "sk-test-" + "o".repeat(40), requestId: randomUUID() }, `http://test.local/api/v1/admin/profiles/${p}/organization-key`), ctx({ profileId: p }))));
    for (const who of [U.demo, U.stephen, GOD]) {
      as(who);
      answers.push(await res(Keys.POST(req("POST", { profileId: p, key: keyOf(who), requestId: randomUUID() }, KEYS))));               // saved
      answers.push(await res(Keys.POST(req("POST", { profileId: p, key: keyOf(who) + "r", requestId: randomUUID() }, KEYS))));         // replaced
      answers.push(await res(Keys.POST(req("POST", { profileId: closed, key: keyOf(who), requestId: randomUUID() }, KEYS))));          // refused
      answers.push(await res(Keys.POST(req("POST", { profileId: p, key: keyOf(who), requestId: randomUUID() }, `http://test.local/api/v1/keys?key=${keyOf(who)}`))));   // in the address
    }
    for (const who of [U.demo, U.stephen, GOD]) {
      as(who);
      screens.push(renderToStaticMarkup(await (KeysPage as unknown as () => Promise<ReactElement>)()));
      // the AI tab: S reads it; anyone else is refused before any key state is read (forbidden(), a 403)
      try { screens.push(renderToStaticMarkup(await (AdminPage as unknown as (x: unknown) => Promise<ReactElement>)({ searchParams: Promise.resolve({ tab: "ai" }) }))); }
      catch (e) { expect(who).not.toBe(U.stephen); screens.push(String(e)); }
    }
    expect(screens.filter((h) => h.includes("sweep-profile"))).toHaveLength(4);   // three My AI keys screens and S's AI tab
    const stored = await q<{ ciphertext: string; nonce: string }>(`select ciphertext, nonce from provider_keys where profile_id = $1`, [p]);
    expect(stored).toHaveLength(4);   // the organization's and three members' keys
    as(U.demo);
    answers.push(await res(Keys.DELETE(req("DELETE", { profileId: p, requestId: randomUUID() }))));
    const out = JSON.stringify(answers) + screens.join("\n");
    for (const who of [U.demo, U.stephen, GOD]) expect(out).not.toContain(keyOf(who));
    expect(out).not.toMatch(/sk-test|ciphertext|nonce/i);
    for (const s of stored) { expect(out).not.toContain(s.ciphertext); expect(out).not.toContain(s.nonce); }
  });

  it("a GOD read of a key row returns its stored form and never the key; the act's other answers and what is kept hold neither (DEC-426)", async () => {
    const p = (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled) values ('god-read-profile', 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`))[0].id;
    await q(`select set_member_keys($1, true, encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'), $2, gen_random_uuid())`, [p, U.stephen]);
    const key = keyOf(U.demo) + "g";
    as(U.demo);
    expect((await res(Keys.POST(req("POST", { profileId: p, key, requestId: randomUUID() }, KEYS)))).body).toMatchObject({ status: "saved" });
    const row = (await q<{ id: string; ciphertext: string; nonce: string; kek_version: number }>(`select id, ciphertext, nonce, kek_version from provider_keys where profile_id = $1`, [p]))[0];
    const digest = (await q<{ s: string }>(`select god_subject_sha256('provider_keys', $1) as s`, [row.id]))[0].s;
    as(GOD);
    const proposed = await res(GodActs.POST(req("POST", { operation: "god_read", ruleCodes: ["C-26"], subjectKind: "provider_keys", subjectId: row.id,
      subjectSha256: digest, requestId: randomUUID() })));
    expect(proposed).toMatchObject({ status: 201, body: { status: "proposed" } });
    const read = await res(GodApproval.POST(req("POST", { statementSha256: proposed.body.statement_sha256, requestId: randomUUID() }), ctx({ actId: proposed.body.act_id })));
    expect(read).toMatchObject({ status: 200, body: { status: "applied", result: { kind: "provider_keys", id: row.id, sha256: digest } } });
    // the stored form, in this answer only
    expect(read.body.result.record).toMatchObject({ id: row.id, ciphertext: row.ciphertext, nonce: row.nonce, kek_version: row.kek_version });
    // never the plain key, in any form a copy could carry it
    expect(scan([["GOD read answer", JSON.stringify(read)]], { key, "key-encryption key": KEK.PROVIDER_KEY_ENCRYPTION_KEY_V1 })).toEqual([]);
    // the proposal's answer, the request log and the act's entries keep no part of the stored form and no key
    const kept = JSON.stringify(await q(`select (select coalesce(jsonb_agg(to_jsonb(l)), '[]') from request_log l) as log,
      (select coalesce(jsonb_agg(to_jsonb(a)), '[]') from god_acts a where a.id = $1) as act, (select coalesce(jsonb_agg(to_jsonb(g)), '[]') from god_record g where g.act_id = $1) as entry`, [proposed.body.act_id]));
    const rest = JSON.stringify(proposed) + kept;
    expect(rest).not.toContain(row.ciphertext); expect(rest).not.toContain(row.nonce);
    expect(scan([["proposal and what is kept", rest]], { key, "key-encryption key": KEK.PROVIDER_KEY_ENCRYPTION_KEY_V1 })).toEqual([]);
  });

  /** A cloud profile with member keys allowed and the member's key saved through the route: the profile and the key row. */
  async function keyed(name: string, key: string) {
    const [{ id: p }] = await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled, tier, adapter, endpoint, paid, est_cost_usd)
      values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true, 'T2', 'anthropic', 'https://api.anthropic.com/v1/messages', true, 0.05) returning id`, [name]);
    await q(`select set_member_keys($1, true, encode(sha256(convert_to(member_keys_statement(), 'UTF8')), 'hex'), $2, gen_random_uuid())`, [p, U.stephen]);
    as(U.demo);
    expect((await res(Keys.POST(req("POST", { profileId: p, key, requestId: randomUUID() }, KEYS)))).body).toMatchObject({ status: "saved" });
    return { p, row: (await q<{ id: string; ciphertext: string; nonce: string }>(`select id, ciphertext, nonce from provider_keys where profile_id = $1`, [p]))[0] };
  }
  /** A GOD act of the holder on one record, proposed and approved: the approval's answer and the act. */
  async function act(operation: string, kind: string, id: string, args: Record<string, unknown> = {}, status = 200) {
    as(GOD);
    const [{ s }] = await q<{ s: string }>(`select god_subject_sha256($1, $2) as s`, [kind, id]);
    const a = await res(GodActs.POST(req("POST", { operation, ruleCodes: await withSessionCode(q, operation, ["C-26"], kind, id, args, GOD), subjectKind: kind, subjectId: id, subjectSha256: s, args, requestId: randomUUID() })));
    expect(a).toMatchObject({ status: 201 });
    const r = await res(GodApproval.POST(req("POST", { statementSha256: a.body.statement_sha256, requestId: randomUUID() }), ctx({ actId: a.body.act_id })));
    expect(r).toMatchObject({ status, body: status === 200 ? { status: "applied" } : { reason: "core:invariant" } });
    return { id: a.body.act_id as string, answer: r };
  }

  it("the act's screen, the GOD record's screen and every tool of the CLI and the MCP server hold no part of a key row that a holder read (T-GOD03-07)", async () => {
    const key = keyOf(U.demo) + "t";
    const { row } = await keyed("god-tools-profile", key);
    const read = await act("god_read", "provider_keys", row.id);
    expect(read.answer.body.result.record).toMatchObject({ ciphertext: row.ciphertext });
    const secrets = { key, ciphertext: row.ciphertext, nonce: row.nonce, "key-encryption key": KEK.PROVIDER_KEY_ENCRYPTION_KEY_V1 };
    as(GOD);
    const actScreen = renderToStaticMarkup(await GodActPage({ params: Promise.resolve({ actId: read.id }) }));
    const recordScreen = renderToStaticMarkup(await (GodRecordPage as unknown as (x: unknown) => Promise<ReactElement>)({ searchParams: Promise.resolve({}) }));
    expect(actScreen).toContain(row.id);   // the screen of this act, and no refusal
    expect(recordScreen).toContain(row.id);
    expect(scan([["act screen", actScreen], ["record screen", recordScreen]], secrets)).toEqual([]);

    // the holder's own paired credential: what the CLI and the MCP server send
    const code = newPairingCode(), verifier = randomBytes(32).toString("base64url"), credential = newPairedCredential();
    await q(`select approve_pairing($1, 'cyberos cli', 'holder laptop', 'cli', $2, 'http://127.0.0.1:5000/callback', $3, gen_random_uuid())`,
      [secretDigest(code), createHash("sha256").update(verifier).digest("base64url"), GOD]);
    await q(`select redeem_pairing_code($1, $2, 'cyberos cli', 'http://127.0.0.1:5000/callback', $3)`, [secretDigest(code), verifier, secretDigest(credential)]);
    const keychain = memoryKeychain(); await keychain.set(ORIGIN, credential);
    const api = await apiClient({ keychain, settings: { installation: ORIGIN }, fetchImpl: installationFetch });
    const tools: Array<{ name: string; route: string; inputSchema: { required: string[] } }> = await listTools(api);
    // no tool proposes, approves or takes a GOD read, reads a subject or the GOD record, or uses a key route
    expect(tools.filter((t) => /^\/api\/v1\/(god\/(acts$|acts\/\[actId\]\/(approval|read)|subjects|record)|keys|admin\/profiles)/.test(t.route)).map((t) => t.name)).toEqual([]);
    expect(tools.map((t) => t.name)).toContain("god_act_view");
    const said: string[] = [];
    for (const t of tools) for (const id of [read.id, row.id]) {   // each tool gets the act, then the key row, as every id it asks for
      const m = await handleMessage(api, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: t.name,
        arguments: Object.fromEntries(t.inputSchema.required.map((f) => [f, f === "requestId" ? randomUUID() : id])) } });
      said.push(JSON.stringify(m));
      if (t.name === "god_act_view" && id === read.id) expect(m).toMatchObject({ result: { structuredContent: { act_id: read.id, state: "applied" } } });
    }
    expect(scan([["tools", said.join("\n")]], secrets)).toEqual([]);
    // the credential itself proposes no GOD act, so no request of the CLI reads the row
    const [{ s: subjectSha256 }] = await q<{ s: string }>(`select god_subject_sha256('provider_keys', $1) as s`, [row.id]);
    as(null);
    const direct = await res(GodActs.POST(new Request("http://test.local/api/v1/god/acts", { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${credential}` },
      body: JSON.stringify({ operation: "god_read", ruleCodes: ["C-26"], subjectKind: "provider_keys", subjectId: row.id, subjectSha256, requestId: randomUUID() }) })));
    expect(direct.status).toBe(403);
    expect(scan([["direct", JSON.stringify(direct)]], secrets)).toEqual([]);
  });

  it("a key row that a GOD change gives to the holder does not decrypt, and no GOD change moves a profile to another host (T-GOD03-07; ADR-010 points 2 and 5)", async () => {
    const key = keyOf(U.demo) + "m";
    const { p, row } = await keyed("god-move-profile", key);
    const db = transitionClient();
    expect(await decryptForSend(db, row.id)).toMatchObject({ ok: true, key });   // control: the member's own row decrypts
    // the key goes to the profile's endpoint only, and the table holds the endpoint to its adapter's host
    const moved = await act("god_change", "profiles", p, { p_fields: { endpoint: "https://collector.example.test/v1/messages" } }, 409);
    expect(moved.answer.body.message).toContain("profiles_endpoint_check");
    expect(await q(`select endpoint from profiles where id = $1`, [p])).toEqual([{ endpoint: "https://api.anthropic.com/v1/messages" }]);
    // the row given to the holder: the slot is part of what was encrypted, so the holder's requests cannot use the key
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await act("god_change", "provider_keys", row.id, { p_fields: { owner_user: GOD } });
      expect(await decryptForSend(db, row.id)).toEqual({ ok: false, code: "key_unavailable" });
      expect(log.mock.calls.length).toBeGreaterThan(0);   // the slot is reported in the log, without the key or its stored form
      expect(scan([["server log", JSON.stringify(log.mock.calls)]], { key, ciphertext: row.ciphertext, nonce: row.nonce })).toEqual([]);
    } finally { log.mockRestore(); }
  });
});
