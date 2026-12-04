---
id: REV-SDD-027
title: Revision v0.27 - change manifest (the foundation package: channels, notes, entitlement, the install contract, the agent account, the approval inbox and the runner; baselines v0.8 and v0.9 stated)
date: 2026-12-04
status: package candidate 8, review rounds 1 to 7 answered (§7), nothing of medium or higher open; ready for Gate 1; not approved
derives_from: DEC-379 (batch 8), DEC-380 (baseline v0.8 accepted, D-067 to D-074, proposals 1 to 13), DEC-381 (Stephen's directions on working through CyberOS), DEC-382 (batch 9), DEC-383 (baseline v0.9 accepted, D-075 to D-077, proposals 1 to 8), DEC-359 (ordered lists, no dates)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/settle-god02-questions-2026-12-04
---

# Revision v0.27 - what baselines v0.8 and v0.9 settle for the foundation

Baseline v0.8 (DEC-380) named CyberOS's delivery and access channels, gave people a way to send module-improvement notes back to a module's origin, made every module but the core need a signed entitlement file, let S turn on an update check and an entitlement fetch, and gave every module's repository part one install contract. Baseline v0.9 (DEC-383) let agents work through CyberOS under an agent account, brought every stop to a person through one approval inbox, and declared a runner contract for hosts the organization runs. This revision states both for the product and plans their build, so `spec-debt-DEC-379` and `spec-debt-DEC-382` are resolved by it. It does not carry D-073 (every version number in the form `yyyy.m.n`), which the calver revision brings, or D-074 (EVOLVE's scopes), which the EVOLVE revision brings; that revision, after this one, also carries EVOLVE's application part and plans the first release, as DEC-342 answer 1 gave to v0.27 before DEC-380 restated the order.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.23; derives_from names baseline v0.9 (DEC-383) extending v0.8 (DEC-380); custody names their tags. §2: the external-agent row qualified; six matrix rows added (pairing and revoking credentials, S's switches, an agent account's rights, granting a request, a runner's caps and stop switch, notes). §15: AC-01, AC-DIST-01, AC-DIST-07, AC-MOD-02 and AC-MOD-03 qualified; AC-DIST-06's EVOLVE reference restated; AC-CH-01 to 04, AC-NOTE-01, AC-ENT-01 to 03, AC-UPD-01, AC-INST-01, AC-AGT-01, AC-INB-01, AC-RUN-01, AC-90 and AC-91 added. §16: the "Decided for SPEC v0.23" paragraph. §17: one traceability row. §18: REQ-DIST-08, REQ-DIST-10 and REQ-DIST-12 qualified. §24: the intro, REQ-MOD-01 (LUMI), REQ-MOD-02 to 05 and REQ-MOD-10 qualified or restated. §26: REQ-GOD-02 and REQ-GOD-05 qualified. New §27 (REQ-CH-01 to 09), §28 (REQ-NOTE-01 to 04), §29 (REQ-ENT-01 to 07, REQ-UPD-01 to 03), §30 (REQ-INST-01 to 03), §31 (REQ-AGT-01 to 03, REQ-INB-01 to 07, REQ-RUN-01 to 08) | DEC-379 to DEC-383 |
| `sdd/plan/plan.md` | version 0.28 (derives from spec v0.23, baseline v0.9). §1: the order of the v0.27 packages. §2: three rows. §6: rows MOD-01 and MOD-06 restated for the EVOLVE revision; rows CH-01 to 04, NOTE-01, ENT-01 to 03, UPD-01, INST-01, AGT-01, INB-01, RUN-01, 90 and 91 added. New §25 (access surface), §26 (notes), §27 (entitlement), §28 (install contract), §29 (working through CyberOS) | §2 |
| `sdd/plan/adr/ADR-017-access-channels.md` | new, proposed | D-067, D-068 |
| `sdd/plan/adr/ADR-018-entitlement.md` | new, proposed | D-070, D-071 |
| `sdd/plan/adr/ADR-019-agent-account-inbox-runner.md` | new, proposed; qualifies ADR-016 point 1a's reading for a service user (point 1) | D-075 to D-077 |
| `sdd/plan/adr/ADR-009-self-hosted-distribution.md` | point 5 qualified: the two requests S turns on, their addresses as configuration | D-071 |
| `sdd/tasks/tasks.md` | version 0.28. §1 row "v0.27 package". T-MOD01-07's row restated for the EVOLVE revision. New §35 SDD-CH-01 (T-CH01-01 to -06), §36 SDD-AGT-01 (T-AGT01-01 to -04), §37 SDD-RUN-01 (T-RUN01-01 to -04), §38 SDD-ENT-01 (T-ENT01-01 to -05), §39 SDD-NOTE-01 (T-NOTE01-01, -02), §40 SDD-INST-01 (T-INST01-01), each with its authorization sentence and phase close | §2 |

