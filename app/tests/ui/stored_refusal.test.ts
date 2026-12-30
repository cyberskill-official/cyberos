// T-STATE02-08, review of a64cd8a33 (H-1): REQ-UI-03 (7) keeps a request id "until the server records its answer: a success, or a
// refusal that the server stores under the id". storedRefusal (src/ui/outcomes.ts) is the mark of a stored refusal that the screen
// reads. This file holds the mark against the schema and the real routes:
// 1. The schema scan. It reads each function of the schema (pg_proc after all migrations) that stores an answer under a request id:
//    a caller of log_and_return or god_log_and_return, a function that writes request_log, and each function that calls one of
//    these. It reads each SQL statement of these functions as one line, with its comments removed. In each statement it finds each
//    refusal status (`'status', 'refused'` or `"status":"refused"`) that is not a plain `return jsonb_build_object(...)` (which
//    stores nothing), and each status that comes from an expression. The scan cannot tell from the SQL alone if a status from an
//    expression is a refusal, or how a route sends it, so the tables below give that, one row for each function. A new function
//    that stores a refusal in one of these forms, a new status from an expression, or a new status word makes the test fail until a
//    row says its form.
//    The scan does not see these forms (review of 3892c33f5, L-1). A review of each new storing function must find them:
//    - a refusal that a called function makes and the caller stores (the status is in the called function, which stores nothing);
//    - a refusal word inside an expression of a function that is already in DYNAMIC;
//    - a function that writes request_log, then returns a refusal with a plain `return`;
//    - a status that is set in another way, for example with jsonb_set or a `||` of two objects.
// 2. The forms. A stored refusal that a screen gets comes with a string `status` and no `error`, or with a code of
//    STORED_REFUSAL_CODES. The routes are run on PGlite for the draft save and the proposal apply, and the shared route wrapper
//    for the two STALE codes.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { boot, as, req, ctx, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
const { storedRefusal, STORED_REFUSAL_CODES } = await import("@/ui/outcomes");
const { handle } = await import("@/app/api/_lib");
const { DomainError } = await import("@/domain/errors");
const { PUT: draftRoute } = await import("@/app/api/v1/projects/[projectId]/drafts/[draftId]/route");
const { POST: applyRoute } = await import("@/app/api/v1/proposals/[proposalId]/apply/route");
const { POST: proposeRoute } = await import("@/app/api/v1/conversations/[conversationId]/proposals/route");

const SRC = join(__dirname, "../../src");
const REFUSAL_WORDS = ["already_decided", "blocked", "conflict", "failed", "refused", "stale"];
/** The status words of answers that are not refusals. A new word must go in one of the two lists. */
const ANSWER_WORDS = ["accepted", "added", "admitted", "already-loaded", "already_bound", "answered", "applied", "appointed", "approved",
  "assessed", "attested", "bound", "busy", "cancelled", "changed", "claimed", "cleared", "configured", "created", "declared", "deleted",
  "designated", "discarded", "edited", "ended", "exported", "frozen", "granted", "imported", "issued", "issued_before", "loaded", "none", "nothing",
  "paired", "proposed", "published", "queued", "raised", "ready", "reconciled", "recorded", "registered", "removed", "renewed", "reported",
  "reserved", "resolved", "retired", "reviewed", "revoked", "rolled_back", "rotated", "saved", "selected", "set", "staged", "started", "stopped",
  "stored", "submitted", "unchanged", "withdrawn", "written"];

/** Each stored refusal: the form in which a screen gets it ("status": a string status and no error; a code of
 *  STORED_REFUSAL_CODES), or why no screen gets it. */
