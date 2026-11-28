// F-UX-08 (AC-68, REQ-UI-03 (3)): the draft's Write tab shows at most one primary act through a save conflict met while editing:
// before it, on it, after "Continue from current", and after the save. The rule is one pure function the editor and the package
// control both read, sharing whether the editor holds the act; the source is checked to use it (no browser runs here).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { draftPrimary } from "@/app/projects/[projectId]/drafts/[draftId]/DraftActions";

const dir = join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "drafts", "[draftId]");
const read = (f: string) => readFileSync(join(dir, f), "utf8");

describe("the Write tab's one primary act through a save conflict (F-UX-08)", () => {
  it("a draft with content: Make a package, then the conflict's way on, then the reconciling Save, then Make a package again", () => {
    const steps = [
      { at: "before the conflict", conflict: false, continued: false, want: "package" },
      { at: "on the conflict", conflict: true, continued: false, want: "conflict" },
      { at: "after Continue from current", conflict: false, continued: true, want: "save" },
      { at: "a second conflict on that save", conflict: true, continued: true, want: "conflict" },
      { at: "after the save", conflict: false, continued: false, want: "package" },
    ];
    for (const s of steps) expect(draftPrimary({ hasContent: true, ...s }), s.at).toBe(s.want);
  });
  it("a draft without content: Save, the conflict's way on, then Save", () => {
    expect(draftPrimary({ hasContent: false, conflict: false, continued: false })).toBe("save");
    expect(draftPrimary({ hasContent: false, conflict: true, continued: false })).toBe("conflict");
    expect(draftPrimary({ hasContent: false, conflict: false, continued: true })).toBe("save");
  });
  it("the editor and the package control both read it, sharing whether the editor holds the act", () => {
    const editor = read("DraftEditor.tsx"); const actions = read("DraftActions.tsx"); const page = read("page.tsx");
    expect(editor).toMatch(/draftPrimary\(\{ hasContent: !primary \|\| savedHere, conflict: !!conflict, continued \}\) === "save"/);   // T-DAY01-09
    expect(editor).toMatch(/useLayoutEffect\(\(\) => \{ setHolds\(!!conflict \|\| continued\); \}/);   // before paint
    expect(editor).toMatch(/setConflict\(null\); setContinued\(false\); s\.say\(`Saved as version/);   // the save ends the hold
    expect(actions).toMatch(/\(primary \|\| saved\) && !holds \? PRIMARY/);   // T-DAY01-09: or a save with content made here   // Make a package yields while the editor holds the act
    expect(page).toMatch(/<DraftPrimary initial=\{!!draft\.conflict\}>[\s\S]*<DraftEditor[\s\S]*<MakePackage[\s\S]*<\/DraftPrimary>/);
  });
});

// T-DAY01-09 (AC-83, low 1 of the UX walk): after the first save with content in this view, Save is no longer primary and making a
// package is, without reloading: the editor and the package control share `saved`.
describe("a draft with saved content marks Make a package primary (REQ-DAY-10)", () => {
  it("the editor reads hasContent as the page's or a save made here; the package control is primary on either", () => {
    expect(read("DraftEditor.tsx")).toContain("hasContent: !primary || savedHere");
    expect(read("DraftEditor.tsx")).toMatch(/if \(Object\.keys\(content\)\.length > 0\) setSaved\(true\)/);
    expect(read("DraftActions.tsx")).toContain("(primary || saved) && !holds ? PRIMARY");
    expect(draftPrimary({ hasContent: true, conflict: false, continued: false })).toBe("package");
  });
});
