// What the screens say about refusals and failures (spec section 13 states; REC-AUDIT-004 F-055 to F-061, F-097). Pure functions,
// shared by client components and server pages, so each state is tested without a browser. Refusals are worded by @/ui/refusal
// (T-PILOT01-09, AC-55): one sentence saying what to do, the code in a detail.
import type { ReactNode } from "react";
import { ENDED_TEXT_KEPT, idUsedAgain, personChanged, refusal, resultUnknown } from "@/ui/refusal";
import { PERSON_HEADER } from "@/domain/channels";
import type { InferenceAllowance } from "@/domain/inference";

// ---------- AI unavailable states (F-055) ----------
export type AiReason = "profile_unavailable" | "cap" | "paused" | null;

/** A refusal code of an AI request without its qualifier (REQ-UI-02). */
const bareAiReason = (reason: string | null | undefined): string | null | undefined =>
  reason === "sdd:ai_paused" ? "paused" : reason === "sdd:allowance_cap" ? "cap" : reason === "sdd:profile_unavailable" ? "profile_unavailable" : reason;

/** The reason sentence for a refused AI request: a job's stored reason, or the code a new request's answer names (sdd:ai_paused,
 *  sdd:allowance_cap, sdd:profile_unavailable; T-GOD02-04c). */
export function aiRefusalText(reason: AiReason | string, pausedReason: string | null): string | null {
  const r = bareAiReason(reason);
  if (r === "paused") return `AI assistance is paused by the project's approver${pausedReason ? `: ${pausedReason}` : " (no reason given)"}`;
  if (r === "cap") return "the shared allowance cap would be exceeded; wait for the next period, or ask the organization owner for a larger allowance";
  if (r === "profile_unavailable") return "no enabled profile is eligible for this project";
  return null;
}

/** A sentence with one period at its end: a pause reason that a person wrote can already end with one. */
export const fullStop = (sentence: string): string => (/[.!?]\s*$/.test(sentence) ? sentence.trimEnd() : `${sentence}.`);

/** The next step after a refused request and who takes it (REQ-UI-05 (5); ux01-evidence-nb NB-1): full sentences, after the sentence
 *  that says why the request was refused (aiRefusalText before it was sent, refusedText after). The banner of the page has its own
 *  "Missing step", but it can be older than the refusal. */
export function aiNextStep(reason: AiReason | string | null | undefined): string {
  const r = bareAiReason(reason);
  return r === "paused" ? " The project approver can resume AI assistance, in People and settings of the project."
    : r === "profile_unavailable" ? " The project approver chooses an enabled AI profile as the default, in People and settings of the project. If none is enabled, the organization owner enables one." : "";
}

/** The pause reason for a refused request's sentence: the one the refusal carries (create_inference_request, 0109), the reason in
 *  force when it was refused, null included; only a response logged before 0109, which has no such key, falls back to the reason
 *  the page read at load (REC-AUDIT-005 db-gates-2#5). */
export const refusalPausedReason = (r: { paused_reason?: string | null }, atLoad: string | null): string | null =>
  "paused_reason" in r ? (r.paused_reason ?? null) : atLoad;

/** The discovery screen's AI banner from the project's settings row and its profiles (project_profiles_view; null when that read
 *  failed). create_inference_request decides (inference_request_refusal, 0100/0105); this only mirrors its order for the request the
 *  screen sends, which names no profile so the project's default is used: paused first, then no enabled default profile. A failed
 *  profiles read is unavailable, never available (no silent fallback). The cap is not predicted: a request over it is refused and
 *  that refusal shown (REC-AUDIT-005 db-gates-2#4). */
export function discoveryAiState(settings: { ai_paused: boolean; paused_reason: string | null } | null,
  profiles: ReadonlyArray<{ is_default: boolean; enabled: boolean }> | null): { available: false; reason: string } | { available: true } {
  if (settings?.ai_paused) return { available: false, reason: aiRefusalText("paused", settings.paused_reason)! };
  if (!profiles?.some((p) => p.is_default && p.enabled)) return { available: false, reason: aiRefusalText("profile_unavailable", null)! };
  return { available: true };
}

