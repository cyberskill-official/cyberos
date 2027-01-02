"use client";
// Action results announced, focus returned (T-QUAL01-06; REQ-UI-01, AC-45, DEC-146). Every screen shows the status, error or result
// message an action produces through this one pair of live regions: they are on the page before any message, so assistive
// technology hears the change (a region inserted together with its text often is not announced). After the action, and after the
// server refresh it starts, focus returns to the control that triggered it, or, when that control is no longer usable on the
// screen (removed, hidden or disabled), to the message announcing the result; never to the page body. A navigation to another
// page (router.push) is not a refreshing action: the new page starts at its top.
// Review fixes (PR #350): a result whose own component leaves the refreshed page is announced and focused in the page's region
// (PageStatus, rendered by the Shell); focus moves only when it was lost, never away from where the person went meanwhile; a
// message of the screen's own (`note`: a failed load, a poll) neither takes nor cancels an action's focus return; the trigger is
// the control the event came from, since Safari and Firefox on macOS do not focus a clicked button.
import { PERSON_HEADER } from "@/domain/channels";
import { textSent } from "@/ui/keptText";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { api, rid, type ApiResult } from "@/ui/api";
import { intentIds, intentSender, type IntentCall } from "@/ui/outcomes";
import { RESULT_UNKNOWN, RESULT_UNKNOWN_RELOAD, refusal, resultUnknown } from "@/ui/refusal";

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

/** Whether focus was lost during the action, so the result may place it: nothing or the page body has focus, the focused element
 *  left the page or was disabled, or focus is still on the trigger. Anything else is where the person went meanwhile: stay. */
export function focusLost(active: (Partial<Focusable> & object) | null | undefined, trigger: unknown, body: unknown): boolean {
  return !active || active === body || active === trigger || active.isConnected === false || active.disabled === true;
}

const CONTROL = 'button,input,select,textarea,summary,a[href],[role="button"],[tabindex]';
type EventLike = { type?: string; target?: unknown; currentTarget?: unknown; submitter?: unknown; nativeEvent?: { submitter?: unknown } } | null | undefined;
const isForm = (x: unknown) => (x as { tagName?: unknown } | null)?.tagName === "FORM";
const closest = (x: unknown, s: string): unknown => (x && typeof (x as { closest?: unknown }).closest === "function" ? (x as { closest: (s: string) => unknown }).closest(s) : null);
/** The control an action came from: a form's submitter (a native SubmitEvent's, or a React submit event's nativeEvent's), a React
 *  event's element (never a form), the control around a click's target, else the focused element (never the body). */
export function triggerOf(ev: EventLike, active: unknown, body: unknown): unknown {
  const submitter = ev?.submitter ?? ev?.nativeEvent?.submitter;
  if (submitter) return submitter;
  if (ev?.nativeEvent && ev.currentTarget && !isForm(ev.currentTarget)) return ev.currentTarget;
  const c = closest(ev?.target, CONTROL); if (c) return c;
  return active && active !== body ? active : null;
}

/** The pending focus return of one action area: `begin` arms it with the trigger, and only the action's own result takes it. */
export function createArming<T>() {
  let trigger: T | null = null, armed = false;
  return {
    begin(t: T | null) { trigger = t; armed = true; },
    take(kind: "result" | "note"): { due: boolean; trigger: T | null } {
      if (kind === "note" || !armed) return { due: false, trigger: null };
      const t = trigger; armed = false; trigger = null; return { due: true, trigger: t };
    },
  };
}

export type Tone = "status" | "alert";
type Shown = { message: ReactNode; tone: Tone; seq: number };
type PageRegion = { adopt: (message: ReactNode, tone: Tone) => void; clear: () => void };
const PageStatusContext = createContext<PageRegion | null>(null);
const PageReadContext = createContext<string | null>(null);
/** The version of an action's intent: the count of the area's successes and, for a stateful call, the page's read id. */
export const areaVersion = (readId: string | null, successes: number) => `${readId ?? ""}:${successes}`;
/** The id of one server read of the page. The Shell gives a new id each time that the server renders the page. useAction puts
 *  this id in the version of a stateful call. After another area changes the state, the page is read again. Then the same body
 *  of a stateful call is a new intent (T-STATE02-02 review rounds 2 and 4). */
export function PageRead({ id, children }: { id: string; children: ReactNode }) {
  return <PageReadContext.Provider value={id}>{children}</PageReadContext.Provider>;
}

