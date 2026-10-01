import type { NextConfig } from "next";
// NEXT_DIST_DIR lets a verification build write to a fresh directory on hosts where .next cannot be cleared.
const nextConfig: NextConfig = { reactStrictMode: true, distDir: process.env.NEXT_DIST_DIR ?? ".next" };
export default nextConfig;
