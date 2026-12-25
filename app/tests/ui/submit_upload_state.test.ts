// REC-AUDIT-005 db-storage-ops-1#2 (DEC-248 clause 5): the delivery form did not know an upload in flight. Submit stayed enabled while
// attach() ran, so the evidence row went out with an empty digest; two picks on one row raced, and the slower one wrote its digest
// while the input showed the other file. Now each row counts its picks: a pick clears the row's digest and marks it uploading, only
// the newest pick of a row writes (digest and status), and Submit is off while any row uploads. The file input stays enabled: a
// re-pick is safe, and disabling the control just used would drop keyboard focus (REQ-UI-01). The component runs no browser here,
// so the source is checked.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = readFileSync(join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]", "deliveries", "new", "SubmitForm.tsx"), "utf8");
const attach = src.slice(src.indexOf("async function attach("), src.indexOf("async function submit("));

describe("an upload in flight is a state of the delivery form (db-storage-ops-1#2)", () => {
  it("a pick is counted per row after the no-file guard, clears the row's digest and marks the row uploading", () => {
    expect(attach).toMatch(/if \(!file\) return;\s*const pick = \+\+picks\.current\[i\]|if \(!file\) return;\s*const pick = \(picks\.current\[i\] = \(picks\.current\[i\] \?\? 0\) \+ 1\);/);
    expect(attach).toMatch(/setUploading\(\(u\) => \(\{ \.\.\.u, \[i\]: true \}\)\); setE\(i, \{ object_sha256: "" \}\);/);
  });
  it("only the newest pick of a row writes its status and digest, and clears the row's uploading mark", () => {
    expect(attach).toMatch(/const say = \(t: ReactNode\) => \{ if \(current\(\)\) setAtt/);
    expect(attach).toMatch(/if \(!current\(\)\) return;\s*setE\(i, \{ object_sha256: sha256 \}\);/);
    expect(attach).toMatch(/finally \{ if \(current\(\)\) setUploading/);
    expect(attach.match(/setE\(/g)).toHaveLength(2);   // the clear and the newest pick's digest, nothing else
  });
  it("Submit is off while any row uploads; the file inputs stay enabled", () => {
    expect(src).toMatch(/<button onClick=\{\(\) => void submit\(\)\} disabled=\{busy \|\| Object\.keys\(uploading\)\.length > 0 \|\|/);
    expect(src).toMatch(/<input type="file" aria-label=\{`attachment for \$\{e\.criterion_id\}`\} onChange=\{\(x\) => void attach\(i, x\.target\)\} \/>/);
  });
  it("the session ended: the refusal says to choose the file again, and the input is empty, so the same file gives a change", () => {
    expect(attach.match(/refusal\([sb], "Not attached: ", "", \{ ended: ENDED_FILE_AGAIN \}\)/g)).toHaveLength(2);
    expect(attach).toMatch(/if \(current\(\) && !bound\) box\.value = ""; \}/);
    expect(attach.indexOf("bound = true;")).toBeGreaterThan(attach.indexOf("setE(i, { object_sha256: sha256 });"));
  });
});
