// Help's terms reader (spec REQ-MOD-02, AC-MOD-01; ADR-014 point 3; T-MOD01-01): help lists the glossary terms of the core and of
// each module that is on, read from the module declaration, so a module added there appears in help once switched on, with no
// other edit, and a module that is off lists no term. The states come from the database's `module_state` (moduleStates); a
// module whose state could not be read lists no term (shownState, the screens' one fallback), and the others are listed as read.
import type { Term } from "@/ui/terms";
import { MODULES, shownState, type ModuleEntry, type ModuleStates } from "@/domain/modules";

/** The terms help lists: the core's always, a switchable module's only while its state is `on`. */
export function helpTerms(states: ModuleStates, modules: readonly ModuleEntry[] = MODULES): Term[] {
  return modules.filter((m) => !m.switchable || shownState(states, m.id) === "on").flatMap((m) => m.terms);
}
