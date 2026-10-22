"use client";
// Action results announced, focus returned (T-QUAL01-06; REQ-UI-01, AC-45, DEC-146). Every screen shows the status, error or result
// message an action produces through this one pair of live regions: they are on the page before any message, so assistive
// technology hears the change (a region inserted together with its text often is not announced). After the action, and after the
// server refresh it starts, focus returns to the control that triggered it, or, when that control is no longer usable on the
// screen (removed, hidden or disabled), to the message announcing the result; never to the page body. A navigation to another
// page (router.push) is not a refreshing action: the new page starts at its top.
import { useCallback, useEffect, useRef, useState, useTransition, type ReactNode } from "react";

/** What focusTarget reads of an element: an HTMLElement in the browser, a plain object in the unit tests. */
export type Focusable = { isConnected: boolean; disabled?: boolean; hidden?: boolean; closest?: (s: string) => unknown; checkVisibility?: () => boolean };

/** The control still takes focus: on the page, enabled, not hidden or inert, rendered. */
export const usable = (e: Focusable): boolean =>
  e.isConnected && !e.disabled && !e.hidden && !e.closest?.("[hidden],[inert]") && e.checkVisibility?.() !== false;

/** Where focus goes once an action's result is on the screen (DEC-146): the triggering control while it is usable, else the
 *  message announcing the result; null when there is neither (focus is then left where it is). */
export function focusTarget<E extends Focusable>(trigger: E | null | undefined, message: E | null | undefined): E | null {
  if (trigger && usable(trigger)) return trigger;
  return message && message.isConnected ? message : null;
}

export type Tone = "status" | "alert";
type Shown = { message: ReactNode; tone: Tone; seq: number };

/** One action area's live regions and focus return. `begin()` first in each action handler (before any await) remembers the
 *  control the person used; `say(message)` shows the result (`tone: "alert"` for a refusal or error) and, with `refresh`, re-reads
 *  the server page in a transition (pass the router); focus moves when the result and the refreshed page are both on the screen.
 *  Render `region` where the message belongs (a <div> container, never inside a <p>: a refusal carries a <details>). */
export function useActionStatus(router?: { refresh: () => void }) {
  const [shown, setShown] = useState<Shown>({ message: "", tone: "status", seq: 0 });
  const [refreshing, startTransition] = useTransition();
  const trigger = useRef<HTMLElement | null>(null); const armed = useRef(false); const due = useRef(false);
  const status = useRef<HTMLDivElement>(null); const alert = useRef<HTMLDivElement>(null);

  const begin = useCallback(() => {
    const a = document.activeElement;
    trigger.current = a instanceof HTMLElement && a !== document.body ? a : null; armed.current = true;
  }, []);
  const say = useCallback((message: ReactNode, o: { tone?: Tone; refresh?: boolean } = {}) => {
    // only the result of an action the person started moves focus; a message of its own (a failed load, a poll) is only announced
    due.current = armed.current; armed.current = false;
    setShown((s) => ({ message, tone: o.tone ?? "status", seq: s.seq + 1 }));
    if (o.refresh && router) startTransition(() => router.refresh());
  }, [router]);
  /** A refusal or error: announced assertively, never followed by a refresh. */
  const fail = useCallback((message: ReactNode) => say(message, { tone: "alert" }), [say]);

  useEffect(() => {
    if (!due.current || refreshing) return;   // wait for the refreshed page: it may remove the control
    due.current = false;
    const region = shown.tone === "alert" ? alert.current : status.current;
    focusTarget<HTMLElement>(trigger.current, region?.textContent?.trim() ? region : null)?.focus();
    // how many action results have had their focus placed: the Playwright smoke waits for it before asserting focus (AC-45)
    const d = document.documentElement; d.dataset.actionSettled = String(Number(d.dataset.actionSettled ?? 0) + 1);
  }, [shown, refreshing]);

  // keyed by the result's sequence number: a repeated message is a new node, so it is announced again
  const body = (tone: Tone) => (shown.tone === tone && shown.message ? <span key={shown.seq} data-action-message="">{shown.message}</span> : null);
  const region = (
    <div className="action-status">
      {/* busy while the page refreshes: the result is read once the refreshed page is on the screen */}
      <div role="status" aria-atomic="true" aria-busy={refreshing || undefined} tabIndex={-1} ref={status}>{body("status")}</div>
      <div role="alert" aria-atomic="true" tabIndex={-1} ref={alert}>{body("alert")}</div>
    </div>
  );
  return { begin, say, fail, region, message: shown.message, refreshing };
}
