// T-GOD02-14 deciding evidence, the installer's part (REQ-GOD-05, REQ-KEY-08; AC-108; plan section 6 row 108): `cli.mjs
// god-secret-scan` names each GOD act and each entry of the GOD record whose inputs hold a secret value, by id, entry number and field.
// It prints no value and changes nothing. PGlite with every migration stands in for the database. The acts stand for acts that were
// proposed and applied before migration god_secret_inputs. Security-sensitive.
import { createHash, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { main } from "../../installer/cli.mjs";
import { ADAPTER_KEY_SHAPES, KEY_SHAPE, keyShapedFields, parseScanArgs, scanGodSecrets, statementInputs } from "../../installer/god-secret-scan.mjs";
import { ADAPTERS, KEY_SHAPE as APP_KEY_SHAPE } from "@/domain/providers/registry";
import { keyShapedInput } from "@/domain/godActs";
import { seed, U } from "../db";
import { installed } from "./_installed";
import { DB_PASSWORD, SECRET_NAMES, configFile, tmp, values, world } from "./_world";

const PLAIN_KEY = ["sk", "test", "k".repeat(30)].join("-"), CIPHER = "Q".repeat(40), CREDENTIAL = `cyos_svc_${"C".repeat(43)}`;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");

async function pglite() {
  const db = await installed(); await seed(db);
  const w = world();
  w.io.connect = () => {
    w.calls.connect++;
    return { connect: async () => {}, query: (sql: string, params?: unknown[]) => { w.calls.queries.push(sql); return db.query(sql, params) as never; }, end: async () => {} };
  };
  /** An act as an earlier release kept it, and its entry when it was applied: written with the triggers off. */
  const old = async (operation: string, kind: string, args: object, o: { entry?: boolean; row?: boolean; line?: string } = {}) => {
    const id = randomUUID(), statement = `GOD act: ${operation}\n\n2. What will change\n${o.line ?? `With: ${JSON.stringify(args)}`}\n`;
    await db.query("alter table god_acts disable trigger user");
    if (o.row !== false) await db.query(`insert into god_acts (id, holder, holder_ref, operation, args, rule_codes, subject_kind, subject_id, subject_sha256, statement, statement_sha256, request_id)
      values ($1, $2, 'x', $3, $4::jsonb, array['C-26'], $5, 'x', repeat('0', 64), $6, $7, $8)`, [id, U.stephen, operation, JSON.stringify(args), kind, statement, sha(statement), randomUUID()]);
    await db.query("alter table god_acts enable trigger user");
    if (o.entry === false) return { id, seq: 0 };
    const seq = (await db.query<{ s: string }>(`select append_god_entry('act', $1::jsonb) as s`, [JSON.stringify({ act_id: id, operation, subject_kind: kind, subject_id: "x", subject_sha256: "0".repeat(64),
      statement, statement_sha256: sha(statement), rule_codes: ["C-26"], holder_id: U.stephen, holder_kind: "person", approver_id: U.stephen })])).rows[0].s;
    return { id, seq: Number(seq) };
  };
  return { db, w, old };
}
const scan = (w: ReturnType<typeof world>) => main(["god-secret-scan", "--config", configFile(tmp())], w.io);
const secretsIn = (t: string) => [...SECRET_NAMES.map((n) => values()[n]), DB_PASSWORD, PLAIN_KEY, CIPHER, CREDENTIAL].filter((s) => t.includes(s));

describe("god-secret-scan (AC-108)", () => {
  it("takes --config only (exit 2)", async () => {
    expect(parseScanArgs(["god-secret-scan"])).toEqual({}); expect(parseScanArgs(["god-secret-scan", "--config", "c.env"])).toEqual({ config: "c.env" });
    const w = world();
    for (const argv of [["god-secret-scan", "x"], ["god-secret-scan", "--config"], ["god-secret-scan", "--report", "r"], ["god-secret-scan", "--config", "a", "b"]]) expect(await main(argv, w.io), argv.join(" ")).toBe(2);
    expect(w.calls.connect).toBe(0); expect(w.output()).toContain("usage: cli.mjs god-secret-scan [--config FILE]");
  });
  it("the shape of a key is the application's, and both name the same field", () => {
    expect(String(KEY_SHAPE)).toBe(String(APP_KEY_SHAPE));
    expect(ADAPTER_KEY_SHAPES.map(String)).toEqual(Object.values(ADAPTERS).map((a) => String(a.keyShape.pattern)));
    for (const v of [{ p_name: PLAIN_KEY }, { p_fields: { model_id: PLAIN_KEY } }, { p_list: ["x", { deep: PLAIN_KEY }] }, { [PLAIN_KEY]: PLAIN_KEY }, { p_x: { [PLAIN_KEY]: "x" } }, { p_reason: `the key is ${PLAIN_KEY}` }, { p_name: "sk-short" }, { p_name: null }])
      expect(keyShapedFields(v)[0] ?? null, JSON.stringify(v)).toBe(keyShapedInput(v));
    expect(keyShapedFields({ [PLAIN_KEY]: PLAIN_KEY })).toEqual(["an input"]);   // a name that is itself the key is not printed
  });
  it("reads the inputs of a statement from its With: line only", () => {
    expect(statementInputs('GOD act: x\nWith: {"a":1}\nPeople: none')).toEqual({ a: 1 });
    expect(statementInputs("GOD act: x")).toBeNull(); expect(statementInputs(null)).toBeNull();
    for (const l of ["With: {", "With: [1]", "With: 1"]) expect(statementInputs(l), l).toBeUndefined();
  });
  it("nothing found: exit 0, and every statement that it runs is in a read-only transaction", async () => {
    const { db, w, old } = await pglite();
    try {
      await old("rotate_service_credential", "service_identities", { p_credential_sha256: sha("x"), p_expires_at: null });
      expect(await scan(w)).toBe(0);
      expect(w.output()).toContain("god-secret-scan: 1 act(s) and 1 act entries read; no secret value found");
      expect(w.calls.queries[0]).toBe("begin transaction isolation level repeatable read read only"); expect(w.calls.queries.at(-1)).toBe("rollback");
    } finally { await db.close(); }
  });
  it("names each act and each entry with its fields, also an entry whose act is gone, and prints no value", async () => {
    const { db, w, old } = await pglite();
    try {
      const save = await old("save_provider_key", "profiles", { p_ciphertext: CIPHER, p_nonce: "n".repeat(16) });
      const change = await old("god_change", "provider_keys", { p_fields: { ciphertext: CIPHER, state: "saved" } }, { row: false });
      const cred = await old("register_service_identity", "installation", { p_name: PLAIN_KEY, p_credential_sha256: CREDENTIAL }, { entry: false });
      const odd = await old("god_change", "users", { p_fields: { name: "x" } }, { line: "With: {not json", row: false });
      await old("god_change", "users", { p_fields: { display_name: "a name" } });
      const list = await old("god_change", "provider_keys", { p_fields: [{ ciphertext: CIPHER }] });
      const typo = await old("god_change", "provider_keys", { p_fields: { cipher_text: CIPHER } }, { entry: false });
      const count = async () => (await db.query(`select (select count(*)::int from god_acts) as a, (select count(*)::int from god_record) as e, (select count(*)::int from request_log) as r`)).rows[0];
      const before = await count();
      expect(await scan(w)).toBe(1); const said = w.output();
      expect(said).toContain(`act ${save.id} (proposed): p_ciphertext, p_nonce`);
      expect(said).toContain(`act ${cred.id} (proposed): p_credential_sha256, p_name`);
      expect(said).toContain(`GOD record entry ${save.seq}: p_ciphertext, p_nonce`);
      expect(said).toContain(`GOD record entry ${change.seq}: ciphertext`);
      expect(said).toContain(`GOD record entry ${odd.seq}: its inputs could not be read; look at its statement`);
      expect(said).toContain("god-secret-scan: 5 act(s) and 5 act entries read; 8 to look at: the operator guide, section 6, says what to do");
      for (const a of [list, typo]) expect(said).toContain(`act ${a.id} (proposed): its inputs could not be read; look at its statement`);
      expect(said).toContain(`GOD record entry ${list.seq}: its inputs could not be read; look at its statement`);
      expect(secretsIn(said)).toEqual([]); expect(await count()).toEqual(before);
      // the pages give the same answer as one read
      expect(await scanGodSecrets(db as never, 1)).toEqual(await scanGodSecrets(db as never));
    } finally { await db.close(); }
  });
  it("a database of an earlier release is refused with the way out", async () => {
    const w = world(); w.io.connect = () => ({ connect: async () => {}, end: async () => {}, query: (sql: string) => (/^(begin|rollback)/.test(sql) ? Promise.resolve({ rows: [] }) : Promise.reject(Object.assign(new Error("x"), { code: "42883" }))) as never });
    expect(await scan(w)).toBe(1); expect(w.output()).toContain("this database does not have the scan's function yet; upgrade it to a release that has it");
  });
});
