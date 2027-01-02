// Sign-in hand-over to the application shells (T-APPS01-01; REQ-APP-03, AC-76; ADR-011 point 4; migration 0120). The shell holds
// a verifier (32 random bytes) and sends its challenge (base64url of its SHA-256) to /auth/shell/start; the confirmation click on
// /auth/shell/finish stores the SHA-256 of a random 32-byte code with that challenge (60 seconds, single use) and sends the code to
// the fixed scheme below; /auth/shell/exchange takes code and verifier and starts the shell's own session. States and refusals are
// declared here once. The SQL functions answer each refusal's code (T-GOD02-04c, DEC-403); SHELL_REFUSAL_CODES maps each code to
// the screen's word here (tests/api/shell_handover.test.ts holds them equal).
import type { SupabaseClient } from "@supabase/supabase-js";
import { fromPostgres } from "./errors";

/** The shell's callback scheme, fixed in the server: the finish route redirects nowhere else (no open redirect). */
export const SHELL_SCHEME = "cyberos-sdd";
/** The challenge cookie set by /auth/shell/start: HttpOnly, SameSite=Lax, Secure but on localhost, 10 minutes. */
export const SHELL_CHALLENGE_COOKIE = "cyberos-shell-challenge";
export const SHELL_CHALLENGE_SECONDS = 10 * 60;
/** The life of a hand-over code. shell_handover_issue sets the same time (tests/api/shell_handover.test.ts holds them equal). */
export const SHELL_CODE_SECONDS = 60;
export const SHELL_HANDOVER_STATES = ["open", "used", "lapsed"] as const;
/** Every refusal of the exchange, by code; the sign-in screen shows the sentence (`?signin=shell-<code>`). */
export const SHELL_EXCHANGE_REFUSALS = {
  unknown: "That sign-in code is not known here. Sign in again from the application.",
  used: "That sign-in code was already used. Sign in again from the application.",
  lapsed: `That sign-in code lapsed after ${SHELL_CODE_SECONDS} seconds. Sign in again from the application.`,
  verifier: "That sign-in code does not belong to this application. Sign in again from the application.",
  maintenance: "This installation is in maintenance and read-only. Sign in again from the application when it ends.",
  failed: "The session could not be started. Sign in again from the application.",
} as const;
export type ShellRefusal = keyof typeof SHELL_EXCHANGE_REFUSALS;
/** The code shell_handover_take answers for each refusal, and the screen's word for it. An unknown code is a fact, declared not a
 *  rule; a used, lapsed or foreign code is on the never list, since no declared operation answers it (DEC-403). */
export const SHELL_REFUSAL_CODES = { "core:handover_unknown": "unknown", "core:handover_used": "used", "core:handover_expired": "lapsed",
  "core:handover_verifier": "verifier" } as const satisfies Record<string, ShellRefusal>;
export type ShellRefusalCode = keyof typeof SHELL_REFUSAL_CODES;
/** Every refusal of the confirmation page, by code (shown on the page with its code; `no-user-row` is the word for
 *  shell_handover_issue's core:user_row_missing). */
export const SHELL_FINISH_REFUSALS = {
  "not-started": { status: 400, title: "Sign-in not started here", text: `This sign-in was not started by the application, or it lapsed after ${SHELL_CHALLENGE_SECONDS / 60} minutes. Start it again from the application.` },
  "not-signed-in": { status: 401, title: "Not signed in", text: "Sign-in did not finish in this browser. Start it again from the application." },
  "cross-site": { status: 403, title: "Not confirmed", text: "This confirmation did not come from this installation's own page. Start the sign-in again from the application." },
  "person-changed": { status: 403, title: "Not confirmed", text: "The account that is signed in now is not the one that the page showed. Start the sign-in again from the application." },
  "no-user-row": { status: 409, title: "Not available", text: "Your account is not recorded on this installation yet. Sign in again from the application." },
  maintenance: { status: 503, title: "Not available", text: "This installation is in maintenance and read-only. Start the sign-in again when it ends." },
  unavailable: { status: 503, title: "Not available", text: "The sign-in could not be handed to the application now. Try again later." },
} as const;
export type ShellFinishRefusal = keyof typeof SHELL_FINISH_REFUSALS;
/** A thrown ERR_MAINTENANCE (fromPostgres maps it to UNAVAILABLE) is maintenance; anything else is a plain failure. */
export const isMaintenance = (e: unknown) => (e as { code?: string })?.code === "UNAVAILABLE";

const B64URL_32 = /^[A-Za-z0-9_-]{43}$/;   // 32 bytes, base64url without padding
/** A challenge or verifier as the shell sends it, else null. */
export const wellFormed = (v: unknown): string | null => (typeof v === "string" && B64URL_32.test(v) ? v : null);
// Web Crypto only: the middleware (edge runtime) and the sign-in screen import this module too
const b64url = (b: Uint8Array) => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256 = async (s: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
export const challengeOf = async (verifier: string) => b64url(await sha256(verifier));
export const codeHash = async (code: string) => [...await sha256(code)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const newCode = () => b64url(crypto.getRandomValues(new Uint8Array(32)));

async function call<T>(db: SupabaseClient, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw fromPostgres(error);
  return data as T;
}
export const issueHandover = (db: SupabaseClient, a: { userId: string; challenge: string; codeHash: string }) =>
  call<{ status: "issued"; expires_at: string } | { status: "refused"; reason: "core:user_row_missing" }>(db, "shell_handover_issue", { p_user: a.userId, p_challenge: a.challenge, p_code_hash: a.codeHash });
export const takeHandover = (db: SupabaseClient, a: { codeHash: string; challenge: string | null }) =>
  call<{ status: "taken"; user_id: string } | { status: "refused"; reason: ShellRefusalCode }>(db, "shell_handover_take", { p_code_hash: a.codeHash, p_challenge: a.challenge });

/** A post from another site (its Origin or Sec-Fetch-Site say so) is refused. The shell's own load of the exchange (WKWebView
 *  load of a URLRequest) carries `Origin: null` with `Sec-Fetch-Site: none`, which no page can send (a page's post says same-origin,
 *  same-site or cross-site), so that pair alone is let through besides the installation's own origin. */
export function crossSite(req: Request, origin: string): boolean {
  const o = req.headers.get("origin"); const site = req.headers.get("sec-fetch-site");
  if (site === "cross-site") return true;
  return !(o === null || o === origin || (o === "null" && site === "none"));
}
