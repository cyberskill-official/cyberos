// REC-AUDIT-005 ui-client-1 #4: the stale and already-decided notices of Gate 1 and Gate 2 had no way out. "Reload the current
// subject" refreshed the page but left the notice (and its button) on a view that was now current, and a later successful action
// in the same area left it too. Reload now closes the notice through the shared action hook (busy until the refreshed page is on
// the screen, the result announced, focus on the message once the button has gone), and every action of the area closes it first.
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const pkg = join(__dirname, "..", "..", "src", "app", "projects", "[projectId]", "packages", "[packageId]");
const gate2 = readFileSync(join(pkg, "deliveries", "[deliveryId]", "ReviewActions.tsx"), "utf8");
const gate1 = readFileSync(join(pkg, "revisions", "[revisionId]", "RevisionActions.tsx"), "utf8");

describe("a stale or already-decided notice closes on reload and on the area's next action (ui-client-1 #4)", () => {
  it("Gate 2: reload closes the notice and announces the refreshed view; each action closes it first", () => {
    expect(gate2).toMatch(/const reload = \(\) => \{ s\.begin\(\); setRefused\(null\); s\.say\("Showing the current subject\.", \{ refresh: true \}\); \};/);
    expect(gate2).toMatch(/<StaleDecision [^>]*onReload=\{reload\} \/>/);
    // every action closes the notice first, then runs through the shared action hook (REC-AUDIT-005 db-delivery-2#5)
    expect(gate2).toMatch(/const run = \(c: ActionCall, ok: ReactNode \| \(\(r: ApiResult\) => ReactNode\), reset: \(\) => void\) => \{ setRefused\(null\); return act\.run\(c, ok, \{ onOk: reset \}\); \};/);
    expect(gate2).toMatch(/const accept = [^\n]*act\.guard\(async \(\) => \{\n\s*s\.begin\(\); setRefused\(null\);/);
  });
  it("Gate 1: reload closes both notices and announces the refreshed view; each action closes them first", () => {
    expect(gate1).toMatch(/const reload = \(\) => \{ s\.begin\(\); setStale\(null\); setDecided\(null\); s\.say\("Showing the current subject\.", \{ refresh: true \}\); \};/);
    expect(gate1).toMatch(/<StaleDecision [^>]*onReload=\{reload\} \/>/);
    expect(gate1).toMatch(/const run = \(c: ActionCall, okMsg: ReactNode \| \(\(r: ApiResult\) => ReactNode\), onOk\?: \(\) => void\) => \{ setStale\(null\); setDecided\(null\); return act\.run\(c, okMsg, \{ onOk \}\); \};/);
    expect(gate1).toMatch(/const approve = [^\n]*act\.guard\(async \(\) => \{\n\s*s\.begin\(\); setStale\(null\); setDecided\(null\);/);
  });
  it("no reload bypasses the action hook", () => {
    for (const src of [gate1, gate2]) expect(src).not.toMatch(/onReload=\{\(\) => router\.refresh\(\)\}/);
  });
});
