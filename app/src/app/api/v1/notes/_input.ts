// The body of a note's write and edit, read one way for both routes (T-NOTE01-01; spec REQ-NOTE-01). The database checks the shape
// again (note_shape_check).
import { requireUuid } from "@/domain/membership";
import { inputShape } from "@/domain/notes";
import { hidingCharacters, NOTE_LIMITS, noteModules } from "@/domain/noteText";

const text = (v: unknown, name: string): string => {
  if (typeof v !== "string") throw inputShape(`${name} must be text`);
  // the database cannot store the character U+0000 or half of a two-part character
  if (/\0|\p{Surrogate}/u.test(v)) throw inputShape(`${name} has a character that cannot be stored; remove it`);
  // the preview must hide nothing (REQ-NOTE-02): the refusal names the field, the line and the character
  const lines = v.replace(/\r\n?/g, "\n").split("\n"); const at = lines.findIndex((l) => hidingCharacters(l).length > 0);
  if (at >= 0) throw inputShape(`${name} has a character that can hide text (line ${at + 1}: ${hidingCharacters(lines[at]).join(", ")}); write that line again`);
  return v;
};

export function noteFields(b: Record<string, unknown>) {
  const module = text(b.module, "module");
  if (!noteModules().some((m) => m.id === module)) throw inputShape(`module must be one of ${noteModules().map((m) => m.id).join(", ")}`);
  return { module, moduleVersion: text(b.moduleVersion, "moduleVersion").trim(), place: text(b.place, "place"), problem: text(b.problem, "problem"),
    proposal: text(b.proposal, "proposal"), evidence: text(b.evidence, "evidence") };
}

/** The notes that a preview or a send names: a list of ids. */
export function noteIds(v: unknown): string[] {
  if (!Array.isArray(v) || v.length < 1 || v.length > NOTE_LIMITS.batch) throw inputShape(`notes must name 1 to ${NOTE_LIMITS.batch} notes`);
  return v.map((x) => requireUuid(x, "notes"));
}
