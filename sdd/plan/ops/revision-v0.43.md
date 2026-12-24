---
id: REV-SDD-043
title: Revision v0.43 - change manifest (the texts that the remaining SDD work needs before its Gate 2s)
date: 2026-12-24
status: draft, candidate 2 (the 16 findings of the review of candidate 1 corrected; every item written except V; items B1 and C follow Stephen's answers DEC-571 and DEC-572). Item V and the renumbering wait for the merge of v0.42. The PRG and DEC numbers of this branch are provisional until it merges.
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
| A | The three setup cases and a setup that stopped (INST-2; with INST-1) | Yes: plan section 28, REQ-INST-01 | INST-1 refusal (batch 2 of the lows plan, in work) |
| B1 | What an act-kind request reads when its act is done after a decline, and the one stale case of item B2 (AGT-1, scenario 1) | Yes (DEC-571): REQ-INB-03, AC-INB-01, ADR-019 point 3 | The act triggers, or request_json (after Gate 1) |
| B2 | A gate request whose subject can no longer be approved (AGT-1, scenario 2) | Yes: REQ-INB-03, ADR-019 point 3 | request_state reads it stale (after Gate 1) |
| C | Who sends an improvement note (the paired credential) | Yes (DEC-572): REQ-CH-06, REQ-NOTE-02, ADR-017 point 4, plan section 26 R-60 | send_notes and its route refuse a bearer (after Gate 1) |
| D | The core writer kind row trigger (ent01-row-trigger-writer) | No: ADR-014 points 1 and 4 already name it (revision v0.30) | None; the item closes with evidence |
| E | The constitution's path in the inbox (inbox-constitution-path) | Yes: ADR-019 point 2 | raise_request marks both paths (after Gate 1 and after v0.42) |
| F | A GOD act that sets aside `sdd:key_invalid`, `sdd:ai_paused` or `sdd:profile_unavailable` (god-key-invalid-send) | Yes: REQ-KEY-06, ADR-010 point 4 | The statement of the risks names the effect for the three codes, and the comment of create_inference_request is corrected (code lows) |
| G | `publish_event` is granted to no role (mod01-publish-event-grant) | Yes: T-MOD01-05 | None: 0145_module_events.sql:136 already revokes it |
| H | Each person's first reach after a switch on while the mail settings do not match (notice-residuals-adr012, branch 1a) | Yes: ADR-012 point 3, ADR-014 point 5, REQ-DAY-06 | The notice job (a code low after Gate 1) |
| J | Remote MCP: the registration, off then on, the credential label, agent accounts (the four questions of the review of T-CH01-05) | Yes for J1 to J3: ADR-017 points 2 and 6, plan section 25 R-58, REQ-CH-04; no for J4 | J1 and J3 on the T-CH01-05 branch; J4 a code finding on T-CH01-03 |
| V | Versions and headers | Yes, after v0.42 merges | None |

## 2. The change

### A. The three setup cases

Problem. Plan section 28 says "greenfield: no `sdd/`; brownfield: files but no `sdd/sdd.toml`; bluefield: an `sdd/sdd.toml` from an earlier kit". A repository with source files and no `sdd/` is both greenfield and brownfield by that text. The code (install_contract.detect_case), its module text and the guide (docs/guide/kit.md:82) use another rule, and spec REQ-INST-01 ("a new repository (greenfield), an existing one (brownfield)") agrees with the code. A setup that stopped before it wrote `sdd/sdd.toml` is brownfield by the code; the audit (INST-1) showed that a second setup then writes over the first one's record.

Text:
- plan.md section 28, Mechanism. Old: "detects the case (greenfield: no `sdd/`; brownfield: files but no `sdd/sdd.toml`; bluefield: an `sdd/sdd.toml` from an earlier kit);" New: "detects the case (revision v0.43: greenfield, nothing but `.git` and the kit's `.sdd/`; brownfield, other files and no `sdd/sdd.toml`; bluefield, an `sdd/sdd.toml` from an earlier setup; a repository with source files and no `sdd/` is brownfield);"
- plan.md section 28, Mechanism. Old: "and a new `sdd_init.py undo` restores that tree. The EVOLVE package" New: "and a new `sdd_init.py undo` restores that tree. (Revision v0.43) A setup that stopped before it wrote `sdd/sdd.toml` is brownfield by this rule, and its record `.sdd/setup.json` stays: while that record exists, a new setup writes nothing and names the undo of the earlier one as the first step. The EVOLVE package"

- spec REQ-INST-01. Old: "one partly set up by an earlier version (bluefield)" New: "one with an `sdd/sdd.toml` from an earlier setup (bluefield; revision v0.43)". The old words made a setup that stopped bluefield, against the plan text above.

REQ-INST-03 already asks that the undo returns the tree taken before setup, which the refusal keeps true.

### B1. A request after a later act (DEC-571)

Problem (AGT-1, scenario 1). For the kinds `gate1`, `gate2`, `acceptance` and `god_act`, the act's own trigger closes the request only while it is `pending`. The person that the rule names can decline the request in the inbox and later do the act on the gate's or the act's own screen. The request then reads `declined` for all time, while the act's own record says that it was done. ADR-019 point 3 says that the act's own record is the grant, so two records of one subject disagree. The texts said nothing of this order.

Answer. Stephen chose "Chuyển thành "đã duyệt" (Recommended)" (DEC-571): the request follows the real outcome, and the history keeps the decline.

Text:
- spec REQ-INB-03, after the sentence of item B2. New: "(Revision v0.43, DEC-571) A declined request of kind `gate1`, `gate2`, `acceptance` or `god_act` follows its act. When the gate's approval or acceptance, or the applied GOD act, is recorded later for the same subject, the request becomes granted. Its decline record stays, as every decline record does, so the history shows both. (Revision v0.43) A pending request that is stale only because of `sdd:revision_superseded` (the sentence before) also becomes granted when its act is recorded, for example by a GOD act that sets that rule aside. A request that is stale because its raiser no longer passes the raiser checks, or because its subject changed, stays stale. A withdrawn request does not change, and a GOD act that is cancelled after a decline leaves the request declined."
- spec AC-INB-01. Old: "The person the rule names can decline a gate, acceptance or GOD act request with a decline record, no verdict being written;" New: the same, then "(SPEC v0.51, DEC-571) when that person approves or accepts the same subject later on the gate's own screen, or the GOD act is applied later, the request reads granted and the decline record is unchanged;"
- ADR-019 point 3. Old: "a cancelled GOD act makes it `declined`." New: the same, then "(Revision v0.43, DEC-571) The same triggers also close a `declined` request of these kinds when the act's own record for the same subject comes (the subject digest of point 3 matches). An approval, an acceptance or an applied GOD act makes it `granted`, and `closed_at` takes the time of that record. (Revision v0.43) They also close as `granted` a pending request that reads stale only because of `sdd:revision_superseded` (the superseded reading of this point). A request that reads stale for another reason (its raiser, revision v0.27.4 Q7, or a changed digest) still closes as `stale`. The decline record stays, append-only. `request_json` gives the request's state and, when a decline record exists, that record too. A cancelled GOD act does not change a declined request, and a withdrawn request never changes."

The analyst's choices inside the answer. DEC-571 is about a declined request only, and the B1 text says no more than that. The one stale case is a consequence of item B2, not of DEC-571: before B2, a request of a superseded revision was pending and its act closed it as granted; B2 makes it read stale, and the narrow case keeps that outcome when the act is recorded. A request that is stale because of its raiser stays stale, as AC-INB-01 (revision v0.27.4 Q7, approved) requires, and so does a request whose subject digest changed. A withdrawn request stays withdrawn, because its raiser ended it and no party is waiting on it. A cancelled GOD act after a decline changes nothing, because a cancellation is not an outcome that grants.

### B2. A gate request whose subject can no longer be approved

Problem (AGT-1, scenario 2). An agent raises a `gate1` request for revision R1. The approver approves a newer revision R2 that does not build on R1. `gate1_approve` then refuses R1 (`sdd:revision_superseded`), but R1's digest does not change, so `request_state` never reads the request stale. It stays "Waiting" in the inbox and in each notice count until a person declines it.

Text:
- spec REQ-INB-03. Old: "a request whose subject changed is shown as stale and cannot be granted, and its raiser raises a new one." New: the same sentence, then "(Revision v0.43) A request of kind `gate1`, `gate2` or `acceptance` is also stale when the gate's own rule refuses its subject because a newer approved revision exists that the subject does not build on (`sdd:revision_superseded`). It then leaves the waiting list of the inbox and the waiting count of the email notices."
- ADR-019 point 3. Old: "(ADR-016's `god_canonical_json`)." New: the same, then "(Revision v0.43) `request_state` also reads a pending `gate1`, `gate2` or `acceptance` request stale while the gate's own function would refuse its subject with `sdd:revision_superseded`; it reads this through one function that the gate's guard also calls (for `gate2` and `acceptance`, a new function in place of the inline check), so the two cannot disagree (DEC-248 clause 2)."

A GOD act can set aside `sdd:revision_superseded` and approve such a revision. Then the act is recorded while the request reads stale only for that reason, and the narrow case of item B1 makes the request granted.

### C. Who sends an improvement note (DEC-572)

Problem. A paired credential (REQ-CH-03) has the person's rights. REQ-CH-06 has a closed list of the acts that need the person's signed-in session, and the send of an improvement note was not in it. So a program that holds a member's paired credential previews and sends a note, and the record says that the member sent it. Against that: the matrix row "only a person sends, after the preview" (spec line 94), REQ-NOTE-02 and R-60. The review of batch 1b found no text that settled it.

Answer. Stephen chose "Chỉ người đã đăng nhập (Recommended)" (DEC-572): an agent still writes and previews, and the person presses send on the web page.

Text:
- spec REQ-CH-06. Old: "Their routes are approval routes. In this requirement, an approval route is a route that refuses any bearer, also the credential of an agent that REQ-GOD-02 accepts on other routes." New: the same, then "(P; revision v0.43, DEC-572) The send of improvement notes (REQ-NOTE-02; the writing method of `/api/v1/notes/send` and the function `send_notes`) is session-only as well, so it joins this list as its eleventh act. A paired credential and an agent account's credential still write and edit a note and read its preview (the tools `note_write`, `note_edit`, `note_preview` and `notes_list`); only the person's signed-in browser session sends it, after a preview that the person sees there. A GOD act that names `channel:approval_needs_session` runs `send_notes` as it runs the other acts of this list (D-082). Its statement of the risks shows the exact text of each note that the act sends, as the preview gives it. The act does not send a note whose text changed after the approval."
- spec REQ-NOTE-02. Old: "Nothing is sent in the background. A send a person starts after a preview is neither telemetry nor CyberSkill access." New: the same, then "(P; revision v0.43, DEC-572) In the application, the person sends in their own signed-in browser session; the send refuses a paired credential and an agent account's credential (REQ-CH-06), which still write and preview notes. A program that reads a note or its preview can copy the text out of the installation, and the installation cannot stop that (R-60). The send rule makes the sent record name the person who sent, and it gives the issue link only in that person's session." The words "In the application" keep the kit's `sdd_note.py send` (T-NOTE01-02), which has no browser session, out of this sentence.
- plan.md section 26. Old: "**Residual risk (R-60).** Text the scan and the rule do not recognise can be sent by the person who sends it." New: the same, then "(Revision v0.43) A program that holds a paired or agent credential can read a note or its preview and copy the text out itself; no person sees it first, and the installation cannot stop that. The send rule (REQ-NOTE-02, DEC-572) keeps only the sent record and the issue link to the person's session."
- ADR-017 point 4. Old: "designating a project's evidence reviewer and turning "Require full separation" on or off. When a marked path" New: "designating a project's evidence reviewer and turning "Require full separation" on or off, and, by revision v0.43 (DEC-572), the send of improvement notes (`POST /api/v1/notes/send`). When a marked path"
- ADR-017 point 4. Old: "`designate_evidence_reviewer` and `set_full_separation`) stay granted" New: "`designate_evidence_reviewer` and `set_full_separation`; and, by revision v0.43, `send_notes`) stay granted"

Build after Gate 1: the declaration marks `POST /api/v1/notes/send` as an approval route, so `_lib.ts` refuses any bearer with `approval_needs_session`, and `send_notes` refuses a channel other than `session` with the same code, as the functions of the list do. The tools of point 3 already declare no send tool (the 1b branch, modules.ts: "No tool sends a note"). Tests: a paired credential and an agent's credential get 403 `approval_needs_session` on the send and 200 on the preview. A GOD act runs `send_notes` (D-082 gives it no third exception): the branch of batch 1b keeps it outside a GOD act today, and its implementer changes that; the statement of the risks shows the previewed text.

The residual (the copy through the preview) does not change Stephen's answer: the harm of the option that he did not take was that a note could leave before a person reads it, and the copy path exists with either option. The Gate 1 question says this in plain words.

### D. The core writer kind row trigger

Item ent01-row-trigger-writer (PRG-3728) asks that ADR-014 points 1 and 4 name the core writer kind `row trigger`, as ADR-018 point 5a needs. At a2ec7c9e7, ADR-014 point 1 names "kind `row trigger`: a trigger function on a module's table that keeps only the rows it allows (ADR-018 point 5a)", and point 4 lists "*A row trigger* (revision v0.30; `exports_entitled_export`, ADR-018 point 5a)" as the third way. Revision v0.30 (DEC-512) made these texts. No change; the item closes with this evidence.

### E. The constitution's path in the inbox

Problem (inbox-constitution-path, PRG-4771). `raise_request` marks a change to approved text as a change to the constitution (`constitution: true`, which sends it to S, REQ-INB-04) only for the path `sdd/constitution.md`. Revision v0.42 moves the constitution of this repository to `docs/constitution.md`. A project that keeps it there would send such a change to its approver, not to S. No approved text names the path.

Text:
- ADR-019 point 2. Old: "when its subject marks a change to the constitution (`constitution: true`), else" New: "when its subject marks a change to the constitution (`constitution: true`; revision v0.43: `raise_request` refuses a change to `sdd/constitution.md` or `docs/constitution.md` that does not carry `constitution: true`, so a project that keeps the constitution at either path sends the change to S), else"

A second path can only send more changes to S, never fewer. The build follows the merge of v0.42.

### F. A GOD act that sets aside `sdd:key_invalid`, `sdd:ai_paused` or `sdd:profile_unavailable`

Problem (god-key-invalid-send, PRG-4219). A GOD act may set aside `sdd:key_invalid`, and then the request is created on a key in the state invalid (create_inference_request, migration 0156). The check before the send (`cloud_job_refusal`, called by `cloud_claim`) still refuses it `key_invalid`, so the act has no effect there. The reason: a set-aside holds only inside the applying act's transaction (REQ-GOD-11), and the check before the send runs later and reads `inference_request_refusal` again. The same holds for `sdd:ai_paused` and `sdd:profile_unavailable`. D-082 gives a GOD act no limit except the named ones, so the set-aside list and the code stay. The text says what happens, and the statement of the risks says it before the approval.

Text:
- spec REQ-KEY-06. Old: "After that check, if the chosen key is in the state invalid, the request ends refused with the reason key invalid, and its reservation follows the rule for key unavailable." New: the same sentence, then "(Revision v0.43) A GOD act that sets aside `sdd:key_invalid` lets the request be created on a key in the state invalid (ADR-010 point 4). A set-aside holds only inside the applying act (REQ-GOD-11), so the check before the send refuses the key again, and the request ends refused with the reason key invalid until the key's owner saves a new key. The same holds for `sdd:ai_paused` and `sdd:profile_unavailable`, because the check before the send reads them again. The statement of the risks of such an act says so for each of the three codes before its approval (REQ-GOD-04)."
- ADR-010 point 4. Old: "A request whose chosen key is invalid is refused `key_invalid` at creation." New: the same, then "(Revision v0.43) A GOD act that sets this aside creates the request. A set-aside holds only inside the applying act (spec REQ-GOD-11), so the check before sending (`cloud_job_refusal`) refuses the key again. The same holds for `sdd:ai_paused` and `sdd:profile_unavailable`, which that check also reads again. The act's statement of the risks says so (spec REQ-KEY-06)."

Build: today the statement of the risks shows the rule's plain sentence and undo note from app/src/domain/god.ts. It does not say that the send still refuses. A small code item adds that line for the three codes (lows plan, god-key-invalid-statement). A second code item corrects the comment of create_inference_request (schema snapshot line 5309), which gives the wrong reason (lows plan, god-key-invalid-comment).

### G. `publish_event` is granted to no role

Problem (mod01-publish-event-grant, PRG-2705). T-MOD01-05 says "`read_module_events` (`[module:stream_not_permitted]`), granted to service_role only"; a reader can take "granted to service_role only" for `publish_event` too. Migration 0145_module_events.sql:136 revokes `publish_event` from public, anon, authenticated and service_role.

Text:
- tasks.md T-MOD01-05. Old: "and `read_module_events` (`[module:stream_not_permitted]`), granted to service_role only, and the `AFTER INSERT OR UPDATE` publishing trigger" New: "and `read_module_events` (`[module:stream_not_permitted]`), granted to service_role only (`publish_event` is granted to no role: only the database's own functions and the publishing trigger call it; tasks v0.57), and the `AFTER INSERT OR UPDATE` publishing trigger"

### H. The first reach after a switch on while the mail settings do not match

Problem (notice-residuals-adr012, opened on the branch of batch 1a; the third delta review of T-STATE02-05, P-1). ADR-014 point 5 advances the kept counts on the first run after S switches SDD on, so growth of the time off is not sent later (REQ-MOD-06). ADR-012 point 3 says that a run whose mail settings are not verified, or changed since verification, "records that state and returns without sending". So when the settings do not match at that first run, no count advances. Residual 1: growth that comes later, while SDD is on, is then taken as time off, and the person gets no notice for it (the review's probe: 0 notices at the first working run, against 1 with no switch). Residual 2: a person admitted before the switch and never reached, with the mail verified again between the switch on and the first working run, gets a notice for the time off, because the database keeps only the last verification time.

Reading. REQ-MOD-06 (B): no job does work for the time off, and a notice that would have been sent then is not sent later. REQ-DAY-06 (B): a notice goes when the count is greater than the kept one, and the kept number advances only in the cases it names. The advance at the first run after the switch on is already an exception that REQ-MOD-06 makes to that list (ADR-014 point 5). The fix moves that exception to the first run whatever the mail state. It does not make a new one.
- REQ-MOD-06 holds: every person who was a current member before the switch on (the people of ADR-012 point 3) has the growth of the time off taken into the kept count at the person's first reach after the switch on, so no notice for it goes later. A person whose first current membership began after the switch on is not in the advance, and REQ-DAY-06 applies to them, as the 27 cells of the review already show.
- REQ-DAY-06 holds: the first reach of a person comes at the job's next 15-minute slot after the switch on, or at a later run when a run reaches its deadline, also with the settings not matching, so only growth between the switch on and that reach is taken. That window was already taken before this change. Growth after that reach is above the kept count and is sent when the settings match again.
- ADR-012 point 3's "the first run after verification sends one notice to each person with something waiting" stays true for a first verification. When the switch on recorded no verification, no notice would have been sent while SDD was off, so the first run with matching settings sends as that point says, and REQ-MOD-06 is not broken by it.
- Which people, and when (review M-6, M-7). The advance is per person, at each person's first reach after the switch on, not at one run: a run that stops at its deadline leaves people to the next run, and they get the advance there. The advance records the reach (`observed_at`), so it occurs once for each person. The people are those of the code's resumedSince rule (notices.ts): a kept observation older than the switch on, or never reached with the earliest current membership begun before it. The rule is written once, in ADR-012 point 3; ADR-014 point 5 and REQ-DAY-06 refer to it. A person whose first current membership began after the switch on gets no advance.
- The proof that the mail was verified before the switch (review M-8). The switch on records whether a stored verification time existed then. The rule reads only that record, so the fact has one source, also when a later verification replaces the stored time. For a switch on made before this revision's migration, no record exists; the migration writes it once from the stored rows (a stored verification time before the switch on, or any `observed_at` before it, since a run reaches people only while the settings match). So the inference from observations stays only in that one-time step. The case that candidate 1 left open (verified before, verified again after, no person reached before) is closed for every switch on made after the migration.

Text:
- ADR-012 point 3. Old: "If the mail settings are not verified or have changed since verification (point 5), it records that state and returns without sending." New: the same, then "(Revision v0.43) One step comes before that return. When S switches SDD on, the switch records whether the mail settings had been verified before it, that is, whether a stored verification time existed (ADR-014 point 5). When it records yes, each person's first reach after the switch on advances the person's kept count to the current count, sends nothing and records no sent notice, whatever the state of the mail settings at that reach. The advance records the reach (`observed_at`), as any reach does, so it occurs once for each person, and a person that a run leaves at its deadline gets it at a later run. A person needs the advance when the person's kept observation is older than the switch on, or when the person was never reached and the person's earliest current membership began before the switch on. A person whose first current membership began after the switch on gets no advance, and REQ-DAY-06 applies to that person. For a switch on made before this revision's migration, the migration writes the record once from the stored rows: yes when the stored verification time is before the switch on, or when any person has an `observed_at` before it (a run reaches people only while the settings match). The rule reads only the record."
- ADR-012 point 3. Old: "The first run after verification sends one notice to each person with something waiting." New: the same, then "(Revision v0.43) That sentence applies to a first verification; after a later verification, a person gets a notice only when the count is greater than the kept one, as at any run. When the switch on recorded no verification, the first run with matching settings sends as this point says, because no notice would have been sent while SDD was off."
- ADR-014 point 5. Old: "the notice job's kept counts advance on its first run after switching on as on any run with no growth, so no notice for the time off is sent later;" New: the same, then "(revision v0.43) the switch on records whether the mail settings had been verified before it; when they had, the advance occurs at each person's first reach after the switch on, also while the mail settings do not match their verification (ADR-012 point 3), so growth after that reach is sent when the settings match again;"
- spec REQ-DAY-06. Old: "so neither a suppressed nor any other failed notice loses the growth;" New: "so neither a suppressed nor any other failed notice loses the growth (P, revision v0.43, implementing REQ-MOD-06: each person's first reach after S switches SDD on also advances it, without a send, when the switch on recorded that the mail settings had been verified. This holds whether or not the settings match at that reach. ADR-012 point 3 names the people it covers);"

No question for Stephen: the text follows from REQ-MOD-06 and REQ-DAY-06, and it narrows nothing that either requires. Build: a code low (notice-first-run-advance in the lows plan), after Gate 1, with the migration that adds the switch-on record and fills it once.

### J. Remote MCP (the review of T-CH01-05, its four questions)

The approved texts settle each point, so none goes to Stephen. J1 follows the coordinator's decision on review H-2 (way a).

J1. The registration (review of T-CH01-05 H-1 and Q1; review of candidate 1 H-2). ADR-017 point 6 accepts dynamic registration and names no limit. Registration needs no sign-in, so rows grow without limit, and the review of T-CH01-05 computed that about 13,800 registrations stop the logical export. Candidate 1 bounded the table (200 clients with no pairing, 24 hours), but then a party that registers again and again keeps every new honest client out for as long as it continues. So the registration stores nothing. RFC 7591 lets the server choose the client id and does not require it to keep a registration. The client id carries the name, the redirect URIs, the time of issue and a random part, with a keyed hash under a key of the installation. The row is written only when a person approves a pairing. There is then no table to fill, no number to choose and no lockout. It fits ADR-017: registration stays dynamic, the redirect URI must still match exactly (now against the URIs that the verified id carries), the label is the random part (J3), and L-6 is unchanged. The length bound keeps the authorization address within what browsers and proxies accept: 1,000 characters for all redirect URIs of a registration gives a client id of about 2,200 characters and an address under 4 KB, half of the common 8 KB limit. The key is a database row so that `approve_pairing` checks the id itself; a key held only by the server process would let a caller of the function write a client that the installation never issued.
- spec REQ-CH-04. Old: "so no outside identity service is added. [D-068, v0.8 proposal 2; AC-CH-02]" New: "so no outside identity service is added. (P, revision v0.43) A registration needs no sign-in, so it stores nothing. The client id cannot be forged and opens only on the installation that issued it, and a client's row exists only after a person approves its pairing. The redirect addresses of one registration are bounded in length, so that the address of the approval page stays within what browsers and proxies accept (ADR-017 point 6). [D-068, v0.8 proposal 2; AC-CH-02]"
- ADR-017 point 6. Old: "accepts dynamic client registration (`mcp_clients`: the client's name and its redirect URIs);" New: "accepts dynamic client registration (`mcp_clients`: the client's name and its redirect URIs; revision v0.43: written only at an approval, see the end of this point);"
- ADR-017 point 6. Old: "returns that credential once. No outside identity service is involved." New: the same, then "(Revision v0.43) A registration needs no sign-in, so it stores nothing. The client id that it returns carries the client's name, its redirect URIs, the time of issue and a random part that the server makes (the registration id), with a keyed hash (HMAC-SHA256) of these under the installation's client key. The client key is one row that the installation makes at its migration. No role reads it: only the functions that issue and open a client id read it, `approve_pairing` among them, so the database checks each id itself. The key is never exported or logged. A client has at most 5 redirect URIs, each of at most 500 characters and all together at most 1,000 characters. With that bound the address of `/connect/mcp` stays under 4 KB, half of the 8 KB request line that common proxies accept. Each use opens the id, checks its hash and matches the redirect URI exactly against the URIs that the id carries. The approval writes the `mcp_clients` row (its id is the registration id) and the pairing in one transaction; only the registration id is stored, never the client id. A later use of an approved client reads its row. A new database makes a new key: a client id that no person approved then no longer opens, and its client registers again; an approved client keeps its row. A rotation of the service role key does not change the client key."
- plan.md, residual risks of section 25. Old: "Remote MCP is a public surface where S turns it on (R-58)." New: the same, then "(Revision v0.43) Its registration needs no sign-in and gives no access. It stores nothing: a client's row is written only when a person approves its pairing (ADR-017 point 6). So registrations cannot fill a table or stop the backup, and no party can keep a new client out. The client id is checked at each use, and each pairing still needs a person's approval."

J2. Off, then on (Q2). ADR-017 point 2 settles it: `is_valid_credential` reads the switch at each request, so off makes no credential valid, and on makes each one that is not revoked and not expired valid again; the screen says so. REQ-CH-04's "ends every remote session" can be read as a revocation, so the text says it is not one.
- spec REQ-CH-04. Old: "and S turning it off ends every remote session at its next request." New: the same, then "(P, revision v0.43) Off does not revoke a credential: when S turns remote MCP on again, a credential that is not revoked and not expired works again (ADR-017 point 2); its person or S revokes it to end it for good."
- ADR-017 point 2. Old: "so turning remote MCP off ends every credential the flow made at its next request on any route." New: the same, then "(Revision v0.43) Off does not revoke: while the switch is off no such credential is valid, and when S turns it on again each one that is not revoked and not expired is valid again. To end a credential for good, its person or S revokes it; the Maintenance tab says so beside the switch."

J3. The label (Q3, L-6; review of candidate 1 M-9, M-10). REQ-CH-03 (B) says "a paired credential per person and device" and "pairing the same device again replaces it". ADR-017 point 6 labels a remote credential with the client's name, and point 2 replaces by person and label. The name is the client's own choice: two devices that give the same name share one label, so the second approval ends the first device's credential, and a client that takes the label of a CLI credential ends it (the review's probe). That is not "per person and device". So the replacement compares person, source and label, and a remote credential's label is its registration id, shown with its name. A client that registers again gets a new label, so its earlier credential stays until it expires or is revoked; the approval page lists the person's other valid remote credentials with the same name, so the person sees them. The approval page names a credential that the approval revokes (L-6), which is still needed when the same client pairs again.
- ADR-017 point 2. Old: "a new pairing for the same person and device label revokes the earlier one in the same transaction. Each credential records its `source` (`cli`, `remote_mcp`)." New: the same, then "(Revision v0.43) The replacement compares the person, the source and the label, so a pairing of one source never revokes a credential of the other. For source `remote_mcp` the label is the client's registration id (point 6; also `mcp_clients.id`), shown with the client's name. The name is the client's own choice, and two devices can give the same name. A client that keeps its registration replaces its earlier credential, as pairing the same device again does (REQ-CH-03). A client that registers again has a new label, and its earlier credential stays valid until it expires or is revoked. The approval page lists the person's other valid remote credentials with the same client name. When the approval revokes a valid credential, the approval page names that credential and says so before the person approves."
- ADR-017 point 6. Old: "labelled with the client's name;" New: "labelled with the client's registration id (point 2), shown with its name;"

J4. Agent accounts (Q4). At a2ec7c9e7, app/src/app/api/v1/tools/route.ts lists a tool only when `is_admitted` is true for the caller, and its header says "A caller who is not admitted (an agent or service identity too) sees no tool". REQ-CH-03 gives the CLI and both MCP forms to "an agent account's credential (§31)", REQ-CH-05 says "a caller sees only the tools their rights allow", and ADR-017 point 7 says "A service credential reaches the same tools; ADR-019 states its rights". So the text is not open: an agent account sees the tools whose routes its rights allow. No text change. It is a code finding on T-CH01-03, medium (a (B) requirement has no effect for agent accounts; no security harm). It goes into the lows plan as its own item, fixed with or right after T-CH01-05, because the MCP endpoint lists and refuses tools by the same route.


After v0.42 merges into this branch: spec 0.50 to 0.51 (the header, the paragraph "Decided for SPEC v0.51", one row of the source table); tasks 0.56 to 0.57 (the header, derives_from, one changelog row); plan 0.52 to 0.53 (the header, derives_from).

## 3. Changes to the approved subject

| File | Items |
|---|---|
| sdd/plan/plan.md | A, C, J, V |
| sdd/specs/sdd-first-gui/spec.md | A, B1, B2, C, F, H, J, V |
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
| F | A request created by a GOD act that sets aside a check that the send reads again | (5) the statement names the outcome before the act |
| G | None | none |
| H | The kept count at each person's first reach after a switch on | (1) the people covered are named once (ADR-012 point 3); (3) the advance no longer depends on the mail state; (2) one record holds the earlier verification |
| J | A remote MCP client before and after approval | (3) only an approval writes a client row; (2) the database checks the id with one key |

## 5. Questions for Stephen

Asked by the coordinator with the approval of v0.42 (AskUserQuestion of 2026-12-24, shown 17:50 and answered 17:56 +07; verbatim in sdd/records/evidence/stephen-questions-2026-12-24.md on the records branch):
- Q1 (item B1): "Chuyển thành "đã duyệt" (Recommended)" - DEC-571.
- Q2 (item C): "Chỉ người đã đăng nhập (Recommended)" - DEC-572.
- Q4 (staging pushes): "Còn hiệu lực tới hết SDD (Recommended)" - DEC-573. No text in this revision.
- Q3 (the place of the organization alert): no answer in the result. It stays open and holds no text of this revision.

No other question before the Gate 1 question. The Gate 1 question says in plain words the residual of item C: a program that can read a note can copy its text out, with either answer of Q2; the answer decides only who presses send and whom the record names.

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
4. Build after Gate 1: B1 and B2 (the act triggers, request_state, one function for the superseded check; a migration), C (the approval route, `send_notes` and its GOD path; a migration), E (raise_request; a migration), F (the statement line for the three codes and the comment), H (the switch-on record, its one-time fill and the per-person advance in the notice job; a migration). J1 and J3 are built on the T-CH01-05 branch. INST-1 is built in batch 2 now, because REQ-INST-03 already asks for it.

## 8. Review history

- Candidate 1 (15c7c85bd): an independent review found 2 high, 10 medium and 4 low. Candidate 2 corrects all 16. H-1: B1 covers a declined request only (DEC-571), with the one narrow case of B2. H-2: the registration stores nothing (way a, the coordinator's decision). M-1: REQ-INST-01. M-2: "In the application". M-3: the GOD path of `send_notes`. M-4: the copy residual in REQ-NOTE-02 and R-60. M-5: the reason of item F, for three codes. M-6, M-7: per person, the rule written once. M-8: the switch-on record. M-9, M-10: the label in point 6 and a client that registers again. L-1 to L-4: as the review proposed; the long sentences of J1, REQ-DAY-06 and B1 are split.
