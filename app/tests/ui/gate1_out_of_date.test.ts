// REC-AUDIT-005 db-gates-1#5 (spec section 13 "Superseded scope: Out of date label; reconciled resubmission path shown"): an
// out-of-date revision offered Approve, which always answered 412 and showed "your view is out of date" with identical digests and
// a Reload that changed nothing. Approve is now off on an out-of-date revision, for everyone, and the page says why and the way on.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import RevisionPage from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function; the test reads its documented fields
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
const content = (n: string) => JSON.stringify({ spec_set: { n }, policy_version: "CONST-SDD-001 v0.7", adr_refs: [], plan: {}, tasks: [{ id: "T", criteria: ["AC-14"] }],
  criteria: [{ id: "AC-14", text: "supersede", check: "vitest" }] });
const REASON = "This revision cannot be approved: it builds on a revision that is no longer the current approved one.";
let pkg: string; let stale: string;
const page = async (rev: string) => renderToStaticMarkup(await RevisionPage({ params: Promise.resolve({ projectId: state.project, packageId: pkg, revisionId: rev }) }));
const readyRev = async (n: string, pred: string | null) => {   // authored by a member, so the approver needs no review
  const r = await q("create_revision", [pkg, pred, content(n), U.demo, rid()]);
  await q("declare_contribution", [r.revision_id, U.demo, "authored", null, U.demo, rid()]);
  await q("mark_ready", [r.revision_id, r.content_sha256, U.demo, rid()]);
  return r as { revision_id: string; content_sha256: string };
};

beforeAll(async () => {
  await boot();
  pkg = (await q("create_package", [state.project, "Siblings", U.stephen, rid()])).package_id;
  const base = await readyRev("base", null);
  await q("gate1_approve", [base.revision_id, base.content_sha256, U.stephen, rid(), null]);
  const won = await readyRev("won", base.revision_id); stale = (await readyRev("lost", base.revision_id)).revision_id;
  await q("gate1_approve", [won.revision_id, won.content_sha256, U.stephen, rid(), null]);
});

describe("an out-of-date revision offers no Approve and shows the way on (db-gates-1#5)", () => {
  it("the approver sees the reason and the package page link, and no Approve button", async () => {
    as(U.stephen); const html = await page(stale);
    expect(html).toContain("Out of date (superseded scope");
    expect(html).toContain(REASON);
    expect(html).toContain(`make a new revision from the current approved revision on the <a href="/projects/${state.project}/packages/${pkg}">package page</a>`);
    expect(html).not.toMatch(/Approve this (content|plan)/);
    expect(html).not.toContain("Gate 1 rationale (one line)");
  });
  it("a member sees the same reason, not \"Awaiting the designated approver\"", async () => {
    as(U.demo); const html = await page(stale);
    expect(html).toContain(REASON);
    expect(html).not.toContain("Awaiting the designated approver");
  });
});
