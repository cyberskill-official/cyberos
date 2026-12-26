// REC-AUDIT-004 F-054: docs/guide/org-admin.md names only controls that exist. It used to send S to "Home → Admission", which
// had no control; the controls are on /admin (S) and on the project page (the approver) since audit4-F053.
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { REQUEST_KIND_WORDS } from "@/app/inbox/words";
import { ACT_REQUEST_KINDS, IDENTITY_NAMES } from "@/domain/agents";
import { ARCHIVE_HAS, ARCHIVE_LACKS, ARCHIVE_PERSONS } from "@/ui/archive";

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

// T-AGT01-04 (REQ-AGT-01, REQ-AGT-02, REQ-INB-01 to REQ-INB-05): the owner's guide to agent accounts and the inbox, and the approver's
// guide to granting, name only controls that exist, with the words of the screens.
describe("the guides to agent accounts, the approval inbox and granting (T-AGT01-04)", () => {
  const approver = readFileSync(join(root, "docs", "guide", "approver.md"), "utf8");
  const section = (text: string, start: string) => { const i = text.indexOf(start); expect(i, start).toBeGreaterThan(-1); const end = text.indexOf("\n\n**", i + 2); return text.slice(i, end < 0 ? undefined : end); };
  const accounts = section(guide, "**Agent accounts"); const inbox = section(guide, "**The approval inbox"); const granting = section(approver, "**Granting a request in the approval inbox");
  it("each control and list that a section names is on the screen", () => {
    const list = (src("inbox/RequestList.tsx") + src("inbox/page.tsx")).replace(/&apos;/g, "'");
    for (const [text, names] of [[inbox, ["Waiting for you", "Raised by you", "Grant this request", "Decline this request", "Withdraw this request"]],
      [granting, ["Waiting for you", "Grant this request", "Decline this request", "Open the act's own screen", "You act for the organization owner here"]]] as const)
      for (const n of names) { expect(text).toContain(`"${n}"`); expect(list, n).toContain(n); }
    const admin = src("admin/AdminActions.tsx") + src("admin/page.tsx");
    for (const n of ["Agents and service identities", "Credential expires", "Register the identity", "Runs unattended, as a scheduled job", "Remove from project", "Remove", "Project roles", "An agent account", "Add an agent account", "Add this agent account"]) {
      expect(accounts).toContain(`"${n}"`); expect(admin, n).toContain(n);
    }
    // the approver's bullet names the same control, and no guide sends a person to a direct request for this step
    expect(approver).toContain('"Add an agent account"');
    for (const text of [guide, approver]) { expect(text).not.toContain("/members`"); expect(text).not.toContain("@service.invalid"); }
    for (const n of Object.values(IDENTITY_NAMES)) expect(accounts).toContain(`"${n}"`);
    for (const text of [inbox, granting]) expect(text).toContain('"Approval inbox" in the frame (`/inbox`)');
  });
  it("the approver's section names each kind that a project's approver grants, in the inbox's words", () => {
    for (const k of [...ACT_REQUEST_KINDS, "approved_text_change", "open_choice", "refused_action"] as const) expect(granting, k).toContain(`"${REQUEST_KIND_WORDS[k]}"`);
  });
});

// T-ENT01-06 (REQ-ENT-05, DEC-593): the owner's guide to the export after the end names the panel and the control of the Modules tab.
describe("the guide to the export after the end of the entitlement (T-ENT01-06)", () => {
  const part = guide.split("**The export after the end.**")[1]?.split("\n")[0] ?? "";
  it("names the panel and the button as the screen has them, and says who exports what", () => {
    expect(part).toContain('"Export your projects"'); expect(src("admin/page.tsx")).toContain('<Panel title="Export your projects">');
    expect(part).toContain('"Export this project"'); expect(src("admin/ExportAfterEnd.tsx")).toContain(">Export this project</button>");
    for (const s of ["also a project that you are not a member of", "Each export is recorded with you and the time", "works only in the browser where you are signed in", "The export opens nothing else", "Only you can do this."]) expect(part).toContain(s);
  });
  it("says what the archive has and what it does not have, in the words of the screen", () => {
    const approver = readFileSync(join(root, "docs", "guide", "approver.md"), "utf8").split("**The complete project archive")[1]?.split("\n")[0] ?? "";
    for (const text of [part, approver]) for (const s of [ARCHIVE_HAS, ARCHIVE_LACKS, ARCHIVE_PERSONS]) expect(text).toContain(s);
    expect(approver).toContain('"Export complete project archive"'); expect(src("projects/[projectId]/ArchiveExport.tsx")).toContain(">Export complete project archive</button>");
  });
});
