// restore-auth-storage (ADR-004 restore path; AC-DIST-04): a stored file is kept only when its length and SHA-256 match the record
// (one that does not is listed, not fatal); existing accounts are left alone and a refusal gives its status and code; a repeated
// upload never overwrites; a file whose bytes do not match is counted missing. The end-to-end restore is in upgrade.test.ts.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { recreateAccounts, restoreFiles, saveFiles } from "../../installer/accounts-files.mjs";
import { tmp, values, world, FIXTURE_DOMAIN } from "./_world";

const bytes = Buffer.from("stored file\n");
const file = { sha256: createHash("sha256").update(bytes).digest("hex"), size: bytes.length, mime: "text/plain", path: "evidence/p1/x" };

describe("stored files and sign-in accounts", () => {
  it("saves a stored file checked, and lists one whose bytes differ from the record without keeping it", async () => {
    const w = world(); w.state.files.set(file.path, bytes);
    const dir = join(tmp(), "objects");
    expect(await saveFiles({ values: values(), fetch: w.io.fetch!, files: [file], dir })).toEqual({ saved: 1, unreadable: [] });
    expect(readFileSync(join(dir, file.sha256))).toEqual(bytes);
    w.state.files.set(file.path, Buffer.from("other bytes!"));   // listed, not fatal (review M2 of PR #382), and not kept
    const d2 = join(tmp(), "objects");
    expect(await saveFiles({ values: values(), fetch: w.io.fetch!, files: [file], dir: d2 })).toEqual({ saved: 0, unreadable: [file.sha256] });
    expect(existsSync(join(d2, file.sha256))).toBe(false);
  });
  it("uploads once, counts a repeat as present, and counts a non-matching file as missing", async () => {
    const w = world(); const dir = tmp();
    writeFileSync(join(dir, file.sha256), bytes);
    expect(await restoreFiles({ values: values(), fetch: w.io.fetch!, files: [file], dirs: [dir] })).toEqual({ uploaded: 1, present: 0, missing: 0, failed: 0 });
    expect(await restoreFiles({ values: values(), fetch: w.io.fetch!, files: [file], dirs: [dir] })).toEqual({ uploaded: 0, present: 1, missing: 0, failed: 0 });
    writeFileSync(join(dir, file.sha256), Buffer.from("tampered!!!!"));
    expect(await restoreFiles({ values: values(), fetch: world().io.fetch!, files: [file], dirs: [dir] })).toEqual({ uploaded: 0, present: 0, missing: 1, failed: 0 });
  });
  it("counts Storage's 400 naming a duplicate as present, and gives each account refusal's status and code, nothing personal", async () => {
    const dir = tmp(); writeFileSync(join(dir, file.sha256), bytes);
    const dup = (async () => Response.json({ statusCode: "409", error: "Duplicate", message: "The resource already exists" }, { status: 400 })) as typeof fetch;
    expect(await restoreFiles({ values: values(), fetch: dup, files: [file], dirs: [null, dir] })).toEqual({ uploaded: 0, present: 1, missing: 0, failed: 0 });
    const refuse = (async (u: string | URL) => String(u).includes("/admin/users/") ? Response.json({}, { status: 404 })
      : Response.json({ code: 422, error_code: "email_exists", msg: `a@${FIXTURE_DOMAIN} is taken` }, { status: 422 })) as typeof fetch;
    const a = await recreateAccounts({ values: values(), fetch: refuse, people: [{ id: "id-1", email: `a@${FIXTURE_DOMAIN}` }] });
    expect(a).toEqual({ created: 0, existing: 0, failed: 1, reasons: ["422 email_exists"] });
  });
  it("a transfer or account call that throws is counted with a reason, never an unexpected stop", async () => {
    const boom = (async () => { throw new Error("stalled"); }) as typeof fetch;
    const dir = tmp(); writeFileSync(join(dir, file.sha256), bytes);
    expect(await saveFiles({ values: values(), fetch: boom, files: [file, file], dir: join(tmp(), "objects") })).toEqual({ saved: 0, unreadable: [file.sha256] });
    expect(await restoreFiles({ values: values(), fetch: boom, files: [file], dirs: [dir] })).toEqual({ uploaded: 0, present: 0, missing: 0, failed: 1 });
    expect(await recreateAccounts({ values: values(), fetch: boom, people: [{ id: "id-1", email: `a@${FIXTURE_DOMAIN}` }] })).toEqual({ created: 0, existing: 0, failed: 1, reasons: ["not reachable"] });
  });
  it("re-creates accounts with their ids and leaves existing ones", async () => {
    const w = world(); w.state.accounts.set("id-1", `a@${FIXTURE_DOMAIN}`);
    expect(await recreateAccounts({ values: values(), fetch: w.io.fetch!, people: [{ id: "id-1", email: `a@${FIXTURE_DOMAIN}` }, { id: "id-2", email: `b@${FIXTURE_DOMAIN}` }] }))
      .toEqual({ created: 1, existing: 1, failed: 0, reasons: [] });
    expect(w.state.accounts.get("id-2")).toBe(`b@${FIXTURE_DOMAIN}`);
  });
});
