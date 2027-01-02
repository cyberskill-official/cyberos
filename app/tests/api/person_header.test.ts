// The header in which a page names the person whom it shows (src/domain/channels.ts PERSON_HEADER; src/app/api/_lib.ts personGuard): the server refuses a
// write when the request is of another person.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { boot, serverMock, state } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { GET, POST } from "@/app/api/v1/projects/route";
import { POST as codePost } from "@/app/api/v1/devices/pairing-codes/route";
import { DELETE as deviceDelete } from "@/app/api/v1/devices/[deviceId]/route";
import { PERSON_HEADER } from "@/domain/channels";

const count = async () => (await state.db!.query<{ n: number }>("select count(*)::int as n from projects")).rows[0].n;
const write = (person?: string) => POST(new Request("http://test.local/api/v1/projects", { method: "POST", headers: { "content-type": "application/json", ...(person === undefined ? {} : { [PERSON_HEADER]: person }) }, body: JSON.stringify({ name: `Synthetic ${randomUUID()}`, approverId: U.stephen, requestId: randomUUID() }) }));
beforeAll(async () => { await boot(); }, 400_000);
afterAll(async () => { await state.db?.close?.(); });

describe("a write names the person whom its page shows", () => {
  it("another person is refused with 403 and nothing is written; the same person, in upper case or in lower case, and a write with no name go on", async () => {
    state.actor = U.stephen; const before = await count();
    const r = await write(randomUUID()); expect([r.status, (await r.json()).reason]).toEqual([403, "channel:person_changed"]); expect((await write("no id")).status).toBe(422); expect(await count()).toBe(before);
    for (const p of [U.stephen, U.stephen.toUpperCase(), undefined]) expect((await write(p)).status).toBeLessThan(300); expect(await count()).toBe(before + 3);
  });
  it("a pairing code is made, and a device is revoked with DELETE, only for the person whom the page shows", async () => {
    state.actor = U.stephen; const q = async <T,>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows; const codes = async () => (await q<{ n: number }>("select count(*)::int as n from pairing_codes"))[0].n; const before = await codes();
    const code = (person: string) => codePost(new Request("http://test.local/api/v1/devices/pairing-codes", { method: "POST", headers: { "content-type": "application/json", [PERSON_HEADER]: person }, body: JSON.stringify({ requestId: randomUUID() }) }));
    const r = await code(U.demo); expect([r.status, (await r.json()).reason]).toEqual([403, "channel:person_changed"]); expect(await codes()).toBe(before); expect((await code(U.stephen)).status).toBeLessThan(300); expect(await codes()).toBe(before + 1);
    const id = (await q<{ id: string }>("insert into devices (user_id, name, token_hash) values ($1, 'synthetic', repeat('a', 64)) returning id", [U.stephen]))[0].id; const open = async () => (await q<{ o: boolean }>("select revoked_at is null as o from devices where id = $1", [id]))[0].o;
    const revoke = (person: string) => deviceDelete(new Request(`http://test.local/api/v1/devices/${id}?requestId=${randomUUID()}`, { method: "DELETE", headers: { [PERSON_HEADER]: person } }), { params: Promise.resolve({ deviceId: id }) });
    expect((await revoke(U.demo)).status).toBe(403); expect(await open()).toBe(true); expect((await revoke(U.stephen)).status).toBeLessThan(300); expect(await open()).toBe(false);
  });
  it("it gives no right: with no sign-in the answer is 401, and a read is not checked", async () => {
    state.actor = null; expect((await write(U.stephen)).status).toBe(401); state.actor = U.stephen;
    expect((await GET(new Request("http://test.local/api/v1/projects", { headers: { [PERSON_HEADER]: randomUUID() } }))).status).toBe(200);
  });
});
