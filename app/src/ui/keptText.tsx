"use client";
// The one place that keeps text in the browser (REQ-J02-04; spec section 13). Each key names the person who typed the text, by the
// person's id from the server, never by a mail address. The text stays in the session storage of the tab after a session ends, so
// the person gets it back after a new sign-in. Each signed-in page keeps only the keys of its person. A screen that must keep text in the
// browser uses this file; tests/ui/kept_text.test.ts refuses another use of a browser store.
// Storage errors are ignored: the screen still holds the text.
import { useEffect } from "react";

const APP = "cyberos:";
const own = (person: string) => `${APP}kept:${person}:`;
/** The key of a draft's unsaved text. A successful save deletes it. */
export const unsavedKey = (person: string, draftId: string) => `${own(person)}draft:${draftId}`;

export const keptText = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* unavailable: the screen still holds it */ } },
  del: (k: string) => { try { sessionStorage.removeItem(k); } catch { /* unavailable */ } },
  /** Keeps only the keys of this person. */
  keepOnly: (person: string) => {
    try {
      const keys = Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i));
      for (const k of keys) if (k?.startsWith(APP) && !k.startsWith(own(person))) sessionStorage.removeItem(k);
    } catch { /* unavailable: nothing is kept */ }
  },
};

/** Part of the frame of each signed-in screen: it shows nothing, and keeps only the keys of this person. */
export function KeptTextOwner({ person }: { person: string }) {
  useEffect(() => { keptText.keepOnly(person); }, [person]);
  return null;
}
