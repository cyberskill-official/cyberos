---
id: REV-SDD-022
title: Revision v0.22 — change manifest (key sources and application shells, baseline v0.4; package candidate 1)
date: 2026-11-27
status: package candidate 1 for Gate 1 in one-person mode; not approved; questions Q1 to Q8 answered (DEC-300)
derives_from: DEC-284, DEC-287, DEC-288, DEC-289, DEC-300 (baseline v0.4, docs/product/baseline-v0.4.md; readable deltas docs/product/baseline-v0.4-draft.md); open item rev-v019-keys-apps (PRG-2135)
owner: Stephen Cheng (answers, Gate 1); Claude (analyst, draft)
branch: rev/v0.22-2026-11-27
---

# Revision v0.22 — key sources and application shells (SDD-KEYS-01, SDD-APPS-01)

Revision v0.22 carries accepted baseline v0.4 into the approved subject: D-036, the key source for AI profiles (the
organization's key, or a member's own key where S allows it), and D-037, the macOS and iOS applications as shells
around the web GUI. Stephen put both in 1.0.0 (DEC-284) and decided their shape (DEC-287, DEC-288); baseline v0.4 was
accepted by DEC-289. The records call this revision "v0.19" (`rev-v019-keys-apps`); that number was skipped
(revision v0.21 §2), so it is v0.22, building on the v0.21 package and taking spec v0.14, plan v0.19, tasks v0.19,
criteria from AC-73 and tasks from §27, as v0.21 planned. It adds two work packages. The constitution and the
baselines do not change.

## 1. Changes to the approved subject

