import Link from "next/link";

/** One resume-view item (REQ-J01-04, AC-36). */
export type Item = { kind: string; label: string; href?: string; at?: string | null };

// Items whose record is an administration screen (AC-36: every item links to its record; REC-AUDIT-004 F-053).
const ADMIN_HREF: Record<string, string> = { admission: "/admin#admission" };
export const when = (at?: string | null) => (at ? new Date(at).toLocaleString("en-GB", { timeZone: "Asia/Saigon", dateStyle: "medium", timeStyle: "short" }) : "");

export const ItemList = ({ items }: { items: Item[] }) => (
  <ul>{items.map((w, i) => { const href = w.href ?? ADMIN_HREF[w.kind]; return <li key={i}>{href ? <Link href={href}>{w.label}</Link> : w.label}{w.at ? <small> — {when(w.at)}</small> : null}</li>; })}</ul>
);
