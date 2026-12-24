// installer-test-leftovers: no test file leaves a temporary directory on the machine. A file gets its directories from testDir
// (support/test_dir.ts), which removes them, or it removes each one itself. This reads the sources only, never the temporary folder.
// shortcut: it compares the number of calls in a file, not each directory; upgrade when a file with an rmSync of another path leaves one
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const read = (f: string) => readFileSync(join(__dirname, f), "utf8");
const calls = (s: string, name: RegExp) => (s.match(name) ?? []).length;
const leaves = (source: string) => calls(source, /\bmkdtemp\w*\(/g) > calls(source, /\brmSync\(/g);
/** Files that still leave directories. Each one moves to testDir with the next change of it; do not add a file.
 *  The check fails on a name whose file leaves nothing any more, because a name here hides each later leak of its file. */
const LATER = ["cli/cyberos_login.test.ts", "db/module_record_guard.test.ts", "installer/restore_keys.test.ts", "slice_proof_harness.test.ts"];

it("each test file removes the temporary directories that it makes", () => {
  const files = readdirSync(__dirname, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && f !== "test_dir_use.test.ts");
  expect(files.length).toBeGreaterThan(300);
  expect(files.filter((f) => leaves(read(f)) && !LATER.includes(f))).toEqual([]);
  expect(LATER.filter((f) => !leaves(read(f))), "remove these names from LATER").toEqual([]);
});
