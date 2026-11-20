// The wording check (T-UX01-02; plan §6 row 70; REQ-UI-05, AC-70). wordingProblems() holds the rules; tests/ui/wording.test.ts
// applies them to the screens' source and pageWording() to every screen a walk-through reaches, so both read the same rules and
// the same glossary (app/src/ui/terms.ts):
//   a heading has at most five words and no parenthesis;
//   a button's visible name of one word is on the declared short list;
//   no fingerprint (twelve or more hex digits), record identifier (UUID), assurance-tier code or internal operation name is
//   visible outside expandable detail, except inside an element marked with SHOWN_VALUE_ATTR (a pairing code, a command, the
//   subject of a stale decision);
//   no role letter and no term the glossary replaces.
import type { Page } from "@playwright/test";
import { SHORT_BUTTONS, SHOWN_VALUE_ATTR, replacedTerms } from "../../src/ui/terms";

export type Wording = { headings: string[]; buttons: string[]; text: string };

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
  return [...new Set(out)];
}

/** The headings, button names and visible text of the page as a person sees them: text inside a closed `details` counts only for
 *  its `summary`, an open `details` counts whole (its body is on screen), text inside a SHOWN_VALUE_ATTR element is left out of
 *  the text rules. */
export async function pageWording(page: Page): Promise<Wording> {
  return page.evaluate((attr) => {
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
}
