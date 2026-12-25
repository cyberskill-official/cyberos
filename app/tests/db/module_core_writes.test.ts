// T-MOD01-03, review round 1 (M2, with H1): the core keeps working while SDD is off (spec §24 REQ-MOD-04, REQ-MOD-09, AC-85;
// ADR-014 points 4 and 6). (a) A walk of the schema: every database function a core route or job calls, found from the route
// files and what they import (not typed in here), writes no SDD record kind, directly, through a function it calls or through a
// trigger of a table it writes, unless it is a declared core writer (which marks its transaction); a call made only while SDD is on
// (`if ... module_state('sdd') = 'on' then ... end if;`) is no write while it is off. The walk is shown not to be blind: without
// that condition it finds set_profile_enabled's write through expire_jobs, the defect of round 1 (H1). (b) Each core write
// transition, called with the arguments its route or job passes, succeeds while SDD is off.
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { AUTH_STAND_IN, asRole, open, openLocal, seed, U, withRollback, type Db } from "../db";
import { MODULES, moduleOf } from "@/domain/modules";

const APP = join(__dirname, "../..");
const SRC = join(APP, "src");
const CORE = MODULES.find((m) => m.id === "core")!;
const DECLARED_WRITERS = new Set((CORE.coreWriters ?? []).filter((w) => w.by === "function").map((w) => w.name));
const SDD_KINDS = new Set(MODULES.find((m) => m.id === "sdd")!.recordKinds);
const REMOTE = !!process.env.STAGING_DATABASE_URL;

let db: Db;
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await db.query<T>(sql, p)).rows;
/** A call in named notation (each overload is told apart by its argument names), its jsonb answer. Under service_role, as the
 *  route's PostgREST request runs it: the login role here owns the tables, which the module guard accepts as an owner session
 *  (ADR-014 point 4), so a call as that role would pass whatever the function writes (review round 8, H1). */
const rpc = async (fn: string, args: Record<string, unknown>) => {
  const k = Object.keys(args);
  return (await asRole(db, "service_role", () => q<{ r: Record<string, unknown> }>(`select ${fn}(${k.map((n, i) => `${n} => $${i + 1}`).join(", ")}) as r`,
    k.map((n) => { const v = args[n]; return v !== null && typeof v === "object" ? JSON.stringify(v) : v; }))))[0].r;
};
const setSdd = (s: "on" | "off") => q(`select set_module_state('sdd', $1, $2, $3)`, [s, U.stephen, randomUUID()]);

// ---------- (a) the functions the core's routes and jobs call, from their source ----------
const walkFiles = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walkFiles(p) : [p]; });
/** The core's route files (operations and jobs), each with its served pattern. */
const CORE_ROUTES = walkFiles(join(SRC, "app")).filter((f) => f.endsWith(`${sep}route.ts`)).map((file) => ({ file, pattern: `/${relative(join(SRC, "app"), file).split(sep).slice(0, -1).join("/")}` }))
  .filter((r) => moduleOf(r.pattern, ["operations", "jobs"])?.id === "core");
