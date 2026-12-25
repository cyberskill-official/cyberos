import Link from "next/link";
import type { TeamCase } from "@/domain/team";
import { TeamLabel } from "@/ui/TeamLabel";

/** One resume-view item (REQ-J01-04, AC-36). */
export type Item = { kind: string; label: string; href?: string; at?: string | null; subject?: string | null; package?: string | null; detail?: string | null;
  team_case?: TeamCase | null };   // 0127: a decide or accept item's case (REQ-TEAM-06)

// Items whose record is an administration screen (AC-36: every item links to its record; REC-AUDIT-004 F-053).
export const ADMIN_HREF: Record<string, string> = { admission: "/admin#admission" };
// every time shown names its zone, the same on server and client (W3, DEC-202; AC-55)
// shortcut: one fixed zone for the pilot; upgrade when an organization outside UTC+7 installs SDD (an installation setting)
// written by hand, not by ICU: month names ("Sept"/"Sep") and zone names differ across ICU builds, and client pages render
// this on both sides (PR #425 review low 5). Asia/Saigon keeps UTC+7 all year, so the time is the UTC fields shifted by 7 hours.
export const ZONE = "GMT+7";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");
export const when = (at?: string | null) => {
  if (!at) return "";
  const d = new Date(Date.parse(at) + 7 * 3600_000);
  if (Number.isNaN(d.getTime())) return `${at} (unreadable time)`;   // marked, never shown as if it were a time in the zone (pr440-review-lows L4)
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} ${ZONE}`;
};
/** The name of a discovery in a trail and in a list (REQ-UI-03 (1)): its intent, or its start time when it has no intent. The kind
 *  alone names no record (ux01-evidence-nb NB-2). */
export const discoveryName = (intent: string | null | undefined, startedAt: string | null | undefined) =>
  intent?.trim() ? `Discovery: ${intent.trim()}` : startedAt ? `Discovery of ${when(startedAt)}` : "Discovery without a name";
/** A datetime-local value ("2026-11-02T15:05") read in the zone the app shows, not the browser's; null when it is not a time. */
export const fromZoneInput = (local: string) => { const d = new Date(`${local}+07:00`); return Number.isNaN(d.getTime()) ? null : d.toISOString(); };
/** The refusal when an observation time is not a time: it says what to do (REQ-UI-02; pr440-review-lows L3). */
export const badTimeRefusal = (criterion: string) =>
  `Not submitted: the observation time for ${criterion} is not a valid time. Enter a full date and time, or clear the field.`;

export const ItemList = ({ items }: { items: Item[] }) => (
  <ul>{items.map((w, i) => { const href = w.href ?? ADMIN_HREF[w.kind]; return <li key={i}>{href ? <Link href={href}>{w.label}</Link> : w.label}<TeamLabel pending={w.team_case} />{w.at ? <small> — {when(w.at)}</small> : null}</li>; })}</ul>
);
