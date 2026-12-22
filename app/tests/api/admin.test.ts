// REC-AUDIT-004 F-053: the organization administration of J-01 (REQ-J01-02, REQ-J01-04, AC-36, AC-03, DEC-073) has screens.
// S: admit users, create a project with its approver, appoint or replace an approver, designate the evidence reviewer, grant and
// revoke GOD (/admin). A: add and remove members, pause and resume AI with a reason (project page). The resume view's admission
// item links to the admission section. Render tests (renderToStaticMarkup of the server pages, as T-EVID01-03); the actions
// post to the existing routes, whose status codes the route tests already pin.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, state, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { ItemList, type Item } from "@/ui/ItemList";
import AdminPage from "@/app/admin/page";
import ProjectPage from "@/app/projects/[projectId]/page";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: Record<string, unknown> }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const admin = async () => renderToStaticMarkup(await AdminPage());
const project = async () => renderToStaticMarkup(await ProjectPage({ params: Promise.resolve({ projectId: state.project }) }));

beforeAll(boot);

describe("organization administration screens (audit4-F053)", () => {
  it("S sees pending users with an Admit control, a create-project form, approver and evidence-reviewer controls per project, and GOD grant/revoke", async () => {
    as(U.stephen);
    const html = await admin();
    expect(html).toContain('id="admission"');
    expect(html).toMatch(/pending@example\.test[\s\S]*?<button[^>]*>Admit this person<\/button>/);   // T-DAY01-09 (DEC-314, Q5)
    expect(html).toMatch(/<form[^>]*aria-label="Create project"/);
    // W1-F1 (DEC-346, DEC-347): each role is a read-only line with its own action; the choice opens only on that action
    expect(html).toMatch(/Approver: <strong>[^<]+<\/strong> <button[^>]*>(Change approver|Choose an approver)<\/button>/);
    expect(html).toMatch(/Evidence reviewer<\/a>: <strong>[^<]+<\/strong>/);
    expect(html).not.toMatch(/aria-label="Approver of First project"/);
    expect(html).toMatch(/reviewer\.synthetic@example\.test[\s\S]*?<button[^>]*>Grant override right<\/button>/);
  });
  it("S sees the seed load panel; before the handover load it says not loaded (AC-19, 0098)", async () => {
    as(U.stephen);
    const html = await admin();
    expect(html).toContain("<p>The seed holds the records of this product.</p>");   // not the heading again (ux01-08-review-lows)
    expect(html).not.toContain("(T-SETUP01-02)");
    expect(html).toContain("Not loaded. The seed is loaded once, by the organization owner, with the load script at handover");   // T-DAY01-09 (DEC-314, Q5)
    expect(html).not.toContain("loads it once");   // who loads the seed is said once (review L-7 of N2)
  });
  it("S sees the AI profiles section; a fresh installation says AI is off (T-DIST01-07, REQ-DIST-08)", async () => {
    as(U.stephen);
    const html = await admin();
    expect(html).toContain('id="ai-profiles"');
    expect(html).toContain("AI is off: no profile is enabled.");
  });
  it("S sees the recovery import form (T-PORT01-03): every control labelled, the claims-only rule stated", async () => {
    as(U.stephen);
    const html = await admin();
    expect(html).toContain('id="recovery-import"');
    expect(html).toMatch(/<form[^>]*aria-label="Recovery import"/);
    for (const label of ["Project", "Archive \\(zip\\)", "Origin", "Identity map"]) expect(html).toMatch(new RegExp(`<label>${label}[^<]*<(select|input|textarea)`));
    expect(html).toMatch(/kept as claims: read-only history that grants nothing/);
    expect(html).toMatch(/<button type="submit" disabled="">Import archive as claims<\/button>/);
  });
  it("anyone else is refused the administration screen", async () => {
    as(U.demo);
    await expect(admin()).rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;403" });   // 403, a role (denial-page-status, 1A)
    await expect(q("org_admin_view", [U.demo])).rejects.toThrow(/ERR_FORBIDDEN/);
  });
  it("the approver's project page offers add/remove member and AI pause with a reason; another member's does not", async () => {
    as(U.stephen);
    const html = await project();
    expect(html).toMatch(/aria-label="Add member"/);
    expect(html).toMatch(/reviewer\.synthetic@example\.test[\s\S]*?<button[^>]*>Remove<\/button>/);
    expect(html).toMatch(/AI assistance: active[\s\S]*?aria-label="Pause reason"/);
    await q("set_ai_pause", [state.project, true, "budget review", U.stephen, randomUUID()]);
    expect(await project()).toMatch(/AI assistance: paused \(budget review\)[\s\S]*?<button[^>]*>Resume AI<\/button>/);
    as(U.demo);
    const member = await project();
    expect(member).not.toMatch(/aria-label="Add member"/);
    expect(member).not.toMatch(/>Resume AI</);
  });
  it("the resume view's admission item links to the admission section (AC-36: every item links to its record)", async () => {
    const rv = await q("resume_view", [U.stephen]) as { admission: Item[] };
    expect(rv.admission.map((i) => i.kind)).toEqual(["admission"]);
    expect(renderToStaticMarkup(ItemList({ items: rv.admission }))).toMatch(/<a href="\/admin#admission">Signed in, not yet admitted: pending@example\.test<\/a>/);
  });
});

// REC-AUDIT-005 db-storage-ops-1#9: the import list showed only the claims of records and events, so an import whose records
// contradict this project's own looked like one with none. Every outcome the import recorded that is not zero is now named.
describe("the recovery import list names every outcome of an import (db-storage-ops-1#9)", () => {
  const row = async (summary: Record<string, unknown>, complete: boolean) => state.db!.query(`insert into recovery_imports (project_id, export_id, manifest, manifest_sha256,
    provenance, identity_map, summary, complete, imported_by, request_id) values ($1, $2, '{}', $3, 'recorded-export', '{}', $4, $5, $6, $7)`,
    [state.project, randomUUID(), randomUUID().replace(/-/g, "").padEnd(64, "0"), JSON.stringify(summary), complete, U.stephen, randomUUID()]);
  it("records that differ, events claimed before and attachments checked or missing are shown in plain words; an import with none says so", async () => {
    await row({ records: { held: 1, differs: 2, claim: 3, claimed_before: 0, missing: 1 }, events: { present: 0, claimed_before: 4, claim: 5 },
      attachments: { held: 0, bytes_verified: 6, missing: 1 }, actors: { mapped: [], unmapped: ["x"] } }, false);
    await row({ records: { held: 0, differs: 0, claim: 0, claimed_before: 0, missing: 0 }, events: { present: 0, claimed_before: 0, claim: 0 },
      attachments: { held: 0, bytes_verified: 0, missing: 0 }, actors: { mapped: [], unmapped: [] } }, true);
    as(U.stephen);
    const html = (await admin()).replace(/<!-- -->/g, "");
    expect(html).toContain(", incomplete; records: 3 kept as claims, 1 already held here, 2 differ from this project&#x27;s own, which stands, 1 declared missing;"
      + " events: 5 kept as claims, 4 already claimed by an earlier import; attachments: 6 checked against their SHA-256 but not stored, 1 declared missing; 1 people unmapped");
    expect(html).toContain("; nothing kept, held or missing; 0 people unmapped");
  });
});
