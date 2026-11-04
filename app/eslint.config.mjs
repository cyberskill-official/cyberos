// ESLint for app/ (T-QUAL01-01; REC-AUDIT-002 F-12). Run by `npm run lint` with --max-warnings=0, so a warning
// fails like an error, inside the required `gate` check and in sdd/tools/precheck.sh.
//
// Rule sets: @eslint/js recommended, typescript-eslint recommended, React hooks (rules-of-hooks, exhaustive-deps).
// The Next.js plugin (@next/eslint-plugin-next, used by eslint-config-next) is NOT included: every published version
// depends on fast-glob 3.3.1 → micromatch → braces, which carries a high advisory (GHSA-vfj7-8cjw-p6xm) with no
// fixed release, and the gate's dependency audit fails on high (C-38). Add it when that chain is fixed.
//
// Exceptions are listed here with their reason — never a blanket disable in the source (each inline disable names
// its rule and reason; `reportUnusedDisableDirectives` fails a stale one).
import js from "@eslint/js";
import tseslint from "typescript-eslint";
import reactHooks from "eslint-plugin-react-hooks";

export default tseslint.config(
  { ignores: ["node_modules/**", ".next*/**", "next-env.d.ts", "tests/reports/**", "test-results/**", "playwright-report/**", "generation/slice-proof/.candidate-*/**"] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ["**/*.{ts,tsx,mts,mjs}"],
    plugins: { "react-hooks": reactHooks },
    linterOptions: { reportUnusedDisableDirectives: "error" },
    languageOptions: { globals: { process: "readonly", console: "readonly", URL: "readonly", Buffer: "readonly", __dirname: "readonly" } },
    rules: {
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_", caughtErrors: "none" }],
    },
  },
  {
    // React hooks rules on the React code only: Playwright fixtures (e2e/) also call a function named `use`
    files: ["src/**/*.{ts,tsx}"],
    rules: { "react-hooks/rules-of-hooks": "error", "react-hooks/exhaustive-deps": "warn" },
  },
  {
    // BASELINE (listed exception, not a blanket disable): `no-explicit-any` in the test files that existed when lint
    // arrived (2026-10-04; 135 occurrences once integrated after SDD-SEC-01 and SDD-EVID-01 — 131 on the QUAL-01
    // branch alone; count per file below). They cast rows read back from PGlite or route JSON to `any`; typing them
    // changes no assertion. Any other file — every new test file and all of src/ — gets the rule. Remove a file
    // from this list when it is cleaned; never add one.
    files: [
      "tests/adapter_migrations.test.ts",    // 7
      "tests/adapter_toggles.test.ts",       // 10
      "tests/api/_harness.ts",               // 1
      "tests/api/assessments.test.ts",       // 3
      "tests/api/capabilities.test.ts",      // 3
      "tests/api/coverage.test.ts",          // 1
      "tests/api/gate2.test.ts",             // 2
      "tests/api/gate2_overrides.test.ts",   // 2
      "tests/api/handoffs.test.ts",          // 2
      "tests/api/projections.test.ts",       // 3
      "tests/assessments.test.ts",           // 9
      "tests/capabilities.test.ts",          // 8
      "tests/connector.test.ts",             // 1
      "tests/context_allowance.test.ts",     // 3
      "tests/db.ts",                         // 4
      "tests/deliveries.test.ts",            // 4
      "tests/discovery.test.ts",             // 2
      "tests/drafts.test.ts",                // 1
      "tests/exports.test.ts",               // 8
      "tests/gate1.test.ts",                 // 1
      "tests/gate2.test.ts",                 // 10
      "tests/gate2_overrides.test.ts",       // 5
      "tests/gate_overrides.test.ts",        // 6
      "tests/god.test.ts",                   // 4
      "tests/handoffs.test.ts",              // 7
      "tests/membership.test.ts",            // 1
      "tests/projections.test.ts",           // 8
      "tests/readpaths.test.ts",             // 1
      "tests/resume.test.ts",                // 11
      "tests/source.test.ts",                // 6
      "tests/views.test.ts",                 // 1
    ],
    rules: { "@typescript-eslint/no-explicit-any": "off" },
  },
);