const STORED: Record<string, string> = {
  "approve_god_act stale": "god:statement_stale or god:secret_in_input",   // godActs.ts throws STALE with the reason of god_act_stale_reason: 412 with error
  "request_decide refused": "agent:request_stale",           // requests/_inbox.ts throws STALE: 412 with error
  "gate1_approve already_decided": "status",                 // 409
  "gate2_accept already_decided": "status",                  // 409
  "mark_ready blocked": "status",                            // 422
  "save_draft_write conflict": "status",                     // 409 from the draft save and the proposal apply
  "draft_view conflict": "not a screen: a field of a read row, not the status of an answer",
  "reserve_allowance refused": "status",                     // 402 through create_inference_request
  "report_runner_spend refused": "not a screen: the runner CLI",
  "cloud_fail refused": "not a screen: the cloud job path",
  "cloud_result refused": "not a screen: the cloud job path",
  "store_job_result refused": "not a screen: the job path",
  "fail_held_job failed": "not a screen: the job path",
};
/** Each storing function with a status from an expression, and what that status is. */
const DYNAMIC: Record<string, string> = {
  create_inference_request: "refused, queued or ended; a refusal or an ended request (402, 423) comes with status and no error",
  current_question: "a field of a read row", delivery_view: "a field of a read row", export_review_bundle: "a field of a read row",
  handoff_source: "a field of a read row", import_project_archive: "a field of a claim row; the answer is imported",
  inference_job_view: "a field of a read row", package_view: "a field of a read row", project_view: "a field of a read row",
  projection_source: "a field of a read row", queue_inference: "the status of create_inference_request",
  record_migration_dry_run: "dry_run or failed: the record of a dry run, not a refusal", record_proof: "the verdict: pass or fail",
  remove_member: "removed or unchanged", remove_member_by_owner: "removed or unchanged", report_work_item: "a work item state",
  request_decide: "granted or declined", resolve_finding: "resolved or reopened", revision_view: "a field of a read row",
  revoke_god: "revoked or unchanged", save_provider_key: "saved or replaced", select_project_profile: "selected or deselected",
  set_ai_pause: "paused or active", set_assumption_status: "confirmed or retracted", set_authorization: "active or paused",
  set_member_keys: "allowed or withdrawn", set_profile_enabled: "enabled or disabled", set_runner: "created or changed",
  send_notes: "sent or unchanged",
  settle_reservation: "a reservation state; not a screen", staged_attachment: "a field of a read row", trace_revision: "a field of a read row",
};

/** The source of each function name. The test joins the sources of the overloads of one name, because the database gives them in any
 *  order. With one source for each name, the scan read one overload of connector_claim on PGlite and the other one on a real Postgres.
 *  So it did not read `busy` on PGlite. That word says that the call hands out no job, because one is active. The scan did not read
 *  `registered` (register_service_identity) on either database. */
let funcs: Record<string, string> = {};
beforeAll(async () => {
  await boot();
  const r = await state.db!.query<{ name: string; src: string }>(
    `select p.proname as name, p.prosrc as src from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'`);
  funcs = {};
  for (const x of r.rows) funcs[x.name] = x.name in funcs ? `${funcs[x.name]};\n${x.src}` : x.src;
});