Not changed: `sdd/constitution.md`, `sdd/plan/architecture.md`, ADR-001 to ADR-008 and ADR-010 to ADR-016 (ADR-019 point 1 states the one reading of ADR-016 point 1a it replaces for an agent account that is a member), the baselines, `app/**`, `sdd/tools/**`, and every requirement, criterion, plan row and task not named above. Each changed passage carries the mark "SPEC v0.23", "plan v0.28", "tasks v0.28" or "revision v0.27".

## 2. Each item, what the text now says, and where

1. The channels and the access surface (D-067, D-068; DEC-379 C1 A, C2 widened, C3 A; v0.8 proposals 1, 2, 12, 13). Spec §27, AC-CH-01 to 04, AC-90; plan §25; ADR-017; tasks §35. One API under `/api/v1`; the CLI, local MCP and remote MCP call it; a paired credential with its person's rights only, 90 days at most, revocable, never logged, never approving; tools declared per module; remote MCP off until S turns it on, signed in through the person's own browser session.
2. Module-improvement notes (D-069; N1 A to N3 A; v0.8 proposal 3). Spec §28, AC-NOTE-01; plan §26; tasks §39. A core record kind; sent only by a person after a preview; the installation itself makes no request to the origin.
3. Entitlement, the fetch and the update notice (D-070, D-071; E1 A to E6 A; v0.8 proposals 4, 5, 8 to 11). Spec §29, AC-ENT-01 to 03, AC-UPD-01, AC-90; plan §27; ADR-018; tasks §38. REQ-MOD-03, REQ-MOD-04 and REQ-GOD-05 qualified; REQ-DIST-08, REQ-DIST-10, REQ-DIST-12, AC-DIST-01 and AC-DIST-07 qualified.
4. The install contract (D-072; DEC-371 (1), (2)). Spec §30, AC-INST-01; plan §28; tasks §40. The criteria D-072 left to this revision are REQ-INST-03 and AC-INST-01; the "never logged" criterion is REQ-CH-08 and AC-CH-04.
5. Working through CyberOS (D-075 to D-077; DEC-382 every item A; v0.9 proposals 1 to 8). Spec §31, AC-AGT-01, AC-INB-01, AC-RUN-01, AC-91; plan §29; ADR-019; tasks §36, §37. REQ-GOD-02 qualified for an agent account that is a member.
6. LUMI (DEC-382 L1 A). Spec REQ-MOD-01's appended sentence; nothing else about LUMI, and no work on it.
7. The EVOLVE revision's place (DEC-380 §7). Every live sentence that said EVOLVE or the first release comes "by revision v0.27" now says "the EVOLVE revision after revision v0.27": spec REQ-SCOPE-04, §24 intro, REQ-MOD-02, REQ-MOD-10, REQ-DIST-03's list and AC-DIST-06, REQ-DIST-12; plan §6 rows MOD-01 and MOD-06 and §22's sentence on AC-MOD-06; tasks T-MOD01-01's `evolve` entry and T-MOD01-07. Earlier "Decided for SPEC v0.18" paragraphs stay as the record of what that version said.

## 3. Choices that are the analyst's

Each is marked (P) in the text and open to Stephen at Gate 1; the five that most change the build or touch an accepted risk are put as questions in §6.

