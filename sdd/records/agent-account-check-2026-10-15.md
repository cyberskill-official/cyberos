---
id: REC-AGENT-ACCT-001
kind: check record
date: 2026-10-15
status: record of the agent-account-check (DEC-098, DEC-141) from public documentation; no account created, no setting changed, nothing signed in
derives_from: DEC-098; DEC-141; PRG-558
owner: Stephen Cheng (choice and any spend); Claude (analyst, record)
---

# Agent account check (DEC-098), 2026-10-15

DEC-098 set a separate machine account for coding agents as the target (option B) and kept agents under zintaen (option A) until a check established the seat cost and whether each agent tool can push and open pull requests as that account. DEC-141 asked for the check before the revision v0.8 package. This record is that check. It was done by reading public documentation on 2026-10-15 through a research sub-agent of the analyst session; the analyst did not repeat each lookup. Anything marked inferred or forum-only is not verified, and nothing here was tried against the repository.

## Findings

| Question | Finding | Confidence | Sources |
|---|---|---|---|
| Seat cost of a machine user | A machine user is an ordinary user account: as an organization member, or as an outside collaborator on a private repository, it takes a paid seat. Pricing page on 2026-10-15: Team USD 4 per user per month, Enterprise USD 21, both shown "for the first 12 months" (the price after that was not confirmed). The Terms of Service (effective 2026-04-27, section B.3) allow one free machine account per person, created by a human who accepts the terms for it and used only for automated tasks; the seat in the organization is still billed | confirmed | docs.github.com/en/site-policy/github-terms/github-terms-of-service; docs.github.com/en/billing/reference/github-license-users; github.com/pricing |
| A GitHub App instead | A GitHub App does not take a seat; it acts as `app-name[bot]` with installation tokens | confirmed | docs.github.com/en/apps/creating-github-apps/about-creating-github-apps/deciding-when-to-build-a-github-app |
| Claude Code, local CLI and desktop | Uses the machine's git and gh credentials, so signing git and gh into the machine account makes pushes and pull requests carry it | inferred (no doc says it outright) | code.claude.com/docs/en/github-actions (relies on gh auth) |
| Claude Code, cloud sessions | Two connection methods: the Claude GitHub App through GitHub sign-in, or `/web-setup`, which stores the token `gh auth token` prints and uses it for every repository that token reaches. With gh signed in as the machine account, cloud pushes go out as that account. On Team and Enterprise plans `/web-setup` is hidden until an organization owner turns on Quick setup. Auto-fix replies post as the user's GitHub account. GraphQL is blocked, so pull requests are opened through REST or the Create PR button | connection confirmed; authorship by the machine account inferred | code.claude.com/docs/en/claude-code-on-the-web; code.claude.com/docs/en/web-quickstart; code.claude.com/docs/en/cloud-environments |
| Claude Code GitHub Action | Authenticates as the Claude GitHub App by default (a bot identity); a custom app token or `github_token` can be passed | confirmed | code.claude.com/docs/en/github-actions |
| OpenAI Codex | Cloud Codex connects through the ChatGPT Codex Connector GitHub App (reviews post as chatgpt-codex-connector); no doc says who authors cloud pull requests or whether another GitHub account can be linked. Codex CLI runs locally and likely uses the machine's git and gh | authorship not found; CLI inferred | learn.chatgpt.com/docs/third-party/github; learn.chatgpt.com/docs/cloud.md |
| Cursor | The desktop agent is local and likely uses the machine's git and gh. Cloud agents push through the Cursor GitHub App; interactive cloud pull requests open under the user's linked GitHub account, automations and service accounts as cursor[bot]; one user report says a second linked account leaked the primary account into commits, with no fix posted | forum only, not official docs | forum.cursor.com threads 168503 and 139385 |
| Would zintaen's approval count | Authors cannot approve their own pull requests; an approval from someone with write access counts. So a pull request opened by a machine user or an App bot can be approved by zintaen and meets a one-approval rule. If "require approval of the most recent reviewable push" is on and zintaen pushes to the agent's branch, someone else must approve that push | confirmed | docs.github.com/en/pull-requests/collaborating-with-pull-requests/reviewing-changes-in-pull-requests/approving-a-pull-request-with-required-reviews; docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches |

## What this means for CyberOS

The tools in use here are Claude Code in local and desktop sessions, Remote Control on Stephen's Mac, and claude.ai/code cloud sessions (standing section 3). A machine user fits all three: local sessions by signing git and gh into it, cloud sessions through `/web-setup` once an owner turns on Quick setup, which is a settings change needing its own DEC row (DEC-122). It costs one seat, USD 4 a month on Team at the price shown, which is spend beyond standing section 4 and needs its own decision. A GitHub App costs nothing but does not cover interactive local or cloud sessions without a self-built token path the tools do not document.

Two consequences for the CyberOS rules if B is chosen. First, review-evidence and sdd.toml: the machine account would not be in `approval_optional_authors`, so its pull requests need a listed approver (zintaen or cyberskill-demo, DEC-099), which is the separation DEC-098 wanted; C-37's "work reaches impl/first-wave only through pull requests opened by Stephen" and ADR-007 Decision 2 are restated in v0.8 (manifest section 1, DEC-098 paragraph). Second, under DEC-117 only zintaen and cyberskill-demo hold push until the v0.8 code-owner rule is active, so giving the machine account Write needs its own decision, or the account waits for that rule.

Not verified by this check: that a cloud session configured through `/web-setup` with the machine account's token authors the pull request as that account (the Create PR button may still act as the signed-in claude.ai user's GitHub identity), and the price after the first 12 months.
