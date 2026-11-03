// The slice proof's check runner (npm run slice:check): only run.check.ts, with JSX compiled as the app's tests do.
import { defineConfig } from "vitest/config";
export default defineConfig({
  oxc: { jsx: { runtime: "automatic" } },
  test: { include: ["generation/slice-proof/run.check.ts"], testTimeout: 120000 },
});
