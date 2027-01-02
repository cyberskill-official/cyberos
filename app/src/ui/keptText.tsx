"use client";
// The one place that keeps text in the browser (REQ-J02-04; spec section 13). Each key names the person who typed the text, by the
// person's id from the server, never by a mail address. The text stays in the session storage of the tab after a session ends, so
// the person gets it back after a new sign-in. Each signed-in page keeps only the keys of its person. Each value starts with the mark
// of the person in this browser (ui/signedOut.ts). A sign-out removes the mark, and the next sign-in makes a new one. So text from
// before a sign-out has another mark: it is deleted, not shown. After the mark, the value has the random value of the tab (noteText).
// A screen that must keep text in the browser uses this file; tests/ui/kept_text.test.ts refuses another use of a browser store.
// Storage errors are ignored: the screen still holds the text.
// Limit: the text of a draft that its person can no longer open stays until the sign-out, which asks about it.
import { useEffect } from "react";
import { addTextHolder, hearSignOuts, markOf, noteText, unnoteText } from "@/ui/signedOut";

const APP = "cyberos:";
const own = (person: string) => `${APP}kept:${person}:`;
/** The key of a draft's unsaved text. A successful save deletes it. */
export const unsavedKey = (person: string, draftId: string) => `${own(person)}draft:${draftId}`;
const personOf = (key: string) => key.split(":")[2] ?? "";

/** The keys of the application in the store of this tab; none when the store is not available. */
const appKeys = (): string[] => {
  try { return Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i)).filter((k): k is string => k !== null && k.startsWith(APP)); } catch { return []; }
};

/** The random value of this tab: the one in a kept text of the person, or a new one for this page. */
let fresh: string | null = null;
const tabIn = (v: string | null) => v?.split("\n", 1)[0].split(" ")[1];
const tabOf = (person: string): string => {
  for (const k of appKeys()) { const t = k.startsWith(own(person)) ? tabIn(sessionStorage.getItem(k)) : undefined; if (t) return t; }
  return fresh ??= crypto.randomUUID();
};

export const keptText = {
  get: (k: string): string | null => {
    try {
      const v = sessionStorage.getItem(k); if (v === null) return null;
      const at = v.indexOf("\n");
      if (at >= 0 && v.slice(0, at).split(" ")[0] === markOf(personOf(k))) return v.slice(at + 1);
      keptText.del(k); return null;   // kept before a sign-out of the person
    } catch { return null; }
  },
  /** With no mark the person signed out in this browser, so nothing is kept. */
  set: (k: string, v: string) => {
    const mark = markOf(personOf(k)); if (mark === null) return;
    try { const tab = tabOf(personOf(k)); sessionStorage.setItem(k, `${mark} ${tab}\n${v}`); noteText(personOf(k), tab); } catch { /* unavailable: the screen still holds it */ }
  },
  del: (k: string) => {
    try {
      const tab = tabIn(sessionStorage.getItem(k)); sessionStorage.removeItem(k);
      if (tab && !appKeys().some((o) => o.startsWith(own(personOf(k))))) unnoteText(personOf(k), tab);
    } catch { /* unavailable */ }
  },
  /** Keeps only the keys of this person. */
  keepOnly: (person: string) => { for (const k of appKeys()) if (!k.startsWith(own(person))) keptText.del(k); },
  /** Does this tab keep text of this person that is not saved? The sign-out asks before it deletes the text. */
  any: (person: string): boolean => appKeys().some((k) => k.startsWith(own(person)) && keptText.get(k) !== null),
  /** Deletes the kept text of this person in this tab, after a sign-out. */
  drop: (person: string) => { for (const k of appKeys()) if (k.startsWith(own(person))) keptText.del(k); },
};

type Field = HTMLInputElement | HTMLTextAreaElement;
const TYPED = "textarea, input:not([type]), input[type=text], input[type=url], input[type=email], input[type=tel], input[type=number], input[type=password]";
/** The mark of a field whose screen says itself whether its text is saved (addTextHolder). */
export const OWN_HOLDER = { "data-own-holder": "" };
/** Text that the person typed in a field of the page and that the field still holds counts as unsent text (pageHolds). A field that
 *  has the value of before, or no value, does not count. It returns the stop. */
export function watchTyped(): () => void {
  const typed = new Map<Field, string>();
  const input = (e: Event) => {
    const f = e.target as Field;
    if (!typed.has(f) && f.matches?.(TYPED) && f.closest("main") && !f.closest("[data-own-holder]")) typed.set(f, f.defaultValue);
  };
  document.addEventListener("input", input, true);   // before the screen takes the new value, so defaultValue is the value of before
  const stop = addTextHolder(() => [...typed].some(([f, before]) => f.isConnected && f.value.trim() !== "" && f.value !== before));
  return () => { stop(); document.removeEventListener("input", input, true); };
}

let shown: string | null = null;   // the person of the frame in this document
/** Hides the page and loads it again, so the text in its boxes goes too. */
export const loadAgain = () => { document.documentElement.style.visibility = "hidden"; window.location.reload(); };
/** What KeptTextOwner does for its person; it returns the stop. When the frame of one document changes to another person, the page
 *  loads again. So the router keeps no page of the first person, and the Back button reads the page from the server. */
export function ownText(person?: string): () => void {
  if (person && shown !== null && shown !== person) { loadAgain(); return () => undefined; }
  if (person) { shown = person; keptText.keepOnly(person); }
  const stops = [watchTyped(), hearSignOuts(person ?? null, (id) => { keptText.drop(id); if (id === person) loadAgain(); }, keptText.any)];
  return () => { for (const stop of stops) stop(); };
}
/** Part of the frame of each signed-in screen, and of the sign-in screen with no person. It shows nothing. It keeps only the keys of
 *  this person. After a sign-out of a person in another tab, it deletes the kept text of that person. When the page is of that
 *  person, it also loads the page again. */
export function KeptTextOwner({ person }: { person?: string }) {
  useEffect(() => ownText(person), [person]);
  return null;
}
