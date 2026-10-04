import type { ReactNode } from "react";
export const metadata = { title: "CyberOS — SDD" };
// Every page renders per request, so Next.js can put the per-request CSP nonce on its inline scripts (T-SEC01-02, AC-38);
// this includes the not-found page, which would otherwise be prerendered without a nonce.
export const dynamic = "force-dynamic";
export default function RootLayout({ children }: { children: ReactNode }) {
  return (<html lang="en"><body style={{ fontFamily: "system-ui, sans-serif", margin: "2rem", maxWidth: 960 }}>{children}</body></html>);
}
