import { NextResponse } from "next/server";
import { authClient } from "@/db/server";
export async function GET(req: Request) {
  const supabase = await authClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(`${new URL(req.url).origin}/`);
}
