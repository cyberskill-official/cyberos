// REC-AUDIT-006 UI-3 (second state-machine audit, area D), DEC-248 clause 5: the recovery import encoded the archive before the
// area was busy, so the button stayed enabled while a large file was encoded, and a second click started a second import.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "src", ...p), "utf8");

describe("the recovery import is busy from the click (UI-3)", () => {
  it("the archive is encoded inside guard, after the local identity-map refusal", () => {
    const s = src("app", "admin", "AdminActions.tsx");
    const fn = s.slice(s.indexOf("export function RecoveryImportForm("), s.indexOf("\n}\n", s.indexOf("export function RecoveryImportForm(")));
    expect(fn).toMatch(/await guard\(async \(\) => \{\s*const archive = await base64Of\(file\);[\s\S]*await run\(\{ url: "\/api\/v1\/admin\/recovery-imports", areaOnly: true, body, key: JSON\.stringify\(\[projectId, digest, identityMap, body\.origin\]\) \}/);
    // the intent is named by a digest of the archive (T-STATE02-02 review L-5)
    expect(fn).toMatch(/const digest = [^\n]*crypto\.subtle\.digest\("SHA-256", new TextEncoder\(\)\.encode\(archive\)\)/);
    expect(fn).not.toMatch(/archive: await base64Of/);
    expect(fn.indexOf("identity map line")).toBeLessThan(fn.indexOf("base64Of(file)"));
    expect(fn).toMatch(/disabled=\{busy \|\|/);
  });
});

