import { describe, it, expect } from "vitest";
import { validateSaveBody } from "../src/domain/drafts";
import { DomainError, fromPostgres } from "../src/domain/errors";
describe("request validation and error taxonomy (architecture §3)", () => {
  it("accepts a well-formed body", () => {
    expect(validateSaveBody({ expectedVersion: 0, content: { a: 1 }, requestId: "00000000-0000-4000-8000-000000000001" }).expectedVersion).toBe(0);
  });
  it.each([[{ expectedVersion: -1, content: {}, requestId: "00000000-0000-4000-8000-000000000001" }], [{ expectedVersion: 0, content: [], requestId: "x" }], [null]])(
    "rejects %j with 422", (b) => { expect(() => validateSaveBody(b)).toThrow(DomainError); try { validateSaveBody(b); } catch (e) { expect((e as DomainError).status).toBe(422); } });
  it("maps function errors to fixed codes", () => {
    expect((fromPostgres({ message: "ERR_FORBIDDEN" }) as DomainError).status).toBe(403);
    expect((fromPostgres({ message: "ERR_NOT_FOUND" }) as DomainError).status).toBe(404);
    expect(new DomainError("CONFLICT").status).toBe(409);
  });
});
