// REC-AUDIT-004 F-038: fromPostgres mapped every untagged database error to 422 and forwarded the raw Postgres text (constraint
// names, column types) to the client; the handoff routes passed unvalidated ids to SQL. Only ERR_-tagged messages map to the fixed
// taxonomy now (architecture section 3); anything else is a 500 {error: INTERNAL} with the text in the server log only.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { boot, as, ctx, req, res, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { DomainError, fromPostgres, SERVICE_CODES, serviceRefusal, type ServiceCode } from "@/domain/errors";
import { refusalSentence } from "@/ui/refusal";
import { POST as revisionApprove } from "@/app/api/v1/revisions/[revisionId]/approve/route";
import { handle } from "@/app/api/_lib";
import { GET as handoffGet } from "@/app/api/v1/handoffs/[handoffId]/route";
import { GET as verifyGet } from "@/app/api/v1/handoffs/[handoffId]/verify/route";

beforeAll(boot);

describe("untagged database errors are 500 without the raw text (audit4-F038)", () => {
  it("tagged messages keep their status; an untagged one is not a client error", () => {
    expect(fromPostgres({ message: "ERR_UNPROCESSABLE: summary required" })).toMatchObject({ code: "UNPROCESSABLE", message: "summary required" });
    expect(fromPostgres({ message: "ERR_STALE: digest" })).toMatchObject({ code: "STALE" });
    expect(fromPostgres({ message: 'duplicate key value violates unique constraint "submissions_pkey"' })).not.toBeInstanceOf(DomainError);
  });
  it("a FORBIDDEN keeps the database's reason; a bare tag keeps the code as its message (REC-AUDIT-005 domain-1#0)", () => {
    expect(fromPostgres({ message: "ERR_FORBIDDEN: only the requester cancels its request" })).toMatchObject({ code: "FORBIDDEN", message: "only the requester cancels its request" });
    expect(fromPostgres({ message: "ERR_FORBIDDEN" })).toMatchObject({ code: "FORBIDDEN", message: "FORBIDDEN" });
    expect(fromPostgres({ message: "ERR_NOT_FOUND: no such job" })).toMatchObject({ code: "NOT_FOUND", message: "NOT_FOUND" });   // DEC-160: never a reason
  });
  it("a malformed value is 422 core:input_shape with a fixed text (REC-AUDIT-005 domain-1#2)", async () => {
    const e = fromPostgres({ code: "22P02", message: 'invalid input syntax for type uuid: "secret-value"' });
    expect(e).toMatchObject({ code: "UNPROCESSABLE", status: 422, reason: "core:input_shape", message: "[core:input_shape] a value in the request is malformed" });
    for (const code of ["22007", "22008", "22003", "22P05"]) expect(fromPostgres({ code, message: "x" }), code).toMatchObject({ status: 422, reason: "core:input_shape" });
    // another data exception (a division by zero, a null in an aggregate) and another class stay a server fault
    for (const code of ["22012", "22004", "22023", "23505"]) expect(fromPostgres({ code, message: "x" }), code).not.toBeInstanceOf(DomainError);
    as(U.stephen);
    const r = await res(revisionApprove(req("POST", { subjectSha256: "a".repeat(64), requestId: randomUUID() }), ctx({ revisionId: "abc" })));
    expect(r).toMatchObject({ status: 422, body: { error: "UNPROCESSABLE", reason: "core:input_shape" } });
    expect(JSON.stringify(r.body)).not.toMatch(/uuid|abc/);   // no database text
  });
  it("a second call with a request id that still runs is 503 core:request_in_progress (REC-AUDIT-005 db-discovery-ai-4#2)", () => {
    // each unique key of the schema that has a request id, by its name in the schema snapshot. A new key with another
    // name fails here until errors.ts knows it or it is named as no request of a client
    const snapshot = readFileSync(join(__dirname, "..", "..", "supabase", "schema.snapshot.sql"), "utf8");
    const keys = [...snapshot.matchAll(/^ +CONSTRAINT ([a-z0-9_]+) (?:UNIQUE|PRIMARY KEY) \([^)]*request_id\b|^CREATE UNIQUE INDEX ([a-z0-9_]+) .*\([^)]*request_id\b/gm)].map((m) => m[1] ?? m[2]);
    expect(keys).toContain("request_log_pkey"); expect(keys).toContain("findings_request_id_key");
    const answer = (key: string) => fromPostgres({ code: "23505", message: `duplicate key value violates unique constraint "${key}"` });
    // the id of an act's run, which the database makes, and the ids of approval requests
    expect(keys.filter((k) => !(answer(k) instanceof DomainError)).sort()).toEqual(["god_acts_run_request_id_key", "request_grants_one_first", "request_grants_request_id_id_key", "runner_allowances_pkey"]);
    for (const k of keys) if (answer(k) instanceof DomainError) expect(answer(k), k).toMatchObject({ code: "UNAVAILABLE", status: 503, reason: "core:request_in_progress" });
    for (const [c, s] of Object.entries(SERVICE_CODES)) expect(refusalSentence({ ok: false, status: 503, data: { error: "UNAVAILABLE", reason: c, message: serviceRefusal(c as ServiceCode).message } })).toBe(
      c === "core:request_in_progress" ? s : `${s.slice(0, -1)}; try again later.`);   // plain words, no code, one remedy
  });
  it("a route answering an untagged error returns 500 INTERNAL and does not echo the database text", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const r = await res(handle(req("GET"), async () => { throw fromPostgres({ message: 'column "secret_col" of relation "users" does not exist' }); }));
    expect(r.status).toBe(500); expect(r.body).toEqual({ error: "INTERNAL" });
    expect(JSON.stringify(r.body)).not.toContain("secret_col");
    expect(spy).toHaveBeenCalled(); spy.mockRestore();
  });
  it("the handoff routes validate the id: 422 with the fixed message, no Postgres cast text", async () => {
    as(U.stephen);
    for (const get of [handoffGet, verifyGet]) {
      const r = await res(get(req("GET"), ctx({ handoffId: "not-a-uuid" })));
      expect(r.status).toBe(422); expect(r.body.message).toBe("handoffId must be a UUID");
    }
  });
});

