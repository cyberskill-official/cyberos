// OAuth callback: exchanges the code for a session, writes the session cookies with the shared options and starts the
// server-signed last-use marker of the idle bound (T-SEC01-01, AC-37, DEC-072).
// First owner without SQL (T-DIST01-02; REQ-DIST-07, AC-DIST-08; ADR-009 Decision 4): after the users row exists, the first-owner
// step runs as the service role. While the installation has no S, the configured email's first verified sign-in is admitted as
// S, the decision recorded, and lands on the admin page, where the first project is created; every other sign-in is refused by
// the step, records nothing and continues as before. A failure of the step never blocks the sign-in.
import { NextResponse } from "next/server";
import { authClient, bindingOf, transitionClient } from "@/db/server";
import { firstOwner } from "@/domain/membership";
export async function GET(req: Request) {
  const url = new URL(req.url); const code = url.searchParams.get("code");
  const { supabase, withCookies, markUsed } = authClient(req);
  if (!code) return withCookies(NextResponse.redirect(`${url.origin}/?signin=missing-code`));
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  const binding = data.session ? bindingOf(data.session) : null;
  if (error || !data.user || !binding) return withCookies(NextResponse.redirect(`${url.origin}/?signin=failed`));
  // First sign-in creates the users row WITHOUT admission (admitted_at stays null until S admits — REQ-ACC-01).
  const service = transitionClient();
  const { error: upsertError } = await service.from("users").upsert({ id: data.user.id, email: data.user.email ?? "", display_name: data.user.user_metadata?.full_name ?? null }, { onConflict: "id", ignoreDuplicates: true });
  if (upsertError) { console.error("auth/callback: users upsert failed:", upsertError.message, "(is the public schema exposed in Data API settings?)"); return withCookies(NextResponse.redirect(`${url.origin}/?signin=users-row-failed`)); }
  let landing = "/";
  try {
    const r = await firstOwner(service, { userId: data.user.id, requestId: crypto.randomUUID() });
    if (r.status === "admitted") landing = "/admin";
  } catch (e) { console.error("auth/callback: first-owner step failed:", (e as Error).message); }
  await markUsed(binding);
  return withCookies(NextResponse.redirect(`${url.origin}${landing}`));
}