| File | Change | Source |
|---|---|---|
| `sdd/specs/sdd-first-gui/spec.md` | version 0.14; derives from baseline v0.4 (extending v0.3, v0.2); constitution line v0.9 (DEC-285); custody tag baseline-v0.4-accepted. §1 REQ-SCOPE-06. §2 three matrix rows (keys, admission end). §13 REQ-UI-03 (1) names the My AI keys link; REQ-UI-04's table gains the `/keys` row. §5 one state row (provider key). §6 one operations row (key actions). §10 one qualifying sentence appended to REQ-AI-01 and one to REQ-AI-07. §15 AC-73 to AC-76; a block with AC-KEY-01 to 04 and AC-APP-01 to 03 in the baseline's text. §16 two "Decided for SPEC v0.14" paragraphs (the baseline; Stephen's answers, DEC-300). §17 one traceability row. New §19 REQ-KEY-01…12. New §20 REQ-APP-01…08 | D-036, D-037; DEC-284, DEC-287, DEC-288, DEC-289, DEC-300 |
| `sdd/plan/plan.md` | version 0.19 (derives from spec v0.14 and baseline v0.4; constitution v0.9). §2 two rows (ADR-010, ADR-011). §6 rows KEY-01 to KEY-04, 73 to 75, APP-01 to APP-03, 76 and their note. New §17 (keys) and §18 (shells): what each adds, order, state rule, environments and what needs Stephen's own authorization, residual risks R-18 to R-21 | D-036, D-037; DEC-248 |
| `sdd/plan/adr/ADR-010-provider-keys.md` | new, proposed: key slots and history, AES-256-GCM under a key-encryption key outside the database, saving and showing, use and rechecks, the server's cloud requests, the never-copied rules and their scan, admission end and S's removal | D-036; R-19, R-21 |
| `sdd/plan/adr/ADR-011-application-shells.md` | new, proposed: one SwiftUI project, address rules, navigation limited to the entered origin, the sign-in hand-over through the system browser, data clearing, entitlements, tests and builds | D-037; R-18, R-20 |
| `sdd/tasks/tasks.md` | version 0.19 (derives from spec v0.14, plan v0.19, baseline v0.4). §1 row "v0.22 package". New §27 SDD-KEYS-01 (T-KEYS01-01 to -09) and §28 SDD-APPS-01 (T-APPS01-01 to -08) | D-036, D-037 |

Not changed: `sdd/constitution.md` (v0.9), `sdd/plan/architecture.md`, ADR-001 to ADR-009, the baselines,
`docs/**`, and every other requirement, criterion, plan row and task. Nothing under `app/` is touched by this package.

## 2. Where baseline v0.4 is stated

| Baseline v0.4 | Spec | Plan / ADR | Tasks |
|---|---|---|---|
| D-036 key source; U-20 C (DEC-288) | REQ-SCOPE-06, REQ-KEY-01 | §17; ADR-010 point 4 | T-KEYS01-05 |
| §6 "S sets, per approved profile, whether members may use their own key"; "recorded decision… not checked (D-022)" | REQ-KEY-02, §2 matrix | ADR-010 point 1 | T-KEYS01-02 |
| §6 personal settings screen; "never returned… shows only that a key exists, its provider and when it was saved" | REQ-KEY-03, REQ-KEY-04 | ADR-010 point 3 | T-KEYS01-02, -03 |
| §6 key source recorded; no reservation against the cap (D-023 qualifying clause) | REQ-KEY-05; REQ-AI-07 sentence | ADR-010 point 4 | T-KEYS01-05 |
| §6 "Does not change": no silent reroute | REQ-KEY-06 | ADR-010 point 4 | T-KEYS01-05 |
| §6 removed when admission ends; never in an export, bundle, archive, diagnostic output or log | REQ-KEY-08, REQ-KEY-09 | ADR-010 points 2, 6, 7 | T-KEYS01-01, -06, -07 |
| D-019 qualifying clause | REQ-AI-01 sentence | — | — |
| D-022 qualifying clause | REQ-KEY-02 | — | T-KEYS01-02 |
| §6 "Remains open": first adapters, cap inputs | REQ-KEY-11, REQ-KEY-05; Q1 A, Q2 A (DEC-300) | §17 environments | T-KEYS01-04, -09 |
| D-037 shells; U-21 A, U-22 A (DEC-287); D-001 qualifying clause | REQ-SCOPE-06, REQ-APP-01, REQ-APP-06 | §18; ADR-011 point 1 | T-APPS01-02 |
| §6 HTTPS address, remembered | REQ-APP-02 | ADR-011 point 2 | T-APPS01-02 |
| §6 sign-in in the system's browser session | REQ-APP-03 | ADR-011 point 4 | T-APPS01-01 |
| §6 only the entered address and the identity provider; nothing beyond the web session | REQ-APP-04, REQ-APP-05; Q6 A (DEC-300) | ADR-011 points 3, 5, 6 | T-APPS01-02, -03, -05 |
| §6 one build for every installation and release (D-035) | REQ-APP-01 | ADR-011 point 1 | T-APPS01-03 |
| §6 "Remains open": signing identity, distribution account | REQ-APP-07; Q7, Q8 A (DEC-300) | §18 environments | T-APPS01-06, -07 |
| §8 exclusion sentence; the two non-goals | REQ-KEY-12, REQ-APP-08 | — | — |
| §9 AC-KEY-01 to 04, AC-APP-01 to 03 | §15 (verbatim) | §6 KEY-01 to KEY-04, APP-01 to APP-03 | §27, §28 |
| §11 R-18 to R-21 | — | §17, §18 residual risks | T-APPS01-01 (R-18 first) |

## 3. Existing text adjusted, and why

Additive except these, each because D-036 or D-037 makes the old text incomplete or untrue:

- **REQ-AI-01** ends "S approves the catalog and budget limits, A selects eligible project profiles". It also begins
  "CyberSkill controls … centrally funded credentials", which D-036 qualifies. One sentence is appended, as baseline
  v0.4 appended one to D-019; nothing is removed.
- **REQ-AI-07** says an unbounded paid request is not started if its charge cannot be covered. Under D-036 a
  member-key request reserves nothing against the cap. One sentence is appended, as baseline v0.4 did to D-023.
- **REQ-UI-03 (1) and REQ-UI-04.** REQ-KEY-03 adds a personal screen and a frame link, which the frame and the screen
  list of the UX round did not have. REQ-UI-03 (1) gains "and, while member keys are allowed, My AI keys"; REQ-UI-04's
  table gains the row My AI keys (`/keys`). No other word of either changes.
- **Headers.** The spec and plan cite baseline v0.4 (it governs where it differs from v0.3) and constitution v0.9,
  adopted by DEC-285, which revisions v0.20 and v0.21 left at v0.8 (revision v0.20 §7 item 11). The tasks header
  cites baseline v0.4.
- **DEC-257.** Its line ("adding an AI profile is not offered in 1.0.0") is in the standing register, not in the
  approved subject, so no subject text changes. REQ-KEY-11 offers adding a cloud profile in 1.0.0: Stephen answered Q1 A,
  and DEC-300 records that this ends DEC-257's deferral for cloud profiles and that the open item `add-profile-screen`
  (PRG-2133) closes with this revision's Gate 1.

## 4. Questions for Stephen

Stephen answered all eight on 2026-11-27 with the recommendation ("Yes, all eight"; DEC-300). The text that depended
on each answer now cites DEC-300. The questions stay here with their options as the record of what was weighed.

**Q1. Can S add a cloud profile in 1.0.0?** A key only serves a cloud profile, and no cloud profile can exist today:
the add-profile form fixes the route to local and nothing sends a request to a cloud provider (§6 below). DEC-257
deferred adding profiles to "the AI re-evaluation in a later revision".
- **A** Yes: S adds a cloud profile with its evaluation record on the AI tab; it starts disabled. Keys are usable in
  1.0.0. About two tasks of work (T-KEYS01-04). Ends DEC-257's deferral for cloud profiles.
- **B** No, DEC-257 stands: the key mechanism ships, but no profile can use a key until a later revision. Least work
  now; D-036 is in 1.0.0 in name only.
- **C** An installer command adds cloud profiles. No screen, but an operator step for an S act, against D-031's spirit
  of S acting in the GUI.
- **Recommendation: A.** DEC-284 put BYOK in 1.0.0 to be used. Depends on it: REQ-KEY-11, AC-75, plan row 75,
  T-KEYS01-04, ADR-010 point 5.
- **Answered: A as recommended, Stephen 2026-11-27, DEC-300.**

**Q2. Which provider gets the first cloud adapter?** Baseline v0.4 leaves it open (§6 "Remains open").
- **A** One adapter, Anthropic's Messages API. One request and response mapping to test; CyberSkill's own agent work
  already uses Claude.
- **B** One adapter, the OpenAI-compatible chat API. Reaches more providers with one shape, but each such provider has
  its own data terms to evaluate, and "compatible" varies.
- **C** Both. Wider choice for customers; about twice the adapter and test work.
- **Recommendation: A**, with the adapter module shaped so a second one is a task, not a revision. The D-022 settings
  of whichever is chosen are checked at its evaluation (REQ-AI-03), not assumed here. Depends on it: REQ-KEY-11,
  T-KEYS01-04.
- **Answered: A as recommended, Stephen 2026-11-27, DEC-300.**

**Q3. What ends a member's admission?** D-036 removes a member's keys "when that member's admission ends"; the
application has no act that ends an admission (`users.admitted_at` is only ever set), and the spec states none.
- **A** S ends an admission on the People tab: refused while the person is the owner, a current approver or evidence
  reviewer, or the only GOD holder; ends their memberships and removes their keys in the same change; recorded.
  A new S act, about one task.
- **B** Keys go when the person's last project membership ends. No new act, but membership is not admission, and a
  person with no project keeps being admitted.
- **C** No trigger in 1.0.0; only the member or S removes keys. Leaves AC-KEY-03's last clause untestable.
- **Recommendation: A.** It is what the baseline's words assume (§3 "removal", AC-03). Depends on it: REQ-KEY-09,
  AC-KEY-03's admission part, T-KEYS01-06, ADR-010 point 7.
- **Answered: A as recommended, Stephen 2026-11-27, DEC-300.**

**Q4. When S withdraws member keys for a profile, what happens to keys already saved?** The baseline does not say.
- **A** They are removed in the same change. Fewest keys held (R-19); members save again if S allows again.
- **B** They stay, unused, until S allows again. Convenient; keys sit on the server serving nothing.
- **Recommendation: A.** Depends on it: REQ-KEY-02, AC-74, T-KEYS01-02.
- **Answered: A as recommended, Stephen 2026-11-27, DEC-300.**

**Q5. When the provider rejects a member's key, does the request fall back to the organization's key?**
D-036 uses the organization's key "where a member has no key"; the baseline also says a request never moves to
another key source silently ("no silent reroute").
- **A** No fallback: the key is marked invalid, the request fails with that reason, and the member replaces or
  removes the key. Who pays never changes without the member's act.
- **B** Fallback to the organization's key under the cap. The member is not blocked, but the organization pays for a
  request the member meant to pay for.
- **Recommendation: A.** Depends on it: REQ-KEY-06, AC-74, T-KEYS01-05.
- **Answered: A as recommended, Stephen 2026-11-27, DEC-300.**

**Q6. How does AC-APP-02's "only to the entered address" read for the installation's Supabase origin?** The web GUI
uploads attachments to, and opens them from, the installation's Supabase origin, which the content security policy
declares; a shell showing the same GUI connects there too.
- **A** Read "the entered address" as the installation: the entered origin and the origins it declares for the
  browser (its Supabase origin), plus the identity provider. No code change; the capture lists those hosts.
- **B** Route uploads and attachment downloads through the application's own origin so the shell talks only to it.
  Literal fit, but every attachment passes through the hosting functions and their request-size limit, a change for
  the browser as well.
- **Recommendation: A**, stated in REQ-APP-04 and plan row APP-02: the capture is judged against the entered origin,
  the origins in the `connect-src` of the installation's content security policy header read during the capture, and
  Google's sign-in hosts, each listed; operating-system service traffic not started by the shell or its pages is listed
  separately and excluded; any other host fails. Depends on it:
  REQ-APP-04, AC-APP-02's deciding test, T-APPS01-05.
- **Answered: A as recommended, Stephen 2026-11-27, DEC-300.**

**Q7. Under whose name is the Apple developer account?** A setup input of Stephen's (baseline v0.4 §6).
- **A** An organization account for CyberSkill: the listing names CyberSkill, several people can hold roles; needs a
  legal entity and a D-U-N-S number, and takes longer to open.
- **B** An individual account in Stephen's name: quickest; the name shown is his, and moving to an organization later
  means transferring the applications.
- **Recommendation: A**, if CyberSkill's D-U-N-S number is at hand; otherwise B now and a transfer later. Depends on
  it: REQ-APP-07, T-APPS01-06.
- **Answered: A if CyberSkill's D-U-N-S number is at hand, otherwise B now and a transfer later, as recommended, Stephen 2026-11-27, DEC-300.**

**Q8. Which channel for the macOS application?** U-22 A allows TestFlight or direct distribution.
- **A** TestFlight for both platforms. One channel and one account; testers outside the account's team need a beta
  review, which a shell might not pass (R-20).
- **B** TestFlight for iOS, a notarized download (Developer ID) for macOS. No review on macOS, but a second signing
  certificate and a place to host the download for named testers.
- **Recommendation: A**, with B as the fallback if beta review refuses. Depends on it: REQ-APP-07, T-APPS01-07.
- **Answered: A, with B as the fallback if beta review refuses, as recommended, Stephen 2026-11-27, DEC-300.**

## 5. Choices that are the analyst's, not Stephen's

Each is in the package as written. Approving Gate 1 accepts them; any can be changed before it.

1. **Encryption** (ADR-010 point 2): AES-256-GCM in the application under a key-encryption key in the hosting secret
   store, not Supabase Vault, so neither the database nor the hosting store alone yields a key. Costs a new optional
   configuration value (key actions answer unavailable until it is set), and a restore brings back no key.
2. **Recovery exports carry no key** (REQ-KEY-08): the strict reading of "never part of an export… archive". One
   declared list leaves the key table out of `export_snapshot()`, the installer's backup and the restore's comparison;
   after a restore from a platform backup the procedure deletes every key row before the application serves; after any
   restore every key is saved again.
3. **The member's screen** is a screen of its own, My AI keys (`/keys`), not a tab of a project or of My workstation:
   a key belongs to a person and a profile, not a project. Revision v0.20 §8 had placed key screens on the AI tab and
   the project's People and settings tab; the organization's key stays on the AI tab.
4. **What S sees** of member keys (which members have one, state, time; never the key) **and S's removal of one
   member's key** (REQ-KEY-10), for a suspected compromise. The baseline names only the member's own management.
5. **Keys stay when a profile is only disabled or deselected** (REQ-KEY-02); they serve again on re-enabling.
6. **Key states and codes** (REQ-KEY-07): none, saved, invalid, removed; `member_keys_not_allowed`,
   `key_unavailable`, `key_invalid`, `not_owner`.
7. **Server sender** reuses the job lifecycle and its functions (ADR-010 point 5), so one state machine serves
   workstation and cloud requests.
8. **Sign-in hand-over** (ADR-011 point 4): a single-use, 60-second code bound to a verifier, exchanged in the web view
   for a new session; the sign-in left in the system browser is ended.
9. **Data clearing**: caches at start and background; local and session storage, which keep unsaved draft text
   (REQ-J02-04), at sign-out, address change and a start with no session; everything at sign-out (REQ-APP-05), plus `no-store` on signed-in pages,
   which also changes what browsers cache.
10. **Platforms and tools**: iOS 17 and macOS 14 or later; Swift and Apple frameworks only; tests on Stephen's Mac,
    no CI macOS runner without his authorization; tags `apps-v<semver>`; callback scheme `cyberos-sdd`.
11. **Criteria added** (AC-73 to AC-76) beside the baseline's seven, so that states, authority, the cloud route and the
    shell's limits each have a deciding test.
12. **T-KEYS01-09 and T-APPS01-06/-07** are manual tasks; the first is outside SDD-KEYS-01's Gate 2 and runs on the
    preview only.
13. **What the key screens show**: the baseline's "shows only that a key exists, its provider and when it was saved" is
    read as excluding key material, so the screens also show the key's profile and state (REQ-KEY-03, REQ-KEY-04,
    spec §16). Stephen accepts or strikes this at Gate 1.
