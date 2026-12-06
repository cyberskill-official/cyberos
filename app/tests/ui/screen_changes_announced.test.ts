// REC-AUDIT-005 ui-client-1 #1: transitions that change the screen bypassed the shared action hook, so nothing was announced and
// the focused control was removed: the conflict panel's "Continue from current" (draft editor and discovery) and "Re-apply mine"
// (discovery), the draft editor's "Restore it" and "Discard it", and a job poll reaching a final state while Cancel had focus. A
// result that arrived after an earlier one of the same area had settled was shown but placed no focus. (The stale notice's
// reload is ui-client-1 #4, tests/ui/stale_notice_exit.test.ts.) Without a browser, the source is checked.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SRC = join(__dirname, "..", "..", "src");
const read = (...p: string[]) => readFileSync(join(SRC, ...p), "utf8");
const announce = read("ui", "announce.tsx");
const editor = read("app", "projects", "[projectId]", "drafts", "[draftId]", "DraftEditor.tsx");
const discovery = read("app", "projects", "[projectId]", "discovery", "[conversationId]", "Discovery.tsx");
const context = read("app", "projects", "[projectId]", "discovery", "[conversationId]", "ContextAndRequest.tsx");

describe("every screen change is announced and places focus (ui-client-1 #1; REQ-UI-01)", () => {
  it("say: every result places focus once settled, the trigger taken only from the area's own arming", () => {
    expect(announce).toMatch(/const \{ due, trigger \} = st\.arming\.take\("result"\);\s*if \(due\) st\.trigger = trigger;\s*st\.due = true;/);
  });
  it("draft editor: Restore it, Discard it and Continue from current go through the hook", () => {
    expect(editor).toMatch(/onClick=\{\(\) => \{ s\.begin\(\); put\(recovered\); setRecovered\(null\); s\.say\("Unsaved text restored\."\); \}\}>Restore it</);
    expect(editor).toMatch(/onClick=\{\(\) => \{ s\.begin\(\); store\.del\(key\); setRecovered\(null\); s\.say\("Unsaved text discarded\."\); \}\}>Discard it</);
    expect(editor).toMatch(/onRetryOnCurrent=\{\(cur\) => \{ s\.begin\(\);[^}]*setConflict\(null\); s\.say\("Continuing from the current version\. The conflict stays in your queue until you save\."\); \}\}/);
  });
  it("discovery: both conflict choices go through the hook", () => {
    expect(discovery).toMatch(/onRetryOnCurrent=\{\(cur\) => \{ s\.begin\(\);[^}]*setConflict\(null\); s\.say\("Continuing from the current version\."\); \}\}/);
    // re-apply applies (db-discovery-ai-1#4): it begins in the hook, and the apply's result is said or failed, the panel leaving on success
    expect(discovery).toMatch(/onKeepMine=\{\(\) => void keepMine\(conflict\.current\.version\)\}/);
    expect(discovery).toMatch(/const keepMine = \(base: number\) => guard\(async \(\) => \{\s*if \(applying\) return;\s*s\.begin\(\);/);
    expect(discovery).toMatch(/setVersion\(v\); setConflict\(null\); s\.say\(`Applied to the draft/);
  });
  it("a poll that removes a focused Cancel button moves focus to the job's state, without the action hook", () => {
    expect(context).toMatch(/<div tabIndex=\{-1\} ref=\{jobState\}><FollowedJob /);
    expect(context).toMatch(/<button ref=\{cancelButton\} disabled=\{busy\} onClick=\{\(\) => void cancel\(\)\}>Cancel request</);
    expect(context).toMatch(/cancelFocused\.current = !!cancelButton\.current && document\.activeElement === cancelButton\.current; setJob\(u\);/);
    expect(context).toMatch(/if \(focusLost\(document\.activeElement as HTMLElement \| null, null, document\.body\)\) jobState\.current\?\.focus\(\);/);
    // the poll neither says nor notes: an action's focus return and the settled count stay the action's own
    const poll = context.slice(context.indexOf("const tick = async"), context.indexOf("void tick();"));
    expect(poll).not.toMatch(/\bs\.(say|note|fail)\(/);
  });
});
