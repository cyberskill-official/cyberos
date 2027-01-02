// T-APPS01-01 — the confirmation page of the shell's sign-in (REQ-APP-03, AC-76; ADR-011 point 4). GET shows, in the system browser,
// the signed-in account and the installation: "Open SDD on this device as <account>". Only its click (POST, same origin) issues a
// hand-over code: the SHA-256 of a random 32-byte code is stored with the start's challenge (60 seconds, single use), the sign-in
// just made in this browser is ended, and the browser is sent to the fixed scheme with the code. Without the start's challenge
// cookie or a signed-in session within the idle bound nothing is issued. Every answer is HTML with `Cache-Control: no-store`; a
// refusal names its code (SHELL_FINISH_REFUSALS, DEC-248 (4)) and removes the start's challenge, so a later ordinary sign-in in this
// browser lands where it always did. The button is disabled once clicked (DEC-248 (5)): a second post would find the browser's
// session already ended and answer "not signed in" over the redirect that carries the code.
import { NextResponse } from "next/server";
import { authClient, checkSessionIdle, parseCookieHeader, sessionCookieOptions, transitionClient } from "@/db/server";
import { InstallationConfigError, organizationName } from "@/config/installation";
import { samePerson } from "@/domain/channels";
import { SHELL_CHALLENGE_COOKIE, SHELL_FINISH_REFUSALS, SHELL_SCHEME, codeHash, crossSite, isMaintenance, issueHandover, newCode, wellFormed,
  type ShellFinishRefusal } from "@/domain/shellHandover";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
function page(status: number, title: string, body: string) {
  return new NextResponse(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>`
    + `<main style="max-width:32rem;margin:3rem auto;padding:0 1rem;font-family:system-ui,sans-serif"><h1>${esc(title)}</h1>${body}</main></html>`,
    { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
function refusal(origin: string, code: ShellFinishRefusal) {
  const r = SHELL_FINISH_REFUSALS[code];
  const res = page(r.status, r.title, `<p role="alert" data-refusal="${code}">${esc(r.text)} (code: ${code})</p>`);
  res.cookies.set(SHELL_CHALLENGE_COOKIE, "", sessionCookieOptions(origin, { remove: true }));
  return res;
}
function installationName(): string {
  try { return organizationName(); } catch (e) { if (e instanceof InstallationConfigError) return ""; throw e; }
}
/** The request's CSP nonce, which the middleware put on the request (headers.ts), for the page's one inline script. */
const nonceOf = (req: Request) => /'nonce-([A-Za-z0-9+/=]+)'/.exec(req.headers.get("content-security-policy") ?? "")?.[1];

/** The start's challenge and the signed-in user (session within the idle bound, confirmed by Auth), or the refusal page. */
async function context(req: Request) {
  const auth = authClient(req);
  const cookies = parseCookieHeader(req.headers.get("cookie"));
  const challenge = wellFormed(cookies.find((c) => c.name === SHELL_CHALLENGE_COOKIE)?.value);
  if (!challenge) return refusal(auth.origin, "not-started");
  if ((await checkSessionIdle({ getAll: () => cookies })).state !== "active") return refusal(auth.origin, "not-signed-in");
  const { data } = await auth.supabase.auth.getUser();
  if (!data.user) return auth.withCookies(refusal(auth.origin, "not-signed-in"));
  return { auth, challenge, user: data.user };
}

export async function GET(req: Request): Promise<Response> {
  const c = await context(req);
  if (c instanceof Response) return c;
  const account = c.user.email ?? c.user.id; const name = installationName(); const nonce = nonceOf(req);
  const where = `${name ? `${esc(name)} at ` : ""}<strong>${esc(c.auth.origin)}</strong>`;
  return c.auth.withCookies(page(200, "Open SDD on this device", `<p>You are signed in as <strong>${esc(account)}</strong> to SDD of ${where}.</p>`
    + `<p>The application on this device asked to open SDD with this account. Continue only if you started that sign-in yourself.</p>`
    + `<form method="post" action="/auth/shell/finish"><input type="hidden" name="person" value="${esc(c.user.id)}"><button type="submit">Open SDD on this device as ${esc(account)}</button></form>`
    + (nonce ? `<script nonce="${esc(nonce)}">document.querySelector("form").addEventListener("submit",function(e){var b=e.target.querySelector("button");if(b.disabled){e.preventDefault();return;}setTimeout(function(){b.disabled=true;b.setAttribute("aria-busy","true");},0);});</script>` : "")));
}

export async function POST(req: Request): Promise<Response> {
  const origin = new URL(req.url).origin;
  if (crossSite(req, origin)) return page(SHELL_FINISH_REFUSALS["cross-site"].status, SHELL_FINISH_REFUSALS["cross-site"].title,
    `<p role="alert" data-refusal="cross-site">${esc(SHELL_FINISH_REFUSALS["cross-site"].text)} (code: cross-site)</p>`);   // nothing read, nothing removed
  const c = await context(req);
  if (c instanceof Response) return c;
  // the sign-in of a browser can change while the page is open: the click counts only for the account that the page named
  const person = await req.formData().then((f) => f.get("person"), () => null);
  if (!samePerson(person, c.user.id)) return c.auth.withCookies(refusal(origin, "person-changed"));
  const code = newCode();
  let issued: Awaited<ReturnType<typeof issueHandover>>;
  try { issued = await issueHandover(transitionClient(), { userId: c.user.id, challenge: c.challenge, codeHash: await codeHash(code) }); }
  catch (e) {
    if (!isMaintenance(e)) console.error("auth/shell/finish: issue failed:", (e as Error).message);
    return c.auth.withCookies(refusal(origin, isMaintenance(e) ? "maintenance" : "unavailable"));
  }
  if (issued.status !== "issued") return c.auth.withCookies(refusal(origin, "no-user-row"));   // core:user_row_missing, its only refusal
  // the sign-in made in this browser for the hand-over ends here (REQ-APP-03); the shell starts its own session at the exchange
  await c.auth.supabase.auth.signOut({ scope: "local" });
  c.auth.clearLastUse();
  const res = c.auth.withCookies(NextResponse.redirect(`${SHELL_SCHEME}://signed-in?code=${code}`, 303));
  res.cookies.set(SHELL_CHALLENGE_COOKIE, "", sessionCookieOptions(origin, { remove: true }));
  res.headers.set("cache-control", "no-store");
  return res;
}
