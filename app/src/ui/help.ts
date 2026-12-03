// Help's terms reader (spec REQ-MOD-02, AC-MOD-01; ADR-014 point 3; T-MOD01-01): help lists the glossary terms of each module that
// is on (and of the core, which gives none: every term is SDD's), read from the module declaration, so a module added there appears
// in help once switched on, with no other edit, and a module that is off lists no term. The states come from the database's
// `module_state` (moduleStates); a module whose state could not be read lists no term (shownState, the screens' one fallback), and
// the others are listed as read. termListed is the one decider of whether a term has an entry in help: a screen links a term to
// help only while it does (Term), so no link names an entry help does not show (T-MOD01-02, review round 4, M-1).
import type { Term } from "@/ui/terms";
import { MODULES, shownState, type ModuleEntry, type ModuleStates } from "@/domain/modules";

/** The terms help lists: a core entry's always, a switchable module's only while its state is `on`. */
export function helpTerms(states: ModuleStates, modules: readonly ModuleEntry[] = MODULES): Term[] {
  return modules.filter((m) => !m.switchable || shownState(states, m.id) === "on").flatMap((m) => m.terms);
}

/** Whether help lists the term under these states (helpTerms, the same read help renders from). */
export const termListed = (states: ModuleStates, term: string, modules: readonly ModuleEntry[] = MODULES): boolean =>
  helpTerms(states, modules).some((t) => t.term === term);
