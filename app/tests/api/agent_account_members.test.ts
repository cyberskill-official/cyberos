// T-AGT01-04 (REQ-AGT-02, REQ-AGT-01; DEC-248 clauses 2 to 4): the screens that show the members of a project, against the real
// functions and routes on PGlite. The organization owner sees the control that adds an agent account on the Organization screen for
// each project. The project's approver sees it on the project's page. Nobody else sees it, and the route refuses them. The server
// offers only a current agent account that is not in the project. People and agent accounts are listed apart, each named as what it is.
// Security-sensitive (access rules).
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { createElement, type ReactElement } from "react";
import { boot, as, ctx, req, res, state, serverMock } from "./_harness";
import { U } from "../db";
import { credentialDigest, newCredential } from "@/domain/identities";
import { accountChoiceText, type AgentAccountChoice, type ProjectMember } from "@/domain/agents";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import ProjectPage from "@/app/projects/[projectId]/page";
import { ProjectRoles } from "@/app/admin/AdminActions";
import { POST as addMember } from "@/app/api/v1/projects/[projectId]/members/route";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
type Project = { project_id: string; name: string; members: ProjectMember[]; agent_accounts: AgentAccountChoice[] };
type View = { projects: Project[]; members: ProjectMember[]; agent_accounts: AgentAccountChoice[] };
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: Record<string, string> & View }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const admin = async () => renderToStaticMarkup(await AdminPage());
const project = async (id: string) => renderToStaticMarkup(await ProjectPage({ params: Promise.resolve({ projectId: id }) }));
const register = async (name: string, purpose: "agent" | "job") => (await q("register_service_identity", [name, U.stephen, false, purpose,
  new Date(Date.now() + 864e5).toISOString(), credentialDigest(newCredential()), U.stephen, randomUUID(), "session"])).identity_id;
/** The credential of an account ends, as it does when its time passes. */
const expire = (id: string) => state.db!.query(`update service_credentials set created_at = now() - interval '2 days', expires_at = now() - interval '1 day' where identity = $1`, [id]);
const add = (projectId: string, userId: string) => res(addMember(req("POST", { userId, requestId: randomUUID() }), ctx({ projectId })));
const ofProject = async (id: string) => (await q("org_admin_view", [U.stephen])).projects.find((p) => p.project_id === id)!;
const ids = (l: Array<{ user_id: string }>) => l.map((x) => x.user_id).sort();
const CONTROL = (name: string) => `aria-label="Add an agent account to ${name}"`;

let other: string; let current: string; let inside: string; let retired: string; let expired: string; let job: string;
beforeAll(async () => {
  await boot();
  other = (await q("create_project", ["Other project", U.demo, U.stephen, randomUUID()])).project_id;   // the owner is not a member of it
  [current, inside, retired, expired, job] = [await register("Current account", "agent"), await register("Inside account", "agent"),
    await register("Retired account", "agent"), await register("Expired account", "agent"), await register("Nightly job", "job")];
  await q("add_member", [other, inside, U.stephen, randomUUID()]);
  await q("retire_service_identity", [retired, U.stephen, randomUUID(), "session"]);
  await expire(expired);
});

describe("the agent accounts that a project can add (REQ-AGT-02)", () => {
  it("the owner's list for each project has only current agent accounts that are not in it", async () => {
    expect(ids((await ofProject(other)).agent_accounts)).toEqual([current]);
    expect(ids((await ofProject(state.project)).agent_accounts)).toEqual([current, inside].sort());
    expect((await ofProject(other)).agent_accounts[0]).toMatchObject({ name: "Current account", purpose: "agent", answerable_email: expect.stringContaining("@") });
  });
  it("the approver's list is the same list", async () => {
    expect((await q("project_admin_view", [other, U.demo])).agent_accounts).toEqual((await ofProject(other)).agent_accounts);
  });
  it("an account that is in the project and whose credential expired is not offered again, and its row says why it is refused", async () => {
    const lapsed = await register("Lapsed account", "agent"); await q("add_member", [other, lapsed, U.stephen, randomUUID()]); await expire(lapsed);
    const p = await ofProject(other);
    expect(ids(p.agent_accounts)).not.toContain(lapsed);
    expect(p.members.find((m) => m.user_id === lapsed)).toMatchObject({ kind: "service", purpose: "agent", not_current: "the agent account has no current credential" });
    as(U.demo);
    expect(await project(other)).toContain("Lapsed account (an agent account; the agent account has no current credential)");
  });
});

