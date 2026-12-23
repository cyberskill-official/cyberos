// Accessibility checks of the Playwright smoke (T-QUAL01-06; REQ-UI-01, AC-45, DEC-146). This file is the one implementation: the
// smoke fixtures (e2e/fixtures.ts) scan every screenshot state with it and assert focus after each refreshing action a spec
// exercises, and a11y.selftest.spec.ts proves that a seeded unlabelled input and a seeded action leaving focus on the page body
// each make it fail.
//   scan        axe-core's rules for a control without a label or accessible name, its colour-contrast rule (T-UI01-03), a programmatic label on every input, select and
//               textarea (axe also counts a placeholder as a name; REQ-UI-01 does not), and the live-region rule axe has none for:
//               every action message (the shared region's [data-action-message], app/src/ui/announce.tsx) and every refusal's
//               detail (app/src/ui/refusal.tsx, shown only as an action's result) sits inside a live region
//   focus       after an action: the triggering control while it is usable on the screen, else the message announcing the result
//               (a live region with text); never the page body
import AxeBuilder from "@axe-core/playwright";
import type { ElementHandle, Locator, Page } from "@playwright/test";

/** axe-core rules for "a control without a label or accessible name" (inputs, selects, textareas, buttons, ARIA widgets). */
export const NAME_RULES = ["label", "select-name", "button-name", "input-button-name", "aria-input-field-name", "aria-toggle-field-name", "aria-command-name"];
/** The colour-contrast rule (T-UI01-03, plan §13): an added check on every screen reached, claiming no WCAG conformance (spec §13). */
export const CONTRAST_RULES = ["color-contrast"];
/** A live region: role status, alert or log, or an aria-live other than off. */
export const LIVE = '[role="status"],[role="alert"],[role="log"],[aria-live]:not([aria-live="off"])';

export type Violation = { rule: string; help: string; nodes: Array<{ target: string; html: string }> };
export type Unannounced = { kind: "action-message" | "refusal-detail" | "refusal-text"; text: string; html: string };
export type ScanReport = { url: string; at: string; axe: { version: string; rules: string[]; violations: Violation[]; passes: number; contrastUndetermined: number }; liveRegions: { unannounced: Unannounced[] } };
export type FocusCheck = { action: string; settled: boolean; expected: "trigger" | "message" | "kept"; got: "trigger" | "message" | "kept" | "body" | "other"; active: string; ok: boolean };

