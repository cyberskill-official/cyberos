// The records and the lists of tests/god_verdict_guard.test.ts and tests/god_verdict_sequences.test.ts: three GOD holders, the states of a revision in
// which gate1_approve raises other codes, and each column that Gate 1 reads. Synthetic data only.
import { createHash } from "node:crypto";
import { open, seed, U, type Db } from "./db";
import { rid, teamFixtures } from "./team-fixtures";

export let db: Db;
export const f = teamFixtures(() => db);
export const { one, q, rpc } = f;
export const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
export const later = () => new Date(Date.now() + 3_600_000).toISOString();
export const SESSION = "channel:approval_needs_session"; export const UNATTENDED = "agent:agent_unattended";
export const WHO = ["person holder", "directed AI", "unattended AI"] as const;
export type Who = (typeof WHO)[number];
export const id = {} as Record<Who, string>;

export const agent = async (purpose = "agent", unattended = false) =>
  (await rpc("register_service_identity", ["Agent", U.stephen, unattended, purpose, later(), sha(rid()), U.stephen, rid(), "session"])).identity_id as string;
export const direction = async (who: string) => {
  if (who !== id["directed AI"]) return [null, null];
  const t = rid(); await rpc("create_direction_token", [who, "session-1", later(), sha(t), U.stephen, rid()]);
  return [sha(t), "session-1"];
};
/** `who` proposes the act, on the channel that the route gives. */
export const propose = async (who: string, op: string, codes: string[], kind: string, subject: string, args: object) => {
  const s = (await one<{ s: string }>(`select god_act_subject_sha256($1, $2, $3, god_operation_input($1, $4::jsonb, $3)) as s`, [op, kind, subject, JSON.stringify(args)])).s;
  return rpc("propose_god_act", [op, JSON.stringify(codes), kind, subject, s, JSON.stringify(args), ...(await direction(who)), who, rid(),
    who === id["directed AI"] || who === id["unattended AI"] ? "agent" : "session"]);
};
/** The act, and the approval of the person who approves it when it waits. */
export const act = async (who: string, op: string, codes: string[], kind: string, subject: string, args: object) => {
  const p = await propose(who, op, codes, kind, subject, args);
  return p.state === "applied" ? p : { ...p, ...(await rpc("approve_god_act", [p.act_id, p.statement_sha256, p.approver_id, rid()])) };
};
export const change = (who: string, codes: string[], kind: string, subject: string, fields: object) => act(who, "god_change", codes, kind, subject, { p_fields: fields });
export const digest = async (content: object) => (await one<{ s: string }>(`select canonical_sha256($1::jsonb) as s`, [JSON.stringify(content)])).s;
export async function refusal(fn: () => Promise<unknown>): Promise<string | null> {
  await db.exec("savepoint r");
  try { await fn(); } catch (e) { await db.exec("rollback to savepoint r"); return (e as Error).message; }
  await db.exec("rollback to savepoint r"); return null;
}
/** The codes that the refusal of an act lists as missing. */
export const missing = async (fn: () => Promise<unknown>) => (/\[core:input_shape\] .* sets aside rules that the act does not name; .* Detail: (.*)$/.exec(await refusal(fn) ?? "")?.[1] ?? "").split(", ").filter(Boolean).sort();
/** The codes that gate1_approve itself raises: the act of the verdict names one more code after each refusal, until it applies. */
export async function raisedByGate1(who: string, rev: { id: string; sha: string }): Promise<string[]> {
  const codes = [SESSION];
  for (let i = 0; i < 12; i++) {
    const m = await refusal(() => act(who, "gate1_approve", codes, "package_revisions", rev.id, { p_subject_sha256: rev.sha }));
    if (m === null) return codes.sort();
    const code = /\[([^\]]+)\]/.exec(m)?.[1] ?? "";
    if (!code || code === "core:input_shape" || codes.includes(code)) throw new Error(m);
    codes.push(code);
  }
  throw new Error("gate1_approve did not apply");
}

