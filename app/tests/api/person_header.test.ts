// The header in which a page names the person whom it shows (src/domain/channels.ts PERSON_HEADER; src/app/api/_lib.ts personGuard). A browser can get
// another sign-in while a page stays open. Then the text of the first person must not go out under the second one.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { boot, serverMock, state } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { GET, POST } from "@/app/api/v1/projects/route";
import { PERSON_HEADER } from "@/domain/channels";

const count = async () => (await state.db!.query<{ n: number }>("select count(*)::int as n from projects")).rows[0].n;
const write = (person?: string) => POST(new Request("http://test.local/api/v1/projects", { method: "POST", headers: { "content-type": "application/json", ...(person === undefined ? {} : { [PERSON_HEADER]: person }) }, body: JSON.stringify({ name: `Synthetic ${randomUUID()}`, approverId: U.stephen, requestId: randomUUID() }) }));
beforeAll(async () => { await boot(); }, 400_000);
afterAll(async () => { await state.db?.close?.(); });

describe("a write names the person whom its page shows", () => {
  it("another person is refused with 403 and nothing is written; the same person, in each size of letters, and a write with no name go on", async () => {
    state.actor = U.stephen; const before = await count();
    const r = await write(randomUUID()); expect([r.status, (await r.json()).reason]).toEqual([403, "channel:person_changed"]); expect((await write("no id")).status).toBe(422); expect(await count()).toBe(before);
    for (const p of [U.stephen, U.stephen.toUpperCase(), undefined]) expect((await write(p)).status).toBeLessThan(300); expect(await count()).toBe(before + 3);
  });
  it("it gives no right: with no sign-in the answer is 401, and a read is not checked", async () => {
    state.actor = null; expect((await write(U.stephen)).status).toBe(401); state.actor = U.stephen;
    expect((await GET(new Request("http://test.local/api/v1/projects", { headers: { [PERSON_HEADER]: randomUUID() } }))).status).toBe(200);
  });
});
