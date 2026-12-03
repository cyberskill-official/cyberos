// The module-off statement (T-MOD01-03; spec §13 "Module off", REQ-MOD-04, AC-MOD-03, AC-85; ADR-014 point 3): a screen or address
// of a module that is off shows one statement naming the module, that it is off and that the organization owner switches it on,
// its code in the detail. Every page's first step is `offScreen(<its own path>)`, the page loader's gate (screenOff in @/ui/load);
// tests/ui/module_off.test.ts holds each page file to it.
import type { ReactElement } from "react";
import { moduleLabel, moduleOffCode, moduleOffStatement, moduleUnreadStatement, type ModuleEntry } from "@/domain/modules";
import { frameData, screenOff } from "@/ui/load";
import { Shell } from "@/ui/Shell";

/** The statement, with the module's code in the detail; it says nothing else and offers no action. `unread`: the module's state
 *  could not be read, so the part is hidden as for an off module but the statement says only that, with no module_off code
 *  (review round 3, L-E). */
export const ModuleOffStatement = ({ module: m, unread = false }: { module: Pick<ModuleEntry, "id" | "name" | "fullName">; unread?: boolean }) => (
  unread ? <div role="status" data-module-unread={m.id}><p>{moduleUnreadStatement(m)}</p></div> : (
  <div role="status" data-module-off={m.id}>
    <p>{moduleOffStatement(m)}</p>
    <details><summary>Details</summary><code>module_off {moduleOffCode(m.id)}</code></details>
  </div>)
);

/** The page loader's gate rendered: for a signed-in person on a screen of a module that is off, the screen in the frame with the
 *  statement in place of its content; null to let the page go on (its own sign-in, reads and checks). */
export async function offScreen(screen: string): Promise<ReactElement | null> {
  const h = await screenOff(screen);
  if (!h) return null;
  return <Shell frame={await frameData()}><h1>{moduleLabel(h.module)}</h1><ModuleOffStatement module={h.module} unread={h.why === "unread"} /></Shell>;
}
