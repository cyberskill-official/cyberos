// OAuth callback: exchanges the code for a session, writes the session cookies with the shared options and starts the
// server-signed last-use marker of the idle bound (T-SEC01-01, AC-37, DEC-072).
import { NextResponse } from "next/server";
import { authClient, bindingOf, transitionClient } from "@/db/server";
export async function GET(req: Request) {
  const url = new URL(req.url); const code = url.searchParams.get("code");
  const { supabase, withCookies, markUsed } = authClient(req);
  if (!code) return withCookies(NextResponse.redirect(`${url.origin}/?signin=missing-code`));
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  const binding = data.session ? bindingOf(data.session) : null;
  if (error || !data.user || !binding) return withCookies(NextResponse.redirect(`${url.origin}/?signin=failed`));
  // First sign-in creates the users row WITHOUT admission (admitted_at stays null until S admits — REQ-ACC-01).
  const { error: upsertError } = await transitionClient().from("users").upsert({ id: data.user.id, email: data.user.email ?? "", display_name: data.user.user_metadata?.full_name ?? null }, { onConflict: "id", ignoreDuplicates: true });
  if (upsertError) { console.error("auth/callback: users upsert failed:", upsertError.message, "(is the public schema exposed in Data API settings?)"); return withCookies(NextResponse.redirect(`${url.origin}/?signin=users-row-failed`)); }
  await markUsed(binding);
  return withCookies(NextResponse.redirect(`${url.origin}/`));
}
