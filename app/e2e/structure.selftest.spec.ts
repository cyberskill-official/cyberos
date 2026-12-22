// Self-test of the structure check (T-UX01-02; plan §6 row 68; e2e/support/structure.ts) and of the page reading of the wording
// check (row 70; e2e/support/wording.ts, whose rules tests/ui/wording.test.ts seeds): a seeded page with the frame, a named
// trail, one title, a sentence of purpose, one primary action and five sections passes; a seeded second primary control and a
// seeded sixth section each make it fail, as do a missing frame, a trail entry named by its kind, a missing primary action
// where the viewer may act, and a primary control without the primary look. A section folded in <details> or in a hidden tab
// does not count. The wording reading leaves out a <details> body (not its summary), a value marked as one the person must
// read, and hidden text, so a fingerprint there passes and the same fingerprint in plain text fails. Runs offline (no app).
import { test, expect, type Page } from "@playwright/test";
import { pageStructure, structureProblems } from "./support/structure";
import { pageWording, wordingProblems } from "./support/wording";

const FRAME = `<header data-app-frame><a href="/">My work</a> <a href="/devices">My workstation</a>
  <form method="post" action="/auth/signout"><button>Sign out</button></form></header>`;
const TRAIL = `<nav aria-label="Trail"><ol><li><a href="/projects/p">Billing pilot</a></li><li><a href="/projects/p/packages/k">Invoice export</a></li></ol></nav>`;
const PRIMARY = `<button class="cs-button" data-variant="primary" data-primary-action>Approve this plan</button>`;
const sections = (n: number) => Array.from({ length: n }, (_, i) => `<section><h2>Part ${i + 1}</h2></section>`).join("");
const seed = (p: Page, { frame = FRAME, trail = TRAIL, body = "" } = {}) =>
  p.setContent(`<!doctype html><html lang="en"><head><title>seeded</title></head><body>${frame}${trail}<main><h1>Invoice export</h1>
    <p data-purpose>One package from plan to accepted delivery.</p>${body}</main></body></html>`);
const problems = async (p: Page, act = true, trail = true) => structureProblems(await pageStructure(p), act, { trail });

test("a seeded screen with frame, trail, title, purpose, one primary action and five sections passes", async ({ page }) => {
  await seed(page, { body: PRIMARY + sections(5) + `<details><summary>More</summary><h2>Folded</h2></details>` });
  expect(await problems(page)).toEqual([]);
});

test("a seeded second primary control fails", async ({ page }) => {
  await seed(page, { body: PRIMARY + `<a class="cs-button" data-variant="primary" data-primary-action href="#">Export the handoff</a>` + sections(2) });
  expect(await problems(page)).toEqual(['2 primary actions: "Approve this plan", "Export the handoff"']);
});

test("a seeded sixth section fails, and one in a hidden tab does not count", async ({ page }) => {
  await seed(page, { body: PRIMARY + sections(6) });
  expect(await problems(page)).toEqual(["6 top-level sections, more than five"]);
  await seed(page, { body: PRIMARY + `<div data-tab-panel>${sections(5)}</div><div data-tab-panel hidden>${sections(3)}</div>` });
  expect(await problems(page)).toEqual([]);
});

test("no primary action where the viewer may act fails; where they may not, none passes", async ({ page }) => {
  await seed(page, { body: sections(1) });
  expect(await problems(page, true)).toEqual(["no primary action where the viewer may act"]);
  expect(await problems(page, false)).toEqual([]);
});

test("a primary control without the primary look, a missing frame and a trail entry named by its kind fail", async ({ page }) => {
  await seed(page, { frame: "<header><a href=\"/\">Home</a></header>", trail: `<nav aria-label="Trail"><a href="/projects/p">Project</a></nav>`,
    body: `<button data-primary-action>Approve this plan</button>` });
  expect(await problems(page)).toEqual(["no frame with My work, My workstation and sign-out", 'trail entry named by its kind: "Project"',
    'primary action "Approve this plan" without the primary button look']);
});

test("a screen under a project without a trail fails; My work, which has none, passes", async ({ page }) => {
  await seed(page, { trail: "", body: PRIMARY });
  expect(await problems(page)).toEqual(["no trail"]);
  expect(await problems(page, true, false)).toEqual([]);
});

test("wording on a page: detail, a marked value and hidden text are left out; the same fingerprint shown plainly fails", async ({ page }) => {
  const FP = "3f2a9c81d0e4b7aa";
  await seed(page, { body: PRIMARY + `<h2>Pairing</h2><p>Your code: <code data-shown-value="pairing code">${FP}</code></p>
    <details><summary>Fingerprint</summary>${FP}</details><p hidden>${FP}</p><button>Save</button>` });
  expect(wordingProblems(await pageWording(page))).toEqual([]);
  await seed(page, { body: `<h2>Revisions (immutable)</h2><p>Fingerprint ${FP}</p><button>Declare</button>` });
  expect(wordingProblems(await pageWording(page))).toEqual(['heading with a parenthesis: "Revisions (immutable)"', 'button named by one word: "Declare"',
    `fingerprint outside detail: "${FP}"`, 'first use of "Fingerprint" is not a link to its help entry']);   // the term rule (T-DAY01-07)
});

// ux01-evidence-nb2 NB-6: an open details shows its body, so a fingerprint in it counts as shown
test("wording on a page: the body of an open details is on screen", async ({ page }) => {
  const FP = "3f2a9c81d0e4b7aa";
  await seed(page, { body: PRIMARY + `<h2>Pairing</h2><details open><summary>Fingerprint</summary>${FP}</details><button>Save the code</button>` });
  expect(wordingProblems(await pageWording(page))).toContain(`fingerprint outside detail: "${FP}"`);
});
