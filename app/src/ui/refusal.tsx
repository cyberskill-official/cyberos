// Plain language (T-PILOT01-09, REQ-UI-02, AC-55): a refusal says in one sentence what happened and what to do. When the server
// gives a reason, the sentence is that reason in plain words (its rule ids moved out) plus what to do, unless it already says
// (REMEDY); the code, the status and the server's message as written are shown only inside an expandable detail. One module for every screen.
import type { ReactNode } from "react";
import type { Resp } from "@/ui/outcomes";
import { isTeamCode, TEAM_CODES, teamClears } from "@/domain/team";
import { MODULE_CODE_TEXT, MODULES, moduleOffIn, moduleOffStatement } from "@/domain/modules";
import { CHANNEL_CODES } from "@/domain/channels";
import { entitlementIn, entitlementStatement } from "@/domain/entitlement";

/** Per error code the API returns (architecture §3: DomainError codes, plus INTERNAL from the route layer): what happened, used
 *  only when the server gave no message, and what to do. */
const SENTENCE: Record<string, [string, string]> = {
  UNAUTHENTICATED: ["Your session ended", "sign in again, then do this again"],
  FORBIDDEN: ["Your role does not allow this here", "ask the project's approver or your organization owner if you need it"],
  NOT_FOUND: ["The record was not found or you cannot see it", "reload the page and check the link"],
  CONFLICT: ["This clashes with the record's current state or a process rule", "reload the page, check what changed and try again"],
  STALE: ["The record changed since you opened it", "reload the page and act on the current version"],
  UNPROCESSABLE: ["Something entered was not accepted", "check the fields (the details say which) and try again"],
  UNAVAILABLE: ["The service is not available right now, for example during maintenance", "try again later"],
  INTERNAL: ["Something went wrong on the server", "try again, and tell your organization owner if it keeps happening"],
};
/** What to do after a server message, where it differs: a 422 at a gate is rarely about entered fields; a 403 reason names the
 *  role that may act, often not the approver or the admin. */
const AFTER_MESSAGE: Record<string, string> = { UNPROCESSABLE: "deal with what it names, then try again", FORBIDDEN: "ask someone whose role allows it if this needs doing" };
/** One remedy (review N2): a server message that already says what to do gets no second one. It does when one of its
 *  ";"-separated clauses starts with an imperative of this list, or when it says who acts on each ("… resolves each"). Every
 *  database refusal whose clause starts with one of these verbs is a remedy (checked against the schema snapshot); appoint,
 *  designate, give, hand over, revoke and switch are the end-of-admission refusals' (review round 4, L-1; give with revision v0.26.8). */
const REMEDY = /(?:^|;\s*)(?:appoint|ask|bind|cancel|check|designate|dry-run|give|hand off|hand over|name|record|reload|re-probe|revoke|sign in|switch|try|wait)\b|\b(?:resolves|acknowledges) each\b/i;
const FALLBACK: [string, string] = ["The request was refused", "try again, or ask your organization owner"];
const BY_STATUS: Record<number, string> = { 401: "UNAUTHENTICATED", 403: "FORBIDDEN", 404: "NOT_FOUND", 409: "CONFLICT", 412: "STALE", 422: "UNPROCESSABLE", 503: "UNAVAILABLE", 500: "INTERNAL" };
const str = (d: unknown, k: string): string | undefined =>
  d && typeof d === "object" && typeof (d as Record<string, unknown>)[k] === "string" ? (d as Record<string, string>)[k] : undefined;

/** The bare code of an answer's `reason`, or null. `kind` is the declaration: `team`, `module`, `god`, `core`, `sdd` or a route's
 *  qualifier. The API answers each declared code with its qualifier (`team:full`; spec REQ-UI-02, AC-92). A screen that compares a
 *  bare code removes the qualifier here. Then it never reads a code of one declaration as a code of another. */
export function codeOf(data: unknown, kind: string): string | null {
  const reason = str(data, "reason");
  return reason?.startsWith(`${kind}:`) ? reason.slice(kind.length + 1) : null;
}

/** The refusal of a write whose page shows an account that is not signed in now (403, `channel:person_changed`): nothing was written. */
export const personChanged = (r: { data?: unknown } | null): boolean => codeOf(r?.data, "channel") === "person_changed";

