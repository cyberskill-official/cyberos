// T-AGT01-03 deciding evidence, the screens (plan §6 row INB-01, the screens; spec REQ-INB-01 to REQ-INB-05, AC-INB-01, AC-91; ADR-019
// points 1 to 3). The approval inbox lists each request with its kind, subject, reason and both outcomes and the state the server
// gave. For a gate, acceptance or override act request it links to the act's own screen and offers no grant control; for the other
// kinds it offers grant and decline; the raiser's list offers withdraw. The words of each kind and state are keyed by agents.ts. The
// email notice carries one content-free line for waiting requests. The Organization screen registers an agent account by its purpose,
// and offers "runs unattended" only for a job identity (revision v0.27.4, DEC-459 (4)). The frame links to the Approval inbox for
// every signed-in person (REQ-UI-03; DEC-459 (3)).
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { RequestList, actScreen, doneWords, nobodyGrants } from "@/app/inbox/RequestList";
import { OWNER_ACCESS_ENDED_WAITS, ownerAccessEnded } from "@/ui/ownerAccessEnded";
import { REQUEST_KIND_WORDS, REQUEST_STATE_WORDS, STALE_CODE_WORDS } from "@/app/inbox/words";
import { IDENTITY_PURPOSE_WORDS, IdentityRegister, identityBody, offersUnattended } from "@/app/admin/AdminActions";
import { Frame } from "@/ui/Shell";
import { IDENTITY_NAMES, IDENTITY_PURPOSES, identityName, REQUEST_KINDS, REQUEST_STATES, STALE_CODES, type RequestKind, type RequestState } from "@/domain/agents";
import { noticeMessage } from "@/domain/notices";
import type { ApprovalRequest } from "@/app/api/v1/requests/_inbox";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const SECRET = "the-request-text-that-must-not-reach-an-email";
const request = (kind: RequestKind, state: RequestState = "pending", o: Partial<ApprovalRequest> = {}): ApprovalRequest => ({
  id: `r-${kind}-${state}`, kind, project_id: "p1", subject: kind === "gate1" ? { revision: "rev1" } : kind === "god_act" ? { act: "act1" }
    : kind === "gate2" || kind === "acceptance" ? { submission: "sub1" } : { what: SECRET },
  subject_sha256: "a".repeat(64), reason: `The agent needs it: ${SECRET}`, if_granted: "The agent goes on.", if_declined: "The agent stops.",
  raised_by: "agent1", raised_by_name: "Inbox agent", raised_at: "2026-12-08T10:00:00Z", state, stale_code: state === "stale" ? "agent:request_stale" : null, closed_at: state === "pending" ? null : "2026-12-08T11:00:00Z",
  granter: "s1", grants: [], package_id: kind === "god_act" ? null : "pkg1", delivery_id: kind === "gate2" || kind === "acceptance" ? "del1" : null, ...o });
const render = (requests: ApprovalRequest[], list: "inbox" | "raised" = "inbox") => renderToStaticMarkup(createElement(RequestList, { requests, list, states: { sdd: "on" } }));
// one request's item: from its own <li> to the next request's item (the subject's nested list closes its own <li> first)
const item = (html: string, kind: string) => {
  const start = html.indexOf(`<li data-request-kind="${kind}"`);
  if (start < 0) return "";
  const next = html.indexOf("<li data-request-kind=", start + 1);
  return html.slice(start, next < 0 ? undefined : next);
};

describe("the words are keyed by agents.ts (AC-91)", () => {
  it("every kind and every state has its words, and no other key", () => {
    expect(Object.keys(REQUEST_KIND_WORDS)).toEqual([...REQUEST_KINDS]);
    expect(Object.keys(REQUEST_STATE_WORDS)).toEqual([...REQUEST_STATES]);
    expect(Object.keys(STALE_CODE_WORDS)).toEqual([...STALE_CODES]);
    expect(Object.keys(IDENTITY_PURPOSE_WORDS)).toEqual([...IDENTITY_PURPOSES]);
    expect(Object.keys(IDENTITY_NAMES)).toEqual([...IDENTITY_PURPOSES]);
    expect(["agent", "job", "other", null, undefined].map(identityName)).toEqual(["an agent account", "a job identity",
      "an identity of unknown purpose", "an identity of unknown purpose", "an identity of unknown purpose"]);
  });
});

