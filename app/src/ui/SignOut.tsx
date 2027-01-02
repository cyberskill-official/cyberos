"use client";
// Sign-out (REC-AUDIT-004 F-039; T-STATE02-02 review rounds 2 to 5). The control sends a same-origin POST through the shared
// intent sender. The button is busy until the answer. The live regions announce the result, a refusal or no answer. A GET signs
// nobody out, because the route has no GET. So a link, a prefetch or a cross-site navigation cannot end the session.
// The route answers the hook in one of three ways (auth/signout/route.ts). Each one means that this device has no session now,
// so the page goes to the home address with the answer in `?signout=`: `done`, `device` or `unconfirmed`. For the second and third
// answer, the signed-out frame shows the same sentence after the page loads (review round 6, M-1):
// - 200 and `{"signed_out": true}`: Supabase Auth revoked the session. The screen says "Signed out.".
// - 200 and `{"signed_out": true, "had_session": false}`: the request had no session cookie, so nothing was revoked. The screen
//   says only that this device is signed out. A second click after a failed revocation gets this answer, so it cannot claim a
//   revocation.
// - 503 and `{"signed_out": false, "device_cleared": true}`: the revocation failed, but the route expired the cookies. The screen
//   says that the session ends when it expires, and offers no retry: the device has no session to send again.
// The request names the person of the page. When another account is signed in now, the route answers 403 `channel:person_changed` and
// ends no session. The control then deletes the text of the person of the page and loads the page again, for the account of now, with one line that says why (ui/accountChanged.tsx).
// Any other answer is a refusal: the button stays enabled, and the page stays.
// When a tab of this browser holds unsaved text of the person, the first press asks one time: sign out and delete the text, or go
// back. This tab knows its own text (ui/keptText.tsx) and asks the other tabs (ui/signedOut.ts). When it cannot
// know that, because a tab does not answer, the question says so. The text goes only after an answer that means that this device has no session,
// then in this tab and in the other tabs of the person. Without such text, the control does not ask. It does not know
// the text on another device, or text in a form of a tab that is asleep.
// The form is a fallback: without the script, the browser posts it. With the script, the click goes through the hook.
// Limit: a press without the script, or before the script starts, does not ask, and it tells the other tabs nothing.
// The frame renders on every page, also where no app router is mounted (a server render in a test). So the control uses the
// parts of useAction that need no router: useIntentSend and useActionStatus.
import { useEffect, useRef, useState } from "react";
import { useActionStatus, useIntentSend } from "@/ui/announce";
import { openForOther } from "@/ui/accountChanged";
import { keptText } from "@/ui/keptText";
import { askOtherTabs, pageHolds, tellSignedOut } from "@/ui/signedOut";
import { personChanged, refusal } from "@/ui/refusal";
import { DEVICE_SIGNED_OUT, NOT_CONFIRMED, SIGNED_OUT, signOutAddress } from "@/ui/signOutText";

/** The sentence for the route's answer to the hook, or null for a refusal or no answer (T-STATE02-02 review round 5, M-1). */
export function signOutSaid(r: { ok: boolean; status: number; data?: unknown }): string | null {
  const d = (r.data ?? null) as { signed_out?: unknown; had_session?: unknown; device_cleared?: unknown } | null;
  if (r.ok && d?.signed_out === true) return d.had_session === false ? DEVICE_SIGNED_OUT : SIGNED_OUT;
  if (r.status === 503 && d?.signed_out === false && d.device_cleared === true) return NOT_CONFIRMED;
  return null;
}

/** The question before a sign-out that deletes text. TEXT_UNKNOWN: another tab can hold text, and this page cannot know it. */
export const TEXT_HELD = "This browser holds text that you did not save or send. The sign-out deletes this text, in this tab and in the other tabs.";
export const TEXT_UNKNOWN = "The sign-out also deletes text that you did not save or send in the other tabs of this browser. This page cannot see if another tab holds such text.";
async function questionFor(person: string): Promise<string | null> {
  if (keptText.any(person) || pageHolds(person)) return TEXT_HELD;
  const other = await askOtherTabs(person);
  return other === "yes" ? TEXT_HELD : other === "unknown" ? TEXT_UNKNOWN : null;
}

/** `person`: the id of the person of the page, from the frame. */
export function SignOut({ person }: { person?: string }) {
  const send = useIntentSend(); const s = useActionStatus(); const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState<string | null>(null);
  // focus goes to the question when it opens, and back to the button when it closes
  const question = useRef<HTMLParagraphElement>(null); const button = useRef<HTMLButtonElement>(null); const asked = useRef(false);
  useEffect(() => { if (asking) question.current?.focus(); else if (asked.current) button.current?.focus(); asked.current = asking !== null; }, [asking]);
  const signOut = async () => {
    if (!asking && person) {
      setBusy(true); const q = await questionFor(person);
      if (q) { setBusy(false); setAsking(q); return; }
    }
    s.begin(); setBusy(true);
    const r = await send({ url: "/auth/signout", body: {}, person });
    // another account is signed in now: its session and its text stay; the text of the person of this page goes, as the press says
    if (person && personChanged(r)) { keptText.drop(person); tellSignedOut(person, true); openForOther(); return; }
    const said = signOutSaid(r);
    if (said) { if (person) { keptText.drop(person); tellSignedOut(person); } s.say(said); window.location.assign(signOutAddress(said)); return; }   // busy until the page leaves
    s.fail(refusal(r, "Not signed out: ")); setBusy(false);   // status 0 is no answer; any other status is a refusal
  };
  return <form method="post" action="/auth/signout" className="app-inline" data-sign-out onSubmit={(e) => { e.preventDefault(); void signOut(); }}>
    {asking ? <div role="group" aria-label="Confirm the sign-out">
      <p id="sign-out-text" tabIndex={-1} ref={question}>{asking}</p>
      <button type="submit" aria-describedby="sign-out-text" disabled={busy}>Sign out and delete the text</button>{" "}
      <button type="button" disabled={busy} onClick={() => setAsking(null)}>Go back</button>
    </div> : <button type="submit" ref={button} disabled={busy}>Sign out</button>}{s.region}</form>;
}