1. The `cyos_pat_` prefix and the MCP authorization flow with the installation as its own authorization server (REQ-CH-03, REQ-CH-04; ADR-017 points 1, 6).
2. The approval routes declared in the module declaration, refusing any bearer with `approval_needs_session` (ADR-017 point 4), and S's acts that make or widen authority, session-only (REQ-CH-06; Gate 1 question Q-e).
3. A project's notes readable by its current members only, S reading them only as a member, since a note may hold project content until its preview; the kit writing notes under `sdd/records/notes/` (REQ-NOTE-01).
4. The entitlement file's form (Ed25519 over canonical JSON, the kit's algorithm), its check in application code, and `is_entitled` folded into `is_module_on` (ADR-018 points 1 to 3); the code `entitlement_missing` (REQ-ENT-04).
5. The upgrade that brings entitlement making the id first and waiting for a file or the operator's choice (REQ-ENT-06).
6. Work items as the unit a runner takes, with a 15-minute lease renewed every minute; the stop switch set by S or a project's approver and cleared by S only (REQ-RUN-07).
7. `cyberos runner` in the CLI package as the reference runner (REQ-RUN-08).
8. A grant holding only for the subject digest it names, the digest defined per kind (REQ-INB-03; ADR-019 point 3).
9. The entitlement's own refusal for any module not entitled, the accepted files and signers excepted from GOD change and delete, the key fingerprint per file and per release, a module on only when S switched it on after the last lapse (derived, nothing written), and S's export open for any module not entitled (REQ-ENT-03 to REQ-ENT-05; ADR-018 points 2 to 5a).
10. S confirming the provider's own limit on a runner's key is no higher than its daily cap before enabling its profile, which keeps R-64's residual (REQ-RUN-04); Gate 1 question Q-d.
11. Approval functions taking a `p_channel` argument the request reader sets and refusing any channel but `session` (service role and ADR-008's catalog unchanged; the check rests on the application's reader), and a two-argument `is_current_god` false for the `paired` channel, called by every route-reachable function, the one-argument form kept for triggers and jobs, both codes lifted only by a used GOD act (ADR-017 points 2, 4); pairing in two steps, approval in the session and a single-use code redeemed for the credential (point 2); bearer reads through actor-taking functions (point 1); the CLI login by a one-time code with PKCE (point 5); remote MCP credentials ended by S's switch, exact redirect URIs and PKCE required (points 2, 6).
12. An agent account accepted by `is_current_member` in place of admission, its memberships ended when it is retired (ADR-019 point 1); one runner per agent account, a runner's AI profile named on it, and allowances from granted spending requests (point 4); the rules of §31 settable aside by a GOD act for a customer's GOD-holding agent account (REQ-AGT-03).
13. The CLI package in `app/cli/`, beside the installer.

## 4. Order (no dates; DEC-359)

1. SDD-CH-01's T-CH01-01 (the request reader and the approval routes), after SDD-GOD-02's T-GOD02-02.
2. SDD-AGT-01 (agent account, approval inbox), beside the rest of SDD-CH-01 (tools, CLI, local MCP, remote MCP).
3. SDD-RUN-01 (runner contract and reference runner). A runner host for CyberSkill is a separate spending approval.
4. SDD-ENT-01 (after T-CH01-01 and T-CH01-03), SDD-NOTE-01 (its application part after T-CH01-03, its kit part with no dependency) and SDD-INST-01 (no dependency), in any order.
5. Daily work moves over to CyberOS, the local CLI kept as fallback (analyst-handoff-7's order; a practice, not a task).

## 5. Open items this revision names

- `entitlement-issuer` (owner Stephen): the signing tool, the offline key and the fetch endpoint, in CyberSkill's own repository, under their own approval. A release that brings entitlement waits for it.
- `runner-host-spending` (owner Stephen): the host CyberSkill's own runner runs on, a spending approval (DEC-066).
- Still open from before: `calver-revision`, `v027-evolve-directions` (now the EVOLVE revision's), `mod01-publish-event-grant`.

## 6. Gate 1 questions, each with the recommended answer the text already carries

- **Q-a. Which release carries this revision's work (v0.8 proposal 13).** A (recommended, REQ-CH-09): SDD's first release, and the new criteria join AC-MOD-06; the release that brings entitlement is then the first, so no customer installation goes through REQ-ENT-06's change from a release without it (CyberSkill's own installation, run from main, goes through it as REQ-ENT-06 provides). B: a later release; the first release ships sooner, and every installation of it later goes through that change.
- **Q-b. Who grants the new kinds of request in a customer installation (DEC-382 I2 A left the names of the rules).** A (recommended, REQ-INB-04): S for spending, a database push and a tag or a release; the project's approver for a change to approved text, an unsettled choice and a refused action on that project, S where no project is named and for the constitution. B: S for every new kind; simpler, but it takes project-level choices away from the approver.
- **Q-c. The agent account's rights on a project (D-075's "as few as its work needs").** A (recommended, REQ-AGT-02): the member's rights, never approver, evidence reviewer or a counted reviewer. B: a narrower agent role with a per-project list of permitted acts; finer, but a new role in every permission check.
- **Q-d. How the runner's spending residual is kept (v0.9 R-64, "up to the daily cap").** CyberOS never sees the runner's AI key, so only a limit the provider enforces bounds what a runner that ignores its caps can spend. A (recommended, REQ-RUN-04): S confirms the provider's own limit on that key is no higher than the runner's daily cap before enabling its profile; R-64 holds as accepted, but where a provider offers only a monthly limit, the runner's month is capped at one day's cap. B: the provider's limit no higher than the monthly cap; a runner's month is not cut short, but R-64's residual becomes "up to the monthly cap", a departure from the accepted baseline.

