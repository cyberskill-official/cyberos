// Fixed error taxonomy (architecture §3) so direct-request tests assert exact codes.
export class DomainError extends Error {
  constructor(public readonly code: "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "STALE" | "UNPROCESSABLE" | "UNAUTHENTICATED" | "UNAVAILABLE", message?: string) {
    super(message ?? code);
  }
  get status(): number {
    return { UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, STALE: 412, UNPROCESSABLE: 422, UNAVAILABLE: 503 }[this.code];
  }
}

/** Map Postgres raise-exception messages from the transition functions to domain errors. Only ERR_-tagged messages are client
 *  errors; anything else (a constraint, a cast, a missing relation, a server fault) is returned as a plain Error, which the route
 *  layer answers with 500 {error: INTERNAL} and logs server-side, so database text never reaches the client (REC-AUDIT-004 F-038).
 *  ERR_MAINTENANCE (recovery in progress, DEC-126, migration 0060) is checked first, as its message carries S's reason as written;
 *  it is answered 503 with that message. */
export function fromPostgres(err: { message?: string } | null): DomainError | Error {
  const m = err?.message ?? "";
  if (m.includes("ERR_MAINTENANCE")) return new DomainError("UNAVAILABLE", m.replace(/^.*?ERR_MAINTENANCE:?\s*/, ""));
  if (m.includes("ERR_FORBIDDEN")) return new DomainError("FORBIDDEN");
  if (m.includes("ERR_NOT_FOUND")) return new DomainError("NOT_FOUND");
  if (m.includes("ERR_CONFLICT")) return new DomainError("CONFLICT", m.replace(/^.*ERR_CONFLICT:?\s*/, ""));
  if (m.includes("ERR_STALE")) return new DomainError("STALE", m.replace(/^.*ERR_STALE:?\s*/, ""));
  if (m.includes("ERR_UNPROCESSABLE")) return new DomainError("UNPROCESSABLE", m.replace(/^.*ERR_UNPROCESSABLE:?\s*/, ""));
  return new Error(`database error: ${m || "unknown"}`);
}
