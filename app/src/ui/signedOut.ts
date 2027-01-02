"use client";
// A sign-out on this device, told to the other tabs of this browser (REQ-J02-04). The unsaved and unsent text of the person goes there
// too. Only the sign-out control tells it (ui/SignOut.tsx). A session that ends by itself tells nothing, so its text waits for its person.
// What the browser holds for it, in localStorage:
// - A mark of each person who has text here: the id and a random value, never a text or a name. The page makes it when the person types
//   or keeps text, and never at a load (AC-77). The sign-out removes it.
// - One value, LAST: the time of the last sign-out and a random part, and no person. It stays after the sign-out.
// How a tab learns of a sign-out:
// - An open tab gets a message on a BroadcastChannel. It holds the id of the person. Only this message says that the account changed.
// - The storage event of the mark or of LAST tells it too. The page first waits a short time for the word that names the
//   person: the message, or the event of the mark.
// - A page that heard nothing compares when it wakes, and before it makes a mark. With a mark, it compares the mark. With no mark, it
//   compares LAST. Without BroadcastChannel, this and the storage event are the only ways.
// - At its start, a page compares LAST with the value that the script read first. It also compares the time of LAST with the start of the
//   load. So a page that the router shows again after a sign-out loads again. A page that the server made before the sign-out does so too.
// A page with no mark loads again at each sign-out, also of another person. So no message can hide a sign-out that the page missed. Only
// when the message names another person and the page holds typed text, the page stays. It keeps none of that text in the browser.
// Limits:
// - Without localStorage, only the message tells it. So the page keeps no text there: unsaved text does not survive a closed page.
// - A page that stayed with typed text and no mark loads again at its next wake, and then the text goes. This occurs when the store is
//   full, or when the person starts to type just after the sign-out of another person.
// - LAST does not change when another person signs in after a session that ended by itself. Text that is typed in a page of the first
//   person is then kept for the first person. It goes when a page of the new person loads in that tab, or when a save of the draft is refused.

import { loadAgain } from "@/ui/accountChanged";

const CHANNEL = "cyberos:signed-out";
const MARK = "cyberos:signed-in:";
const HOLDS = "cyberos:holds-text:";
const LAST = "cyberos:last-sign-out";
/** How long the sign-out control waits for the other tabs to say that they hold text. A tab that is asleep does not answer. */
export const ASK_MS = 200;
type Word = { out: string; changed?: true } | { ask: string } | { holds: string };
const channel = () => { try { return typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel(CHANNEL); } catch { return null; } };

/** The mark of the person in this browser. It is null when there is none, for example after a sign-out. It is "" when the browser gives no localStorage. */
export const markOf = (person: string): string | null => { try { return localStorage.getItem(MARK + person); } catch { return ""; } };
let told = false;   // this tab signed out itself, and it leaves the page now
let seen: string | null = null;   // the mark of the person of this page, as this page knows it
const lastOut = (): string | null => { try { return localStorage.getItem(LAST); } catch { return ""; } };
/** LAST as the script read it at its start. It does not change after that. "?" equals no value, so the page loads again. */
let last = typeof window === "undefined" ? null : lastOut();   // the server has no store
let old = false;   // the server made this page before the last sign-out
/** Compares the time of LAST with the start of this load. Date.now() less performance.now() follows a clock that was set.
 *  performance.timeOrigin does not. A time in the future comes from a clock that was set back. Then the page loads again one time. A page
 *  that came from a reload takes the value. So does a page that cannot tell how it came. So no page loads without end. */
