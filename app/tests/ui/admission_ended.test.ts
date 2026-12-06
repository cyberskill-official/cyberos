// REC-AUDIT-006 DB1-9 (Stephen chose option A): a person whose admission S ended is shown as "admission ended", not as waiting for a
// first admission, and S can still admit the person again. admitted_at is null in both states; the admission-ended decision tells
// them apart (DEC-248 clause 1). The Organization screen, S's My work and the person's own My work run on PGlite.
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
import { admissionEnds } from "@/domain/membership";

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
  });

  it("S's My work: the admission item says the admission ended; the never-admitted person's item does not", async () => {
    as(U.stephen);
    const html = renderToStaticMarkup(await Home({}));
    expect(html).toContain("Admit the person waiting: ended@example.test (admission ended) in the organization");
    expect(html).toMatch(/Admit the person waiting: pending@example\.test in the organization/);
  });

  it("the person's own My work says the owner ended the admission; a person never admitted still sees the waiting statement", async () => {
    as(ENDED);
    const ended = renderToStaticMarkup(await Home({}));
    expect(ended).toMatch(/The organization owner ended your admission on [^.]+\. Your work appears here again if the organization owner admits you again\./);
    expect(ended).not.toContain("Your account waits for admission");
    as(U.pending);
    const waiting = renderToStaticMarkup(await Home({}));
    expect(waiting).toContain("Your account waits for admission by the organization owner.");
    expect(waiting).not.toContain("ended your admission");
  });

  it("admitted again: the person is no longer listed as not admitted at all", async () => {
    await q(`select admit_user($1, 'ended@example.test', $2, $3)`, [ENDED, U.stephen, randomUUID()]);
    as(U.stephen);
    const html = renderToStaticMarkup(await AdminPage({ searchParams: Promise.resolve({}) }));
    expect(html).not.toMatch(/Admit ended@example\.test/);
  });
});
