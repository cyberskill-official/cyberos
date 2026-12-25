// REC-AUDIT-004 F-055: the AI "paused" state (spec section 13 row 1 "explicit unavailable state with reason"; REQ-J02-05, AC-07).
// create_inference_request refuses with reason 'paused' when the approver paused AI; the screen showed "Not sent." with no reason
// and a hard-coded banner. The discovery banner and the refusal text now carry the pause and the approver's reason.
import { describe, it, expect } from "vitest";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactElement } from "react";
import type { JobView } from "@/domain/inference";
import { aiNextStep, aiRefusalText, discoveryAiState, fullStop, refusalPausedReason } from "@/ui/outcomes";
import { AVAILABILITY_EVENTS, REFUSAL_REASONS } from "@/domain/inference";
import { FollowedJob, failedText, interruptionText, refusedText } from "@/app/projects/[projectId]/discovery/[conversationId]/ContextAndRequest";
import { FAILURE_REASONS } from "@/domain/connector";
import { CLOUD_FAILURE_REASONS } from "@/domain/providers";
import { wordingProblems } from "../../e2e/support/wording";

describe("AI paused state is shown with its reason (audit4-F055)", () => {
  it("a 'paused' refusal names the pause and the approver's reason", () => {
    expect(aiRefusalText("paused", "budget review")).toBe("AI assistance is paused by the project's approver: budget review");
    expect(aiRefusalText("paused", null)).toBe("AI assistance is paused by the project's approver (no reason given)");
    expect(aiRefusalText("cap", null)).toBe("the shared allowance cap would be exceeded; wait for the next period, or ask the organization owner for a larger allowance");
    expect(aiRefusalText("profile_unavailable", null)).toBe("no enabled profile is eligible for this project");
    // ux01-evidence-nb NB-1: a request refused after the page was read says who takes the next step; the cap's sentence has it already
    expect(["paused", "sdd:ai_paused"].map(aiNextStep)).toEqual(Array(2).fill(" The project approver can resume AI assistance, in People and settings of the project."));
    expect(["profile_unavailable", "sdd:profile_unavailable"].map(aiNextStep)).toEqual(Array(2).fill(" The project approver chooses an enabled AI profile as the default, in People and settings of the project. If none is enabled, the organization owner enables one."));
    expect(["cap", "sdd:allowance_cap", null, "queued"].map(aiNextStep)).toEqual(["", "", "", ""]);
  });
  // REC-AUDIT-005 db-gates-2#5: the reason is the one the refusal carries (0109), not the settings the page read at load; only a
  // response logged before 0109, which has no such key, falls back to the page's
  it("a refusal's own pause reason is used, a null one included; a response without the key falls back to the page's", () => {
    expect(refusalPausedReason({ paused_reason: "budget review" }, null)).toBe("budget review");
    expect(refusalPausedReason({ paused_reason: null }, "an earlier pause")).toBeNull();
    expect(refusalPausedReason({}, "read at load")).toBe("read at load");
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]", "ContextAndRequest.tsx"), "utf8");
    expect(src).toContain("aiRefusalText(result.reason, refusalPausedReason(result, pausedReason))");
    expect(src).toContain("${fullStop(reason)}${aiNextStep(result.reason)}`");
    // a pause reason that ends with a period gets no second one (L-A review L-7)
    expect([fullStop("paused: budget review"), fullStop("paused: budget review."), fullStop("paused: why?")]).toEqual(["paused: budget review.", "paused: budget review.", "paused: why?"]);
  });
  it("the discovery banner reflects the project's pause instead of a constant", () => {
    const on = [{ is_default: true, enabled: true }];
    expect(discoveryAiState({ ai_paused: true, paused_reason: "budget review" }, on)).toEqual({ available: false, reason: "AI assistance is paused by the project's approver: budget review" });
  });
  // REC-AUDIT-005 db-gates-2#4: the banner said unavailable whatever the project's profiles; it now mirrors create_inference_request
  it("the discovery banner is available only with an enabled default profile and no pause; a failed profiles read is unavailable", () => {
    const none = { available: false, reason: "no enabled profile is eligible for this project" };
    expect(discoveryAiState(null, [{ is_default: true, enabled: true }])).toEqual({ available: true });
    expect(discoveryAiState({ ai_paused: false, paused_reason: null }, [{ is_default: false, enabled: true }, { is_default: true, enabled: true }])).toEqual({ available: true });
    expect(discoveryAiState({ ai_paused: false, paused_reason: null }, [])).toEqual(none);
    expect(discoveryAiState(null, [{ is_default: false, enabled: true }])).toEqual(none);   // selected or enabled, but no default
    expect(discoveryAiState(null, [{ is_default: true, enabled: false }])).toEqual(none);   // the default disabled by S
    expect(discoveryAiState(null, null)).toEqual(none);                                      // the profiles could not be read
  });
});

