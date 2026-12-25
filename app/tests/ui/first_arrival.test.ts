// T-UX01-03 (plan §6 rows 67 and 68; REQ-J01-07, REQ-UI-03 (1), AC-67, AC-68 frame and trail): the frame on every signed-in
// screen and the trail by the records' own names; signed out, one sign-in screen with one action; signed in and not admitted, the
// waiting statement and no project list; the workstation's three steps with their states, each changing as its step is done and
// back to "to do" when the pairing or the attestation is revoked or expires; for each cause of AI being unavailable on a discovery
// screen, the missing step and who takes it, with a link for that person.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID, createHash } from "node:crypto";
import { createElement, type ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import Home from "@/app/page";
import DevicesPage from "@/app/devices/page";
import DiscoveryPage from "@/app/projects/[projectId]/discovery/[conversationId]/page";
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import { Frame, Gate, Shell } from "@/ui/Shell";
import { nextStep, workstationSteps, type WorkstationFacts } from "@/app/devices/steps";
import { aiMissingStep } from "@/app/projects/[projectId]/discovery/[conversationId]/missing";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const h = (x: string) => createHash("sha256").update(x).digest("hex");
const stateOf = (html: string, n: number) => new RegExp(`data-step="${n}" data-state="([^"]+)"`).exec(html)?.[1];

describe("workstation steps (REQ-J01-07 (3))", () => {
  const f = (x: Partial<WorkstationFacts>): WorkstationFacts => ({ admitted: true, openCode: false, paired: false, confirmed: false, ...x });
  const states = (x: Partial<WorkstationFacts>) => workstationSteps(f(x)).map((s) => s.state);
  it("each step is done once its record exists, and the next not done is the primary one where it is taken on this screen", () => {
    expect(states({})).toEqual(["to do", "to do", "to do"]);
    expect(nextStep(workstationSteps(f({})))).toBe(1);
    expect(states({ openCode: true })).toEqual(["done", "to do", "to do"]);
    expect(nextStep(workstationSteps(f({ openCode: true })))).toBeNull();   // step 2 is a command on the workstation
    expect(states({ paired: true })).toEqual(["done", "done", "to do"]);
    expect(nextStep(workstationSteps(f({ paired: true })))).toBe(3);
    expect(states({ paired: true, confirmed: true })).toEqual(["done", "done", "done"]);
    expect(nextStep(workstationSteps(f({ paired: true, confirmed: true })))).toBeNull();
  });
  it("not admitted: every step waits on the organization owner; an unread admission says nothing waits", () => {
    const w = workstationSteps(f({ admitted: false }));
    expect(w.map((s) => s.state)).toEqual(["waiting", "waiting", "waiting"]);
    expect(w[0].note).toMatch(/organization owner/);
    expect(nextStep(w)).toBeNull();
    expect(states({ admitted: null })).toEqual(["to do", "to do", "to do"]);
  });
});

describe("the missing step where AI is unavailable (REQ-J01-07 (4))", () => {
  const viewer = { projectId: "p1", approver: false, owner: false };
  const enabledDefault = [{ is_default: true, enabled: true }];
  it("for each cause, the step and who takes it; the link is theirs only", () => {
    expect(aiMissingStep({ ai_paused: true }, enabledDefault, viewer)).toEqual({ step: "Resume AI assistance for this project", actor: "project approver", href: "/projects/p1?tab=people", yours: false });
    expect(aiMissingStep({ ai_paused: true }, enabledDefault, { ...viewer, approver: true })?.yours).toBe(true);
    expect(aiMissingStep(null, [], viewer)).toEqual({ step: "Enable an AI profile for the organization", actor: "organization owner", href: "/admin?tab=ai#ai-profiles", yours: false });
    expect(aiMissingStep(null, [{ is_default: true, enabled: false }], { ...viewer, owner: true })).toMatchObject({ actor: "organization owner", yours: true });
    expect(aiMissingStep(null, [{ is_default: false, enabled: true }], viewer)).toEqual({ step: "Choose an enabled AI profile as this project's default", actor: "project approver", href: "/projects/p1?tab=people", yours: false });
  });
  it("available, or the profiles unread: no step is named", () => {
    expect(aiMissingStep({ ai_paused: false }, enabledDefault, viewer)).toBeNull();
    expect(aiMissingStep(null, null, viewer)).toBeNull();
  });
});

describe("the frame, the trail and the sign-in screen (REQ-UI-03 (1), REQ-J01-07 (1))", () => {
  it("the frame links My work and My workstation, Organization only for the owner, and shows the account and sign-out", () => {
    const member = renderToStaticMarkup(createElement(Frame, { hidden: [], account: "m@example.test", owner: false }));
    expect(member).toContain("data-app-frame"); expect(member).toContain('href="/">My work</a>'); expect(member).toContain('href="/devices">My workstation</a>');
    expect(member).not.toContain('href="/admin"'); expect(member).toContain("m@example.test"); expect(member).toContain('data-sign-out');
    expect(renderToStaticMarkup(createElement(Frame, { hidden: [], account: "o@example.test", owner: true }))).toContain('href="/admin">Organization</a>');
  });
  it("the trail names each record, each a link, the last one this screen", () => {
    const html = renderToStaticMarkup(createElement(Shell, { trail: [{ href: "/projects/p", label: "Billing pilot" }, { href: "/projects/p/packages/k", label: "Invoice export" }], children: null }));
    expect(html).toContain('<nav aria-label="Trail"');
    expect(html).toContain('<a href="/projects/p">Billing pilot</a>');
    expect(html).toMatch(/<a (aria-current="page" href="\/projects\/p\/packages\/k"|href="\/projects\/p\/packages\/k" aria-current="page")>Invoice export<\/a>/);
  });
  it("signed out: one screen whose one action is sign-in", () => {
    const html = renderToStaticMarkup(createElement(Gate, { state: "signed-out", signin: "expired" }));
    expect(html).toContain("<h1>Sign in</h1>"); expect(html).toContain("Your session expired");
    expect(html.match(/<a |<button/g)).toHaveLength(1);
    expect(html).toMatch(/<a href="\/auth\/signin" class="cs-button" data-variant="primary" data-primary-action="true">/);
    expect(html).not.toContain("data-app-frame");
  });
});

describe("arrival on the screens (PGlite)", () => {
  beforeAll(async () => { await boot(); });

  // the admitted home with its queue is rendered by home_queues.test.ts on stubbed reads
  it("not admitted: My work holds the waiting statement in place of the work queue, and no project list", async () => {
    as(U.pending);
    const waiting = renderToStaticMarkup(await Home({}));
    expect(waiting).toContain("Your account waits for admission by the organization owner. Nothing else is needed from you");
    expect(waiting).not.toContain("Your projects"); expect(waiting).not.toContain("First project");
    expect(waiting).toContain("data-app-frame"); expect(waiting).toContain("<h1>My work</h1>");
  });
  it("an ended admission (T-KEYS01-06, REQ-KEY-09): at the next sign-in the person sees the same waiting statement, no project list", async () => {
    const u = randomUUID();
    await state.db!.query(`insert into users (id, email, admitted_at, admitted_by) values ($1, 'ended@example.test', now(), $2)`, [u, U.stephen]);
    await state.db!.query(`insert into memberships (project_id, user_id, created_by) values ($1, $2, $3)`, [state.project, u, U.stephen]);
    expect((await q("end_admission", [u, "Left on 2026-11-26", U.stephen, rid()])).status).toBe("ended");
    as(u);
    const html = renderToStaticMarkup(await Home({}));
    expect(html).toContain("Your account waits for admission by the organization owner. Nothing else is needed from you");
    expect(html).not.toContain("First project");
  });

  it("the package screen's trail names the project and the package", async () => {
    as(U.stephen);
    const pkg = (await q("create_package", [state.project, "Trail package", U.stephen, rid()])).package_id;
    const html = renderToStaticMarkup(await PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: pkg }) }));
    expect(html).toContain(`<a href="/projects/${state.project}">First project</a>`);
    expect(html).toContain(`aria-current="page" href="/projects/${state.project}/packages/${pkg}">Trail package</a>`);
    expect(html).toContain("data-app-frame");
  });

  it("the workstation steps follow the records: code, pairing, attestation, and back on revocation and expiry", async () => {
    as(U.demo);
    const page = async () => renderToStaticMarkup(await DevicesPage());
    const states = async () => { const html = await page(); return [1, 2, 3].map((n) => stateOf(html, n)); };
    expect(await states()).toEqual(["to do", "to do", "to do"]);
    expect(await page()).toMatch(/<button class="cs-button" data-variant="primary" data-primary-action="true">Get a pairing code<\/button>/);
    const code = (await q("create_pairing_code", [U.demo, rid()])).code;
    expect(await states()).toEqual(["done", "to do", "to do"]);
    // an expired code no longer counts (the code row is backdated, as the expiry test of pairing does)
    await state.db!.query(`update pairing_codes set expires_at = now() - interval '1 minute' where code_sha256 = encode(sha256(convert_to($1, 'UTF8')), 'hex')`, [code]);
    expect(await states()).toEqual(["to do", "to do", "to do"]);
    const device = (await q("pair_device", [(await q("create_pairing_code", [U.demo, rid()])).code, "arrival-mac", h("token-arrival")])).device_id;
    expect(await states()).toEqual(["done", "done", "to do"]);
    expect((await page()).match(/data-primary-action/g)).toHaveLength(1);   // the attestation of the paired device
    // pr566 review: the device's id is folded in its record detail, never shown in the line itself
    const paired = await page();
    expect(paired).toContain(`<details class="app-inline-block"><summary>device record</summary>device <code>${device}</code></details>`);
    expect(paired.replace(/<details[^>]*>[\s\S]*?<\/details>/g, "").replace(/<[^>]*>/g, " ")).not.toContain(device);   // shown text only
    const statements = Object.fromEntries((await state.db!.query<{ k: string[] }>(`select attestation_statements('ollama') as k`)).rows[0].k.map((k) => [k, true]));
    const att = (await q("record_attestation", [device, "ollama", h("cfg-arrival"), JSON.stringify(statements), null, U.demo, rid()])).attestation_id;
    expect(await states()).toEqual(["done", "done", "done"]);
    expect(await page()).not.toContain("data-primary-action");
    await q("revoke_attestation", [att, U.demo, rid()]);
    expect(await states()).toEqual(["done", "done", "to do"]);
    // an expired attestation sets step 3 back in the same way (NB-1; L-A review L-5). The row guard (0074) permits no such update, so
    // it is lifted for this change of dates only (as in device_attestation.test.ts)
    const second = (await q("record_attestation", [device, "ollama", h("cfg-arrival-2"), JSON.stringify(statements), null, U.demo, rid()])).attestation_id;
    expect(await states()).toEqual(["done", "done", "done"]);
    await state.db!.exec("begin; alter table device_attestations disable trigger device_attestations_guard");
    await state.db!.query(`update device_attestations set attested_at = now() - interval '31 days', expires_at = now() - interval '1 day' where id = $1`, [second]);
    await state.db!.exec("alter table device_attestations enable trigger device_attestations_guard; commit");
    expect(await states()).toEqual(["done", "done", "to do"]);
    expect((await page()).match(/data-primary-action/g)).toHaveLength(1);   // attest again
    await q("revoke_device", [device, U.demo, rid()]);
    expect(await states()).toEqual(["to do", "to do", "to do"]);
  });

  it("not admitted, the workstation steps wait on the organization owner", async () => {
    as(U.pending);
    const html = renderToStaticMarkup(await DevicesPage());
    expect([1, 2, 3].map((n) => stateOf(html, n))).toEqual(["waiting", "waiting", "waiting"]);
    expect(html).not.toContain("data-primary-action");
  });

  it("the discovery screen names the missing step: the approver resumes a pause, with the link for the approver only", async () => {
    as(U.demo);
    const draft = (await q("create_draft", [state.project, "Arrival", U.demo, rid()])).draft_id;
    const conversation = (await q("start_conversation", [state.project, draft, "arrival", U.demo, rid()])).conversation_id;
    const page = async () => renderToStaticMarkup(await DiscoveryPage({ params: Promise.resolve({ projectId: state.project, conversationId: conversation }) }));
    expect(await page()).toContain("Missing step: Enable an AI profile for the organization; the organization owner takes it.");
    await state.db!.query(`insert into project_settings (project_id, ai_paused, paused_reason, updated_by) values ($1, true, 'quiet week', $2)
      on conflict (project_id) do update set ai_paused = true, paused_reason = 'quiet week'`, [state.project, U.stephen]);
    expect(await page()).toContain("Missing step: Resume AI assistance for this project; the project approver takes it.");
    as(U.stephen);
    expect(await page()).toContain(`Missing step: <a href="/projects/${state.project}?tab=people">Resume AI assistance for this project</a>, yours as the project approver.`);
  });
});
