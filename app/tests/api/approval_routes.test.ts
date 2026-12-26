// T-CH01-07 deciding evidence, plan section 6 row CH-01 (revision v0.46 item C, DEC-592; spec REQ-CH-06, REQ-KEY-02, REQ-KEY-03; ADR-017
// point 4; DEC-248 clauses 1 to 4). Each act of S that changes who has access, a secret, where data is sent, or whether the installation
// runs is done only in S's signed-in browser session. This file proves it on the real routes and functions:
// - the inventory: each writing function that asks who S is has a decision in channels.ts, so a new act of S cannot pass unseen;
// - S's own paired credential is refused on the route and in the function, and nothing changes;
// - the other role of each shared function still passes with a credential: a member's own key, and the approver's new member;
// - a GOD act for such an act names channel:approval_needs_session, and each other rule that refuses its holder.
// Security-sensitive (key handling and access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { boot, as, ctx, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { APPROVAL_FUNCTIONS, FINAL_EXPORT_FUNCTIONS, OWNER_ACTS_OUTSIDE_RULE, SESSION_SEND_FUNCTIONS, SHARED_OWNER_FUNCTIONS } from "@/domain/channels";
import { credentialDigest, newCredential } from "@/domain/identities";
import { isApprovalRoute, MODULES } from "@/domain/modules";
import { newPairedCredential, newPairingCode, secretDigest } from "@/domain/pairing";
vi.mock("@/db/server", () => serverMock());
import { POST as maintenance } from "@/app/api/v1/admin/maintenance/route";
import { POST as addProfile } from "@/app/api/v1/admin/profiles/route";
import { POST as enablement } from "@/app/api/v1/admin/profiles/[profileId]/enablement/route";
import { POST as memberKeys } from "@/app/api/v1/admin/profiles/[profileId]/member-keys/route";
import { DELETE as removeMemberKey } from "@/app/api/v1/admin/profiles/[profileId]/member-keys/[userId]/route";
import { DELETE as removeOrgKey, POST as saveOrgKey } from "@/app/api/v1/admin/profiles/[profileId]/organization-key/route";
import { POST as recoveryImport } from "@/app/api/v1/admin/recovery-imports/route";
import { DELETE as ownerRemove } from "@/app/api/v1/admin/projects/[projectId]/members/[userId]/route";
import { POST as release } from "@/app/api/v1/projects/[projectId]/releases/route";
import { POST as addMember } from "@/app/api/v1/projects/[projectId]/members/route";
import { DELETE as removeOwnKey, POST as saveOwnKey } from "@/app/api/v1/keys/route";
import { DELETE as removeAccountKey } from "@/app/api/v1/account/keys/route";

const APP = join(__dirname, "../..");
const NEEDS_SESSION = "channel:approval_needs_session";
const KEY = "sk-test-" + "x".repeat(40);
const KEK = { PROVIDER_KEY_ENCRYPTION_KEY_V1: Buffer.alloc(32, 3).toString("base64"), PROVIDER_KEY_ENCRYPTION_KEY_CURRENT: "1" };
const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const fn = async <T = Record<string, unknown>>(name: string, args: unknown[]) => (await q<{ r: T }>(`select ${name}(${args.map((_, i) => `$${i + 1}`).join(", ")}) as r`, args))[0].r;

/** A paired credential of the person, made as the routes make one: the approval in the session, then the redemption. */
async function pair(person: string): Promise<string> {
  const code = newPairingCode(), verifier = randomBytes(32).toString("base64url"), credential = newPairedCredential();
  await fn("approve_pairing", [secretDigest(code), "cyberos cli", `laptop-${randomUUID().slice(0, 8)}`, "cli",
    createHash("sha256").update(verifier, "utf8").digest("base64url"), "http://127.0.0.1:5000/callback", person, randomUUID(), "session"]);
  const r = await fn<{ status: string }>("redeem_pairing_code", [secretDigest(code), verifier, "cyberos cli", "http://127.0.0.1:5000/callback", secretDigest(credential)]);
  expect(r.status).toBe("paired");
  return credential;
}
type Handler = (r: Request, c: { params: Promise<never> }) => Promise<Response>;
/** One request as an outside program sends it: the credential, and no browser session. */
async function by(credential: string, h: unknown, method: string, path: string, body: unknown, params: Record<string, string> = {}) {
  as(null);
  return res((h as Handler)(new Request(`http://test.local${path}`, { method, body: JSON.stringify(body),
    headers: { "content-type": "application/json", authorization: `Bearer ${credential}` } }), ctx(params) as { params: Promise<never> }));
}
async function inSession(person: string, h: unknown, method: string, path: string, body: unknown, params: Record<string, string> = {}) {
  as(person);
  return res((h as Handler)(new Request(`http://test.local${path}`, { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } }),
    ctx(params) as { params: Promise<never> }));
}
const cloud = async () => (await q<{ id: string }>(`insert into profiles (name, runtime, route_class, model_id, evaluation_sha256, enabled)
  values ($1, 'cloud:anthropic', 'cloud', 'm', repeat('a', 64), true) returning id`, [`c-${randomUUID()}`]))[0].id;
