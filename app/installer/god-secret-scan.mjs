// The operator's scan for a secret value in the GOD acts and the GOD record (T-GOD02-14; REQ-GOD-05, REQ-KEY-08; AC-108; revision
// v0.44 item L).
//   cli.mjs god-secret-scan [--config FILE]
// Migration god_secret_inputs refuses a new act whose inputs hold a secret value. An act proposed before it can still hold one, in its
// row and in its entry of the GOD record. The scan names each: the act's id, the entry's number, and the field. It never prints a
// value. It reads in one read-only transaction and changes nothing.
// What it reads: the inputs of every row of god_acts, and the "With:" line of every act's statement in god_record, also when the act's
// row is gone. The declared fields come from the database (god_secret_inputs). A whole string with the shape of a provider key counts
// too, as in the application (src/domain/providers/registry.ts; tests/installer/god_secret_scan.test.ts keeps the two equal).
// The fields of an old GOD change that cannot be read (no object, or a name that is no field of the record) can hide a value: the scan
// names that act or entry too, for a person to look at.
// What it does not read: free text, the backups, the mirror and the exports. The request log holds the same statement as the act.
// Exit codes: 0 nothing found, 1 something found, refused or failed, 2 usage.
import { readFileSync } from "node:fs";

export const GOD_SECRET_SCAN_USAGE = "usage: cli.mjs god-secret-scan [--config FILE]";
/** The shape of a whole provider key: the general shape of a key, and one of the shapes that the adapters declare. */
export const KEY_SHAPE = /^[\x21-\x7e]{20,512}$/;
export const ADAPTER_KEY_SHAPES = [/^sk-/];
const FIELD_NAME = /^[a-z_][a-z0-9_]{0,62}$/;

export function parseScanArgs(argv) {
  const [command, ...rest] = argv;
  if (command !== "god-secret-scan" || !(rest.length === 0 || (rest.length === 2 && rest[0] === "--config" && rest[1]))) return null;
  return rest.length ? { config: rest[1] } : {};
}

/** The names of the inputs that are a whole string of a key's shape. A name that is not a plain field name is not printed: "an input". */
export function keyShapedFields(inputs) {
  const found = new Set();
  const shaped = (v) => KEY_SHAPE.test(v) && ADAPTER_KEY_SHAPES.some((s) => s.test(v));
  const walk = (v, name) => {
    if (typeof v === "string") { if (shaped(v)) found.add(name); }
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (shaped(k)) found.add(name); walk(x, Array.isArray(v) || !FIELD_NAME.test(k) ? name : k); }
  };
  walk(inputs, "an input");
  return [...found].sort();
}

/** The inputs that a statement of the risks shows, from its "With:" line: null when it shows none, undefined when they cannot be read. */
export function statementInputs(statement) {
  const line = String(statement ?? "").split("\n").find((l) => l.startsWith("With: "));
  if (line === undefined) return null;
  try { const v = JSON.parse(line.slice("With: ".length)); return v && typeof v === "object" && !Array.isArray(v) ? v : undefined; } catch { return undefined; }
}

