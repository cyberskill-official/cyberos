import type { ReactNode } from "react";
// The one control named "More" (spec REQ-DAY-02; T-DAY01-03): what the viewer's roles do not use on day one, on the same screen, one
// click away. Native `details`, so it opens without a script; open when the address names one of its entries.
export const More = ({ open = false, children }: { open?: boolean; children: ReactNode }) => (
  <details className="app-more" data-more open={open}><summary>More</summary>{children}</details>
);