export type Rev = { id: string; sha: string };
/** Each state of a revision in which gate1_approve raises other codes. `codes` are those codes without the session rule's. */
export const CASES: { name: string; codes: string[]; make: (holder: string) => Promise<{ pkg: string; rev: Rev }> }[] = [
  { name: "a ready revision of another contributor: the session rule only", codes: [], make: async () => {
    const m = await f.person(); const { pkg } = await f.project(U.stephen, [m, await f.person()]); return { pkg, rev: await f.revision(pkg, m) }; } },
  { name: "a draft with no contributor", codes: ["C-10", "sdd:attribution_missing"], make: async () => {
    const m = await f.person(); const { pkg } = await f.project(U.stephen, [m, await f.person()]); return { pkg, rev: await f.revision(pkg, m, { ready: false, declare: false }) }; } },
  { name: "the approver contributed and no member reviewed", codes: ["C-11"], make: async () => {
    const { pkg } = await f.project(U.stephen, [await f.person(), await f.person()]); return { pkg, rev: await f.revision(pkg, U.stephen) }; } },
  { name: "the holder has a part in the revision", codes: ["C-11"], make: async (holder) => {
    const m = await f.person(); const { project, pkg } = await f.project(U.stephen, [m, await f.person()]); const rev = await f.revision(pkg, m);
    await q(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ('gate1', $1, $2, $3, 'r', 'g', 'd', $4)`,
      [project, JSON.stringify({ revision: rev.id }), rev.sha, holder]);
    return { pkg, rev }; } },
  { name: "one person and no independent review", codes: ["C-11", "team:independent_review_missing"], make: async () => {
    const { pkg } = await f.project(U.stephen); return { pkg, rev: await f.revision(pkg, U.stephen) }; } },
  { name: "two persons, and the other one is no member now", codes: ["C-11", "team:other_person_not_member"], make: async () => {
    const m = await f.person(); const { project, pkg } = await f.project(U.stephen, [m]); const rev = await f.revision(pkg, U.stephen);
    await q(`update memberships set effective_to = clock_timestamp() + interval '1 second', ended_by = $3 where project_id = $1 and user_id = $2`, [project, m, U.stephen]);
    return { pkg, rev }; } },
  { name: "an unresolved blocking finding", codes: ["C-10"], make: async () => {
    const [m, reviewer] = [await f.person(), await f.person()]; const { pkg } = await f.project(U.stephen, [m, reviewer]); const rev = await f.revision(pkg, m);
    await rpc("record_review", [rev.id, rev.sha, "the whole revision", JSON.stringify([{ text: "Not correct", blocking: true }]), 1, reviewer, rid()]);
    return { pkg, rev }; } },
  { name: "a newer approved revision exists", codes: ["sdd:revision_superseded"], make: async () => {
    const m = await f.person(); const { pkg } = await f.project(U.stephen, [m, await f.person()]); const rev = await f.revision(pkg, m);
    await f.approve(await f.revision(pkg, m), U.stephen); return { pkg, rev }; } },
  { name: "another approver, and the holder is no member", codes: ["C-06-membership", "sdd:not_approver"], make: async () => {
    const [approver, m] = [await f.person(), await f.person()]; const { pkg } = await f.project(approver, [m, await f.person()]); return { pkg, rev: await f.revision(pkg, m) }; } },
  { name: "another approver, and the holder contributed", codes: ["C-06-membership", "C-11", "sdd:not_approver"], make: async (holder) => {
    const [approver, m] = [await f.person(), await f.person()]; const { pkg } = await f.project(approver, [m, await f.person()]); const rev = await f.revision(pkg, m);
    await change(holder, [REV_KEPT, "C-11"], "package_revisions", rev.id, { created_by: holder }); return { pkg, rev }; } },
];

/** The database of one test file, with the three holders. */
export async function openGuard(): Promise<Db> {
  db = await open(); await seed(db);
  id["person holder"] = await f.person("Holder Person"); await rpc("grant_god", [id["person holder"], U.stephen, rid()]);
  for (const w of ["directed AI", "unattended AI"] as const) { id[w] = await agent(); await rpc("grant_god", [id[w], "The agent may act.", U.stephen, rid(), "session"]); }
  await change(id["person holder"], ["god:not_owner", SESSION, UNATTENDED], "service_identities", id["unattended AI"], { unattended: true });
  return db;
}

export const KEPT = "core:record_immutable"; export const REV_KEPT = "sdd:record_immutable"; export const RANGE = "core:range_ended_once"; export const OWNER = "god:not_owner";
export const FORWARD = "sdd:status_forward_only"; export const CHANGED = "sdd:subject_changed"; export const NAMES = "team:independent_review_names_actor";
/** A membership that moves to another project or person: the refusals of a removal from the old place, and those of an addition to the new one. */
export const MOVED = ["team:not_owner", "C-06-membership", "sdd:not_approver"];
export type Read = { /** the new value; none for a value of the type of the column */ to?: unknown; /** the codes that the act must name */ codes: string[]; /** the ordinary function that writes the column, and its refusals; none when no function changes it */ ordinary?: string };
export const each = (codes: string[], ...columns: string[]): Record<string, Read> => Object.fromEntries(columns.map((c) => [c, { codes }]));
/** Each table that the functions read, with each of its columns: `read` when a function that names the table uses the name of the column, else `free`.
 *  god_change changes a column and god_delete deletes the row; no other GOD operation writes these columns without an ordinary function and its own codes.
 *  A column with no ordinary function is kept as written, and the act names the code that says so. */
export const GATE_READS: Record<string, { read: Record<string, Read>; free: string[]; del: string[] }> = {
  package_revisions: { read: {
    ...each([REV_KEPT], "id", "package_id", "project_id", "predecessor_id", "created_by", "created_at"), content: { codes: [REV_KEPT, "C-10", CHANGED] }, content_sha256: { codes: [REV_KEPT, CHANGED] },
    status: { to: "draft", codes: [FORWARD], ordinary: "mark_ready, gate1_approve: each value has its own codes, in the tests below" }, ready_at: { codes: [FORWARD], ordinary: "mark_ready" }, ready_by: { codes: [FORWARD, REV_KEPT], ordinary: "mark_ready" },
  }, free: ["rev"], del: [REV_KEPT, KEPT] },
  packages: { read: {
    ...each([REV_KEPT], "id", "project_id", "created_at"), current_approved_revision: { to: null, codes: [FORWARD], ordinary: "gate1_approve: each value has its own codes, in the tests below" },
  }, free: ["title", "created_by"], del: [REV_KEPT, KEPT] },
  contributions: { read: each([KEPT], "id", "revision_id", "project_id", "human_id", "kind", "subject_sha256", "created_at", "created_by"), free: ["agent_label"], del: [KEPT] },
  reviews: { read: each([KEPT], "id", "revision_id", "reviewer_id", "subject_sha256", "findings", "blocking_count", "project_id"), free: ["examined", "created_at"], del: [KEPT] },
  review_finding_resolutions: { read: each([KEPT], "id", "review_id", "seq"), free: ["project_id", "resolution", "actor_id", "request_id", "created_at"], del: [KEPT] },
  independent_reviews: { read: each([KEPT], "id", "project_id", "subject_kind", "subject_id", "subject_sha256", "identity", "report_sha256", "recorded_at", "package_id"),
    free: ["reviewer_kind", "examined", "report_upload_id", "recorded_by", "request_id"], del: [KEPT] },
  // a tombstone takes a condition's proof away and never a condition, so it names no code here
  object_bindings: { read: { ...each([RANGE], "sha256", "project_id"), tombstoned_at: { codes: [], ordinary: "tombstone_attachment" } }, free: ["id", "created_at", "created_by"], del: [KEPT] },
  memberships: { read: {
    id: { codes: [SESSION, RANGE] }, created_at: { codes: [RANGE] }, project_id: { codes: [SESSION, RANGE, ...MOVED], ordinary: "remove_member, add_member" },
    user_id: { codes: [SESSION, RANGE, ...MOVED, "sdd:person_not_admitted"], ordinary: "remove_member, add_member" },
    effective_to: { codes: [SESSION, KEPT, "team:not_owner"], ordinary: "remove_member, remove_member_by_owner" },
  }, free: ["role", "effective_from", "created_by", "ended_by"], del: [SESSION, KEPT, "team:not_owner"] },
  approver_assignments: { read: {
    id: { codes: [SESSION, RANGE] }, project_id: { codes: [SESSION, RANGE, "core:not_owner"], ordinary: "appoint_approver" }, user_id: { codes: [SESSION, RANGE, "core:not_owner", "sdd:person_not_admitted"], ordinary: "appoint_approver" },
    effective_to: { codes: [SESSION, "core:not_owner"], ordinary: "appoint_approver" },
  }, free: ["effective_from", "created_at", "created_by"], del: [SESSION, KEPT, "core:not_owner"] },
  separation_settings: { read: { id: { codes: [SESSION, KEPT] }, required: { to: true, codes: [SESSION, KEPT, "team:not_owner"], ordinary: "set_full_separation" }, effective_from: { codes: [SESSION, KEPT, "team:not_owner"], ordinary: "set_full_separation" } },
    free: ["set_by", "request_id"], del: [SESSION, KEPT, "team:not_owner"] },
  approval_requests: { read: { ...each([OWNER], "id", "subject_sha256"), ...each([OWNER, KEPT], "subject", "raised_by"), kind: { to: "gate2", codes: [OWNER, KEPT] } },
    free: ["project_id", "reason", "if_granted", "if_declined", "raised_at", "state", "closed_at"], del: [OWNER, KEPT] },
  users: { read: { id: { codes: [SESSION] }, email: { codes: [] }, display_name: { codes: [NAMES] }, admitted_at: { to: null, codes: [SESSION, OWNER], ordinary: "end_admission, admit_user" }, kind: { to: "service", codes: [SESSION, OWNER] } },
    free: ["admitted_by", "created_at"], del: [SESSION] },
  service_identities: { read: { user_id: { codes: [SESSION, OWNER] }, retired_at: { codes: [SESSION, OWNER], ordinary: "retire_service_identity" }, purpose: { to: "job", codes: [SESSION, OWNER] } },
    free: ["name", "answerable_user_id", "unattended", "created_by", "created_at", "retired_by"], del: [SESSION, OWNER] },
  service_credentials: { read: { ...each([SESSION, OWNER], "identity", "expires_at"), ended_at: { codes: [SESSION, OWNER], ordinary: "rotate_service_credential, retire_service_identity" } },
    free: ["id", "credential_sha256", "created_by", "created_at"], del: [SESSION, OWNER] },
  org_admins: { read: { ...each([SESSION, OWNER, RANGE], "id", "user_id", "effective_from"), effective_to: { codes: [SESSION, OWNER], ordinary: "hand_over_org_admin" }, god_revoked_at: { codes: [SESSION, OWNER], ordinary: "revoke_god" } },
    free: ["created_at", "created_by"], del: [SESSION, OWNER, KEPT] },
  god_holders: { read: { user_id: { codes: [SESSION, OWNER, RANGE] }, effective_to: { codes: [SESSION, OWNER], ordinary: "revoke_god" } },
    free: ["id", "effective_from", "granted_by", "revoked_by", "created_at", "standing_statement", "standing_statement_sha256"], del: [SESSION, OWNER, KEPT] },
  // core:input_shape: this change alone makes a row that is no true record (tests/god_verdict_decisions.test.ts has the changes that are possible)
  decisions: { read: { ...each([KEPT], "id", "request_id", "rationale"), ...each(["core:input_shape"], "package_id", "revision_id", "gate", "subject_sha256", "project_id", "verdict", "submission_id", "team_label", "actor_id", "decided_at", "override_id", "holder_id") },
    free: ["generated_scope"], del: [KEPT] },
  // the verdict takes an override that its caller names; the row of the project is its lock
  overrides: { read: { ...each([REV_KEPT], "id", "rule_id"), ...each([REV_KEPT, "C-11"], "project_id", "subject_kind", "subject_id", "subject_sha256") }, free: ["actor_id", "rationale", "created_at", "request_id"], del: [REV_KEPT] },
  projects: { read: { id: { codes: [] } }, free: ["name", "created_at", "created_by"], del: [REV_KEPT, KEPT, SESSION, OWNER] },
  // the functions of the team case and of the review condition read these for a delivery too
  submissions: { read: each([KEPT], "id", "delivery_id", "project_id", "package_id", "version", "revision_id", "submitter_id", "content_sha256", "created_at"),
    free: ["revision_sha256", "output_ref", "output_sha256", "tool_label", "note", "request_id", "scope_runs", "matching_runs"], del: [KEPT] },
  submission_declarations: { read: each([KEPT], "id", "submission_id", "project_id", "human_id"), free: ["role", "agent_label"], del: [KEPT] },
  submission_reviews: { read: each([KEPT], "id", "submission_id", "project_id", "reviewer_id", "subject_sha256"), free: ["examined", "request_id", "created_at"], del: [KEPT] },
};
/** The same revision, created by an agent account, which is no contributor. */
export const byAgent = (c: { pkg: string; rev: Rev }) => createdBy(c, id["directed AI"]);
const createdBy = async (c: { pkg: string; rev: Rev }, who: string) => {
  await db.exec("set local session_replication_role = replica"); await q(`update package_revisions set created_by = $2 where id = $1`, [c.rev.id, who]);
  await db.exec("set local session_replication_role = origin"); return c;
};
const noApprover = async (c: { pkg: string; rev: Rev }) => {
  await db.exec("set local session_replication_role = replica"); await q(`delete from approver_assignments where project_id = (select project_id from packages where id = $1)`, [c.pkg]);
  await db.exec("set local session_replication_role = origin"); return c;
};
/** The start states: each one with a condition of Gate 1. */
/** A ready revision with one review for each number, which holds that number of blocking findings. */
const findings = async (reviews: number[]) => {
  const m = await f.person(); const people = await Promise.all(reviews.map(() => f.person())); const { pkg } = await f.project(U.stephen, [m, await f.person(), ...people]); const rev = await f.revision(pkg, m);
  for (const [i, n] of reviews.entries()) await rpc("record_review", [rev.id, rev.sha, "all", JSON.stringify(Array.from({ length: n }, (_, k) => ({ text: `Finding ${i} ${k}`, severity: "blocking" }))), n, people[i], rid()]);
  return { pkg, rev };
};
export const STARTS: { name: string; make: (holder: string) => Promise<{ pkg: string; rev: Rev }> }[] = [
  ...CASES.slice(1).map(({ name, make }) => ({ name, make })),
  { name: "the holder marked it ready", make: async (holder) => {
    const c = await CASES[0].make(holder); await change(holder, [FORWARD, REV_KEPT, "C-11"], "package_revisions", c.rev.id, { ready_by: holder }); return c; } },
  { name: "approved with content that is not complete", make: async (holder) => {
    const m = await f.person(); const { pkg } = await f.project(U.stephen, [m, await f.person()]); const none = { nothing: true };
    const r = await rpc("create_revision", [pkg, null, JSON.stringify(none), m, rid()]); await rpc("declare_contribution", [r.revision_id, m, "authored", null, m, rid()]);
    const rev = { id: r.revision_id as string, sha: r.content_sha256 as string }; await act(holder, "gate1_approve", [SESSION, "C-10"], "package_revisions", rev.id, { p_subject_sha256: rev.sha }); return { pkg, rev }; } },
  { name: "approved, and the verdict set the review aside", make: async (holder) => {
    const c = await CASES[2].make(holder); await act(holder, "gate1_approve", [SESSION, "C-11"], "package_revisions", c.rev.id, { p_subject_sha256: c.rev.sha }); return c; } },
  { name: "another GOD holder contributed", make: async () => {
    const [m, y] = [await f.person(), await f.person("Second Holder")]; const { pkg } = await f.project(U.stephen, [m, y, await f.person()]); await rpc("grant_god", [y, U.stephen, rid()]);
    const rev = await f.revision(pkg, m); await rpc("declare_contribution", [rev.id, y, "authored", null, y, rid()]); return { pkg, rev }; } },
  { name: "two blocking findings in two reviews", make: () => findings([1, 1]) },
  { name: "two blocking findings in one review", make: () => findings([2]) },
  { name: "one person has two contributions and two requests, and made it ready", make: async () => {
    const [m, y] = [await f.person(), await f.person()]; const { project, pkg } = await f.project(U.stephen, [m, y, await f.person()]); const rev = await f.revision(pkg, y, { ready: false });
    for (const kind of ["authored", "directed"]) await rpc("declare_contribution", [rev.id, m, kind, null, m, rid()]);
    await rpc("mark_ready", [rev.id, rev.sha, m, rid()]);
    for (const reason of ["one", "two"]) await q(`insert into approval_requests (kind, project_id, subject, subject_sha256, reason, if_granted, if_declined, raised_by) values ('gate1', $1, $2, $3, $4, 'g', 'd', $5)`, [project, JSON.stringify({ revision: rev.id }), rev.sha, reason, m]);
    return { pkg, rev }; } },
  { name: "one person, and an agent created the revision", make: async () => byAgent(await CASES[4].make("")) },
  { name: "a project with no approver, and an agent created the revision", make: async () => noApprover(await byAgent(await CASES[4].make(""))) },
  { name: "a project with no approver, and another person created the revision", make: async () => noApprover(await createdBy(await CASES[4].make(""), await f.person())) },
];
/** The codes that an act must name: the act names C-26 only, and then each code that a refusal gives, until the act applies or a fact of the records refuses it. */
export async function mustName(who: string, op: string, kind: string, subject: string, args: object): Promise<string[]> {
  const codes: string[] = [];
  for (let i = 0; i < 12; i++) {
    const m = await refusal(() => act(who, op, ["C-26", ...codes], kind, subject, args));
    if (m === null || (op === "god_change" && /\[core:invariant\]/.test(m))) return codes.sort();   // a delete ends only when it applies
    const list = /sets aside rules that the act does not name; .* Detail: (.*)$/.exec(m)?.[1].split(", ") ?? (/ \(channel:approval_needs_session\)/.test(m) ? [SESSION] : [/\[([^\]]+)\]/.exec(m)?.[1] ?? ""]);
    if (list.length === 1 && codes.includes(list[0])) return codes.sort();   // the act names the code and the change is still refused: a trigger asks for the new id
    if (/ is not made in one GOD act\. | only to the row that its gate writes now\. /.test(m)) return ["core:input_shape"];
    if (list.some((c) => !c || c === "core:input_shape" || codes.includes(c))) throw new Error(m);
    codes.push(...list);
  }
  throw new Error("the act did not end");
}
/** Each table and each column that these functions read, and each function that they call. The walk stops at `stop`. `hidden`: what the walk cannot follow. */
export async function readsOf(roots: string[], stop: string[]) {
  const fns = await q<{ n: string; s: string; t: string | null }>(`select p.proname as n, string_agg(p.prosrc, E'\n') as s, max(c.relname) as t from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    left join pg_type y on y.oid = p.prorettype left join pg_class c on c.oid = y.typrelid and c.relkind = 'r' where n.nspname = 'public' group by p.proname`);
  const body = new Map(fns.map((x) => [x.n, x.s.replace(/--[^\n]*/g, "").replace(/'(?:[^']|'')*'/g, "''")])); const gives = new Map(fns.map((x) => [x.n, x.t]));
  const columns = new Map<string, string[]>();
  for (const c of await q<{ t: string; c: string }>(`select table_name as t, column_name as c from information_schema.columns join information_schema.tables using (table_schema, table_name)
    where table_schema = 'public' and table_type = 'BASE TABLE'`)) columns.set(c.t, [...(columns.get(c.t) ?? []), c.c]);
  const views = (await q<{ t: string }>(`select table_name as t from information_schema.views where table_schema = 'public'`)).map((x) => x.t);
  const hidden: string[] = []; const read = new Map<string, Set<string>>(); const seen = new Set(stop); const todo = [...roots];
  for (let n = todo.pop(); n; n = todo.pop()) {
    if (seen.has(n)) continue;
    seen.add(n); const b = body.get(n)!; const calls = [...b.matchAll(/\b(\w+)\s*\(/g)].map((x) => x[1]).filter((x) => body.has(x)); todo.push(...calls);
    const tables = new Set([...[...b.matchAll(/\b(?:from|join|update|into)\s+(?:only\s+)?(?:public\.)?(\w+)/gi)].map((x) => x[1]), ...calls.map((x) => gives.get(x) ?? "")]);
    // what the walk cannot follow: a view, a second table after a comma, and SQL that a function makes as text
    for (const v of views) if (tables.has(v)) hidden.push(`${n}: view ${v}`);
    for (const x of b.matchAll(/\b(?:from|join)\s[^;]*?,\s*(?:lateral\s+)?(?:public\.)?(\w+)\s+(?:as\s+)?\w+/gi)) if (columns.has(x[1]) && !tables.has(x[1])) hidden.push(`${n}: comma ${x[1]}`);
    if (/\bexecute\b/i.test(b)) hidden.push(`${n}: execute`);
    for (const t of tables) if (columns.has(t)) for (const c of [...columns.get(t)!, ""]) if (!c || new RegExp(`\\b${c}\\b`).test(b)) read.set(t, (read.get(t) ?? new Set()).add(c));
  }
  return { read, columns, hidden };
}
