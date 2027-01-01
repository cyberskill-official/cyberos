// The sentences of a sign-out (T-STATE02-02 review rounds 5 and 6). This module has no "use client", so the server frame
// (ui/Shell.tsx) and the client control (ui/SignOut.tsx) read the same strings.
export const SIGNED_OUT = "Signed out.";
export const DEVICE_SIGNED_OUT = "This device is signed out.";
export const NOT_CONFIRMED = "This device is signed out. The sign-in service did not confirm the end of the session. The session ends when it expires.";
/** The `?signout=` value of the home address after a sign-out, and its fixed sentence. The signed-out frame shows a sentence
 *  only for a key of this map. It never shows the value itself, so the address cannot put words on the page. */
const SIGNOUT_NOTICES: Record<string, string> = { device: DEVICE_SIGNED_OUT, unconfirmed: NOT_CONFIRMED };
/** The sentence for a `?signout=` value, or null for any other value (an own key only, so "constructor" gives null). */
export const signOutNotice = (value: string | undefined): string | null =>
  value !== undefined && Object.hasOwn(SIGNOUT_NOTICES, value) ? SIGNOUT_NOTICES[value] : null;
/** Where the control goes after a sign-out: the signed-out frame then shows the same sentence. "Signed out." needs no notice, so the
 *  frame shows nothing for `done`. The Apple shell knows the end of a sign-out from the three values (SignedOutAddress in
 *  apple/Shell/ShellRules.swift), so each answer has one. Nothing on the server trusts the value. */
export const signOutAddress = (said: string): string =>
  said === NOT_CONFIRMED ? "/?signout=unconfirmed" : said === DEVICE_SIGNED_OUT ? "/?signout=device" : "/?signout=done";
