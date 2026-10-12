// REC-AUDIT-004 F-061: the discovery screens parsed JSON unguarded, swallowed failures and removed a context selection from the
// list whatever the server answered (REQ-J02-03 and AC-05: the shown selected context must be what is sent; REQ-J02-04).
// Every call now goes through the guarded api() helper, failures are shown, and a removal changes the list only when the server
// removed the selection.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { applyRemoval } from "@/ui/outcomes";

const dir = join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "discovery", "[conversationId]");

describe("discovery client calls are guarded and removals are not optimistic (audit4-F061)", () => {
  it("no client component of the discovery screens parses a response body itself (the guarded api() helper does)", () => {
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".tsx"))) {
      const src = readFileSync(join(dir, f), "utf8");
      if (!src.startsWith('"use client"')) continue;
      expect(src, `${f} parses JSON unguarded`).not.toMatch(/\.json\(\)/);
      expect(src, `${f} calls fetch directly`).not.toMatch(/\bfetch\(/);
    }
  });
  it("a refused removal keeps the selection listed with a message; an accepted one removes it", () => {
    const sel = [{ id: "a", refType: "draft", refId: "d1", sha: "x" }, { id: "b", refType: "draft", refId: "d2", sha: "y" }];
    expect(applyRemoval(sel, "a", { ok: false, status: 403, data: { error: "FORBIDDEN" } })).toEqual({ selections: sel, message: "Not removed (403): FORBIDDEN; it is still part of the context" });
    expect(applyRemoval(sel, "a", null)).toEqual({ selections: sel, message: "Not removed: network error; it is still part of the context" });
    expect(applyRemoval(sel, "a", { ok: true, status: 200, data: { status: "removed" } })).toEqual({ selections: [sel[1]], message: "" });
  });
});
