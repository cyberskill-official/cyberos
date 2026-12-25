// The operator's provider key commands (T-KEYS01-01; ADR-010 point 2; spec REQ-KEY-07, REQ-KEY-08; plan §6 row 73).
//   cli.mjs keys rotate [--config FILE]
//       re-encrypts every provider_keys row from its key-encryption key version to PROVIDER_KEY_ENCRYPTION_KEY_CURRENT, in one
//       transaction; afterwards the old version can be removed from the hosting store. A row whose version is not configured or
//       that does not decrypt stops the run with nothing changed, reported by slot and time only (never removed).
//   cli.mjs keys reset --cause kek_unavailable|restored [--config FILE]
//       deletes every provider_keys row, each removal recorded with the cause: kek_unavailable when a key-encryption key is lost,
//       restored after any restore from a platform backup, before the application serves (the runbook's restore procedure). Run it on
//       the restored project before hosting points at it. With this cause it also runs in a maintenance window (T-KEYS01-10).
// The configuration is the installation's (installer/config.mjs: the file, else the environment, else the terminal), verified
// against the world before the one database connection. Nothing prints a key, a ciphertext or a configured secret; every line
// passes the same output filter as the other commands. Exit codes: 0 done, 1 refused or failed, 2 usage.
import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

export const KEYS_USAGE = "usage: cli.mjs keys rotate [--config FILE]\n       cli.mjs keys reset --cause kek_unavailable|restored [--config FILE]";
export const RESET_CAUSES = ["kek_unavailable", "restored"];

/** `keys <rotate|reset> ...` → {command, cause?, config?}, or null for a usage error. */
export function parseKeysArgs(argv) {
  const [keys, command, ...rest] = argv;
  if (keys !== "keys" || !["rotate", "reset"].includes(command)) return null;
  const opts = { command };
  for (let i = 0; i < rest.length; i += 2) {
    const key = { "--config": "config", "--cause": "cause" }[rest[i]];
    if (!key || rest[i + 1] === undefined || key in opts) return null;
    opts[key] = rest[i + 1];
  }
  if (command === "reset" ? !RESET_CAUSES.includes(opts.cause) : "cause" in opts) return null;
  return opts;
}

// The same sealing as app/src/domain/keys.ts (tests/keys_crypto.test.ts keeps the two in step): AES-256-GCM, a 96-bit nonce, the
// tag appended, the row's identity as additional data.
export const slotAad = (s) => Buffer.from(`cyberos/provider_keys/v1|${s.keyId}|${s.profileId}|${s.ownerKind}|${s.ownerUser ?? "-"}|${s.kekVersion}`, "utf8");
export function seal(plain, s, kek) {
  const nonce = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", kek, nonce, { authTagLength: 16 });
  c.setAAD(slotAad(s));
  const body = Buffer.concat([c.update(plain, "utf8"), c.final(), c.getAuthTag()]);
  return { ciphertext: body.toString("base64"), nonce: nonce.toString("base64") };
}
export function unseal(sealed, s, kek) {
  try {
    const body = Buffer.from(sealed.ciphertext, "base64"), nonce = Buffer.from(sealed.nonce, "base64");
    if (nonce.length !== 12 || body.length < 17) return null;
    const d = createDecipheriv("aes-256-gcm", kek, nonce, { authTagLength: 16 });
    d.setAAD(slotAad(s));
    d.setAuthTag(body.subarray(body.length - 16));
    return Buffer.concat([d.update(body.subarray(0, body.length - 16)), d.final()]).toString("utf8");
  } catch { return null; }
}

export class KeysError extends Error {}

/** Re-encrypts every row under keks.current inside the caller's transaction; returns {rotated, current}. Throws KeysError naming
 *  the slots that cannot be read (profile, owner kind, saved time), with nothing changed once the caller rolls back. */
