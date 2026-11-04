// Changed units for the generated-scope statement (W4, DEC-202; PR #425 review 5748356193 low 4): parseGeneratedScope
// (tests/ui/run_matching.test.ts) and gate2_accept (0101, tests/gate2.test.ts) refuse exactly MACHINE_UNITS and keep REPO_UNITS.
export const MACHINE_UNITS = ["/Users/someone/repo/TEST/x.md", "~/repo/x.md", "C:\\repo\\x.md", "c:/repo/x.md", "../x.md", "app/../../x.md", "\\\\host\\share\\x",
  "\\Users\\x\\y.md", "file:///Users/x/y.md", "file:/Users/x/y.md", "$HOME/x.md", "%USERPROFILE%\\x.md", "~/components/Button.tsx", "~alice/x.md",
  "File:/x", "~", " /Users/x", " ../x.md", "a/.. ", "${HOME}/x", "$USERPROFILE\\x",
  // whitespace JavaScript's \s and Postgres's \s disagree on (NBSP, BOM, NEL): one explicit class in both
  "\u00a0/Users/x", "\ufeff/Users/x", "\u0085/Users/x", "a/..\u00a0", "\u0085~/x"];
export const REPO_UNITS = ["$lib/x", "$lib/components/Button.svelte", "X: export", "C:x.md", "app/src/ui", "discovery draft slice", "a..b/c.md", "src/~tmp/x"];
