// Self-test of the accessibility checks the smoke specs run (AC-45; e2e/a11y.ts): a seeded unlabelled input and a seeded status
// message outside a live region make the scan report a problem, and a seeded action that leaves focus on the page body makes the
// focus assertion fail — the same assertions the smoke fixtures make (e2e/fixtures.ts shot() and focusReturned()). The clean
// counterparts pass, so the failures come from the seeded defect. Runs offline (no app).
import { test as base, expect, type Page } from "@playwright/test";
import { act, focusAfter, problems, scan } from "./a11y";

// a page shaped like the app's: a labelled control, the shared live regions (app/src/ui/announce.tsx), an action marking settle
const page = (body: string, script = "") => `<!doctype html><html lang="en"><head><title>seeded</title></head><body><main>${body}</main>
  <script>const settle = () => { const d = document.documentElement; d.dataset.actionSettled = String(Number(d.dataset.actionSettled || 0) + 1); };
  const say = (t) => { document.querySelector('[role=status]').innerHTML = '<span data-action-message>' + t + '</span>'; };${script}</script></body></html>`;
const REGIONS = `<div class="action-status"><div role="status" aria-atomic="true" tabindex="-1"></div><div role="alert" aria-atomic="true" tabindex="-1"></div></div>`;
const seed = (p: Page, html: string) => p.setContent(html);

base("scan: a clean seeded page reports nothing", async ({ page: p }) => {
  await seed(p, page(`<label>Title <input></label> <input aria-label="Intent"> <select aria-label="Kind"><option>a</option></select>
    <textarea aria-label="Text"></textarea> <button>Save</button>${REGIONS}`, `say("Saved.");`));
  const r = await scan(p);
  expect(problems(r)).toEqual([]);
  expect(r.axe.passes).toBeGreaterThan(0);
});

base("scan fails on a seeded unlabelled input", async ({ page: p }) => {
  await seed(p, page(`<label>Title <input></label> <input id="bare">${REGIONS}`));
  const found = problems(await scan(p));
  expect(found.some((x) => x.startsWith("label: #bare"))).toBe(true);
  expect(found.some((x) => x.startsWith("programmatic-label: #bare"))).toBe(true);
  // the fixtures' assertion on this state fails
  expect(() => expect(found).toEqual([])).toThrow();
});

base("scan fails on a seeded input named only by its placeholder", async ({ page: p }) => {
  await seed(p, page(`<label>Title <input></label> <input placeholder="Reason">${REGIONS}`));
  expect(problems(await scan(p))).toEqual([expect.stringMatching(/^programmatic-label: input\[placeholder="Reason"\]/)]);
});

base("scan fails on a seeded unlabelled select and textarea", async ({ page: p }) => {
  await seed(p, page(`<select><option>a</option></select> <textarea></textarea>${REGIONS}`));
  const found = problems(await scan(p));
  expect(found.some((x) => x.startsWith("select-name:"))).toBe(true);
  expect(found.some((x) => x.startsWith("label:"))).toBe(true);
});

base("scan fails on a seeded low-contrast text (colour-contrast rule, T-UI01-03); the same text in a dark colour passes", async ({ page: p }) => {
  await seed(p, page(`<p id="faint" style="color:#bbbbbb;background:#ffffff">Recorded under the GOD role</p>${REGIONS}`));
  expect(problems(await scan(p))).toEqual([expect.stringMatching(/^color-contrast: #faint/)]);
  await seed(p, page(`<p id="dark" style="color:#45210e;background:#ffffff">Recorded under the GOD role</p>${REGIONS}`));
  expect(problems(await scan(p))).toEqual([]);
});

base("scan fails on a seeded status message outside a live region", async ({ page: p }) => {
  await seed(p, page(`<div><span data-action-message>Recorded.</span></div>
    <div>Not done: refused. <details><summary>Details</summary><code>CONFLICT (409)</code></details></div>${REGIONS}`));
  const found = problems(await scan(p));
  expect(found).toEqual([expect.stringMatching(/^status message outside a live region \(action-message\): Recorded\./),
    expect.stringMatching(/^status message outside a live region \(refusal-detail\): Not done: refused\./)]);
});

base("focus: back on the triggering control passes; on the message when the control is gone passes", async ({ page: p }) => {
  await seed(p, page(`<button id="keep">Record</button> <button id="gone">Mark ready</button>${REGIONS}`, `
    keep.onclick = () => setTimeout(() => { say("Recorded."); keep.focus(); settle(); }, 50);
    gone.onclick = () => setTimeout(() => { say("Marked ready."); gone.remove(); document.querySelector('[role=status]').focus(); settle(); }, 50);`));
  const a = await act(p, p.getByRole("button", { name: "Record" }));
  expect(await focusAfter(p, a, "record")).toMatchObject({ expected: "trigger", got: "trigger", ok: true });
  const b = await act(p, p.getByRole("button", { name: "Mark ready" }));
  expect(await focusAfter(p, b, "mark ready")).toMatchObject({ expected: "message", got: "message", ok: true });
});

base("focus fails when the app never reports the action settled (no result announced)", async ({ page: p }) => {
  // focus stays on the clicked control (Chromium's default), but the screen never announces a result: not a pass
  await seed(p, page(`<button id="keep">Record</button>${REGIONS}`, `keep.onclick = () => {};`));
  const a = await act(p, p.getByRole("button", { name: "Record" }));
  const c = await focusAfter(p, a, "record", 1_000);
  expect(c).toMatchObject({ settled: false, ok: false });
});

base("scan fails on a seeded refusal sentence outside a live region (no detail to recognize it by)", async ({ page: p }) => {
  await seed(p, page(`<button>Open</button> <span>Not opened: The server could not be reached; check your connection and try again.</span>${REGIONS}`));
  expect(problems(await scan(p))).toEqual([expect.stringMatching(/^status message outside a live region \(refusal-text\): Not opened: The server/)]);
});

base("focus fails on a seeded action that leaves focus on the page body", async ({ page: p }) => {
  // the control stays: focus dropped to the body instead of returning to it
  await seed(p, page(`<button id="keep">Record</button> <button id="gone">Mark ready</button>${REGIONS}`, `
    keep.onclick = () => setTimeout(() => { say("Recorded."); keep.blur(); settle(); }, 50);
    gone.onclick = () => setTimeout(() => { say("Marked ready."); gone.remove(); settle(); }, 50);`));
  const a = await act(p, p.getByRole("button", { name: "Record" }));
  const c = await focusAfter(p, a, "record");
  expect(c).toMatchObject({ expected: "trigger", got: "body", ok: false });
  expect(() => expect(c).toMatchObject({ ok: true })).toThrow();   // the fixtures' assertion fails
  // the control is gone and nothing took focus: the body again, where the message was expected
  const b = await act(p, p.getByRole("button", { name: "Mark ready" }));
  expect(await focusAfter(p, b, "mark ready")).toMatchObject({ expected: "message", got: "body", ok: false });
});
