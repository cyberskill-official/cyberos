// sm-mediums-a review: the busy rule of the action hook was tested only against its source text. These tests run the rule.
import { describe, it, expect } from "vitest";
import { busyOf, guarded } from "@/ui/announce";

describe("an action area is busy until its request settles", () => {
  it("pending is on while the call runs and off after it, also after a refusal or a throw", async () => {
    const seen: boolean[] = [];
    let release!: (v: string) => void;
    const call = guarded((on) => seen.push(on), () => new Promise<string>((r) => { release = r; }));
    expect(seen).toEqual([true]);   // on before the answer comes
    release("ok");
    await expect(call).resolves.toBe("ok");
    expect(seen).toEqual([true, false]);
    const failed: boolean[] = [];
    await expect(guarded((on) => failed.push(on), async () => { throw new Error("no answer"); })).rejects.toThrow("no answer");
    expect(failed).toEqual([true, false]);
  });
  it("busy while pending, while the page refreshes, or while a success leaves the screen; else not", () => {
    for (const pending of [false, true]) for (const refreshing of [false, true]) for (const leaving of [false, true])
      expect(busyOf({ pending, refreshing, leaving })).toBe(pending || refreshing || leaving);
    expect(busyOf({ pending: false, refreshing: false, leaving: false })).toBe(false);
  });
});
