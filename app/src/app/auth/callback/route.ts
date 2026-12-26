// OAuth callback: exchanges the code for a session, writes the session cookies with the shared options and starts the
// server-signed last-use marker of the idle bound (T-SEC01-01, AC-37, DEC-072).
// First owner without SQL (T-DIST01-02; REQ-DIST-07, AC-DIST-08; ADR-009 Decision 4): after the users row exists, the first-owner
// step runs as the service role. While the installation has no S, the configured email's first verified sign-in is admitted as
// S, the decision recorded, and lands on the admin page, where the first project is created; every other sign-in is refused by
// the step, records nothing and continues as before. A failure of the step never blocks the sign-in.
// Owner recovery (T-OWNER01-02; REQ-DIST-15, AC-65): before that step, recover_owner moves the owner role to the person a pending
// owner recovery names, at their verified sign-in; any other sign-in gets the same answer and redirect as before.
// The address of a pending owner recovery (T-GOD03-02; revision v0.30, R22; migration 0203): when the users upsert fails because
// another users row holds the address, the callback calls recover_owner. In its one act, and only for the address that the pending
// recovery names, it moves the address off that row, makes the person's row, records a decision that names the moved row and
// completes the recovery. Every other sign-in fails as before.
// The sign-in domain (T-DIST01-01): Google's `hd` is only a hint, so an account outside GOOGLE_WORKSPACE_DOMAIN is signed out here,
// before any users row is written (PR #361 review low 4).
// Application shells (T-APPS01-01; REQ-APP-03, ADR-011 point 4): a sign-in started by /auth/shell/start (its challenge cookie is
// there) lands on the confirmation page /auth/shell/finish, after the first-owner and owner-recovery steps, instead of / or /admin.
// A pairing request that waited for this sign-in (T-CH01-06; domain/connectReturn.ts): the callback goes back to /connect/cli or
// /connect/mcp with it, also for S. A sign-in that fails goes back there too, with its reason: the address of the page then holds
// the request, and its sign-in link keeps it for the next try. Each answer removes the cookie, so the cookie never serves a second
// sign-in (review of 19a48b65f, M-1). The shell's sign-in comes first.
import { NextResponse } from "next/server";
import { authClient, bindingOf, parseCookieHeader, sessionCookieOptions, transitionClient } from "@/db/server";
import { CONNECT_RETURN_COOKIE, connectReturnPath } from "@/domain/connectReturn";
import { SHELL_CHALLENGE_COOKIE, wellFormed } from "@/domain/shellHandover";
import { firstOwner, recoverOwner } from "@/domain/membership";
import { InstallationConfigError, firstOwnerEmail, signInDomain } from "@/config/installation";