const PagePersonContext = createContext<string | null>(null);
/** The person whom the page shows, from the server read of the page. Each write of a control below it names this person
 *  (useIntentSend, useApi), so the server refuses the write when another account is signed in. The Shell and My work give it,
 *  with the person as its key too: the controls and the text in them then belong to one person. */
export function PagePerson({ id, children }: { id: string; children: ReactNode }) {
  return <PagePersonContext.Provider value={id}>{children}</PagePersonContext.Provider>;
}

/** One action area's live regions and focus return. `begin()` first in each action handler (before any await; pass the event when
 *  there is one) remembers the control the person used; `say(message)` shows the result (`tone: "alert"` for a refusal or error)
 *  and, with `refresh`, re-reads the server page in a transition (pass the router); focus moves when the result and the refreshed
 *  page are both on the screen. `note(message)` shows a message that is not an action's result. Render `region` where the message
 *  belongs (a <div> container, never inside a <p>: a refusal carries a <details>). An area shows only its latest result: a later
 *  message replaces the one before it. */
export function useActionStatus(router?: { refresh: () => void }, o: { page?: boolean } = {}) {
  const page = useContext(PageStatusContext);
  const [shown, setShown] = useState<Shown>({ message: "", tone: "status", seq: 0 });
  const [refreshing, startTransition] = useTransition();
  // mutable per-area state, read by the effects and the event handlers, never by rendering
  const [st] = useState(() => ({ arming: createArming<HTMLElement>(), due: false, trigger: null as HTMLElement | null, shown, status: null as HTMLDivElement | null, alert: null as HTMLDivElement | null }));

  const begin = useCallback((e?: EventLike) => {
    const t = triggerOf(e ?? (globalThis as { event?: Event }).event, document.activeElement, document.body);
    st.arming.begin(t instanceof HTMLElement ? t : null); page?.clear();
  }, [st, page]);
  const show = useCallback((message: ReactNode, tone: Tone) => setShown((s) => ({ message, tone, seq: s.seq + 1 })), []);
  const say = useCallback((message: ReactNode, opt: { tone?: Tone; refresh?: boolean } = {}) => {
    // every result places focus once settled (REC-AUDIT-005 ui-client-1#1): a second action's result arriving after the first one
    // settled keeps the trigger the arming handed over, and moves focus only when it was lost (focusLost), never the body
    const { due, trigger } = st.arming.take("result");
    if (due) st.trigger = trigger;
    st.due = true;
    show(message, opt.tone ?? "status");
    if (opt.refresh && router) startTransition(() => router.refresh());
  }, [st, show, router]);
  /** A refusal or error: announced assertively, never followed by a refresh. */
  const fail = useCallback((message: ReactNode) => say(message, { tone: "alert" }), [say]);
  /** A message of the screen's own, not an action's result (a failed load): announced, focus untouched, an action's return kept. */
  // the page's region gives way to it, as it does to an action that begins (PR #350 review N-8): no older page message stays beside it
  const note = useCallback((message: ReactNode, tone: Tone = "alert") => { st.arming.take("note"); page?.clear(); show(message, tone); }, [st, show, page]);
  /** A result handed over by an area that left the page (PageStatus only): announced here, focus placed here if it was lost. */
  const adopt = useCallback((message: ReactNode, tone: Tone) => { st.due = true; st.trigger = null; show(message, tone); }, [st, show]);
  const clear = useCallback(() => { if (st.shown.message) show("", "status"); }, [st, show]);

  useEffect(() => {
    st.shown = shown;
    if (!st.due || refreshing) return;   // wait for the refreshed page: it may remove the control
    st.due = false;
    const region = shown.tone === "alert" ? st.alert : st.status;
    if (focusLost(document.activeElement as HTMLElement | null, st.trigger, document.body))
      focusTarget<HTMLElement>(st.trigger, region?.textContent?.trim() ? region : null)?.focus();
    // how many action results have settled: the Playwright smoke waits for it before asserting focus (AC-45)
    const d = document.documentElement; d.dataset.actionSettled = String(Number(d.dataset.actionSettled ?? 0) + 1);
  }, [st, shown, refreshing]);
  // the area left the page before its result settled (the refresh removed it): the page's region announces and focuses it
  useEffect(() => () => { if (st.due) { st.due = false; page?.adopt(st.shown.message, st.shown.tone); } }, [st, page]);

  // keyed by the result's sequence number: a repeated message is a new node, so it is announced again
  const body = (tone: Tone) => (shown.tone === tone && shown.message ? <span key={shown.seq} data-action-message="">{shown.message}</span> : null);
  const region = (
    <div className="action-status" data-page-status={o.page ? "" : undefined}>
      {/* busy while the page refreshes: the result is read once the refreshed page is on the screen */}
      <div role="status" aria-atomic="true" aria-busy={refreshing || undefined} tabIndex={-1} ref={(e) => { st.status = e; }}>{body("status")}</div>
      <div role="alert" aria-atomic="true" tabIndex={-1} ref={(e) => { st.alert = e; }}>{body("alert")}</div>
    </div>
  );
  return { begin, say, fail, note, adopt, clear, region, message: shown.message, refreshing };
}

