// REC-AUDIT-004 F-061: the discovery screens parsed JSON unguarded, swallowed failures and removed a context selection from the
// list whatever the server answered (REQ-J02-03 and AC-05: the shown selected context must be what is sent; REQ-J02-04).
// Every call now goes through the guarded api() helper, failures are shown, and a removal changes the list only when the server
// removed the selection.
import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { api } from "@/ui/api";
import { applyRemoval } from "@/ui/outcomes";
import { refusal } from "@/ui/refusal";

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
    const still = " It is still part of the context.";   // worded by the refusal module (AC-55)
    const forbidden = { ok: false, status: 403, data: { error: "FORBIDDEN" } };
    expect(applyRemoval(sel, "a", forbidden)).toEqual({ selections: sel, message: refusal(forbidden, "Not removed: ", still) });
    expect(applyRemoval(sel, "a", null)).toEqual({ selections: sel, message: refusal(null, "Not removed: ", still) });
    expect(applyRemoval(sel, "a", { ok: true, status: 200, data: { status: "removed" } })).toEqual({ selections: [sel[1]], message: "" });
  });
  it("api() resolves to a not-ok result when the request gets no answer, so every caller's not-ok branch runs; a body that cannot be serialized still throws (REC-AUDIT-005 H12)", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (async () => { throw new TypeError("fetch failed"); }) as typeof fetch;
    try {
      expect(await api("/api/v1/anything", { a: 1 })).toEqual({ ok: false, status: 0, data: null });
      const loop: Record<string, unknown> = {}; loop.self = loop;
      await expect(api("/api/v1/anything", loop)).rejects.toThrow(TypeError);
    } finally { globalThis.fetch = real; }
  });
});
