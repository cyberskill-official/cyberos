// REC-AUDIT-005 ui-client-1 #2 and #3: a select whose state was seeded once from a list the page passes kept a value the refreshed
// list no longer held. The select then showed the first listed option while the button and the request used the old value: a
// finding raised on a version with none could not be resolved (the button read "Reopen" and stayed off), and "Add member" after
// an add named the member already added. Each of these selects now derives the value it shows, labels and sends with
// selectedDraft (the pick while it is listed, else the first listed; tests/ui/draft_selector.test.ts), so they always agree.
// "Add member" uses stillListed: the pick while it is listed, else none. So the values agree, and the next press never adds a person
// whom nobody chose (T-AGT01-04).
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const src = (...p: string[]) => readFileSync(join(__dirname, "..", "..", "src", "app", ...p), "utf8");
const cases: Array<[string, string, string, RegExp]> = [
  ["finding to resolve or reopen", src("projects", "[projectId]", "packages", "[packageId]", "deliveries", "[deliveryId]", "ReviewActions.tsx"), "finding", /const finding = selectedDraft\(picked, findings\)/],
  ["member to add", src("admin", "AdminActions.tsx"), "add", /const add = stillListed\(picked, candidates\)/],   // none, not the first: the next press must not add a person whom nobody chose
  ["draft to fill a revision from", src("projects", "[projectId]", "packages", "[packageId]", "RevisionForm.tsx"), "draft", /const draft = selectedDraft\(picked, drafts\.map\(\(d\) => \(\{ id: d\.draft_id \}\)\)\)/],
  ["capability to reconcile", src("projects", "[projectId]", "capabilities", "CapabilityActions.tsx"), "pick", /const pick = selectedDraft\(picked, candidates\)/],
];

describe("a select seeded from the page's list shows, labels and sends the same value after a refresh (ui-client-1 #2, #3)", () => {
  for (const [name, code, value, derived] of cases) it(name, () => {
    expect(code).toMatch(derived);
    // the raw state is read only to derive the value; it is never what a select, a label or a request uses
    expect(code).not.toMatch(new RegExp(`const \\[${value}, set\\w+\\] = useState`));
    expect(code.match(/\bpicked\b/g)?.length).toBe(2);
  });
});
