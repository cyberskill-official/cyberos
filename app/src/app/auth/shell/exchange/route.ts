// T-APPS01-01 — the shell's exchange (REQ-APP-03, AC-76; ADR-011 point 4). The shell loads this address in its web view as a form
// POST of the code and its verifier. In one transaction the hand-over for the code is found, checked (open, not used, not lapsed)
// and its challenge compared with the verifier's, then marked used (shell_handover_take); a refusal is sent to the sign-in screen
// with its code (`?signin=shell-<code>`) and changes nothing. Then a new session is started for that user through the Auth admin
// API's one-time sign-in token, verified here on the server (no password, no new identity), and answered with the session cookies
// of REQ-SEC-01 and a redirect to /. A post from another site is refused before anything is read.
import { NextResponse } from "next/server";
import { authClient, bindingOf, transitionClient } from "@/db/server";
import { SHELL_REFUSAL_CODES, challengeOf, codeHash, crossSite, isMaintenance, takeHandover, wellFormed, type ShellRefusal } from "@/domain/shellHandover";

export async function POST(req: Request): Promise<Response> {
  const { supabase, origin, withCookies, markUsed } = authClient(req);
  const refuse = (reason: ShellRefusal) => {
    const res = withCookies(NextResponse.redirect(`${origin}/?signin=shell-${reason}`, 303));
    res.headers.set("cache-control", "no-store");
    return res;
  };
  if (crossSite(req, origin)) return new NextResponse("refused (code: cross-site): this post did not come from the application", { status: 403, headers: { "cache-control": "no-store" } });
  let form: FormData;
  try { form = await req.formData(); } catch { return refuse("unknown"); }
  const code = wellFormed(form.get("code"));
  if (!code) return refuse("unknown");
  const verifier = wellFormed(form.get("verifier"));
  const service = transitionClient();
  let taken: Awaited<ReturnType<typeof takeHandover>>;
  try { taken = await takeHandover(service, { codeHash: await codeHash(code), challenge: verifier ? await challengeOf(verifier) : null }); }
  catch (e) {
    if (isMaintenance(e)) return refuse("maintenance");
    console.error("auth/shell/exchange: take failed:", (e as Error).message); return refuse("failed");
  }
  if (taken.status !== "taken") return refuse(SHELL_REFUSAL_CODES[taken.reason]);

  // the code is used from here on; a failure below needs a new sign-in from the shell (fails closed)
  const { data: found } = await service.auth.admin.getUserById(taken.user_id);
  const email = found.user?.email;
  if (!email) return refuse("failed");
  const { data: link, error: linkError } = await service.auth.admin.generateLink({ type: "magiclink", email });
  if (linkError || link.user?.id !== taken.user_id || !link.properties?.hashed_token) return refuse("failed");
  const { data, error } = await supabase.auth.verifyOtp({ type: "magiclink", token_hash: link.properties.hashed_token });
  const binding = data.session ? bindingOf(data.session) : null;
  if (error || data.user?.id !== taken.user_id || !binding) {
    if (data.session) await supabase.auth.signOut({ scope: "local" });
    return refuse("failed");
  }
  await markUsed(binding);
  const res = withCookies(NextResponse.redirect(`${origin}/`, 303));
  res.headers.set("cache-control", "no-store");
  return res;
}
