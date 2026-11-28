// The wording check (T-UX01-02; plan §6 row 70; REQ-UI-05, AC-70). wordingProblems() holds the rules; tests/ui/wording.test.ts
// applies them to the screens' source and pageWording() to every screen a walk-through reaches, so both read the same rules and
// the same glossary (app/src/ui/terms.ts):
//   a heading has at most five words and no parenthesis;
//   a button's visible name of one word is on the declared short list;
//   no fingerprint (twelve or more hex digits), record identifier (UUID), assurance-tier code or internal operation name is
//   visible outside expandable detail, except inside an element marked with SHOWN_VALUE_ATTR (a pairing code, a command, the
//   subject of a stale decision);
//   no role letter and no term the glossary replaces;
//   the first use of each glossary term on the screen is inside a link to its entry in help (REQ-DAY-08; T-DAY01-07): a use is
//   the term as written, a whole word, in the visible running text of main; text where no link can stand (a heading, a button,
//   another link, a summary, a label, a table header, a value element) is not a use, and in help itself a term's own entry is.
import type { Page } from "@playwright/test";
import { SHORT_BUTTONS, SHOWN_VALUE_ATTR, TERMS, replacedTerms, termId, termUses } from "../../src/ui/terms";

/** `terms`: each glossary term the screen uses, in the order of first use, with whether that first use is inside a link to its
 *  entry in help; the page check fills it, the source check applies the same rule to the source (tests/ui/wording.test.ts). */
export type Wording = { headings: string[]; buttons: string[]; text: string; terms?: Array<{ term: string; linked: boolean }> };
/** Elements whose text is not a use of a term: no link can stand there (inside another link, a control or a heading). */
// an action's announcement in a live region is a result message, not the screen's own text (T-DAY01-10)
export const NOT_A_USE = ["h1", "h2", "h3", "h4", "h5", "h6", "button", "a", "summary", "label", "legend", "option", "select", "th", "caption", "code", "pre", "textarea", '[role="status"]', '[role="alert"]'];
/** The first use of each term on a screen that is not inside a link to its help entry (REQ-DAY-08). */
export const termLinkProblems = (terms: NonNullable<Wording["terms"]>) =>
  terms.filter((t) => !t.linked).map((t) => `first use of "${t.term}" is not a link to its help entry`);

const DIGEST = /(?<![0-9a-z-])[0-9a-f]{12,}(?![0-9a-z-])/i;
const UUID = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const TIER = /\bT[0-3]\b/;
/** An operation name as the API and the records write it: lower-case words joined by underscores (mark_ready, gate1_approve). */
const OPERATION = /\b[a-z][a-z0-9]*(?:_[a-z0-9]+)+\b/;
const words = (s: string) => s.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w));

export function wordingProblems(w: Wording): string[] {
  const out: string[] = [];
  for (const h of w.headings) {
    if (words(h).length > 5) out.push(`heading of more than five words: "${h}"`);
    if (/[()]/.test(h)) out.push(`heading with a parenthesis: "${h}"`);
  }
  for (const b of w.buttons) {
    const ws = words(b);
    if (ws.length === 1 && !(SHORT_BUTTONS as readonly string[]).includes(ws[0])) out.push(`button named by one word: "${b}"`);
  }
  const shown: Array<[RegExp, string]> = [[DIGEST, "fingerprint"], [UUID, "record identifier"], [TIER, "tier code"], [OPERATION, "operation name"]];
  for (const [re, what] of shown) { const m = w.text.match(re); if (m) out.push(`${what} outside detail: "${m[0]}"`); }
  for (const t of [...w.headings, ...w.buttons, w.text].flatMap((x) => replacedTerms(x))) out.push(`replaced term: "${t}"`);
  if (w.terms) out.push(...termLinkProblems(w.terms));
  return [...new Set(out)];
}

