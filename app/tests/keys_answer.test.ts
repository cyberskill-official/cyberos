// sm2 C-7 (DEC-248 clause 4; REQ-KEY-07): a key action's answer names a declared state in a code. Each declared refusal gets its
// own status and sentence; a core code gets the core answer; a reason that is not declared answers 500 INTERNAL, is logged by its
// code, and never gets a 403 with no message.
import { describe, it, expect, vi, afterEach } from "vitest";
import { KEY_REFUSALS, KEY_REFUSAL_STATUS, REFUSAL_TEXT, keyAnswer } from "@/domain/keys";

const read = async (r: Response) => ({ status: r.status, body: await r.json(), cache: r.headers.get("cache-control") });
afterEach(() => vi.restoreAllMocks());

describe("keyAnswer (sm2 C-7)", () => {
  it.each(KEY_REFUSALS)("the declared refusal %s answers its status and its sentence", async (reason) => {
    const a = await read(keyAnswer({ status: "refused", reason }));
    expect(a).toEqual({ status: KEY_REFUSAL_STATUS[reason], body: { status: "refused", reason, message: REFUSAL_TEXT[reason] }, cache: "no-store" });
  });
  it("a core code answers 403 with the core answer", async () => {
    const a = await read(keyAnswer({ status: "refused", reason: "core:not_admitted" }));
    expect(a.status).toBe(403);
    expect(a.body.reason).toBe("core:not_admitted");
    expect(typeof a.body.message).toBe("string");
  });
  it.each([["an unknown code", "no_such_reason"], ["no reason", undefined], ["a number", 7], ["a code of another module", "team:not_owner"]])(
    "%s answers 500 INTERNAL, is logged, and has no message of a key state", async (_what, reason) => {
      const log = vi.spyOn(console, "error").mockImplementation(() => {});
      const a = await read(keyAnswer({ status: "refused", reason }));
      expect(a).toEqual({ status: 500, body: { error: "INTERNAL" }, cache: "no-store" });
      expect(log).toHaveBeenCalledTimes(1);
      expect(String(log.mock.calls[0][0])).toContain("undeclared refusal reason");
    });
  it("a state answers 200 with the state, unchanged", async () => {
    const r = { status: "saved", state: "saved", saved_at: "2026-01-01T00:00:00Z" };
    expect(await read(keyAnswer(r))).toEqual({ status: 200, body: r, cache: "no-store" });
  });
});
