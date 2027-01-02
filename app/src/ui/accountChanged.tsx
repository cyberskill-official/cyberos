"use client";
// Another person signed in on this browser while a page of the first one was open. The frame, the fields and the sign-out of a page
// belong to one person (REQ-J02-04), so the page hides and loads again. After the load one line says why. A fixed mark brings the line
// over the load: it has no id, no name and no text, and the next page takes it away when it reads it. The name of the mark is not one
// of the kept text (ui/keptText.tsx), because that file deletes what is not of the new person.
import { useEffect, useState } from "react";

const MARK = "cyberos-account-changed";
export const ACCOUNT_CHANGED = "This page loaded again because the account that is signed in to this browser changed. Unsent text of the earlier account was not kept.";
/** With `still`, a page that came from such a load does not load again within this time. */
const ONCE_MS = 10_000;
let came = false, waits = false;

/** Hides the page and loads it again, so the text in its fields goes too. */
export const loadAgain = () => { document.documentElement.style.visibility = "hidden"; window.location.reload(); };
/** The page belongs to another person now. `still` is for CHAT (usePerson in ui/chat/Room.tsx, which comes with CHAT): it compares the
 *  person of the page with the person of a later answer. If the server names two persons each time, the page otherwise loads without end.
 *  When the time is over, `still` looks again who is signed in. The page loads only if that is still another person; else, or with no
 *  answer, it stays, so no text is lost. The caller calls again when it learns of another person. */
export function openForOther(still?: () => boolean | Promise<boolean>): void {
  const rest = ONCE_MS - performance.now();
  if (still && came && rest > 0) {
    if (!waits) { waits = true; setTimeout(async () => { const other = await Promise.resolve().then(still).catch(() => false); waits = false; if (other) openForOther(); }, rest); }
    return;
  }
  try { sessionStorage.setItem(MARK, "1"); } catch { /* unavailable: the page opens again with no line */ }
  loadAgain();
}

/** The sign-in screen has no frame for the line, and the next sign-in starts again. So it takes the mark away. */
export const forgetChange = () => { try { sessionStorage.removeItem(MARK); } catch { /* unavailable */ } };

/** The page gets the focus. Its main part can take the focus only for this time: with a tabindex that stays, Safari gives it the focus
 *  of each click on a button, and the focus after an action (ui/announce.tsx) does not go to its place. */
function focusPage(): void {
  const main = document.getElementById("main"); if (!main) return;
  main.tabIndex = -1; main.focus({ preventScroll: true }); main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
}

/** The line, one time, on the next page with the frame. */
export function AccountChangedNote() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (document.documentElement.style.visibility === "hidden") return;   // this page leaves now: the mark is for the next one
    try { if (sessionStorage.getItem(MARK) === null) return; sessionStorage.removeItem(MARK); came = true; setShown(true); } catch { /* unavailable */ }
  }, []);
  // the button goes with the line, so the focus goes to the page
  return <div role="status" className="app-changed">{shown && <><span>{ACCOUNT_CHANGED}</span><button type="button" onClick={() => { setShown(false); focusPage(); }}>Close</button></>}</div>;
}