/** The conflict of a request id used again with another operation, another actor or other inputs (migration 0230; spec
 *  REQ-UI-03 (7), T-STATE02-08): the server recorded a first request under the id and refuses the changed one (409), so nothing is
 *  recorded twice. The answer names it with `conflict: "request_id_reused"`, read here, never from its words. */
export function idUsedAgain(r: { status?: number; data?: unknown } | null): boolean {
  return !!r && r.status === 409 && str(r.data, "conflict") === "request_id_reused";
}
/** What the screen says on that conflict (REQ-UI-03 (7), revision v0.38): the server already answered the first request, the changed
 *  request was not done, and a reload shows the current state. It never says "saved", because the first answer can be a refusal. */
export const ID_USED_AGAIN = "The server already answered your first request, and this changed request was not done; reload the page to see the current state.";

/** A success status (2xx) whose body did not arrive or cannot be read (api() leaves `data` null): the server may have recorded the
 *  act, but the screen does not know its answer. The intent stays in doubt and keeps its id (outcomes.ts intentIds), so a second
 *  press of the same form gets the first answer. intentSender gives such a result `ok: false`, so each screen's refusal branch
 *  shows these words (T-STATE02-08, review of 828bbf16a, H-2). */
export function resultUnknown(r: { ok?: boolean; status?: number; data?: unknown } | null): boolean {
  return !!r && typeof r.status === "number" && r.status >= 200 && r.status < 300 && (r.data === null || r.data === undefined);
}
/** What the screen says on that result (spec REQ-UI-03 (7), AC-93; revision v0.40). RESULT_UNKNOWN is for a form whose next press
 *  sends the same id: it asks only for that press, which gets the first answer. RESULT_UNKNOWN_RELOAD is for a call whose next press
 *  can be a new request (a stateful call, a promise call such as a key save, the cancel of an AI request): it asks only for a reload. */
export const RESULT_UNKNOWN = "The server's answer did not arrive in full, so the result is not known; press the button again.";
export const RESULT_UNKNOWN_RELOAD = "The server's answer did not arrive in full, so the result is not known; reload the page to see the current state.";

/** What to do after a refusal whose session ended (401), where the screen can say more than the default. The default makes no promise, and
 *  it is true on each screen, also in the application for macOS and iOS. A caller gives one of these with the option `ended`. */
const TEXT_STAYS = " What you typed stays here. In the application for macOS or iOS, copy your text, then open another page and sign in again";
/** Only for a caller that keeps the typed text and does not read the page again on a 401 (outcomes.ts pageStateMoved). */
export const ENDED_TEXT_KEPT = `sign in again in another tab, then press the button again.${TEXT_STAYS}`;
/** An upload starts when the person chooses a file, so there is no button. The other fields of the form keep their text. */
export const ENDED_FILE_AGAIN = `sign in again in another tab, then choose the file again.${TEXT_STAYS}`;
/** No control starts the work again: only a new read of the page shows its state. */
export const ENDED_RELOAD = "copy the text that you typed and want to keep, reload this page or open it again, and sign in again. The page then shows the current state";
/** A key field is empty after each send. */
export const ENDED_KEY_AGAIN = "sign in again, then type the key again, because this screen does not keep it";

