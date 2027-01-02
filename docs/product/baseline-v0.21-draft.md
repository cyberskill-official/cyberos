---
id: BASELINE-SDD-001
version: 0.21
status: draft (accepted at the Gate 1 of revision v0.56 and Stephen's statement that names the subject SHA-256); the readable list of the v0.21 deltas. The merged text docs/product/baseline-v0.21.md is built from the v0.20 subject and this list
derives_from: v0.20 (docs/product/baseline-v0.20.md; revision v0.57, Gate 1 verdict DEC-860; accepted by DEC-869)
revision_scope: one sentence of D-089, the restricted project and an AI holder, and the words of D-084 on who signs the Android application and on the public page (revision v0.56, REV-SDD-056; docs/product/baseline-v0.21-draft.md)
owner: Stephen Cheng
prepared: 2027-01-02 (Claude, analyst)
---

# CyberOS Product Baseline v0.21 - the restricted project and an AI holder, and who signs the Android application (draft)

**What this is.** v0.21 = v0.20 plus one changed sentence of D-089, the changed words of D-084 on who signs the Android application and on the public page, one new line that names this revision, and the words of the front matter and the title that name the version (revision v0.56, REV-SDD-056). Each entry gives its exact old text and its exact new text, and each old text occurs exactly once in the v0.20 subject. The subject is the text between the markers of docs/product/baseline-v0.20.md, its front matter included. Applied to it one after the other, the entries give the v0.21 subject byte for byte; the merge applies only this list. No other decision, risk or clause changes.

**Places.** "line N" is the line number in the file docs/product/baseline-v0.20.md.

**Source labels.** **H** recorded decision (a DEC row, or a placeholder that the Gate 1 commit replaces). **P** proposal or reading of this draft, which Stephen confirms or changes at acceptance.

## 0. The front matter and the title of the subject

| Place | Old text | New text |
|---|---|---|
| line 28 | "version: 0.20" | "version: 0.21" |
| line 30 | "derives_from: v0.19 accepted subject sha256" | "derives_from: v0.20 accepted subject sha256 e5e4c8cb245145bec15223514be245317e879f8bdd204efe1e7b73fd0717d58a; v0.19 accepted subject sha256" |
| line 31 | "(revision v0.57, REV-SDD-057; docs/product/baseline-v0.20-draft.md)" | "(revision v0.57, REV-SDD-057; docs/product/baseline-v0.20-draft.md); v0.21: one sentence of D-089, the restricted project and an AI holder, and who signs the Android application (D-084) (revision v0.56, REV-SDD-056; docs/product/baseline-v0.21-draft.md)" |
| line 38 | "# CyberOS Product Baseline v0.20" | "# CyberOS Product Baseline v0.21" |

## 1. Why a revision is needed

- **H - Stephen's answer, option 1 (DEC-851).** While the licence is valid, a restricted project is as each other project for an AI holder. v0.20 has the same answer, and it refuses an AI holder until the revision on files made by the server. This is that revision. v0.21 removes the wait and says what the AI holder gets.
- The sentence after it, on the export time after the licence ended, does not change: there an AI holder stays refused (P).
- **H - Stephen's answer on the Android application, option 1 (DEC-871).** The application keeps the record os.cyberskill.world that CyberSkill has in Google Play, Google signs each build, and the signed apk goes to the team by hand. v0.20 says that a key of CyberSkill signs the apk and that Google Play is not used. v0.21 changes these words of D-084 only, with one exception in time to no public listing (P). Nobody has tried this way yet.

## 2. New line

After the line of revision v0.20 (line 76), the new lines:

````text

**Revision v0.21 (2027-01-03).** Identical to v0.20 (revision v0.57) except one sentence of D-089 and the words of D-084 on signing and on the public page, drafted in `docs/product/baseline-v0.21-draft.md`. While the module is entitled, an AI holder exports a restricted project only by a GOD act. Google signs each build of the Android application (revision v0.56, REV-SDD-056).
````

## 3. Words changed inside an earlier row

| Place | Old text | New text |
|---|---|---|
| D-089 (line 207) | "While the module is entitled, an AI holder may export it by a GOD act as in an ordinary project (DEC-851). The revision on files made by the server writes and builds that export; until then an AI holder is refused." | "While the module is entitled, an AI holder exports it only by a GOD act: the complete archive with the approval of a person who holds GOD, the texts only with none (DEC-851)." |
| D-084 (line 202) | "Under revision v0.57 (H, DEC-864) distribution goes to named testers as one apk file that is signed with an application key of CyberSkill, which Stephen holds outside the repository. Google Play is not used for now; when it is used, the same key goes to Google, so one key signs each build." | "Under revision v0.57 (H, DEC-864) distribution goes to named testers as one apk file. Under revision v0.56 (H, DEC-871) the application keeps the record os.cyberskill.world that CyberSkill has in Google Play, and Google signs each build (Play App Signing), so Google gets each build. Stephen holds only the upload key, outside the repository, and the signed apk goes to the testers by hand. (P) The public page of the earlier application of that record stays until the first download of a signed apk, and Stephen unpublishes it directly after. This is the one exception in time to no public listing." |

## 4. What acceptance of v0.21 leads to

The texts of revision v0.56 then rest on an accepted row: the spec, plan and tasks versions of REV-SDD-056. Accepting v0.21 grants no role and authorizes no build, spend or release.
