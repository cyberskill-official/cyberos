// Drill 2026-11-13, D6a: "none" typed under a review's findings was recorded as an open finding "none". A line that only says
// there is none is no finding; every other line is one finding, as before (T-PILOT01-03, REQ-J03-06).
import { describe, it, expect } from "vitest";
import { findingLines } from "@/app/projects/[projectId]/packages/[packageId]/revisions/[revisionId]/RevisionActions";

describe("the findings of a revision review, one per line", () => {
  it("a line that says none is no finding", () => {
    for (const t of ["none", "None", "NONE.", " none ", "-", "n/a", "N/A.", "none\n\n"]) expect(findingLines(t)).toEqual([]);
  });
  it("other lines stay findings, trimmed, also when they hold the word none", () => {
    expect(findingLines(" AC-2 has no check \nnone\nNone of the tasks name AC-3\n- AC-4 unbounded")).toEqual(["AC-2 has no check", "None of the tasks name AC-3", "- AC-4 unbounded"]);
  });
});
