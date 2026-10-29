import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/config", () => ({
  API_URL: "http://localhost:8000",
  DEV_LOGIN: true,
  SUPABASE_URL: "",
  SUPABASE_ANON_KEY: "",
}));

import { getAccessToken, signInDev, signOut } from "@/lib/auth";

const DEV_KEY = "cyberos.devToken";
const LEGACY_KEY = "personalkb.devToken";

describe("auth dev token handling", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads token from legacy key when primary key is missing", async () => {
    const validUntil = Date.now() + 3600_000;
    localStorage.setItem(LEGACY_KEY, JSON.stringify({ token: "legacy-token-123", expiresAt: validUntil }));

    const token = await getAccessToken();
    expect(token).toBe("legacy-token-123");
  });

  it("reads token from primary key when available", async () => {
    const validUntil = Date.now() + 3600_000;
    localStorage.setItem(DEV_KEY, JSON.stringify({ token: "primary-token-456", expiresAt: validUntil }));
    localStorage.setItem(LEGACY_KEY, JSON.stringify({ token: "legacy-token-123", expiresAt: validUntil }));

    const token = await getAccessToken();
    expect(token).toBe("primary-token-456");
  });

  it("returns null when token is expired (within 30s buffer)", async () => {
    const expiredAt = Date.now() + 10_000; // < 30s buffer
    localStorage.setItem(DEV_KEY, JSON.stringify({ token: "expired-token", expiresAt: expiredAt }));

    const token = await getAccessToken();
    expect(token).toBeNull();
  });

  it("signInDev writes token to cyberos.devToken", async () => {
    const mockResponse = { access_token: "new-dev-token", expires_in: 3600 };
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => mockResponse,
      }),
    );

    await signInDev();

    const stored = localStorage.getItem(DEV_KEY);
    expect(stored).toBeTruthy();
    const parsed = JSON.parse(stored!);
    expect(parsed.token).toBe("new-dev-token");
    expect(parsed.expiresAt).toBeGreaterThan(Date.now());
  });

  it("signOut removes both primary and legacy dev keys", async () => {
    localStorage.setItem(DEV_KEY, JSON.stringify({ token: "t1", expiresAt: Date.now() + 1000 }));
    localStorage.setItem(LEGACY_KEY, JSON.stringify({ token: "t2", expiresAt: Date.now() + 1000 }));

    await signOut();

    expect(localStorage.getItem(DEV_KEY)).toBeNull();
    expect(localStorage.getItem(LEGACY_KEY)).toBeNull();
  });
});
