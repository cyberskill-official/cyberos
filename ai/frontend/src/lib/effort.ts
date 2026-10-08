/** How hard the agent works on a question (POST /api/v1/chat/stream "effort"): more tool calls, and from "Kỹ" on it
 * reads the relevant specs whole. The API caps every level at AGENT_MAX_TOOL_CALLS. */
export type Effort = "low" | "medium" | "high";

export const EFFORTS: { value: Effort; label: string; hint: string }[] = [
  { value: "low", label: "⚡ Nhanh", hint: "tối đa 5 lượt tra cứu, khoảng 30 giây" },
  { value: "medium", label: "🔎 Kỹ", hint: "tối đa 10 lượt, đọc nguyên văn spec liên quan, 1–2 phút" },
  { value: "high", label: "🧠 Rất kỹ", hint: "tối đa 20 lượt, đọc nguyên văn spec liên quan, 2–4 phút" },
];

const KEY = "cyberos.effort";

export function savedEffort(): Effort {
  const value = typeof window === "undefined" ? null : localStorage.getItem(KEY);
  return EFFORTS.some((e) => e.value === value) ? (value as Effort) : "low";
}

export function saveEffort(effort: Effort): void {
  localStorage.setItem(KEY, effort);
}