// ---------- draft saves (F-097) ----------
export function saveOutcome<C = unknown>(r: Resp): { kind: "saved"; version: number } | { kind: "conflict"; conflict: C } | { kind: "message"; message: ReactNode } {
  const kept = " Your text is still here and kept in this tab.";
  if (!r) return { kind: "message", message: refusal(r, "Not saved: ", kept) };
  const d = r.data as Record<string, unknown> | null;
  if (r.status === 409 && d && d.status === "conflict") return { kind: "conflict", conflict: d as C };
  if (r.ok && d && typeof d.version === "number") return { kind: "saved", version: d.version };
  // on the page of another account the text stays in the box, and the tab keeps no copy (DraftEditor)
  return { kind: "message", message: refusal(r, "Not saved: ", personChanged(r) ? " Your text is still in the box." : kept) };
}

// ---------- context selections (F-061): a removal is not optimistic ----------
export function applyRemoval<S extends { id: string }>(selections: S[], id: string, r: Resp): { selections: S[]; message: ReactNode } {
  if (r?.ok) return { selections: selections.filter((x) => x.id !== id), message: "" };
  return { selections, message: refusal(r, "Not removed: ", " It is still part of the context.") };
}

// ---------- Gate 2 refusals (F-057): the same states as Gate 1 ----------
export type Gate2Refusal = { kind: "stale"; message: string; cited: string; current: string | null } | { kind: "decided"; message: string } | { kind: "message"; message: ReactNode };
export function gate2Refusal(r: Resp, cited: string, current: string | null): Gate2Refusal {
  if (r?.status === 412) return { kind: "stale", message: field(r.data, "message") ?? "the subject changed", cited, current };
  if (r?.status === 409 && !idUsedAgain(r)) {   // the conflict of a request id used again has its own words (T-STATE02-08)
    const d = r.data;
    return { kind: "decided", message: `Already decided: ${field(d, "verdict") ?? "decided"} by the project approver at ${field(d, "decided_at") ?? "an earlier time"}. Retries manufacture nothing.` };
  }
  return { kind: "message", message: refusal(r, "Not accepted: ", "", { ended: ENDED_TEXT_KEPT }) };
}

// ---------- responses the client must classify before rendering (F-056) ----------
/** A route response as the shared api() helper returns it. A request that got no answer is status 0 from api() itself, or null
 *  where a caller still wraps it in `.catch(() => null)`; @/ui/refusal words both the same way. `reloadOnly`: useAction sets it on
 *  a stateful call whose result is not known; the next press of that call can send a new id, so the screen asks only for a reload
 *  (refusalSentence). */
export type Resp = { ok: boolean; status: number; data: unknown; reloadOnly?: boolean } | null;
const field = (d: unknown, k: string): string | undefined => (d && typeof d === "object" && typeof (d as Record<string, unknown>)[k] === "string" ? (d as Record<string, string>)[k] : undefined);

/** A captured inference request body (202 queued, 402 cap, 423 unavailable, paused or ended) carries the request and the allowance. */
function isCaptured(d: unknown): boolean {
  if (!d || typeof d !== "object") return false;
  const o = d as Record<string, unknown>;
  return typeof o.request_sha256 === "string" && !!o.allowance && typeof o.allowance === "object";
}

export function composeOutcome<T = unknown>(r: Resp): { kind: "result"; result: T } | { kind: "message"; message: ReactNode } {
  // the words for a session that ended say that the text stays, so the tail is not necessary there
  const message = refusal(r, "Not sent: ", r?.status === 401 ? "" : " Your text is still here.", { ended: ENDED_TEXT_KEPT });
  if (!r) return { kind: "message", message };
  if (r.status === 409 && !idUsedAgain(r)) return { kind: "message", message: "An AI request for this conversation is already waiting or running." };
  if ([202, 402, 423].includes(r.status) && isCaptured(r.data)) return { kind: "result", result: r.data as T };
  return { kind: "message", message };
}

