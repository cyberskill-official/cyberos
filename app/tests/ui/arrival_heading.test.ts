// T-AGT01-04 (REQ-UI-01, DEC-146; review of 6bef89b0d, L-4): "Not found" and "Not allowed" can replace a page that is read again. The control
// that had the focus is gone, so the heading of the new page takes it. The suite has no DOM: the effect is caught and run by hand.
import { describe, it, expect, vi } from "vitest";
import type { ReactElement, ReactNode } from "react";

const h = { effects: [] as Array<() => void>, ref: { current: null as unknown } };
vi.mock("react", async (orig) => ({ ...(await orig<typeof import("react")>()), useRef: () => h.ref, useEffect: (f: () => void) => { h.effects.push(f); } }));
vi.mock("@/ui/load", () => ({ frameData: async () => ({ account: "ann@example.test" }) }));
vi.mock("@/ui/Shell", () => ({ Frame: () => null, SignInScreen: () => null }));
const { ArrivalHeading } = await import("@/ui/ArrivalHeading");
const { default: NotFound } = await import("@/app/not-found");
const { default: Forbidden } = await import("@/app/forbidden");
type El = ReactElement<{ children?: ReactNode; tabIndex?: number }>;
const all = (n: ReactNode): El[] => Array.isArray(n) ? n.flatMap(all) : n && typeof n === "object" && "props" in n ? [n as El, ...all((n as El).props.children)] : [];

describe("the heading of a page that replaces another one takes the focus", () => {
  for (const [page, words] of [[NotFound, "Not found"], [Forbidden, "Not allowed"]] as const) it(words, async () => {
    const heading = all(await page()).find((e) => e.type === ArrivalHeading); expect(heading?.props.children).toBe(words);
    h.effects = []; const h1 = ArrivalHeading({ children: words }) as El; expect([h1.type, h1.props.tabIndex, h1.props.children]).toEqual(["h1", -1, words]);
    const focus = vi.fn(); h.ref.current = { focus }; for (const f of h.effects) f(); expect(focus).toHaveBeenCalledTimes(1);
  });
});
