# CyberOS Product Baseline v0.1 — Independent Review

- **Subject:** `docs/product/baseline.md` (v0.1, pending approval)
- **SHA-256:** `f795a786fb0bd77747afa9b46357afd469cd9b8fbb48712f0b02602f9e7afad6` (matches the expected hash)
- **Review date:** 2026-09-30 (UTC+7)
- **Reviewer:** Claude (Anthropic); configured model `claude-opus-5-5` (the serving model may differ)
- **Advisory verdict:** **AMEND_FIRST**. This is not approval on the owner's behalf.

The review found three High findings that each need a few sentences of wording or one decision before the baseline is accepted. No repository files were changed during the review.

---

## A. Review identity

- **Reviewer:** Claude (Anthropic), working in a session linked to the owner's computer. The configured model is `claude-opus-5-5`; the model actually serving may differ. Extended reasoning was on; its numeric setting was not visible to the reviewer. This is advisory AI analysis. It is not the D‑006 own-contribution review, not a project member's review, and it carries no approval authority.
- **Date:** 30 Sep 2026, UTC+7.
- **Subject:** `docs/product/baseline.md` — 77,434 bytes, 462 lines. SHA‑256 is `f795a786fb0bd77747afa9b46357afd469cd9b8fbb48712f0b02602f9e7afad6`, which **matches** the expected hash. It was computed with `shasum -a 256` on the owner's computer and again on a byte-exact copy. The file was last modified 2026‑09‑30 13:30:45 (+07).
- **Repository state (read-only `git status`):**
  - Branch `codex/sdd-product-discovery` at `8ea47c62` ("chore: legacy"), level with origin.
  - `docs/` is untracked, so **the baseline is not committed**.
  - `AGENTS.md` and `README.md` have uncommitted changes.
- **Sources checked:**
  - All 19 seminar slides and their speaker notes, read from the published site.
  - Spec Kit and OpenSpec at the §12 pinned commits, compared with their latest release tags.
  - LM Studio docs: server, REST quickstart, authentication, LM Link, MCP via API, and chat/stateful chats.
  - Ollama docs: authentication, OpenAI compatibility, Anthropic compatibility.
  - Cursor's API-key page and Claude Code's third-party-integration and LLM-gateway pages.
  - Böckeler's article (the source behind slide 5).
  - Supabase's backups page. It isn't in §12, but it bears on the one-hour/four-hour recovery targets.
- **Independent check:**
  - A separate agent re-checked 30 key factual claims against the source files: 28 were confirmed and 2 partly confirmed. The nuance from the two partial ones is built into IR‑01 and IR‑07.
  - Every quotation below was matched word-for-word against the file by script.
