// REC-AUDIT-004 F-054: docs/guide/org-admin.md names only controls that exist. It used to send S to "Home → Admission", which
// had no control; the controls are on /admin (S) and on the project page (the approver) since audit4-F053.
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const guide = readFileSync(join(root, "docs", "guide", "org-admin.md"), "utf8");
const src = (p: string) => readFileSync(join(__dirname, "..", "src", "app", p), "utf8");

describe("org-admin guide describes the real controls (audit4-F054)", () => {
  it("no longer names the absent 'Home → Admission' control", () => {
    expect(guide).not.toMatch(/Home → Admission\)/);
  });
  it("names the administration screen and each control on it, and each named control exists in the page code", () => {
    expect(guide).toContain("Home > Organization (`/admin`)");   // T-DAY01-09 (DEC-314, Q5)
    expect(existsSync(join(__dirname, "..", "src", "app", "admin", "page.tsx"))).toBe(true);
    const admin = src("admin/AdminActions.tsx") + src("admin/page.tsx");
    for (const control of ["Admit this person", "Create project", "Appoint approver", "Designate evidence reviewer", "Grant override right", "Revoke override right", "Add member", "Remove", "Pause AI", "Resume AI", "Revoke attestation", "Hand over the organization owner role", "Cancel the owner recovery"]) {
      expect(guide, `guide names ${control}`).toContain(`"${control}"`);
      expect(admin, `page has ${control}`).toContain(control);
    }
  });
});
