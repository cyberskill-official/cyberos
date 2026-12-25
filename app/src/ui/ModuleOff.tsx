// The page loader's gate, rendered (T-MOD01-03; spec §13 "Module off", REQ-MOD-04, REQ-ENT-04, AC-MOD-03, AC-85; ADR-014 point 3): a
// screen of a module that is off, not entitled or unread shows one statement (ModuleOffStatement), its code in the detail. Every
// page's first step is `offScreen(<its own path>)`, the gate (screenOff in @/ui/load); tests/ui/module_off.test.ts holds each page
// file to it.
import type { ReactElement } from "react";
import { moduleLabel } from "@/domain/modules";
import { frameData, screenOff } from "@/ui/load";
import { ModuleOffStatement } from "@/ui/ModuleStatement";
import { Shell } from "@/ui/Shell";
export { ModuleOffStatement };

/** The gate for a signed-in person on a screen of a module that is not on: the screen in the frame with the statement in place of
 *  its content; null to let the page go on (its own sign-in, reads and checks). */
export async function offScreen(screen: string): Promise<ReactElement | null> {
  const h = await screenOff(screen);
  if (!h) return null;
  return <Shell frame={await frameData()}><h1>{moduleLabel(h.module)}</h1><ModuleOffStatement hidden={h} /></Shell>;
}
