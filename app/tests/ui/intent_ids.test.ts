// REC-AUDIT-005 db-delivery-2#5, review round 1: the action hook kept one intent per area, so this sequence recorded twice: action A
// gets no answer but was committed; B in the same area succeeds and resets the intent; the retry of A goes out with a new request
// id. The hook now keeps one id per intent (intentIds): an id goes only when that intent succeeds (or the area unmounts).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { intentIds } from "@/ui/outcomes";

const ids = () => { let n = 0; return intentIds(() => `id-${++n}`); };

describe("one request id per intent in an action area", () => {
  it("the same intent keeps its id; a different intent gets its own", () => {
    const i = ids();
    expect(i.id("A")).toBe("id-1");
    expect(i.id("A")).toBe("id-1");
    expect(i.id("B")).toBe("id-2");
    expect(i.id("A")).toBe("id-1");
  });
  it("the success of B does not drop A's id: the retry of an unanswered A is replayed", () => {
    const i = ids();
    const a = i.id("A");             // no answer, but committed
    i.id("B"); i.answered("B", true);
    expect(i.id("A")).toBe(a);
  });
  it("the success of A drops A's id: A again is a new request", () => {
    const i = ids();
    const a = i.id("A");
    i.answered("A", true);
    expect(i.id("A")).not.toBe(a);
  });
  it("a refusal keeps the id", () => {
    const i = ids();
    const a = i.id("A");
    i.answered("A", false);
    expect(i.id("A")).toBe(a);
  });
  it("the action hook sends each call with its intent's id and drops it only on that call's success", () => {
    const src = readFileSync(join(__dirname, "..", "..", "src", "ui", "announce.tsx"), "utf8");
    expect(src).toMatch(/const \[send\] = useState\(\(\) => intentSender\(intentIds\(rid\), api\)\);/);   // useIntentSend (T-STATE02-02)
    expect(src).not.toMatch(/intentRequest/);
  });
});
