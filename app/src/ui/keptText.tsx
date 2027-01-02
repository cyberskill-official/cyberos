"use client";
// The one place that keeps text in the browser (REQ-J02-04; spec section 13). Each key names the person who typed the text, by the
// person's id from the server, never by a mail address. The text stays in the session storage of the tab after a session ends, so
// the person gets it back after a new sign-in. Each signed-in page keeps only the keys of its person. Each value starts with the mark
// of the person in this browser (ui/signedOut.ts). A sign-out removes the mark, and the next sign-in makes a new one. So text from
// before a sign-out has another mark: it is deleted, not shown. A screen that must keep text in the browser uses this file; tests/ui/kept_text.test.ts refuses another use of a browser
// store. Storage errors are ignored: the screen still holds the text.
import { useEffect } from "react";
import { hearSignOuts, markOf } from "@/ui/signedOut";

const APP = "cyberos:";
const own = (person: string) => `${APP}kept:${person}:`;
/** The key of a draft's unsaved text. A successful save deletes it. */
export const unsavedKey = (person: string, draftId: string) => `${own(person)}draft:${draftId}`;
const personOf = (key: string) => key.split(":")[2] ?? "";

/** The keys of the application in the store of this tab; none when the store is not available. */
const appKeys = (): string[] => {
  try { return Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i)).filter((k): k is string => k !== null && k.startsWith(APP)); } catch { return []; }
};

export const keptText = {
  get: (k: string): string | null => {
    try {
      const v = sessionStorage.getItem(k); if (v === null) return null;
      const at = v.indexOf("\n");
      if (at >= 0 && v.slice(0, at) === markOf(personOf(k))) return v.slice(at + 1);
      sessionStorage.removeItem(k); return null;   // kept before a sign-out of the person
    } catch { return null; }
  },
  /** With no mark the person signed out in this browser, so nothing is kept. */
  set: (k: string, v: string) => {
    const mark = markOf(personOf(k)); if (mark === null) return;
    try { sessionStorage.setItem(k, `${mark}\n${v}`); } catch { /* unavailable: the screen still holds it */ }
  },
  del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* unavailable */ } },
  /** Keeps only the keys of this person. */
  keepOnly: (person: string) => { for (const k of appKeys()) if (!k.startsWith(own(person))) keptText.del(k); },
  /** Does this tab keep text of this person that is not saved? The sign-out asks before it deletes the text. */
  any: (person: string): boolean => appKeys().some((k) => k.startsWith(own(person)) && keptText.get(k) !== null),
  /** Deletes the kept text of this person in this tab, after a sign-out. */
  drop: (person: string) => { for (const k of appKeys()) if (k.startsWith(own(person))) keptText.del(k); },
};

/** Part of the frame of each signed-in screen, and of the sign-in screen with no person. It shows nothing. It keeps only the keys of
 *  this person. After a sign-out of a person in another tab, it deletes the kept text of that person. When the page is of that
 *  person, it also hides the page and loads it again, so the text in its boxes goes too. */
export function KeptTextOwner({ person }: { person?: string }) {
  useEffect(() => {
    if (person) keptText.keepOnly(person);
    return hearSignOuts(person ?? null, (id) => {
      keptText.drop(id);
      if (id === person) { document.documentElement.style.visibility = "hidden"; window.location.reload(); }
    }, keptText.any);
  }, [person]);
  return null;
}