describe("the inbox: each request with its subject and both outcomes (REQ-INB-01, REQ-INB-03; AC-INB-01)", () => {
  it("a request of a kind with no act of its own: grant and decline; the first waiting one's grant is the primary action", () => {
    const html = render([request("spending"), request("dangerous_merge")]);
    const spending = item(html, "spending");
    expect(spending).toContain("Spending");
    expect(spending).toContain("If it is granted: The agent goes on.");
    expect(spending).toContain("If it is declined: The agent stops.");
    expect(spending).toContain(SECRET);   // the subject and the reason, on the screen of the person who grants
    expect(spending).toContain("Grant this request");
    expect(spending).toContain("Decline this request");
    expect(html.match(/data-primary-action="true"/g)).toHaveLength(1);
    expect(spending).toContain('data-primary-action="true"');
  });
  it("an act kind: the link to the act's own screen, no grant control; decline stays", () => {
    const html = render([request("gate1"), request("gate2"), request("acceptance"), request("god_act")]);
    expect(html).not.toContain("Grant this request");
    expect(item(html, "gate1")).toContain('href="/projects/p1/packages/pkg1/revisions/rev1"');
    expect(item(html, "gate2")).toContain('href="/projects/p1/packages/pkg1/deliveries/del1"');
    expect(item(html, "acceptance")).toContain('href="/projects/p1/packages/pkg1/deliveries/del1"');
    expect(item(html, "god_act")).toContain('href="/god/acts/act1"');
    for (const k of ["gate1", "gate2", "acceptance", "god_act"]) expect(item(html, k)).toContain("Decline this request");
    expect(actScreen(request("gate1", "pending", { package_id: null }))).toBeNull();
  });
  it("an act on a screen of a module that is not on: the statement in place of the link, decline stays, and the next way in is the primary action (REQ-MOD-04; state audit of SDD-MOD-01, M-1)", () => {
    const off = (requests: ApprovalRequest[], list: "inbox" | "raised" = "inbox") => renderToStaticMarkup(createElement(RequestList, { requests, list, states: { sdd: "off" } }));
    const html = off([request("gate1"), request("god_act"), request("spending")]);
    expect(item(html, "gate1")).toContain('data-module-off="sdd"');
    expect(item(html, "gate1")).toContain("Decline this request");
    expect(item(html, "gate1")).not.toMatch(/<a |data-primary-action/);
    expect(item(html, "god_act")).toMatch(/<a href="\/god\/acts\/act1"[^>]*data-primary-action="true"/);   // the core's screen stays
    expect(item(html, "spending")).not.toContain("data-primary-action");
    // no statement where the list had no link: a request that is closed, and the raiser's list
    expect(off([request("gate1", "granted")]) + off([request("gate1")], "raised")).not.toContain("data-module-off");
  });
  it("a closed or stale request offers no control; the stale one says why", () => {
    const html = render([request("spending", "granted"), request("db_push", "stale"), request("tag_release", "withdrawn")]);
    expect(html).not.toMatch(/Grant this request|Decline this request|Withdraw this request/);
    expect(html).not.toContain("data-primary-action");
    expect(item(html, "db_push")).toContain("Nobody can grant a stale request");
    expect(item(html, "spending")).toContain("Granted");
  });
  it("a request that waits for its override act keeps its decline and its withdrawal, and says that it waits again (REQ-INB-03)", () => {
    const r = request("god_act", "stale", { stale_code: "agent:request_not_approvable_now", closed_at: null });
    const inbox = render([r]); const raised = render([r], "raised");
    expect(inbox).toContain("Decline this request"); expect(inbox).not.toContain("Withdraw this request"); expect(inbox).not.toContain("Open the act"); expect(inbox).not.toContain("Grant this request");
    expect(raised).toContain("Withdraw this request"); expect(raised).not.toContain("Decline this request");
    for (const h of [inbox, raised]) { expect(h).toContain(`${STALE_CODE_WORDS["agent:request_not_approvable_now"]} (<code>agent:request_not_approvable_now</code>)`); expect(h).not.toContain("The raiser raises a new request"); }
    expect(render([{ ...r, as_holder: true }])).not.toContain("Decline this request");
    for (const list of ["inbox", "raised"] as const) expect(render([request("god_act", "stale")], list)).not.toMatch(/Decline this request|Withdraw this request/);
  });
  it("a stale request names its reason with the code, in each list (T-AGT01-05)", () => {
    for (const list of ["inbox", "raised"] as const) for (const code of STALE_CODES) {
      const html = item(render([request("gate2", "stale", { stale_code: code, closed_at: null })], list), "gate2");
      expect(html).toContain(STALE_CODE_WORDS[code]); expect(html).toContain(`<code>${code}</code>`);
      expect(html.includes("The raiser raises a new request")).toBe(code !== "agent:request_not_approvable_now");   // that request can wait again
    }
    expect(render([request("gate2")])).not.toContain("The raiser raises a new request");
  });
  it("a request that was declined before its act was made shows both, in each list; no other request has that line (DEC-573)", () => {
    const grants = [{ id: "g1", decision: "declined" as const, person: "s1", holder_id: null, at: "2026-12-08T10:30:00Z", corrects: null }];
    const line = "This request was declined on 8 Dec 2026, 17:30";
    for (const list of ["inbox", "raised"] as const) {
      const html = render([request("gate1", "granted", { grants }), request("god_act", "declined", { grants }), request("gate2", "granted"), request("spending", "declined", { grants })], list);
      expect(item(html, "gate1")).toContain(line);
      expect(item(html, "gate1")).toContain("The act was made after that, so the request is granted.");
      for (const k of ["god_act", "gate2", "spending"]) expect(item(html, k)).not.toContain("This request was declined on");
    }
  });
  it("the raiser's list: withdraw for a waiting request, never grant or decline", () => {
    const html = render([request("open_choice"), request("refused_action", "declined")], "raised");
    expect(item(html, "open_choice")).toContain("Withdraw this request");
    expect(html).not.toMatch(/Grant this request|Decline this request/);
    expect(html).not.toContain("data-primary-action");
  });
  it("the raiser's list says when nobody can grant a waiting request: the rule names no person, or it names the raiser (T-AGT01-04, AGT-5)", () => {
    const none = "Nobody can grant this request now, because the rule names no person.";
    const own = "Nobody can grant this request now. The rule names you, and you raised the request.";
    const html = render([request("open_choice", "pending", { granter: null }), request("refused_action"), request("spending", "granted", { granter: null }),
      request("approved_text_change", "pending", { granter: "s1", raised_by: "s1" }), request("gate1", "pending", { granter: "s1", raised_by: "s1" }),
      request("gate2", "pending", { granter: null })], "raised");
    for (const k of ["open_choice", "gate2"]) expect(item(html, k)).toContain(none);
    expect(item(html, "open_choice")).toContain("Withdraw this request");
    expect(item(html, "approved_text_change")).toContain(own);
    for (const k of ["refused_action", "spending", "gate1"]) expect(item(html, k)).not.toContain("Nobody can grant");
    // a stale request has its own line
    expect(nobodyGrants(request("open_choice", "stale", { granter: null }))).toBeNull();
  });
  it("a request that the organization owner raised: a holder gets no grant control and reads why; the next one is the primary action (T-AGT01-04, AGT-4)", () => {
    const html = render([request("open_choice", "pending", { as_holder: true, holder_may_grant: false }), request("spending", "pending", { as_holder: true, holder_may_grant: true })]);
    const owners = item(html, "open_choice"); const theirs = item(html, "spending");
    expect(owners).toContain("The organization owner raised this request, so you cannot grant it for the owner.");
    expect(owners).not.toMatch(/Grant this request|Decline this request|data-primary-action|You act for the organization owner here/);
    expect(theirs).toContain("Grant this request");
    expect(theirs).toContain('data-primary-action="true"');
    expect(theirs).toContain("You act for the organization owner here.");
    expect(theirs).not.toContain("Decline this request");
  });
  it("an empty list says so", () => {
    expect(render([])).toContain("No request waits for you.");
    expect(render([], "raised")).toContain("You raised no request.");
  });
  it("the raiser by display name, never an email; each control names its request for a screen reader", () => {
    const html = render([request("spending", "pending", { raised_by_name: "Inbox agent" })]);
    expect(html).toContain("Raised by Inbox agent,");
    expect(html).not.toMatch(/@/);
    const describedBy = [...html.matchAll(/aria-describedby="([^"]+)"/g)].map((m) => m[1]);
    expect(describedBy).toHaveLength(2);   // grant and decline
    for (const id of describedBy) expect(html).toContain(`<span id="${id}">`);
  });
  it("the message reads the server's answer: an unchanged request gives its state now (DEC-248 clause 4)", () => {
    const answer = (data: unknown) => ({ ok: true, status: 200, data });
    expect(doneWords(answer({ status: "granted", request: { state: "granted" } }), "Granted.")).toBe("Granted.");
    expect(doneWords(answer({ status: "unchanged", request: { state: "stale" } }), "Granted."))
      .toBe(`Nothing changed. The request is now: ${REQUEST_STATE_WORDS.stale}.`);
    expect(doneWords(answer({ status: "unchanged", request: { state: "withdrawn" } }), "The request is withdrawn."))
      .toBe("Nothing changed. The request is now: Withdrawn.");
  });
});

