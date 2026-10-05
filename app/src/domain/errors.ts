// Fixed error taxonomy (architecture §3) so direct-request tests assert exact codes.
export class DomainError extends Error {
  constructor(public readonly code: "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "STALE" | "UNPROCESSABLE" | "UNAUTHENTICATED", message?: string) {
    super(message ?? code);
  }
  get status(): number {
    return { UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, STALE: 412, UNPROCESSABLE: 422 }[this.code];
  }
}

/** Map Postgres raise-exception messages from the transition functions to domain errors. */
export function fromPostgres(err: { message?: string } | null): DomainError {
  const m = err?.message ?? "";
  if (m.includes("ERR_FORBIDDEN")) return new DomainError("FORBIDDEN");
  if (m.includes("ERR_NOT_FOUND")) return new DomainError("NOT_FOUND");
  if (m.includes("ERR_CONFLICT")) return new DomainError("CONFLICT", m.replace(/^.*ERR_CONFLICT:?\s*/, ""));
  if (m.includes("ERR_STALE")) return new DomainError("STALE", m.replace(/^.*ERR_STALE:?\s*/, ""));
  return new DomainError("UNPROCESSABLE", m.replace(/^.*ERR_UNPROCESSABLE:?\s*/, ""));
}