/** A request an action sends: the route, its JSON body without the request id, and the method (POST when not given). */
/** `stateful`: the call can come back to the same body after a change (a toggle, a removal, a PUT or a DELETE). Its default
 *  version holds the page's read id (see defaultVersion). */
export type ActionCall = IntentCall & { stateful?: boolean };

/** How long an action that navigates on success stays busy when the new page does not open (REC-AUDIT-006 UI-4). Normally the
 *  component leaves the screen first; after this time its triggers are enabled again, so a failed navigation does not lock them. */
export const LEAVE_MS = 15_000;

/** The hold of an action that navigates on success (UI-4): `leave()` sets `leaving`, and it stays set until the component leaves
 *  the screen, or for LEAVE_MS at most. useAction uses it; a form with its own busy flag uses it too (SubmitForm, review round 1). */
export function useLeaving() {
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { if (!leaving) return; const t = setTimeout(() => setLeaving(false), LEAVE_MS); return () => clearTimeout(t); }, [leaving]);
  return { leaving, leave: useCallback(() => setLeaving(true), []) };
}

/** The intent form of the shared action hook alone (spec REQ-UI-03 (7), AC-93): it sends each request with the request id of its
 *  intent (outcomes.ts intentSender), so a retry of the same intent after a lost answer gets the first answer. useAction uses it.
 *  A screen with its own busy state and result region (useActionStatus) sends through it too. */
export function useIntentSend(): (c: ActionCall) => Promise<ApiResult> {
  const [send] = useState(() => intentSender(intentIds(rid), api));
  const person = useContext(PagePersonContext);
  return useCallback(async (c) => { const r = await send(person ? { ...c, person } : c); if (r.ok) textSent(c.body); return r; }, [send, person]);
}

/** A write with a request id of its own, for the save of a key (the promise form of useAction). It names the person of the page too. */
export function useApi(): (url: string, body: unknown) => Promise<ApiResult> {
  const person = useContext(PagePersonContext);
  return useCallback((url, body) => api(url, body, "POST", person ? { [PERSON_HEADER]: person } : undefined), [person]);
}

/** Run `f` with the area marked pending until it settles, a refusal or a throw included (DEC-248 clause 5). */
export async function guarded<T>(setPending: (on: boolean) => void, f: () => Promise<T>): Promise<T> {
  setPending(true); try { return await f(); } finally { setPending(false); }
}
/** An area is busy while its request is in flight, while the page it refreshes is read, and while a success leaves the screen. */
export const busyOf = (a: { pending: boolean; refreshing: boolean; leaving: boolean }) => a.pending || a.refreshing || a.leaving;

/** The default version of a call of useAction (REQ-UI-03 (7); T-STATE02-02 review round 4; T-STATE02-08, review of ee682482c, H-1).
 *  - A form's call with a `key` that is not `stateful` gets none. The form keeps its id also after another form of the area
 *    succeeded.
 *  - A call with no key gets the count of the area's successes. Its retry after a change in another area sends the same id, and
 *    the server gives its first answer.
 *  - A `stateful` call gets the page's read id and the count. After a new read of the page, the same act is a new intent, so an
 *    old answer does not replay on a toggle.
 *  A call that gives its own version keeps it. */
export const defaultVersion = (c: { key?: string }, stateful: boolean | undefined, readId: string | null, successes: number): string | undefined =>
  c.key !== undefined && !stateful ? undefined : areaVersion(stateful ? readId : null, successes);