const statementSha = async (text: string) => (await q<{ s: string }>(`select encode(sha256(convert_to(${text}(), 'UTF8')), 'hex') as s`))[0].s;
const allowMemberKeys = async (profile: string) => fn("set_member_keys", [profile, true, await statementSha("member_keys_statement"), U.stephen, randomUUID(), "session"]);
const agentAccount = async () => {
  const credential = newCredential();
  const r = await fn<{ identity_id: string }>("register_service_identity", [`agent-${randomUUID().slice(0, 8)}`, U.stephen, false, "agent",
    new Date(Date.now() + 864e5).toISOString(), credentialDigest(credential), U.stephen, randomUUID(), "session"]);
  return { id: r.identity_id, credential };
};
const person = async () => { const id = randomUUID(); await q(`insert into users (id, email, admitted_at) values ($1, $2, now())`, [id, `p.${id.slice(0, 8)}@example.test`]); return id; };
const members = async (project: string) => (await q<{ u: string }>(`select user_id as u from memberships where project_id = $1 and effective_to is null order by 1`, [project])).map((r) => r.u);
/** What the acts of this file write: the rows that a refused act leaves as they are. */
const written = async () => (await q(`select (select count(*)::int from request_log) as requests, (select count(*)::int from maintenance_windows) as windows,
  (select count(*)::int from profiles) as profiles, (select count(*)::int from profiles where enabled) as enabled, (select count(*)::int from installation_decisions) as decisions,
  (select count(*)::int from provider_keys) as keys, (select count(*)::int from provider_key_events) as key_events, (select count(*)::int from recovery_imports) as imports,
  (select count(*)::int from memberships where effective_to is null) as members, (select count(*)::int from releases) as releases`))[0];

/** S's project with another approver, so that the act of S and the act of the approver are two people's. */
let project: string; let ofS: string;
beforeAll(async () => {
  await boot(); Object.assign(process.env, KEK);
  project = (await fn<{ project_id: string }>("create_project", ["Rule project", U.demo, U.stephen, randomUUID(), "session"])).project_id;
  ofS = await pair(U.stephen);
});
afterAll(() => { for (const k of Object.keys(KEK)) delete process.env[k]; });