const resolveFile = (spec: string, from: string): string | null => {
  const base = spec.startsWith("@/") ? join(SRC, spec.slice(2)) : spec.startsWith(".") ? join(dirname(from), spec) : null;
  if (!base) return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, `${base}.mjs`, join(base, "index.ts")]) if (existsSync(c) && statSync(c).isFile()) return c;
  return null;
};
const code = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
const sources = new Map<string, string>();
const read = (f: string) => { if (!sources.has(f)) sources.set(f, code(readFileSync(f, "utf8"))); return sources.get(f)!; };
/** The names a file imports from the application's own files: local name to [file, exported name]. */
function importsOf(file: string): Map<string, [string, string]> {
  const out = new Map<string, [string, string]>();
  for (const m of read(file).matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+"([^"]+)"/g)) {
    const target = resolveFile(m[2], file); if (!target) continue;
    for (const part of m[1].split(",").map((s) => s.trim()).filter((s) => s && !s.startsWith("type "))) {
      const [name, local] = part.split(/\s+as\s+/); out.set((local ?? name).trim(), [target, name.trim()]);
    }
  }
  return out;
}
/** The top-level declaration of `name` in a file: from its start to the next top-level declaration. */
function blockOf(file: string, name: string): string | null {
  const src = read(file);
  const start = new RegExp(`(?:^|\\n)(?:export\\s+)?(?:default\\s+)?(?:async\\s+)?(?:function\\s*\\*?\\s*${name}\\b|(?:const|let)\\s+${name}\\b)`).exec(src);
  if (!start) return null;
  const rest = src.slice(start.index + 1);
  const end = /\n(?=(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:function|const|let|type|interface|class)\b)/.exec(rest);
  return end ? rest.slice(0, end.index) : rest;
}
/** The database functions a block names as the first or second argument of a call (`db.rpc("x"`, `call(db, "x"`), following the
 *  application's own functions it calls, in its file or imported, to their blocks. */
