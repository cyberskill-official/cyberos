// restore-auth-storage (ADR-004 restore path; AC-DIST-04): the backup's stored files are checked against their recorded length
// and SHA-256 before they are kept; accounts that already exist are left alone; a repeated upload never overwrites; a file whose
// bytes do not match is counted missing, not uploaded. The end-to-end restore is in upgrade.test.ts.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FilesError, recreateAccounts, restoreFiles, saveFiles } from "../../installer/accounts-files.mjs";
import { tmp, values, world } from "./_world";

const bytes = Buffer.from("stored file\n");
const file = { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length, mime: "text/plain", path: "evidence/p1/x" };

describe("stored files and sign-in accounts", () => {
  it("saves a stored file checked, and refuses one whose bytes differ from the record", async () => {
    const w = world(); w.state.files.set(file.path, bytes);
    const dir = join(tmp(), "objects");
    expect(await saveFiles({ values: values(), fetch: w.io.fetch!, files: [file], dir })).toBe(1);
    expect(readFileSync(join(dir, file.sha256))).toEqual(bytes);
    w.state.files.set(file.path, Buffer.from("other bytes!"));
    await expect(saveFiles({ values: values(), fetch: w.io.fetch!, files: [file], dir: join(tmp(), "objects") })).rejects.toThrow(FilesError);
  });
  it("uploads once, counts a repeat as present, and counts a non-matching file as missing", async () => {
    const w = world(); const dir = tmp();
    writeFileSync(join(dir, file.sha256), bytes);
    expect(await restoreFiles({ values: values(), fetch: w.io.fetch!, files: [file], dir })).toEqual({ uploaded: 1, present: 0, missing: 0, failed: 0 });
    expect(await restoreFiles({ values: values(), fetch: w.io.fetch!, files: [file], dir })).toEqual({ uploaded: 0, present: 1, missing: 0, failed: 0 });
    writeFileSync(join(dir, file.sha256), Buffer.from("tampered!!!!"));
    expect(await restoreFiles({ values: values(), fetch: world().io.fetch!, files: [file], dir })).toEqual({ uploaded: 0, present: 0, missing: 1, failed: 0 });
  });
  it("re-creates accounts with their ids and leaves existing ones", async () => {
    const w = world(); w.state.accounts.set("id-1", "a@example.org");
    expect(await recreateAccounts({ values: values(), fetch: w.io.fetch!, people: [{ id: "id-1", email: "a@example.org" }, { id: "id-2", email: "b@example.org" }] }))
      .toEqual({ created: 1, existing: 1, failed: 0 });
    expect(w.state.accounts.get("id-2")).toBe("b@example.org");
  });
});
