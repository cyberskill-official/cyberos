// j02-draft-selector (PRG-271): after "Create draft" the page refreshed with the new draft listed, but the selection was
// fixed at the first render (an empty list gives ""), so "Start discovery" stayed disabled until a reload.
import { describe, it, expect } from "vitest";
import { selectedDraft } from "@/ui/outcomes";

describe("the draft Start discovery uses (j02-draft-selector)", () => {
  it("a draft created after an empty first render is selected once the list refreshes", () => {
    expect(selectedDraft("", [])).toBe("");
    expect(selectedDraft("", [{ id: "d1" }])).toBe("d1");
  });
  it("the member's pick is kept while it is listed, and replaced when it is gone", () => {
    expect(selectedDraft("d2", [{ id: "d1" }, { id: "d2" }])).toBe("d2");
    expect(selectedDraft("d9", [{ id: "d1" }, { id: "d2" }])).toBe("d1");
    expect(selectedDraft("d9", [])).toBe("");
  });
});
