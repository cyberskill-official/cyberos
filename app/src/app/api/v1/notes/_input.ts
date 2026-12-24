// The body of a note's write and edit, read one way for both routes (T-NOTE01-01; spec REQ-NOTE-01). The database checks the shape
// again (note_shape_check).
import { DomainError } from "@/domain/errors";
import { requireUuid } from "@/domain/membership";
import { NOTE_LIMITS, noteModules } from "@/domain/noteText";

const text = (v: unknown, name: string): string => {
  if (typeof v !== "string") throw new DomainError("UNPROCESSABLE", `${name} must be text`);
  return v;
};

export function noteFields(b: Record<string, unknown>) {
  const module = text(b.module, "module");
  if (!noteModules().some((m) => m.id === module)) throw new DomainError("UNPROCESSABLE", `module must be one of ${noteModules().map((m) => m.id).join(", ")}`);
  return { module, moduleVersion: text(b.moduleVersion, "moduleVersion").trim(), place: text(b.place, "place"), problem: text(b.problem, "problem"),
    proposal: text(b.proposal, "proposal"), evidence: text(b.evidence, "evidence") };
}

/** The notes that a preview or a send names: a list of ids. */
export function noteIds(v: unknown): string[] {
  if (!Array.isArray(v) || v.length < 1 || v.length > NOTE_LIMITS.batch) throw new DomainError("UNPROCESSABLE", `notes must name 1 to ${NOTE_LIMITS.batch} notes`);
  return v.map((x) => requireUuid(x, "notes"));
}
