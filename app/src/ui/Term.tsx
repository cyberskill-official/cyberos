import Link from "next/link";
import { offeredIn, type ModuleStates } from "@/domain/modules";
import { termListed } from "@/ui/help";
import { NOTHING_OFFERED, TERMS, explainOf, termHref } from "@/ui/terms";
// A glossary term's first use on a screen (REQ-DAY-08, REQ-UI-05 (1); T-DAY01-07): a link to the term's entry in help, with the
// term's one sentence as the link's title. `term` names the glossary entry when the shown words differ from it; a word the
// glossary does not hold is refused, so a screen cannot link to an entry help does not have. `states` (the page's one read of the
// server's module states, REQ-MOD-09): a core screen, reachable while a module is off, passes them, and the term is then plain text,
// with no link and no title, while help does not list it (termListed, help's own decider; REQ-MOD-02, review round 4, M-1); the
// title is chosen from the same states. A module's own screen, shown only while the module is on, passes no states and
// `offered={OWN_MODULE_SCREEN}` instead. With neither, nothing is offered and the title takes the core-only form (fail closed,
// NOTHING_OFFERED; review round 10, L1).
export function Term({ children, term = children, states, offered = NOTHING_OFFERED }: { children: string; term?: string; states?: ModuleStates;
  offered?: (href: string) => boolean }) {
  const t = TERMS.find((x) => x.term === term);
  if (!t) throw new Error(`Term: "${term}" is not in the glossary`);
  if (states && !termListed(states, t.term)) return <>{children}</>;
  return <Link href={termHref(t.term)} title={explainOf(t, states ? (href) => offeredIn(states, href) : offered)}>{children}</Link>;
}
