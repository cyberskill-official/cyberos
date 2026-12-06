// REC-AUDIT-006 DB1-9 (Stephen chose option A): a person whose admission S ended is shown as "admission ended", not as waiting for a
// first admission, and S can still admit the person again. admitted_at is null in both states; the admission-ended decision tells
// them apart (DEC-248 clause 1). No count line counts an ended person as waiting. The Organization screen, Home as S over the real
// resume_view, and the person's own My work run on PGlite.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import type { ReactElement } from "react";
import { boot, as, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
vi.mock("next/navigation", async (orig) => ({ ...(await orig<object>()), useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
import AdminPage from "@/app/admin/page";
import Home from "@/app/page";
import { admissionEnds, markEndedAdmissions } from "@/domain/membership";
import { admissionCount, groupQueue } from "@/ui/steps";

const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };
const ENDED = randomUUID();
const q = (sql: string, p: unknown[] = []) => state.db!.query(sql, p);

describe("admissionEnds: the latest end of each person", () => {
  it("keys by user id or email, keeps the latest time, and skips a row with no key", () => {
    const rows = [{ subject_user: "u1", email: "a@x.test", decided_at: "2026-12-01T00:00:00Z" },
      { subject_user: "u1", email: "a@x.test", decided_at: "2026-12-03T00:00:00Z" },
      { subject_user: null, email: "b@x.test", decided_at: "2026-12-02T00:00:00Z" }];
    expect([...admissionEnds(rows, "subject_user")]).toEqual([["u1", "2026-12-03T00:00:00.000Z"]]);
    expect([...admissionEnds(rows, "email")]).toEqual([["a@x.test", "2026-12-03T00:00:00.000Z"], ["b@x.test", "2026-12-02T00:00:00.000Z"]]);
    expect(admissionEnds([], "email").size).toBe(0);
  });
});

describe("admissionCount: an ended admission is not counted as waiting", () => {
  it("names the people waiting and, apart from them, the ended admissions", () => {
    expect(admissionCount(0, 0)).toBeNull();
    expect(admissionCount(1, 0)).toBe("One person waits for admission.");
    expect(admissionCount(3, 0)).toBe("3 people wait for admission.");
    expect(admissionCount(0, 1)).toBe("The admission of one person ended.");
    expect(admissionCount(2, 2)).toBe("2 people wait for admission. The admissions of 2 people ended.");
  });
});

describe("an ended admission is shown as ended (PGlite)", () => {
  beforeAll(async () => {
    await boot();
    await q(`insert into users (id, email, admitted_at, admitted_by) values ($1, 'ended@example.test', now(), $2)`, [ENDED, U.stephen]);
    const r = (await q(`select end_admission($1, 'left the organization', $2, $3) as r`, [ENDED, U.stephen, randomUUID()])).rows[0] as { r: { status: string } };
    expect(r.r.status).toBe("ended");
  });

  it("Organization: the person is listed as admission ended with Admit this person again; a person never admitted stays waiting", async () => {
    as(U.stephen);
    const html = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({}) }));
    expect(html).toMatch(/ended@example\.test <small>admission ended [^<]+<\/small> <button aria-label="Admit ended@example\.test again"[^>]*>Admit this person again<\/button>/);
    expect(html).toMatch(/pending@example\.test <small>signed in [^<]+<\/small> <button aria-label="Admit pending@example\.test"[^>]*>Admit this person<\/button>/);
    expect(html).not.toMatch(/ended@example\.test <small>signed in/);
    expect(html).toContain("<p>One person waits for admission. The admission of one person ended.</p>");
  });

  it("S's My work: the admission item of the ended person says to admit the person again, not that the person waits", async () => {
    const ends = (await q(`select subject_user, email, decided_at from installation_decisions where method = 'admission-ended'`)).rows as Array<{ subject_user: string; email: string; decided_at: string }>;
    const items = [{ kind: "admission", label: "x", subject: "ended@example.test", at: null }, { kind: "admission", label: "y", subject: "pending@example.test", at: null }];
    const turn = groupQueue({ projects: [], admission: markEndedAdmissions(items, ends) }, () => "")["your turn"].map((g) => g.sentence);
    expect(turn).toEqual(["Admit the person again: ended@example.test (admission ended) in the organization.", "Admit the person waiting: pending@example.test in the organization."]);
    expect(markEndedAdmissions(items, null)).toEqual(items);   // a failed read marks nothing
  });

  it("Home as S, over the real resume_view: the ended person's item says to admit again, and no line counts that person as waiting", async () => {
    as(U.stephen);
    const html = renderToStaticMarkup(await Home({}));
    expect(html).toContain("Admit the person again: ended@example.test (admission ended) in the organization");
    expect(html).not.toMatch(/Admit the person waiting: ended@example\.test/);
    expect(html).toContain("Admit the person waiting: pending@example.test in the organization");
    // S's setup step names the ended admission apart and counts only the never-admitted person as waiting
    expect(html).toContain(">One person waits for admission. The admission of one person ended.</a>");
    expect(html).not.toMatch(/2 people wait for admission/);
  });

  it("the person's own My work keeps the waiting statement, as REQ-KEY-09 says", async () => {
    as(ENDED);
    expect(renderToStaticMarkup(await Home({}))).toContain("Your account waits for admission by the organization owner.");
  });

  it("admitted again: the person is no longer listed as not admitted at all", async () => {
    await q(`select admit_user($1, 'ended@example.test', $2, $3)`, [ENDED, U.stephen, randomUUID()]);
    as(U.stephen);
    const html = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({}) }));
    expect(html).not.toMatch(/Admit ended@example\.test/);
  });
});
