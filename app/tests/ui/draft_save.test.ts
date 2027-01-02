// REC-AUDIT-004 F-097: DraftEditor showed nothing on a network failure or a non-JSON error body, and unsaved text lived only in
// page state (REQ-J02-04 "unsaved work survives failures"; spec section 13). Every save outcome is now a visible state, and the
// unsaved text is kept in this browser tab's session storage until a save succeeds, so a reload can restore it.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { saveOutcome } from "@/ui/outcomes";
import { unsavedKey } from "@/ui/keptText";
import { refusal } from "@/ui/refusal";

describe("draft saves fail visibly and unsaved text survives a reload (audit4-F097)", () => {
  it("network failure, non-JSON error and refusal are messages that say the text is kept", () => {
    const kept = " Your text is still here and kept in this tab.";   // worded by the refusal module (AC-55)
    expect(saveOutcome(null)).toEqual({ kind: "message", message: refusal(null, "Not saved: ", kept) });
    expect(saveOutcome({ ok: false, status: 500, data: null })).toEqual({ kind: "message", message: refusal({ ok: false, status: 500, data: null }, "Not saved: ", kept) });
    expect(saveOutcome({ ok: false, status: 403, data: { error: "FORBIDDEN", message: "FORBIDDEN" } }).kind).toBe("message");
  });
  it("a conflict and a save are their own states", () => {
    const c = { status: "conflict", current: { version: 3, content: {} }, yours: { content: {} } };
    expect(saveOutcome({ ok: false, status: 409, data: c })).toEqual({ kind: "conflict", conflict: c });
    expect(saveOutcome({ ok: true, status: 200, data: { status: "saved", version: 4 } })).toEqual({ kind: "saved", version: 4 });
  });
  it("the editor keeps an unsaved copy per person and draft in the one store, and does not call fetch or parse JSON itself", () => {
    expect(unsavedKey("p1", "d1")).toBe("cyberos:kept:p1:draft:d1");
    const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "drafts", "[draftId]", "DraftEditor.tsx"), "utf8");
    expect(src).toMatch(/store\.set\(key, v\)/);
    expect(src).not.toMatch(/\.json\(\)/);
    expect(src).not.toMatch(/\bfetch\(/);
  });
});