/** Scan the current screen state. A clean state has no violation and no unannounced message. */
export async function scan(page: Page): Promise<ScanReport> {
  const axe = await new AxeBuilder({ page }).withRules([...NAME_RULES, ...CONTRAST_RULES]).analyze();
  const unannounced = await page.evaluate((live) => {
    const out: Array<{ kind: "action-message" | "refusal-detail" | "refusal-text"; text: string; html: string }> = [];
    const outside = (e: Element) => !e.closest(live);
    for (const e of document.querySelectorAll("[data-action-message]")) if (outside(e)) out.push({ kind: "action-message", text: (e.textContent ?? "").trim().slice(0, 200), html: e.outerHTML.slice(0, 300) });
    // a refusal's folded detail: refusal() marks it with data-refusal (app/src/ui/refusal.tsx REFUSAL_ATTR); a screen's own
    // detail of the same form, <details><summary>Details</summary><code>CODE (status)…</code></details>, is still found by its form
    for (const d of document.querySelectorAll("details")) {
      const form = d.querySelector(":scope > summary")?.textContent?.trim() === "Details" && d.querySelector(":scope > code");
      if ((d.hasAttribute("data-refusal") || form) && outside(d)) {
        const host = d.parentElement ?? d;
        out.push({ kind: "refusal-detail", text: (host.textContent ?? "").trim().slice(0, 200), html: host.outerHTML.slice(0, 300) });
      }
    }
    // a refusal sentence without a detail (app/src/ui/refusal.tsx with no response, or a screen's own refusal text), recognized by
    // its wording: any element whose own text starts "Not <verb>: " or with refusal()'s no-response and signed-out sentences
    const SENTENCE = /^(Not [a-z]+( [a-z]+)?: |The server could not be reached|Your session has ended)/;
    for (const e of document.querySelectorAll("body *")) {
      const own = [...e.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? "").join("").trim();
      // a sentence with its detail is reported above
      if (own && SENTENCE.test(own) && outside(e) && !e.querySelector(":scope > details")) out.push({ kind: "refusal-text", text: (e.textContent ?? "").trim().slice(0, 200), html: e.outerHTML.slice(0, 300) });
    }
    return out;
  }, LIVE);
  // REQ-UI-01 asks for a programmatic label: axe also accepts a placeholder or a title as the name, which disappears or hides
  // while typing, so every input, select and textarea is checked for a <label>, aria-label or aria-labelledby with text as well
  const unlabelled = await page.evaluate(() => {
    const SKIP = new Set(["hidden", "submit", "button", "reset", "image"]);
    const text = (s: string | null | undefined) => !!s && s.trim() !== "";
    const named = (e: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => [...(e.labels ?? [])].some((l) => text(l.textContent)) || text(e.getAttribute("aria-label"))
      || (e.getAttribute("aria-labelledby") ?? "").split(/\s+/).some((id) => text(document.getElementById(id)?.textContent));
    return [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea")]
      .filter((e) => !(e instanceof HTMLInputElement && SKIP.has(e.type)) && e.checkVisibility() && !named(e))
      .map((e) => ({ target: e.id ? `#${e.id}` : e.tagName.toLowerCase() + (e.getAttribute("placeholder") ? `[placeholder="${e.getAttribute("placeholder")}"]` : ""), html: e.outerHTML.slice(0, 300) }));
  });
  const violations: Violation[] = axe.violations.map((v) => ({ rule: v.id, help: v.help, nodes: v.nodes.map((n) => ({ target: n.target.join(" "), html: n.html.slice(0, 300) })) }));
  if (unlabelled.length) violations.push({ rule: "programmatic-label", help: "Form controls have a label element, aria-label or aria-labelledby (not only a placeholder or title)", nodes: unlabelled });
  return {
    url: page.url(), at: new Date().toISOString(),
    axe: { version: axe.testEngine.version, rules: [...NAME_RULES, ...CONTRAST_RULES, "programmatic-label"], passes: axe.passes.length, violations,
      // nodes axe could not decide (text over an image or gradient): not a pass, listed for the evidence reviewer
      contrastUndetermined: axe.incomplete.filter((r) => CONTRAST_RULES.includes(r.id)).reduce((n, r) => n + r.nodes.length, 0) },
    liveRegions: { unannounced },
  };
}
export const clean = (r: ScanReport) => r.axe.violations.length === 0 && r.liveRegions.unannounced.length === 0;

/** Problems of a report, one line each (for a failure message). */
export const problems = (r: ScanReport): string[] => [
  ...r.axe.violations.flatMap((v) => v.nodes.map((n) => `${v.rule}: ${n.target} — ${v.help}`)),
  ...r.liveRegions.unannounced.map((u) => `status message outside a live region (${u.kind}): ${u.text}`),
];

/** The page's count of action results whose focus the app has placed (announce.tsx sets it on <html>). */
const settled = (page: Page) => page.evaluate(() => Number(document.documentElement.dataset.actionSettled ?? 0));
/** Whether the action has settled yet (its result announced, focus placed). */
export const hasSettled = async (page: Page, a: { before: number }) => (await settled(page)) > a.before;

/** Click a refreshing action's control and remember it: the handle is the element the person used, as the app remembers it. */
export async function act(page: Page, control: Locator): Promise<{ trigger: ElementHandle<HTMLElement | SVGElement>; before: number }> {
  const trigger = await control.elementHandle(); const before = await settled(page);
  if (!trigger) throw new Error(`no control to click: ${control}`);
  await control.click();
  return { trigger, before };
}

/** Where focus is after the action, against DEC-146's target. Waits until the app reports the action settled (its result shown,
 *  focus placed); an action that never settles fails, whatever has focus (review L-1). */
export async function focusAfter(page: Page, a: { trigger: ElementHandle<HTMLElement | SVGElement>; before: number }, action: string, timeout = 15_000): Promise<FocusCheck> {
  const until = Date.now() + timeout;
  let done: boolean;
  while (!(done = (await settled(page)) > a.before) && Date.now() < until) await page.waitForTimeout(50);
  const r = await a.trigger.evaluate((t, live) => {
    const el = t as HTMLElement; const active = document.activeElement;
    const usable = el.isConnected && !(el as HTMLButtonElement).disabled && !el.closest("[hidden],[inert]") && el.checkVisibility();
    const got = !active || active === document.body || active === document.documentElement ? "body"
      : active === el ? "trigger" : active.matches(live) && (active.textContent ?? "").trim() ? "message" : "other";
    const describe = (e: Element | null) => (e ? `<${e.tagName.toLowerCase()}${e.getAttribute("role") ? ` role=${e.getAttribute("role")}` : ""}> ${(e.textContent ?? "").trim().slice(0, 80)}` : "none");
    return { expected: (usable ? "trigger" : "message") as "trigger" | "message", got: got as "trigger" | "message" | "body" | "other", active: describe(active) };
  }, LIVE);
  return { action, settled: done, ...r, ok: done && r.got === r.expected };
}

/** After an action during which the person moved focus to `where`: once the action settled, focus is still there (DEC-146
 *  restores lost focus only; re-review L-8). Fails if the result pulled focus back, or if the action never settled. */
export async function focusKept(page: Page, a: { trigger: ElementHandle<HTMLElement | SVGElement>; before: number }, action: string, where: Locator, timeout = 15_000): Promise<FocusCheck> {
  const until = Date.now() + timeout;
  let done: boolean;
  while (!(done = (await settled(page)) > a.before) && Date.now() < until) await page.waitForTimeout(50);
  const target = await where.elementHandle();
  const r = await page.evaluate(([t, trigger]) => {
    const active = document.activeElement;
    const got = active === t ? "kept" : !active || active === document.body ? "body" : active === trigger ? "trigger" : "other";
    return { got: got as "kept" | "body" | "trigger" | "other", active: active ? `<${active.tagName.toLowerCase()}> ${(active.getAttribute("aria-label") ?? active.textContent ?? "").trim().slice(0, 80)}` : "none" };
  }, [target, a.trigger] as const);
  return { action, settled: done, expected: "kept", ...r, ok: done && r.got === "kept" };
}

/** Whether `text` is on the screen inside a live region (the message an action produced). */
export async function announced(page: Page, text: string | RegExp): Promise<boolean> {
  const live = page.locator(LIVE).filter({ hasText: text });
  return (await live.count()) > 0;
}