/** Did the server record an AI request under its request id? A success, or a refusal it captured (402 cap, 423 paused or no key:
 *  composeOutcome shows it as a result). Then the intent ends, and the next click sends a new request (REC-AUDIT-006 H-1, R2-L3). */
export const inferenceSettled = (r: Resp): boolean => !!r && (r.ok || composeOutcome(r).kind === "result");

/** The draft "Start discovery" uses: the one picked if it is still listed, else the first listed (j02-draft-selector:
 *  the selection was set once from the first render, so a draft created afterwards left the button disabled). */
export function selectedDraft(picked: string, drafts: ReadonlyArray<{ id: string }>): string {
  return drafts.some((d) => d.id === picked) ? picked : (drafts[0]?.id ?? "");
}

/** "Apply to draft" is off while an apply is in flight (REC-AUDIT-004 F-090 residual: a double click proposed and applied twice
 *  on one base version, so the second apply recorded a conflict version) and while there is nothing to apply. */
export const applyDisabled = (pending: boolean, proposal: string): boolean => pending || !proposal.trim();

/** One request id per intent: a retry of the same intent (same key) reuses the id, so the server's request-id replay answers it
 *  instead of storing it twice; a changed intent gets a new id (review round 1: Record proof made a new id per click). */
export const intentRequest = (prev: { key: string; id: string } | null, key: string, fresh: () => string): { key: string; id: string } =>
  prev && prev.key === key ? prev : { key, id: fresh() };

/** Did the request get no answer that the screen can read? No answer (status 0), a server error (5xx), or a success whose body
 *  did not arrive in full (resultUnknown). The server may have recorded the request (T-STATE02-08, review of 828bbf16a, H-2). */
export const noAnswer = (r: { ok?: boolean; status?: number; data?: unknown } | null): boolean =>
  !r || typeof r.status !== "number" || r.status === 0 || r.status >= 500 || resultUnknown(r);
/** The answer of a read, for a screen: a success whose body did not arrive in full gives `ok: false`, so the screen reads no null
 *  body and shows its refusal words (T-STATE02-08, review of 3892c33f5, L-3). */
export const readAnswer = <R extends { ok: boolean; status?: number; data?: unknown } | null>(r: R): R => (r?.ok && noAnswer(r) ? { ...r, ok: false } : r);

/** The refusals that the server stores under the request id and sends with an `error` (a STALE answer). Only codes that a screen
 *  can get are here. agent:runner_spend_refused is stored too, but only the runner CLI gets it, so no screen needs it. */
export const STORED_REFUSAL_CODES: readonly string[] = ["god:statement_stale", "god:secret_in_input", "agent:request_stale"];

/** Did the server store this refusal under the request id, so that the same id gives it again (REQ-UI-03 (7): "a success, or a
 *  refusal that the server stores under the id")? A stored refusal comes with a string `status` and no `error`, or with a `reason` of
 *  STORED_REFUSAL_CODES. A refusal that the server did not store comes with an `error` (a thrown refusal, or a route that adds
 *  `error`). tests/ui/stored_refusal.test.ts finds each stored refusal in the schema and holds this mark (T-STATE02-08, review of
 *  a64cd8a33, H-1). */
export function storedRefusal(r: { ok?: boolean; status?: number; data?: unknown } | null): boolean {
  if (!r || r.ok || noAnswer(r) || !r.data || typeof r.data !== "object") return false;
  const d = r.data as Record<string, unknown>;
  if (typeof d.status === "string" && d.error === undefined) return true;
  return typeof d.reason === "string" && STORED_REFUSAL_CODES.includes(d.reason);
}

