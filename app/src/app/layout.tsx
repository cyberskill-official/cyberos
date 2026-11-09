import type { ReactNode } from "react";
import "@cyberskill/design/styles.css";
import type { MaintenanceState } from "@/domain/maintenance";
import { loadView } from "@/ui/load";
import { MaintenanceBanner } from "@/ui/Maintenance";
export const metadata = { title: "CyberOS — SDD" };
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
  return (<html lang="en" data-theme="light" data-cs-element="kim" data-cs-variant="steel"><body style={{ fontFamily: "system-ui, sans-serif", margin: "2rem", maxWidth: 960 }}><MaintenanceBanner state={state} />{children}</body></html>);
}
