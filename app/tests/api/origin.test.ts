// REC-AUDIT-004 F-041: the Secure decision for session cookies (AC-37) read X-Forwarded-Host and X-Forwarded-Proto from any client,
// so on a deployment without a header-stripping proxy a request claiming "localhost" received cookies without Secure. The origin
// now comes from the configured APP_ORIGIN, else from forwarded headers only behind a trusted proxy (Vercel, or
// TRUST_PROXY_HEADERS=1), else from the Host header.
import { describe, it, expect } from "vitest";
import { requestOriginFrom, sessionCookieOptions } from "@/db/server";

const h = (o: Record<string, string>) => new Headers(o);

describe("the Secure cookie decision does not trust client-supplied forwarded headers (audit4-F041)", () => {
  it("without a trusted proxy, X-Forwarded-Host: localhost on a deployed host still gets Secure cookies", () => {
    const origin = requestOriginFrom(h({ host: "cyberos.cyberskill.world", "x-forwarded-host": "localhost", "x-forwarded-proto": "http" }), {});
    expect(origin).toBe("https://cyberos.cyberskill.world");
    expect(sessionCookieOptions(origin).secure).toBe(true);
  });
  it("a configured APP_ORIGIN wins over every header", () => {
    expect(requestOriginFrom(h({ host: "localhost:3000", "x-forwarded-host": "localhost" }), { APP_ORIGIN: "https://cyberos.cyberskill.world" })).toBe("https://cyberos.cyberskill.world");
  });
  it("behind a trusted proxy (Vercel or TRUST_PROXY_HEADERS=1) the forwarded headers are used", () => {
    const fwd = h({ host: "internal:3000", "x-forwarded-host": "cyberos.cyberskill.world", "x-forwarded-proto": "https" });
    expect(requestOriginFrom(fwd, { VERCEL: "1" })).toBe("https://cyberos.cyberskill.world");
    expect(requestOriginFrom(fwd, { TRUST_PROXY_HEADERS: "1" })).toBe("https://cyberos.cyberskill.world");
  });
  it("local development stays http on localhost", () => {
    expect(requestOriginFrom(h({ host: "localhost:3000" }), {})).toBe("http://localhost:3000");
  });
});