function storing(): Set<string> {
  const base = ["log_and_return", "god_log_and_return"];
  const s = new Set(Object.keys(funcs).filter((k) => /log_and_return\s*\(|insert\s+into\s+request_log/i.test(funcs[k])));
  for (let grew = true; grew;) {
    grew = false;
    for (const [k, v] of Object.entries(funcs)) {
      if (s.has(k)) continue;
      if ([...s].some((f) => !base.includes(f) && new RegExp(`\\b${f}\\s*\\(`).test(v))) { s.add(k); grew = true; }
    }
  }
  for (const b of base) s.delete(b);
  return s;
}

describe("the schema scan of stored refusals (H-1)", () => {
  it("each stored refusal has a row that gives its form, and each row is still in the schema", () => {
    const found = new Set<string>(); const words = new Set<string>(); const dynamic = new Set<string>();
    for (const f of storing()) {
      for (const stmt of funcs[f].replace(/--[^\n]*/g, "").split(";").map((x) => x.replace(/\s+/g, " "))) {
        for (const m of [...stmt.matchAll(/(?<!>)'status'\s*,\s*'([a-z_-]+)'/g), ...stmt.matchAll(/"status"\s*:\s*"([a-z_-]+)"/g)]) {
          words.add(m[1]);
          if (REFUSAL_WORDS.includes(m[1]) && !/return\s+jsonb_build_object\(\s*'status'/.test(stmt)) found.add(`${f} ${m[1]}`);
        }
        if (/(?<!>)'status'\s*,\s*[^'\s]/.test(stmt)) dynamic.add(f);   // (?<!>): not the read of a key (v->>'status')
      }
    }
    expect([...found].sort()).toEqual(Object.keys(STORED).sort());
    expect([...dynamic].sort()).toEqual(Object.keys(DYNAMIC).sort());
    expect([...words].filter((w) => !REFUSAL_WORDS.includes(w) && !ANSWER_WORDS.includes(w))).toEqual([]);
  });
  it("the codes in the table are the codes of storedRefusal, and only the codes that a screen gets", () => {
    const codes = Object.values(STORED).filter((v) => v !== "status" && !v.startsWith("not a screen")).flatMap((v) => v.split(" or "));
    expect([...codes].sort()).toEqual([...STORED_REFUSAL_CODES].sort());
  });
  it("the STALE codes come from a stored answer only, and the route sends each as its own code", () => {
    expect(readFileSync(join(SRC, "domain/godActs.ts"), "utf8")).toMatch(/if \(r\.status === "stale"\) throw new DomainError\("STALE", `\[god:\$\{stale\}\] /);
    expect(readFileSync(join(SRC, "app/api/v1/requests/_inbox.ts"), "utf8"))
      .toMatch(/if \(r\.status === "refused" && r\.reason === "agent:request_stale"\) \{\s*throw new DomainError\("STALE", `\[agent:request_stale\] /);
  });
});

describe("the forms through the real routes (H-1)", () => {
  const rid = () => randomUUID();
  const q = async (fn: string, args: unknown[]) =>
    (await state.db!.query<{ r: Record<string, string> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
  const asResp = (x: { status: number; body: unknown }) => ({ ok: x.status >= 200 && x.status < 300, status: x.status, data: x.body });

  it("a draft save conflict is stored under its id: the same id gives the same 409 again, and storedRefusal is true", async () => {
    as(U.stephen);
    const draft = (await q("create_draft", [state.project, "Stored", U.stephen, rid()])).draft_id;
    await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "v1" }), U.stephen, rid()]);
    const id = rid();
    const put = () => res(draftRoute(req("PUT", { expectedVersion: 0, content: { intent: "old" }, requestId: id }), ctx({ projectId: state.project, draftId: draft })));
    const first = await put();
    expect(first.status).toBe(409);
    await q("save_draft", [state.project, draft, 1, JSON.stringify({ intent: "v2" }), U.stephen, rid()]);   // the draft moves on
    const again = await put();
    expect(again).toEqual(first);
    expect(storedRefusal(asResp(first))).toBe(true);
  });
  it("a conflicted apply is stored under its id: the same id gives the same 409 again, and storedRefusal is true", async () => {
    as(U.stephen);
    const draft = (await q("create_draft", [state.project, "Stored apply", U.stephen, rid()])).draft_id;
    await q("save_draft", [state.project, draft, 0, JSON.stringify({ intent: "v1" }), U.stephen, rid()]);
    const conv = (await q("start_conversation", [state.project, draft, "stored", U.stephen, rid()])).conversation_id;
    const p = (await res(proposeRoute(req("POST", { baseVersion: 0, content: { intent: "on v0" }, source: "manual", requestId: rid() }), ctx({ conversationId: conv })))).body.proposal_id as string;
    const id = rid();
    const apply = () => res(applyRoute(req("POST", { requestId: id }), ctx({ proposalId: p })));
    const first = await apply();
    expect(first.status).toBe(409);
    expect(await apply()).toEqual(first);
    expect(storedRefusal(asResp(first))).toBe(true);
  });
  it("a refusal that is not stored comes with an error, so storedRefusal is false", async () => {
    as(U.stephen);
    const r = await res(draftRoute(req("PUT", { expectedVersion: -1, content: {}, requestId: rid() }), ctx({ projectId: state.project, draftId: rid() })));
    expect(r.status).toBe(422);
    expect(storedRefusal(asResp(r))).toBe(false);
  });
  it("the shared route wrapper sends each STALE code so that storedRefusal is true; another STALE is false", async () => {
    const via = async (m: string) => asResp(await res(handle(req("POST", {}), async () => { throw new DomainError("STALE", m); })));
    for (const c of STORED_REFUSAL_CODES) expect(storedRefusal(await via(`[${c}] stale`))).toBe(true);
    expect(storedRefusal(await via("[sdd:subject_stale] the subject changed"))).toBe(false);
  });
  it("no answer, a 5xx and a success are never a stored refusal", () => {
    for (const r of [null, { ok: false, status: 0, data: null }, { ok: false, status: 502, data: { status: "x" } },
      { ok: true, status: 200, data: { status: "saved" } }, { ok: false, status: 201, data: null }]) expect(storedRefusal(r)).toBe(false);
  });
});
