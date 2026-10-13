// REC-AUDIT-004 F-055: the AI "paused" state (spec section 13 row 1 "explicit unavailable state with reason"; REQ-J02-05, AC-07).
// create_inference_request refuses with reason 'paused' when the approver paused AI; the screen showed "Not sent." with no reason
// and a hard-coded banner. The discovery banner and the refusal text now carry the pause and the approver's reason.
import { describe, it, expect } from "vitest";
import { aiRefusalText, discoveryAiState } from "@/ui/outcomes";

describe("AI paused state is shown with its reason (audit4-F055)", () => {
  it("a 'paused' refusal names the pause and the approver's reason", () => {
    expect(aiRefusalText("paused", "budget review")).toBe("AI assistance is paused by the project's approver: budget review");
    expect(aiRefusalText("paused", null)).toBe("AI assistance is paused by the project's approver (no reason given)");
    expect(aiRefusalText("cap", null)).toBe("the shared allowance cap would be exceeded");
    expect(aiRefusalText("profile_unavailable", null)).toBe("no enabled profile is eligible for this project");
  });
  it("the discovery banner reflects the project's pause instead of a constant", () => {
    expect(discoveryAiState({ ai_paused: true, paused_reason: "budget review" })).toEqual({ available: false, reason: "AI assistance is paused by the project's approver: budget review" });
    expect(discoveryAiState(null)).toEqual({ available: false, reason: "no evaluated profile is enabled for this project (shared cap USD 0)" });
    expect(discoveryAiState({ ai_paused: false, paused_reason: null })).toEqual({ available: false, reason: "no evaluated profile is enabled for this project (shared cap USD 0)" });
  });
});
