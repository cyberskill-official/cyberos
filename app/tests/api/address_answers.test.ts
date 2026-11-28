// T-DAY01-03 (plan §6 row DAY-05, the address part; REQ-DAY-02, AC-DAY-05, AC-77): after the collapse by role every tab address
// answers as before — a member sees its content, a non-member gets 404, a signed-out person the sign-in screen — and a tab behind
// "More" for the viewer opens with "More" expanded on that tab. The real pages are rendered against the PGlite-backed harness.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import ProjectPage from "@/app/projects/[projectId]/page";
import CapabilitiesPage from "@/app/projects/[projectId]/capabilities/page";
import CoveragePage from "@/app/projects/[projectId]/coverage/page";
import PackagePage from "@/app/projects/[projectId]/packages/[packageId]/page";
import AdminPage from "@/app/admin/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
async function render(page: Promise<ReactElement> | ReactElement): Promise<{ html?: string; digest?: string }> {
  try { return { html: renderToStaticMarkup(await page) }; }
  catch (e) { const digest = (e as { digest?: string }).digest; if (!digest) throw e; return { digest }; }
}
let pkg: string;
const sp = (tab?: string) => Promise.resolve(tab ? { tab } : {});
const addresses = () => ({
  "project": () => ProjectPage({ params: Promise.resolve({ projectId: state.project }), searchParams: sp() }),
  "project ?tab=people": () => ProjectPage({ params: Promise.resolve({ projectId: state.project }), searchParams: sp("people") }),
  "project ?tab=records": () => ProjectPage({ params: Promise.resolve({ projectId: state.project }), searchParams: sp("records") }),
  "capabilities": () => CapabilitiesPage({ params: Promise.resolve({ projectId: state.project }) }),
  "coverage": () => CoveragePage({ params: Promise.resolve({ projectId: state.project }) }),
  "package ?tab=history": () => PackagePage({ params: Promise.resolve({ projectId: state.project, packageId: pkg }), searchParams: sp("history") }),
});
const moreOpen = (html: string) => /<details class="app-more" data-more="true" open="">/.test(html);

beforeAll(async () => {
  await boot();
  pkg = (await q("create_package", [state.project, "Addresses", U.stephen, randomUUID()])).package_id;
});

describe("every tab address answers as before (AC-DAY-05)", () => {
  it("a member sees each; a non-member gets 404; signed out shows the sign-in screen", async () => {
    for (const [name, page] of Object.entries(addresses())) {
      as(U.demo); expect((await render(page())).html, name).toBeTruthy();
      as(U.outsider); expect((await render(page())).digest, name).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
      as(null); expect((await render(page())).html, name).toContain("Sign in");
    }
  });
});

describe("a stored address of a tab behind More opens More expanded on it (AC-77)", () => {
  it("member: Records, History, Capabilities and releases, Coverage open More; the Work tab does not", async () => {
    as(U.demo);
    const a = addresses();
    for (const name of ["project ?tab=records", "package ?tab=history", "capabilities", "coverage", "project ?tab=people"] as const)
      expect(moreOpen((await render(a[name]())).html!), name).toBe(true);
    expect(moreOpen((await render(a.project())).html!)).toBe(false);
  });
  it("the approver: People and settings is up front", async () => {
    as(U.stephen);
    const html = (await render(addresses()["project ?tab=people"]())).html!;
    expect(moreOpen(html)).toBe(false);
    expect(html.slice(html.indexOf('aria-label="Project"')).split("<details")[0]).toContain(">People and settings</a>");
  });
  it("the organization owner: an address of AI behind More opens it while no profile and no maintenance item exist, else up front", async () => {
    as(U.stephen);
    const html = (await render(AdminPage({ searchParams: Promise.resolve({ tab: "ai" }) }))).html!;
    const profiles = (await state.db!.query<{ n: number }>("select count(*)::int as n from profiles")).rows[0].n;
    expect(moreOpen(html)).toBe(profiles === 0);
    expect(html).toContain('aria-current="page" href="/admin?tab=ai">AI</a>');
  });
});