/** An action area's request ids, one per intent (REC-AUDIT-005 db-delivery-2#5, review round 1): with one intent per area, A sent
 *  with no answer (but committed), then B succeeding, gave the retry of A a new id and recorded it twice.
 *  `settle(key, id, r, own)` holds the rule of REQ-UI-03 (7) (T-STATE02-08, reviews of ee682482c H-2 and 828bbf16a H-1):
 *  - After a send with no answer (noAnswer), the intent is in doubt: the server may have recorded it.
 *  - No answer never ends an intent, also when the call gives its own `settled`.
 *  - An intent in doubt ends only on a success with a body, on a refusal that the server stored under the id (storedRefusal), on
 *    the conflict of an id used again, or on its own `settled`. Another refusal (401, 403, 422, 429 ...) says nothing about the
 *    first send, so the id stays for the next press.
 *  - An intent not in doubt ends on each answer that the screen received.
 *  - An answer for an id that is not the intent's id now (a late answer of an earlier send) changes nothing.
 *  The limit (review of 3892c33f5, L-5): two sends of one intent in flight at the same time have the same id. If the second gets a
 *  refusal first, the intent ends. Then the first gets no answer, and it is ignored. The next press gets a new id, and if the server
 *  recorded the first send, it records the act twice. The action buttons are disabled while their call is in flight, so they do
 *  not send one intent twice at the same time. The evidence file input of the delivery form stays enabled (REQ-UI-01: focus), so
 *  this order is possible there when the same file is picked again on the same row while its first send is in flight. */
export function intentIds(fresh: () => string) {
  const ids = new Map<string, string>(); const doubt = new Set<string>();
  const end = (key: string) => { ids.delete(key); doubt.delete(key); };
  return {
    id: (key: string): string => { let id = ids.get(key); if (id === undefined) ids.set(key, (id = fresh())); return id; },
    settle: (key: string, id: string, r: { ok: boolean; status?: number; data?: unknown }, own?: (r: { ok: boolean; status?: number; data?: unknown }) => boolean) => {
      if (ids.get(key) !== id) return;   // the intent already ended, and a new id was given (review of a64cd8a33, L-3)
      if (idUsedAgain(r)) return end(key);
      if (noAnswer(r)) { doubt.add(key); return; }   // also with an own settled: no answer is never an end
      if (own ? own(r) : !doubt.has(key) || r.ok || storedRefusal(r)) end(key);
    },
  };
}

/** A request that an action sends: the route, its JSON body without the request id, and the method (POST when not given).
 *  `idIn: "query"` sends the request id in the query string, for a route that reads it there (a DELETE has no body).
 *  `settled(r)` says that the intent ends, in place of the rule of intentIds.settle (REC-AUDIT-006 review round 1, H-1). A call
 *  gives its own `settled` only to keep an intent across a chain (the propose step of discovery) or to keep the id after an answer
 *  that may change (a refused AI request that the server did not store). The conflict of an id used again always ends it.
 *  `version`: the version of the state that the screen showed when the person clicked. It is a part of the intent. A retry of
 *  the same intent sends the same id, so the server gives its first answer again (REQ-UI-03 (7)). A new version marks a new
 *  intent: the state that the screen showed has changed. useAction gives each call a default version (see announce.tsx defaultVersion).
 *  A call gives its own version only when one intent spans more than one success (a chain).
 *  `key`: what names the intent in place of the method, the route and the body: the act of one form (spec REQ-UI-03 (7);
 *  T-STATE02-08). A form keeps one request id for its act as intentIds.settle says, so after a lost
 *  answer a changed resend uses the same id, also when it names another target. A row of a list with its own button is its own
 *  form, so its key holds the row's id. The server compares the inputs of each request with those that it recorded for the id
 *  (migration 0230): the same inputs get its first answer; other inputs, when it recorded a request, get the conflict
 *  (idUsedAgain), which ends the intent, and the screen asks for a reload. When it recorded nothing, the changed request is
 *  recorded as usual. */
export type IntentCall = { url: string; body: Record<string, unknown>; method?: string; idIn?: "query";
  settled?: (r: { ok: boolean; status?: number; data?: unknown }) => boolean; version?: number | string; key?: string;
  /** The id of the person whom the page shows (PERSON_HEADER): the server refuses the write of another person. useIntentSend gives it. */ person?: string };

