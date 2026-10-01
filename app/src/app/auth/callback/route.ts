import { NextResponse } from "next/server";
import { authClient } from "@/db/server";
import { transitionClient } from "@/db/server";
export async function GET(req: Request) {
  const url = new URL(req.url); const code = url.searchParams.get("code");
  if (!code) return NextResponse.redirect(`${url.origin}/?signin=missing-code`);
  const supabase = await authClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(`${url.origin}/?signin=failed`);
  // First sign-in creates the users row WITHOUT admission (admitted_at stays null until S admits — REQ-ACC-01).
  await transitionClient().from("users").upsert({ id: data.user.id, email: data.user.email ?? "", display_name: data.user.user_metadata?.full_name ?? null }, { onConflict: "id", ignoreDuplicates: true });
  return NextResponse.redirect(`${url.origin}/`);
}