- **Limitations:**
  - GitHub file pages returned HTTP 403 to the reviewer, so the same files were checked by cloning the repositories at the pinned commits.
  - The seminar's deep links return HTTP 404 with the app shell. Slide text and notes were read from the published JavaScript files rather than in a browser.
  - The "SDD lesson" the seminar cites isn't published, so it wasn't reviewed (the baseline didn't review it either).
  - No documented way was found to see which device served an LM Link request, but the search was not exhaustive.
  - No software, runtime, model, toolkit, recovery or account tests were run.
  - The contents of `.remember/` were not opened.
  - Copies of public sources were kept only in the review session's private scratch space, not on the owner's computer.

### A.1 Seminar: SDD principles vs the presenter's team proposals

The site was last modified 29 Sep 07:33 GMT. Slide 5 still hashes to the baseline's recorded `33d37759…`, so the baseline and this review read the same version.

| Content | How the speaker notes classify it |
|---|---|
| A versioned spec keeps intent across agent sessions (slide 4) | Principle: "SDD lesson, Why SDD Matters" |
| Spec-first / spec-anchored / spec-as-source; "the level comes from how you work, not from the tool" (slide 5) | Principle: Böckeler, 15 Oct 2025 |
| Spec-anchored as "our default"; spec-as-source "suits narrow, standard domains" (slide 5) | **Presenter's team position** |
| Lifecycle with an owner and gate per phase; Clarify as the Spec exit check; lessons become a proposed constitution change (slides 7–8) | Principle: "SDD lesson, End-to-End Lifecycle" |
| Tasks name their files and the command that proves them (slide 9) | Principle: SDD lesson |
| Jira "import once" rule (slide 9) | "our proposal for the team" |
| Tests linked to a criterion must pass on the commit under review; an agent saying tests pass is only a claim (slide 10) | Principle: SDD lesson, Hands-On step 5 |
| Approvals as code-owner pull-request reviews; merges blocked by required checks (slides 11, 16) | "Proposed for the team" |
| Designer lane, one pull request per task, docs as step 5 (slide 12) | "our proposal" |
| Triage question and light/full path shapes (slide 13) | "our proposal" |

The baseline's S01–S10 summaries are accurate. So is its statement that the seminar's per-phase approvals and GitHub enforcement are "deliberate differences".

### A.2 Pinned research versions vs current upstream

**Spec Kit**

- The pin `2c0a57a` is the current `main`, but it is unreleased (package version `1.0.14.dev0`).
- The latest release is `v1.0.13` (29 Sep). All eight files cited as K01–K04 are identical in both.
- `converge` only appends tasks. Its "MUST NOT" limits are instructions to an agent, not enforced code.

**OpenSpec**

- The pin `c879d13` is the current `main`. It comes six days after the `v1.13.2` tag (`db230978`, 23 Sep), with 42 changed files under docs/, schemas/ and src/.
- The changes include the archive workflow (a failed sync now stops archiving) and `schema.yaml`, one of the O03 files. So O01–O04 describe **unreleased** behavior, not the released 1.13.2.

**Release churn**

- Spec Kit released v1.0.0 through v1.0.13 in 39 days. OpenSpec released 1.10.0 through 1.13.2 in 35 days.
- That supports §7's rules on version pins, fixtures and no automatic upgrades.

---

## B. Advisory verdict: **AMEND_FIRST**

Why AMEND_FIRST:

- **Well built:** the baseline is carefully organized, honest about what's untested, and accurate about its sources.
- **Problem 1, generated scope:** nothing keeps generated scope regenerable once the pilot is running (IR‑01).
- **Problem 2, own-contribution review:** the rule is undefined when AI drafts content or an agent implements it (IR‑02).
- **Problem 3, local route:** it asks for verification of local-model routing that documented runtime features make impossible (IR‑03).
- **Fix size:** each is fixed with a few sentences or one decision. None reopens U‑01 to U‑05.
- **Not INSUFFICIENT_EVIDENCE:** the text and sources could be checked. Runtime feasibility is untested, as the baseline itself says.

This is not approval on the owner's behalf.

---

## C. Findings (most severe first)

| ID | Severity | Title | Deadline |
|---|---|---|---|
| IR‑01 | High | Nothing keeps generated scope regenerable after the proof | Wording before acceptance; mechanics before Gate 1 |
| IR‑02 | High | "Own authored" / "approver-implemented" undefined under AI assistance | Definition before acceptance; roster before first Gate 1 |
| IR‑03 | High | Local-model route can't verify what the baseline tells it to verify | Wording before acceptance; decision before Gate 1; tests before pilot |
| IR‑04 | Medium | Regeneration proof can pass without proving regeneration | Wording before acceptance; details before Gate 1 |
| IR‑05 | Medium | Proof happens after the whole GUI is built | Before Gate 1 |
| IR‑06 | Medium | D‑025 on Supabase needs point-in-time recovery and attachment protection | Before Gate 1; drill before pilot |
| IR‑07 | Medium | Accepted baseline and early decisions have no durable home | Before acceptance |
| IR‑08 | Medium | Where toolkit adapters run is undefined | Before Gate 1 |
| IR‑09 | Low | Evidence and mapping precision | Mostly before acceptance |

### IR‑01 · High · Nothing keeps generated scope regenerable after the proof

- **Where:**
  - §4 Gate 2: "Every required criterion has matching evidence and a satisfied assessment; no blocking finding remains"
  - §4 change table: "Diagnostic/provisional until needed constraints are captured upstream and regenerated"
  - §5: "Maintain a coverage inventory of demonstrated generated scope…"
  - AC‑33: "Expansion repeats the proof for newly claimed scope"
  - U‑05: "transitional drift must stay visible"
- **Evidence (high confidence):**
  - The baseline states the right rules: repairs "must survive regeneration", and patches are "provisional".
  - But those rules aren't connected to Gate 2, to the §4 state model (there is no "provisional" or "not regenerated" label), or to the inventory.
  - The generation manifest is never an input to Gate 2.
  - Regeneration is proved only when scope is first claimed. Nothing cancels that proof when the recipe, toolchain, dependencies or model change.
- **Consequence:**
  - Once the pilot is running, a patch made by hand or by an agent in "generated" scope can meet every Gate 2 condition and be accepted. The inventory would still say the scope is generated.
  - That is spec-anchored development under a Spec-as-Source label, and nobody would see it — the opposite of what U‑05 asks for.
  - Separately, if a cloud model is retired, a recorded recipe can stop being reproducible with no spec change at all.
- **Minimum correction:**
  1. Add a Gate 2 condition for changes in generated scope. The delivery needs a manifest whose source hashes match the approved revision, produced by the declared recipe in a clean workspace, with the approved checks passing. A direct patch there can't be accepted.
  2. Each inventory unit records its last proof. A change to its source, recipe, toolchain lock or model cancels that proof until it is re-proved.
  3. The only way out is an explicit reclassification to transitional, approved through Gate 1.
  4. Define the two terms separately. Spec-as-Truth means specifications govern all work. Spec-as-Source means a unit has a current regeneration proof.
- **Reopens:** nothing. It implements U‑05 and fits D‑009.
- **Deadline:** rule wording before baseline acceptance; manifest and invalidation mechanics before Gate 1.

### IR‑02 · High · "Own authored" and "approver-implemented" are undefined when AI drafts or an agent implements

- **Where:**
  - D‑006: "Another project member reviews the approver's own authored spec/plan or implemented delivery"
  - §4: "Identify criteria, contributors and unresolved issues"
  - §3: "AI has no admission, permission, approval or acceptance authority"
  - D‑002: "actual roster remains unset"
  - §5 step 1: "record actual Gate 1 and required peer review outside SDD with their true provenance"
- **Evidence (high confidence):**
  - Discovery is AI-guided (D‑004), and people apply the AI's proposals (J‑02).
  - Plans and tasks are derived, and agents that people run outside CyberOS do the implementation.
  - The baseline gives AI no authority, but it never says who counts as the author. "Contributors" are recorded but not defined.
- **Consequence:**
  - Suppose AI text the approver applies, or code from an agent the approver ran, doesn't count as the approver's own. Then the own-contribution review that is meant to be preserved will almost never trigger. AC‑10 also can't be tested consistently.
  - Separately, the first Gate 1 needs a peer reviewer, but no second project member has been named.
- **Minimum correction:**
  - Define contribution this way: whatever a person typed, applied from an AI proposal, or produced with an agent they operated counts as theirs, and so does any delivery they submitted.
  - AI is never the author of record. Record who applied or operated each piece.
  - Name the SDD project's approver and at least one reviewing member before the first Gate 1.
- **Reopens:** nothing. It clarifies D‑006, which needs the owner's confirmation (E2).
- **Deadline:** definition before acceptance; roster before the first Gate 1.

### IR‑03 · High · The local-model route can't verify what the baseline tells it to verify

- **Where:**
  - §8: "Verify the actual loaded model, route and data egress rather than labeling all localhost requests local-only"
  - §8: "Do not silently reroute to another member’s device or to a cloud model"
  - §8: "The bridge supplies inference only…"
  - D‑022: "No provider training on CyberSkill inputs/outputs; ordinary retention ≤30 days"
- **Evidence (high confidence for the documented behavior; medium on whether the serving device can be seen):**
  - **LM Studio, LM Link:** "your laptop can make requests to localhost and have them served by a powerful remote machine… as if it were loaded locally."
  - **LM Studio, native chat API:** the `store` option is "Default true", and the API "stores the conversation in a chat thread".
  - **LM Studio, MCP via API:** a request can attach MCP tool servers, when a setting allows it.
  - **Ollama:** the local API "does not require authentication", and a signed-in local server can serve cloud models such as `gemma4:cloud`.
  - **Everything the bridge sees** is reported by software the user controls.
  - **What §12 covers:** it records optional authentication and Ollama's cloud routing, but not LM Link, MCP, or the storage default.
- **Consequence:**
  - Protected content sent over the "local" route could run on another device, reach Ollama's cloud or third-party MCP tools, or be stored beyond the D‑022 retention limit.
  - Meanwhile CyberOS would record it as "local, paired device, model Y". That puts D‑021/D‑022 at risk and makes provenance records false.
  - AC‑27 checks the setup only once, and users can change runtime settings afterwards.
- **Minimum correction:**
  1. Treat what the runtime reports as the user's attestation, not verification, and record an assurance level with each result.
  2. The bridge:
     - makes only stateless calls (`store:false`, or stateless endpoints);
     - never sends tool or MCP fields, and rejects tool-call output;
     - refuses cloud-routed models;
     - uses the runtime's token authentication where it exists;
     - talks only to the local machine.
  3. Approved runtime profiles list the settings that aren't allowed (LM Link serving, cloud models, per-request MCP, network serving). Users re-attest when the runtime or model changes.
  4. Stephen sets the assurance level for protected content (E3).
- **Reopens:** nothing. It bounds U‑03.
- **Deadline:** wording before acceptance; assurance decision and bridge rules before Gate 1; negative tests before pilot use.

### IR‑04 · Medium · The regeneration proof can pass without actually proving regeneration

- **Where:**
  - §5: "Prove regeneration in an isolated workspace without the slice's old generated implementation or private chat history as undeclared inputs"
  - Manifest: "actual agent/model/settings when observable"
  - AC‑32: "satisfy independent checks"
  - §5: "No slice, date, staffing assignment or generated-code percentage has been selected here"
- **Evidence (high confidence on the text; medium on impact):**
  - The proof excludes old code and chat, but not other lasting agent inputs, such as:
    - instruction files and skills in the repository or the user's global settings;
    - agent memory stores;
    - configured MCP tools;
    - web lookups;
    - unpinned dependencies.
  - The repository has one example: a git-ignored `.remember/` folder of agent session logs (only the file names were seen). Any "clean" workspace on the same machine would still see it.
  - "Independent" checks aren't defined — who writes them, when they're fixed, and whether the generator can edit them.
  - Nothing stops the team from choosing a trivial slice.
  - Böckeler saw non-deterministic output even with file-level specs.
- **Consequence:** the proof could pass falsely, because of hidden context, because the generator wrote tests that agree with its own code, or because the slice is trivial. The pilot would then start on an unproven approach, and each expansion would repeat the weakness.
- **Minimum correction:**
  - **Clean room:**
    - Start from a fresh clone in a fresh user profile or container.
    - Turn off agent memory, global rules and tools, or capture and hash them.
    - Allow the network only for declared package sources, using lockfiles.
    - Have a different person or machine run it.
  - **Deciding checks:** derived from the criteria, approved before generation, and read-only to the generator.
  - **Minimum slice:** at least one GUI journey step with saved state, an authorization rule and a data-contract element.
- **Reopens:** nothing (U‑05).
- **Deadline:** AC‑32/V12 wording before acceptance (cheap); details in the plan before Gate 1.

### IR‑05 · Medium · The proof happens after the whole GUI is built

- **Where:** §5 steps 2–3: "Build and verify the complete first GUI using external tools and isolated data" … "Complete the selected slice's regeneration proof … before live pilot use"
- **Evidence (medium; a planning inference):**
  - The first evidence that the chosen spec format can drive regeneration arrives only after every first-increment spec has been written in that format.
  - F11 addresses the effort, not this ordering.
- **Consequence:** if the format fails, the team finds out when rework is most expensive, and the pilot slips.
- **Minimum correction:** make the proof slice the first feature slice after the basic foundation. Finish its proof before the remaining feature packages pass Gate 1. This still happens "before pilot use".
- **Reopens:** nothing; it only changes timing inside U‑05.
- **Deadline:** before Gate 1.

### IR‑06 · Medium · Meeting D‑025 on Supabase needs paid point-in-time recovery and separate protection for attachments

- **Where:**
  - D‑025: "Includes records, attachments and permissions; demonstrated recovery before live use, not a provider guarantee"
  - SDD‑PLAN‑02
- **Evidence (high; Supabase docs):**
  - Automatic backups on Pro, Team and Enterprise plans are daily.
  - Finer recovery needs the PITR add-on, which in turn needs at least a Small compute add-on.
  - "Database backups do not include objects you store via the Storage API."
  - The project "is inaccessible" during a restore.
- **Consequence:**
  - Default plans can't meet the one-hour data-loss target.
  - A database restore wouldn't bring attachments back.
  - Restore time has to be measured against the four-hour target.
  - Discovered late, AC‑21 fails just before the pilot.
- **Minimum correction:** state that meeting D‑025 needs PITR (or an equivalent one-hour mechanism), separate versioned protection for stored files, and a measured restore time. Stephen authorizes that spending before the pilot environment is set up.
- **Reopens:** nothing. The stack and both targets stay.
- **Deadline:** design and spending authorization before Gate 1; a recovery drill before pilot use.

### IR‑07 · Medium · The accepted baseline and early decisions have no durable home

- **Where:**
  - §1: "After explicit acceptance of v0.1, preserve the accepted content and human verdict"
  - §12: "a temporary recovery copy outside the repository protects the removed files"
  - D‑018
- **Evidence (high):**
  - `docs/` is untracked on the owner's computer.
  - Earlier drafts exist only in a temporary copy outside the repository.
  - The baseline defines what gets loaded at handover (D‑018, AC‑19). It doesn't say where these live until then:
    - the v0.1 verdict;
    - the first Gate 1 and its peer review;
    - the first Gate 2;
    - the handover verification itself.
- **Consequence:** the accepted file could change or be lost before it's preserved. AC‑19 would then import records whose origin can't be verified.
- **Minimum correction:**
  - Before acceptance, commit the exact bytes (by SHA‑256) with a decision log recording who decided, when, the file's hash and any review.
  - Name that log as the evidence loaded under D‑018.
  - Record the handover verification as its own decision.
  - Decide whether to keep the temporary recovery copy.
- **Reopens:** nothing; it implements D‑018.
- **Deadline:** before baseline acceptance.

### IR‑08 · Medium · Where toolkit adapters run is undefined, so "probe" and "unavailable" can't be tested

- **Where:**
  - §7: "`probe` (availability/compatibility without installation)"
  - §7: "Detection must not execute arbitrary upstream hooks"
  - §7 toggle row "Enabled but unavailable/incompatible"
  - AC‑24
- **Evidence (medium; an architectural inference):**
  - The workstation connection only runs models, so adapters can't inspect users' machines.
  - On the server, "available" only means something if the server runs the toolkits themselves (Spec Kit's Python tool, OpenSpec's npm tool). That means running third-party code next to project data.
  - The server also can't see which toolkit versions users have installed.
- **Consequence:** either a sandbox for running toolkits creeps into the first release, or "incompatible" warnings are guesses.
- **Minimum correction:**
  - In the first release, adapters are server-side format converters built on pinned copies of each toolkit's templates.
  - "Available" means enabled, with the project's declared toolkit version inside the tested range.
  - People run the toolkits outside CyberOS.
- **Reopens:** nothing. It narrows how U‑01/U‑02 are built. This is an engineering detail.
- **Deadline:** before Gate 1.

### IR‑09 · Low · Evidence and mapping precision

- **(a) Research pin label.** The OpenSpec pin is labeled "source package `1.13.2`", but it's unreleased code after that release (see A.2).
- **(b) Non-goals mapping.** The toolkit mapping sends "Rationale/non-goals" to OpenSpec's `proposal.md`. OpenSpec's templates put rationale there, but non-goals go in the optional `design.md` ("Goals / Non-Goals") or in the spec itself.
- **(c) Missing vendor limits in the evidence:**
  - Anthropic "doesn't support routing Claude Code to non-Claude models through any gateway".
  - Cursor sends all requests through its own servers, and its Zero Data Retention policy doesn't apply when a user supplies their own API key. That matters for D‑022 when agents receive protected bundles.
- **(d) Frontmatter.** "reviewed: 2026-09-30" could be read as an independent review, but §12 says none ran.
- **(e) Seminar pinning.** The seminar's deep links return HTTP 404, and only slide 5 is hashed. Also record the notes file `index-BwOMsGEJ.js` (SHA‑256 `2062d34486609f6a4795c40ba4d7b31f6d1eb3b1c783ffbfc33a5bcd6bd96c37`).
- **(f) Evaluation thresholds.** AC‑06 and AC‑27 require model evaluations but set no pass thresholds.

**Deadline:** (a)–(e) before acceptance (editorial); (f) before evaluating pilot AI.

### How the existing §11 findings stand

| §11 | Status | Remaining gap |
|---|---|---|
| F01, F02, F04, F05, F06, F16 | Addressed in the text | Tests only |
| F03 | Addressed. Confirmed that `converge` appends tasks, that archive/sync rewrite specs, and that verify doesn't block archive | IR‑08 |
| F07 | Addressed as worded; U‑01 to U‑05 aren't re-asked | E1–E3 are new, not re-asked |
| F08 | Confirmed against the speaker notes | — |
| F09 | Partly addressed | IR‑03 |
| F10 | Addressed; the release churn above confirms it | IR‑09(a) |
| F11 | Addressed as "estimate after acceptance" | IR‑05, IR‑06 |
| F12 | Confirmed: no `.cyberos` paths remain. `.gitignore` still has old `.sdd/` patterns, which is harmless and outside the baseline | — |
| F13 | Addressed | Slide 5's caution is handled through IR‑04/05 |
| F14 | Partly addressed | IR‑04 |
| F15 | The rules are stated but not connected to Gate 2 | IR‑01 |
| F17 | Addressed for claims | IR‑04 (minimum slice) |

---

## D. Amendment table

| # | Current wording | Proposed replacement | Rationale | User decision affected |
|---|---|---|---|---|
| 1 | §4: "Every required criterion has matching evidence and a satisfied assessment; no blocking finding remains." | Append: "For a change within declared generated scope, a generation manifest must show the output came from the declared recipe and the exact approved source revision, in a clean workspace, with the approved checks passing. A direct patch there is ineligible." | IR‑01 | None; implements U‑05; consistent with D‑009 |
| 2 | §4: "Diagnostic/provisional until needed constraints are captured upstream and regenerated." | "Diagnostic only, and labeled *not regenerated* (can't be accepted at Gate 2) until regenerated, or until the unit is reclassified as transitional through Gate 1 and shown in the inventory." | IR‑01 | U‑05 |
| 3 | §5: "Maintain a coverage inventory of demonstrated generated scope, transitional code and justified external dependencies/exclusions." | Append: "Each generated unit records its last proof (source revision, recipe, toolchain lock, agent/model, manifest, result). Any change cancels the proof until it is re-proved or the unit is reclassified." | IR‑01 | U‑05 |
| 4 | §1: "specifications govern intended behavior and implementation becomes a regenerable derivative" | Append: "Spec-as-Truth applies to all work from the first GUI. Spec-as-Source applies only to inventory units with a current proof." | IR‑01 | None |
| 5 | AC‑10: "Approver-authored specification/plan requires another member's recorded review before approval. Approver-implemented delivery requires that review before acceptance." | Append: "Content a person typed, applied from an AI proposal, or produced with an agent they operated, and any delivery they submitted, counts as theirs. AI is never the author of record." | IR‑02 | D‑006 clarified — confirm (E2) |
| 6 | §10: "Stephen supplies actual pilot identities/assignments" | Append: "…including, at minimum, the SDD project approver and one reviewing member before the first Gate 1." | IR‑02 | D‑002 (timing only) |
| 7 | §8: "Verify the actual loaded model, route and data egress rather than labeling all localhost requests local-only." | "Treat what the runtime reports as attestation, not verification. LM Studio can serve local requests from a linked remote device, stores native-API chats by default, and can attach MCP tools per request. Ollama can serve cloud models. Record the assurance level with each result." | IR‑03 | U‑03 bounded |
| 8 | §8: "The bridge supplies inference only, not arbitrary filesystem access, shell execution or a general coding agent." | Append: "It makes stateless calls only, sends no tool/MCP fields, rejects tool calls, refuses cloud-routed models, uses runtime tokens where available, and re-checks the approved profile before each request." | IR‑03 | U‑03 |
| 9 | AC‑32: "Regenerate the approved proof slice in an isolated clean workspace without relying on its prior generated code or private agent chat." | "…from a fresh clone in a fresh user profile or container, without prior generated code, chat, agent memory or undeclared rules/tools, run by a different person or machine. Deciding checks come from the criteria, are approved before generation, and are read-only to the generator." | IR‑04 | U‑05 |
| 10 | §5: "No slice, date, staffing assignment or generated-code percentage has been selected here." | Append: "The slice includes at least one GUI journey step with saved state, an authorization rule and a data contract. It is the first feature slice after the foundation, and its proof finishes before the other feature packages pass Gate 1." | IR‑04, IR‑05 | U‑05 timing (E4) |
| 11 | §8: "For recoverable incidents, lose at most one hour of recent saved changes and restore usable GUI within four elapsed hours of detection" | Append: "On Supabase this needs point-in-time recovery or an equivalent, separate versioned protection for stored files, and a measured restore time. Stephen authorizes the spending before setup." | IR‑06 | D‑025 and D‑003 preserved (E5) |
| 12 | §1: "After explicit acceptance of v0.1, preserve the accepted content and human verdict" | "…commit the exact accepted file (by SHA‑256) with a decision log. That log, plus the first Gate 1 and Gate 2 records, is the D‑018 evidence. The handover check is itself a recorded decision." | IR‑07 | D‑018 (E6) |
| 13 | §7: "`probe` (availability/compatibility without installation)" | "`probe` (enabled, and the project's declared toolkit version is within the tested range; no toolkit is run). First-release adapters convert formats using pinned templates." | IR‑08 | U‑01/U‑02 narrowed |
| 14 | §12: "source package `1.13.2`" | "package version 1.13.2 on unreleased main, six days after tag v1.13.2" | IR‑09a | None |
| 15 | §7 mapping, OpenSpec cell for "Rationale/non-goals": `proposal.md` | "Rationale → `proposal.md`; non-goals → the spec, or `design.md` Goals/Non-Goals; a side file when absent" | IR‑09b | None |
| 16 | Frontmatter: "reviewed: 2026-09-30" | "self-reviewed: 2026-09-30 (drafting agent; no independent audit)" | IR‑09d | None |
| 17 | AC‑06: "…before pilot AI use." | Append: "…against pass thresholds approved before the evaluation runs." | IR‑09f | D‑020 |

---

## E. Missing decisions, ranked by impact

These are for the owner to decide; the review does not decide them.

### E1 — How generated scope stays true after the proof (IR‑01)

This decides whether U‑05 can be enforced or is only a label.

- **A.** Only regenerated deliveries are accepted in generated scope. A patch first requires reclassifying the unit as transitional through Gate 1.
  - Trade-off: the strongest guarantee, but every fix needs a regeneration run.
- **B.** Patches are allowed, and the unit flips to "transitional" until re-proved.
  - Trade-off: faster fixes, but detection relies on people reporting their own patches, since there is no Git/CI connection.
- **C.** Re-prove on a schedule only.
  - Trade-off: the cheapest, but drift stays invisible between proofs.
- **Recommendation: A.** Given manual evidence (D‑011), it's the only option the GUI can actually enforce.

### E2 — What counts as the approver's own contribution when AI is involved (IR‑02)

- **A.** The person who operated the AI gets the credit: content they typed, applied, or produced through an agent they ran, plus deliveries they submitted, counts as theirs.
  - Trade-off: more peer reviews for a small team, but the control stays meaningful.
- **B.** Only hand-typed content counts.
  - Trade-off: fewer reviews, but the control rarely triggers.
- **C.** Any approver involvement triggers a review.
  - Trade-off: the simplest rule, with the most reviews.
- **Recommendation: A.** It keeps D‑006's intent.

### E3 — Assurance for protected content on the local route (IR‑03)

This is Stephen's organization-policy call under U‑04.

- **A.** Attested local route for the pilot: the bridge rules, a one-time engineering check per device, and re-attestation when the runtime or model changes.
  - Trade-off: low friction, but it relies on trusting the named pilot team.
- **B.** Only CyberSkill-managed devices, with prohibited settings enforced.
  - Trade-off: stronger, but costs setup and excludes existing personal setups.
- **C.** Keep protected content off the local route.
  - Trade-off: this undercuts U‑03.
- **Recommendation: A for the named pilot**, with B required before widening it.

### E4 — Minimum proof slice and its timing (IR‑04/05)

- **A.** A representative slice, built first, and proved before the other feature packages pass Gate 1.
- **B.** A representative slice, proved after the full GUI, as currently written.
- **C.** Leave both to the Gate 1 judgment.
- **Trade-off:** risk discovered early (A) versus less rework of the plan (B/C).
- **Recommendation: A.**

### E5 — Spending on recovery for D‑025 (IR‑06)

This is Stephen's budget decision. Loosening D‑025 isn't offered, because it is a preserved commitment.

- **A.** Supabase point-in-time recovery plus versioned protection for stored files.
  - Trade-off: recurring cost.
- **B.** A self-managed equivalent.
  - Trade-off: lower vendor cost, but more operator burden and it still must be proven.
- **Recommendation: A.**

### E6 — Where the pre-SDD decision record lives (IR‑07)

- **A.** Team Git repository: the file, a decision log and optionally a signed tag.
  - Trade-off: durable and easy to import, but needs commit authorization.
- **B.** A document system.
  - Trade-off: weaker link to the file's hash.
- **Recommendation: A.**

### Engineering details (not product decisions), to settle before Gate 1

- Where adapters run (IR‑08).
- The bridge's connection method and pairing.
- The manifest format and clean-room tooling.
- Evaluation thresholds.
- Pinning fixtures by exact version.

---

## F. Validation

### Checks performed (documents and evidence only)

- The hash on the owner's computer and on a byte-exact copy, plus the git state.
- ID integrity:
  - AC‑01 to AC‑33 are present and unique.
  - D‑001 to D‑025 and V01 to V12 are present, and every reference resolves.
- Of the 33 links, 8 vendor pages load. The 15 GitHub file pages were blocked for the reviewer, so the same files were checked via git. The 10 seminar links return 404 but their content is in the published files.
- All 19 slides and their notes were extracted, and the slide 5 hash was reproduced.
- The pinned versions were compared with current `main` and the latest release tags.
- The independent agent's fact-check: 28 of 30 claims confirmed, 2 partly confirmed.

### Not run (nothing is claimed)

- Any CyberOS software, including access control, gates and concurrency.
- Toolkit exports, the four toggle combinations, migrations and upgrades.
- Regeneration, repair and agent/model handoff proofs.
- The local-model bridge, pairing, isolation, data routing, capability detection and model evaluations.
- Switching between agents.
- Supabase or Vercel backup and restore, and account or cost checks.
- A second-person human review.

### Checks to add

- A hand-patched generated delivery is rejected, and a proof is cancelled when the model or toolchain changes (IR‑01).
- A clean-room proof on another machine or profile with agent memory off (IR‑04).
- Negative bridge tests: an LM Link–served request, the storage default, per-request MCP, a `:cloud` model, and a runtime with authentication off (IR‑03).
- Point-in-time restore plus recovery of stored files, with the downtime timed (IR‑06).
- If the team uses a local-model coding agent, add it to V06. Per vendor docs, Claude Code with non-Claude models is unsupported and Cursor routes requests through its own servers, so AC‑26 currently checks no local-model agent path.

---

## G. Strengths to keep unchanged

- Two human gates, own-contribution review, exact-delivery evidence and no waivers. The rule that "Toolkit status, an AI answer, an uploaded report or a green result cannot accept work."
- D‑008's revision discipline, tested by a one-word edit (AC‑11).
- Keeping authorization, progress, acceptance and deployment as separate facts, and target, accepted and deployed as separate views (AC‑30).
- The native core as the only writer, with toolkit changes treated as proposals. This matches how Spec Kit and OpenSpec actually behave.
- The rules for toggle combinations, disabling mid-operation, safe retries of exports, and "never automatic production upgrade". The release churn above justifies them.
- "Do not equate an API-compatible endpoint with full feature equivalence", no silent fallback, and the manual GUI always available.
- Honesty about Spec-as-Source: code can't be hidden inside "specifications"; compare behavior, not byte-identical output; new output doesn't inherit acceptance; the product isn't labeled Spec-as-Source early.
- The portable export contract: "expiring URLs are not archives", and forged approval authority is rejected.
- Realism about recovery ("not a provider guarantee"), accurate treatment of the seminar, clear origin labels (H/U/R/P), and no invented dates or staffing.

---

## Next decision

**E1** — the rule that keeps generated scope regenerable — is the first decision needed, because it decides whether U‑05 can be enforced. Choose option A (recommended), B or C, or propose a different rule.

---

## Sources

- [Seminar: Spec-Driven Development](https://ubt-global-software.github.io/seminar-sdd/)
- [Spec Kit at pinned commit](https://github.com/github/spec-kit/tree/2c0a57abe1e7383a864c7d5e4dfa2457d7537734)
- [OpenSpec at pinned commit](https://github.com/Fission-AI/OpenSpec/tree/c879d13d5f5d045c532a08523316d2d74f2db99a)
- [Böckeler, Understanding Spec-Driven-Development](https://martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html)
- [LM Studio: Using LM Link](https://lmstudio.ai/docs/developer/core/lmlink)
- [LM Link overview](https://lmstudio.ai/link)
- [LM Link docs](https://lmstudio.ai/docs/lmlink)
- [LM Link setup](https://lmstudio.ai/docs/lmlink/basics)
- [LM Studio chat API](https://lmstudio.ai/docs/developer/rest/chat)
- [LM Studio stateful chats](https://lmstudio.ai/docs/developer/rest/stateful-chats)
- [LM Studio MCP via API](https://lmstudio.ai/docs/developer/core/mcp)
- [LM Studio authentication](https://lmstudio.ai/docs/developer/core/authentication)
- [LM Studio server](https://lmstudio.ai/docs/developer/core/server)
- [LM Studio REST quickstart](https://lmstudio.ai/docs/developer/rest/quickstart)
- [Ollama authentication](https://docs.ollama.com/api/authentication)
- [Ollama OpenAI compatibility](https://docs.ollama.com/api/openai-compatibility)
- [Ollama Anthropic compatibility](https://docs.ollama.com/api/anthropic-compatibility)
- [Cursor API keys](https://cursor.com/help/models-and-usage/api-keys)
- [Claude Code LLM gateways](https://code.claude.com/docs/en/llm-gateway)
- [Claude Code third-party integrations](https://code.claude.com/docs/en/third-party-integrations)
- [Supabase database backups](https://supabase.com/docs/guides/platform/backups)
