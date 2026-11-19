// denial-page-status (Stephen, 1A, 2026-10-20): a page a signed-in person may not see answers with a real HTTP status, not 200
// with a refusal paragraph. 404 when the person is not a member of the project (its existence is not confirmed) or the thing does
// not exist; 403 when an admitted user's role does not allow the page (/admin is S only). Signed-out keeps the sign-in prompt.
// The real pages are rendered as server markup against the PGlite-backed harness; the status is the digest of Next's interrupt.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import ProjectPage from "@/app/projects/[projectId]/page";
import CapabilitiesPage from "@/app/projects/[projectId]/capabilities/page";
import CoveragePage from "@/app/projects/[projectId]/coverage/page";
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";
import NewDelivery from "@/app/projects/[projectId]/packages/[packageId]/deliveries/new/page";
import DeliveryPage from "@/app/projects/[projectId]/packages/[packageId]/deliveries/[deliveryId]/page";
import DraftPage from "@/app/projects/[projectId]/drafts/[draftId]/page";
import DiscoveryPage from "@/app/projects/[projectId]/discovery/[conversationId]/page";
import AdminPage from "@/app/admin/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the tests read its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404", FORBIDDEN = "NEXT_HTTP_ERROR_FALLBACK;403";
/** The page's markup, or the digest of the interrupt it threw (notFound / forbidden). */
async function render(page: Promise<ReactElement> | ReactElement): Promise<{ html?: string; digest?: string }> {
  try { return { html: renderToStaticMarkup(await page) }; }
  catch (e) { const digest = (e as { digest?: string }).digest; if (!digest) throw e; return { digest }; }
}
const p = <T,>(x: T) => ({ params: Promise.resolve(x) });
let pkg: string; let rev: string; let delivery: string; let draft: string; let conversation: string;

type Ids = { projectId: string; packageId: string; revisionId: string; deliveryId: string };
const pages = (i: Ids) => ({
  project: () => ProjectPage(p({ projectId: i.projectId })),
  capabilities: () => CapabilitiesPage(p({ projectId: i.projectId })),
  coverage: () => CoveragePage(p({ projectId: i.projectId })),
  package: () => PackagePage(p({ projectId: i.projectId, packageId: i.packageId })),
  revision: () => RevisionPage(p({ projectId: i.projectId, packageId: i.packageId, revisionId: i.revisionId })),
  "new delivery": () => NewDelivery({ ...p({ projectId: i.projectId, packageId: i.packageId }), searchParams: Promise.resolve({}) }),
  "new version": () => NewDelivery({ ...p({ projectId: i.projectId, packageId: i.packageId }), searchParams: Promise.resolve({ delivery: i.deliveryId }) }),
  delivery: () => DeliveryPage(p({ projectId: i.projectId, packageId: i.packageId, deliveryId: i.deliveryId })),
});

beforeAll(async () => {
  await boot();
  pkg = (await q("create_package", [state.project, "Denials", U.stephen, rid()])).package_id;
  const content = { spec_set: { title: "S", text: "t" }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: { text: "p" },
    criteria: [{ id: "AC-1", text: "first", check: "unit test" }], tasks: [{ id: "T-1", criteria: ["AC-1"] }] };
  const r = await q("create_revision", [pkg, null, JSON.stringify(content), U.demo, rid()]); rev = r.revision_id;
  await q("declare_contribution", [rev, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [rev, r.content_sha256, U.demo, rid()]);
  await q("gate1_approve", [rev, r.content_sha256, U.stephen, rid(), null]);
  await q("submit_delivery", [pkg, null, "Denied delivery", rev, r.content_sha256, "commit 1", null, "Claude Code",
    JSON.stringify([{ human_id: U.demo, role: "contributor" }]), JSON.stringify([{ criterion_id: "AC-1", result: "pass", summary: "passes" }]), null, U.demo, rid()]);
  delivery = (await state.db!.query<{ id: string }>("select id from deliveries where package_id = $1", [pkg])).rows[0].id;
  draft = (await q("create_draft", [state.project, "Denied draft", U.demo, rid()])).draft_id;
  conversation = (await q("start_conversation", [state.project, draft, "denied intent", U.demo, rid()])).conversation_id;
});

describe("a denied page answers 404 or 403, never 200 with a refusal (denial-page-status, 1A)", () => {
  it("a permitted member still sees every project page", async () => {
    as(U.demo);
    for (const [name, page] of Object.entries(pages({ projectId: state.project, packageId: pkg, revisionId: rev, deliveryId: delivery })))
      expect((await render(page())).html, name).toBeTruthy();
    expect((await render(DraftPage(p({ projectId: state.project, draftId: draft })))).html).toBeTruthy();
    expect((await render(DiscoveryPage(p({ projectId: state.project, conversationId: conversation })))).html).toBeTruthy();
  });

  it("a non-member gets 404 on every project page, the same answer as for a project that does not exist", async () => {
    as(U.outsider);
    for (const [name, page] of Object.entries(pages({ projectId: state.project, packageId: pkg, revisionId: rev, deliveryId: delivery })))
      expect((await render(page())).digest, name).toBe(NOT_FOUND);
    // an existing draft and conversation of that project answer as a missing one does (#321 review L-2)
    for (const id of [draft, rid()]) expect((await render(DraftPage(p({ projectId: state.project, draftId: id })))).digest).toBe(NOT_FOUND);
    for (const id of [conversation, rid()]) expect((await render(DiscoveryPage(p({ projectId: state.project, conversationId: id })))).digest).toBe(NOT_FOUND);
  });

  it("a member asking for an id that does not exist gets 404", async () => {
    as(U.demo);
    const missing = pages({ projectId: rid(), packageId: rid(), revisionId: rid(), deliveryId: rid() });
    for (const [name, page] of Object.entries(missing)) expect((await render(page())).digest, name).toBe(NOT_FOUND);
    const missingChild = pages({ projectId: state.project, packageId: pkg, revisionId: rid(), deliveryId: rid() });
    for (const name of ["revision", "new version", "delivery"] as const) expect((await render(missingChild[name]())).digest, name).toBe(NOT_FOUND);
    expect((await render(DraftPage(p({ projectId: state.project, draftId: rid() })))).digest).toBe(NOT_FOUND);
    expect((await render(DiscoveryPage(p({ projectId: state.project, conversationId: rid() })))).digest).toBe(NOT_FOUND);
  });

  it("an admitted user whose role does not allow /admin gets 403; S still sees it; signed-out keeps the sign-in prompt", async () => {
    as(U.demo);
    expect((await render(AdminPage())).digest).toBe(FORBIDDEN);
    as(U.outsider);
    expect((await render(AdminPage())).digest).toBe(FORBIDDEN);
    as(U.stephen);
    expect((await render(AdminPage())).html).toContain("<h1>Organization</h1>");   // T-UX01-08: the glossary's name
    as(null);
    expect((await render(AdminPage())).html).toContain("Sign in to continue.");
    expect((await render(ProjectPage(p({ projectId: state.project })))).html).toContain("Sign in to continue.");
  });
});