function compareStart(): void {
  const at = Number(last?.split(" ")[0]), now = Date.now();
  if (!(at > now - performance.now())) return;
  if (at <= now) old = true;
  else if (((performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type ?? "reload") !== "reload") last = "?";
}
if (last) compareStart();
/** Did this page miss a sign-out? With a mark, its own mark tells it. With no mark, each sign-out counts. */
const missed = (person: string) => seen === null ? lastOut() !== last : markOf(person) !== seen;
/** The mark for a text of the person of this page, made when there is none. It gives null when the person signed out. Then
 *  the page leaves, and its text is not kept. It also gives null when the browser cannot read or write the mark. */
export function ensureMark(person: string): string | null {
  const now = markOf(person);
  if (told || old || now === "" || missed(person)) return null;
  try { if (now === null) localStorage.setItem(MARK + person, crypto.randomUUID()); } catch { /* unavailable: no mark, so no text is kept */ }
  return seen = markOf(person);
}

/** A tab that keeps text of a person leaves a second mark. It has the id of the person and a random value of the tab, never the text. The
 *  sign-out finds it when the tab cannot answer: a tab that is asleep, or that the browser closed to save memory. The mark goes when
 *  the tab keeps no more text of the person, and at the sign-out. A tab that the person closes leaves it until the sign-out. */
export const noteText = (person: string, tab: string): void => { try { localStorage.setItem(`${HOLDS}${person}:${tab}`, "1"); } catch { /* unavailable */ } };
export const unnoteText = (person: string, tab: string): void => { try { localStorage.removeItem(`${HOLDS}${person}:${tab}`); } catch { /* unavailable */ } };
/** Is it the key of such a mark of this person? */
export const isTextMark = (key: string | null, person: string): boolean => key?.startsWith(`${HOLDS}${person}:`) ?? false;
const noted = (person: string): string[] => {
  try { return Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((k): k is string => k !== null && k.startsWith(`${HOLDS}${person}:`)); } catch { return []; }
};

const writeLast = (v: string) => { try { localStorage.setItem(LAST, v); } catch { /* unavailable, or full */ } };
/** The sign-out control calls it when this device is signed out. `changed`: another account is signed in now. The text of this person
 *  goes. Each page of this person loads again with the line of ui/accountChanged.tsx. */
export function tellSignedOut(person: string, changed = false): void {
  told = true; const v = `${Date.now()} ${crypto.randomUUID()}`; writeLast(v);
  try { localStorage.removeItem(MARK + person); for (const k of noted(person)) localStorage.removeItem(k); } catch { /* unavailable: the open tabs get the message */ }
  if (lastOut() !== v) writeLast(v);   // the store was full, and the marks gave room
  const c = channel(); c?.postMessage((changed ? { out: person, changed } : { out: person }) satisfies Word); c?.close();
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
export function hearSignOuts(person: string | null, act: (id: string, changed: boolean) => void, holds: (id: string) => boolean): () => void {
  page = person;
  told = false; seen = person === null ? null : markOf(person);
  // the router can show a page of before the sign-in screen again (the Back button)
  if (person !== null) { old ||= lastOut() !== last; if (old) loadAgain(); }
  let left = false, stayed = -Infinity, timer: ReturnType<typeof setTimeout> | undefined;
  const out = (id: string, changed = false) => {
    if (told) return;
    if (id === person) left = true;
    act(id, changed);
    if (left || person === null || seen !== null) return;
    if (pageHolds(person)) stayed = Date.now(); else { left = true; loadAgain(); }
  };
  const c = channel();
  if (c) c.onmessage = (e: MessageEvent<Word>) => {
    if ("out" in e.data) out(e.data.out, e.data.changed === true);
    else if ("ask" in e.data && (holds(e.data.ask) || pageHolds(e.data.ask))) c.postMessage({ holds: e.data.ask } satisfies Word);
  };
  // LAST names nobody, so the page waits for the word that does
  const stored = (e: StorageEvent) => {
    if (!c && e.key?.startsWith(MARK) && e.newValue === null) out(e.key.slice(MARK.length));
    if (e.key === LAST && person !== null) { clearTimeout(timer); timer = setTimeout(() => { if (!left && Date.now() - stayed > 2 * ASK_MS && missed(person)) out(person); }, ASK_MS); }
  };
  // the browser can show a page again that left at its own sign-out (the Back button): then it acts as each other page does
  const wake = (e: Event) => {
    if (person === null) return;
    const now = markOf(person), again = told && (e as PageTransitionEvent | undefined)?.persisted === true;
    if (again) told = false;
    const gone = again || missed(person);
    if (seen !== null || !gone) seen = now;   // a page that missed a sign-out with no mark does not take the mark of now
    if (gone) out(person);
  };
  window.addEventListener("storage", stored); window.addEventListener("pageshow", wake);
  document.addEventListener("visibilitychange", wake); document.addEventListener("resume", wake);
  return () => {
    c?.close(); clearTimeout(timer); window.removeEventListener("storage", stored); window.removeEventListener("pageshow", wake);
    document.removeEventListener("visibilitychange", wake); document.removeEventListener("resume", wake);
  };
}