// Open item god02-errors-includes (PRG-2799): the database raises each tag at the start of its message. Only that first tag decides
// the error, so a tag that the message echoes later does not change the answer.
describe("only the tag at the start of the message decides the error (god02-errors-includes)", () => {
  const answer = (message: string) => { const e = fromPostgres({ message }); return e instanceof DomainError ? [e.code, e.status, e.message] : ["plain", 500, e.message]; };
  it("a 422 that echoes another tag stays 422 and keeps its text", () => {
    // the form god_acts.test.ts reads from propose_god_act: an input-shape refusal that echoes the rule code it was given
    const shape = "ERR_UNPROCESSABLE: [core:input_shape] An input is not of the shape the operation takes: the rule code ERR_FORBIDDEN: [module:not_owner] is not declared";
    expect(answer(shape)).toEqual(["UNPROCESSABLE", 422, shape.slice("ERR_UNPROCESSABLE: ".length)]);
    for (const echoed of ["ERR_FORBIDDEN", "ERR_MAINTENANCE", "ERR_NOT_FOUND", "ERR_CONFLICT", "ERR_STALE", "ERR_MAINTENANCE: [core:maintenance] x"])
      expect(answer(`ERR_UNPROCESSABLE: the name ${echoed} is not allowed`)).toEqual(["UNPROCESSABLE", 422, `the name ${echoed} is not allowed`]);
  });
  it("a tag that another tag's text echoes keeps the first tag's answer", () => {
    expect(answer("ERR_FORBIDDEN: the value ERR_UNPROCESSABLE stays text")).toEqual(["FORBIDDEN", 403, "the value ERR_UNPROCESSABLE stays text"]);
    expect(answer("ERR_CONFLICT: a profile named ERR_MAINTENANCE exists")).toEqual(["CONFLICT", 409, "a profile named ERR_MAINTENANCE exists"]);
    expect(answer("ERR_STALE: ERR_FORBIDDEN")).toEqual(["STALE", 412, "ERR_FORBIDDEN"]);
    expect(answer("ERR_NOT_FOUND: ERR_FORBIDDEN")).toEqual(["NOT_FOUND", 404, "NOT_FOUND"]);   // DEC-160: never a reason
  });
  it("a tag that is not at the start, or that is part of a longer word, is not a client error", () => {
    for (const m of ["the value ERR_FORBIDDEN", " ERR_UNPROCESSABLE: x", "ERR_FORBIDDENX: y", "ERR_MAINTENANCE_WINDOW", "ERR_UNKNOWN: z"])
      expect(answer(m)).toEqual(["plain", 500, `database error: ${m}`]);
  });
  it("each tag keeps its answer and its text, as before", () => {
    expect(answer("ERR_MAINTENANCE: [core:maintenance] A write is refused. Recovery in progress since 10:00.")).toEqual(["UNAVAILABLE", 503, "[core:maintenance] A write is refused. Recovery in progress since 10:00."]);
    expect(answer("ERR_FORBIDDEN: [core:not_owner] only the organization owner adds a catalog entry")).toEqual(["FORBIDDEN", 403, "[core:not_owner] only the organization owner adds a catalog entry"]);
    expect(answer("ERR_NOT_FOUND")).toEqual(["NOT_FOUND", 404, "NOT_FOUND"]);
    expect(answer("ERR_CONFLICT: a profile with this name exists")).toEqual(["CONFLICT", 409, "a profile with this name exists"]);
    expect(answer("ERR_STALE")).toEqual(["STALE", 412, ""]);
    expect(answer("ERR_UNPROCESSABLE:no space")).toEqual(["UNPROCESSABLE", 422, "no space"]);
    expect(answer("ERR_CONFLICT\nCONTEXT: PL/pgSQL function f() line 1 at RAISE")).toEqual(["CONFLICT", 409, "CONTEXT: PL/pgSQL function f() line 1 at RAISE"]);
    expect((fromPostgres({ message: "ERR_FORBIDDEN: [god:not_owner] x" }) as DomainError).reason).toBe("god:not_owner");
    expect(answer("")).toEqual(["plain", 500, "database error: unknown"]);
    expect(fromPostgres(null)).not.toBeInstanceOf(DomainError);
  });
});
