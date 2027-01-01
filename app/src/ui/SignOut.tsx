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
// Any other answer is a refusal: the button stays enabled, and the page stays.
// The form is a fallback: without the script, the browser posts it. With the script, the click goes through the hook.
// The frame renders on every page, also where no app router is mounted (a server render in a test). So the control uses the
// parts of useAction that need no router: useIntentSend and useActionStatus.
import { useState } from "react";
import { useActionStatus, useIntentSend } from "@/ui/announce";
import { refusal } from "@/ui/refusal";
import { DEVICE_SIGNED_OUT, NOT_CONFIRMED, SIGNED_OUT, signOutAddress } from "@/ui/signOutText";

/** The sentence for the route's answer to the hook, or null for a refusal or no answer (T-STATE02-02 review round 5, M-1). */
export function signOutSaid(r: { ok: boolean; status: number; data?: unknown }): string | null {
  const d = (r.data ?? null) as { signed_out?: unknown; had_session?: unknown; device_cleared?: unknown } | null;
  if (r.ok && d?.signed_out === true) return d.had_session === false ? DEVICE_SIGNED_OUT : SIGNED_OUT;
  if (r.status === 503 && d?.signed_out === false && d.device_cleared === true) return NOT_CONFIRMED;
  return null;
}

export function SignOut() {
  const send = useIntentSend(); const s = useActionStatus(); const [busy, setBusy] = useState(false);
  const signOut = async () => {
    s.begin(); setBusy(true);
    const r = await send({ url: "/auth/signout", body: {} });
    const said = signOutSaid(r);
    if (said) { s.say(said); window.location.assign(signOutAddress(said)); return; }   // busy until the page leaves
    s.fail(refusal(r, "Not signed out: ")); setBusy(false);   // status 0 is no answer; any other status is a refusal
  };
  return <form method="post" action="/auth/signout" className="app-inline" data-sign-out onSubmit={(e) => { e.preventDefault(); void signOut(); }}>
    <button type="submit" disabled={busy}>Sign out</button>{s.region}</form>;
}