function functionsCalled(roots: string[], dbFunctions: Set<string>): Set<string> {
  const found = new Set<string>(); const seen = new Set<string>();
  const visit = (file: string, block: string) => {
    for (const m of block.matchAll(/\(\s*(?:[A-Za-z_][\w.]*\s*,\s*)?"([a-z][a-z0-9_]*)"/g)) if (dbFunctions.has(m[1])) found.add(m[1]);
    const imports = importsOf(file);
    for (const id of new Set(block.match(/\b[A-Za-z_]\w*\b/g) ?? [])) {
      const target = imports.get(id);
      const [f, n] = target ?? [file, id];
      const key = `${f}#${n}`; if (seen.has(key)) continue;
      const b = blockOf(f, n); if (!b) continue;
      seen.add(key); visit(f, b);
    }
  };
  for (const r of roots) { seen.add(`${r}#*`); visit(r, read(r)); }
  return found;
}

// ---------- (a) the walk of the schema ----------
type Fn = { name: string; body: string };
const GUARDED = /\bif\s+[^;]*?module_state\('sdd'\)\s*=\s*'on'\s+then[\s\S]*?\bend\s+if\s*;/gi;
const WRITES = [/\binsert\s+into\s+(?:public\.)?"?([a-z_][a-z0-9_]*)/gi, /\bdelete\s+from\s+(?:only\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)/gi,
  /(?<!\bfor\s)(?<!\bno\s+key\s)\bupdate\s+(?:only\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?(?:\s+(?:as\s+)?[a-z_][a-z0-9_]*)?\s+set\b/gi,
  /\btruncate\s+(?:table\s+)?(?:only\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)/gi];
let fns = new Map<string, Fn>(); let triggersOn = new Map<string, string[]>();
/** The tables a body writes. */
const written = (body: string) => new Set(WRITES.flatMap((re) => [...body.matchAll(re)].map((m) => m[1].toLowerCase())));
/** From `root`, every function reached by a call or by a trigger of a table written, stopping at a declared core writer; each
 *  write of an SDD kind with the path that reached it. `guarded` false reads the body whole (the walk's own check). */
function sddWrites(root: string, guarded = true): string[] {
  const out: string[] = []; const seen = new Set<string>(); const todo: Array<[string, string[]]> = [[root, [root]]];
  while (todo.length) {
    const [name, path] = todo.pop()!;
    if (seen.has(name)) continue; seen.add(name);
    if (DECLARED_WRITERS.has(name)) continue;   // it marks its own transaction (ADR-014 point 4)
    const f = fns.get(name); if (!f) continue;
    const body = guarded ? f.body.replace(GUARDED, "") : f.body;
    const tables = written(body);
    for (const t of tables) if (SDD_KINDS.has(t)) out.push(`${path.join(" > ")} writes ${t}`);
    for (const t of tables) for (const trig of triggersOn.get(t) ?? []) todo.push([trig, [...path, `(trigger on ${t}) ${trig}`]]);
    for (const w of new Set(body.match(/\b[a-z_][a-z0-9_]*(?=\s*\()/g) ?? [])) if (w !== name && fns.has(w)) todo.push([w, [...path, w]]);
  }
  return out;
}

beforeAll(async () => {
  db = await open(); await seed(db);
  fns = new Map((await q<{ name: string; body: string }>(`select p.proname as name, string_agg(p.prosrc, E'\\n') as body from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' group by p.proname`)).map((r) => [r.name, { name: r.name, body: r.body.replace(/--.*$/gm, "") }]));
  triggersOn = new Map();
  for (const r of await q<{ t: string; fn: string }>(`select c.relname as t, p.proname as fn from pg_trigger g join pg_class c on c.oid = g.tgrelid
      join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public' join pg_proc p on p.oid = g.tgfoid where not g.tgisinternal`))
    triggersOn.set(r.t, [...(triggersOn.get(r.t) ?? []), r.fn]);
});
afterAll(async () => { await db.close?.(); });

describe("(a) no function a core route or job calls writes an SDD record kind, unless it is a declared core writer", () => {
  const NAMED = ["admit_user", "grant_god", "revoke_god", "set_maintenance", "add_catalog_profile", "set_profile_enabled", "save_provider_key",
    "remove_provider_key", "set_member_keys", "cancel_owner_recovery", "first_owner", "recover_owner", "shell_handover_issue",
    "shell_handover_take", "record_export_run", "record_object_mirror", "record_mirror_parity", "end_admission", "hand_over_org_admin", "turn_notices_off"];
  it("the core's routes and jobs are found, and the functions they call include every core write the review named", () => {
    expect(CORE_ROUTES.map((r) => r.pattern)).toEqual(expect.arrayContaining(["/api/v1/admin/profiles/[profileId]/enablement", "/api/v1/cron/export",
      "/api/v1/cron/mirror", "/auth/callback", "/auth/shell/exchange"]));
    const called = functionsCalled(CORE_ROUTES.map((r) => r.file), new Set(fns.keys()));
    expect([...called].sort()).toEqual(expect.arrayContaining(NAMED));
  });
  it("each of them, through every function and trigger it reaches, writes no SDD kind, or is a declared core writer", () => {
    const called = [...functionsCalled(CORE_ROUTES.map((r) => r.file), new Set(fns.keys()))].sort();
    expect(called.flatMap((f) => sddWrites(f))).toEqual([]);
  });
  it("the walk is not blind: without the SDD-on condition it finds set_profile_enabled's write through expire_jobs (round 1, H1)", () => {
    // under the switch's shared lock (review round 2, H1)
    expect(fns.get("set_profile_enabled")!.body).toMatch(/if not p_enabled then\s+perform pg_advisory_xact_lock_shared\(hashtextextended\('module:switch', 0\)\);\s+if module_state\('sdd'\) = 'on' then perform expire_jobs\(\); end if;\s+end if;/);
    expect(sddWrites("set_profile_enabled", false)).toEqual(expect.arrayContaining([expect.stringMatching(/^set_profile_enabled > expire_jobs writes inference_jobs$/)]));
    expect(sddWrites("end_admission", false)).toEqual([]);   // a declared core writer is not walked
    expect(sddWrites("create_package").length).toBeGreaterThan(0);   // an SDD transition is found writing SDD's kinds
  });
});

// ---------- (b) each core write transition with SDD off ----------
const person = async (email: string, admitted = false) => {
  const id = randomUUID();
  await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, $2, $3, $4)`, [id, email, admitted ? new Date().toISOString() : null, admitted ? U.stephen : null]);
  return id;
};
const cloudProfile = async () => (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256)
  values ($1, 'cloud:anthropic', 'cloud', 'm-1', repeat('a', 64)) returning id`, [`core-off-${randomUUID()}`]))[0].id;
const sha = async (fn: string) => (await q<{ s: string }>(`select encode(sha256(convert_to(${fn}(), 'UTF8')), 'hex') as s`))[0].s;
/** Runs `fn` in a transaction rolled back afterwards, with SDD switched off first inside it. */
const whileOff = (fn: () => Promise<void>) => withRollback(db, async () => {
  await setSdd("off");
  expect(await q(`select module_state('sdd') as s`)).toEqual([{ s: "off" }]);
  await fn();
});

describe("(b) the core's write transitions, with the arguments their routes pass, succeed while SDD is off", () => {
  it("admission (admit_user) and GOD (grant_god, revoke_god)", async () => {
    await whileOff(async () => {
      const p = await person(`admit.${randomUUID()}@example.test`);
      expect(await rpc("admit_user", { p_user: p, p_email: `admit.${p}@example.test`, p_actor: U.stephen, p_request_id: randomUUID() })).toMatchObject({ status: "admitted", user_id: p });
      expect(await rpc("grant_god", { p_user: p, p_actor: U.stephen, p_request_id: randomUUID() })).toMatchObject({ status: "granted" });
      expect(await rpc("revoke_god", { p_user: p, p_actor: U.stephen, p_request_id: randomUUID() })).toMatchObject({ status: "revoked" });
    });
  });
  it("maintenance on and off (set_maintenance)", async () => {
    await whileOff(async () => {
      expect(await rpc("set_maintenance", { p_active: true, p_reason: "restoring the backup", p_actor: U.stephen, p_request_id: randomUUID() })).toMatchObject({ active: true });
      expect(await rpc("set_maintenance", { p_active: false, p_reason: null, p_actor: U.stephen, p_request_id: randomUUID() })).toMatchObject({ active: false });
    });
  });
  it("the AI tab: add a catalog profile, enable, disable and enable it (add_catalog_profile, set_profile_enabled)", async () => {
    await whileOff(async () => {
      const added = await rpc("add_catalog_profile", { p_name: `local-${randomUUID()}`, p_runtime: "ollama", p_route_class: "local", p_model_id: "synthetic-model:1b",
        p_model_digest: "sha256:" + "b".repeat(64), p_tier: "T1", p_evaluation_ref: "sdd/records/evidence/eval/report.md", p_evaluation_sha256: "a".repeat(64),
        p_evaluated_at: "2026-11-03T00:00:00Z", p_actor: U.stephen, p_request_id: randomUUID() });
      const p = added.profile_id as string; expect(p).toBeTruthy();
      const c = await sha("profile_conditions");
      for (const [enabled, status] of [[true, "enabled"], [false, "disabled"], [true, "enabled"]] as const)
        expect(await rpc("set_profile_enabled", { p_profile: p, p_enabled: enabled, p_conditions_sha256: enabled ? c : null, p_actor: U.stephen, p_request_id: randomUUID() }))
          .toMatchObject({ status, enabled });
    });
  });
  it("the AI tab's keys: save the organization's key, allow and withdraw member keys, remove the key", async () => {
    await whileOff(async () => {
      const p = await cloudProfile();
      expect(await rpc("save_provider_key", { p_key_id: randomUUID(), p_profile: p, p_owner_kind: "organization", p_ciphertext: Buffer.from("ciphertext of a synthetic key").toString("base64"),
        p_nonce: Buffer.from("twelve bytes").toString("base64"),
        p_kek_version: 1, p_actor: U.stephen, p_request_id: randomUUID() })).toMatchObject({ status: "saved" });
      const st = await sha("member_keys_statement");
      expect(await rpc("set_member_keys", { p_profile: p, p_allowed: true, p_statement_sha256: st, p_actor: U.stephen, p_request_id: randomUUID() })).toMatchObject({ allowed: true });
      expect(await rpc("set_member_keys", { p_profile: p, p_allowed: false, p_statement_sha256: null, p_actor: U.stephen, p_request_id: randomUUID() })).toMatchObject({ allowed: false });
      expect(await rpc("remove_provider_key", { p_profile: p, p_owner_kind: "organization", p_owner_user: null, p_cause: "removed_by_owner", p_actor: U.stephen,
        p_request_id: randomUUID() })).toMatchObject({ status: "removed" });
    });
  });
  // the operator's start checks the named identity in auth.users: PGlite's stand-in (as tests/first_owner.test.ts)
  it.skipIf(REMOTE)("owner recovery started by the operator and cancelled by S (start_owner_recovery, cancel_owner_recovery)", async () => {
    await whileOff(async () => {
      await db.exec(AUTH_STAND_IN);
      const started = await rpc("start_owner_recovery", { p_email: `new.owner.${randomUUID()}@example.test`, p_operator: "Operator", p_reason: "The owner left", p_request_id: randomUUID() });
      expect(started).toMatchObject({ status: "started" });
      expect(await rpc("cancel_owner_recovery", { p_actor: U.stephen, p_decision_id: started.decision_id, p_request_id: randomUUID() })).toMatchObject({ status: "cancelled" });
    });
  });
  // the identity checks read auth.users and auth.identities: PGlite's stand-in (as tests/first_owner.test.ts)
  it.skipIf(REMOTE)("an owner recovery taken at the new owner's sign-in (recover_owner)", async () => {
    await whileOff(async () => {
      await db.exec(AUTH_STAND_IN);
      const email = `recovered.owner.${randomUUID()}@example.test`; const p = await person(email);
      await q(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [p, email]);
      await q(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${p}`, p, JSON.stringify({ email, email_verified: true })]);
      expect(await rpc("start_owner_recovery", { p_email: email, p_operator: "Operator", p_reason: "The owner left", p_request_id: randomUUID() })).toMatchObject({ status: "started" });
      expect(await rpc("recover_owner", { p_actor: p, p_request_id: randomUUID() })).toMatchObject({ status: "moved" });
    });
  });
  it("the shell's sign-in handover (shell_handover_issue, shell_handover_take)", async () => {
    await whileOff(async () => {
      const challenge = "c".repeat(43); const codeHash = createHash("sha256").update(randomUUID()).digest("hex");
      expect(await rpc("shell_handover_issue", { p_user: U.stephen, p_challenge: challenge, p_code_hash: codeHash })).toMatchObject({ status: "issued" });
      expect(await rpc("shell_handover_take", { p_code_hash: codeHash, p_challenge: challenge })).toMatchObject({ status: "taken", user_id: U.stephen });
    });
  });
  it("the backup's records (record_export_run) and the mirror's (record_object_mirror, record_mirror_parity)", async () => {
    await whileOff(async () => {
      const at = new Date().toISOString();
      expect(await rpc("record_export_run", { p_run: { export_id: "20261203T000000000Z", manifest_sha256: "c".repeat(64), snapshot_at: at, finished_at: at, tables: 65, rows: 1, bytes: 1 } }))
        .toMatchObject({ recorded: true });
      const s = createHash("sha256").update(randomUUID()).digest("hex");
      await q(`insert into objects (sha256, size_bytes, mime, storage_path, created_by) values ($1, 1, 'text/plain', $2, $3)`, [s, `objects/${s}`, U.stephen]);
      expect(await rpc("record_object_mirror", { p_sha: s, p_status: "mirrored", p_detail: "copied" })).toMatchObject({ sha256: s, mirror_status: "mirrored", changed: true });
      expect(await rpc("record_mirror_parity", { p_report: { schema: "mirror-parity/1", parity: true, unresolved: 0, hash_cursor: null, started_at: at, finished_at: at } }))
        .toBeDefined();
      expect(await q(`select count(*)::int as n from mirror_parity_runs`)).toEqual([{ n: 1 }]);
    });
  });
  it("a person's own settings: their key's removal and their email notices off (remove_provider_key, turn_notices_off; AC-100)", async () => {
    await whileOff(async () => {
      expect(await rpc("remove_provider_key", { p_profile: await cloudProfile(), p_owner_kind: "member", p_owner_user: U.demo, p_cause: "removed_by_owner", p_actor: U.demo,
        p_request_id: randomUUID() })).toMatchObject({ status: "none" });
      expect(await rpc("turn_notices_off", { p_actor: U.demo, p_request_id: randomUUID() })).toEqual({ status: "set", email_on: false });
      expect(await q(`select email_on from person_notice_settings where user_id = $1`, [U.demo])).toEqual([{ email_on: false }]);
    });
  });
  it("the declared core writers are run while off: end_admission and hand_over_org_admin in tests/db/module_record_guard.test.ts, the retirement's trigger in tests/agent_membership.test.ts, the revocation and the retirement in tests/api, turn_notices_off here", () => {
    expect([...DECLARED_WRITERS].sort()).toEqual(["end_admission", "end_admission_rights", "end_identity_rights", "hand_over_org_admin", "retire_service_identity", "revoke_god", "service_identity_retired_memberships", "turn_notices_off"]);
    // T-GOD03-11: each case of the waiting AI requests runs with SDD on and with SDD off
    for (const [file, fn] of [["god_grants", "revokeWhile"], ["service_identities", "retire"]] as const)
      expect(readFileSync(join(__dirname, `../api/${file}.test.ts`), "utf8"), file).toMatch(new RegExp(`for \\(const sdd of \\["on", "off"\\] as const\\)[\\s\\S]*${fn}`));
    // the two functions that end the rights (0245) run while off for each act that ends an admission or an identity
    expect(readFileSync(join(__dirname, "god_end.test.ts"), "utf8").match(/if \(sdd === "off"\) await setSdd\("off"\);/g)).toHaveLength(2);
    // the retirement's trigger (0165) is run while off in tests/agent_membership.test.ts
    expect(readFileSync(join(__dirname, "../agent_membership.test.ts"), "utf8")).toMatch(/set_module_state\('sdd', 'off'[\s\S]*retire_service_identity/);
    expect(readFileSync(join(__dirname, "module_record_guard.test.ts"), "utf8")).toMatch(/end_admission\(\$1, 'left the organization'[\s\S]*hand_over_org_admin\(\$1, \$2, \$3\)/);
  });
});

// first_owner applies only where no S has ever existed, so its own database (PGlite: the auth stand-in and a direct switch row,
// since only S can switch and there is none yet)
describe.skipIf(REMOTE)("(b) the first owner is admitted while SDD is off (first_owner)", () => {
  it("a never-owned installation with SDD off admits its configured first owner", async () => {
    const fresh = await openLocal();
    try {
      await fresh.exec(AUTH_STAND_IN);
      const id = randomUUID(); const email = "first.owner.synthetic@example.test";
      await fresh.query(`insert into auth.users (id, email, email_confirmed_at) values ($1, $2, now())`, [id, email]);
      await fresh.query(`insert into auth.identities (provider_id, user_id, identity_data, provider) values ($1, $2, $3, 'google')`, [`g-${id}`, id, JSON.stringify({ email, email_verified: true })]);
      await fresh.query(`insert into users (id, email) values ($1, $2)`, [id, email]);
      await fresh.query(`select set_first_owner_email($1)`, [email]);
      await fresh.query(`insert into module_switches (module, state, set_by, request_id) values ('sdd', 'off', $1, $2)`, [id, randomUUID()]);
      expect((await fresh.query<{ s: string }>(`select module_state('sdd') as s`)).rows).toEqual([{ s: "off" }]);
      expect((await fresh.query<{ r: Record<string, unknown> }>(`select first_owner($1, $2) as r`, [id, randomUUID()])).rows[0].r).toMatchObject({ status: "admitted", user_id: id });
    } finally { await fresh.close(); }
  });
});
