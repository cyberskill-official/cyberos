import Link from "next/link";
import { TERMS, termHref } from "@/ui/terms";
// A glossary term's first use on a screen (REQ-DAY-08, REQ-UI-05 (1); T-DAY01-07): a link to the term's entry in help, with the
// term's one sentence as the link's title. `term` names the glossary entry when the shown words differ from it; a word the
// glossary does not hold is refused, so a screen cannot link to an entry help does not have.
export function Term({ children, term = children }: { children: string; term?: string }) {
  const t = TERMS.find((x) => x.term === term);
  if (!t) throw new Error(`Term: "${term}" is not in the glossary`);
  return <Link href={termHref(t.term)} title={t.explain}>{children}</Link>;
}
