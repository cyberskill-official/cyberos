// Help's terms reader (spec REQ-MOD-02, AC-MOD-01; ADR-014 point 3; T-MOD01-01): help lists the glossary terms of each module that
// is on (and of the core, which gives none: every term is SDD's), read from the module declaration, so a module added there appears
// in help once switched on, with no other edit, and a module that is off lists no term. The states come from screenStates,
// which asks the database's `module_state` and `entitlement_state`; a module whose state could not be read lists no term (shownState, the screens' one fallback), and
// the others are listed as read. termListed is the one decider of whether a term has an entry in help: a screen links a term to
// help only while it does (Term), so no link names an entry help does not show (T-MOD01-02, review round 4, M-1).
import type { Term } from "@/ui/terms";
import { MODULES, hiddenWhy, offeredIn, shownState, type Hidden, type ModuleEntry, type ModuleStates } from "@/domain/modules";
import { ROLES, coreOnly, type Role } from "@/ui/roles";

/** The terms help lists: a core entry's always, a switchable module's only while its state is `on`. */
export function helpTerms(states: ModuleStates, modules: readonly ModuleEntry[] = MODULES): Term[] {
  return modules.filter((m) => !m.switchable || shownState(states, m.id) === "on").flatMap((m) => m.terms);
}

/** Whether help lists the term under these states (helpTerms, the same read help renders from). */
export const termListed = (states: ModuleStates, term: string, modules: readonly ModuleEntry[] = MODULES): boolean =>
  helpTerms(states, modules).some((t) => t.term === term);

export type HelpPart = "terms" | "journey" | "roles";
/** The parts help shows, in its order, under these states (review round 5, Low-2): the one decider for help's own page and purpose
 *  line and for any sentence elsewhere that says what help explains. The glossary while it lists a term (helpTerms); the journey
 *  while the module of help's example is on (`journeyHidden` says why it is not, off, not entitled or unread, for the statement help shows in its
 *  place; review round 6, L1); the roles while one is listed, by its glossary term or in its core-only form (coreOnly). */
export function helpShows(states: ModuleStates, modules: readonly ModuleEntry[] = MODULES): { terms: Term[]; journey: boolean; journeyHidden: Hidden | null; roles: Role[]; parts: HelpPart[] } {
  const terms = helpTerms(states, modules);
  const journeyModule = modules.find((m) => m.screens.includes("/help/example"));
  const journeyHidden = journeyModule?.switchable ? hiddenWhy(states, journeyModule) : null;
  const journey = journeyHidden === null;
  const offer = (href: string) => offeredIn(states, href, modules);
  const roles = ROLES.filter((r) => terms.some((t) => t.term === r.term) || coreOnly(r, offer));
  const parts = ([["terms", terms.length > 0], ["journey", journey], ["roles", roles.length > 0]] as const).filter(([, on]) => on).map(([p]) => p);
  return { terms, journey, journeyHidden, roles, parts };
}
/** Words in a list, as help's purpose line has always joined them: "a", "a and b", "a, b, and c". */
export const listWords = (xs: readonly string[]) => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")}${xs.length > 2 ? "," : ""} and ${xs[xs.length - 1]}`;
/** Each part as help's purpose line names it, and as a sentence that points to help names it. */
export const HELP_PART_WORDS: Record<HelpPart, { purpose: string; short: string }> = {
  terms: { purpose: "the words the screens use", short: "the terms" },
  journey: { purpose: "the stages a package goes through with who acts at each", short: "the journey" },
  roles: { purpose: "what each role does", short: "the roles" },
};
