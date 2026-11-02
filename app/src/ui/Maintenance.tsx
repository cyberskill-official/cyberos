// Spec section 13 "Recovery in progress": read-only state disclosed, no reconstructed approvals (DEC-126; REC-AUDIT-004 F-024).
// The root layout renders this banner on every page while S's maintenance window is open; the write functions refuse meanwhile
// (migration 0060) and the routes answer 503 with the same reason, which every action control shows as its refusal.
import type { MaintenanceState } from "@/domain/maintenance";

export const whenLocal = (at: string) => new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Saigon", dateStyle: "medium", timeStyle: "short" });

export function MaintenanceBanner({ state }: { state: MaintenanceState | null }) {
  if (!state?.active) return null;
  return (
    <div role="status" style={{ background: "#fee2e2", border: "1px solid #b91c1c", borderRadius: 8, padding: ".75rem 1rem", marginBottom: "1rem" }}>
      <strong>Recovery in progress</strong>
      {` — the system is read-only since ${whenLocal(state.started_at)}${state.reason ? `: ${state.reason}` : ""}. Records stay readable; nothing can be changed until it ends. No approval is reconstructed.`}
    </div>
  );
}