// REQ-AI-13, AC-57 (T-STATE01-03): a request already sent that a pause or a profile change ended is shown as ended with its reason
// in plain words; the screen showed the raw code ("No AI result — refused: paused").
describe("a followed request ended by a pause or a profile change is shown with its reason in plain words (REQ-AI-13)", () => {
  it("each refusal reason the database declares has its own sentence, with no code in it", () => {
    for (const r of REFUSAL_REASONS) {
      expect(refusedText(r)).not.toBe(refusedText("unknown"));
      expect(refusedText(r)).not.toContain("_");   // no code on screen (REQ-UI-02)
    }
    expect(refusedText("paused")).toBe("AI assistance was paused for this project, so nothing was proposed; send a new request once it is resumed");
    expect(refusedText("profile_unavailable")).toBe("its AI profile is no longer enabled or selected for this project, so nothing was proposed; send a new request when a profile is available");
  });
  it("the followed job's status region shows a refused request's plain sentence (review round 1)", () => {
    const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
    const job: JobView = { job_id: "j1", status: "refused", state: "refused", reason: "paused", failure: null, attempts: 1, availability: [], expires_at: null,
      proposal_id: null, stale_draft: null, assurance_tier: null, workstation: { paired_devices: 1, last_seen_at: null, connected: false }, manual_work_available: true };
    const html = renderToStaticMarkup(createElement(FollowedJob, { job }));
    expect(html).toBe(`<div role="status"><p><strong>AI request ended</strong> — ${refusedText("paused")}.${aiNextStep("paused")} Manual editing stays fully available.</p></div>`);
    // who clears it and where, also after the request was sent (L-A review L-4)
    expect(html).toContain("send a new request once it is resumed. The project approver can resume AI assistance, in People and settings of the project. Manual editing");
    const noProfile = renderToStaticMarkup(createElement(FollowedJob, { job: { ...job, reason: "profile_unavailable" } }));
    expect(noProfile).toContain("when a profile is available. The project approver chooses an enabled AI profile as the default, in People and settings of the project. If none is enabled, the organization owner enables one. Manual editing");
    expect(html).not.toContain("paused:");   // no code on screen
    // a failed request says in plain words what failed and what to do (REC-AUDIT-005 db-discovery-ai-2#8). The code and the text of
    // the workstation stay in the "reason given" detail after the status region: a tier code and "digest" only there (review M-1 of N2b)
    const failedJob = (reason: string, detail: string) => renderToStaticMarkup(createElement(FollowedJob, { job: { ...job, status: "failed", state: "failed", reason, failure: { reason, detail } } }));
    const visible = (html: string) => html.replace(/<details[^>]*>[\s\S]*?<\/details>/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    for (const [reason, detail] of [["assurance_unmet", "tier T1 below required T2; failed: model_pinned; attestation lapsed"], ["runtime_error", "the material text does not match its digest"]]) {
      const html = failedJob(reason, detail);
      expect(html).toContain(`<div role="status"><p><strong>No AI result</strong> — ${failedText(reason)}. Manual editing stays fully available.</p></div>`);
      expect(html).toContain(`<details class="app-inline-block"><summary>reason given</summary><span data-shown-value="reason given"><code>${reason}</code> ${detail}</span></details>`);
      expect(visible(html)).not.toContain(reason);
      expect(visible(html)).not.toContain(detail);
      expect(wordingProblems({ headings: [], buttons: [], text: visible(html) })).toEqual([]);
    }
    // an interruption is said in words, never by its event code
    const interrupted = renderToStaticMarkup(createElement(FollowedJob, { job: { ...job, status: "queued", state: "waiting", reason: null, availability: [{ at: "t", event: "lease_lapsed", detail: "" }] } }));
    expect(interrupted).toContain(`Interruptions: ${interruptionText("lease_lapsed")}.`);
    expect(interrupted).not.toContain("lease_lapsed");
    for (const e of AVAILABILITY_EVENTS) expect(wordingProblems({ headings: [], buttons: [], text: interruptionText(e) })).toEqual([]);
    // the waiting and running sentences name who takes or holds the job: a workstation, a service identity or the server (final review of N2)
    const stateOf = (extra: Partial<JobView>) => renderToStaticMarkup(createElement(FollowedJob, { job: { ...job, status: "queued", state: "waiting", reason: null, ...extra } }));
    expect(stateOf({ waiting_for: "workstation" })).toContain("Waiting for your workstation.");
    expect(stateOf({ waiting_for: "server" })).toContain("Waiting for the server, which sends it to the AI provider.");
    expect(stateOf({ waiting_for: "identity", identity: { identity_id: "i1", name: "Build agent" } })).toContain("Waiting for the service identity Build agent.");
    expect(stateOf({ status: "claimed", state: "running", held_by: "workstation" })).toContain("Your workstation is working on it.");
    expect(stateOf({ status: "claimed", state: "running", held_by: "server" })).toContain("The server is sending it to the AI provider.");
    expect(stateOf({ status: "claimed", state: "running", held_by: "identity", identity: { identity_id: "i1", name: "Build agent" }, attempts: 2 })).toContain("The service identity Build agent is working on it (attempt 2).");
    // assurance_unmet by holder: a workstation's job is helped by the checks or an attestation; no attestation covers a service identity,
    // so its connector's checks, or a member's request from a workstation; never a lower level (final review of N2, G-1)
    const unmet = (identity: JobView["identity"]) => renderToStaticMarkup(createElement(FollowedJob, { job: { ...job, status: "failed", state: "failed", reason: "assurance_unmet", identity, failure: { reason: "assurance_unmet", detail: "tier T1 below required T2" } } }));
    expect(unmet(null)).toContain(`No AI result</strong> — ${failedText("assurance_unmet")}.`);
    expect(failedText("assurance_unmet")).toContain("confirms the workstation (attestation)");
    const agent = unmet({ identity_id: "i1", name: "Build agent" });
    expect(agent).toContain(`No AI result</strong> — ${failedText("assurance_unmet", true)}.`);
    expect(failedText("assurance_unmet", true)).toContain("the person who set up the connector corrects its checks");
    expect(failedText("assurance_unmet", true)).toContain("if the AI profile needs an attested workstation, a member sends the request from a workstation");
    expect(failedText("assurance_unmet", true)).not.toMatch(/lower/i);
    expect(failedText("runtime_error", true)).toBe(failedText("runtime_error"));   // the holder changes assurance_unmet only
    expect(wordingProblems({ headings: [], buttons: [], text: failedText("assurance_unmet", true) })).toEqual([]);
    // every failure code of a workstation or a provider has words; none shows its code
    for (const r of [...FAILURE_REASONS, ...CLOUD_FAILURE_REASONS]) {
      expect(failedText(r)).not.toBe(failedText("not-a-code"));
      expect(wordingProblems({ headings: [], buttons: [], text: failedText(r) })).toEqual([]);
    }
    expect(renderToStaticMarkup(createElement(FollowedJob, { job: null }))).toBe(`<div role="status"></div>`);   // the region is there before a state
  });
  // ux01-evidence-nb NB-1: an unavailable job names both missing steps (pair, then start), since the reason may be that no
  // workstation is paired; a refused cap or ended membership names the next step and who takes it
  it("an unavailable job's missing step names pairing and the connector; cap and membership refusals name a next step", () => {
    const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
    const job: JobView = { job_id: "j2", status: "queued", state: "unavailable", reason: "no workstation is paired for the requester", failure: null, attempts: 0, availability: [], expires_at: null,
      proposal_id: null, stale_draft: null, assurance_tier: null, workstation: { paired_devices: 0, last_seen_at: null, connected: false }, manual_work_available: true };
    const mine = renderToStaticMarkup(createElement(FollowedJob, { job }));
    expect(mine).toMatch(/Missing step: pair a workstation and start its connector/);
    expect(renderToStaticMarkup(createElement(FollowedJob, { job, mine: false }))).toMatch(/the member who sent it pairs a workstation and starts its connector/);
    expect(refusedText("cap")).toMatch(/ask the organization owner for a larger allowance$/);
    expect(refusedText("requester_not_member")).toMatch(/the approver of the project can add you again$/);
  });
});
