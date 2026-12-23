# Kit signing key: custody, rotation and revocation

Status: DRAFT for Stephen Cheng's approval (REC-AUDIT-004 F-128, DEC-123). Nothing here is in force until a decision row adopts it; until then the key is handled as PRG-698 records. The open questions at the end need his answer.

This page is for the kit's maintainers. Projects read the consumer side in `kit.md` sections 2 and 10.

## 1. The key today

- Type: OpenSSH ed25519, no passphrase, made by Stephen Cheng on his Mac with `ssh-keygen -t ed25519` (PRG-698). The agent never read the private half.
- Public half: `sdd/tools/kit-signer.pub`, committed, copied into every release archive and pinned by every project as `[kit] signer`.
- Fingerprint: `SHA256:niAsJxsMTSH8hCUiTmcfNBus8fD7utr7kuk+kNSYWdg` (comment `sdd-kit release`). `ssh-keygen -lf sdd/tools/kit-signer.pub` prints it.
- Private half: the secret `SDD_KIT_SIGNING_KEY` of the GitHub environment `kit-release` in `cyberskill-official/cyberos`. Only the `sign` job of `kit-release.yml` reads it, and only for a `kit-v*` tag. GitHub cannot return a stored secret, so the environment is a place to use the key, not a backup.
- What it protects: an installer accepts a release only when its signature verifies with the pinned key. A project's `update` never changes the pinned key.

## 2. Custody

- One custodian: Stephen Cheng. Only the custodian makes, stores, replaces or deletes the key. An agent never generates, reads, moves or stores it, and a maintainer acts on the key only with the custodian's authorization for that action.
- One home: the environment secret is the only place the private half lives. After storing it, the custodian deletes the file the key was made in and records that he did (open question 1). A copy kept anywhere else counts as a second home and is recorded with where it is and who can reach it.
- One purpose: the key signs kit releases with the namespace `sdd-kit` and nothing else. It is never reused for another environment, repository, signing namespace or person.
- Who can reach it: anyone who can create a `kit-v*` tag, after the required reviewer of the environment approves the job `sign` (on since 2026-12-23, DEC-549), and the repository and organization admins, who can change the tag ruleset and the environment (`kit-maintainers.md` section 4). The custodian reads back the tag ruleset's bypass list, the environment's deployment policy and its required reviewer whenever one of them changes, and records the read-back.
- Records: custody is stated in a decision row (DEC-123 asks for it); every later change of key, home or custodian gets a progress row with the read-back of the environment secret's `updated_at` (`gh api repos/cyberskill-official/cyberos/environments/kit-release/secrets`).

## 3. Planned rotation

Rotate when the custodian changes, when a copy may have left its home, or at a fixed interval the custodian chooses (open question 2).

1. The custodian makes the new key on a machine he controls (`ssh-keygen -t ed25519 -C "sdd-kit release"`) and reads its fingerprint.
2. A pull request changes `sdd/tools/kit-signer.pub` to the new public half and updates the fingerprint in `kit.md` section 2, `kit-maintainers.md` section 5 and section 1 of this page; a test fails until all three match the committed key. The pull request gets the usual review, and the read before the next tag covers it (`sdd/tools/` is in that read).
3. The custodian replaces the environment secret with the new private half (`gh secret set SDD_KIT_SIGNING_KEY --env kit-release`), deletes the file it was made in, and records the read-back.
4. Before the first release signed with the new key, the maintainers send the new fingerprint to every project through the two channels of `kit-maintainers.md` section 5.
5. Each project changes `[kit] signer` in a reviewed pull request after comparing the fingerprint. Until it does, its `update` refuses every release signed with the new key and reports why; that refusal is the expected signal, not a fault. Releases already pinned keep installing, since the pin's SHA-256 and the old signature still hold.

A pinned key that changes only by hand in every project makes rotation slow. A later release could let `[kit]` accept a list of signers, so that a rotation arrives as an update pull request signed by the old key; that is a design change for a later release, not part of this procedure.

## 4. Revocation: a key that is lost or may be known to someone else

A lost key stops new releases; a leaked key lets someone sign releases that every project's `update` would propose. Both are handled the same way, faster for a leak.

1. Stop signing: the custodian deletes `SDD_KIT_SIGNING_KEY` from the environment and confirms that no `kit-v*` tag run is in progress. Nobody pushes a `kit-v*` tag until step 5.
2. Find what the key may have signed: list the package's versions (`gh api /orgs/cyberskill-official/packages/container/sdd-kit/versions`) with their creation times and compare them with the tag runs of `kit-release.yml`. A version with no matching run, or created after the time the key may have left its home, is suspect.
3. Tell every project, through the two channels of `kit-maintainers.md` section 5: which versions and `sha256` values stay trusted, which are suspect, and that no kit update pull request may be merged until the project has the new signer. Pins of trusted releases stay valid: their SHA-256 does not change.
4. Leave suspect versions in the registry and name them in the notice; deleting a version breaks every project that pins it (`kit-maintainers.md` section 4). The maintainers delete one only when the notice says so and every project has moved off it.
5. Rotate as in section 3, steps 1 to 5, then publish the next release with the new key.
6. Record the event: a progress row with the times, the read-backs and the notice, and a decision row if custody changes.

## 5. Open questions for Stephen

1. Was the file the key was made in on your Mac deleted after `gh secret set`? If a copy is kept as a backup, where, and who can reach it?
2. Rotate on a fixed interval (for example yearly), or only on the events in section 3?
3. Is the custodian always you, or may you name a second maintainer who can revoke (step 1 of section 4) when you cannot be reached?
4. Should the notice of section 4 also go to the projects' owners by a channel other than the one listed in their hand-over?
