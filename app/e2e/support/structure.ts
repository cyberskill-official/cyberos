// The structure check (T-UX01-02; plan §6 row 68; REQ-UI-03, AC-68), called on every screen state the walk-throughs and the
// state check reach. What a screen must carry, as markers the frame of T-UX01-03 and the screens' tasks put on them:
//   the frame: [data-app-frame], with links to My work (/) and My workstation (/devices) and a sign-out control;
//   the trail: nav[aria-label="Trail"] on every screen under a project, each entry a link named by the record's own name,
//   never by a kind ("Project");
//   one visible h1, and one sentence of purpose in [data-purpose];
//   at most one control marked [data-primary-action], and exactly one where the viewer may act (the caller says, from
//   PRIMARY_ACTIONS in src/ui/steps.ts); it has the design system's primary button look (.cs-button[data-variant=primary]);
//   at most five sections at the top level: the visible h2 headings of main (of the open [data-tab-panel] when the screen renders its tabs),
//   leaving out those inside a <details>.
import type { Page } from "@playwright/test";
import { groupQueue, type QueueView } from "../../src/ui/steps";

export type Structure = { frame: boolean; trail: string[]; trailLinks: boolean; titles: string[]; purpose: string;
  primary: Array<{ name: string; look: boolean }>; sections: string[] };
const KINDS = ["Projects", "Project", "Package", "Draft", "Discovery", "Revision", "Delivery"];

export async function pageStructure(page: Page): Promise<Structure> {
  return page.evaluate(() => {
    const norm = (s: string | null) => (s ?? "").replace(/\s+/g, " ").trim();
    const visible = (e: Element) => (e as HTMLElement).checkVisibility?.() ?? true;
    const frame = document.querySelector("[data-app-frame]");
    const links = frame ? [...frame.querySelectorAll("a")].map((a) => a.getAttribute("href")) : [];
    const trail = document.querySelector('nav[aria-label="Trail"]');
    const entries = trail ? [...trail.querySelectorAll("li, a")].filter((e) => e.tagName === "A" || !e.querySelector("a")) : [];
    const scope = document.querySelector('[data-tab-panel]:not([hidden])') ?? document.querySelector("main") ?? document.body;
    return {
      frame: !!frame && links.includes("/") && links.includes("/devices") && !!frame.querySelector('form[action="/auth/signout"], [data-sign-out]'),
      trail: entries.map((e) => norm(e.textContent)), trailLinks: entries.every((e) => e.tagName === "A" || e.getAttribute("aria-current") === "page"),
      titles: [...document.querySelectorAll("h1")].filter(visible).map((e) => norm(e.textContent)),
      purpose: norm([...document.querySelectorAll("[data-purpose]")].find(visible)?.textContent ?? ""),
      primary: [...document.querySelectorAll("[data-primary-action]")].filter(visible).map((e) => ({ name: norm(e.textContent) || norm(e.getAttribute("aria-label")),
        look: e.classList.contains("cs-button") && e.getAttribute("data-variant") === "primary" })),
      sections: [...scope.querySelectorAll("h2")].filter((h) => visible(h) && !h.closest("details")).map((h) => norm(h.textContent)),
    };
  });
}

/** What the structure misses; `act` is whether the declared table gives this viewer an act in this state, `trail` whether the
 *  screen sits under a project (every screen but My work, My workstation and Organization). */
export function structureProblems(s: Structure, act: boolean, { trail = true }: { trail?: boolean } = {}): string[] {
  const out: string[] = [];
  if (!s.frame) out.push("no frame with My work, My workstation and sign-out");
  if (trail && s.trail.length === 0) out.push("no trail");
  if (!s.trailLinks) out.push("a trail entry that is not a link");
  for (const t of s.trail) if (KINDS.includes(t)) out.push(`trail entry named by its kind: "${t}"`);
  if (s.titles.length !== 1) out.push(`${s.titles.length} titles (h1), not one`);
  if (!s.purpose) out.push("no sentence of purpose");
  if (s.primary.length > 1) out.push(`${s.primary.length} primary actions: ${s.primary.map((p) => `"${p.name}"`).join(", ")}`);
  if (act && s.primary.length === 0) out.push("no primary action where the viewer may act");
  for (const p of s.primary) if (!p.look) out.push(`primary action "${p.name}" without the primary button look`);
  if (s.sections.length > 5) out.push(`${s.sections.length} top-level sections, more than five`);
  return out;
}

/** My work's declared act (PRIMARY_ACTIONS, my-work): the first item of "your turn", exactly when one waits in the viewer's home view. */
export const myWorkAct = (view: QueueView) => groupQueue(view, () => "")["your turn"].length > 0;
