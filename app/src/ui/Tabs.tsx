import Link from "next/link";
import { More } from "@/ui/More";
// The tabs of a screen (REQ-UI-03 (4), plan §16; T-UX01-05): each tab is an address, the first one the screen's own, so every stored
// link still lands on its content; the current one is marked. A tab is a screen change for the step counter (TAB_PARAM in steps.ts).
export type Tab = { label: string; href: string };
/** `upFront`: the labels the viewer's roles show up front (arrange() in roles.ts, REQ-DAY-02; T-DAY01-03); the other tabs are in one
 *  "More", opened when the current address is one of them. Without it every tab is up front, as before. */
export const Tabs = ({ label, tabs, current, upFront }: { label: string; tabs: Tab[]; current: string; upFront?: string[] }) => {
  const li = (t: Tab) => <li key={t.href}><Link href={t.href} aria-current={t.href === current ? "page" : undefined}>{t.label}</Link></li>;
  const more = upFront ? tabs.filter((t) => !upFront.includes(t.label)) : [];
  return (
    <nav aria-label={label} className="app-tabs"><ul>{tabs.filter((t) => !more.includes(t)).map(li)}</ul>
      {more.length > 0 && <More open={more.some((t) => t.href === current)}><ul>{more.map(li)}</ul></More>}</nav>
  );
};
/** The project screen's five tabs (REQ-UI-04): Work, Capabilities and releases, Coverage, People and settings, Records. */
export const projectTabs = (projectId: string): Tab[] => {
  const p = `/projects/${projectId}`;
  return [{ label: "Work", href: p }, { label: "Capabilities and releases", href: `${p}/capabilities` }, { label: "Coverage", href: `${p}/coverage` },
    { label: "People and settings", href: `${p}?tab=people` }, { label: "Records", href: `${p}?tab=records` }];
};
/** The draft workspace's two tabs (REQ-UI-04): Write, this screen; Discover, the draft's latest discovery, or this screen's
 *  discover tab when it has none. */
export const draftTabs = (projectId: string, draftId: string, latestConversation: string | null): Tab[] => [
  { label: "Write", href: `/projects/${projectId}/drafts/${draftId}` },
  { label: "Discover", href: latestConversation ? `/projects/${projectId}/discovery/${latestConversation}` : `/projects/${projectId}/drafts/${draftId}?tab=discover` }];

