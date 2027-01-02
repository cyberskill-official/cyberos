import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PagePerson, PageRead, PageStatus } from "@/ui/announce";
import { SignOut } from "@/ui/SignOut";
import { signOutNotice } from "@/ui/signOutText";
import { InstallationConfigError, organizationName } from "@/config/installation";
import { SHELL_EXCHANGE_REFUSALS } from "@/domain/shellHandover";
import { arrange } from "@/ui/roles";
import { More } from "@/ui/More";
import { AccountChangedNote } from "@/ui/accountChanged";
import { KeptTextOwner } from "@/ui/keptText";
import { TurnCount } from "@/ui/TurnCount";
import { PART_OPERATIONS, offeredIn } from "@/domain/modules";
import { PRIMARY } from "./primary";
/** Sign-out is a same-origin POST through the shared action hook: a link, a prefetch or a cross-site navigation cannot end the
 *  session (REC-AUDIT-004 F-039; ui/SignOut.tsx). */
export { SignOut };
export { OverrideBadge, OverrideList, Panel, sha, type Override } from "@/ui/Panel";
/** The frame of every signed-in screen (REQ-UI-03 (1); T-UX01-03): the product name, My work, My workstation, for the
 *  organization owner Organization, while an enabled profile allows member keys My AI keys (REQ-KEY-03; T-KEYS01-03), for every
 *  signed-in person the Approval inbox (/inbox; REQ-INB-01; revision v0.27.4, T-AGT01-03), the signed-in account, which opens
 *  My account (/account), and sign-out. Each page passes the account (frameData in @/ui/load). */
export type FrameData = { /** The id of the signed-in person, for the text that the browser keeps (ui/keptText.tsx). */ person?: string; account: string; owner: boolean; keys?: boolean; workstation?: boolean;
  /** The count of waiting items beside My work (REQ-DAY-04; T-DAY01-04): null when the read failed ("not known"); `admitted` false
   *  shows 0 and asks nothing. Left out (a screen that does not pass it), no count is shown. */
  count?: number | null; admitted?: boolean;
  /** The frame entry this screen is (review L-6): My workstation's own screen opens "More" on its link. */
  here?: string;
  /** The entries not offered, by the address each opens or polls (`/devices`, `/keys`, `/api/v1/me/turn`): those of a module
   *  that is off (frameHidden in @/ui/load; REQ-MOD-09, AC-85). Left out, every entry of a switchable module is hidden, as for a
   *  module whose state was not read (fail closed; T-MOD01-08 audit, L-6). */
  hidden?: readonly string[] };
/** The frame's entries that belong to a module, by the address each opens or polls: hidden while it is off. */
export const FRAME_ENTRIES = ["/devices", "/keys", PART_OPERATIONS.turnCount] as const;
/** What the frame hides when a screen passes no `hidden`: every entry of a switchable module (offeredIn with no state read). */
export const FRAME_HIDDEN_UNREAD: readonly string[] = FRAME_ENTRIES.filter((h) => !offeredIn({}, h));
/** `workstation`: a workstation profile is selected in one of the person's projects; until then My workstation is behind "More"
 *  (REQ-DAY-02, roles.ts; T-DAY01-03). Left out, it stays up front as before. */
export const Frame = ({ person, account = "", owner = false, keys = false, workstation = true, count, admitted = true, here, hidden = FRAME_HIDDEN_UNREAD }: Partial<FrameData>) => {
  const up = arrange("frame", ["member"], { workstation }).upFront;
  const shown = (href: string) => !hidden.includes(href);
  const ws = shown("/devices") ? <Link href="/devices">My workstation</Link> : null;
  return (
  <><header data-app-frame className="app-frame">
    <span className="app-product">CyberOS — SDD</span>
    <nav aria-label="Main" className="app-frame-links"><Link href="/">My work</Link>{count !== undefined && shown(PART_OPERATIONS.turnCount) ? <TurnCount initial={admitted ? count : 0} poll={admitted} rendered={globalThis.crypto.randomUUID()} /> : null}{up.includes("My workstation") ? ws : null}{keys && shown("/keys") ? <Link href="/keys">My AI keys</Link> : null}<Link href="/inbox">Approval inbox</Link>{owner ? <Link href="/admin">Organization</Link> : null}
      {up.includes("My workstation") || !ws ? null : <More open={here === "/devices"}>{ws}</More>}<Link href="/help">Help</Link></nav>
    {/* the signed-in account opens My account (REQ-UI-03 (1); revision v0.26.8, T-GOD02-09) */}
    {account ? <Link href="/account" className="app-account" aria-current={here === "/account" ? "page" : undefined}>{account}</Link> : null}
    <SignOut person={person} />
    {person ? <KeptTextOwner person={person} /> : null}
  </header><AccountChangedNote /></>
  );
};
/** One entry of the trail: a record by its own name and its address (REQ-UI-03 (1)). */
export type TrailEntry = { href: string; label: string };
/** A screen under a project: the trail names the project and its records, each a link, the last one this screen. Each write of the
 *  screen names the person whom the frame shows (PagePerson). The key makes the screen new when the page is of another person. */