describe("the email notice's line is content-free (REQ-INB-05)", () => {
  it("names the number of waiting requests and the inbox, never a request's text; each count matches the screen it opens", () => {
    const m = noticeMessage("x@example.test", { organization: "Example Organization", count: 1, origin: "https://sdd.example.test", requests: 2 });
    expect(m.subject).toBe("3 waiting for you in Example Organization");
    expect(m.text).toContain("1 item waits for you in Example Organization.\n\nOpen My work: https://sdd.example.test/");
    expect(m.text).toContain("2 approval requests wait for you in Example Organization. Open the approval inbox: https://sdd.example.test/inbox");
    expect(m.text).not.toContain(SECRET);
    const only = noticeMessage("x@example.test", { organization: "O", count: 0, origin: "https://o.test", requests: 1 }).text;
    expect(only).toContain("1 approval request waits for you in O.");
    expect(only).not.toContain("My work: ");   // no "0 items" line
    expect(noticeMessage("x@example.test", { organization: "O", count: 1, origin: "https://o.test" }).text).not.toContain("approval");
  });
});

describe("the Organization screen registers an agent account (ADR-019 point 1)", () => {
  it("offers the purpose, a job identity by default as before", () => {
    const html = renderToStaticMarkup(createElement(IdentityRegister, { people: [{ user_id: "u1", email: "owner@example.test" } as never] }));
    for (const p of IDENTITY_PURPOSES) expect(html).toContain(`<option value="${p}"`);
    expect(html).toMatch(/<option value="job" selected="">/);
    expect(html).toContain(IDENTITY_PURPOSE_WORDS.agent.replace(/'/g, "&#x27;"));
  });
  it("offers \"runs unattended\" only for a job identity, and sends an agent account with unattended false (revision v0.27.4, DEC-459 (4))", () => {
    expect(IDENTITY_PURPOSES.map((p) => [p, offersUnattended(p)])).toEqual([["agent", false], ["job", true]]);
    // the default purpose is a job identity, so the form shows the mark
    expect(renderToStaticMarkup(createElement(IdentityRegister, { people: [{ user_id: "u1", email: "owner@example.test" } as never] }))).toContain("Runs unattended, as a scheduled job");
    const f = { name: "N", answerableUserId: "u1", unattended: true, expiresAt: "2027-01-01T00:00:00.000Z" };
    expect(identityBody({ ...f, purpose: "agent" })).toEqual({ ...f, purpose: "agent", unattended: false });   // a mark left from a job choice
    expect(identityBody({ ...f, purpose: "job" })).toEqual({ ...f, purpose: "job", unattended: true });
  });
});

describe("the frame links to the Approval inbox for every signed-in person (REQ-UI-03; revision v0.27.4, DEC-459 (3))", () => {
  it("a member and the owner both get the link, after My AI keys and before Organization", () => {
    const link = 'href="/inbox">Approval inbox</a>';
    const member = renderToStaticMarkup(createElement(Frame, { hidden: [], account: "Member", owner: false }));
    const owner = renderToStaticMarkup(createElement(Frame, { hidden: [], account: "Owner", owner: true, keys: true }));
    for (const html of [member, owner]) expect(html).toContain(link);
    expect(owner.indexOf('href="/keys"')).toBeLessThan(owner.indexOf(link));
    expect(owner.indexOf(link)).toBeLessThan(owner.indexOf('href="/admin"'));
  });
});

describe("the organization owner whose access ended reads the inbox and acts on nothing (REQ-DIST-14, AC-LAD-20; DEC-248)", () => {
  it("each waiting request shows, with the sentence that the acts wait, and no grant, decline or act link", () => {
    const requests = [request("spending", "pending", { granter: null }), request("gate1", "pending", { granter: null })];
    const h = renderToStaticMarkup(createElement(RequestList, { requests, list: "inbox", states: { sdd: "on" }, waits: true }));
    expect(h).toContain(OWNER_ACCESS_ENDED_WAITS); expect(item(h, "spending")).toContain("The agent needs it");
    for (const control of ["Grant this request", "Decline this request", "Open the act&#x27;s own screen"]) expect(h).not.toContain(control);
    expect(render(requests)).toContain("Grant this request");   // with the access, the same list offers the acts
  });
  it("the access ended only for the owner who is not admitted", () => {
    expect([ownerAccessEnded({ owner: true, admitted: false }), ownerAccessEnded({ owner: true, admitted: true }), ownerAccessEnded({ owner: false, admitted: false })]).toEqual([true, false, false]);
  });
});
