"use client";
// Sign-out (REC-AUDIT-004 F-039; T-STATE02-02 review rounds 2 and 3). The control sends a same-origin POST through the shared
// intent sender. The button is busy until the answer. The live regions announce a refusal or no answer. A GET signs nobody
// out, because the route has no GET. So a link, a prefetch or a cross-site navigation cannot end the session. The route
// answers the hook 200 and `{"signed_out": true}`, and a repeated sign-out gets the same answer. Only that answer counts
// as signed out; then the page goes to "/". Any other answer is a refusal: the button stays enabled, and the page stays.
// The form is a fallback: without the script, the browser posts it. With the script, the click goes through the hook.
// The frame renders on every page, also where no app router is mounted (a server render in a test). So the control uses the
// parts of useAction that need no router: useIntentSend and useActionStatus.
import { useState } from "react";
import { useActionStatus, useIntentSend } from "@/ui/announce";
import { refusal } from "@/ui/refusal";

/** True only for the route's sign-out answer to the hook: 200 and `{"signed_out": true}` (T-STATE02-02 security review). */
export const signedOut = (r: { ok: boolean; data?: unknown }) => r.ok && (r.data as { signed_out?: unknown } | null)?.signed_out === true;

export function SignOut() {
  const send = useIntentSend(); const s = useActionStatus(); const [busy, setBusy] = useState(false);
  const signOut = async () => {
    s.begin(); setBusy(true);
    const r = await send({ url: "/auth/signout", body: {} });
    if (signedOut(r)) { s.say("Signed out."); window.location.assign("/"); return; }   // busy until the page leaves
    s.fail(refusal(r, "Not signed out: ")); setBusy(false);   // status 0 is no answer; any other status is a refusal
  };
  return <form method="post" action="/auth/signout" className="app-inline" data-sign-out onSubmit={(e) => { e.preventDefault(); void signOut(); }}>
    <button type="submit" disabled={busy}>Sign out</button>{s.region}</form>;
}