/** One action area's requests (DEC-248 clause 5; REC-AUDIT-005 db-delivery-2#5). `busy` is true from the click until the result and
 *  the page it refreshes are on the screen, so every trigger of the area is disabled meanwhile (`disabled={busy || …}`): a double
 *  click no longer records twice. `run(call, ok)` sends one request. A call given as `{ url, body }` gets one request id per intent.
 *  intentIds.settle (outcomes.ts) says when the intent ends. A request already started (a promise) is sent as it is. A success
 *  whose answer did not arrive in full does not refresh the page. It is announced with RESULT_UNKNOWN_RELOAD for a stateful call
 *  or a promise, else with RESULT_UNKNOWN. Success announces `ok` (a sentence, or one made from the result) and refreshes the
 *  page; a refusal, or no answer, is announced with the area's lead (`opt.lead` per call,
 *  `opt.fail` for a refusal worded by the caller), and refreshes the page only when `opt.refreshAfter(r)` (else the area's `o.refreshAfter(r)`) says the state the screen
 *  showed has changed (a refusal naming a newer state). `ended` (per call, else the area's) is what to do when the session ended (refusal.tsx). `guard(f)` keeps the area busy around an action with its own handling (a stale
 *  decision, an export, a download, a navigation). Render `region` where the messages belong. `send(call)` sends one request with
 *  its intent's id and announces nothing, for an area with its own handling inside `guard` (REC-AUDIT-006 UI-1). With
 *  `opt.leaves`, a success that navigates keeps the area busy until it leaves the screen, or LEAVE_MS at most (UI-4). Each call's
 *  intent has a default version (see defaultVersion). */
export function useAction(o: { lead?: string; refreshAfter?: (r: ApiResult) => boolean; ended?: string } = {}) {
  const router = useRouter(); const s = useActionStatus(router);
  const [pending, setPending] = useState(false); const sendIntent = useIntentSend();
  // The default version of each intent: see defaultVersion. useState keeps the box that holds the count of the area's successes.
  // A ref is not necessary, because no render reads it.
  const readId = useContext(PageReadContext);
  const [changed] = useState(() => ({ n: 0 }));
  // a stateful call whose result is not known gets `reloadOnly`, so each refusal branch gives the reload words (review of a64cd8a33, L-1)
  const send = useCallback(async ({ stateful, ...c }: ActionCall): Promise<ApiResult & { reloadOnly?: boolean }> => {
    const r = await sendIntent({ ...c, version: c.version ?? defaultVersion(c, stateful, readId, changed.n) });
    return stateful && resultUnknown(r) ? { ...r, reloadOnly: true } : r;
  }, [sendIntent, readId, changed]);
  // an action that navigates on success stays busy until its component leaves the screen, or LEAVE_MS at most (UI-4)
  const { leaving, leave } = useLeaving();
  const guard = <T,>(f: () => Promise<T>): Promise<T> => guarded(setPending, f);
  const run = (c: ActionCall | Promise<ApiResult>, ok: ReactNode | ((r: ApiResult) => ReactNode),
    opt: { lead?: string; refresh?: boolean; onOk?: (r: ApiResult) => void; leaves?: boolean; fail?: (r: ApiResult) => ReactNode | null; refreshAfter?: (r: ApiResult) => boolean; ended?: string } = {}) => guard(async (): Promise<ApiResult | null> => {
    s.begin();
    const lead = opt.lead ?? o.lead ?? "";
    try {
      const r: ApiResult & { reloadOnly?: boolean } = c instanceof Promise ? await c : await send(c);
      // a success whose answer did not arrive in full: the result is not known, and the page is not read again (H-2 of 828bbf16a).
      // A request already started (a promise) and a stateful call (send gives it reloadOnly) can get a new id on the next press, so
      // these ask only for a reload.
      if (resultUnknown(r)) s.say(c instanceof Promise || r.reloadOnly ? RESULT_UNKNOWN_RELOAD : RESULT_UNKNOWN, { tone: "alert", refresh: false });
      else if (r.ok) { if (opt.leaves) leave(); opt.onOk?.(r); changed.n += 1; s.say(typeof ok === "function" ? ok(r) : ok, { refresh: opt.refresh ?? true }); }
      else s.say(opt.fail?.(r) ?? refusal(r, lead, "", { ended: opt.ended ?? o.ended }), { tone: "alert", refresh: (opt.refreshAfter ?? o.refreshAfter)?.(r) ?? false });
      return r;
    } catch { s.fail(refusal(null, lead)); return null; }
  });
  // leave(): an action with its own handling inside guard calls it when it navigates after a success (UI-4)
  return { run, guard, send, leave, busy: busyOf({ pending, refreshing: s.refreshing, leaving }), region: s.region, s };
}

/** The page's own result region, which outlives every action area below it (M-1): the Shell renders it above the page content. */
export function PageStatus({ children }: { children: ReactNode }) {
  const s = useActionStatus(undefined, { page: true });
  const { adopt, clear } = s;
  const value = useMemo(() => ({ adopt, clear }), [adopt, clear]);
  return <PageStatusContext.Provider value={value}>{s.region}{children}</PageStatusContext.Provider>;
}
