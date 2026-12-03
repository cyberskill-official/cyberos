import type { ReactNode } from "react";
import "@cyberskill/design/styles.css";
import "./globals.css";
import type { MaintenanceState } from "@/domain/maintenance";
import { loadView, offered, turnCountOf } from "@/ui/load";
import { PART_OPERATIONS } from "@/domain/modules";
import { currentUserId } from "@/db/server";
import { TITLE, titleFor } from "@/ui/steps";
import { MaintenanceBanner } from "@/ui/Maintenance";
/** The tab's title carries the count of waiting items from the first render (REQ-DAY-04; T-DAY01-04): the same derivation as the
 *  frame's number, "not known" when it cannot be read; the product name alone when signed out, and while the count's module is
 *  off (the frame hides its number then too; T-MOD01-03, review round 1, L1). */
export async function generateMetadata() {
  const actorId = await currentUserId().catch(() => null);
  if (!actorId) return { title: TITLE };
  // a count whose module's state could not be read is not shown (offered's one fallback; review round 2, L4)
  const counted = (await offered())(PART_OPERATIONS.turnCount);
  return { title: counted ? titleFor(await turnCountOf(actorId).catch(() => null)) : TITLE };
}
// Every page renders per request, so Next.js can put the per-request CSP nonce on its inline scripts (T-SEC01-02, AC-38);
// this includes the not-found page, which would otherwise be prerendered without a nonce.
export const dynamic = "force-dynamic";

/** The maintenance state for the banner (spec section 13 "Recovery in progress", DEC-126), read for a signed-in user. A failed read
 *  shows no banner and is logged: the write functions refuse on their own whatever this page shows. */
async function maintenance(): Promise<MaintenanceState | null> {
  try {
    const l = await loadView<MaintenanceState>("maintenance_view", {});
    if ("error" in l) { console.error("layout: maintenance_view failed:", l.error); return null; }
    return l.actorId ? l.data : null;
  } catch (e) { console.error("layout: maintenance_view failed:", e); return null; }
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const state = await maintenance();
  return (<html lang="en" data-theme="light"><body><MaintenanceBanner state={state} />{children}</body></html>);
}