/** What happened and what to do, in one sentence; never the code. `ended`: what to do after a 401, in place of the default. */
export function refusalSentence(r: Resp, ended?: string): string {
  if (!r || r.status === 0) return "The server could not be reached; check your connection and try again.";   // status 0: api() got no answer
  if (resultUnknown(r)) return r.reloadOnly ? RESULT_UNKNOWN_RELOAD : RESULT_UNKNOWN;
  if (idUsedAgain(r)) return ID_USED_AGAIN;
  // text that the person typed is only on this page now, so the sentence says to copy it. It is true also on a screen with no text
  if (personChanged(r)) return `${CHANNEL_CODES.person_changed.sentence} If you typed text here that you want to keep, copy it. ${CHANNEL_CODES.person_changed.clears}`;
  // a module refusal (`[module:<code>]` first in the message, REQ-MOD-03): its declared sentence and who clears it, read before the
  // team codes, which share the name not_owner; the code stays in the detail (DEC-248 clause 4)
  // an off module's refusal (`[module:<id>:off]`, code module_off, REQ-MOD-04): the module-off statement of the module the code names
  const off = moduleOffIn(str(r.data, "message"));
  if (off) return moduleOffStatement(off);
  // a module that is not entitled (`[entitlement:entitlement_missing]`, REQ-ENT-04; T-ENT01-03): the statement of the module and
  // the reason the message names; the code and the message's Detail part stay in the folded detail
  const ent = entitlementIn(str(r.data, "message"));
  const entModule = ent ? MODULES.find((m) => m.id === ent.module && m.switchable) : undefined;
  if (ent && entModule) return entitlementStatement(entModule, ent.reason);
  const mod = /^\[module:([a-z_]+)\]/.exec(str(r.data, "message") ?? "")?.[1];
  if (mod && Object.hasOwn(MODULE_CODE_TEXT, mod)) { const t = MODULE_CODE_TEXT[mod as keyof typeof MODULE_CODE_TEXT]; return `${t.sentence} ${t.clears}`; }
  // a team-size refusal: its declared sentence and who clears it; the code stays in the detail (REQ-TEAM-09). Read only when the
  // message carries that team code: a god or core refusal's reason may share the name (not_owner; review round 2, L-c)
  const team = codeOf(r.data, "team");
  if (isTeamCode(team) && (str(r.data, "message") ?? "").startsWith(`[team:${team}]`)) return `${TEAM_CODES[team].sentence} ${teamClears(team, str(r.data, "message"))}`;
  const code = str(r.data, "error"), key = code && SENTENCE[code] ? code : BY_STATUS[r.status] ?? "", [what, todo] = SENTENCE[key] ?? FALLBACK;
  const msg = str(r.data, "message"), own = msg && msg !== code ? plain(msg).text.trim().replace(/[\s.;:,]+$/, "") : "";
  // the server says "sign in again" too; the words here say what to do after it, so they stand in place of it
  const said = key === "UNAUTHENTICATED" ? own.replace(/;\s*sign in again$/i, "") : own;
  const next = key === "UNAUTHENTICATED" && ended ? ended : todo;
  if (!said) return `${what}; ${next}.`;
  return `${said[0].toUpperCase()}${said.slice(1)}${REMEDY.test(said) ? "" : `; ${AFTER_MESSAGE[key] ?? next}`}.`;
}

/** The attribute that marks a refusal's folded detail. */
export const REFUSAL_ATTR = "data-refusal";

/** The code, the HTTP status and the server's message, for the detail. */
export function refusalDetail(r: Resp): string | null {
  if (!r || r.status === 0 || resultUnknown(r)) return null;
  const code = str(r.data, "error"), msg = str(r.data, "message");
  return code ? `${code} (${r.status})${msg && msg !== code ? `: ${msg}` : ""}` : `HTTP ${r.status}`;
}

/** The refusal as shown: an optional lead ("Not saved: "), the sentence, an optional tail, and the detail folded away. `o.ended` says
 *  what to do when the session ended (the ENDED_ texts above). Render it in a <div> or
 *  <span> container, never in a <p> (a <details> cannot sit in a paragraph). */
export function refusal(r: Resp, lead = "", tail = "", o: { ended?: string } = {}): ReactNode {
  const d = refusalDetail(r);
  // the detail carries REFUSAL_ATTR, so a check (e2e/a11y.ts) finds a refusal by its mark, not by its wording (PR #350 review N-7)
  // an unknown result is not a refusal: the lead ("Not created: ") would say what the screen does not know
  return <>{resultUnknown(r) ? "" : lead}{refusalSentence(r, o.ended)}{tail}{d && <> <details {...{ [REFUSAL_ATTR]: "" }}><summary>Details</summary><code>{d}</code></details></>}</>;
}

// ---------- rule references in text written by the database (blockers, refusals shown as states) ----------
/** Process rules a screen names, in plain words (the identifier stays in the detail). */
/** Its keys cover override_rules(), the closed list (REQ-J05-09: each rule named in plain words, no two alike; tests/ui/override_rules). */
const RULES: Record<string, string> = { "C-10": "the readiness condition", "C-11": "the review by another member", "C-12": "evidence sufficiency",
  "C-26": "per-action authorization", "C-06-membership": "an admission or membership prerequisite" };