export function Shell({ trail = [], frame, children }: { trail?: TrailEntry[]; frame?: FrameData; children: ReactNode }) {
  return (
    <PagePerson key={frame?.person ?? ""} id={frame?.person ?? ""}><Frame {...frame} /><main id="main" tabIndex={-1}>
      {trail.length > 0 && <nav aria-label="Trail" className="app-crumbs"><ol>{trail.map((c, i) =>
        <li key={i}><Link href={c.href} aria-current={i === trail.length - 1 ? "page" : undefined}>{c.label}</Link></li>)}</ol></nav>}
      {/* the page's result region: announces a result whose action area left the refreshed page (T-QUAL01-06, M-1) */}
      {/* a new read id for each server read of the page: the default version of each action's intent (T-STATE02-02 review M-1) */}
      <PageRead id={crypto.randomUUID()}><PageStatus>{children}</PageStatus></PageRead>
    </main></PagePerson>
  );
}
/** A page the signed-in person may not see answers with a real status (denial-page-status, 1A): 404 for a missing thing or a
 *  project the person is not a member of (the view functions answer NOT_FOUND for both since migration 0086, so existence is never confirmed), 403
 *  where the page says FORBIDDEN means a role the person lacks (`role`: /admin is S only). Signed-out keeps the sign-in prompt. A
 *  failed read (ERROR) is thrown to the error boundary (app/error.tsx), which offers a retry and a way home (REC-AUDIT-005 ui-server-1#2). */
export const Gate = ({ state, role = false, signin, signout, waiting }: { state: "signed-out" | "FORBIDDEN" | "NOT_FOUND" | "ERROR"; role?: boolean; signin?: string; signout?: string; waiting?: Waiting }) => {
  if (state === "NOT_FOUND" || (state === "FORBIDDEN" && !role)) notFound();
  if (state === "FORBIDDEN") forbidden();
  if (state === "ERROR") throw new Error("page view read failed");
  return <SignInScreen signin={signin} signout={signout} waiting={waiting} />;
};
/** A pairing request that waits for the sign-in: the value that keeps it through the sign-in, or null when it cannot be kept (domain/connectReturn.ts). */
export type Waiting = { connect: string | null };
/** The one screen a signed-out person sees at every address (REQ-J01-07 (1)): the organization's name, the reason the last
 *  session ended when there is one, and sign-in as its only action. */
export const SignInScreen = ({ signin, signout, waiting }: { signin?: string; signout?: string; waiting?: Waiting }) => (
  <main className="app-signin"><KeptTextOwner /><h1>Sign in</h1><SignOutNotice value={signout} /><SignInReason reason={signin} />
    {waiting && <p data-waiting-request={waiting.connect ? "kept" : "not-kept"}>{waiting.connect ? "A device asks for a credential of yours. After the sign-in, you come back to its request. Sign in within 10 minutes."
      : "A device asks for a credential of yours. After the sign-in, start the pairing on the device again, because this request cannot be kept."}</p>}
    <SignInPrompt connect={waiting?.connect ?? null} /></main>
);
/** The result of the last sign-out, from the `?signout=` value that the sign-out control sets (T-STATE02-02 review round 6, M-1):
 *  a fixed sentence per known value, never the value itself. */
const SignOutNotice = ({ value }: { value?: string }) => {
  const text = signOutNotice(value);
  return text ? <p role="status" data-signout={value}>{text}</p> : null;
};
/** Why the last sign-in ended, from the ?signin= value the callback and the middleware set (PR #364 review L1): a fixed text
 *  per known value, never the value itself, so the address cannot put words on the page. */
const SIGNIN_REASONS: Record<string, string> = {
  expired: "Your session expired after 7 days without use. Sign in again.",
  ended: "Your session ended. Sign in again.",
  "missing-code": "Sign-in did not finish. Try again.",
  failed: "Sign-in did not finish. Try again.",
  "wrong-domain": "That Google account is not in this organization's domain, so it was signed out. Sign in with your work account.",
  "not-configured": "Sign-in is not set up on this installation yet. Tell the person who runs it.",
  "users-row-failed": "Your account could not be recorded. Tell the person who runs this installation.",
  // the application shells' exchange (T-APPS01-01): one fixed sentence per refusal code
  ...Object.fromEntries(Object.entries(SHELL_EXCHANGE_REFUSALS).map(([k, v]) => [`shell-${k}`, v])),
};
const SignInReason = ({ reason }: { reason?: string }) => {
  const text = reason && Object.hasOwn(SIGNIN_REASONS, reason) ? SIGNIN_REASONS[reason] : undefined;   // an own key only, so "constructor" shows nothing
  // the shells' exchange refusals name their state as a code too (DEC-248 (4)); a known key only, so the address puts no words here
  return text ? <p role="alert" data-refusal={reason}>{text}{reason!.startsWith("shell-") ? ` (code: ${reason})` : null}</p> : null;
};
/** The signed-out prompt names the configured organization; without a valid ORGANIZATION_NAME it names no organization
 *  (never another one) and says which variable is missing, keeping the link: sign-in itself needs only the sign-in domain (T-DIST01-01). */
const SignInLink = ({ connect, children }: { connect: string | null; children: ReactNode }) => connect === null ? <a href="/auth/signin" {...PRIMARY}>{children}</a>
  : <a href={`/auth/signin?connect=${connect}`} {...PRIMARY}>{children}</a>;
const SignInPrompt = ({ connect }: { connect: string | null }) => {
  let name: string | null;
  try { name = organizationName(); } catch (e) {
    if (!(e instanceof InstallationConfigError)) throw e;
    return <><p data-purpose>Sign in to continue.</p><p role="note">No organization is named here because the organization name is not configured: {e.variable} is {e.reason === "missing" ? "not set" : "malformed"}.</p>
      <p><SignInLink connect={connect}>Sign in with your Google work account</SignInLink></p></>;
  }
  return <><p data-purpose>Sign in to continue.</p>
    <p><SignInLink connect={connect}>Sign in with your {name} Google account</SignInLink></p></>;
};
