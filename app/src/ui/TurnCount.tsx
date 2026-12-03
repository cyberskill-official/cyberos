"use client";
import { useEffect, useState } from "react";
import { TITLE, titleFor } from "@/ui/steps";
import { moduleOffIn } from "@/domain/modules";
// The count of waiting items in the frame and the tab's title (spec REQ-DAY-04; ADR-012 point 1; T-DAY01-04). The server renders the
// first number with the screen; this part asks GET /api/v1/me/turn again every 60 seconds while the page is visible and sets the
// number and document.title. A failed read shows "not known", never zero. A person not yet admitted sees 0 and nothing is asked.
// It stores nothing, on the server or in the browser. When the route answers that the count's module is off (module_off, read from
// the code the answer carries), the part stops asking and the count and the title's number go, as the server-rendered frame leaves
// them out while the module is off (T-MOD01-08 audit, L-5); a reload shows the count again once the module is on.
export const TURN_INTERVAL_MS = 60_000;
/** The read's answer when the count's module is off. */
export const TURN_OFF = "module_off" as const;
export type TurnRead = number | null | typeof TURN_OFF;
export const countText = (n: number | null) => (n === null ? "not known" : String(n));

/** One read of the route: the count; TURN_OFF when the answer is the refusal of an off module; null on any other failure. */
export async function readTurn(): Promise<TurnRead> {
  try {
    const r = await fetch("/api/v1/me/turn", { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) {
      const e = (await r.json().catch(() => null)) as { message?: unknown } | null;
      return typeof e?.message === "string" && moduleOffIn(e.message) ? TURN_OFF : null;
    }
    const b = (await r.json()) as { count?: unknown };
    return typeof b.count === "number" && Number.isInteger(b.count) && b.count >= 0 ? b.count : null;
  } catch { return null; }
}

/** The refresh, apart from React so a fake clock can drive it: every interval, and when the page becomes visible again, one read
 *  while the page is visible; the answer goes to `set`. A TURN_OFF answer is the last: the refresh stops itself. Returns the stop
 *  function. */
export function startTurnRefresh(o: { doc: { visibilityState: string; addEventListener(t: "visibilitychange", f: () => void): void; removeEventListener(t: "visibilitychange", f: () => void): void }; read: () => Promise<TurnRead>;
  set: (n: TurnRead) => void; interval?: number }): () => void {
  let stopped = false;
  const stop = () => { stopped = true; clearInterval(id); o.doc.removeEventListener("visibilitychange", onVisible); };
  const tick = async () => {
    if (stopped || o.doc.visibilityState !== "visible") return;
    const n = await o.read();
    if (stopped) return;
    o.set(n);
    if (n === TURN_OFF) stop();
  };
  const id = setInterval(() => { void tick(); }, o.interval ?? TURN_INTERVAL_MS);
  const onVisible = () => { void tick(); };
  o.doc.addEventListener("visibilitychange", onVisible);
  return stop;
}

export function TurnCount({ initial, poll = true }: { initial: number | null; poll?: boolean }) {
  const [n, setN] = useState<TurnRead>(initial);
  useEffect(() => {
    document.title = n === TURN_OFF ? TITLE : titleFor(n);
  }, [n]);
  useEffect(() => {
    if (!poll) return;
    return startTurnRefresh({ doc: document, read: () => readTurn(), set: setN });
  }, [poll]);
  if (n === TURN_OFF) return null;
  return <span className="app-turn-count" data-turn-count={n === null ? "unknown" : n} aria-label={`Waiting on you: ${countText(n)}`}>{countText(n)}</span>;
}
