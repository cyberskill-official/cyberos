// sm2 C-5 (DEC-248 clause 2): "a save conflict still to reconcile" is derived in two places: resume_view's "Save conflict to
// reconcile" item (SQL) and readDraft's conflict (drafts.ts openConflict), which the draft page and its route show. This test
// seeds the author's conflict and accepted versions in each order and checks that the two answers agree, so a change to one rule
// that the other does not follow fails here.
import { describe, it, expect, beforeAll, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { boot, as, ctx, req, res, state, serverMock } from "../api/_harness";
import { U } from "../db";
vi.mock("@/db/server", () => serverMock());
import { GET as draftGet } from "@/app/api/v1/projects/[projectId]/drafts/[draftId]/route";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the jsonb result of a transition function
const q = async (fn: string, args: unknown[]) => (await state.db!.query<{ r: any }>(`select ${fn}(${args.map((_, i) => `$${i + 1}`).join(",")}) as r`, args)).rows[0].r;
const rid = () => randomUUID();
type Step = "C" | "A" | "O";   // C: the author's save conflicts; A: the author's save is accepted; O: another member's save is accepted

/** Runs the steps on a new draft and answers what each reader says for the author: open in resume_view, open in readDraft. */
async function run(steps: Step[]) {
  const draft = (await q("create_draft", [state.project, `Order ${steps.join("") || "none"} ${rid()}`, U.demo, rid()])).draft_id as string;
  let n = 0;
  const current = async () => (await state.db!.query<{ v: number }>(`select current_version as v from drafts where id = $1`, [draft])).rows[0].v;
  for (const s of steps) {
    const v = await current();
    if (s === "C") {
      // another member saves first, so the author's save on the older version conflicts
      expect((await q("save_draft", [state.project, draft, v, JSON.stringify({ intent: `other-${++n}` }), U.stephen, rid()])).status).toBe("saved");
      expect((await q("save_draft", [state.project, draft, v, JSON.stringify({ intent: `mine-${++n}` }), U.demo, rid()])).status).toBe("conflict");
    } else {
      const who = s === "A" ? U.demo : U.stephen;
      expect((await q("save_draft", [state.project, draft, v, JSON.stringify({ intent: `${s}-${++n}` }), who, rid()])).status).toBe("saved");
    }
  }
  const queued = ((await q("resume_view", [U.demo])).projects as Array<{ waiting: Array<{ kind: string; href: string }> }>)
    .flatMap((p) => p.waiting).some((i) => i.kind === "conflict" && i.href.endsWith(draft));
  as(U.demo);
  const r = await res(draftGet(req("GET"), ctx({ projectId: state.project, draftId: draft })));
  expect(r.status).toBe(200);
  return { queued, shown: r.body.conflict !== null };
}

beforeAll(async () => { await boot(); });

describe("resume_view and readDraft agree on a save conflict to reconcile (sm2 C-5)", () => {
  it.each<[string, Step[], boolean]>([
    ["no conflict", [], false],
    ["a conflict only", ["C"], true],
    ["a conflict, then the author's accepted save", ["C", "A"], false],
    ["the author's accepted save, then a conflict", ["A", "C"], true],
    ["a conflict, an accepted save, a new conflict", ["C", "A", "C"], true],
    ["two conflicts, then the author's accepted save", ["C", "C", "A"], false],
    ["a conflict, then another member's accepted save", ["C", "O"], true],
  ])("%s", async (_what, steps, open) => {
    expect(await run(steps)).toEqual({ queued: open, shown: open });
  });
});
