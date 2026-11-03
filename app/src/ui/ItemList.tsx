import Link from "next/link";

/** One resume-view item (REQ-J01-04, AC-36). */
export type Item = { kind: string; label: string; href?: string; at?: string | null };

// Items whose record is an administration screen (AC-36: every item links to its record; REC-AUDIT-004 F-053).
const ADMIN_HREF: Record<string, string> = { admission: "/admin#admission" };
// every time shown names its zone, the same on server and client (W3, DEC-202; AC-55)
// ponytail: one fixed zone for the pilot; an installation setting when an organization outside UTC+7 installs SDD
export const when = (at?: string | null) => (at ? new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Saigon", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZoneName: "short" }) : "");

export const ItemList = ({ items }: { items: Item[] }) => (
  <ul>{items.map((w, i) => { const href = w.href ?? ADMIN_HREF[w.kind]; return <li key={i}>{href ? <Link href={href}>{w.label}</Link> : w.label}{w.at ? <small> — {when(w.at)}</small> : null}</li>; })}</ul>
);
