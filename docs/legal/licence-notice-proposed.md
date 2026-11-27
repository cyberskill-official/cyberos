# Licence notice for SDD releases: proposed text

> **DRAFT for legal review — not legal advice, grants nothing, not in force. Prepared by an AI assistant from the project records on 2026-11-27.**

This is the proposed text of `licence-notice.md`, the file that travels in every release archive (REQ-DIST-10, ADR-009 Decision 1). Cover note: [`README.md`](README.md).

**This file is not the real notice and is not placed.** Placing a notice is task T-DIST01-11. Stephen's terms are recorded in a decision row, and the notice goes to `docs/releases/licence-notice.md` with its SHA-256 in that row. Until then the release builder writes the placeholder below (`sdd/tools/sdd_release.py`), and a release goes only to CyberSkill's own and test installations (DEC-192).

## 1. Today's placeholder (for comparison)

`docs/releases/licence-notice.md` does not exist today. The builder writes this text, held in `sdd/tools/sdd_release.py` as `PLACEHOLDER`, and marks the manifest `"licence": "placeholder"`:

```text
# Licence notice

This is a placeholder. It grants no licence: no right to use, copy, modify or distribute this release is given by
it. The publisher's terms are not yet recorded (T-DIST01-11, licence-terms-u11). Until they are, this release is for
the publisher's own and test installations only.
```

## 2. Proposed text

```text
# Licence notice

SDD is proprietary software of CyberSkill. It is not open source.

This release is licensed, not sold. You may install and use it only if your organization holds a current
SDD licence agreement with CyberSkill, and only as that agreement allows: one installation for your own
organization, on your own accounts, for your own internal use. Without such an agreement, no right to use,
copy, modify or distribute this release is given.

You may not redistribute this release or any part of it, give access to it to anyone outside your
organization except as your agreement allows, or remove this notice or any other notice in it.

The release contains components of third parties, each under its own licence. They are listed, with the
notices their licences require, in the third-party notices that travel with this release. Nothing in your
agreement with CyberSkill limits a right those licences give you. The compiled output of CyberSkill's design
system (@cyberskill/design) is in the release and may be used only as part of SDD.

The installed application sends nothing to CyberSkill. Your records stay in your own accounts.

Support and contact: the address named in your licence agreement.

Release: see release.json (version, commit and the SHA-256 of every file).
```

## 3. Notes on the proposed text

1. **It must pass the release builder.** Every release file is scanned against a deny-list of CyberSkill values. In this file only, the bare name "CyberSkill" is allowed, but the `cyberskill.world` domain is still refused (`sdd_release.py`: `NAMED`, `DENY`). So the notice cannot carry the support address `info@cyberskill.world` (DEC-131, D-035), and points to the agreement instead. The design system's exact package name is allowed (DEC-239). The proposed text was checked with the builder's own scan (`value_refusal`) for this file name, and nothing was refused.
2. **Third-party notices.** The release allow-list has no path for a separate third-party notices file today (`sdd_release.py`, `ALLOW`). Options are in the decision sheet, item 7: (a) append the notices to this file, which needs no tool change, but this file's SHA-256 is fixed in Stephen's decision row and the notices change with every dependency update; or (b) add a generated `third-party-notices.md` to the allow-list, which needs a change to `sdd/tools`. Until one is chosen, the sentence "travel with this release" in the proposed text is a promise the archive does not yet keep.
3. **"Not sold", "one installation", "own accounts"** follow Clause 2 of the draft terms and D-027, D-032 and D-033. If Stephen's terms change, this text follows them.
4. **No term beyond the agreement.** The notice states no fee, term or warranty. It points to the agreement, so it does not need a new decision row each time commercial terms change.
5. **The builder test still owed.** T-DIST01-11's acceptance includes "a builder test that a release marked for an outside organization is refused while the notice is the placeholder". The builder has no "outside organization" marker yet. Only the placeholder test exists (`sdd/tools/test_sdd_release.py`).
