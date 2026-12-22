"use client";
import { useEffect, useRef, useState } from "react";
import { TITLE, titleFor } from "@/ui/steps";
import { moduleOffIn } from "@/domain/modules";
import { entitlementIn } from "@/domain/entitlement";
// The count of waiting items in the frame and the tab's title (spec REQ-DAY-04; ADR-012 point 1; T-DAY01-04). The server renders the
// first number with the screen; this part asks GET /api/v1/me/turn again every 60 seconds while the page is visible and sets the
// number and document.title. A failed read shows "not known", never zero. A person not yet admitted sees 0 and nothing is asked.
// It stores nothing, on the server or in the browser. When the route answers that the count's module is off (module_off, read from
// the code the answer carries), the count and the title's number go, as the server-rendered frame leaves them out while the module
// is off (T-MOD01-08 audit, L-5); the part keeps asking every 60 seconds, so once the module is on again the next numeric answer
// shows the count again without a reload (review round 10, M1). A failed read after an off answer keeps the count hidden: the module
// can still be off, and the server-rendered frame leaves the count out while it is off (review round 11, L-c). Each server render
// (router.refresh) gives the part a new token, and the number of that render replaces the shown one at once, also when it is equal
// to the first number (review round 11, L-b).
// When the route answers 401 (the session ended), the part shows "Signed out. Sign in again." with a link to the sign-in screen
// and stops the reads: a signed-out person gets no count until they sign in again. "not known" is only for another failed read
// (spec REQ-DAY-04, AC-94; revision v0.26.8, R3; T-STATE02-03).
export const TURN_INTERVAL_MS = 60_000;
/** The read's answer when the count's module is off. */
export const TURN_OFF = "module_off" as const;
/** The read's answer when the session has ended (a 401 answer). */
export const TURN_SIGNED_OUT = "signed_out" as const;
export type TurnRead = number | null | typeof TURN_OFF | typeof TURN_SIGNED_OUT;
/** Where the signed-out text links: the sign-in screen, with the reason the session ended (Shell.tsx SIGNIN_REASONS). */
export const SIGN_IN_HREF = "/?signin=ended";
export const countText = (n: number | null) => (n === null ? "not known" : String(n));

/** One read of the route: the count; TURN_SIGNED_OUT when the answer is 401; TURN_OFF when the answer is the refusal of an off
 *  module or of a module that is not entitled; null on any other failure. */
export async function readTurn(): Promise<TurnRead> {
  try {
    const r = await fetch("/api/v1/me/turn", { method: "GET", cache: "no-store", credentials: "same-origin" });
    if (r.status === 401) return TURN_SIGNED_OUT;
    if (!r.ok) {
      const e = (await r.json().catch(() => null)) as { message?: unknown } | null;
      // a module that is not entitled is off too (REQ-ENT-04; T-ENT01-03): the count goes as for an off module
      return typeof e?.message === "string" && (moduleOffIn(e.message) || entitlementIn(e.message)) ? TURN_OFF : null;
    }
    const b = (await r.json()) as { count?: unknown };
    return typeof b.count === "number" && Number.isInteger(b.count) && b.count >= 0 ? b.count : null;
  } catch { return null; }
}

/** The refresh, apart from React so a fake clock can drive it: every interval, and when the page becomes visible again, one read
 *  while the page is visible; the answer goes to `set`. A TURN_OFF answer hides the count but does not stop the refresh: a later
 *  numeric answer shows it again. A TURN_SIGNED_OUT answer is handed on and stops the refresh. Returns the stop function. */
export function startTurnRefresh(o: { doc: { visibilityState: string; addEventListener(t: "visibilitychange", f: () => void): void; removeEventListener(t: "visibilitychange", f: () => void): void }; read: () => Promise<TurnRead>;
  set: (n: TurnRead) => void; interval?: number; shown?: () => TurnRead }): () => void {
  let stopped = false;
  // reads can overlap (the interval and a return to the page): only an answer to a read sent after the last one shown is shown, so
  // an older answer that arrives late never replaces a newer one (REC-AUDIT-006 L-5)
  let sent = 0, shown = 0, last: TurnRead | undefined;
  const stop = () => { stopped = true; clearInterval(id); o.doc.removeEventListener("visibilitychange", onVisible); };
  const tick = async () => {
    if (stopped || o.doc.visibilityState !== "visible") return;
    const seq = ++sent;
    const n = await o.read();
    if (stopped || seq < shown) return;
    shown = seq;
    // off, then a failed read: the count stays hidden until a number comes. The test is on what the screen shows (`shown`), since a
    // new server render can show a number after an off answer; then a failed read is shown as not known (N2 review L-4)
    if (n === null && (o.shown ? o.shown() : last) === TURN_OFF) return;
    last = n;
    o.set(n);
    if (n === TURN_SIGNED_OUT) stop();   // the session ended: no more reads until the person signs in again
  };
  const id = setInterval(() => { void tick(); }, o.interval ?? TURN_INTERVAL_MS);
  const onVisible = () => { void tick(); };
  o.doc.addEventListener("visibilitychange", onVisible);
  return stop;
}

/** What the frame shows for one read: nothing while the count's module is off; the signed-out text with a link to the sign-in
 *  screen after a 401; else the number or "not known". */
export function TurnCountView({ n }: { n: TurnRead }) {
  if (n === TURN_OFF) return null;
  if (n === TURN_SIGNED_OUT) return <span className="app-turn-count" data-turn-count="signed-out" role="status">Signed out. <a href={SIGN_IN_HREF}>Sign in again.</a></span>;
  return <span className="app-turn-count" data-turn-count={n === null ? "unknown" : n} aria-label={`Waiting on you: ${countText(n)}`}>{countText(n)}</span>;
}

/** `rendered`: a token that is new on each server render (Frame gives one). Left out, only a changed number replaces the shown one. */
export function TurnCount({ initial, poll = true, rendered }: { initial: number | null; poll?: boolean; rendered?: string }) {
  const [n, setN] = useState<TurnRead>(initial);
  const nowShown = useRef<TurnRead>(initial);
  useEffect(() => { nowShown.current = n; }, [n]);
  // The number of a new server render (router.refresh) replaces the shown one; useState alone would keep the first.
  const render = rendered ?? String(initial);
  const [shownRender, setShownRender] = useState(render);
  if (render !== shownRender) { setShownRender(render); setN(initial); }
  useEffect(() => {
    document.title = n === TURN_OFF || n === TURN_SIGNED_OUT ? TITLE : titleFor(n);
  }, [n]);
  useEffect(() => {
    if (!poll) return;
    return startTurnRefresh({ doc: document, read: () => readTurn(), set: setN, shown: () => nowShown.current });
  }, [poll]);
  return <TurnCountView n={n} />;
}
