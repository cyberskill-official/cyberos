---
id: BASELINE-REVIEW-2026-09-30
subject: BASELINE-SDD-001
subject_version: 0.1
subject_sha256: f795a786fb0bd77747afa9b46357afd469cd9b8fbb48712f0b02602f9e7afad6
status: advisory
verdict: AMEND_FIRST
reviewer: Grok 4.7 (Cursor)
reviewed: 2026-09-30
---

# Independent review of CyberOS Product Baseline v0.1

Advisory only. This file does not accept the baseline, replace it, or authorize implementation, spending, provisioning, push, merge, or deployment. The single working proposal remains `docs/product/baseline.md` at v0.1, pending approval.

## A. Review identity

| Item | Record |
|---|---|
| Reviewer | Grok 4.7 in Cursor. The runtime did not expose a reasoning-effort setting. |
| Date | 30 September 2026 |
| File | `docs/product/baseline.md`, untracked working tree, 462 lines, local timestamp 13:30 |
| SHA-256 | `f795a786fb0bd77747afa9b46357afd469cd9b8fbb48712f0b02602f9e7afad6` — computed with `shasum -a 256` and identical to the expected digest |
| Status read | `pending-approval`. Frontmatter `reviewed: 2026-09-30` is the proposal’s own review date. |

Supermemory was unavailable (not authenticated), so this review uses the file and the sources below.