export const ruleName = (id: string): string => RULES[id] ?? "another process rule";
/** A finding's number as the database writes it ("F-3") in plain words. */
export const findingLabel = (code: string): string => code.replace(/^F-(\d+)$/, "Finding $1");

// Only the SDD process's own id shapes are moved: the constitution's C-nn (two digits, optional letter: C-05a), DEC-nnn, the
// baseline's D-0nn, U-nn, the spec's AC-nn, J-nn and REQ-…. A package's own ids (a criterion "C-1", "D-2", "AC-1", a task "T-1")
// stay as written; single digits are never a process id. Ceiling: a package id shaped exactly like a process id ("C-12") is moved.
const ID = /(?:C-\d{2}[a-z]?|DEC-\d{3}|D-0\d{2}|U-\d{2}|AC-\d{2}|J-\d{2}|REQ-[A-Z0-9][\w-]*)\b(?: [A-Z]\b)?/.source;
const PAREN = new RegExp(String.raw`\s*\(\s*${ID}(?:\s*[,;]\s*(?:and\s+)?${ID})*\s*\)`, "g");   // "(U-06, C-09)", "(AC-42)"
// bare ids: not AC-nn or J-nn, which a package may also use for its own criteria
const BARE = /\b(?:C-\d{2}[a-z]?|DEC-\d{3}|D-0\d{2}|U-\d{2})\b|\bREQ-[A-Z0-9][\w-]*/g;

/** The kinds of declared rule code: every prefix the migrations write and the routes' own (GOD_ROUTE_CODES). A test checks this
 *  list against both (review L-11 of N2). */
export const CODE_KINDS = ["team", "core", "god", "module", "entitlement", "sdd", "agent", "channel", "connector", "inference", "job"] as const;
const CODE_MARK = new RegExp(`\\[(${CODE_KINDS.join("|")}):([a-z_]+(?::off)?)\\]\\s*`, "g");

/** A server text with its rule references moved out: the plain text and the references. */
export function plain(text: string): { text: string; refs: string[] } {
  const refs: string[] = [];
  // F-n: only the two shapes the database writes ("raised F-n", "finding F-n"); a package's own F-n ids stay; no lookbehind, which older Safari cannot parse
  // a declared rule code (`[team:<code>]` in a gate's blocker list, REQ-TEAM-09; `[core:<code>]`, `[god:<code>]` and `[module:<code>]`
  // in a refusal's message, migration 0147, review round 1; `[entitlement:<code>]`, T-ENT01-03; every other prefix the migrations
  // declare, such as `[sdd:<code>]` in a stale decision's message, N2 e2e run; `[job:<code>]` of a route, review L-11) goes to the
  // detail; its sentence and who clears it stay
  const t = text.replace(CODE_MARK, (_m, k: string, c: string) => { refs.push(`${k}:${c}`); return ""; }).replace(/\b(raised |finding )F-(\d+)(?![\w-])/g, (_m, lead: string, n: string) => (lead === "finding " ? "" : lead) + "finding " + n).replace(/\b([Aa]) GOD (act|record)\b/g, (_m, a: string, w: string) => `${a}n override ${w}`).replace(/\bGOD (act|record)\b/g, "override $1").replace(/\b(grants or revokes|grant of|granted|grants) GOD\b/g, "$1 the override right").replace(/\bGOD override\b/g, "rule override").replace(/\bGOD holders?\b/g, "override-right holder").replace(/\bGOD\b/g, "override-right holder").replace(PAREN, (m) => { refs.push(m.trim().slice(1, -1).trim()); return ""; })
    .replace(BARE, (id) => { refs.push(id); return RULES[id] ?? "a process rule"; });
  return { text: t, refs };
}
/** A server text shown plainly, its rule references in a detail (inline; not inside a <p>). */
export function Plain({ text }: { text: string }) {
  const p = plain(text);
  return p.refs.length ? <>{p.text} <details className="app-inline-block"><summary>Rules</summary>{p.refs.join("; ")}</details></> : <>{p.text}</>;
}
