import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // tsconfig keeps jsx "preserve" for Next.js; page-render tests (T-EVID01-03) need the transform to compile JSX itself.
  oxc: { jsx: { runtime: "automatic" } },
  test: { include: ["tests/**/*.test.ts"], testTimeout: 60000, hookTimeout: 60000 },
});