**Seminar.** The deck is Slidev 53, 19 slides, at [seminar-sdd](https://ubt-global-software.github.io/seminar-sdd/overview). Direct HTTP to `/5`, `/overview`, and `/notes` returns **404** with the application shell (SHA-256 `92b8d187…`). The browser still renders those routes. The cited slide-5 digest `33d37759b04f534b527bfe9063ee1e4a483de39ce228c5243eecc054b1f527f2` matches the published module `assets/md-DEFOkE4d.js`, which is the compiled slide, not the URL body. Speaker notes were read from the rendered overview on 30 September 2026. The underlying lesson and demo were not available; the baseline already says that, and nothing here infers them.

Published notes support these as SDD teaching points: versioned intent and measurable acceptance; Böckeler’s three levels (spec-first, spec-anchored, spec-as-source), with the level coming from practice; constitution through verify, clarification as the spec-phase exit, and lessons returning only as proposed constitution changes; tasks bounded by files and a proving command; evidence tied to the commit under review. Slide 5’s on-slide text attributes the three levels to Birgitta Böckeler, then Thoughtworks, on martinfowler.com (October 2025). A public extract of [that article](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html) matches those definitions, including spec-as-source as the spec remaining the file humans edit. The full article was not read line by line.

The same notes label the following as **this team’s proposals**: spec-anchored as “our default,” with spec-as-source described as fitting narrow, standard domains; a designer lane; one pull request per task; docs as a fifth step; Jira/spec triage; a light path that skips phases; CODEOWNERS and branch protection that locks merge. Slide 11 says neither Spec Kit nor OpenSpec does that enforcement. Slide 18 says “No tool decision needed.”

**Toolkit pins, checked 30 September 2026.**

- Spec Kit `2c0a57ab` is `main` at that moment, version `1.0.14.dev0`, commit time 2026-09-29T16:06:07Z. Latest GitHub release is **v1.0.13** (2026-09-29T12:55:06Z). The pin is four commits ahead of that tag. `templates/commands/converge.md` at the pin appends a convergence section to `tasks.md` and forbids rewriting tasks or editing application code. Integrations document Cursor (`cursor-agent`) and Claude Code, multi-install limits, and `--force` overwriting modified files. The constitution command targets `.specify/memory/constitution.md`.
- OpenSpec `c879d13d` is `main`, commit 2026-09-29T21:42:57Z. `package.json` still says `1.13.2`, but GitHub release **v1.13.2** points at `db230978` (2026-09-23), 38 commits earlier. Those 38 commits change `src/core/archive.ts` and the archive skills. At the pin, `docs/commands.md` says `/opsx:verify` does not block archive, incomplete tasks warn rather than stop archival, and sync parses `ADDED` / `MODIFIED` / `REMOVED` / `RENAMED` into main specs. `docs/team-workflow.md` says OpenSpec does not operate Git. `docs/commands.md` was not in the release-to-pin diff list; archive **code** was. Neither version was executed.

**Current vendor docs, unpinned, fetched 30 September 2026.**

- [LM Studio authentication](https://lmstudio.ai/docs/developer/core/authentication): tokens exist from 0.4.0; authentication is off by default. The server can listen on localhost or the network.
- [Ollama authentication](https://docs.ollama.com/api/authentication): `localhost:11434` has no authentication; a signed-in local server can call cloud models such as `gpt-oss:120b-cloud`.
- [Ollama OpenAI](https://docs.ollama.com/api/openai-compatibility) and [Anthropic](https://docs.ollama.com/api/anthropic-compatibility) compatibility: partial APIs, ignored local keys, model-defined effort names, stateless cloud Responses, and cloud models through a signed-in local server.
- [Cursor API keys](https://cursor.com/help/models-and-usage/api-keys): custom keys are limited to chat; requests are routed through Cursor’s backend for prompt building; Cursor’s zero-data-retention policy does not apply to those keys. The page does not establish arbitrary local-model support.
- [Claude Code LLM gateways](https://code.claude.com/docs/en/llm-gateway): the fetched page describes gateway credentials, usage attribution, cost controls, and provider switching. It does not itself say that an endpoint change preserves behavior. A saved claude.ai login can still carry that login’s billing.

## B. Advisory verdict

**AMEND_FIRST.**

U-01 through U-05 can stay as selected directions. The text should gain one observable rule for own-contribution review before a human accepts v0.1. Two further rules should be fixed before Gate 1. They constrain U-03 and U-05; they do not replace those selections. No implementation, spend, or deployment is implied.

## C. Findings

### BA-R1 — Gate 2 own-contribution review has no observable trigger

**Severity:** High. **Deadline:** before baseline acceptance. **Confidence:** high that the trigger is unspecified; high that AC-10 is mandatory if v0.1 is accepted.

**Where:** D-006, Gate 2 in §4, AC-10.

> Another project member's review is required for approver-implemented work.

Gate 1 can use GUI authorship: the product records who edited the specification and plan. Gate 2 cannot. Coding stays outside SDD (D-001), and the result form in AC-15 records the package, criteria, evidence, and attachments. It does not record which human operated the external agent or produced the patch. “Approver-implemented” is then a label someone may omit.

**Consequence:** AC-10’s second half cannot be demonstrated. An approver can accept agent-produced work without the required review, or every submission stalls because nobody can tell whether the review applies.

**Minimum correction:** Define the trigger in the baseline. Recommended rule: Gate 1 requires another member’s review of the exact package when the approver edited that exact content. Gate 2 requires the submission to name the human operator or operators; the review is required when the approver is among them; a submission without that field is incomplete. An agent name does not replace the human operator.

**Decision left in place:** D-006 and the two gates. This makes D-006 testable.

### BA-R2 — Regeneration can still hide a second source of behavior

**Severity:** Medium. **Deadline:** before Gate 1, in the proof-slice plan. **Confidence:** high that the authority rule is missing; medium that a later plan would fill it badly if the baseline stays silent.

**Where:** §5, D-010, the change table in §4, AC-32 and AC-33. This is the remaining gap after F14, F15, and F16. Those findings’ repair, clean-workspace, and non-determinism rules can stand.

> The authoritative input is a versioned specification set, potentially including … declared generation/build inputs.

“Potentially” leaves the recipe, prompt version, and model profile outside the Gate 1 package unless a later plan chooses otherwise. D-008 renews approval for specification, plan, and task edits. A recipe change can change the slice without matching that list. The same section says plans are derived and also audit subjects, while D-010 still calls specifications and plans authoritative. AC-32 requires “independent” checks and warns that one generator can write both code and tests, without defining independence.

**Consequence:** The proof can pass while behavior still depends on an unapproved prompt, a hand-kept plan, or tests written in the same pass as the code. That is spec-anchored practice under a spec-as-source label for the slice.

**Minimum correction:** Before Gate 1, state all three of the following. The approved generation inputs are the specification set, the policy and ADR hashes, the recipe and prompt version, the profile, and the dependency pins. A behavior-affecting change to recipe, prompt, or profile renews Gate 1; a retry that changes none of them does not. Regenerated plan or task text that preserves approved behavior is a new derived snapshot; adopting it as the approved plan is a Gate 1 revision; a behavior difference from the approved specification fails the proof until the source is revised and Gate 1 is renewed. Independent checks come from a different authoring pass than the candidate, and a failure stays open if the only edit is to make the tests match the code.

**Decision left in place:** U-05. Staging, the coverage inventory, and the ban on calling the whole product Spec-as-Source early already match the seminar’s warning that spec-as-source was described for narrow domains. Böckeler’s definition — humans edit the spec, and the code is regenerated — is what the slice must prove. U-05 stays as selected.

### BA-R3 — A localhost route can still leave the machine or accept anonymous local calls

**Severity:** Medium. **Deadline:** before Gate 1, and tested before the route is enabled. **Confidence:** high on the vendor facts; medium that the current sentences already intend this and only need a pass/fail rule.

**Where:** §8 local-model section, D-022, AC-27. F09’s ban on silent cloud or other-device fallback can stand. AC-27 already requires checking the real route and forbids silent fallback.

> Ollama documents an unauthenticated local API and can route requests to cloud models. Verify the actual loaded model, route and data egress rather than labeling all localhost requests local-only.

Current Ollama docs show a stronger case than a silent product fallback: `http://localhost:11434` has no authentication, and a signed-in server accepts a cloud model name on that same URL. LM Studio serves localhost or the LAN, and API-token checks are optional and off until enabled. AC-27’s “authenticated pairing” and “local-token handling” refer to the CyberOS device bridge. They do not require the connector to reject an open LAN listener or a cloud model selected through localhost. D-022’s 30-day retention rule is about external providers. Workstation runtime logs are a separate copy of prompts.

**Consequence:** A profile labeled local can send specification text to an Ollama cloud model, or any process on the machine or LAN can call an open runtime. Pilot prompts can remain on the laptop with no stated retention.

**Minimum correction:** A local-only profile may dispatch only after the connector observes a loopback endpoint, a runtime token where that runtime supports one, and a model route classified as local. An observed cloud route, a non-loopback bind, or an unknown route is refused. The operating plan states retention for workstation prompt logs, or records an explicit exception, before the route is enabled.

**Decision left in place:** U-03. Workstations now, shared host later. This is a constraint on the selected route. API compatibility remains short of interoperability, which §8 already says and which these docs support.

### BA-R4 — The OpenSpec pin is labeled as release 1.13.2

**Severity:** Low. **Deadline:** before baseline acceptance, because §12 will otherwise become the accepted evidence record. **Confidence:** high.

**Where:** §12 research pins.

> `Fission-AI/OpenSpec@c879d13d…`, commit 2026-09-29T21:42:57Z, source package `1.13.2`.

The version field at that commit is `1.13.2`. The v1.13.2 release tag is an earlier commit, and archive implementation files changed afterward. Spec Kit’s pin is accurately described as `1.0.14.dev0`, and it matches `main` on the review date while sitting ahead of release v1.0.13.

**Consequence:** A later compatibility matrix can test the published npm package and believe it is the cited archive behavior.

**Minimum correction:** Say that `c879d13d` carries version field `1.13.2` and is 38 commits after release tag v1.13.2 (`db230978`). Cited command docs were read at the pin; archive code differs from the release; neither was executed.

**Decision affected:** none.

**§11 overall.** F01–F08, F10–F13, and F16–F17 are reflected in the current requirements or are explicitly left as unrun validation. They are not reopened here. F11’s effort and recovery risk remains an accepted planning risk under the selected scope.

**No material issue found** in the four adapter combinations, the export-only boundary, fail-closed disablement, or the separation of toolkit status from Gate 1 and Gate 2. Those requirements match the pinned command behavior: Spec Kit `converge` appends tasks; OpenSpec archive/sync can rewrite specs; verify does not block archive. **No material issue found** in the portable-record contract for switching agents: decisions, evidence, and identifiers stay in SDD, while proprietary chat and hosted workspace state are stated to be non-transferable. **No material issue found** in the two-gate departure from the seminar’s per-phase approvals and GitHub merge lock; §4 states that difference, and slide 11 calls the GitHub control a team proposal.

## D. Amendment table

| Current wording | Proposed replacement | Rationale | Existing decision |
|---|---|---|---|
| “Another project member's review is required for approver-implemented work.” (§4, AC-10) | “Gate 1 requires another member’s review of the exact package when the approver edited that exact content. Gate 2 requires the submission to name the human operator(s). That review is required when the approver is named. A missing operator field blocks acceptance. An agent identifier is not an operator.” | Makes D-006 observable while implementation stays external. | D-006, AC-10. Gates unchanged. |
| “potentially including … declared generation/build inputs.” (§5) | “The approved generation inputs include the specification set, policy/ADR hashes, recipe and prompt version, profile, and dependency pins. A behavior-affecting change to those inputs renews Gate 1. Derived plan/task text that preserves approved behavior does not replace the approved package. Independent checks are authored in a separate pass from the candidate.” | Closes the hidden-source gap before the proof slice is approved. | U-05 stays. Mechanics only. |
| “Verify the actual loaded model, route and data egress rather than labeling all localhost requests local-only.” (§8) | “Dispatch a local-only profile only when the connector observes a loopback endpoint, a runtime token where supported, and a local model route. Refuse a cloud route, a non-loopback bind, or an unknown route. Workstation prompt logs are outside the provider 30-day rule; name their retention or an explicit exception before enabling the route.” | Turns the vendor facts already cited into a pass/fail rule. | U-03 stays. Route constraint only. |
| “source package `1.13.2`” for OpenSpec `c879d13d` (§12) | “`package.json` version `1.13.2` at `c879d13d`; GitHub release v1.13.2 is `db230978` (2026-09-23), 38 commits earlier, with later archive-code changes. Docs cited here were read at `c879d13d`.” | Keeps the evidence pin from being mistaken for the release artifact. | None. |

## E. Missing decisions

Ranked by impact. These are not decided here.

1. **BA-R1 trigger (blocks acceptance).** Options: (A) review whenever the submitter is the approver; (B) review only when an operator list includes the approver, and the field is mandatory; (C) review every pilot delivery. **A** over-triggers when the approver files someone else’s work. **C** expands D-006. **Recommendation: B**, with Gate 1 tied to any recorded approver edit of the exact package.

2. **Which generation inputs renew Gate 1 (before Gate 1).** Options: treat recipe, prompt, and profile as part of the approved package, or allow them to change with a new proof and Gate 2 only. **Recommendation:** behavior-affecting input changes renew Gate 1, as in the BA-R2 wording. The slice boundary, percentage, and date can wait for the engineering plan, which §10 already assigns.

3. **Workstation log retention (before the route is enabled).** Options: apply a local retention limit, accept an explicit exception for user-operated machines, or forbid disk logging of prompts. **Recommendation:** an explicit exception or a named limit in the operating plan, recorded before enablement. D-022 continues to govern external providers.

Framework, physical schema, bridge transport, regions, plans, roster, budget numbers, and the shared-host date are already assigned to engineering or later authorization. They do not need new product scope.

**One question, because BA-R1 blocks acceptance:**

Which Gate 2 rule should be written into v0.1 — **A**, review whenever the submitter is the approver; **B**, mandatory human-operator names, with review when the approver is named; or **C**, review every pilot delivery? Recommendation: **B**.

## F. Validation

**Done in this review:** hash verification; full read of v0.1; seminar overview, on-slide text, and speaker notes; pinned Spec Kit converge, persistence, integrations, and constitution command; pinned OpenSpec concepts, workflows, commands, schema, supported-tools, team workflow, and customization docs; release-tag comparison for both repositories; current LM Studio, Ollama, Cursor, and Claude gateway pages as cited above.

**Not run, and still required before the claims they support:** application tests; AC-01–33; V01–V12; four-way adapter fixtures; Spec Kit or OpenSpec install, converge, sync, or archive; contract tests; migrations; LM Studio or Ollama pairing; capability and egress checks; model evaluation; Cursor or Claude handoff; regeneration, repair, or clean-workspace proof; recovery drill against the one-hour and four-hour targets; authority handover; independent second-person execution audit. The baseline already says these have not run. This review does not change that.

A passing fixture suite would still leave pilot acceptance dependent on real Gate 1, Gate 2, and the named slice proof.

## G. Requirements that should stay

Keep the pending-approval status until an explicit baseline decision. Keep the single v0.1 document through discovery. Keep GUI-first delivery, external coding and test execution, the Vercel and Supabase stack with Google work-account sign-in, admission separate from membership, and Stephen’s organization control of policy, budgets, and the approved catalog. Keep project approvers inside those limits, both human gates, own-contribution review, exact-subject evidence, no waivers, revision and supersession, and pause that does not pretend to stop an external tool. Keep manual return of external results, isolated previews, provenance on the one-time seed load, and the one-hour loss and four-hour restoration targets as demonstration requirements. Keep native-core SDD with Spec Kit and OpenSpec optional, default off, and limited to export and diagnostics. Keep agent and provider independence, workstation inference now, and the shared host as a later scoped plan. Keep staged Spec-as-Source: specifications govern from the first GUI, one named slice is proved before pilot use, transitional code stays visible, and the whole product is not labeled Spec-as-Source from that slice.
