// The one source of temporary directories for the test files (installer-test-leftovers). Before, each run left its directories on the
// machine: thousands in a few days.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll } from "vitest";

const made: string[] = [];
/** A new directory in the temporary folder, for the whole test file. `prefix` starts its name. */
export function testDir(prefix: string): string { const d = mkdtempSync(join(tmpdir(), prefix)); made.push(d); return d; }
/** Each test file removes the directories it made, also when a test failed. Vitest runs the afterAll hooks in the reverse order of
 *  their registration, so this hook runs after those of the test file, which imports this file first. It tries again when a process
 *  of a test still writes into a directory. A worker that is killed leaves its directories. */
afterAll(() => { for (const d of made.splice(0)) rmSync(d, { recursive: true, force: true, maxRetries: 5 }); });