14. **Ending an admission** (REQ-KEY-09) also takes the person out of the admitted state, revokes a GOD holding and
    paired devices, and ends queued requests, in the same change; the refusal for the only GOD holder stands as Q3 A
    put it, its reason being that the last GOD holding is revoked by its own recorded act first.
15. **Shell sign-in confirmation** (ADR-011 point 4): the code is issued only after a click on the installation's page
    naming the account and the installation, so an application that registers the same scheme gets nothing unasked.

## 6. Conflicts and surprises found

- **Constitution C-21 and C-23.** Constitution v0.9 C-21 ("no provider training on CyberSkill content; ordinary
  external retention at most 30 days") and C-23 ("inference initially runs on individual workstations") are unchanged by
  this revision. A member's own provider account cannot be checked against C-21, and a cloud profile is not a
  workstation. On the stricter reading (the analyst's ruling), CyberSkill's own installation allows no member keys and
  enables no cloud profile until a constitution revision amends both; the product capability serves every installation
  and is tested on the preview (spec §16, plan §17, T-KEYS01-09). Follow-up in §10.
- **The recovery export reads every table.** `export_snapshot()` (migration 0091) loops over every table of `public`,
  the installer's backup fingerprints every table, and the restore requires the manifest's tables; the exclusion is
  therefore made in the database function and shared by all three (ADR-010 point 6), not in `export.ts` alone.
- **Unsaved draft text lives in session storage** (`DraftEditor.tsx`, REQ-J02-04), so the shell clears local and session
  storage only at sign-out, address change and a start with no session (REQ-APP-05).
- **Attachments open by a main-frame navigation** to the Supabase origin (`EvidenceLink.tsx`,
  `window.location.assign`); the shell allows such a navigation only as a download (ADR-011 point 3).

- **No cloud route exists.** All inference goes to a workstation (ADR-003). `profiles.route_class` admits `cloud`
  (migration 0005) but no code sends a cloud request, and `AddProfileForm` sends `routeClass: "local"` only. D-036 needed
  Q1 A to be usable (answered, DEC-300).
- **DEC-257 and the code differ.** DEC-257 (2026-11-11) says adding a profile "needs SQL (PRG-1344)" and is not
  offered in 1.0.0; the standing register repeats it. The Organization screen's AI tab has had an "Add a catalog
  profile" form since T-PLAN03-09 (commit 2aa6dd1a, 2026-11-03, migration 0100), kept by T-UX01-09; PRG-1344
  (2026-10-30) predates it. The form adds local profiles only. Not changed here; the records may want a line.
- **No admission end** existed, although D-036 and AC-KEY-03 assume one (Q3 A, DEC-300: S's act added).
- **AC-APP-02 and the Supabase origin** (Q6 A, DEC-300: read as the installation's declared origins).
- **Invalid member key and "no silent reroute"** (Q5 A: no fallback); **withdrawal** not covered by the baseline (Q4 A:
  keys removed); both DEC-300.
- **The cap is USD 0** in CyberSkill's installation (DEC-021): organization-key requests there are refused for the cap
  until `paid-ai-cap` is answered; member-key requests are not.
- **Recovery exports** dump the database every 30 minutes (DEC-027); without the deny-list of ADR-010 point 6 they
  would carry ciphertext, which the baseline excludes.
- **macOS keeps a removed application's container.** AC-APP-03 speaks of records, attachments and drafts; the
  container keeps only the address and at most a session cookie (plan §18 residual risks).
- **R-18 stands until built**: T-APPS01-01 proves the hand-over before any other shell work, and stops if it fails.
- **Custody tag** `baseline-v0.4-accepted` is not in the local clone (`git tag -l`, 2026-11-27); the open item
  `baseline-v04-tag` (PRG-2135) covers it. The spec's custody line names it as v0.3's line named its tag.

## 7. Facts checked (2026-11-27, on rev/v0.22-2026-11-27 at d31d31fe)

- Schema (`app/supabase/schema.snapshot.sql`): `profiles` (route class local or cloud, no credential column),
  `profile_enablements`, `project_profiles`, `org_policy` (`cap_usd`, monthly), `allowance_reservations`,
  `inference_jobs` (refusal reasons cap, paused, profile_unavailable), `installation_decisions`; no table for keys or
  for an admission end. Newest migration 0112.
- Routes: `/api/v1/admin/profiles` (add, T-PLAN03-09), `/api/v1/admin/profiles/[profileId]/enablement`,
  `/api/v1/inference/requests`, the connector's claim, renew, result and fail; `/auth/signin`, `/auth/callback`,
  `/auth/signout`; `/api/v1/health` answers anyone with `no-store`.
- `app/src/security/headers.ts`: the browser may connect to the application and the installation's Supabase origin
  only; uploads and attachment links use Supabase signed addresses (`app/src/domain/attachments.ts`, `readpaths.ts`).
- No directory or file for an Apple project exists in the repository.

## 8. Path to governing (one-person mode, constitution v0.9, DEC-283, DEC-285; REV-SDD-018 §3)

1. Stephen reads this annex and the diff: `git diff d31d31fe5 bc929d910 -- sdd/specs sdd/plan/plan.md sdd/plan/adr sdd/tasks`.
2. Stephen's answers to Q1 to Q8 are recorded (DEC-300) and stated in the text. An independent agent reads the draft
   branch; its findings are fixed before the package candidate is named in §9.
3. Gate 1 verdict by Stephen naming the package commit, scope SDD-KEYS-01 and SDD-APPS-01, recorded in an analyst
   session with the gate tokens and `override:C-11 override:C-12 override:C-35 override:C-36 override:C-40`; no review
   by Demo is waited for or claimed. The row resolves `rev-v019-keys-apps` and `add-profile-screen` (DEC-300).
4. The agent pushes the branch, opens the pull request and merges on the checks; Stephen tags `gate1-v022-<commit>`.
5. Implementer sessions take §27 and §28 on one branch per package. The developer account, signing, TestFlight,
   provider accounts, evaluation spend, the cap, the key-encryption key in each hosting store and every database push
   keep their own authorizations; none is given by Gate 1.

Until the verdict names the package commit, `status.py --check` on this branch reports the approved files as edited;
that is expected for a package candidate.

## 9. Package candidate 1 (2026-11-27)

Commit `bc929d910287df15120968d3c6fee50ee6268754` on `rev/v0.22-2026-11-27`, from d31d31fe5 (which
carries the v0.21 package e9e154cd as approved by DEC-297). Subject SHA-256 at that commit
(`git show <commit>:<path> | shasum -a 256`):

| File | SHA-256 |
|---|---|
| `sdd/specs/sdd-first-gui/spec.md` (v0.14) | `55f70273268d5d9ca7a384b22765146c04b9f5c59745d6798b201d53e6884522` |
| `sdd/plan/plan.md` (v0.19) | `432a1ad59fb1049965a9f0f18d55ee74fd064837d428790e094197c09c29bd8e` |
| `sdd/tasks/tasks.md` (v0.19) | `96a9d6a71fbfd2580cc3d5ce800fc6c27c8027ed7e76907deb6c7e5e00f90ed6` |
| `sdd/plan/adr/ADR-010-provider-keys.md` (new) | `7ad27c90670bdc8ea0157eb3dc778b0c3d105fcbec4471caaf307d785d1e8a1e` |
| `sdd/plan/adr/ADR-011-application-shells.md` (new) | `8f37ee24c9e4f3d274917c42e0ef05e1994b52afb467321238157db2881c01b6` |
| `sdd/constitution.md` (unchanged, v0.9) | `495add14399ef478eea8f271496dc5f2d19717903ea11087605935df036d1453` |
| `sdd/plan/architecture.md` (unchanged) | `5e4ae61fe57adb3e8acc56963d93f9125f2deecbfcaddefea6dded36dfe08537` |

An independent agent review of draft 2018e9f0 found 3 high, 12 medium and 7 low findings, all answered in ab1176ea and
verified closed by the same reviewer; that verification's one medium and four low findings are answered in that
commit. No review by Demo took place and none is claimed.

## 10. Follow-ups after this revision

- **`constitution-c21-c23-cloud`** (owner analyst, opened by the analyst in the records): a constitution revision that
  amends C-21 and C-23 for cloud profiles and member-supplied keys, adopted by Stephen (C-31), before CyberSkill's own
  installation enables a cloud profile or allows member keys.
- **The DEC-257 premise** (§6): a records line that the add-profile form exists for local profiles since T-PLAN03-09.
