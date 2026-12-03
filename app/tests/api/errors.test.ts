// REC-AUDIT-004 F-038: fromPostgres mapped every untagged database error to 422 and forwarded the raw Postgres text (constraint
// names, column types) to the client; the handoff routes passed unvalidated ids to SQL. Only ERR_-tagged messages map to the fixed
// taxonomy now (architecture section 3); anything else is a 500 {error: INTERNAL} with the text in the server log only.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { boot, as, ctx, req, res, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { DomainError, fromPostgres } from "@/domain/errors";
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
