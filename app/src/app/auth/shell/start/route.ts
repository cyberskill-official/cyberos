// T-APPS01-01 — the shell's sign-in start (REQ-APP-03, AC-76; ADR-011 point 4). The shell opens this address in the system's web
// authentication session with the challenge of its verifier; the challenge is kept in an HttpOnly, SameSite=Lax cookie that lapses
// after 10 minutes, and the ordinary Google sign-in runs (/auth/signin, then /auth/callback, which lands on /auth/shell/finish while
// the cookie is there). A missing or malformed challenge starts nothing.
import { NextResponse } from "next/server";
import { sessionCookieOptions } from "@/db/server";
import { SHELL_CHALLENGE_COOKIE, SHELL_CHALLENGE_SECONDS, wellFormed } from "@/domain/shellHandover";
export async function GET(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const challenge = wellFormed(url.searchParams.get("challenge"));
  if (!challenge) return NextResponse.json({ error: "UNPROCESSABLE", message: "challenge must be the base64url SHA-256 of a 32-byte verifier" }, { status: 422, headers: { "cache-control": "no-store" } });
  const res = NextResponse.redirect(`${url.origin}/auth/signin`);
  res.cookies.set(SHELL_CHALLENGE_COOKIE, challenge, { ...sessionCookieOptions(url.origin), maxAge: SHELL_CHALLENGE_SECONDS });
  res.headers.set("cache-control", "no-store");
  return res;
}
