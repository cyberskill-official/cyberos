// The harness's table reads (#324 review L-2): a row RLS hides reads as absent ({ data: null, error: null }), as supabase-js
// does; a query error (wrong column, a bad select, concurrent asRole) is a test bug and throws instead of reading as absent.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { boot, as, serverMock } from "./_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());

const session = () => serverMock().sessionClient();
beforeAll(boot);

describe("harness from(): errors are loud, hidden rows are absent", () => {
  it('select("*") reads every column', async () => {
    as(U.demo);
    const { data, error } = await (await session()).from("users").select("*").eq("id", U.demo).maybeSingle();
    expect(error).toBeNull(); expect(data?.id).toBe(U.demo); expect(data).toHaveProperty("admitted_at");
  });

  it("a row RLS hides reads as absent, without an error", async () => {
    as(U.outsider);
    expect(await (await session()).from("users").select("id").eq("id", U.demo).maybeSingle()).toEqual({ data: null, error: null });
  });

  it("an aliased embed is ignored like a plain one (embedded relations read as absent)", async () => {
    as(U.demo);
    const { data } = await (await session()).from("users").select("id, m:memberships(project_id)").eq("id", U.demo).maybeSingle();
    expect(data).toEqual({ id: U.demo });
  });

  it("each order() adds a sort key and limit() caps a list read, as in supabase-js", async () => {
    as(U.demo);
    const all = (await serverMock().transitionClient().from("users").select("id, email").order("email", { ascending: false }).order("id")) as unknown as { data: { id: string; email: string }[] };
    expect(all.data.map((u) => u.email)).toEqual(all.data.map((u) => u.email).sort().reverse());
    const one = (await serverMock().transitionClient().from("users").select("id").order("email", { ascending: false }).order("id").limit(1)) as unknown as { data: { id: string }[] };
    expect(one.data).toEqual([{ id: all.data[0].id }]);
  });

  it("a query error throws instead of reading as absent", async () => {
    as(U.demo);
    await expect((await session()).from("users").select("no_such_column").eq("id", U.demo).maybeSingle()).rejects.toThrow(/no_such_column/);
    const c = await session();
    // concurrent calls are queued, one at a time on PGlite's one connection, each under its own role (review round 8, H1)
    expect(await Promise.all([c.from("users").select("id").eq("id", U.demo).maybeSingle(), c.from("users").select("id").eq("id", U.demo).maybeSingle()]))
      .toEqual([{ data: { id: U.demo }, error: null }, { data: { id: U.demo }, error: null }]);
  });
});
