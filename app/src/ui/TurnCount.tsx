"use client";
import { useEffect, useState } from "react";
// The count of waiting items in the frame and the tab's title (spec REQ-DAY-04; ADR-012 point 1; T-DAY01-04). The server renders the
// first number with the screen; this part asks GET /api/v1/me/turn again every 60 seconds while the page is visible and sets the
// number and document.title. A failed read shows "not known", never zero. A person not yet admitted sees 0 and nothing is asked.
// It stores nothing, on the server or in the browser.
export const TURN_INTERVAL_MS = 60_000;
export const TITLE = "CyberOS — SDD";
export const titleFor = (n: number | null) => (n === null ? TITLE : `(${n}) ${TITLE}`);
export const countText = (n: number | null) => (n === null ? "not known" : String(n));

/** One read of the route: the count, or null on any failure. */
export async function readTurn(): Promise<number | null> {
  try {
    const r = await fetch("/api/v1/me/turn", { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) return null;
    const b = (await r.json()) as { count?: unknown };
    return typeof b.count === "number" && Number.isInteger(b.count) && b.count >= 0 ? b.count : null;
  } catch { return null; }
}

/** The refresh, apart from React so a fake clock can drive it: every interval, and when the page becomes visible again, one read
 *  while the page is visible; the number goes to `set`. Returns the stop function. */
export function startTurnRefresh(o: { doc: { visibilityState: string; addEventListener(t: "visibilitychange", f: () => void): void; removeEventListener(t: "visibilitychange", f: () => void): void }; read: () => Promise<number | null>;
  set: (n: number | null) => void; interval?: number }): () => void {
  const tick = async () => { if (o.doc.visibilityState === "visible") o.set(await o.read()); };
  const id = setInterval(() => { void tick(); }, o.interval ?? TURN_INTERVAL_MS);
  const onVisible = () => { void tick(); };
  o.doc.addEventListener("visibilitychange", onVisible);
  return () => { clearInterval(id); o.doc.removeEventListener("visibilitychange", onVisible); };
}

export function TurnCount({ initial, poll = true }: { initial: number | null; poll?: boolean }) {
  const [n, setN] = useState<number | null>(initial);
  useEffect(() => {
    document.title = titleFor(n);
  }, [n]);
  useEffect(() => {
    if (!poll) return;
    return startTurnRefresh({ doc: document, read: () => readTurn(), set: setN });
  }, [poll]);
  return <span className="app-turn-count" data-turn-count={n === null ? "unknown" : n} aria-label={`Waiting on you: ${countText(n)}`}>{countText(n)}</span>;
}
