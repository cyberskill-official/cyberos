---
id: ADR-018
title: The entitlement file, its fetch and the update notice
status: proposed (revision v0.27)
derives_from: baseline v0.8 D-070, D-071, proposals 4, 5 and 8 to 11, AC-ENT-01 to 03, AC-UPD-01, R-59, R-61 (DEC-374, DEC-379, DEC-380); spec §29 REQ-ENT-01 to 07, REQ-UPD-01 to 03, AC-90 (v0.23); ADR-014
---

# ADR-018 - Entitlement and the outbound requests

**Context.** The module switch (ADR-014) lets S switch any declared module on. The kit is signed with an Ed25519 key through `ssh-keygen -Y`, and repositories hold `kit-signer.pub`. The application makes no outbound call except to the AI providers S configures and the mail provider.

**Decision (proposed).**
1. **The file.** JSON with `format: "cyberos-entitlement/1"`, `installation_id`, `modules` (identifiers), `not_after` (UTC), `serial` (an integer CyberSkill increases per installation) and `issued_at`, plus `signature`: an Ed25519 signature over the canonical bytes of the other fields (keys in byte order, no whitespace), in the namespace `cyberos-entitlement`. The release holds `entitlement-signer.pub`; `node:crypto` verifies. The signing tool and the private key stay in CyberSkill's own repository (open item `entitlement-issuer`).
2. **Storage.** `installation (id uuid, created_at)` is one row made by the installer at install, or by the first step of the upgrade that brings entitlement; `entitlement_files (serial, body, installed_at, installed_by, source)` keeps every accepted file, append-only. `current_entitlement()` returns the accepted file with the highest serial. `is_entitled(module)` is the one function in the database: true only when the current file names this installation and the module and `now() < not_after`; it trusts the stored signature check, because only `install_entitlement` writes the table and only after a verified signature (point 3), and the application verifies the signature again on read and treats a file that fails as `invalid`. `is_module_on` (ADR-014) becomes `switched_on(module) and is_entitled(module)`, so the guard, the jobs, the views and the publication read it with no other change; the reason (`not_named`, `ended`, `missing`, `invalid`) comes from `entitlement_state(module)`.
3. **Installing.** `cyberos-install entitlement <file>` verifies the signature, then calls `install_entitlement(body)` with the operator's database credentials; that function checks the installation id and that the serial is newer, and stores the file. The signature is verified in application code, by the installer before storing and by `is_entitled` on read (its result cached per serial), since the database has no Ed25519 verifier the project already uses. A file that fails any check is refused with its reason and the held file stays.
4. **The refusal.** `entitlement_missing` names the module and the reason. `god_set_aside` never returns true for it (declared among the codes never set aside, with `god:not_owner`).
5. **Export after the end.** The export routes of a module consult `entitlement_state`: when the module is switched on but not entitled, S's exports pass and every other operation is refused; a module switched off stays refused as before.
6. **The fetch.** A job route `/api/v1/cron/entitlement` runs daily at a fixed time when S's switch is on; it sends `POST {endpoint}/v1/entitlement` with `{installation_id, serial}` only, applies the answer through `install_entitlement` and logs the outcome without the body.
7. **The update check.** The Maintenance tab's check, when S's switch is on, reads the private release feed with the installation's grant token held in the installation's configuration and shows the newest version; it downloads nothing. The repository parts' update pull request is a scheduled workflow in the kit, as EVOLVE's package has.

**Consequences.** One function decides entitlement and the existing guard enforces it. The installation runs on the customer's own database and code, so the check keeps an honest installation within its licence and makes a lapse visible; it does not stop an installation's owner who edits their own database or build, which stays a matter of the licence terms (U-11). A stolen signing key lets forged files switch modules on until a release replaces the public key (R-59).

**Alternatives considered.** An online licence check: against D-033. A per-module file: more files for the operator, rejected for one file per installation.
