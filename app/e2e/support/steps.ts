// The step counter (T-UX01-02; plan §6 row 72, plan §16 "Measures"; REQ-UI-07, AC-72): counts screen changes — a change of the
// address path, or of the tab value (TAB_PARAM) on it — and the openings of a given screen, over one walk-through. A person
// starts on a screen without counting it (each starts on My work); a reload or a refresh of the same screen is no change.
import type { Page } from "@playwright/test";
import { TAB_PARAM } from "../../src/ui/steps";

export type Change = { who: string; from: string; to: string };
/** The screen an address shows: its path and its tab value. */
export const screenOf = (url: string) => { const u = new URL(url, "http://x"); const tab = u.searchParams.get(TAB_PARAM); return tab ? `${u.pathname}?${TAB_PARAM}=${tab}` : u.pathname; };

/** The evidence folder of a walk: the first word of its test title in lower case, with letters, digits and hyphens only. Windows
 *  does not permit a colon in a folder name ("walk-queue:"). */
export const journeyFolder = (title?: string) => title?.split(" ")[0].toLowerCase().replace(/[^a-z0-9-]+/g, "") || "misc";

export class StepCounter {
  readonly changes: Change[] = [];
  private at: string | null = null;
  private who = "";
  /** Follow the main frame of `page`: every navigation, client-side ones included, is an arrival. */
  attach(page: Page) { page.on("framenavigated", (f) => { if (f === page.mainFrame()) this.arrive(f.url()); }); return this; }
  /** `who` starts: the next arrival places them without counting. */
  start(who: string) { this.who = who; this.at = null; }
  arrive(url: string) {
    const s = screenOf(url);
    if (this.at !== null && s !== this.at) this.changes.push({ who: this.who, from: this.at, to: s });
    this.at = s;
  }
  get count() { return this.changes.length; }
  /** How many times a screen whose path matches was opened from another screen; a change of its tab is no new opening. */
  openings(path: RegExp) { const p = (s: string) => s.split("?")[0]; return this.changes.filter((c) => path.test(p(c.to)) && p(c.from) !== p(c.to)).length; }
}

/** REQ-UI-07's limits on a walk-through: at most `maxChanges` screen changes and `maxOpenings` openings of the screen `of`. */
export function journeyProblems(c: StepCounter, l: { maxChanges: number; of: RegExp; maxOpenings: number }): string[] {
  return [...(c.count > l.maxChanges ? [`${c.count} screen changes, more than ${l.maxChanges}`] : []),
    ...(c.openings(l.of) > l.maxOpenings ? [`${c.openings(l.of)} openings of ${l.of}, more than ${l.maxOpenings}`] : [])];
}