/** Sends each request with the request id of its intent (DEC-248 clause 5; REC-AUDIT-006 UI-1). The intent is the method, the
 *  route and the body (or `key` alone), and `version` when given. Two sends of one intent before an answer, or a retry after no
 *  answer or a server error, use the same id, so the server records the intent once and replays its answer. intentIds.settle
 *  says when the intent ends; then the next send is new. */
export function intentSender<R extends { ok: boolean }>(intents: ReturnType<typeof intentIds>, fetcher: (url: string, body?: unknown, method?: string, headers?: Record<string, string>) => Promise<R>) {
  return async (c: IntentCall): Promise<R> => {
    const key = JSON.stringify([...(c.key === undefined ? [c.method ?? "POST", c.url, c.body] : ["key", c.key]), ...(c.version === undefined ? [] : [c.version])]);
    const id = intents.id(key);
    const named: [Record<string, string>] | [] = c.person ? [{ [PERSON_HEADER]: c.person }] : [];
    const r = c.idIn === "query"
      ? await fetcher(`${c.url}${c.url.includes("?") ? "&" : "?"}requestId=${encodeURIComponent(id)}`, undefined, c.method ?? "POST", ...named)
      : await fetcher(c.url, { ...c.body, requestId: id }, c.method ?? "POST", ...named);
    // the rule of intentIds.settle: in doubt after no answer; the conflict ends the intent (T-STATE02-08)
    intents.settle(key, id, r as unknown as { ok: boolean; status?: number; data?: unknown }, c.settled);
    // a success whose body cannot be read is no success for the screen: `ok: false` sends each caller to its refusal branch, which
    // shows RESULT_UNKNOWN, and no caller reads a null body after `ok` (review of 828bbf16a, H-2)
    return resultUnknown(r as unknown as { status?: number; data?: unknown }) ? { ...r, ok: false } : r;
  };
}

/** A version's acceptance blockers split into the out-of-scope ones (AC-29), which no GOD override stands in for (C-32;
 *  gate2_accept refuses them before any cited override, 0076), and the rest, which a C-12 override may. delivery_view gives the
 *  scope blockers as their own field (0079), so nothing is recognized by the wording of a message (release-readiness-lows). */
export function splitBlockers(acceptance: readonly string[], scope: readonly string[]): { scope: string[]; evidence: string[] } {
  const s = new Set(scope);
  return { scope: [...scope], evidence: acceptance.filter((b) => !s.has(b)) };
}

/** Same reading as the database's units_overlap: the same path, or one contains the other. */
export const overlap = (a: string, b: string): boolean => {
  const x = a.trim().replace(/\/+$/, ""), y = b.trim().replace(/\/+$/, "");
  return x === y || x.startsWith(`${y}/`) || y.startsWith(`${x}/`);
};

