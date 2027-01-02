"use client";
// The one place that keeps text in the browser (REQ-J02-04; spec section 13). Each key names the person who typed the text, by the
// person's id from the server, never by a mail address. The text stays in the session storage of the tab after a session ends, so
// the person gets it back after a new sign-in. Each signed-in page keeps only the keys of its person. Each value starts with the mark
// of the person in this browser (ui/signedOut.ts). A sign-out removes the mark, and the next text makes a new one. So text from
// before a sign-out has another mark: it is deleted, not shown. After the mark, the value has the random value of the tab (noteText).
// A screen that must keep text in the browser uses this file; tests/ui/kept_text.test.ts refuses another use of a browser store.
// Storage errors are ignored: the screen still holds the text.
// Limit: the text of a draft that its person can no longer open stays until the sign-out, which asks about it.
import { useEffect } from "react";
import { forgetChange, loadAgain, openForOther } from "@/ui/accountChanged";
import { addTextHolder, ensureMark, hearSignOuts, isTextMark, markOf, noteText, unnoteText } from "@/ui/signedOut";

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
      const mark = markOf(personOf(k));
      if (at >= 0 && mark && v.slice(0, at).split(" ")[0] === mark) return v.slice(at + 1);
      keptText.del(k); return null;   // kept before a sign-out of the person, or the browser cannot read the mark
    } catch { return null; }
  },
  /** After a sign-out of the person nothing is kept. */
  set: (k: string, v: string) => {
    const mark = ensureMark(personOf(k)); if (mark === null) return;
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
  /** Writes the mark of this tab again when the tab keeps text of this person (noteText). A copied tab has the same random value, so it
   *  can take away the mark of the first tab. The first tab writes it again when it hears that, and when it loads. Limit: when the first
   *  tab has no page of the application at that time, the mark stays away until it loads. */
  noteAgain: (person: string): void => { if (keptText.any(person)) noteText(person, tabOf(person)); },
  /** Deletes the kept text of this person in this tab, after a sign-out. */
  drop: (person: string) => { for (const k of appKeys()) if (k.startsWith(own(person))) keptText.del(k); },
};

type Field = HTMLInputElement | HTMLTextAreaElement;
export const TYPED = "textarea, input:not([type]), input[type=text], input[type=url], input[type=email], input[type=tel], input[type=number], input[type=password]";
/** The mark of a field whose screen says itself whether its text is saved (addTextHolder). */
export const OWN_HOLDER = { "data-own-holder": "" };
const typed = new Map<Field, string>();   // each field that the person typed in, and its value of before
/** A write of this body ended well, so its text is saved or sent: a field that still holds this text does not count. A screen can send
 *  the lines, or the parts between commas, of one field as a list. */
export function textSent(body: unknown): void {
  const sent = new Set<string>();
  const read = (v: unknown): void => { if (typeof v === "string" || typeof v === "number") sent.add(String(v).trim()); else if (v && typeof v === "object") Object.values(v).forEach(read); };
  read(body);
  const has = (s: string) => sent.has(s) || (s !== "" && !Number.isNaN(Number(s)) && sent.has(String(Number(s))));
  for (const f of typed.keys()) {
    const v = f.value.trim();
    if (has(v) || [/\n/, /[,\n]/].some((cut) => v.split(cut).map((x) => x.trim()).filter(Boolean).every(has))) typed.set(f, f.value);
  }
}
/** Text that the person typed in a field of the page and that the field still holds counts as unsent text (pageHolds). A field that
 *  has the value of before, or no value, does not count. It returns the stop. */
export function watchTyped(person?: string): () => void {
  const input = (e: Event) => {
    const f = e.target as Field;
    for (const old of typed.keys()) if (!old.isConnected) typed.delete(old);
    if (!typed.has(f) && f.matches?.(TYPED) && f.closest("main") && !f.closest("[data-own-holder]")) { typed.set(f, f.defaultValue); if (person) ensureMark(person); }
  };
  document.addEventListener("input", input, true);   // before the screen takes the new value, so defaultValue is the value of before
  const stop = addTextHolder(() => [...typed].some(([f, before]) => f.isConnected && f.value.trim() !== "" && f.value !== before));
  return () => { stop(); document.removeEventListener("input", input, true); };
}

let shown: string | null = null;   // the person of the frame in this document
/** What KeptTextOwner does for its person; it returns the stop. When the frame of one document changes to another person, the page
 *  loads again. So the router keeps no page of the first person, and the Back button reads the page from the server. */
export function ownText(person?: string): () => void {
  if (person && shown !== null && shown !== person) { openForOther(); return () => undefined; }
  if (person) { shown = person; keptText.keepOnly(person); } else forgetChange();
  const stops = [watchTyped(person), hearSignOuts(person ?? null, (id, changed) => {
    keptText.drop(id); if (id === person) { if (changed) openForOther(); else loadAgain(); }
  }, keptText.any)];
  if (person) {
    keptText.noteAgain(person);
    const gone = (e: StorageEvent) => { if (e.newValue === null && isTextMark(e.key, person)) keptText.noteAgain(person); };
    window.addEventListener("storage", gone); stops.push(() => window.removeEventListener("storage", gone));
  }
  return () => { for (const stop of stops) stop(); };
}
/** Part of the frame of each signed-in screen, and of the sign-in screen with no person. It shows nothing. It keeps only the keys of
 *  this person. After a sign-out of a person in another tab, it deletes the kept text of that person. When the page is of that
 *  person, it also loads the page again. */
export function KeptTextOwner({ person }: { person?: string }) {
  useEffect(() => ownText(person), [person]);
  return null;
}
