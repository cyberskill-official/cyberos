---
id: REV-SDD-043
title: Revision v0.43 - change manifest (the texts that the remaining SDD work needs before its Gate 2s)
date: 2026-12-24
status: draft, candidate 1 (every item written except V; items B1 and C follow Stephen's answers DEC-571 and DEC-572). Item V and the renumbering wait for the merge of v0.42. The PRG and DEC numbers of this branch are provisional until it merges.
derives_from: Stephen's answers DEC-571 to DEC-573 (2026-12-24 17:56 +07); the state audits of SDD-INST-01 (INST-2) and of T-AGT01-04 (AGT-1) at a2ec7c9e7; the review of batch 1b (the send of a note with a paired credential); open items inbox-constitution-path (PRG-4771, revision v0.42 branch), god-key-invalid-send (PRG-4219), mod01-publish-event-grant (PRG-2705), ent01-row-trigger-writer (PRG-3728), god02-mod01-merge-point (PRG-2688)
owner: Stephen Cheng (Gate 1); Claude (analyst, draft)
branch: analyst/revision-v043-2026-12-24
---

# Revision v0.43 - the texts that the remaining SDD work needs before its Gate 2s

## 0. Id, versions and what governs until Gate 1

Id REV-SDD-043. Proposed versions: spec v0.51, tasks v0.57, plan v0.53. Revision v0.42 takes tasks to v0.56 and keeps spec v0.50 and plan v0.52; this branch starts from a2ec7c9e7, before v0.42, so the headers, the "Decided for" paragraph, the source table row and the changelog rows are written after v0.42 merges, when this branch merges it (item V).

Proposed scope for the Gate 1 verdict, only the parts that section 2 names: SDD-INST-01 (item A), SDD-AGT-01 (items B1, B2, E), SDD-NOTE-01 and SDD-CH-01 (item C), SDD-KEYS-01 and SDD-GOD-02 (item F), SDD-MOD-01 (items G and H) and SDD-DAY-01 (item H), SDD-CH-01 (item J).

Each "Old" text is quoted from the approved texts at a2ec7c9e7. The code named is the code at a2ec7c9e7.

## 1. The items

| # | Item | Text change? | Build |
|---|---|---|---|
| A | The three setup cases and a setup that stopped (INST-2; with INST-1) | Yes: plan section 28 | INST-1 refusal (batch 2 of the lows plan, in work) |
| B1 | What an act-kind request reads when its act is done after a decline (AGT-1, scenario 1) | Yes (DEC-571): REQ-INB-03, AC-INB-01, ADR-019 point 3 | The act triggers, or request_json (after Gate 1) |
| B2 | A gate request whose subject can no longer be approved (AGT-1, scenario 2) | Yes: REQ-INB-03, ADR-019 point 3 | request_state reads it stale (after Gate 1) |
| C | Who sends an improvement note (the paired credential) | Yes (DEC-572): REQ-CH-06, REQ-NOTE-02, ADR-017 point 4 | send_notes and its route refuse a bearer (after Gate 1) |
| D | The core writer kind row trigger (ent01-row-trigger-writer) | No: ADR-014 points 1 and 4 already name it (revision v0.30) | None; the item closes with evidence |
| E | The constitution's path in the inbox (inbox-constitution-path) | Yes: ADR-019 point 2 | raise_request marks both paths (after Gate 1 and after v0.42) |
| F | A GOD act that sets aside `sdd:key_invalid` (god-key-invalid-send) | Yes: REQ-KEY-06, ADR-010 point 4 | The statement of the risks names the effect (a code low) |
| G | `publish_event` is granted to no role (mod01-publish-event-grant) | Yes: T-MOD01-05 | None: 0145_module_events.sql:136 already revokes it |
| H | The first run after a switch on while the mail settings do not match (notice-residuals-adr012, branch 1a) | Yes: ADR-012 point 3, ADR-014 point 5, REQ-DAY-06 | The notice job (a code low after Gate 1) |
| J | Remote MCP: the registration limit, off then on, the credential label, agent accounts (the four questions of the review of T-CH01-05) | Yes for J1 to J3: ADR-017 points 2 and 6, plan section 25 R-58, REQ-CH-04; no for J4 | J1 and J3 on the T-CH01-05 branch; J4 a code finding on T-CH01-03 |
| V | Versions and headers | Yes, after v0.42 merges | None |

## 2. The change

### A. The three setup cases

Problem. Plan section 28 says "greenfield: no `sdd/`; brownfield: files but no `sdd/sdd.toml`; bluefield: an `sdd/sdd.toml` from an earlier kit". A repository with source files and no `sdd/` is both greenfield and brownfield by that text. The code (install_contract.detect_case), its module text and the guide (docs/guide/kit.md:82) use another rule, and spec REQ-INST-01 ("a new repository (greenfield), an existing one (brownfield)") agrees with the code. A setup that stopped before it wrote `sdd/sdd.toml` is brownfield by the code; the audit (INST-1) showed that a second setup then writes over the first one's record.

Text:
- plan.md section 28, Mechanism. Old: "detects the case (greenfield: no `sdd/`; brownfield: files but no `sdd/sdd.toml`; bluefield: an `sdd/sdd.toml` from an earlier kit);" New: "detects the case (revision v0.43: greenfield, nothing but `.git` and the git-ignored `.sdd/`; brownfield, other files and no `sdd/sdd.toml`; bluefield, an `sdd/sdd.toml` from an earlier setup; a repository with source files and no `sdd/` is brownfield);"
- plan.md section 28, Mechanism. Old: "and a new `sdd_init.py undo` restores that tree. The EVOLVE package" New: "and a new `sdd_init.py undo` restores that tree. (Revision v0.43) A setup that stopped before it wrote `sdd/sdd.toml` is brownfield by this rule, and its record `.sdd/setup.json` stays: while that record exists, a new setup writes nothing and names the undo of the earlier one as the first step. The EVOLVE package"

The spec is not changed: REQ-INST-03 already asks that the undo returns the tree taken before setup, which the refusal keeps true.

### B1. A request after a later act (DEC-571)

Problem (AGT-1, scenario 1). For the kinds `gate1`, `gate2`, `acceptance` and `god_act`, the act's own trigger closes the request only while it is `pending`. The person that the rule names can decline the request in the inbox and later do the act on the gate's or the act's own screen. The request then reads `declined` for all time, while the act's own record says that it was done. ADR-019 point 3 says that the act's own record is the grant, so two records of one subject disagree. The texts said nothing of this order.

Answer. Stephen chose "Chuyển thành "đã duyệt" (Recommended)" (DEC-571): the request follows the real outcome, and the history keeps the decline.

Text:
- spec REQ-INB-03, after the sentence of item B2. New: "(Revision v0.43, DEC-571) A request of kind `gate1`, `gate2`, `acceptance` or `god_act` that was declined, or that became stale, follows its act: when the gate's approval or acceptance, or the applied GOD act, is recorded later for the same subject, the request becomes granted. Its decline record stays, as every decline record does, so the history shows both. A withdrawn request does not change, and a GOD act that is cancelled after a decline leaves the request declined."
- spec AC-INB-01. Old: "The person the rule names can decline a gate, acceptance or GOD act request with a decline record, no verdict being written;" New: the same, then "(SPEC v0.51, DEC-571) when that person approves or accepts the same subject later on the gate's own screen, or the GOD act is applied later, the request reads granted and the decline record is unchanged;"
- ADR-019 point 3. Old: "a cancelled GOD act makes it `declined`." New: the same, then "(Revision v0.43, DEC-571) The same triggers also close a request of these kinds that is `declined` or `stale` when the act's own record for the same subject comes (the subject digest of point 3 matches): an approval, an acceptance or an applied GOD act makes it `granted`, and `closed_at` takes the time of that record. The decline record stays, append-only; `request_json` gives the request's state and, when a decline record exists, that record too. A cancelled GOD act does not change a declined request, and a withdrawn request never changes."

The analyst's choices inside the answer: a stale request of the same subject follows its act too, because a GOD act can approve a superseded revision (item B2) and the answer says the request follows the real outcome; a withdrawn request stays withdrawn, because its raiser ended it and no party is waiting on it; a cancelled GOD act after a decline changes nothing, because a cancellation is not an outcome that grants.

### B2. A gate request whose subject can no longer be approved

Problem (AGT-1, scenario 2). An agent raises a `gate1` request for revision R1. The approver approves a newer revision R2 that does not build on R1. `gate1_approve` then refuses R1 (`sdd:revision_superseded`), but R1's digest does not change, so `request_state` never reads the request stale. It stays "Waiting" in the inbox and in each notice count until a person declines it.

Text:
- spec REQ-INB-03. Old: "a request whose subject changed is shown as stale and cannot be granted, and its raiser raises a new one." New: the same sentence, then "(Revision v0.43) A request of kind `gate1`, `gate2` or `acceptance` is also stale when the gate's own rule refuses its subject because a newer approved revision exists that the subject does not build on (`sdd:revision_superseded`). It then leaves the waiting list of the inbox and the waiting count of the email notices."
- ADR-019 point 3. Old: "(ADR-016's `god_canonical_json`)." New: the same, then "(Revision v0.43) `request_state` also reads a pending `gate1`, `gate2` or `acceptance` request stale while the gate's own function would refuse its subject with `sdd:revision_superseded`; it reads this through the same function that the gate's guard calls, so the two cannot disagree (DEC-248 clause 2)."

A GOD act can set aside `sdd:revision_superseded` and approve such a revision. Then the act is done after the request went stale, and item B1 makes the request granted.

### C. Who sends an improvement note (DEC-572)

Problem. A paired credential (REQ-CH-03) has the person's rights. REQ-CH-06 has a closed list of the acts that need the person's signed-in session, and the send of an improvement note was not in it. So a program that holds a member's paired credential previews and sends a note, and the record says that the member sent it. Against that: the matrix row "only a person sends, after the preview" (spec line 94), REQ-NOTE-02 and R-60. The review of batch 1b found no text that settled it.

Answer. Stephen chose "Chỉ người đã đăng nhập (Recommended)" (DEC-572): an agent still writes and previews, and the person presses send on the web page.

Text:
- spec REQ-CH-06. Old: "Their routes are approval routes. In this requirement, an approval route is a route that refuses any bearer, also the credential of an agent that REQ-GOD-02 accepts on other routes." New: the same, then "(P; revision v0.43, DEC-572) The send of improvement notes (REQ-NOTE-02; the writing method of `/api/v1/notes/send` and the function `send_notes`) is session-only as well, so it joins this list as its eleventh act. A paired credential and an agent account's credential still write and edit a note and read its preview (the tools `note_write`, `note_edit`, `note_preview` and `notes_list`); only the person's signed-in browser session sends it, after a preview that the person sees there."
- spec REQ-NOTE-02. Old: "Nothing is sent in the background. A send a person starts after a preview is neither telemetry nor CyberSkill access." New: the same, then "(P; revision v0.43, DEC-572) The person sends in their own signed-in browser session; the send refuses a paired credential and an agent account's credential (REQ-CH-06), which still write and preview notes."
- ADR-017 point 4. Old: "designating a project's evidence reviewer and turning "Require full separation" on or off. When a marked path" New: "designating a project's evidence reviewer and turning "Require full separation" on or off, and, by revision v0.43 (DEC-572), the send of improvement notes (`POST /api/v1/notes/send`). When a marked path"
- ADR-017 point 4. Old: "`designate_evidence_reviewer` and `set_full_separation`) stay granted" New: "`designate_evidence_reviewer` and `set_full_separation`; and, by revision v0.43, `send_notes`) stay granted"

Build after Gate 1: the declaration marks `POST /api/v1/notes/send` as an approval route, so `_lib.ts` refuses any bearer with `approval_needs_session`, and `send_notes` refuses a channel other than `session` with the same code, as the functions of the list do. The tools of point 3 already declare no send tool (the 1b branch, modules.ts: "No tool sends a note"). Tests: a paired credential and an agent's credential get 403 `approval_needs_session` on the send and 200 on the preview.

### D. The core writer kind row trigger

Item ent01-row-trigger-writer (PRG-3728) asks that ADR-014 points 1 and 4 name the core writer kind `row trigger`, as ADR-018 point 5a needs. At a2ec7c9e7, ADR-014 point 1 names "kind `row trigger`: a trigger function on a module's table that keeps only the rows it allows (ADR-018 point 5a)", and point 4 lists "*A row trigger* (revision v0.30; `exports_entitled_export`, ADR-018 point 5a)" as the third way. Revision v0.30 (DEC-512) made these texts. No change; the item closes with this evidence.

### E. The constitution's path in the inbox

Problem (inbox-constitution-path, PRG-4771). `raise_request` marks a change to approved text as a change to the constitution (`constitution: true`, which sends it to S, REQ-INB-04) only for the path `sdd/constitution.md`. Revision v0.42 moves the constitution of this repository to `docs/constitution.md`. A project that keeps it there would send such a change to its approver, not to S. No approved text names the path.

Text:
- ADR-019 point 2. Old: "when its subject marks a change to the constitution (`constitution: true`), else" New: "when its subject marks a change to the constitution (`constitution: true`; revision v0.43: `raise_request` sets the mark for a file at each path where the kit keeps the constitution, `sdd/constitution.md` and `docs/constitution.md`, so a project that keeps it at either path sends the change to S), else"

A second path can only send more changes to S, never fewer. The build follows the merge of v0.42.

### F. A GOD act that sets aside `sdd:key_invalid`

Problem (god-key-invalid-send, PRG-4219). A GOD act may set aside `sdd:key_invalid`, and then the request is created on a key in the state invalid (migration 0156). The check before the send (`cloud_job_refusal`, called by `cloud_claim`) still refuses it `key_invalid`, so the act has no effect there. D-082 gives a GOD act no limit except the named ones, so the set-aside list and the code stay. The send needs a key that the provider accepts; that is a fact of the provider, not a rule that an act sets aside. The text says so, and the statement of the risks says it before the approval.

Text:
- spec REQ-KEY-06. Old: "After that check, if the chosen key is in the state invalid, the request ends refused with the reason key invalid, and its reservation follows the rule for key unavailable." New: the same sentence, then "(Revision v0.43) A GOD act that sets aside `sdd:key_invalid` lets the request be created on a key in the state invalid (ADR-010 point 4). It does not change the check before the send: the provider refused that key, so no send can use it, and the request ends refused with the reason key invalid until the key's owner saves a new key. This is a fact of the provider, not a rule that an act sets aside. The statement of the risks of such an act says so before its approval (REQ-GOD-04)."
- ADR-010 point 4. Old: "A request whose chosen key is invalid is refused `key_invalid` at creation." New: the same, then "(Revision v0.43) A GOD act that sets this aside creates the request, but the check before sending still refuses the key (`cloud_job_refusal`), because the provider refused it; the act's statement of the risks says so (spec REQ-KEY-06)."

Build: today the statement of the risks shows the rule's plain sentence and undo note from app/src/domain/god.ts (`key_invalid`: "This is refused because the provider refused the stored key. Save a new key.", undo GOD_UNDO_RECORDED). It does not say that the send still refuses. A small code item adds that line to the statement for `sdd:key_invalid` (lows plan).

### G. `publish_event` is granted to no role

Problem (mod01-publish-event-grant, PRG-2705). T-MOD01-05 says "`read_module_events` (`[module:stream_not_permitted]`), granted to service_role only"; a reader can take "granted to service_role only" for `publish_event` too. Migration 0145_module_events.sql:136 revokes `publish_event` from public, anon, authenticated and service_role.

Text:
- tasks.md T-MOD01-05. Old: "and `read_module_events` (`[module:stream_not_permitted]`), granted to service_role only, and the `AFTER INSERT OR UPDATE` publishing trigger" New: "and `read_module_events` (`[module:stream_not_permitted]`), granted to service_role only (`publish_event` is granted to no role: only the database's own functions and the publishing trigger call it; tasks v0.57), and the `AFTER INSERT OR UPDATE` publishing trigger"

### H. The first run after a switch on while the mail settings do not match

Problem (notice-residuals-adr012, opened on the branch of batch 1a; the third delta review of T-STATE02-05, P-1). ADR-014 point 5 advances the kept counts on the first run after S switches SDD on, so growth of the time off is not sent later (REQ-MOD-06). ADR-012 point 3 says that a run whose mail settings are not verified, or changed since verification, "records that state and returns without sending". So when the settings do not match at that first run, no count advances. Residual 1: growth that comes later, while SDD is on, is then taken as time off, and the person gets no notice for it (the review's probe: 0 notices at the first working run, against 1 with no switch). Residual 2: a person admitted before the switch and never reached, with the mail verified again between the switch on and the first working run, gets a notice for the time off, because the database keeps only the last verification time.

Reading. REQ-MOD-06 (B): no job does work for the time off, and a notice that would have been sent then is not sent later. REQ-DAY-06 (B): a notice goes when the count is greater than the kept one, and the kept number advances only in the cases it names. The advance at the first run after the switch on is already an exception that REQ-MOD-06 makes to that list (ADR-014 point 5). The fix moves that exception to the first run whatever the mail state. It does not make a new one.
- REQ-MOD-06 holds: every person admitted before the switch has the growth of the time off taken into the kept count at the first run after the switch on, so no notice for it goes later. A person admitted while SDD was off is not in the advance, and REQ-DAY-06 applies to them, as the 27 cells of the review already show.
- REQ-DAY-06 holds: the first run comes at the job's next 15-minute slot after the switch on, also with the settings not matching, so only growth between the switch on and that run is taken. That window was already taken before this change. Growth after that run is above the kept count and is sent when the settings match again.
- ADR-012 point 3's "the first run after verification sends one notice to each person with something waiting" stays true for a first verification. When the mail was not verified before the switch, no notice would have been sent while SDD was off, so the first run with matching settings sends as that point says, and REQ-MOD-06 is not broken by it.
- The proof that the mail was verified before the switch: the stored verification time is before it, or any person has an `observed_at` before it. A run reaches people only while the settings match, so an observation before the switch proves a match before it, also when a later verification replaced the stored time. This closes residual 2 whenever any person was reached before the switch. It stays open only when the mail was verified before the switch, verified again after it, and no run reached anyone before the switch. In that case nothing that the database keeps proves the first verification.

Text:
- ADR-012 point 3. Old: "If the mail settings are not verified or have changed since verification (point 5), it records that state and returns without sending." New: the same, then "(Revision v0.43) One step comes before that return: at the first run after S switches SDD on (ADR-014 point 5), when the mail was verified before the switch, the run advances the kept count of each person admitted before the switch to the person's current count, sends nothing and records no sent notice, whatever the state of the mail settings at that run. The mail was verified before the switch when the stored verification time is before it, or when any person has an `observed_at` before it (a run reaches people only while the settings match)."
- ADR-012 point 3. Old: "The first run after verification sends one notice to each person with something waiting." New: the same, then "(Revision v0.43) That sentence applies to a first verification; after a later verification, a person gets a notice only when the count is greater than the kept one, as at any run. When the mail was not verified before a switch on, the first run with matching settings sends as this point says, because no notice would have been sent while SDD was off."
- ADR-014 point 5. Old: "the notice job's kept counts advance on its first run after switching on as on any run with no growth, so no notice for the time off is sent later;" New: the same, then "(revision v0.43) the first run does this also while the mail settings do not match their verification, when the mail was verified before the switch (ADR-012 point 3), so growth after that run is sent when the settings match again;"
- spec REQ-DAY-06. Old: "so neither a suppressed nor any other failed notice loses the growth;" New: "so neither a suppressed nor any other failed notice loses the growth (P, revision v0.43, implementing REQ-MOD-06: the first run after S switches SDD on also advances it, without a send, for each person admitted before the switch, when the mail was verified before the switch, whether or not the mail settings match at that run; ADR-012 point 3);"

No question for Stephen: the text follows from REQ-MOD-06 and REQ-DAY-06, and it narrows nothing that either requires. Build: a code low (notice-first-run-advance in the lows plan), after Gate 1.

### J. Remote MCP (the review of T-CH01-05, its four questions)

The approved texts settle each point, so none goes to Stephen.

J1. The registration limit (review H-1, Q1). ADR-017 point 6 accepts dynamic registration and names no limit. Registration needs no sign-in, so rows grow without limit, and the review computed that about 13,800 registrations stop the logical export. R-58 treats remote MCP as a public surface that S turns on; a public surface with no bound on stored rows is not what R-58's treatment ("every request needs a paired credential") covers. The numbers are a parameter in the analyst's range, as the 1000 open pairing codes of migration 0065 were (revision v0.41 item C), not a choice of policy. Default: at most 200 clients with no pairing, each removed after 24 hours, then a refusal with a declared code; at most 5 redirect URIs of 500 characters.
- ADR-017 point 6. Old: "accepts dynamic client registration (`mcp_clients`: the client's name and its redirect URIs);" New: "accepts dynamic client registration (`mcp_clients`: the client's name and its redirect URIs; revision v0.43: a registration needs no sign-in, so `register_mcp_client` takes an advisory lock, deletes each client with no pairing that is older than 24 hours, and refuses a new registration with a declared code while 200 clients with no pairing remain; a client holds at most 5 redirect URIs of at most 500 characters; a client with a pairing is never deleted by this rule);"
- plan.md, residual risks of section 25. Old: "Remote MCP is a public surface where S turns it on (R-58)." New: the same, then "(Revision v0.43) Its registration needs no sign-in and gives no access; at most 200 clients with no pairing are kept, each for at most 24 hours (ADR-017 point 6), so registrations cannot grow without limit or stop the backup. While the limit is full, a new honest client is refused until the oldest unpaired client is removed, at most 24 hours."

J2. Off, then on (Q2). ADR-017 point 2 settles it: `is_valid_credential` reads the switch at each request, so off makes no credential valid, and on makes each one that is not revoked and not expired valid again; the screen says so. REQ-CH-04's "ends every remote session" can be read as a revocation, so the text says it is not one.
- spec REQ-CH-04. Old: "and S turning it off ends every remote session at its next request." New: the same, then "(P, revision v0.43) Off does not revoke a credential: when S turns remote MCP on again, a credential that is not revoked and not expired works again (ADR-017 point 2); its person or S revokes it to end it for good."
- ADR-017 point 2. Old: "so turning remote MCP off ends every credential the flow made at its next request on any route." New: the same, then "(Revision v0.43) Off does not revoke: while the switch is off no such credential is valid, and when S turns it on again each one that is not revoked and not expired is valid again. To end a credential for good, its person or S revokes it; the Maintenance tab says so beside the switch."

J3. The label (Q3, L-6). REQ-CH-03 (B) says "a paired credential per person and device" and "pairing the same device again replaces it". ADR-017 point 6 labels a remote credential with the client's name, and point 2 replaces by person and label. The name is the client's own choice: two devices that give the same name share one label, so the second approval ends the first device's credential, and a client that takes the label of a CLI credential ends it (the review's probe). That is not "per person and device". So the label rule does not stay as the code has it: the replacement compares person, source and label, and a remote credential's label is its registered client's id, shown with its name. The approval page names a credential that the approval revokes (L-6), which is still needed when the same client pairs again.
- ADR-017 point 2. Old: "a new pairing for the same person and device label revokes the earlier one in the same transaction. Each credential records its `source` (`cli`, `remote_mcp`)." New: the same, then "(Revision v0.43) The replacement compares the person, the source and the label, so a pairing of one source never revokes a credential of the other. For source `remote_mcp` the label is the registered client's id (`mcp_clients.id`), shown with the client's name, because the name is the client's own choice and two devices can give the same name; a client that keeps its registration replaces its earlier credential, as pairing the same device again does (REQ-CH-03). When the approval revokes a valid credential, the approval page names that credential and says so before the person approves."

J4. Agent accounts (Q4). At a2ec7c9e7, app/src/app/api/v1/tools/route.ts lists a tool only when `is_admitted` is true for the caller, and its header says "A caller who is not admitted (an agent or service identity too) sees no tool". REQ-CH-03 gives the CLI and both MCP forms to "an agent account's credential (§31)", REQ-CH-05 says "a caller sees only the tools their rights allow", and ADR-017 point 7 says "A service credential reaches the same tools; ADR-019 states its rights". So the text is not open: an agent account sees the tools whose routes its rights allow. No text change. It is a code finding on T-CH01-03, medium (a (B) requirement has no effect for agent accounts; no security harm). It goes into the lows plan as its own item, fixed with or right after T-CH01-05, because the MCP endpoint lists and refuses tools by the same route.


After v0.42 merges into this branch: spec 0.50 to 0.51 (the header, the paragraph "Decided for SPEC v0.51", one row of the source table); tasks 0.56 to 0.57 (the header, derives_from, one changelog row); plan 0.52 to 0.53 (the header, derives_from).

## 3. Changes to the approved subject

| File | Items |
|---|---|
| sdd/plan/plan.md | A, J, V |
| sdd/specs/sdd-first-gui/spec.md | B1, B2, C, F, H, J, V |
| sdd/plan/adr/ADR-019-agent-account-inbox-runner.md | B1, B2, E |
| sdd/plan/adr/ADR-017-access-channels.md | C, J |
| sdd/plan/adr/ADR-010-provider-keys.md | F |
| sdd/plan/adr/ADR-012-turn-notices.md | H |
| sdd/plan/adr/ADR-014-module-declaration-and-switch.md | H |
| sdd/tasks/tasks.md | G, V |

## 4. The state rule (DEC-248)

| Item | States touched | Clauses |
|---|---|---|
| A | The case of a repository; a setup in progress | (1) one definition in the code, the plan and the guide; (3) the refusal guards the record |
| B1 | The request of an act kind after its act | (2) one answer for the request and the act; (4) the reader sees the act's outcome |
| B2 | A gate request whose subject is superseded | (2) the stale reading and the gate's guard read one function |
| C | The note's sent state | (3) who may set it |
| E | The constitution mark of a request | (1) the paths are named once |
| F | A request created by a GOD act on an invalid key | (5) the statement names the outcome before the act |
| G | None | none |
| H | The kept count at the first run after a switch on | (3) the advance no longer depends on the mail state; (4) the proof of an earlier verification is read from stored rows |

## 5. Questions for Stephen

Asked by the coordinator with the approval of v0.42 (AskUserQuestion of 2026-12-24, shown 17:50 and answered 17:56 +07; verbatim in sdd/records/evidence/stephen-questions-2026-12-24.md on the records branch):
- Q1 (item B1): "Chuyển thành "đã duyệt" (Recommended)" - DEC-571.
- Q2 (item C): "Chỉ người đã đăng nhập (Recommended)" - DEC-572.
- Q4 (staging pushes): "Còn hiệu lực tới hết SDD (Recommended)" - DEC-573. No text in this revision.
- Q3 (the place of the organization alert): no answer in the result. It stays open and holds no text of this revision.

No other question before the Gate 1 question.

## 6. Items reviewed and not included

- god02-mod01-merge-point (PRG-2688): ADR-014 point 4 accepts a write while a module is off when a GOD act that sets the switch aside applies or when a declared core writer writes; ADR-016 point 4 makes `god_set_aside` the reader of the applying act. Both apply, so neither "governs" the other, and no text is needed. The open part is in the code: `god_acts_guard` and some functions, `create_pairing_code` among them, select the applying act inline and not through one function such as `god_act_subject_id`, against DEC-248 clause 2. That is a code low (lows plan), not a question.
- sm2-revision (PRG-2832): revision v0.26.8 was approved (DEC-415); it closes with evidence.
- sm-audit-gaps (PRG-1810): audit work, not text.
- db1-10-views-flag, db1-9-admission-ended, c8-authority-first: the text was done (v0.28; DEC-416); code only.
- ent01-03-files-conflict (PRG-3715): tasks.md lists app/src/domain/notices.ts, app/src/config/installation.ts and app/installer/** for T-ENT01-03 at a2ec7c9e7; it closes with evidence.
- agt01-gate2-known-gap (PRG-3263): named in the Gate 2 question of SDD-AGT-01 (DEC-469).
- AGT-4: the row stays in the holder's inbox (REQ-INB-04); the Grant control and the waiting count follow the guard. Code only.
- INST-3 to INST-11, AGT-2, AGT-3, AGT-5: code, tests or guide words.
- Acts of Stephen, packages outside the remaining eight, and items due at the release candidate, after SDD or with the CHAT revision: not before a Gate 2 of the remaining packages.

## 7. Path to governing and the build work (ordered, no dates; DEC-359)

1. v0.42 merges into this branch; item V is written; the PRG and DEC numbers are renumbered.
2. An independent review of the candidate to 0 high, 0 medium and 0 low.
3. The Gate 1 question to Stephen, naming the package commit.
4. Build after Gate 1: B1 and B2 (the act triggers, request_state, one function for the superseded check; a migration), C (the approval route and `send_notes`; a migration), E (raise_request; a migration), F (the statement line for `sdd:key_invalid`), H (the notice job). INST-1 is built in batch 2 now, because REQ-INST-03 already asks for it.

## 8. Review history

None yet.
