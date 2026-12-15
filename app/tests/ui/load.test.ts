// T-STATE02-03 deciding evidence, plan §6 row 104 (spec REQ-UI-03 (8), REQ-DAY-02, AC-104; revision v0.26.8, R15): two reads of the
// page loader open on a failure, by design: whether the person chose a workstation and whether AI is on read as yes, so the step
// stays up front and not behind "More". A failed read of a module's state reads as off, so the screen offers nothing of it.
import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { leadingErrTag } from "@/domain/errors";
import { MODULES, offeredIn, shownState, switchableIds } from "@/domain/modules";

// a database whose every read fails: each table read and each function call answers an error
const failed = { data: null, error: { message: "connection refused" } };
const chain: Record<string, unknown> = {};
for (const k of ["select", "eq", "is", "in", "limit"]) chain[k] = () => chain;
chain.maybeSingle = async () => failed;
chain.then = (ok: (v: unknown) => unknown) => Promise.resolve(failed).then(ok);
const db = { from: () => chain, rpc: async () => failed };
vi.mock("@/db/server", () => ({ transitionClient: () => db, currentUserId: async () => "00000000-0000-4000-8000-000000000001" }));
const { aiOn, loadView, moduleStatesNow, workstationSelected } = await import("@/ui/load");

describe("the fail-open reads beside the module state (AC-104)", () => {
  it("a failed read of the workstation choice reads as selected", async () => {
    expect(await workstationSelected("00000000-0000-4000-8000-000000000001")).toBe(true);
  });
  it("a failed read of the state of AI reads as on", async () => {
    expect(await aiOn("00000000-0000-4000-8000-000000000002")).toBe(true);
  });
  it("a read that throws opens the same way", async () => {
    const from = db.from;
    db.from = () => { throw new Error("socket closed"); };
    try {
      expect(await workstationSelected("00000000-0000-4000-8000-000000000001")).toBe(true);
      expect(await aiOn("00000000-0000-4000-8000-000000000002")).toBe(true);
    } finally { db.from = from; }
  });
  it("a failed read of a module's state reads as off: its parts are not offered", async () => {
    const states = await moduleStatesNow();
    const ids = switchableIds(MODULES);
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) {
      expect(states[id]).toBeNull();
      expect(shownState(states, id)).toBe("off");
      const m = MODULES.find((x) => x.id === id)!;
      for (const screen of m.screens.filter((p) => !p.includes("*") && !p.includes("["))) expect(offeredIn(states, screen), screen).toBe(false);
    }
  });
});

// Open item god02-errors-includes (PRG-2799): the page loader reads the ERR_ tag with leadingErrTag, the one reader of the tag that
// fromPostgres also uses, so a tag that the message echoes does not change the kind of the refusal.
describe("the page loader reads only the tag at the start of the message (god02-errors-includes)", () => {
  const kind = async (message: string) => {
    const rpc = db.rpc;
    db.rpc = async () => ({ data: null, error: { message } });
    try { const r = await loadView("package_view", {}); return "error" in r ? r.error : "data"; } finally { db.rpc = rpc; }
  };
  it("a 422 that echoes ERR_FORBIDDEN or ERR_NOT_FOUND is not a FORBIDDEN or a NOT_FOUND", async () => {
    expect(await kind("ERR_UNPROCESSABLE: the rule code ERR_FORBIDDEN: [module:not_owner] is not declared")).toBe("ERROR");
    expect(await kind("ERR_UNPROCESSABLE: the name ERR_NOT_FOUND is not allowed")).toBe("ERROR");
    expect(await kind("ERR_UNPROCESSABLE: the value invalid input syntax for type uuid stays text")).toBe("ERROR");
    expect(await kind("ERR_NOT_FOUND: the value ERR_FORBIDDEN stays text")).toBe("NOT_FOUND");
  });
  it("a tag at the start, and a malformed id, keep their kinds", async () => {
    expect(await kind("ERR_FORBIDDEN: [sdd:not_approver] only the approver does this")).toBe("FORBIDDEN");
    expect(await kind("ERR_NOT_FOUND")).toBe("NOT_FOUND");
    expect(await kind('invalid input syntax for type uuid: "not-a-uuid"')).toBe("NOT_FOUND");
    expect(await kind("the value ERR_FORBIDDEN")).toBe("ERROR");
    expect(await kind("connection refused")).toBe("ERROR");
  });
  it("the page loader has no reader of its own: no includes() of an ERR_ tag (DEC-248 clause 2)", () => {
    const src = readFileSync(new URL("../../src/ui/load.ts", import.meta.url), "utf8");
    expect(src).not.toMatch(/includes\(\s*["'`]ERR_/);
    expect(src).toContain("leadingErrTag(");
    expect(leadingErrTag("ERR_STALE: x")).toEqual({ tag: "STALE", text: "x" });
  });
});
