import Link from "next/link";
import { TERMS, explainOf, termHref } from "@/ui/terms";
// A glossary term's first use on a screen (REQ-DAY-08, REQ-UI-05 (1); T-DAY01-07): a link to the term's entry in help, with the
// term's one sentence as the link's title. `term` names the glossary entry when the shown words differ from it; a word the
// glossary does not hold is refused, so a screen cannot link to an entry help does not have. `offered` (the page loader's, read
// from the server's module states): the title is the term's core-only sentence while what its full one names is not offered.
export function Term({ children, term = children, offered }: { children: string; term?: string; offered?: (href: string) => boolean }) {
  const t = TERMS.find((x) => x.term === term);
  if (!t) throw new Error(`Term: "${term}" is not in the glossary`);
  return <Link href={termHref(t.term)} title={explainOf(t, offered)}>{children}</Link>;
}
