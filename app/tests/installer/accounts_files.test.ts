// restore-auth-storage (ADR-004 restore path; AC-DIST-04): a stored file is kept only when its length and SHA-256 match the record
// (one that does not is listed, not fatal); existing accounts are left alone and a refusal gives its status and code; a repeated
// upload never overwrites; a file whose bytes do not match is counted missing. The end-to-end restore is in upgrade.test.ts.
import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { recreateAccounts, restoredPeople, restoreFiles, saveFiles } from "../../installer/accounts-files.mjs";
import { AUTH_STAND_IN, openLocal, openLocalAt, seed, U } from "../db";
import { tmp, values, world, FIXTURE_DOMAIN } from "./_world";

const noDatabase = async () => { throw new Error("no account was made: no database call"); };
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
    const a = await recreateAccounts({ values: values(), fetch: refuse, withClient: noDatabase, people: [{ id: "id-1", email: `a@${FIXTURE_DOMAIN}` }] });
    expect(a).toEqual({ created: 0, existing: 0, failed: 1, reasons: ["422 email_exists"], kept: 0 });
  });
  it("a transfer or account call that throws is counted with a reason, never an unexpected stop", async () => {
    const boom = (async () => { throw new Error("stalled"); }) as typeof fetch;
    const dir = tmp(); writeFileSync(join(dir, file.sha256), bytes);
    expect(await saveFiles({ values: values(), fetch: boom, files: [file, file], dir: join(tmp(), "objects") })).toEqual({ saved: 0, unreadable: [file.sha256] });
    expect(await restoreFiles({ values: values(), fetch: boom, files: [file], dirs: [dir] })).toEqual({ uploaded: 0, present: 0, missing: 0, failed: 1 });
    expect(await recreateAccounts({ values: values(), fetch: boom, withClient: noDatabase, people: [{ id: "id-1", email: `a@${FIXTURE_DOMAIN}` }] })).toEqual({ created: 0, existing: 0, failed: 1, reasons: ["not reachable"], kept: 0 });
  });
  /** A project with a database that holds one account made before the restore: a person of it has a password and an email identity. */
  async function project() {
    const db = await openLocalAt("0000"), w = world(); w.state.authDb = db; await db.exec(AUTH_STAND_IN);
    const [old, made] = [randomUUID(), randomUUID()];
    await w.io.fetch!("https://x.test/auth/v1/admin/users", { method: "POST", body: JSON.stringify({ id: old, email: `a@${FIXTURE_DOMAIN}` }) });
    const run = (query: (sql: string, params?: unknown[]) => Promise<unknown> = (s, p) => db.query(s, p)) => recreateAccounts({ values: values(), fetch: w.io.fetch!, withClient: (fn) => fn({ query } as never),
      people: [{ id: old, email: `a@${FIXTURE_DOMAIN}` }, { id: made, email: `b@${FIXTURE_DOMAIN}` }] });
    const rows = async (id: string) => (await db.query(`select coalesce(encrypted_password, '') <> '' as password, (select count(*)::int from auth.identities i where i.user_id = u.id) as identities from auth.users u where id = $1`, [id])).rows;
    return { db, w, old, made, run, rows };
  }
  it("re-creates accounts with their ids and no password or email identity, and leaves existing ones", async () => {
    const p = await project();
    expect(await p.run()).toEqual({ created: 1, existing: 1, failed: 0, reasons: [], kept: 1 });
    expect(p.w.state.accounts.get(p.made)).toBe(`b@${FIXTURE_DOMAIN}`);
    expect(await p.rows(p.made)).toEqual([{ password: false, identities: 0 }]);
    expect(await p.rows(p.old)).toEqual([{ password: true, identities: 1 }]);   // somebody's password stays, and the owner check refuses it
  });
  it("stops when a made account keeps its password or its email identity, as when a policy hides the rows", async () => {
    const p = await project();
    await expect(p.run(async (sql) => (/^with p/.test(sql) ? { rows: [] } : { rows: [{ n: 0 }] }))).rejects.toThrow(/still has a password or an email identity/);
  });
  it("an account whose answer was lost counts as failed, not as one that was there before", async () => {
    const p = await project();
    await p.db.query(`update auth.users set encrypted_password = '' where id = $1`, [p.old]); await p.db.query(`delete from auth.identities where user_id = $1`, [p.old]);
    const send = p.w.io.fetch!;
    p.w.io.fetch = (async (u: string | URL, init?: RequestInit) => { const r = await send(u, init); if (init?.method === "POST") throw new Error("the answer was lost"); return r; }) as typeof fetch;
    expect(await p.run()).toEqual({ created: 0, existing: 1, failed: 1, reasons: ["not reachable"], kept: 0 });
    expect(await p.rows(p.made)).toEqual([{ password: true, identities: 1 }]);   // the server made it; the step failed, so nothing is deployed
  });
  it("makes no account for a service identity, and reads the people of a release that has no kind of a person", async () => {
    const db = await openLocal(); await seed(db);
    const service = randomUUID(); await db.query(`insert into users (id, email, display_name, kind) values ($1::uuid, $1::text || '@service.invalid', 'A job', 'service')`, [service]);
    const ids = (await restoredPeople(db)).map((p) => p.id);
    expect(ids).toContain(U.stephen); expect(ids).not.toContain(service);
    const old = await openLocalAt("0093"); await seed(old);   // users.kind came with 0147
    expect((await restoredPeople(old)).map((p) => p.id)).toContain(U.stephen);
  });
});