describe("a removal, the approver's row and who can read the lists (review of 5cfdc1e81)", () => {
  it("an account that is removed leaves the members, is offered again, and is added again", async () => {
    const id = await register("Returning account", "agent"); const now = async () => { const p = await ofProject(other); return [ids(p.members).includes(id), ids(p.agent_accounts).includes(id)]; };
    await q("add_member", [other, id, U.stephen, randomUUID()]); expect(await now()).toEqual([true, false]);
    await q("remove_member", [other, id, U.demo, randomUUID()]); expect(await now()).toEqual([false, true]);
    expect((await q("project_view", [other, U.demo])).members.map((m) => m.user_id)).not.toContain(id);
    as(U.demo); expect(await add(other, id)).toMatchObject({ status: 201, body: { status: "added" } }); expect(await now()).toEqual([true, false]);
  });
  it("the approver's own row says so and has no Remove button", async () => {
    as(U.demo); expect(/<ul aria-label="People on the project">(.*?)<\/ul>/.exec(await project(other))?.[1]).toMatch(/^<li>[^<]+@[^<]+ \(approver\)<\/li>$/);
  });
  it("no role can call the read functions directly", async () => {
    for (const fn of ["project_members_json(uuid)", "agent_accounts_to_add(uuid)", "request_holder_may_grant(approval_requests, uuid)"])
      for (const role of ["anon", "authenticated", "service_role"])
        expect([fn, role, (await state.db!.query<{ x: boolean }>(`select has_function_privilege($1, $2, 'execute') as x`, [role, fn])).rows[0].x]).toEqual([fn, role, false]);
  });
  it("the address of the person who answers for an account is given only while that person is admitted", async () => {
    const id = await register("Unanswered account", "agent"); const choice = async () => (await q("project_admin_view", [other, U.demo])).agent_accounts.find((a) => a.user_id === id)!;
    expect(accountChoiceText(await choice())).toMatch(/^Unanswered account \(an agent account; \S+@\S+ answers for it\)$/);
    const gone = randomUUID();   // a person whose admission ended: this state needs a GOD act that sets aside core:person_is_answerable
    await state.db!.query(`insert into users (id, email) values ($1, 'ended@example.test')`, [gone]);
    await state.db!.query(`update service_identities set answerable_user_id = $2 where user_id = $1`, [id, gone]);
    expect(await choice()).toMatchObject({ answerable_email: null });
    expect(accountChoiceText(await choice())).toBe("Unanswered account (an agent account; the person who answers for it is not admitted now)");
  });
});

describe("the people who can be accountable (agt01-accountable-human-choice)", () => {
  it("revision_view offers the admitted members only, and the server refuses an agent account as accountable", async () => {
    const pkg = (await q("create_package", [other, "Accountable", U.demo, randomUUID()])).package_id;
    const rev = await q("create_revision", [pkg, null, JSON.stringify({ outcome: "x" }), U.demo, randomUUID()]);
    const offered = ids((await q("revision_view", [rev.revision_id, U.demo])).members);
    const people = (await ofProject(other)).members.filter((m) => m.kind === "person");
    expect(offered).toEqual(ids(people)); expect(offered).toContain(U.demo); expect(offered).not.toContain(inside);
    await expect(q("declare_contribution", [rev.revision_id, inside, "authored", null, U.demo, randomUUID()])).rejects.toThrow(/sdd:person_not_admitted/);
  });
});

