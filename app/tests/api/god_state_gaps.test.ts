// T-GOD02-09 (revision v0.26.8, DEC-414; AC-96, AC-99): the routes of the correction and of the revocation of a direction token, on
// PGlite. The correction route answers 201 for the organization owner (S), 403 not_corrector for anyone else, 404 for an entry that
// does not exist and 422 for a malformed body. The revocation route answers 200 for the token's person and for S, unchanged the second
// time, and the same 404 with no reason for anyone else and for a token that does not exist, so it does not disclose the token.
// The answerable route's tests are in tests/api/admission_end.test.ts. Security-sensitive (access rules): reviewed at high effort.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { createHash, randomUUID } from "node:crypto";
import { boot, as, state, serverMock, req, ctx, res } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import * as Corrections from "@/app/api/v1/god/record/corrections/route";
import * as Revocation from "@/app/api/v1/god/direction-tokens/[tokenId]/revocation/route";

const q = async <T = Record<string, unknown>>(sql: string, p: unknown[] = []) => (await state.db!.query<T>(sql, p)).rows;
const sha = (t: string) => createHash("sha256").update(t, "utf8").digest("hex");
const head = async () => Number((await q<{ s: string }>(`select coalesce(max(seq), 0) as s from god_record`))[0].s);
const correct = (body: Record<string, unknown>) => res(Corrections.POST(req("POST", { requestId: randomUUID(), ...body })));
const revoke = (token: string) => res(Revocation.POST(req("POST", { requestId: randomUUID() }), ctx({ tokenId: token })));

let agent: string;
beforeAll(async () => {
  await boot();
  agent = (await q<{ r: { identity_id: string } }>(`select register_service_identity($1, $2, false, now() + interval '30 days', $3, $4, $5) as r`,
    ["Route agent", U.demo, sha(randomUUID()), U.stephen, randomUUID()]))[0].r.identity_id;
});
const token = async (by = U.demo) => (await q<{ r: { token_id: string } }>(`select create_direction_token($1, $2, now() + interval '1 hour', $3, $4, $5) as r`,
  [agent, `s-${randomUUID().slice(0, 8)}`, sha(randomUUID()), by, randomUUID()]))[0].r.token_id;

describe("POST /api/v1/god/record/corrections (AC-96)", () => {
  it("201 for S, one entry citing the corrected one; 403 not_corrector for anyone else; 404 for no such entry; 422 for a malformed body", async () => {
    as(U.stephen);
    const seq = Number((await q<{ s: string }>(`select append_god_entry('grant', jsonb_build_object('operation', 'grant', 'holder_id', $1::text, 'holder_kind', 'person', 'approver_id', $1::text)) as s`, [U.demo]))[0].s);
    const r = await correct({ seq, reason: "The holder was named wrongly.", fields: { holder_id: U.stephen.toUpperCase() } });
    expect(r).toMatchObject({ status: 201, body: { status: "recorded", cites_seq: seq, fields: ["holder_id"] } });
    // cites_seq is bigint: node-postgres reads it as a string, PGlite as a number
    const fixed = (await q<{ holder_id: string; cites_seq: string }>(`select holder_id, cites_seq from god_record where seq = $1`, [r.body.entry_seq]))[0];
    expect({ ...fixed, cites_seq: Number(fixed.cites_seq) }).toEqual({ holder_id: U.stephen, cites_seq: seq });
    const n = await head();
    for (const who of [U.demo, U.pending]) {
      as(who);
      expect(await correct({ seq, reason: "x", fields: { operation: "grant" } })).toMatchObject({ status: 403, body: { error: "FORBIDDEN", reason: "god:not_corrector" } });
    }
    as(U.stephen);
    expect(await correct({ seq: n + 100, reason: "x", fields: { operation: "grant" } })).toMatchObject({ status: 404 });
    for (const bad of [{ seq: "1", reason: "x" }, { seq: 0, reason: "x" }, { seq, reason: 5 }, { seq, reason: "x", fields: { statement: "y" } },
      { seq, reason: "x", fields: { holder_id: null } }, { seq, reason: "", fields: {} }])
      expect((await correct(bad)).status, JSON.stringify(bad)).toBe(422);
    expect(await head()).toBe(n);
  });
});

describe("POST /api/v1/god/direction-tokens/:tokenId/revocation (AC-99)", () => {
  it("200 for the token's person and for S, unchanged the second time; the same 404 with no reason for anyone else and for an unknown token", async () => {
    const mine = await token(), owners = await token();
    as(U.demo);
    expect(await revoke(mine)).toMatchObject({ status: 200, body: { status: "revoked", state: "revoked" } });
    expect(await revoke(mine)).toMatchObject({ status: 200, body: { status: "unchanged", state: "revoked" } });
    as(U.stephen);
    expect(await revoke(owners)).toMatchObject({ status: 200, body: { status: "revoked" } });
    const other = await token();
    as(U.pending);
    const stranger = await revoke(other);
    const unknown = await revoke(randomUUID());
    expect(stranger.status).toBe(404);
    expect(stranger).toEqual(unknown);
    expect(stranger.body.reason).toBeUndefined();
    expect((await q(`select revoked_at from god_direction_tokens where id = $1`, [other]))[0]).toEqual({ revoked_at: null });
    as(U.demo);
    expect((await revoke("not-a-uuid")).status).toBe(422);
  });
});
