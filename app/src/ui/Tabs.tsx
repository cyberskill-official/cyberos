import Link from "next/link";
// The tabs of a screen (REQ-UI-03 (4), plan §16; T-UX01-05): each tab is an address, the first one the screen's own, so every stored
// link still lands on its content; the current one is marked. A tab is a screen change for the step counter (TAB_PARAM in steps.ts).
export type Tab = { label: string; href: string };
export const Tabs = ({ label, tabs, current }: { label: string; tabs: Tab[]; current: string }) => (
  <nav aria-label={label} className="app-tabs"><ul>{tabs.map((t) =>
    <li key={t.href}><Link href={t.href} aria-current={t.href === current ? "page" : undefined}>{t.label}</Link></li>)}</ul></nav>
);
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

