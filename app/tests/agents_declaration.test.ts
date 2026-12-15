// T-AGT01-01 deciding evidence, the declaration (plan §6 row 91, the declaration's part; spec SPEC v0.23 §31 and SPEC v0.28 REQ-INB-02,
// AC-91; ADR-019 points 2, 3 and 6; DEC-248 clause 1): agents.ts declares the request kinds (the dangerous merge included), the request
// states, the grant decisions, the work item and runner states and the refusal codes once. The database checks are compared with these
// lists where they exist: the identity purposes in tests/agent_membership.test.ts (this task), the request and grant tables with
// T-AGT01-02, the work item and runner tables with SDD-RUN-01.
import { describe, it, expect } from "vitest";
import {
  ACT_REQUEST_KINDS, AGENT_CODES, GRANT_DECISIONS, GRANT_RECORD_KINDS, IDENTITY_PURPOSES, REQUEST_KINDS, REQUEST_OPEN_STATES,
  REQUEST_STATES, RUNNER_STATES, WORK_ITEM_STATES, isAgentCode, isIdentityPurpose,
} from "@/domain/agents";

const unique = (xs: readonly string[]) => new Set(xs).size === xs.length;

describe("agents.ts declares each list once (ADR-019)", () => {
  it("the request kinds are ADR-019 point 2's eleven, the dangerous merge included (revision v0.28)", () => {
    expect([...REQUEST_KINDS]).toEqual(["gate1", "gate2", "acceptance", "god_act", "spending", "db_push", "tag_release",
      "approved_text_change", "open_choice", "refused_action", "dangerous_merge"]);
    expect(unique(REQUEST_KINDS)).toBe(true);
  });
  it("the act kinds and the grant-record kinds split the kinds with no overlap; the dangerous merge gets a grant record", () => {
    expect([...ACT_REQUEST_KINDS]).toEqual(["gate1", "gate2", "acceptance", "god_act"]);
    expect([...ACT_REQUEST_KINDS, ...GRANT_RECORD_KINDS].sort()).toEqual([...REQUEST_KINDS].sort());
    expect(GRANT_RECORD_KINDS.some((k) => (ACT_REQUEST_KINDS as readonly string[]).includes(k))).toBe(false);
    expect(GRANT_RECORD_KINDS).toContain("dangerous_merge");
  });
  it("the request states, the open state and the grant decisions", () => {
    expect([...REQUEST_STATES]).toEqual(["pending", "granted", "declined", "withdrawn", "stale"]);
    expect([...REQUEST_OPEN_STATES]).toEqual(["pending"]);
    expect([...GRANT_DECISIONS]).toEqual(["granted", "declined"]);
    expect(GRANT_DECISIONS.every((d) => (REQUEST_STATES as readonly string[]).includes(d))).toBe(true);
  });
  it("the work item states (REQ-RUN-07) and the runner states (REQ-RUN-05)", () => {
    expect([...WORK_ITEM_STATES]).toEqual(["queued", "claimed", "working", "waiting_on_request", "done", "stopped"]);
    expect([...RUNNER_STATES]).toEqual(["working", "paused_at_cap", "stopped", "not_heard_from"]);
    expect(unique(WORK_ITEM_STATES) && unique(RUNNER_STATES)).toBe(true);
  });
  it("the identity purposes, and their guard", () => {
    expect([...IDENTITY_PURPOSES]).toEqual(["agent", "job"]);
    expect(isIdentityPurpose("agent")).toBe(true);
    expect(isIdentityPurpose("robot")).toBe(false);
  });
  it("the refusal codes of ADR-019 point 6, each with a sentence; approval_needs_session stays T-CH01-01's (channels.ts)", () => {
    // revision v0.27.4 (DEC-459): agent_unattended (T-AGT01-01) and request_own_grant and not_request_party (T-AGT01-02);
    // revision v0.27.6 (DEC-468 A1): account_not_current (T-AGT01-01); D-083 and ADR-019 point 4: runner_owner_act (T-GOD03-10)
    // T-RUN01-01 (no approved text names them yet: pending:run01-runner-codes-text): runner_caps_unset, runner_profile_not_enabled,
    // runner_budget_reached, runner_limit_not_confirmed, not_runner_manager and lease_lost; runner_spend_refused (security review)
    expect(Object.keys(AGENT_CODES).sort()).toEqual(["account_not_current", "agent_unattended", "lease_lost", "not_request_granter", "not_request_party",
      "not_runner_manager", "request_own_grant", "request_stale", "runner_budget_reached", "runner_cap_reached", "runner_caps_unset",
      "runner_limit_not_confirmed", "runner_owner_act", "runner_profile_not_enabled", "runner_spend_refused", "runner_stopped"]);
    for (const [code, sentence] of Object.entries(AGENT_CODES)) {
      expect(isAgentCode(code)).toBe(true);
      expect(sentence).toMatch(/^This is refused because .+\.$/);
    }
    expect(isAgentCode("approval_needs_session")).toBe(false);
  });
});
