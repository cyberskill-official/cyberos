// REC-AUDIT-006 UI-4 (second state-machine audit, area D), DEC-248 clause 5: busy ended when the request settled, before the
// success navigation opened the new page, so a second click created a second conversation, package, draft or revision.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "src", ...p), "utf8");

describe("an action that navigates stays busy until the new page opens (UI-4)", () => {
  it("the hook: busy includes the leaving state, set on a success with leaves or by leave(), released after LEAVE_MS", () => {
    const s = src("ui", "announce.tsx");
    expect(s).toMatch(/busy: busyOf\(\{ pending, refreshing: s\.refreshing, leaving \}\)/);   // busyOf: the rule, tested by its behaviour (c7b8e57a9)
    expect(s).toMatch(/if \(r\.ok\) \{ if \(opt\.leaves\) leave\(\); opt\.onOk\?\.\(r\);/);
    expect(s).toMatch(/const \{ leaving, leave \} = useLeaving\(\);/);
    expect(s).toMatch(/useEffect\(\(\) => \{ if \(!leaving\) return; const t = setTimeout\(\(\) => setLeaving\(false\), LEAVE_MS\); return \(\) => clearTimeout\(t\); \}, \[leaving\]\);/);
    expect(s).toMatch(/export const LEAVE_MS = 15_000;/);
  });
  it("every run whose success navigates passes leaves: start a discovery, make a package, start a draft, start a package", () => {
    for (const f of [["app", "projects", "[projectId]", "drafts", "[draftId]", "DraftActions.tsx"], ["app", "projects", "[projectId]", "ProjectActions.tsx"]]) {
      const s = src(...f);
      const pushes = s.match(/onOk: \(r\) => router\.push\(/g) ?? [];
      expect(pushes).toHaveLength(2);
      expect(s.match(/\{ refresh: false, leaves: true, onOk: \(r\) => router\.push\(/g)).toHaveLength(2);
    }
  });
  it("create a revision calls leave() before it navigates", () => {
    const s = src("app", "projects", "[projectId]", "packages", "[packageId]", "RevisionForm.tsx");
    expect(s).toMatch(/s\.say\("Revision created \(unapproved\)\."\); leave\(\); router\.refresh\(\); router\.push\(/);
  });
  it("the delivery submission holds busy through the navigation to the new delivery (review round 1, Q8)", () => {
    const s = src("app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", "new", "SubmitForm.tsx");
    expect(s).toMatch(/const \{ leaving, leave \} = useLeaving\(\); const busy = sending \|\| leaving;/);
    expect(s).toMatch(/leave\(\); s\.say\("Submitted; opening the delivery\."\); router\.push\(/);
  });
});
