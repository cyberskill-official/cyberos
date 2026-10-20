// J-01 Enter and administer (spec §3 REQ-J01-01, REQ-J01-02, REQ-J01-04; §13): signed-out gate, a signed-in user who is
// not admitted yet, S's resume view listing that user for admission, the projects a user is assigned to, the project
// home and the coverage inventory it links to, and a member's home.
import { test, expect, PEOPLE } from "./fixtures";

test("J-01 enter and administer", async ({ page, harness }) => {
  const project = await harness.project("J-01 smoke project", ["reviewer"]);

  await harness.signOut();
  await page.goto("/");
  await expect(page.getByText("Sign in to continue.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in with your CyberSkill Google account" })).toBeVisible();
  await harness.shot(page, "signed-out");

  await harness.signInAs("pending");
  await page.goto("/");
  await expect(page.getByText("signed in but not yet admitted")).toBeVisible();
  await expect(page.getByText("No projects assigned.")).toBeVisible();
  await harness.shot(page, "signed-in-not-admitted");

  await harness.signInAs("approver");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Admission (organization)" })).toBeVisible();
  await expect(page.getByText(PEOPLE.pending.email).first()).toBeVisible();
  const link = page.getByRole("link", { name: /J-01 smoke project/ }).last();
  await expect(link).toBeVisible();
  await harness.shot(page, "home-resume-view-and-projects");

  await page.goto(`/projects/${project}`);
  await expect(page.getByRole("heading", { level: 1, name: /J-01 smoke project/ })).toBeVisible();
  // the summary line lists the members; the approver also sees them in the members panel (audit4-F053)
  await expect(page.getByText(`Approver: ${PEOPLE.approver.email} (you)`)).toContainText(`Members: ${PEOPLE.approver.email}, ${PEOPLE.reviewer.email}`);
  await expect(page.getByRole("listitem").filter({ hasText: PEOPLE.reviewer.email })).toBeVisible();
  await harness.shot(page, "project-home");

  await page.getByRole("link", { name: "Coverage inventory" }).click();
  await expect(page).toHaveURL(new RegExp(`/projects/${project}/coverage$`));
  await expect(page.getByRole("heading", { level: 1, name: /Coverage inventory/ })).toBeVisible();
  await harness.shot(page, "coverage-inventory");

  await harness.signInAs("reviewer");
  await page.goto("/");
  await expect(page.getByRole("link", { name: /J-01 smoke project/ }).last()).toBeVisible();
  await harness.shot(page, "member-home");
});
