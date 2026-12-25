// T-ENT01-06 (REQ-ENT-05, DEC-593; review of 0a1a86d20, L-2): what the button of the list sends. The row button "Export this
// project" sends the kind "project-archive" and the id of its own project to the export address, gives the answer to the download
// (src/ui/archive.ts, tested in tests/export_archive_complete.test.ts), and shows its summary. A refusal shows its text and downloads nothing. The server's rules are in tests/api/export_after_end.test.ts.
// The suite has no DOM: the test calls the component as a function, with stand-ins for the hooks of React, and presses the button.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { createRequire } from "node:module";
import { Fragment, createElement, isValidElement, type ReactElement, type ReactNode } from "react";

const h = { slots: [] as unknown[], i: 0 };
const downloads = vi.fn();
vi.mock("react", async (orig) => ({
  ...(await orig<typeof import("react")>()),
  useState: (init: unknown) => {
    const k = h.i++;
    if (!(k in h.slots)) h.slots[k] = typeof init === "function" ? (init as () => unknown)() : init;
    return [h.slots[k], (v: unknown) => { h.slots[k] = typeof v === "function" ? (v as (x: unknown) => unknown)(h.slots[k]) : v; }];
  },
  useRef: (init: unknown) => { const k = h.i++; if (!(k in h.slots)) h.slots[k] = { current: init }; return h.slots[k]; },
  useEffect: () => undefined, useCallback: (f: unknown) => f, useMemo: (f: () => unknown) => f(), useContext: () => null,
  useTransition: () => [false, (f: () => void) => f()],
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined, push: () => undefined }) }));
vi.mock("@/ui/archive", async (orig) => ({ ...(await orig<object>()), saveArchive: downloads }));
const { ExportAfterEnd } = await import("@/app/admin/ExportAfterEnd");
const { ARCHIVE_PERSONS } = await import("@/ui/archive");
const { ExportSummary } = await import("@/ui/ExportSummary");
const { renderToStaticMarkup } = createRequire(import.meta.url)("react-dom/server") as { renderToStaticMarkup: (el: ReactElement) => string };

const projects = [{ project_id: "11111111-1111-4111-8111-111111111111", name: "First project", last: null }, { project_id: "22222222-2222-4222-8222-222222222222", name: "Other project", last: null }];
const render = () => { h.i = 0; return ExportAfterEnd({ projects }); };
type P = { children?: ReactNode; "aria-label"?: string; onClick?: () => void };
const all = (n: ReactNode): ReactElement<P>[] => Array.isArray(n) ? n.flatMap(all) : isValidElement<P>(n) ? [n, ...all(n.props.children)] : [];
const button = (name: string) => all(render()).find((e) => e.type === "button" && e.props["aria-label"] === `Export this project: ${name}`)!;
/** The messages of the result region, as text. */
const said = () => h.slots.filter((v): v is { message: ReactNode } => !!v && typeof v === "object" && "message" in v)
  .map((v) => renderToStaticMarkup(createElement(Fragment, null, v.message))).join(" ");
const answer = (status: number, body: unknown) => vi.fn(async (..._a: [string, RequestInit]) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));
const press = async (name: string, fetcher: ReturnType<typeof answer>) => { vi.stubGlobal("fetch", fetcher); button(name).props.onClick!(); await vi.waitFor(() => expect(said()).not.toBe("")); };

beforeEach(() => {
  h.slots = []; downloads.mockClear();
  vi.stubGlobal("document", { activeElement: null, body: {}, documentElement: { dataset: {} } }); vi.stubGlobal("HTMLElement", class {});
});
afterEach(() => vi.unstubAllGlobals());

describe("the export button of the list after the end", () => {
  it("the name of the button starts with the words that it shows", () => {
    for (const p of projects) expect(button(p.name).props["aria-label"]!.startsWith(String(button(p.name).props.children))).toBe(true);
  });
  it("says before the export that the file holds the names and the work emails of people (DEC-612)", () => {
    const html = renderToStaticMarkup(createElement(Fragment, null, render()));
    expect(html).toContain(ARCHIVE_PERSONS); expect(html.indexOf(ARCHIVE_PERSONS)).toBeLessThan(html.indexOf("<button"));
  });
  it("an export whose file was not saved says so, and shows no summary", async () => {
    for (const [r, words] of [[{ ok: false, lost: "The content did not arrive." }, "Other project not exported: The content did not arrive. No file was saved."], [{ ok: false, refused: { ok: false, status: 404, data: { error: "NOT_FOUND" } } }, "No file was saved."]] as const) {
      h.slots = []; downloads.mockResolvedValueOnce(r);
      await press("Other project", answer(201, { export_id: "e-2" }));
      expect(said()).toContain(words); expect(all(render()).some((e) => e.type === ExportSummary)).toBe(false);
    }
  });
  it("sends the archive export of its own project, one time, and downloads the answer", async () => {
    const data = { export_id: "e-1", parts: [], next: null };
    downloads.mockResolvedValueOnce({ ok: true, id: "e-1", manifest: { kind: "project-archive", attachments: [], completeness: { complete: true, missing: [], externalOnly: [] } } });
    const fetcher = answer(201, data);
    await press("Other project", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0]; const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect([url, init.method]).toEqual(["/api/v1/exports", "POST"]);
    expect(body).toEqual({ kind: "project-archive", scope: { projectId: projects[1].project_id }, requestId: expect.stringMatching(/^[0-9a-f-]{36}$/) });
    expect(downloads).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(data), projects[1].project_id);
    expect(said()).toContain("Other project exported.");
    expect(all(render()).some((e) => e.type === ExportSummary)).toBe(true);
  });
  it("a refusal names the project, downloads nothing, and shows no summary", async () => {
    await press("First project", answer(404, { error: "NOT_FOUND", message: "The record named does not exist." }));
    expect(said()).toContain("First project not exported");
    expect(downloads).not.toHaveBeenCalled();
    expect(all(render()).some((e) => e.type === ExportSummary)).toBe(false);
  });
});