// the whitespace the database's trim_commit removes around a commit (0081): JavaScript's \s plus the zero-width characters
const EDGE_SPACE = /^[\s\u00a0\u1680\u180e\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+|[\s\u00a0\u1680\u180e\u2000-\u200d\u2028\u2029\u202f\u205f\u2060\u3000\ufeff]+$/g;

/** A commit as DEC-135 compares a named run's with the delivered version's (norm_commit, 0081): any edge whitespace trimmed, lower case. */
export const normCommit = (c: string | null | undefined): string => (c ?? "").replace(EDGE_SPACE, "").toLowerCase();

/** same_commit (0079, 0081): equal after normCommit, or both hexadecimal of 7 to 64 characters and one a prefix of the other. */
export function sameCommit(a: string | null | undefined, b: string | null | undefined): boolean {
  if (a == null || b == null) return false;
  const x = normCommit(a), y = normCommit(b), hex = /^[0-9a-f]{7,64}$/;
  return x === y || (hex.test(x) && hex.test(y) && (x.startsWith(y) || y.startsWith(x)));
}

/** How the delivery page labels a run of the delivered output: only a named run can be cited (DEC-133). */
export const runStanding = (r: { id: string; named: boolean }, citedRunId: string | null | undefined): "named" | "cited" | "unnamed" =>
  r.named ? "named" : citedRunId === r.id ? "cited" : "unnamed";

/** The runs the approver must still acknowledge before accepting (DEC-136, 0082): uncounted out-of-scope runs not yet ticked. */
export const unacknowledged = (runs: readonly { id: string; to_acknowledge: boolean }[], acked: readonly string[]): string[] =>
  runs.filter((r) => r.to_acknowledge && !acked.includes(r.id)).map((r) => r.id);

/** Whether the page warns that no run can be cited: none of the listed runs is named, though some may match by prefix. */
export const noNamedRun = (runs: readonly { named: boolean }[]): boolean => !runs.some((r) => r.named);

/** A run as delivery_generated_scope lists it (0026, 0079). */
export type ScopeRun = { id: string; contract_id: string; contract_sha256: string; kind: string; output_commit: string | null; outputs: string[];
  all_checks_passed: boolean; source_matches: boolean; named: boolean; to_acknowledge: boolean; recorded_by: string; out_of_scope_tasks: string[];
  assessment: { verdict: string; assessor: string; at: string } | null };

/** A run in a sentence or an option: its kind and who recorded it, never its identifier (REQ-UI-05 (4); ux01-04-review-lows). */
/** A run's name. The database's run_name (0224) gives the same words, and "a removed account" when the recorder's account is gone
 *  (the views give null then). tests/exports.test.ts compares the two (placedRun of batch N2 and run_name of batch D2). */
export const runName = (r: { kind: string; recorded_by: string | null }) => `${r.kind} run recorded by ${r.recorded_by ?? "a removed account"}`;
/** A run in a list: its place number first, then its name (review M-4 and L-3 of N2), so runs of the same kind and recorder differ.
 *  A run with no place (null) has its name only. On the delivery page the place is the run's place in generated_scope.runs: the
 *  runs of the delivered output, in the order of run_name. A named run of another output is not in that list, and run_name gives
 *  it no number. So the screen gives it no number either, and the screen and the database give one name to each run. */
export const placedRun = (r: { kind: string; recorded_by: string | null }, i: number | null) => (i === null ? runName(r) : `${i + 1}. ${runName(r)}`);
/** One number for each run of a version (review R-2 of N2): its place in the first list, then the runs of the later lists that are
 *  not in it. A run in none of the lists has no number (null). Every list and sentence of one screen uses this number. The delivery
 *  page and its review panel number generated_scope.runs only. The submit form starts from its own list, newest first. */
export function runPlaces(...lists: Array<Array<{ id: string }>>): (id: string) => number | null {
  const m = new Map<string, number>();
  for (const l of lists) for (const r of l) if (!m.has(r.id)) m.set(r.id, m.size);
  return (id) => m.get(id) ?? null;
}
/** One regeneration run offered for the proof: its place in the list, what recorded it, its output and its assessment. */
export const runOption = (r: Pick<ScopeRun, "kind" | "recorded_by" | "output_commit" | "assessment">, i: number | null) =>
  `${placedRun(r, i)} → ${r.output_commit ?? "no output commit"}${r.assessment ? ` (${r.assessment.verdict})` : " (unassessed)"}`;
/** What the generated-scope proof would refuse for the attached contract and run, so the approver sees it before deciding
 *  (release-readiness-lows: with both attached the panel treated the proof as present even when it would fail). Mirrors
 *  generated_scope_proof and gate2_accept's run checks (0026, 0079); the database decides. */
export function proofBlockers(o: { changed: readonly string[]; contract: { id: string; contract_sha256: string } | null; run: ScopeRun | null; outputRef: string }): string[] {
  if (!o.contract) return ["no generation manifest is attached"];
  // a version cites only a run it names (DEC-133): a run recorded for this output but not named needs a new version that names it
  if (!o.run) return [`no regeneration run is attached for the delivered output ${o.outputRef} (only a run this version names can be cited; a new version can name one)`];
  const r = o.run; const out: string[] = [];
  if (!r.named) out.push("the run is not one this version names");
  if (r.contract_id !== o.contract.id || r.contract_sha256 !== o.contract.contract_sha256) out.push("the run used another generation contract than the attached manifest");
  if (!r.source_matches) out.push("the run did not start from the approved revision");
  if (normCommit(r.output_commit) !== normCommit(o.outputRef)) out.push(`the run is for another output (${r.output_commit ?? "none"})`);
  // each changed unit once, trimmed like the database's array_agg(distinct btrim(x))
  else for (const u of [...new Set(o.changed.map((c) => c.replace(/^ +| +$/g, "")))]) if (!r.outputs.some((x) => overlap(x, u))) out.push(`code-only patch: ${u} changed but the run did not produce it`);
  if (!r.all_checks_passed) out.push("not every approved deciding check of the run passed");
  if (!r.assessment) out.push("the run's checks lack an independent assessment by the evidence reviewer");
  else if (r.assessment.verdict !== "pass") out.push("the independent assessment of the run failed");
  return out;
}

/** The budget sentence of the discovery screen, from the allowance of a result. It names all runners' spending of the period when
 *  the result gives it (REQ-RUN-04: the runners' spending counts against the shared budget). */
export function allowanceWords(a: InferenceAllowance): string {
  const runners = a.runner_usd !== undefined ? `, runners USD ${a.runner_usd}` : "";
  return `Cap USD ${a.cap_usd}, resets ${a.reset_period}; reserved USD ${a.reserved_usd}, settled USD ${a.settled_usd}${runners} this period.`;
}
/** True when the storage PUT of an upload put the bytes in place (T-STATE02-02 review rounds 2 and 3). The upload address is the
 *  staged upload's own path (project, SHA-256, upload id). The PUT does not overwrite (`x-upsert: false`). A 409 means that the
 *  bytes are at the path. The bind measures them. So after a 409 the form goes on to bind. */
export const putStored = (r: { ok: boolean; status: number }) => r.ok || r.status === 409;

/** The codes of a refusal that is only about the input: the form shows the state correctly, and the person corrects the form. Each
 *  code of the declarations that is not here tells of the state (tests/ui/refused_controls.test.ts names the side of each code). */
export const INPUT_CODES: readonly string[] = ["channel:person_changed", "core:catalog_entry_incomplete", "core:estimate_not_cloud", "core:evaluation_missing", "core:input_shape",
  "core:member_keys_cloud_only", "core:tier_not_allowed", "core:workstation_route_local", "core:workstation_runtime", "god:standing_statement_missing",
  "god:statement_not_for_person", "sdd:input_shape", "sdd:provenance_missing"];
/** Whether the page is read again after a refusal (DEC-248 clause 4). The answer is yes for each refusal of the server, except those
 *  below. A read too many does no harm, because typed text stays while the person can still use the page. A read too few leaves a false
 *  state on the screen. So a code that nobody named here, or a refusal with no code, reads the page again. The exceptions:
 *  - A code of INPUT_CODES, and a request id used again (409): they say nothing of the state.
 *  - 401, the session ended. The new page would be the sign-in screen, and the typed text would be lost. A form that
 *    keeps its text says so, and says how to go on (ui/refusal.tsx ENDED_TEXT_KEPT). Each other refusal says only: sign in again.
 *  - The account of the browser changed (channel:person_changed in INPUT_CODES). The new page would be of that account, and the typed text would be lost.
 *  - No answer that the screen can read (noAnswer: also a fault of the server, 5xx). It is not a refusal. One 503 is a refusal: a maintenance window is open. */
export const pageStateMoved = (r: { status?: number; data?: unknown } | null): boolean => {
  if (!r || idUsedAgain(r) || r.status === 401) return false;
  const reason = (r.data as { reason?: unknown } | null | undefined)?.reason;
  if (typeof reason === "string" && INPUT_CODES.includes(reason)) return false;
  return reason === "core:maintenance" || !noAnswer(r);
};
/** The person chosen in a list, or none when the list of the page as it is read again does not hold that person. The form then asks for
 *  a choice, so it never sends a person whom nobody chose. */
export const stillListed = (chosen: string, people: ReadonlyArray<{ user_id: string }>): string => (people.some((p) => p.user_id === chosen) ? chosen : "");
