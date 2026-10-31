import type { NextConfig } from "next";
import { staticAssetHeaderRules } from "./src/security/headers";
// NEXT_DIST_DIR lets a verification build write to a fresh directory on hosts where .next cannot be cleared.
// Security headers (T-SEC01-02, AC-38): the middleware sets them on every page, API, error and redirect response; these
// rules cover the static assets it does not run on. The policy text lives in src/security/headers.ts only.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
  poweredByHeader: false,
  // forbidden() answers 403 for a page the signed-in person's role does not allow (denial-page-status, 1A; src/ui/Shell.tsx Gate)
  experimental: { authInterrupts: true },
  headers: async () => staticAssetHeaderRules(),
};
export default nextConfig;
