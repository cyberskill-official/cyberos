// Plain language (T-PILOT01-09, REQ-UI-02, AC-55): a refusal says in one sentence what happened and what to do; its code and the
// server's own message (which may name process rules) are shown only inside an expandable detail. One module for every screen.
import type { ReactNode } from "react";
import type { Resp } from "@/ui/outcomes";

/** One sentence per error code the API returns (architecture §3: DomainError codes, plus INTERNAL from the route layer). */
const SENTENCE: Record<string, string> = {
  UNAUTHENTICATED: "Your session has ended; sign in again and repeat the action.",
  FORBIDDEN: "Your role does not allow this here; ask the project's approver or your organization admin if you need it.",
  NOT_FOUND: "The record was not found or you cannot see it; reload the page and check the link.",
  CONFLICT: "This clashes with the record's current state or a process rule; reload the page, check what changed and try again.",
  STALE: "The record changed since you opened it; reload the page and act on the current version.",
  UNPROCESSABLE: "Something entered was not accepted; check the fields (the details say which) and try again.",
  UNAVAILABLE: "The service is not available right now, for example during maintenance; try again later.",
  INTERNAL: "Something went wrong on the server; try again, and tell your organization admin if it keeps happening.",
};
const BY_STATUS: Record<number, string> = { 401: "UNAUTHENTICATED", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT", 412: "STALE", 422: "UNPROCESSABLE", 503: "UNAVAILABLE", 500: "INTERNAL" };
const str = (d: unknown, k: string): string | undefined =>
  d && typeof d === "object" && typeof (d as Record<string, unknown>)[k] === "string" ? (d as Record<string, string>)[k] : undefined;

/** What happened and what to do, in one sentence; never the code. */
export function refusalSentence(r: Resp): string {
  if (!r) return "The server could not be reached; check your connection and try again.";
  return SENTENCE[str(r.data, "error") ?? ""] ?? SENTENCE[BY_STATUS[r.status] ?? ""] ?? "The request was refused; try again, or ask your organization admin.";
}

/** The code, the HTTP status and the server's message, for the detail. */
export function refusalDetail(r: Resp): string | null {
  if (!r) return null;
  const code = str(r.data, "error"), msg = str(r.data, "message");
  return code ? `${code} (${r.status})${msg && msg !== code ? `: ${msg}` : ""}` : `HTTP ${r.status}`;
}

/** The refusal as shown: an optional lead ("Not saved: "), the sentence, and the detail folded away. Render it in a <div> or
 *  <span> container, never in a <p> (a <details> cannot sit in a paragraph). */
export function refusal(r: Resp, lead = "", tail = ""): ReactNode {
  const d = refusalDetail(r);
  return <>{lead}{refusalSentence(r)}{tail}{d && <> <details><summary>Details</summary><code>{d}</code></details></>}</>;
}

// ---------- rule references in text written by the database (blockers, refusals shown as states) ----------
/** Process rules a screen names, in plain words (the identifier stays in the detail). */
const RULES: Record<string, string> = { "C-10": "the readiness condition", "C-11": "the review by another member", "C-12": "evidence sufficiency" };
export const ruleName = (id: string): string => RULES[id] ?? "another process rule";
/** A finding's number as the database writes it ("F-3") in plain words. */
export const findingLabel = (code: string): string => code.replace(/^F-(\d+)$/, "Finding $1");

const ID = String.raw`(?:C|DEC|AC|U|D|J|REQ)-[\w-]+(?: [A-Z])?`;
const PAREN = new RegExp(String.raw`\s*\(\s*${ID}(?:\s*[,;]\s*(?:and\s+)?${ID})*\s*\)`, "g");   // "(U-06, C-09)", "(AC-42)"
// bare rule ids only: a bare "AC-01" or "T-1" may be the user's own criterion or task id, which stays as written
const BARE = /\b(?:C|DEC|U|D)-\d+[a-z]?\b|\bREQ-[A-Z0-9][\w-]*/g;

/** A server text with its rule references moved out: the plain text and the references. */
export function plain(text: string): { text: string; refs: string[] } {
  const refs: string[] = [];
  const t = text.replace(/\bfinding F-(\d+)\b/g, "finding $1").replace(PAREN, (m) => { refs.push(m.trim().slice(1, -1).trim()); return ""; })
    .replace(BARE, (id) => { refs.push(id); return RULES[id] ?? "a process rule"; });
  return { text: t, refs };
}
/** A server text shown plainly, its rule references in a detail (inline; not inside a <p>). */
export function Plain({ text }: { text: string }) {
  const p = plain(text);
  return p.refs.length ? <>{p.text} <details style={{ display: "inline-block" }}><summary>Rules</summary>{p.refs.join("; ")}</details></> : <>{p.text}</>;
}
