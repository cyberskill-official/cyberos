"use client";
// A sign-out on this device, told to the other tabs of this browser (REQ-J02-04): the unsaved and unsent text of the person who signed
// out goes there too. Only the sign-out control tells it (ui/SignOut.tsx). A session that ends by itself tells nothing, so the text
// then waits for its person.
// A tab learns of it in two ways. An open tab gets a message on a BroadcastChannel, which holds only the id of the person. Also, a
// signed-in page makes a mark of its person in localStorage: the id and a random value, never a text or a name. The sign-out removes
// the mark, so nothing stays after it, and the next sign-in makes a new one. The storage event of the mark is the second way for a
// browser with no BroadcastChannel. A tab that was asleep or unloaded compares the mark when it wakes or loads (ui/keptText.tsx). A
// session that ends by itself leaves the mark, because the kept text needs it. A tab acts only for the person of its page.

const CHANNEL = "cyberos:signed-out";
const MARK = "cyberos:signed-in:";
const HOLDS = "cyberos:holds-text:";
/** How long the sign-out control waits for the other tabs to say that they hold text. A tab that is asleep does not answer. */
export const ASK_MS = 200;
type Word = { out: string } | { ask: string } | { holds: string };
const channel = () => { try { return typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL); } catch { return null; } };

/** The mark of the person in this browser; null after a sign-out, and "" when the browser gives no localStorage. */
export const markOf = (person: string): string | null => { try { return localStorage.getItem(MARK + person); } catch { return ""; } };
/** The mark of the person, made when there is none. A signed-in page calls it when it loads. */
export function ensureMark(person: string): string | null {
  try { if (localStorage.getItem(MARK + person) === null) localStorage.setItem(MARK + person, crypto.randomUUID()); } catch { /* unavailable: the open tabs get the message */ }
  return markOf(person);
}

/** A tab that keeps text of a person leaves a second mark: the id of the person and a random value of the tab, never the text. The
 *  sign-out finds it when the tab cannot answer: a tab that is asleep, or that the browser closed to save memory. The mark goes when
 *  the tab keeps no more text of the person, and at the sign-out. A tab that the person closes leaves it until the sign-out. */
export const noteText = (person: string, tab: string): void => { try { localStorage.setItem(`${HOLDS}${person}:${tab}`, "1"); } catch { /* unavailable */ } };
export const unnoteText = (person: string, tab: string): void => { try { localStorage.removeItem(`${HOLDS}${person}:${tab}`); } catch { /* unavailable */ } };
const noted = (person: string): string[] => {
  try { return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => k !== null && k.startsWith(`${HOLDS}${person}:`)); } catch { return []; }
};

let told = false;   // this tab signed out itself, and it leaves the page now
/** The sign-out control calls it when this device is signed out. */
export function tellSignedOut(person: string): void {
  told = true;
  try { localStorage.removeItem(MARK + person); for (const k of noted(person)) localStorage.removeItem(k); } catch { /* unavailable: the open tabs get the message */ }
  const c = channel(); c?.postMessage({ out: person } satisfies Word); c?.close();
}

let page: string | null = null;   // the person of this page, given by the frame
const holders = new Set<() => boolean>();
/** A part of the page that holds unsent text in memory says so here. It returns the stop. */
export function addTextHolder(f: () => boolean): () => void { holders.add(f); return () => { holders.delete(f); }; }
/** Does this page hold such text for this person? */
export const pageHolds = (person: string): boolean => page === person && [...holders].some((f) => f());

/** Asks the other tabs whether one of them holds text of this person. "unknown": this browser gives no way to ask, or no
 *  tab answers and the mark of a tab says that it keeps text. */
export function askOtherTabs(person: string): Promise<"yes" | "no" | "unknown"> {
  const c = channel(); if (!c) return Promise.resolve("unknown");
  return new Promise((done) => {
    const end = (r: "yes" | "no" | "unknown") => { clearTimeout(t); c.close(); done(r); };
    const t = setTimeout(() => end(noted(person).length > 0 ? "unknown" : "no"), ASK_MS);
    c.onmessage = (e: MessageEvent<Word>) => { if ("holds" in e.data && e.data.holds === person) end("yes"); };
    c.postMessage({ ask: person } satisfies Word);
  });
}

/** The frame and the sign-in screen listen with it. `person`: the person of the page, or null on the sign-in screen. `act` gets the id
 *  of a person who signed out in another tab. `holds` says whether the store of this tab keeps text of a person. It returns the stop. */
export function hearSignOuts(person: string | null, act: (id: string) => void, holds: (id: string) => boolean): () => void {
  page = person;
  let seen = person === null ? null : ensureMark(person);
  const out = (id: string) => {
    if (told) return;
    act(id);
  };
  const c = channel();
  if (c) c.onmessage = (e: MessageEvent<Word>) => {
    if ("out" in e.data) out(e.data.out);
    else if ("ask" in e.data && (holds(e.data.ask) || pageHolds(e.data.ask))) c.postMessage({ holds: e.data.ask } satisfies Word);
  };
  const stored = (e: StorageEvent) => { if (e.key?.startsWith(MARK) && e.newValue === null) out(e.key.slice(MARK.length)); };
  // the browser can show a page again that left at its own sign-out (the Back button): then it acts as each other page does
  const wake = (e: Event) => { if ((e as PageTransitionEvent | undefined)?.persisted) told = false; if (person === null) return; const now = markOf(person); if (now !== seen) { seen = now; out(person); } };
  window.addEventListener("storage", stored); window.addEventListener("pageshow", wake);
  document.addEventListener("visibilitychange", wake); document.addEventListener("resume", wake);
  return () => {
    c?.close(); window.removeEventListener("storage", stored); window.removeEventListener("pageshow", wake);
    document.removeEventListener("visibilitychange", wake); document.removeEventListener("resume", wake);
  };
}
