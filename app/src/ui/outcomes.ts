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
