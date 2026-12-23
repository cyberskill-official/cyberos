// J-01 Enter and administer (spec §3 REQ-J01-01, REQ-J01-02, REQ-J01-04; §13): signed-out gate, a signed-in user who is
// not admitted yet, S's resume view listing that user for admission, the projects a user is assigned to, the project
// home and the coverage inventory it links to, and a member's home. S admits the person waiting, the last one in a fresh local
// run: the admission list leaves the refreshed page with its button, and the result is still announced and focused (AC-45, M-1).
import { randomUUID } from "node:crypto";
import { test, expect, openTab, PEOPLE } from "./fixtures";
import { E2E } from "./support/env";

test("J-01 enter and administer", async ({ page, harness }) => {
  const project = await harness.project("J-01 smoke project", ["reviewer"]);

  await harness.signOut();
  await page.goto("/");
  await expect(page.getByText("Sign in to continue.")).toBeVisible();
  await expect(page.getByRole("link", { name: `Sign in with your ${E2E.organizationName} Google account` })).toBeVisible();
  await harness.shot(page, "signed-out");

  await harness.signInAs("pending");
  await page.goto("/");
  // T-UX01-03 (REQ-J01-07 (2)): the waiting statement in place of the queue, and no project list
  await expect(page.getByText("Your account waits for admission by the organization owner.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /Your projects/ })).toHaveCount(0);
  await harness.shot(page, "signed-in-not-admitted");

  await harness.signInAs("approver");
  await page.goto("/");
  // T-UX01-04 (REQ-J01-06): the admission is an item of "your turn", one sentence naming the person
  // the first item's sentence is plain text and its primary button is the one link (ux01-04 review)
  const item = page.locator("ul.app-queue li").filter({ hasText: new RegExp(`^Admit the person waiting: ${PEOPLE.pending.email.replace(/[.]/g, "\\.")} in the organization`) });
  await expect(item.getByRole("link", { name: "Admit the person waiting", exact: true })).toBeVisible();
  await expect(page.getByText(PEOPLE.pending.email).first()).toBeVisible();
  const link = page.getByRole("link", { name: /J-01 smoke project/ }).last();
  await expect(link).toBeVisible();
  await harness.shot(page, "home-resume-view-and-projects");

  await page.goto("/admin");
  const admit = page.getByRole("button", { name: `Admit ${PEOPLE.pending.email}` });
  const a = await harness.act(page, admit);
  await expect(page.getByText(`${PEOPLE.pending.email} admitted.`)).toBeVisible();
  await expect(admit).toHaveCount(0);
  if (E2E.mode === "local") await expect(page.getByText("Nobody is waiting for admission.")).toBeVisible();   // the list is gone
  await harness.focusReturned(page, a, "admit the last waiting person", `${PEOPLE.pending.email} admitted.`);
  await harness.shot(page, "admin-last-waiting-admitted");

  await page.goto(`/projects/${project}`);
  await expect(page.getByRole("heading", { level: 1, name: /J-01 smoke project/ })).toBeVisible();
  // the summary line lists the members; the approver also sees them in the members panel (audit4-F053), both under People and
  // settings since T-UX01-05
  await openTab(page, "Project", "People and settings");
  await expect(page.getByText(`Project approver: ${PEOPLE.approver.email} (you)`)).toContainText(`Members: ${PEOPLE.approver.email}, ${PEOPLE.reviewer.email}`);
  const membersPanel = page.locator("section").filter({ has: page.getByRole("heading", { name: "Members and AI assistance" }) });
  await expect(membersPanel.getByRole("listitem").filter({ hasText: PEOPLE.reviewer.email })).toBeVisible();
  await harness.shot(page, "project-home");

  await openTab(page, "Project", "Coverage");   // a tab of the project (T-UX01-05)
  await expect(page).toHaveURL(new RegExp(`/projects/${project}/coverage$`));
  await expect(page.getByRole("heading", { level: 1, name: /Coverage inventory/ })).toBeVisible();
  await harness.shot(page, "coverage-inventory");

  await harness.signInAs("reviewer");
  await page.goto("/");
  await expect(page.getByRole("link", { name: /J-01 smoke project/ }).last()).toBeVisible();
  await harness.shot(page, "member-home");

  // refused pages answer with their HTTP status (DEC-160): a member without the organization-admin role gets 403 on
  // /admin; a project the person is not a member of answers 404, exactly as one that does not exist (#321 review L-3)
  expect((await page.goto("/admin"))?.status()).toBe(403);
  expect((await page.goto(`/projects/${randomUUID()}`))?.status()).toBe(404);
  await harness.signInAs("developer");
  expect((await page.goto(`/projects/${project}`))?.status()).toBe(404);
  await expect(page.getByText("Not found.")).toBeVisible();
  await harness.shot(page, "refused-pages");
});