describe("the inventory: each writing function of S has a decision (REQ-CH-06; DEC-248 clause 1)", () => {
  const snapshot = readFileSync(join(APP, "supabase/schema.snapshot.sql"), "utf8");
  const bodies = new Map<string, string>();
  for (const t of snapshot.split(/^(?=CREATE OR REPLACE FUNCTION public\.)/m)) {
    const name = /^CREATE OR REPLACE FUNCTION public\.([a-z_0-9]+)\(/.exec(t)?.[1];
    if (name) bodies.set(name, (bodies.get(name) ?? "") + (t.split("$function$")[1] ?? "").replace(/--.*$/gm, ""));
  }
  const granted = new Set([...snapshot.matchAll(/^GRANT EXECUTE ON FUNCTION public\.([a-z_0-9]+)\(.*TO service_role/gm)].map((m) => m[1]));
  const writes = /insert\s+into|update\s+(only\s+)?[a-z_."]+(\s+(as\s+)?[a-z_]+)?\s+set\b|delete\s+from|merge\s+into|\bexecute\b|log_and_return\s*\(/i;
  const asksOwner = /\bis_org_admin\s*\(|\borg_admins\b/;
  /** The parts of a GOD act that name the owner's row to protect it. They do not ask whether the caller is S. */
  const GOD_ACT_PARTS = new Set(["god_act_subject_lock", "god_holding_ref", "god_is_owner_row", "god_kind_names", "god_owner_record_kinds", "god_owner_holds", "is_current_god", "may_direct"]);
  /** Whether the function, or a function that it calls, asks who S is. */
  const reachesOwner = (name: string, seen = new Set<string>()): boolean => {
    if (seen.has(name) || GOD_ACT_PARTS.has(name)) return false;
    seen.add(name);
    const body = bodies.get(name) ?? "";
    return asksOwner.test(body) || [...body.matchAll(/\b([a-z_0-9]+)\s*\(/g)].some((m) => m[1] !== "is_org_admin" && bodies.has(m[1]) && reachesOwner(m[1], seen));
  };
  const ofOwner = [...bodies].filter(([name, body]) => granted.has(name) && writes.test(body) && reachesOwner(name)).map(([name]) => name).sort();
  const decided: string[] = [...APPROVAL_FUNCTIONS, ...SESSION_SEND_FUNCTIONS, ...Object.keys(SHARED_OWNER_FUNCTIONS), ...FINAL_EXPORT_FUNCTIONS, ...Object.keys(OWNER_ACTS_OUTSIDE_RULE)];

  it("each one is session-only, shared, decided for each call (the export after the end), or named as outside the rule with its reason", () => {
    expect(ofOwner.length).toBeGreaterThan(40);   // the reader finds them
    expect(ofOwner.filter((f) => !decided.includes(f)), "decide in channels.ts: an approval function, a shared function, a final export function, or outside the rule").toEqual([]);
  });
  it("no function is in two of the lists, and each name outside the rule is a writing function of S now", () => {
    expect(new Set(decided).size).toBe(decided.length);
    expect(Object.keys(OWNER_ACTS_OUTSIDE_RULE).filter((f) => !ofOwner.includes(f))).toEqual([]);
    for (const [f, reason] of Object.entries(OWNER_ACTS_OUTSIDE_RULE)) expect(reason, f).toMatch(/^[A-Z].*\.$/);
  });
  it("the acts that the rule adds are the ones of REQ-CH-06", () => {
    const list: readonly string[] = APPROVAL_FUNCTIONS;
    for (const f of ["set_maintenance", "set_member_keys", "add_catalog_profile", "set_profile_enabled", "import_project_archive", "remove_member_by_owner", "record_release"])
      expect(list, f).toContain(f);
    expect(Object.keys(SHARED_OWNER_FUNCTIONS).sort()).toEqual(["add_member", "remove_member", "remove_provider_key", "revoke_attestation", "save_provider_key"]);
  });
  it("no tool and no CLI command does one of these acts (REQ-CH-02, REQ-CH-06)", () => {
    for (const t of MODULES.flatMap((m) => m.tools ?? [])) expect(isApprovalRoute(t.method, t.route), t.name).toBe(false);
    const cli = readdirSync(join(APP, "cli")).filter((f) => f.endsWith(".mjs"));
    expect(cli.length).toBeGreaterThan(0);
    for (const f of cli) expect(readFileSync(join(APP, "cli", f), "utf8"), f).not.toMatch(/\/api\/v1\/admin\/|\/releases\b|\/members\b/);
  });
});

describe("S's own credential does none of these acts (REQ-CH-06, DEC-592)", () => {
  /** Each act with its route, its function and valid inputs, so that only the channel can refuse it. */
  type Act = { h: unknown; m: string; path: string; params?: Record<string, string>; body: Record<string, unknown>; fn: string; args: unknown[] };
  const acts = async (): Promise<Act[]> => {
    const profile = await cloud(), leaving = await person();
    await fn("add_member", [project, leaving, U.demo, randomUUID(), "session"]);
    const p = `/api/v1/admin/profiles/${profile}`, r = () => randomUUID();
    const conditions = await statementSha("profile_conditions"), statement = await statementSha("member_keys_statement");
    return [
      { h: maintenance, m: "POST", path: "/api/v1/admin/maintenance", body: { active: true, reason: "drill" }, fn: "set_maintenance", args: [true, "drill", U.stephen, r()] },
      { h: maintenance, m: "POST", path: "/api/v1/admin/maintenance", body: { active: false }, fn: "set_maintenance", args: [false, null, U.stephen, r()] },
      { h: addProfile, m: "POST", path: "/api/v1/admin/profiles", body: { name: "New", runtime: "ollama", routeClass: "local", modelId: "x-1", evaluationRef: "docs/eval.md", evaluationSha256: "a".repeat(64), evaluatedAt: "2026-12-01T00:00:00Z" },
        fn: "add_catalog_profile", args: ["New", "ollama", "local", "x-1", null, null, "docs/eval.md", "a".repeat(64), "2026-12-01T00:00:00Z", U.stephen, r()] },
      { h: enablement, m: "POST", path: `${p}/enablement`, params: { profileId: profile }, body: { enabled: false, conditionsSha256: conditions }, fn: "set_profile_enabled", args: [profile, false, conditions, U.stephen, r()] },
      { h: memberKeys, m: "POST", path: `${p}/member-keys`, params: { profileId: profile }, body: { allowed: true, statementSha256: statement }, fn: "set_member_keys", args: [profile, true, statement, U.stephen, r()] },
      { h: saveOrgKey, m: "POST", path: `${p}/organization-key`, params: { profileId: profile }, body: { key: KEY }, fn: "save_provider_key", args: [r(), profile, "organization", "Y2lwaGVy", "bm9uY2U=", 1, U.stephen, r()] },
      { h: removeOrgKey, m: "DELETE", path: `${p}/organization-key`, params: { profileId: profile }, body: {}, fn: "remove_provider_key", args: [profile, "organization", null, "removed_by_owner", U.stephen, r()] },
      { h: removeMemberKey, m: "DELETE", path: `${p}/member-keys/${U.demo}`, params: { profileId: profile, userId: U.demo }, body: {}, fn: "remove_provider_key", args: [profile, "member", U.demo, "removed_by_s", U.stephen, r()] },
      { h: recoveryImport, m: "POST", path: "/api/v1/admin/recovery-imports", body: { projectId: project, archive: "UEsDBA==" }, fn: "import_project_archive", args: [project, "{}", "{}", null, U.stephen, r()] },
      { h: ownerRemove, m: "DELETE", path: `/api/v1/admin/projects/${project}/members/${leaving}`, params: { projectId: project, userId: leaving }, body: {}, fn: "remove_member_by_owner", args: [project, leaving, U.stephen, r()] },
      { h: release, m: "POST", path: `/api/v1/projects/${project}/releases`, params: { projectId: project }, body: { versionLabel: "v1", deployedRef: "abc", schemaVersion: "0253", configSha256: "a".repeat(64), submissionIds: [] },
        fn: "record_release", args: [project, "v1", "abc", "0253", "a".repeat(64), "[]", null, U.stephen, r()] },
      { h: addMember, m: "POST", path: `/api/v1/projects/${project}/members`, params: { projectId: project }, body: { userId: (await agentAccount()).id }, fn: "add_member", args: [project, (await agentAccount()).id, U.stephen, r()] },
    ];
  };
  it("the route and the function refuse it with approval_needs_session, and nothing changes", async () => {
    const list = await acts();
    expect(new Set(list.map((a) => a.fn)).size).toBe(10);
    const before = await written();
    for (const a of list) {
      const r = await by(ofS, a.h, a.m, a.path, { ...a.body, requestId: randomUUID() }, a.params);
      expect([r.status, r.body.reason, typeof r.body.clears], `${a.m} ${a.path}`).toEqual([403, NEEDS_SESSION, "string"]);
      for (const channel of ["paired", "agent", null]) await expect(fn(a.fn, [...a.args, channel]), `${a.fn} ${channel}`).rejects.toThrow(`ERR_FORBIDDEN: [${NEEDS_SESSION}]`);
    }
    expect(await written()).toEqual(before);
  });
  it("in the browser S still does them: the window opens and closes, the member and the key go, the agent account comes in", async () => {
    const list = await acts();
    const run = (i: (a: Act) => boolean) => { const a = list.find(i)!; return inSession(U.stephen, a.h, a.m, a.path, { ...a.body, requestId: randomUUID() }, a.params); };
    expect((await run((a) => a.fn === "set_maintenance" && a.args[0] === true)).body.status).toBe("set");
    expect((await run((a) => a.fn === "set_maintenance" && a.args[0] === false)).body.status).toBe("cleared");
    expect((await run((a) => a.fn === "set_profile_enabled")).body.status).toBe("disabled");
    expect((await run((a) => a.fn === "set_member_keys")).body.status).toBe("allowed");
    expect((await run((a) => a.fn === "save_provider_key")).body.status).toBe("saved");
    expect((await run((a) => a.path.endsWith("/organization-key") && a.m === "DELETE")).body.status).toBe("removed");
    expect((await run((a) => a.path.includes("/member-keys/"))).body.status).toBe("none");
    expect((await run((a) => a.fn === "remove_member_by_owner")).body.status).toBe("removed");
    expect((await run((a) => a.fn === "add_member")).body.status).toBe("added");
  });
  it("a credential does not get the first answer of an act that S did in the browser", async () => {
    const account = (await agentAccount()).id, requestId = randomUUID(), path = `/api/v1/projects/${project}/members`;
    expect((await inSession(U.stephen, addMember, "POST", path, { userId: account, requestId }, { projectId: project })).body.status).toBe("added");
    const again = await by(ofS, addMember, "POST", path, { userId: account, requestId }, { projectId: project });
    expect([again.status, again.body.reason]).toEqual([403, NEEDS_SESSION]);
  });
});

describe("the other role of a shared function keeps the present way (REQ-CH-06, REQ-KEY-03)", () => {
  it("save_provider_key and remove_provider_key: a member's credential saves, replaces and removes the member's own key, also S's own", async () => {
    const profile = await cloud(); await allowMemberKeys(profile);
    for (const [who, credential] of [[U.demo, await pair(U.demo)], [U.stephen, ofS]] as const) {
      const save = () => by(credential, saveOwnKey, "POST", "/api/v1/keys", { profileId: profile, key: KEY, requestId: randomUUID() });
      expect((await save()).body.status, who).toBe("saved");
      expect((await save()).body.status, who).toBe("replaced");
      expect(await q(`select owner_kind, owner_user from provider_keys where profile_id = $1`, [profile])).toEqual([{ owner_kind: "member", owner_user: who }]);
      expect((await by(credential, removeOwnKey, "DELETE", "/api/v1/keys", { profileId: profile, requestId: randomUUID() })).body.status, who).toBe("removed");
      await save();
      expect((await by(credential, removeAccountKey, "DELETE", "/api/v1/account/keys", { profileId: profile, requestId: randomUUID() })).body.status, who).toBe("removed");
    }
  });
  it("a member's credential does not reach the organization's key or another member's key", async () => {
    const profile = await cloud(), credential = await pair(U.demo);
    const r = await by(credential, saveOrgKey, "POST", `/api/v1/admin/profiles/${profile}/organization-key`, { key: KEY, requestId: randomUUID() }, { profileId: profile });
    expect([r.status, r.body.reason]).toEqual([403, NEEDS_SESSION]);
    await expect(fn("save_provider_key", [randomUUID(), profile, "organization", "Y2lwaGVy", "bm9uY2U=", 1, U.demo, randomUUID(), "paired"])).rejects.toThrow(`[${NEEDS_SESSION}]`);
    expect(await fn("remove_provider_key", [profile, "member", U.stephen, "removed_by_owner", U.demo, randomUUID(), "paired"])).toEqual({ status: "refused", reason: "core:not_key_owner" });
  });
  it("a removal with no kind or no cause counts as the act of S, so S's credential does not reach the key", async () => {
    const profile = await cloud(), credential = await pair(U.demo); await allowMemberKeys(profile);
    expect((await by(credential, saveOwnKey, "POST", "/api/v1/keys", { profileId: profile, key: KEY, requestId: randomUUID() })).body.status).toBe("saved");
    for (const [kind, owner, cause] of [["member", U.demo, null], [null, U.demo, "removed_by_owner"], [null, null, null]])
      await expect(fn("remove_provider_key", [profile, kind, owner, cause, U.stephen, randomUUID(), "paired"]), `${kind} ${cause}`).rejects.toThrow(`[${NEEDS_SESSION}]`);
    expect(await q(`select owner_user from provider_keys where profile_id = $1`, [profile])).toEqual([{ owner_user: U.demo }]);
  });
  it("add_member: the approver's credential adds a person and an agent account", async () => {
    const credential = await pair(U.demo), somebody = await person(), account = (await agentAccount()).id;
    for (const userId of [somebody, account]) {
      const r = await by(credential, addMember, "POST", `/api/v1/projects/${project}/members`, { userId, requestId: randomUUID() }, { projectId: project });
      expect([r.status, r.body.status]).toEqual([201, "added"]);
    }
    expect(await members(project)).toEqual(expect.arrayContaining([somebody, account]));
  });
  it("add_member: when S is the approver too, S's credential adds a person as the approver does, and no agent account", async () => {
    const own = (await fn<{ project_id: string }>("create_project", ["S's project", U.stephen, U.stephen, randomUUID(), "session"])).project_id;
    const somebody = await person(), account = (await agentAccount()).id;
    const add = (userId: string) => by(ofS, addMember, "POST", `/api/v1/projects/${own}/members`, { userId, requestId: randomUUID() }, { projectId: own });
    expect((await add(somebody)).body.status).toBe("added");
    const refused = await add(account);
    expect([refused.status, refused.body.reason]).toEqual([403, NEEDS_SESSION]);
    expect(await members(own)).toEqual([U.stephen, somebody].sort());
  });
});

describe("a GOD act for an act of the rule names the session-only rule (REQ-CH-06, REQ-KEY-02)", () => {
  let agent: string;
  const propose = async (operation: string, codes: string[], kind: string, id: string, args: Record<string, unknown>) => {
    const digest = (await fn<{ subject_sha256: string }>("god_subject_digest", [kind, id, agent, operation, JSON.stringify(args), "agent"])).subject_sha256;
    return fn<{ state: string; result?: { status: string } }>("propose_god_act", [operation, JSON.stringify(codes), kind, id, digest, JSON.stringify(args), null, null, agent, randomUUID(), "agent"]);
  };
  beforeAll(async () => {
    agent = (await fn<{ identity_id: string }>("register_service_identity", ["Rule holder", U.stephen, true, "job", new Date(Date.now() + 864e5).toISOString(),
      credentialDigest(newCredential()), U.stephen, randomUUID(), "session"])).identity_id;
    await fn("grant_god", [agent, "Standing statement of the rule holder.", U.stephen, randomUUID(), "session"]);
  });
  it("set_member_keys and set_profile_enabled: refused without the code, refused with it alone, and applied with core:not_owner beside it", async () => {
    const profile = await cloud(), statement = await statementSha("member_keys_statement");
    for (const [operation, args, done] of [["set_member_keys", { p_allowed: true, p_statement_sha256: statement }, "allowed"],
      ["set_profile_enabled", { p_enabled: false, p_conditions_sha256: null }, "disabled"]] as const) {
      await expect(propose(operation, ["core:not_owner"], "profiles", profile, args), operation).rejects.toThrow(/\[core:input_shape\].*is an approval \(channel:approval_needs_session\)/);
      await expect(propose(operation, [NEEDS_SESSION], "profiles", profile, args), operation).rejects.toThrow("[core:not_owner]");
      expect(await propose(operation, ["core:not_owner", NEEDS_SESSION], "profiles", profile, args), operation).toMatchObject({ state: "applied", result: { status: done } });
    }
  });
  it("a shared function: the act of S needs the code, and the act of a member or of the approver does not", async () => {
    const profile = await cloud();
    for (const args of [{ p_owner_kind: "organization", p_owner_user: null, p_cause: "removed_by_owner" }, { p_owner_kind: "member", p_owner_user: U.demo, p_cause: "removed_by_s" }]) {
      await expect(propose("remove_provider_key", ["core:not_admitted", "core:not_key_owner"], "profiles", profile, args)).rejects.toThrow(/\[core:input_shape\].*is an approval \(channel:approval_needs_session\)/);
      expect(await propose("remove_provider_key", ["core:not_admitted", "core:not_key_owner", NEEDS_SESSION], "profiles", profile, args)).toMatchObject({ state: "applied", result: { status: "none" } });
    }
    expect(await propose("remove_provider_key", ["core:not_admitted", "core:not_key_owner"], "profiles", profile, { p_owner_kind: "member", p_owner_user: U.demo, p_cause: "removed_by_owner" }))
      .toMatchObject({ state: "applied", result: { status: "none" } });
    const somebody = await person();
    expect(await propose("add_member", ["C-06-membership", "sdd:not_approver"], "projects", project, { p_user: somebody })).toMatchObject({ state: "applied", result: { status: "added" } });
  });
});
