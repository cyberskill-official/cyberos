// T-TEAM01-11 deciding evidence, plan §6 row 70's database part (AC-70; DEC-335 answer 11; migration 0140): no sentence a function
// of the schema snapshot raises or returns for a screen holds a word the glossary's "Organization owner" entry replaces (the role
// letter S and "release authority", app/src/ui/terms.ts), matched as replacedTerms matches them. The sentences read are the string
// literals of each function body (the messages of `raise exception` and the literals a function returns into a view's answer are
// among them), taken from the schema snapshot with comments left out; identifiers are not literals, and a catalog code compared
// with relkind (relkind = 'S', a sequence) is not a sentence. bootstrap_load is not read: only the command-line loader calls it (app/scripts/bootstrap-load.mjs); bootstrap_load_view, which the Organization screen
// reads, is. Self-test: a seeded function with the letter in a message, in a returned sentence and in a concatenated piece is
// found, and the same words in a comment, an identifier or a relkind code are not.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { replacedTerms, TERMS } from "@/ui/terms";

const OWNER = TERMS.filter((t) => t.term === "Organization owner");
const NOT_READ = ["bootstrap_load"];

/** Each function of a snapshot text with the string literals of its body, comments left out. */
function literals(sql: string): Array<{ fn: string; text: string; before: string }> {
  const out: Array<{ fn: string; text: string; before: string }> = [];
  for (const m of sql.matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\([\s\S]*?\$function\$([\s\S]*?)\$function\$/g)) {
    const body = m[2];
    for (let i = 0; i < body.length; i++) {
      if (body.startsWith("--", i)) { const e = body.indexOf("\n", i); i = e < 0 ? body.length : e; continue; }
      if (body.startsWith("/*", i)) { const e = body.indexOf("*/", i + 2); i = e < 0 ? body.length : e + 1; continue; }
      if (body[i] === '"') { const e = body.indexOf('"', i + 1); i = e < 0 ? body.length : e; continue; }   // a quoted identifier
      if (body[i] !== "'") continue;
      let s = ""; let j = i + 1;
      for (; j < body.length; j++) {
        if (body[j] === "'") { if (body[j + 1] === "'") { s += "'"; j++; continue; } break; }
        s += body[j];
      }
      out.push({ fn: m[1], text: s, before: body.slice(Math.max(0, i - 20), i) }); i = j;
    }
  }
  return out;
}
/** A literal compared with relkind is a catalog code (`relkind = 'S'`), not a sentence. */
const problems = (sql: string) => literals(sql).filter((l) => !NOT_READ.includes(l.fn) && !/relkind\s*=\s*$/.test(l.before))
  .flatMap((l) => replacedTerms(l.text, OWNER).map((w) => `${l.fn}: "${w}" in '${l.text}'`));

describe("the database's sentences name the organization owner in the glossary's words (plan §6 row 70; T-TEAM01-11)", () => {
  const snap = readFileSync(fileURLToPath(new URL("../supabase/schema.snapshot.sql", import.meta.url)), "utf8");

  it("no sentence of the schema snapshot holds the role letter S or \"release authority\"", () => {
    const all = literals(snap);
    expect(new Set(all.map((l) => l.fn)).size).toBeGreaterThan(250);   // the whole snapshot was read
    expect(problems(snap)).toEqual([]);
  });

  it("the sentences T-TEAM01-11 changed say the organization owner, the full-separation one included", () => {
    const texts = literals(snap).map((l) => l.text);
    for (const t of ["No evidence reviewer is designated for this project; nobody can record assessments (the organization owner designates one).",
      // 0147: the owner refusals carry their declared code first, the words kept; grant_god's is GOD's own not_owner sentence
      "ERR_FORBIDDEN: [core:not_owner] not the organization owner",
      "ERR_FORBIDDEN: [god:not_owner] Only the organization owner grants or revokes GOD, also not by a GOD act.",
      "ERR_FORBIDDEN: [core:not_owner] only the organization owner sees the seed load"]) expect(texts).toContain(t);
    expect(texts.some((t) => t.includes("The system is read-only until the organization owner ends it."))).toBe(true);
  });

  it("self-test: a seeded raised and returned sentence is found; a comment, an identifier, a relkind code and bootstrap_load are not read", () => {
    const seeded = `CREATE OR REPLACE FUNCTION public.seeded(p_actor uuid)
 RETURNS jsonb
AS $function$
begin
  -- only S may call this (a comment)
  if p_actor is null then raise exception 'ERR_FORBIDDEN: only S does this' using errcode = 'P0001'; end if;
  if c.relkind = 'S' then return null; end if;
  if p_actor = p_actor then raise exception '%', 'only ' || 'S' || ' may'; end if;
  return jsonb_build_object("S", 1, 'reason', 'Ask the release authority, or S, about it''s state.');
end $function$;
CREATE OR REPLACE FUNCTION public.bootstrap_load(p_actor uuid)
 RETURNS void
AS $function$ begin raise exception 'only S loads'; end $function$;`;
    expect(problems(seeded)).toEqual([
      `seeded: "S" in 'ERR_FORBIDDEN: only S does this'`,
      `seeded: "S" in 'S'`,
      `seeded: "S" in 'Ask the release authority, or S, about it's state.'`,
      `seeded: "release authority" in 'Ask the release authority, or S, about it's state.'`,
    ]);
    expect(problems(seeded.replace(/'S' \|\| /g, "").replace(/only S does this|Ask the release authority, or S, about it''s state\./g, "the organization owner"))).toEqual([]);
  });
});
