// Shared route plumbing: authenticated actor, JSON body, fixed error responses (architecture §3).
import { NextResponse } from "next/server";
import { currentUserId } from "@/db/server";
import { DomainError } from "@/domain/errors";

export async function actor(): Promise<string> {
  const id = await currentUserId();
  if (!id) throw new DomainError("UNAUTHENTICATED");
  return id;
}
export async function json(req: Request): Promise<Record<string, unknown>> {
  const b = await req.json().catch(() => null);
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new DomainError("UNPROCESSABLE", "body must be a JSON object");
  return b as Record<string, unknown>;
}
export function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  return fn().catch((e: unknown) => {
    if (e instanceof DomainError) return NextResponse.json({ error: e.code, message: e.message }, { status: e.status });
    console.error(e);
    return NextResponse.json({ error: "INTERNAL" }, { status: 500 });
  });
}
