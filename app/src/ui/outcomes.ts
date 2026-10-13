// What the screens say about refusals and failures (spec section 13 states; REC-AUDIT-004 F-055 to F-061, F-097). Pure functions,
// shared by client components and server pages, so each state is tested without a browser.

// ---------- AI unavailable states (F-055) ----------
export type AiReason = "profile_unavailable" | "cap" | "paused" | null;
const NO_PROFILE = "no evaluated profile is enabled for this project (shared cap USD 0)";

/** The reason sentence for a refused AI request. */
export function aiRefusalText(reason: AiReason | string, pausedReason: string | null): string | null {
  if (reason === "paused") return `AI assistance is paused by the project's approver${pausedReason ? `: ${pausedReason}` : " (no reason given)"}`;
  if (reason === "cap") return "the shared allowance cap would be exceeded";
  if (reason === "profile_unavailable") return "no enabled profile is eligible for this project";
  return null;
}

/** The discovery screen's AI banner from the project's settings row (no profile is enabled in this wave: DEC-021, ADR-005). */
export function discoveryAiState(settings: { ai_paused: boolean; paused_reason: string | null } | null): { available: false; reason: string } {
  if (settings?.ai_paused) return { available: false, reason: aiRefusalText("paused", settings.paused_reason)! };
  return { available: false, reason: NO_PROFILE };
}

// ---------- draft saves (F-097) ----------
/** Session-storage key of a draft's unsaved text (this browser tab only; cleared by a successful save). */
export const unsavedKey = (draftId: string) => `cyberos:draft:${draftId}:unsaved`;
export function saveOutcome<C = unknown>(r: Resp): { kind: "saved"; version: number } | { kind: "conflict"; conflict: C } | { kind: "message"; message: string } {
  const kept = "Your text is still here and kept in this tab.";
  if (!r) return { kind: "message", message: `Not saved: network error. ${kept}` };
  const d = r.data as Record<string, unknown> | null;
  if (r.status === 409 && d && d.status === "conflict") return { kind: "conflict", conflict: d as C };
  if (r.ok && d && typeof d.version === "number") return { kind: "saved", version: d.version };
  return { kind: "message", message: `Not saved (${r.status}): ${why(r)}. ${kept}` };
}

// ---------- context selections (F-061): a removal is not optimistic ----------
export function applyRemoval<S extends { id: string }>(selections: S[], id: string, r: Resp): { selections: S[]; message: string } {
  if (r?.ok) return { selections: selections.filter((x) => x.id !== id), message: "" };
  return { selections, message: `Not removed${r ? ` (${r.status})` : ""}: ${why(r)}; it is still part of the context` };
}

// ---------- Gate 2 refusals (F-057): the same states as Gate 1 ----------
export type Gate2Refusal = { kind: "stale"; message: string; cited: string; current: string | null } | { kind: "decided"; message: string } | { kind: "message"; message: string };
export function gate2Refusal(r: Resp, cited: string, current: string | null): Gate2Refusal {
  if (r?.status === 412) return { kind: "stale", message: field(r.data, "message") ?? "the subject changed", cited, current };
  if (r?.status === 409) {
    const d = r.data;
    return { kind: "decided", message: `Already decided: ${field(d, "verdict") ?? "decided"} by ${field(d, "actor_id") ?? "the approver"} at ${field(d, "decided_at") ?? "an earlier time"}. Retries manufacture nothing.` };
  }
  return { kind: "message", message: r ? `Refused (${r.status}): ${why(r)}` : "Not done: network error" };
}

// ---------- responses the client must classify before rendering (F-056) ----------
/** A route response as the shared api() helper returns it (null: the request itself failed). */
export type Resp = { ok: boolean; status: number; data: unknown } | null;
const field = (d: unknown, k: string): string | undefined => (d && typeof d === "object" && typeof (d as Record<string, unknown>)[k] === "string" ? (d as Record<string, string>)[k] : undefined);
/** The message of a refused route call: its domain message, else its error code. */
export const why = (r: Resp): string => (r ? field(r.data, "message") ?? field(r.data, "error") ?? "no response" : "network error");

/** A captured inference request body (202 queued, 402 cap, 423 unavailable or paused) carries the request and the allowance. */
function isCaptured(d: unknown): boolean {
  if (!d || typeof d !== "object") return false;
  const o = d as Record<string, unknown>;
  return typeof o.request_sha256 === "string" && !!o.allowance && typeof o.allowance === "object";
}

export function composeOutcome<T = unknown>(r: Resp): { kind: "result"; result: T } | { kind: "message"; message: string } {
  if (!r) return { kind: "message", message: "Not sent: network error; your text is still here" };
  if (r.status === 409) return { kind: "message", message: "An AI request for this conversation is already waiting or running." };
  if ([202, 402, 423].includes(r.status) && isCaptured(r.data)) return { kind: "result", result: r.data as T };
  return { kind: "message", message: `Not sent (${r.status}): ${why(r)}${r.status === 401 ? " — sign in again; your text is still here" : ""}` };
}

/** The draft "Start discovery" uses: the one picked if it is still listed, else the first listed (j02-draft-selector:
 *  the selection was set once from the first render, so a draft created afterwards left the button disabled). */
export function selectedDraft(picked: string, drafts: ReadonlyArray<{ id: string }>): string {
  return drafts.some((d) => d.id === picked) ? picked : (drafts[0]?.id ?? "");
}

/** "Apply to draft" is off while an apply is in flight (REC-AUDIT-004 F-090 residual: a double click proposed and applied twice
 *  on one base version, so the second apply recorded a conflict version) and while there is nothing to apply. */
export const applyDisabled = (pending: boolean, proposal: string): boolean => pending || !proposal.trim();

/** An acceptance blocker that names out-of-scope work (AC-29). No GOD override stands in for it (C-32; gate2_accept refuses
 *  it before any cited override, migration 0076), so the Gate 2 panel never offers C-12 for it. Matched on the fixed ending
 *  scope_blockers writes; tests/ui/scope_blockers.test.ts pins the two together. */
export const SCOPE_BLOCKER_END = "out-of-scope work cannot satisfy acceptance (AC-29)";
export const isScopeBlocker = (b: string): boolean => b.endsWith(SCOPE_BLOCKER_END);
