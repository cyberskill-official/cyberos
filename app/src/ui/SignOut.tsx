"use client";
// Sign-out (REC-AUDIT-004 F-039; T-STATE02-02 review round 2): a same-origin POST through the shared intent sender and the shared
// live regions, so the button is busy until the answer, and a refusal or no answer is announced. A link, a prefetch or a
// cross-site navigation sends a GET, and a GET signs nobody out (the route has no GET). The route answers 303 to "/", and a
// repeated sign-out gets the same answer. After the answer the page goes to "/", where the person signs in again. The control
// renders in the frame of every page, also where no app router is mounted (a server render in a test), so it uses the parts of
// useAction that need no router: useIntentSend and useActionStatus.
import { useState } from "react";
import { useActionStatus, useIntentSend } from "@/ui/announce";
import { refusal } from "@/ui/refusal";

export function SignOut() {
  const send = useIntentSend(); const s = useActionStatus(); const [busy, setBusy] = useState(false);
  const signOut = async () => {
    s.begin(); setBusy(true);
    const r = await send({ url: "/auth/signout", body: {} });
    if (r.ok) { s.say("Signed out."); window.location.assign("/"); return; }   // busy until the page leaves
    s.fail(refusal(r, "Not signed out: ")); setBusy(false);
  };
  return <div className="app-inline" data-sign-out><button type="button" disabled={busy} onClick={() => void signOut()}>Sign out</button>{s.region}</div>;
}
