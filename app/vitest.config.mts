import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
import { availableParallelism } from "node:os";
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  // tsconfig keeps jsx "preserve" for Next.js; page-render tests (T-EVID01-03) need the transform to compile JSX itself.
  oxc: { jsx: { runtime: "automatic" } },
  // Remote mode (STAGING_DATABASE_URL): every file truncates the one shared staging database when it opens, so files run one
  // at a time there; in-process PGlite runs stay parallel (PRG-291, remote-serial).
  test: { include: ["tests/**/*.test.ts"], testTimeout: 60000, hookTimeout: 60000,
          // what next.config's experimental.authInterrupts sets in the app, so forbidden() works in page-render tests
          // installation configuration (T-DIST01-01) has no defaults: tests run as a fictitious organization on a reserved
          // domain; APP_ORIGIN stays unset so the cookie tests derive the origin from each request
          env: { __NEXT_EXPERIMENTAL_AUTH_INTERRUPTS: "true", GOOGLE_WORKSPACE_DOMAIN: "example.org", ORGANIZATION_NAME: "Example Organization" },
          fileParallelism: !process.env.STAGING_DATABASE_URL,
          // Vitest's default (cores - 1) is one worker on CI's two-core runner, so PGlite files ran one at a time there
          maxWorkers: Math.max(2, availableParallelism() - 1),
          // every file is a new process that compiles PGlite's WebAssembly again; V8's background re-compilation of it
          // to optimized code took about 40% of the suite's CPU, which a two-core runner has no spare core for
          execArgv: ["--liftoff-only"] },
});