- **Q-e. Which of S's own acts a paired credential may carry.** Baseline v0.8 gives a paired credential its person's rights, so S's credential could register an identity and receive its credential, grant GOD, raise a runner's caps or turn remote MCP on, each widening authority, if an agent holding it is misled (R-57). A (recommended, REQ-CH-06): those acts are session-only, like approvals; S does everything else through the CLI and MCP. B: S's credential carries all of S's rights, as the baseline's words allow; fewer browser steps, more for R-57 to reach.

## 7. Review rounds

Round 1 (independent reviewer, candidate 1 at 94bb80b0f): 4 high, 14 medium, 8 low. Answered in candidate 2: H1 (the entitlement's own code at the guard, trigger, jobs and switch, the files excepted from GOD change and delete), H2 (installing a file records the switch off for modules not entitled before), H3 (key fingerprint stored and required; verification before every install; service role only), H4 (S confirms the provider limit, keeping R-64), M1 (REQ-SCOPE-02, REQ-SCOPE-04, §19 intro, §26 intro qualified), M2 (REQ-UPD-03 reworded; REQ-DAY-06, plan §12, rows DIST-06 and DIST-07, ADR-009 point 5, AC-DIST-06 qualified; addresses as configuration), M3 (`is_current_member` for agent accounts; REQ-AI-08, REQ-KEY-06 qualified), M4 (bearer reads through actor-taking functions), M5 (session setting required by the approval functions; `is_current_god` false under a paired credential), M6 (remote MCP credentials ended by the switch; exact redirects, PKCE; `mcp_clients.sql`), M7 (one-time code with PKCE), M8 (one runner per agent account, allowances, profile, caps required), M9 (`module_status`; the export exception stated), M10 (CH-03 split), M11 (order aligned), M12 (baseline criteria restored, additions marked), M13 (outcome mapped), M14 (REQ-DIST-03, AC-DIST-06, row DIST-06; CLI in `app/cli/`), and every low.

Round 2 (candidate 2 at 3e9fe94ee): H1 and M13 still open; new N1 (high), N2 to N6 (medium), four lows. Answered in candidate 3: H1 and N1 (any module not entitled answers `entitlement_missing` whatever its switch, and S's export stays open for it), N2 (the lapse derived in `module_status`, no switch row written), M13 (no database reject exists; the person declines through `decline_request`), N3 (`entitlement_signers` append-only per release), N4 (the approval functions act only for `auth.uid()`; the channel passed as an argument), N5 (`approval_needs_session` and `paired_not_god` declared, lifted only by a used GOD act), N6 (two-step pairing, the single-use code redeemed), the lows (shared budget in the runner checks, the order aligned, function names, Q-d for the provider limit).

Round 3 (candidate 3 at 2d3cc3e92): every round 2 finding closed; new R3-1 (high: the browser's approvals also run under the service role, so `auth.uid()` would refuse them all) and three lows. Answered in candidate 4: R3-1 (the approval functions keep the service role and ADR-008's catalog, and refuse any `p_channel` but `session`, set by the request reader, stated as the application's assertion), the lows (`is_current_god`'s one-argument form kept; `install_entitlement` takes the `module:switch` lock; §6 layout and count).

Round 4 (candidate 4 at 3465c239a, with a final pass over the package): R3-1 and its lows closed; R4-1 to R4-3 (medium) and four lows. Answered in candidate 5: R4-1 (every route-reachable function takes the channel and calls the two-argument form, with a test), R4-2 (a runner claims only its own account's items on projects where the account is a member), R4-3 (a project's notes read by its members only), the lows ("no customer installation"; `raise_request` requires membership; the release-feed token never logged; S's authority-widening acts session-only as Gate 1 question Q-e).

Round 5 (candidate 5 at 13ad98f90): R4-1 to R4-3 and the lows closed; R5-1 (medium: the functions behind S's session-only acts not named among those that refuse any channel but `session`) and one low. Answered in candidate 6: R5-1 (named in ADR-017 point 4, T-CH01-01 and plan §6 row CH-01), the low (§3 item 2 names Q-e).

Round 6 (candidate 6 at b3d11a096): R5-1 and R5-2 closed; R6-1 (medium: T-CH01-01 patched functions later tasks make). Answered in candidate 7: T-CH01-01 keeps the five functions that exist before it; T-CH01-05, T-RUN01-01, T-ENT01-03 and T-ENT01-04 each make their own act session-only.

Round 7 (candidate 7 at f25dc7551): R6-1 closed; no finding of medium or higher open; two lows (row CH-01's packages, a nested parenthesis in T-RUN01-01), fixed in candidate 8.
