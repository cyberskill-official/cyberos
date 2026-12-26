// REC-AUDIT-004 F-054: docs/guide/org-admin.md names only controls that exist. It used to send S to "Home → Admission", which
// had no control; the controls are on /admin (S) and on the project page (the approver) since audit4-F053.
import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { REQUEST_KIND_WORDS } from "@/app/inbox/words";
import { ACT_REQUEST_KINDS, IDENTITY_NAMES } from "@/domain/agents";
import { isGodCode } from "@/domain/god";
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

// The audit of SDD-GOD-02, GO-4: the owner's guide and the operator's guide say what holds since revision v0.29 (SPEC v0.38): a holder
// who is not S does the acts of S on the override right, the identities and the record by an override act, and an owner recovery ends
// each other holding.
describe("the guides on the override right (REQ-GOD-01, REQ-GOD-02, REQ-GOD-05, REQ-GOD-06, REQ-DIST-15)", () => {
  const operator = readFileSync(join(root, "docs", "guide", "operator.md"), "utf8");
  const bullet = (start: string) => { const i = guide.indexOf(start); expect(i, start).toBeGreaterThan(-1); return guide.slice(i, guide.indexOf("\n", i)); };
  it.each([
    ['- The "Owner recovery" section', "The recovery ends the override right of each other holder, the former owner included."],
    ["- **Agents and service identities**", "It is not admitted and is not the organization owner, unless an override act makes it so."],
    ["- **Agents and service identities**", "An act that registers an identity or rotates a credential names `god:not_owner` and `channel:approval_needs_session`. An act that retires an identity that holds the override right names these two and `core:not_owner`."],
    ["- **Granting the override right**", "Below your text, the screen shows two risks that the application adds to each standing statement: an act with no person present can lock you out, and it can delete a part of the audit trail, or replace or empty a value in it."],
    ["**GOD (C-32)**", "the statement shows a warning in strong text. The warning names the way back: the owner recovery, or a restore from a backup."],
    ["- **Agents and service identities**", "An identity that runs unattended proposes no override act while it is the organization owner, because no person approved a standing statement for that (`god:owner_identity_unattended`)."],
    ["- **Agents and service identities**", "The first grants the override right to the identity with a standing statement (`grant_god`; it names `god:not_owner` and `god:session_only`). The second hands the owner's role over to an admitted person (`hand_over_org_admin`; it names `god:not_owner` and `channel:approval_needs_session`)."],
    ["- **Granting the override right**", "Another holder can also grant and revoke by an override act, your own holding included;"],
    ["- **Granting the override right**", "A new admission does not give the right back."],
    ["- **Granting the override right**", "When an override act hands the role over from an owner whose admission ended, or from a retired identity, that former owner gets no override right, and a new admission gives none."],
    ["**GOD (C-32)**", "the override record keeps the new values and a fingerprint of the row as it was, but no copy of the old value"],
    ["- **The person who answers for an agent**", "No control changes or deletes them; only an override act on such a record can."],
    ["- **The person who answers for an agent**", "by an override act that names `god:not_answerable_changer` and `god:session_only`"],
    ["- **Direction tokens**", "It lasts at most 90 days, unless an override act sets that limit aside."],
    ["- **Correcting an override record entry**", "by an override act that names `god:not_corrector` and `god:session_only`"],
    ["**GOD (C-32)**", "No act changes the entitlement or cancels a pending owner recovery."],
  ])("%s: %s", (start, sentence) => expect(bullet(start)).toContain(sentence));
  it("the rules before revision v0.29 are gone", () => {
    for (const wrong of ["also not by an override act", "stays until they revoke it", "never admitted or the organization owner", "Only you record a correction", "Only you make this change", "never content access without membership"])
      expect(guide).not.toContain(wrong);
    expect(operator).toContain("It ends the rule-override right of each other person, agent and service identity");
    expect(operator).not.toContain("keep that right until the new owner changes it");
  });
  it("each code that these sections name is declared", () => {
    for (const [, c] of guide.matchAll(/`god:([a-z_]+)`/g)) expect(isGodCode(c), c).toBe(true);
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
