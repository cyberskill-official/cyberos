// The temporary directories of the installer tests (installer-test-leftovers): tmp() of _world.ts gives a directory that exists for the
// whole test file and is gone after its last test. Before, each run left its directories on the machine.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, expect, it } from "vitest";

const seen: string[] = [];
// Vitest runs the afterAll hooks of a file in the reverse order of their registration. This check is registered before the
// import below registers the removal (support/test_dir.ts), so it runs after the removal.
afterAll(() => { expect(seen).toHaveLength(2); expect(seen.filter((d) => existsSync(d))).toEqual([]); });
const { scanReports, tmp } = await import("./_world");

it("a directory of tmp() stays after the test that made it", () => {
  const d = tmp(); seen.push(d, tmp());
  mkdirSync(join(d, "backup", "objects"), { recursive: true }); writeFileSync(join(d, "backup", "objects", "a"), "a");
  writeFileSync(join(d, "install-report.json"), "{}\n");
});
it("scanReports reads its report before the removal", () => {
  expect(seen.map((d) => existsSync(d))).toEqual([true, true]);
  expect(scanReports()).toMatchObject({ reports: 1, findings: [] });
});
