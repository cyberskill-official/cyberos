# Product Baseline v0.20 - the changes from v0.19 (revision v0.57)

Base: the subject of v0.19, SHA-256 721e602c80e9c2566ff61892f666c16e35ce43447f6a6904a2bd542810264271. The changes below, applied to it in this order, with the line of the revision, give the subject of v0.20, SHA-256 e5e4c8cb245145bec15223514be245317e879f8bdd204efe1e7b73fd0717d58a.

| Change | Old text or place | New text |
|---|---|---|
| Replace | Distribution starts with Google Play internal testing to named testers; when Play refuses, named testers get the universal package that Google signs with the same key (DEC-780). | Under revision v0.57 (H, DEC-864) distribution goes to named testers as one apk file that is signed with an application key of CyberSkill, which Stephen holds outside the repository. Google Play is not used for now; when it is used, the same key goes to Google, so one key signs each build. |
| Add | (see 01-changes.md for the place) | \| D-094 \| **Early use of the simple CHAT (H, DEC-862)**: the team of CyberSkill uses the simple CHAT in its own installation from a signed candidate. This comes before the Gate 2 of its package and before the first release. The team starts in the browser, and the old chat stops that day; no old message moves. The licence holds `sdd,chat`, and both modules are on (our proposal); in the early use SDD serves only to make projects and to set their members \| It is no Gate 2, no exact-delivery acceptance and no release. The recovery drill with chat data runs before the first message (D-025). The other modules keep the order of §5 \| |
| Add | (see 01-changes.md for the place) | the early use of the simple CHAT (D-094) is the one exception; |
| Replace | each holding, AI key and freeze that the backup brings back counts as not confirmed until S confirms it (P). | each holding and freeze that the backup brings back counts as not confirmed until S confirms it (P); each AI key that it brings back ends (revision v0.57). |
| Replace | ends, other than a key that counts as not confirmed (P). | ends, with no exception (revision v0.57). |
| Replace | No notice comes before a role above, a move of a project, or numbers about a person. | No notice comes before a role above, a move of a project, or numbers about a person. One line after a restore or an owner recovery is the exception (revision v0.57, REQ-ACC-15). |
| Replace | **Does not change.** Screens stay in English (REQ-UI-05). | **Does not change.** Screens stay in English (REQ-UI-05). The shells are the exception (REQ-APP-05, revision v0.57). |
| Replace | version: 0.19 | version: 0.20 |
| Replace | derives_from: v0.18 accepted subject sha256 | derives_from: v0.19 accepted subject sha256 721e602c80e9c2566ff61892f666c16e35ce43447f6a6904a2bd542810264271; v0.18 accepted subject sha256 |
| Replace | # CyberOS Product Baseline v0.19 | # CyberOS Product Baseline v0.20 |
| Add | the end of the line revision_scope | ; v0.20: D-084, D-085 and D-092 replaced, D-094 added, and the sentence on the language of the screens changed; the apk, the restore and the early use of the simple CHAT (revision v0.57, REV-SDD-057; docs/product/baseline-v0.20-draft.md) |

The line of the revision, added after the line of the last revision:

**Revision v0.20 (revision v0.57).** Identical to v0.19 except the rows and the words drafted in `docs/product/baseline-v0.20-draft.md`: D-084 (the Android application goes to named testers as an apk signed with a key of CyberSkill, DEC-864), the new D-094 (the early use of the simple CHAT, DEC-862), D-085 (each AI key and each credential of the backup ends after a restore), D-092 (the one line after a restore or an owner recovery), the sentence 'Screens stay in English' (the shells are the exception), and one clause of section 5, step 3.