export async function rotateAll(client, keks) {
  const rows = (await client.query("select id, kek_version, saved_at from public.provider_keys order by id for update")).rows;
  const unreadable = [];
  let rotated = 0;
  for (const r of rows) {
    if (r.kek_version === keks.current) continue;
    const s = (await client.query("select public.provider_key_secret($1) as s", [r.id])).rows[0]?.s;
    const id = { keyId: s.key_id, profileId: s.profile_id, ownerKind: s.owner_kind, ownerUser: s.owner_user };
    const from = keks.keys.get(s.kek_version);
    const plain = from ? unseal(s, { ...id, kekVersion: s.kek_version }, from) : null;
    if (plain === null) { unreadable.push(`${s.profile_id}/${s.owner_kind} saved ${new Date(r.saved_at).toISOString()} (version ${s.kek_version} ${from ? "does not decrypt it" : "is not configured"})`); continue; }
    const sealed = seal(plain, { ...id, kekVersion: keks.current }, keks.keys.get(keks.current));   // the plain key goes out of scope here
    const ok = (await client.query("select public.rotate_provider_key($1, $2, $3, $4, $5) as ok", [s.key_id, s.kek_version, sealed.ciphertext, sealed.nonce, keks.current])).rows[0]?.ok;
    if (!ok) throw new KeysError(`a key changed during the rotation (${s.profile_id}/${s.owner_kind}); run it again`);
    rotated++;
  }
  if (unreadable.length) throw new KeysError(`${unreadable.length} key(s) cannot be read and nothing was rotated: ${unreadable.join("; ")}; configure their version, or run keys reset --cause kek_unavailable`);
  return { rotated, current: keks.current, total: rows.length };
}

/**
 * Runs a keys command; returns the exit code. `deps` comes from cli.mjs: loadConfig, readConfigFile, secretValues, verifyConfig,
 * configuredKeks, connect, and io (env, fetch, ask, out, err, secrets — the output filter's list).
 */
export async function keysMain(argv, deps) {
  const { io, out, err, secrets } = deps;
  const opts = parseKeysArgs(argv);
  if (!opts) { err(KEYS_USAGE); return 2; }
  try {
    const file = opts.config ? deps.readConfigFile(opts.config) : {};
    secrets.push(...Object.values(file).filter(Boolean));
    const values = await deps.loadConfig({ file, env: io.env, ask: io.ask });
    secrets.splice(0, secrets.length, ...deps.secretValues(values));
    const keks = deps.configuredKeks(values);
    if (opts.command === "rotate" && !keks) throw new KeysError("PROVIDER_KEY_ENCRYPTION_KEY_CURRENT is not set: there is no key to rotate to");
    await deps.verifyConfig(values, { fetch: io.fetch, connect: io.connect });
    out("configuration: every value set and verified");
    const c = await io.connect(values.SDD_DATABASE_URL, { ca: readFileSync(values.SDD_DATABASE_CA_FILE, "utf8") });
    try {
      await c.connect();
      await c.query("begin");
      try {
        if (opts.command === "rotate") {
          const r = await rotateAll(c, keks);
          await c.query("commit");
          out(`keys rotate: ${r.rotated} of ${r.total} key(s) re-encrypted to version ${r.current}; the other versions can now be removed from the hosting store`);
        } else {
          const r = (await c.query("select public.reset_provider_keys($1, $2) as r", [opts.cause, randomUUID()])).rows[0]?.r;
          await c.query("commit");
          out(`keys reset: ${r?.removed ?? 0} key(s) removed, cause ${opts.cause}; every slot reads none until its owner saves a key again`);
        }
      } catch (e) { await c.query("rollback").catch(() => {}); throw e; }
    } finally { await c.end?.().catch(() => {}); }
    return 0;
  } catch (e) {
    if (e instanceof KeysError || e?.name === "ConfigError") { err(`refused: ${e.message}`); return 1; }
    if (e?.code === "42883") { err("refused: the database has no provider keys yet; upgrade it to a release that has them"); return 1; }
    err(`failed: ${typeof e?.code === "string" && /^[A-Z0-9_]{1,40}$/.test(e.code) ? e.code : "the database call did not complete"}`);
    return 1;
  }
}
