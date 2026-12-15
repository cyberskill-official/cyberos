// REC-AUDIT-005 db-discovery-ai-1#1, #2, #3 (REQ-J02-04, AC-08; spec section 13 "Save conflict"): the draft editor manufactured a
// conflict out of the user's own save. #1: a retry after a lost answer went out with a new request id, so save_draft recorded it as a
// conflict against the save that had happened; #2: Save stayed enabled while a save was in flight, so a double click did the same;
// #3: "Re-apply mine" saved the text captured at the conflict, not the box, and a successful save dropped the kept copy of text
// typed meanwhile. The component runs no browser here: its rules are pure helpers, and the source is checked to use them.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { boot, as, req, ctx, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { PUT as draftPut } from "@/app/api/v1/projects/[projectId]/drafts/[draftId]/route";
import { keptContent } from "@/app/projects/[projectId]/drafts/[draftId]/DraftEditor";
import { intentRequest } from "@/ui/outcomes";
import { createElement, type ReactElement } from "react";
import { createRequire } from "node:module";
import { ConflictState } from "@/app/projects/[projectId]/drafts/[draftId]/ConflictState";

const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "drafts", "[draftId]", "DraftEditor.tsx"), "utf8");
beforeAll(boot);

describe("a retry of a save whose answer was lost is replayed, not stored again as a conflict (#1)", () => {
  it("the editor keeps one request id per intent (draft, version, content) and sends it", () => {
    // the intent form of the shared action hook (T-STATE02-02, REQ-UI-03 (7)): the intent is the method, the address and the body
    // (draft, version, content); the server's decision (saved or conflict) settles it, so an unanswered or refused save keeps its id
    expect(src).toMatch(/const r = await sendIntent\(\{ url: `\/api\/v1\/projects\/\$\{projectId\}\/drafts\/\$\{draftId\}`, body: \{ expectedVersion, content \}, method: "PUT",\s*settled: \(x\) => saveOutcome\(\{ ok: x\.ok, status: x\.status \?\? 0, data: x\.data \}\)\.kind !== "message" \}\);/);
    expect(src).not.toMatch(/randomUUID|requestId/);
  });
  it("the same id on the same version replays the save; a fresh id would have recorded a conflict", async () => {
    as(U.demo);
    const draft = (await state.db!.query<{ r: { draft_id: string } }>(`select create_draft($1, 'Lost answer', $2, $3) as r`, [state.project, U.demo, randomUUID()])).rows[0].r.draft_id;
    const put = (b: unknown) => res(draftPut(req("PUT", b), ctx({ projectId: state.project, draftId: draft })));
    let n = 0; const fresh = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
    const content = { intent: "mine" };
    const i = intentRequest(null, JSON.stringify([draft, 0, content]), fresh);
    expect((await put({ expectedVersion: 0, content, requestId: i.id })).status).toBe(200);           // saved; the answer is lost
    const retry = intentRequest(i, JSON.stringify([draft, 0, content]), fresh);
    expect(retry.id).toBe(i.id);
    const again = await put({ expectedVersion: 0, content, requestId: retry.id });
    expect(again.status).toBe(200); expect(again.body).toMatchObject({ status: "saved", version: 1 });
    const rows = (await state.db!.query<{ kind: string }>(`select kind from draft_versions where draft_id = $1 order by version`, [draft])).rows;
    expect(rows.map((r) => r.kind)).toEqual(["accepted"]);                                            // no conflict row of one's own save
    expect((await put({ expectedVersion: 0, content, requestId: randomUUID() })).status).toBe(409);   // what a new id per click got
  });
});

describe("Save is off while a save is in flight (#2)", () => {
  it("busy from the request until its answer is shown, in the same update as the message", () => {
    expect(src).toMatch(/setSaving\(true\);\s*try \{[\s\S]*\} finally \{ setSaving\(false\); \}/);
    expect(src).toMatch(/<button disabled=\{saving\} onClick=\{[^\n]*\}>Save<\/button>/);
    expect(src).toMatch(/function keepMine\([^)]*\) \{\s*if \(saving\) return;/);
  });
});

describe("Re-apply mine saves the box when it was edited after the conflict, else the kept contribution (#3)", () => {
  const yours = { intent: "mine, as kept by the conflict" };
  it("keptContent", () => {
    expect(keptContent("same", "same", yours)).toEqual({ content: yours, edited: false });
    expect(keptContent('{"intent": "typed after the conflict"}', "same", yours)).toEqual({ content: { intent: "typed after the conflict" }, edited: true });
    // the box no longer held the sent text when the conflict appeared (typed while the save was in flight): the box is saved
    expect(keptContent('{"intent": "typed in flight"}', null, yours)).toEqual({ content: { intent: "typed in flight" }, edited: true });
    expect(() => keptContent("not json", "same", yours)).toThrow();
  });
  it("the editor uses it on the current version, and a save drops the kept copy only when it is the text that was saved", () => {
    expect(src).toMatch(/try \{ k = keptContent\(text, atConflict\.current, yours\); \} catch \{ s\.fail\("Content must be valid JSON"\); return; \}/);
    expect(src).toMatch(/onKeepMine=\{\(yours\) => keepMine\(yours\.content, conflict\.current\.version\)\}/);
    expect(src).toMatch(/if \(store\.get\(key\) === sent\) store\.del\(key\);/);
    expect(src).not.toMatch(/\n\s*store\.del\(key\); setVersion/);
  });
});

// review round 1: "Re-apply mine" returned silently while a save was in flight (keepMine's guard); the button now shows it is off
describe("Re-apply mine is off while a save is in flight", () => {
  const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
  const conflict = { status: "conflict" as const, current: { version: 2, content: { intent: "theirs" } }, yours: { base_version: 1, content: { intent: "mine" }, content_sha256: "a".repeat(64) } };
  const html = (busy?: boolean) => renderToStaticMarkup(createElement(ConflictState, { conflict, busy, onRetryOnCurrent: () => undefined, onKeepMine: () => undefined } as Parameters<typeof ConflictState>[0]));
  it("the conflict panel disables Re-apply mine while busy, and only then", () => {
    expect(html(true)).toMatch(/<button disabled="">Re-apply mine on top of current<\/button>/);
    expect(html(true)).toMatch(/<button disabled="">Continue from current<\/button>/);   // a Continue during a re-apply save would let the next Save undo it
    expect(html(false)).toMatch(/<button>Continue from current<\/button>/);
    expect(html(false)).toMatch(/<button>Re-apply mine on top of current<\/button>/);
    expect(html()).toMatch(/<button>Re-apply mine on top of current<\/button>/);
  });
  it("the draft editor and Discovery pass their in-flight state to it", () => {
    expect(src).toMatch(/<ConflictState conflict=\{conflict\} busy=\{saving\}/);
    const discovery = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]", "Discovery.tsx"), "utf8");
    expect(discovery).toMatch(/<ConflictState conflict=\{conflict\} busy=\{busy \|\| applying\}/);   // also while the area is busy (REC-AUDIT-006 UI-1)
  });
});