/** The headings, button names and visible text of the page as a person sees them: text inside a closed `details` counts only for
 *  its `summary`, an open `details` counts whole (its body is on screen), text inside a SHOWN_VALUE_ATTR element is left out of
 *  the text rules. */
export async function pageWording(page: Page): Promise<Wording> {
  const w = await page.evaluate((attr) => {
    const norm = (s: string) => s.replace(/\s+/g, " ").trim();
    const visible = (e: Element) => (e as HTMLElement).checkVisibility?.() ?? true;
    const headings = [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].filter(visible).map((e) => norm(e.textContent ?? ""));
    const buttons = [...document.querySelectorAll("button, [role=button], input[type=submit], input[type=button]")].filter(visible)
      .map((e) => norm(e instanceof HTMLInputElement ? e.value : (e.textContent ?? "")) || norm(e.getAttribute("aria-label") ?? ""));
    // folded: inside the body of a closed details (at any depth), not in that details' own summary
    const folded = (el: Element, d: Element | null): boolean => !!d && ((!(d as HTMLDetailsElement).open
      && ![...d.children].some((c) => c.tagName === "SUMMARY" && c.contains(el))) || folded(el, d.parentElement?.closest("details") ?? null));
    const parts: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      // the app's words only: a text box or preformatted block holds the person's own content, not the screen's wording
      if (!el || el.closest("script, style, template, textarea, pre") || el.closest(`[${attr}]`)) continue;
      if (folded(el, el.closest("details"))) continue;
      if (!visible(el)) continue;
      parts.push(n.textContent ?? "");
    }
    return { headings, buttons, text: norm(parts.join(" ")) };
  }, SHOWN_VALUE_ATTR);
  return { ...w, terms: await pageTermUses(page) };
}

/** The first use of each glossary term in main's visible running text, in document order (NOT_A_USE, a closed details' body and
 *  SHOWN_VALUE_ATTR elements left out), and whether it is inside a link to `/help#term-<id>` or, in help, inside the entry
 *  `#term-<id>` itself. */
export async function pageTermUses(page: Page): Promise<NonNullable<Wording["terms"]>> {
  const texts = await page.evaluate(({ attr, skip }) => {
    const visible = (e: Element) => (e as HTMLElement).checkVisibility?.() ?? true;
    const folded = (el: Element, d: Element | null): boolean => !!d && ((!(d as HTMLDetailsElement).open
      && ![...d.children].some((c) => c.tagName === "SUMMARY" && c.contains(el))) || folded(el, d.parentElement?.closest("details") ?? null));
    const out: Array<{ text: string; target: string | null }> = [];
    const main = document.querySelector("main");
    if (!main) return out;
    const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const el = n.parentElement;
      if (!el || el.closest(`script, style, template, [${attr}]`) || folded(el, el.closest("details")) || !visible(el)) continue;
      // a link into help counts for the entry it names; any other place where no link can stand is not a use
      const href = el.closest("a")?.getAttribute("href") ?? "";
      const help = /^\/help(\?[^#]*)?#term-/.test(href) ? href.slice(href.indexOf("#term-") + 6) : null;
      if (!help && el.closest(skip.join(","))) continue;
      out.push({ text: n.textContent ?? "", target: help ?? el.closest('[id^="term-"]')?.id.slice(5) ?? null });
    }
    return out;
  }, { attr: SHOWN_VALUE_ATTR, skip: NOT_A_USE });
  const seen = new Map<string, boolean>();
  for (const t of texts) {
    // a help link or entry is a use of its term whatever words it shows ("plan approval" for "Plan approval (Gate 1)")
    const own = TERMS.find((x) => termId(x.term) === t.target)?.term;
    if (own && !seen.has(own)) seen.set(own, true);
    for (const term of termUses(t.text, TERMS)) if (!seen.has(term)) seen.set(term, t.target === termId(term));
  }
  return [...seen].map(([term, linked]) => ({ term, linked }));
}
