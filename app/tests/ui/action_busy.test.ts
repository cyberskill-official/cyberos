// REC-AUDIT-005 db-delivery-2#5 (DEC-248 clause 5: a client action is busy until settled, one request id per intent, failure
// announced): no action of the delivery review, capability, revision, package, project, adapter, profile, coverage, handoff and
// projection areas was disabled while its request was in flight, and each click made a new request id, so a double click raised two
// findings, recorded two releases or showed "already decided" over a successful acceptance. Every one of these areas now goes through
// the shared action hook (useAction in @/ui/announce): its triggers are disabled while busy, which lasts until the refreshed page is
// on the screen. (#8, a request with no answer left unannounced, was fixed by api() resolving with status 0: tests/ui/client_fetch.)
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const P = ["projects", "[projectId]"]; const K = [...P, "packages", "[packageId]"];
const FILES: string[][] = [
  [...K, "deliveries", "[deliveryId]", "ReviewActions.tsx"], [...P, "capabilities", "CapabilityActions.tsx"],
  [...K, "revisions", "[revisionId]", "RevisionActions.tsx"], [...K, "revisions", "[revisionId]", "ProjectionsPanel.tsx"],
  [...K, "RevisionForm.tsx"], [...K, "HandoffPanel.tsx"], [...K, "PackageActions.tsx"],
  [...P, "AdapterSettings.tsx"], [...P, "ProfileSettings.tsx"], [...P, "ProjectActions.tsx"], [...P, "coverage", "CoverageActions.tsx"],
  ["admin", "AdminActions.tsx"],
  // REC-AUDIT-006 UI-1: the discovery screen and its context and AI request section
  [...P, "discovery", "[conversationId]", "Discovery.tsx"], [...P, "discovery", "[conversationId]", "ContextAndRequest.tsx"],
];
const read = (p: string[]) => readFileSync(join(__dirname, "..", "..", "src", "app", ...p), "utf8");
/** The opening tag of each <button> whose click starts an action (an async handler). */
const actionButtons = (src: string) => [...src.matchAll(/<button\b/g)].map((m) => {
  let depth = 0, i = m.index ?? 0;
  for (; i < src.length; i++) { const c = src[i]; if (c === "{") depth++; else if (c === "}") depth--; else if (c === ">" && depth === 0) break; }
  return src.slice(m.index, i + 1);
}).filter((t) => /onClick=\{(\(\) => void |async )/.test(t));

describe("every action trigger is off while its area is busy (db-delivery-2#5)", () => {
  for (const f of FILES) it(f.at(-1)!, () => {
    const src = read(f);
    expect(src).toMatch(/import \{[^}]*\buseAction\b[^}]*\} from "@\/ui\/announce";/);
    expect(src).not.toMatch(/function useAction\(/);   // one shared hook, not a copy per screen
    const buttons = actionButtons(src);
    expect(buttons.length).toBeGreaterThan(0);
    for (const b of buttons) expect(b, b).toMatch(/disabled=\{busy\b/);
  });
});
