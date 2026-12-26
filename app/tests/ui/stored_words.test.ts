// State audit L-11: some screens printed the stored value of a set ("task-bundle", "adopted-in-revision", "ai", "dry_run"). The words are
// declared once (ui/storedWords.ts), and each screen that shows one of these values takes the word from there.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import * as W from "@/ui/storedWords";
import * as sets from "@/domain/valueSets";
import { ELIG } from "@/domain/source";

const P = "src/app/projects/[projectId]", D = `${P}/packages/[packageId]`;
const src = (f: string) => readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

describe("a stored value is shown in words (state audit L-11)", () => {
  it("each value of each set has a word with no code form, and an unknown value is shown as stored", () => {
    const pairs: Array<[readonly string[], (v: string) => string]> = [
      [sets.ASSUMPTION_STATUSES, W.assumptionText], [sets.CONTRIBUTION_KINDS, W.contributionText], [sets.CONVERSATION_STATUSES, W.conversationText],
      [sets.DECLARATION_ROLES, W.declarationRoleText], [ELIG, W.eligibilityText], [sets.EXPORT_KINDS, W.exportKindText], [sets.FINDING_STATUSES, W.findingStatusText],
      [sets.LESSON_STATUSES, W.lessonText], [sets.MIGRATION_STEPS, W.migrationStepText], [sets.FINDING_SEVERITIES, W.severityText], [sets.RECORD_SOURCES, W.sourceText]];
    for (const [set, text] of pairs) {
      const shown = set.map(text);
      expect(new Set(shown).size).toBe(set.length);
      for (const w of shown) { expect(w).toMatch(/^[A-Za-z][A-Za-z -]+$/); expect(w).not.toMatch(/^(task-bundle|project-archive|review-bundle|adopted-in-revision|ineligible|ai)$/); }
      expect(text("other_value")).toBe("other_value");
    }
  });
  it("no screen prints the stored value", () => {
    const seen: Array<[string, RegExp]> = [
      [`${D}/page.tsx`, /\{(?:e\.kind|x\.status)\}/], [`${D}/deliveries/[deliveryId]/page.tsx`, /\{(?:f\.status|h\.status|d\.role)\}|severity\.replace/],
      [`${D}/deliveries/[deliveryId]/ReviewActions.tsx`, /\(\{f\.status\}\)/], [`${D}/revisions/[revisionId]/RevisionActions.tsx`, /\{c\.kind\}|severity\.replace|<option>authored/],
      [`${P}/drafts/[draftId]/page.tsx`, /\{c\.status\}/], [`${P}/discovery/[conversationId]/Discovery.tsx`, /\{(?:h|a|state\.question)\.(?:source|status)\}/],
      [`${P}/coverage/page.tsx`, /\{u\.eligibility\}/], [`${P}/AdapterSettings.tsx`, /\{last\.step\}/], ["src/ui/ExportSummary.tsx", /\{m\.kind\}/]];
    for (const [f, raw] of seen) { expect(src(f), f).not.toMatch(raw); expect(src(f), f).toContain('from "@/ui/storedWords"'); }
  });
});