/** FIRST_OWNER_EMAIL when it is set and valid, else null (a malformed value is logged by name, never echoed). */
function configuredFirstOwner(): string | null {
  try { return firstOwnerEmail(); } catch (e) {
    if (!(e instanceof InstallationConfigError)) throw e;
    if (e.reason === "malformed") console.error("auth/callback:", e.message);
    return null;
  }
}
export async function GET(req: Request) {
  const url = new URL(req.url); const code = url.searchParams.get("code");
  const { supabase, withCookies, markUsed } = authClient(req);
  const cookie = (name: string) => parseCookieHeader(req.headers.get("cookie")).find((c) => c.name === name)?.value;
  const shell = wellFormed(cookie(SHELL_CHALLENGE_COOKIE)), request = shell ? null : connectReturnPath(cookie(CONNECT_RETURN_COOKIE));
  const to = (path: string) => {
    const res = withCookies(NextResponse.redirect(`${url.origin}${path}`));
    if (cookie(CONNECT_RETURN_COOKIE) !== undefined) res.cookies.set(CONNECT_RETURN_COOKIE, "", sessionCookieOptions(url.origin, { remove: true }));
    return res;
  };
  const refused = (reason: string) => to(request ? `${request}&signin=${reason}` : `/?signin=${reason}`);
  if (!code) return refused("missing-code");
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  const binding = data.session ? bindingOf(data.session) : null;
  if (error || !data.user || !binding) {
    // a session written without a usable binding would read as "expired" on the next page (W2): drop it here
    if (data.session) await supabase.auth.signOut({ scope: "local" });
    return refused("failed");
  }
  let domain: string;
  try { domain = signInDomain(); } catch (e) {
    if (!(e instanceof InstallationConfigError)) throw e;
    console.error("auth/callback:", e.message);
    await supabase.auth.signOut({ scope: "local" });   // this browser only, not the person's other devices
    return refused("not-configured");
  }
  const email = (data.user.email ?? "").trim().toLowerCase();
  if (email.slice(email.lastIndexOf("@") + 1) !== domain || !email.includes("@")) {
    await supabase.auth.signOut({ scope: "local" });   // this browser only, not the person's other devices
    return refused("wrong-domain");
  }
  // First sign-in creates the users row WITHOUT admission (admitted_at stays null until S admits — REQ-ACC-01).
  const service = transitionClient();
  const displayName: string | null = data.user.user_metadata?.full_name ?? null;
  let { error: upsertError } = await service.from("users").upsert({ id: data.user.id, email: data.user.email ?? "", display_name: displayName }, { onConflict: "id", ignoreDuplicates: true });
  // another users row holds the address: the recovery acts, in its one act, only when a pending owner recovery names it (0203).
  // Fixed words only.
  let recovered = false;
  if (upsertError?.code === "23505" && upsertError.message.includes("users_email_key")) {
    try {
      recovered = (await recoverOwner(service, { userId: data.user.id, displayName, requestId: crypto.randomUUID() })).status === "moved";
      if (recovered) upsertError = null;
    } catch { console.error("auth/callback: owner recovery step failed"); }
  }
  if (upsertError) {
    console.error("auth/callback: users upsert failed:", upsertError.message, "(is the public schema exposed in Data API settings?)");
    // signed out here, or the next request finds a session with no last-use marker and says it expired (2026-11 local review)
    await supabase.auth.signOut({ scope: "local" });
    return refused("users-row-failed");
  }
  let landing = "/";
  // Owner recovery (REQ-DIST-15, AC-65; migration 0111), before the ordinary step: the named person's verified sign-in takes the
  // owner role and lands on the admin page; every other sign-in gets `nothing` and continues exactly as before. Fixed words only.
  if (!recovered) {
    try { recovered = (await recoverOwner(service, { userId: data.user.id, requestId: crypto.randomUUID() })).status === "moved"; }
    catch { console.error("auth/callback: owner recovery step failed"); }
  }
  if (recovered) landing = "/admin";
  else try {
    const r = await firstOwner(service, { userId: data.user.id, requestId: crypto.randomUUID(), configuredEmail: configuredFirstOwner() });
    if (r.status === "admitted") landing = "/admin";
    // every refusal while no S exists, so the operator sees why the owner was not admitted. The cause "closed" (an S exists) is
    // the normal path and is not logged. The log names the code and its cause, fixed words from first_owner, never the email
    // (REC-AUDIT-005 db-gates-2#0; T-GOD02-04c).
    else if (!(r.reason === "god:not_owner" && r.cause === "closed")) {
      console.error(`auth/callback: first-owner step refused: ${r.reason}${r.reason === "god:not_owner" ? ` (${r.cause})` : ""}`);
    }
  } catch (e) {
    console.error("auth/callback: first-owner step failed:", (e as Error).message);
    // The database can commit the admission although its answer is lost. The next sign-in then answers "closed" and lands on "/".
    // Nothing tells the person that they are S. Read the role one more time. S lands on the admin page (pr364-review-lows N10).
    try { if ((await service.rpc("is_org_admin", { p_user: data.user.id })).data === true) landing = "/admin"; }
    catch { console.error("auth/callback: owner read after a failed first-owner step failed"); }
  }
  await markUsed(binding);
  return to(shell ? "/auth/shell/finish" : request ?? landing);
}
