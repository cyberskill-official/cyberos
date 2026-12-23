// T-TEAM01-01 deciding evidence, plan §6 row 80's declaration part (spec REQ-TEAM-10, AC-80; DEC-248; migration 0122): the cases,
// label fields and refusal codes are declared once in app/src/domain/team.ts and equal what the database derives and raises. Later
// tasks extend this file (the label's check constraint, T-TEAM01-03; every code raised, T-TEAM01-02 to -05). T-TEAM01-08 (state
// audit M-2, M-3; migration 0130): every `[team:<code>] <text>` the functions write starts with the declared sentence, and
// other_person_not_member's two clearing variants are each written whole and shown as written.
import { describe, it, expect, beforeAll } from "vitest";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { open, seed, U, type Db } from "./db";
import { CASE_TEXT, isTeamCode, TEAM_CASES, TEAM_CODES, TEAM_LABEL_FIELDS, teamClears, type TeamCode } from "@/domain/team";
import { DomainError, fromPostgres } from "@/domain/errors";
import { refusalDetail, refusalSentence } from "@/ui/refusal";

const snapshot = readFileSync(join(__dirname, "../supabase/schema.snapshot.sql"), "utf8");
let db: Db;
beforeAll(async () => { db = await open(); await seed(db); });

describe("the declaration equals the database (AC-80, declaration part)", () => {
  it("the cases are the values team_case_of returns, for one, two, three and more people and with the setting on", async () => {
    const ids = [randomUUID(), randomUUID(), randomUUID(), randomUUID()];
    const caseOf = async (n: number) => (await db.query<{ c: string }>(`select team_case_of($1::uuid[])->>'case' as c`, [ids.slice(0, n)])).rows[0].c;
    const seen = new Set([await caseOf(1), await caseOf(2), await caseOf(3), await caseOf(4)]);
    await db.query(`select set_full_separation(true, $1, $2)`, [U.stephen, randomUUID()]);
    expect([await caseOf(1), await caseOf(2)]).toEqual(["full", "full"]);
    await db.query(`select set_full_separation(false, $1, $2)`, [U.stephen, randomUUID()]);
    expect([...seen].sort()).toEqual([...TEAM_CASES].sort());
    expect(Object.keys(CASE_TEXT).sort()).toEqual([...TEAM_CASES].sort());
  });
  it("the codes are the eleven of REQ-TEAM-10, each with its sentence and who clears it", () => {
    expect(Object.keys(TEAM_CODES).sort()).toEqual([
      "independent_review_missing", "independent_review_subject", "independent_review_incomplete", "independent_review_names_actor",
      "not_one_person_case", "other_person_not_member", "no_evidence_reviewer", "assessor_not_allowed", "proof_not_allowed",
      "removal_lowers_case", "not_owner"].sort());
    for (const [code, c] of Object.entries(TEAM_CODES)) {
      expect(c.sentence, code).toMatch(/^[A-Z].*\.$/);
      expect(c.clears, code).toMatch(/^[A-Z].*\.$/);
    }
  });
  it("every [team:<code>] the functions raise is declared, and set_full_separation raises not_owner", () => {
    const raised = [...new Set([...snapshot.matchAll(/\[team:([a-z_]+)\]/g)].map((m) => m[1]))];
    expect(raised).toContain("not_owner");
    expect(raised.filter((c) => !isTeamCode(c))).toEqual([]);
  });
  it("every [team:<code>] text the functions write starts with that code's declared sentence (M-2)", () => {
    // each SQL string literal from the code to its closing quote (a doubled quote is one quote); a format's %s stays in the tail
    const written = [...snapshot.matchAll(/\[team:([a-z_]+)\] ((?:[^']|'')*)'/g)].map((m) => ({ code: m[1] as TeamCode, text: m[2].replace(/''/g, "'") }));
    expect(written.length).toBeGreaterThanOrEqual(20);
    for (const w of written) expect(w.text.startsWith(TEAM_CODES[w.code].sentence), `${w.code}: ${w.text}`).toBe(true);
    // other_person_not_member: the sentence, then exactly one of its two declared clearing variants; both are written (M-3)
    const opn = written.filter((w) => w.code === "other_person_not_member").map((w) => w.text);
    const { sentence, clears, clearsNotAdmitted } = TEAM_CODES.other_person_not_member;
    expect(new Set(opn)).toEqual(new Set([`${sentence} ${clears}`, `${sentence} ${clearsNotAdmitted}`]));
  });
  it("other_person_not_member on the screen: the organization owner first when the database names them first, the approver otherwise (M-3)", () => {
    const { sentence, clears, clearsNotAdmitted } = TEAM_CODES.other_person_not_member;
    const shown = (tail: string) => refusalSentence({ ok: false, status: 422, data: { error: "UNPROCESSABLE", reason: "team:other_person_not_member",
      message: `[team:other_person_not_member] ${sentence} ${tail}` } });
    expect(shown(clearsNotAdmitted)).toBe(`${sentence} ${clearsNotAdmitted}`);
    expect(shown(clearsNotAdmitted)).toMatch(/^The other counted person .* The organization owner admits them again first/);
    expect(shown(clears)).toBe(`${sentence} ${clears}`);
    expect(clears).toMatch(/^The approver /);
    expect(teamClears("other_person_not_member")).toBe(clears);
    expect(teamClears("not_owner", clearsNotAdmitted)).toBe(TEAM_CODES.not_owner.clears);   // only a code with a variant reads it
  });
  it("the label fields are those of ADR-013 point 6", () => {
    expect([...TEAM_LABEL_FIELDS]).toEqual(["case", "counted", "full_separation_required", "independent_review_id", "assessed_by", "reviewed_by"]);
  });
  it("team_case answers the declared shape", async () => {
    const pkg = (await db.query<{ id: string }>(`select id from packages limit 1`)).rows[0]?.id
      ?? (await db.query<{ id: string }>(`insert into packages (project_id, title, created_by) select id, 'Shape', $1 from projects limit 1 returning id`, [U.stephen])).rows[0].id;
    const r = (await db.query<{ r: Record<string, unknown> }>(`select team_case($1) as r`, [pkg])).rows[0].r;
    expect(Object.keys(r).sort()).toEqual(["case", "counted", "full_separation_required"]);
  });
});

describe("a team refusal keeps its code (REQ-TEAM-10)", () => {
  it("fromPostgres sets reason only when the message starts with [team:<code>] after the tag", () => {
    const e = fromPostgres({ message: "ERR_UNPROCESSABLE: [team:assessor_not_allowed] The case of this package does not allow this person." }) as DomainError;
    expect([e.code, e.reason, e.message]).toEqual(["UNPROCESSABLE", "team:assessor_not_allowed", "[team:assessor_not_allowed] The case of this package does not allow this person."]);
    expect((fromPostgres({ message: "ERR_FORBIDDEN: [team:not_owner] Only S." }) as DomainError).reason).toBe("team:not_owner");
    expect((fromPostgres({ message: "ERR_FORBIDDEN: only the organization owner designates the evidence reviewer (DEC-073)" }) as DomainError).reason).toBeUndefined();
    expect((fromPostgres({ message: "ERR_UNPROCESSABLE: see [team:not_owner] later" }) as DomainError).reason).toBeUndefined();
    expect((fromPostgres({ message: "ERR_NOT_FOUND" }) as DomainError).reason).toBeUndefined();
  });
  it("the screen shows the declared sentence and who clears it, the code in the detail", () => {
    const r = { ok: false, status: 403, data: { error: "FORBIDDEN", reason: "team:not_owner", message: `[team:not_owner] ${TEAM_CODES.not_owner.sentence}` } };   // the database's form (team01-wording-lows: no role letter)
    expect(refusalSentence(r)).toBe(`${TEAM_CODES.not_owner.sentence} ${TEAM_CODES.not_owner.clears}`);
    expect(refusalDetail(r)).toContain("[team:not_owner]");
    const plain = { ok: false, status: 403, data: { error: "FORBIDDEN", message: "only the organization owner designates the evidence reviewer" } };
    expect(refusalSentence(plain)).not.toContain(TEAM_CODES.not_owner.clears);
  });
});