/** → {acts: [{id, state, fields}], entries: [{seq, fields}], unreadActs: [{id, state}], unread: [seq], read: {acts, entries}}; `fields` are names, never values. */
export async function scanGodSecrets(client, batch = 500) {
  const declared = async (rows) => (await client.query(
    "select x.n::int as n, public.god_secret_inputs(x.operation, x.kind, x.inputs) as fields, public.god_change_readable(x.operation, x.kind, x.inputs) as readable from jsonb_to_recordset($1::jsonb) as x(n int, operation text, kind text, inputs jsonb)",
    [JSON.stringify(rows.map((r, n) => ({ n, operation: r.operation, kind: r.subject_kind, inputs: r.inputs })))])).rows;
  const check = async (rows) => {
    if (!rows.length) return [];
    const found = new Map((await declared(rows)).map((r) => [r.n, r]));
    return rows.map((r, n) => ({ fields: [...new Set([...found.get(n).fields, ...keyShapedFields(r.inputs)])].sort(), readable: found.get(n).readable }));
  };
  const out = { acts: [], entries: [], unreadActs: [], unread: [], read: { acts: 0, entries: 0 } };
  for (let after = null; ;) {
    const rows = (await client.query("select id::text as id, state, operation, subject_kind, args as inputs from public.god_acts where $1::uuid is null or id > $1::uuid order by id limit $2", [after, batch])).rows;
    (await check(rows)).forEach(({ fields, readable }, i) => {
      if (fields.length) out.acts.push({ id: rows[i].id, state: rows[i].state, fields });
      if (!readable) out.unreadActs.push({ id: rows[i].id, state: rows[i].state });
    });
    out.read.acts += rows.length;
    if (rows.length < batch) break;
    after = rows.at(-1).id;
  }
  for (let after = 0; ;) {
    const rows = (await client.query("select seq::text as seq, operation, subject_kind, statement from public.god_record where entry_kind = 'act' and seq > $1 order by seq limit $2", [after, batch])).rows
      .map((r) => ({ ...r, inputs: statementInputs(r.statement) }));
    out.unread.push(...rows.filter((r) => r.inputs === undefined).map((r) => Number(r.seq)));
    const readable = rows.filter((r) => r.inputs);
    (await check(readable)).forEach((r, i) => {
      if (r.fields.length) out.entries.push({ seq: Number(readable[i].seq), fields: r.fields });
      if (!r.readable) out.unread.push(Number(readable[i].seq));
    });
    out.read.entries += rows.length;
    if (rows.length < batch) break;
    after = rows.at(-1).seq;
  }
  return out;
}

/** Runs the scan; returns the exit code. `deps` comes from cli.mjs, as for the keys commands. */
export async function godSecretScanMain(argv, deps) {
  const { io, out, err, secrets } = deps;
  const opts = parseScanArgs(argv);
  if (!opts) { err(GOD_SECRET_SCAN_USAGE); return 2; }
  try {
    const file = opts.config ? deps.readConfigFile(opts.config) : {};
    secrets.push(...Object.values(file).filter(Boolean));
    const values = await deps.loadConfig({ file, env: io.env, ask: io.ask });
    secrets.splice(0, secrets.length, ...deps.secretValues(values));
    const c = await io.connect(values.SDD_DATABASE_URL, { ca: readFileSync(values.SDD_DATABASE_CA_FILE, "utf8") });
    let r;
    try {
      await c.connect();
      await c.query("begin transaction isolation level repeatable read read only");
      try { r = await scanGodSecrets(c); } finally { await c.query("rollback").catch(() => {}); }
    } finally { await c.end?.().catch(() => {}); }
    for (const a of r.acts) out(`act ${a.id} (${a.state}): ${a.fields.join(", ")}`);
    for (const e of r.entries) out(`GOD record entry ${e.seq}: ${e.fields.join(", ")}`);
    for (const a of r.unreadActs) out(`act ${a.id} (${a.state}): its inputs could not be read; look at its statement`);
    for (const seq of r.unread) out(`GOD record entry ${seq}: its inputs could not be read; look at its statement`);
    const found = r.acts.length + r.entries.length + r.unreadActs.length + r.unread.length;
    out(`god-secret-scan: ${r.read.acts} act(s) and ${r.read.entries} act entries read; ${found ? `${found} to look at: the operator guide, section 6, says what to do` : "no secret value found"}`);
    return found ? 1 : 0;
  } catch (e) {
    if (e?.name === "ConfigError") { err(`refused: ${e.message}`); return 1; }
    if (e?.code === "42883" || e?.code === "42P01") { err("refused: this database does not have the scan's function yet; upgrade it to a release that has it"); return 1; }
    err(`failed: ${typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : "the database call did not complete"}`);
    return 1;
  }
}