describe("who sees the control", () => {
  it("the organization owner sees it for each project, also for one that they are not a member of", async () => {
    as(U.stephen); const html = await admin();
    expect(html).toContain(CONTROL("Other project")); expect(html).toContain(CONTROL((await ofProject(state.project)).name));
    expect(html).not.toMatch(new RegExp(`${CONTROL("Other project")}[^>]*disabled`));   // an account can be added
  });
  it("the project's approver sees it on the project's page, and the route adds the account for them", async () => {
    as(U.demo); expect(await project(other)).toContain(CONTROL("Other project"));
    const mine = await register("Added by the approver", "agent");
    expect(await add(other, mine)).toMatchObject({ status: 201, body: { status: "added" } });
  });
  it("another member does not see it, and the route refuses them with a text and writes nothing", async () => {
    as(U.demo);   // a member of the first project, not its approver
    expect(await project(state.project)).not.toContain("Add an agent account");
    const r = await add(state.project, current);
    expect([r.status, r.body.reason]).toEqual([403, "sdd:not_approver"]);
    expect(r.body.message).toContain("only the project's designated approver does this");
    expect(ids((await ofProject(state.project)).members)).not.toContain(current);
  });
  it("a person who is not in the project does not learn that it exists", async () => {
    as(U.outsider);
    await expect(project(other)).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
    expect((await add(other, current)).status).toBe(404);
  });
  it("the route refuses a job identity, a retired account and an expired account, each with its text", async () => {
    as(U.stephen);
    const refused = async (id: string) => { const r = await add(state.project, id); return [r.status, r.body.reason]; };
    expect(await refused(job)).toEqual([422, "sdd:person_not_admitted"]);
    for (const id of [retired, expired]) expect(await refused(id)).toEqual([403, "agent:account_not_current"]);
  });
});

describe("people and agent accounts are listed apart", () => {
  it("on the Organization screen, each account is in its own list with its name and what it is, and it can be removed by name", async () => {
    as(U.stephen); const html = await admin();
    const list = (label: string) => new RegExp(`<ul aria-label="${label} Other project">(.*?)</ul>`).exec(html)?.[1] ?? "";
    expect(list("Agent accounts of")).toContain("Inside account (an agent account) <button aria-label=\"Remove from project: Inside account (Other project)\"");
    expect(list("Members of")).not.toContain("Inside account"); expect(html).not.toMatch(/Remove from project: [^"]*@service\.invalid/);
  });
  it("on the project's page, for the approver's lists and for the line that each member reads", async () => {
    as(U.demo); const html = await project(other);
    expect(/<ul aria-label="People on the project">(.*?)<\/ul>/.exec(html)?.[1]).not.toContain("account");
    expect(/<ul aria-label="Agent accounts on the project">(.*?)<\/ul>/.exec(html)?.[1]).toContain("Inside account (an agent account) <button aria-label=\"Remove Inside account\"");
    expect(/ · Members: (.*?)<\/p>/.exec(html)?.[1]).toMatch(/^[^·]*@[^·]* · Agent accounts: .*Inside account \(an agent account\)/);
    expect(html).not.toContain("@service.invalid");
  });
  it("an agent account is never a choice for evidence reviewer", async () => {
    const p = await ofProject(other);
    const person: ProjectMember = { user_id: U.stephen, email: "person@example.test", kind: "person" };
    const html = renderToStaticMarkup(createElement(ProjectRoles, { projectId: other, name: p.name, approverId: U.demo, reviewerId: "", users: [],
      members: [...p.members, person], initialOpen: "reviewer" }));
    const choices = /<select[^>]*>(.*?)<\/select>/.exec(html)?.[1] ?? "";
    expect(choices).toContain("person@example.test"); expect(choices).not.toContain(inside);
  });
});
