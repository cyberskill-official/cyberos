"use client";
// Another person signed in on this browser while a page of the first one was open. The frame, the fields and the sign-out of a page
// belong to one person (REQ-J02-04), so the page hides and loads again. After the load one line says why. A fixed mark brings the line
// over the load: it has no id, no name and no text, and the next page takes it away when it reads it. The name of the mark is not one
// of the kept text (ui/keptText.tsx), because that file deletes what is not of the new person.
import { useEffect, useState } from "react";

const MARK = "cyberos-account-changed";
export const ACCOUNT_CHANGED = "This page loaded again because the account that is signed in to this browser changed. Unsent text of the earlier account was not kept.";
/** With `once`, a page that came from such a load does not load again within this time. */
const ONCE_MS = 10_000;
let came = false;

/** Hides the page and loads it again, so the text in its fields goes too. */
export const loadAgain = () => { document.documentElement.style.visibility = "hidden"; window.location.reload(); };
/** The page belongs to another person now. `once`: for a caller that compares two answers of the server. If they name two persons each
 *  time, the page would else load without end. */
export function openForOther(once = false): void {
  if (once && came && performance.now() < ONCE_MS) return;
  try { sessionStorage.setItem(MARK, "1"); } catch { /* unavailable: the page opens again with no line */ }
  loadAgain();
}

/** The line, one time, on the next page with the frame. */
export function AccountChangedNote() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (document.documentElement.style.visibility === "hidden") return;   // this page leaves now: the mark is for the next one
    try { if (sessionStorage.getItem(MARK) === null) return; sessionStorage.removeItem(MARK); came = true; setShown(true); } catch { /* unavailable */ }
  }, []);
  // the button goes with the line, so the focus goes to the page
  return <div role="status" className="app-changed">{shown && <><span>{ACCOUNT_CHANGED}</span><button type="button" onClick={() => { setShown(false); document.getElementById("main")?.focus({ preventScroll: true }); }}>Close</button></>}</div>;
}
