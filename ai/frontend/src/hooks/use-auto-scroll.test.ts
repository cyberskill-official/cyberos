import { describe, expect, it } from "vitest";

import { isNearBottom } from "@/hooks/use-auto-scroll";

describe("isNearBottom", () => {
  it("is true at the bottom and within the margin, false once the user reads above it", () => {
    expect(isNearBottom({ scrollTop: 600, scrollHeight: 1000, clientHeight: 400 })).toBe(true);
    expect(isNearBottom({ scrollTop: 560, scrollHeight: 1000, clientHeight: 400 })).toBe(true);
    expect(isNearBottom({ scrollTop: 500, scrollHeight: 1000, clientHeight: 400 })).toBe(false);
  });
});
