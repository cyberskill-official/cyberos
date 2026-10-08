import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // the repository's agent instructions live in its root AGENTS.md; next dev must not write its own
  agentRules: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
