# Schedule K: SDD Kit terms (draft)

> **DRAFT for legal review — not legal advice, grants nothing, not in force. Prepared by an AI assistant from the project records on 2026-11-27.**

Answers open item `kit-licence` (DEC-103, DEC-123). Cover note: [`README.md`](README.md).

## Form chosen, and why

This is drafted as **Schedule K to the SDD Self-Hosted Licence** ([`sdd-licence-terms-draft.md`](sdd-licence-terms-draft.md)), not as a separate licence. Reasons:

- DEC-224 asks for one set of terms covering SDD and the kit.
- T-DIST01-11 expects that one set may close both `licence-terms-u11` and `kit-licence`.
- Every SDD Release pins a kit version (`kit.json`), so an SDD customer needs these terms anyway.

The kit is also offered to repositories without an SDD installation: the kit-only path, with a read-only view of the repository's own records (DEC-102 as narrowed by DEC-166; REQ-DIST-01). For those, Clause K.1 makes this Schedule usable with the master agreement's general clauses alone.

**Record:** the kit is distributed privately, never as open source, and access is by grant. CyberOS's own records and code are never part of a kit release (DEC-103).

---

## K.1 How this Schedule applies

K.1.1 This Schedule applies when an Order Form includes the Kit.

K.1.2 For a customer that takes only the Kit, the Agreement means this Schedule and Clauses 1, 5.2, 7, 8, 9, 10.1, 11 to 16 and Schedule 1 of the SDD Self-Hosted Licence. Clauses 2 to 4, 6 and 10.2 to 10.3 do not apply. If the master clauses and this Schedule conflict, this Schedule governs the Kit.

## K.2 Defined terms

Terms defined in the SDD Self-Hosted Licence keep their meaning. In addition:

| Term | Meaning |
|---|---|
| **Kit** | CyberSkill's SDD process tooling (the tools, templates and workflow definitions of a kit release), as delivered in Kit Releases |
| **Kit Release** | One signed version of the Kit, published as a package in CyberSkill's private registry and tagged `kit-vYEAR.MONTH.BUILD` (DEC-107, DEC-108, DEC-112; spec §22) |
| **Kit Token** | The read-only credential through which a Licensed Repository fetches Kit Releases (DEC-107, DEC-110) |
| **Licensed Repository** | A source repository the Order Form names, owned or controlled by the Customer, in which the Kit is used |
| **Project Files** | The files a Licensed Repository commits so that the Kit can run: the installer file `sdd/kit.py`, the configuration `sdd/sdd.toml`, the workflow files the Kit writes under `.github/workflows/`, and the scaffold files the Kit writes when adopted (such as `README.md`, `AGENTS.md`, `CLAUDE.md`, `.gitignore` and record templates) |
| **Kit Tools** | Everything in a Kit Release other than the Project Files |
| **Records** | The Customer's own SDD records in a Licensed Repository, and the read-only view the Kit produces from them |

> *Record:* a project commits its records, `sdd/sdd.toml`, one small installer `sdd/kit.py` and the workflows. It never commits the kit's tools, which are fetched into a git-ignored `.sdd/kit/` (`docs/guide/kit.md` §1; DEC-105, DEC-108).

## K.3 Grant

K.3.1 **Kit Tools.** CyberSkill grants the Customer a non-exclusive, non-transferable, non-sublicensable licence, for the term, to fetch Kit Releases with its Kit Token and to run the Kit Tools for each Licensed Repository. This covers the Customer's workstations and the CI runners of each Licensed Repository. Use is for the Customer's own software projects.

K.3.2 **Project Files.** CyberSkill grants the Customer a non-exclusive, perpetual licence to keep, modify and publish the Project Files as part of each Licensed Repository, including where that repository is public. This licence does not extend to the Kit Tools.

> *Record:* a public project such as gam commits the installer and pins the signer's public key, and its SDD records are public while the kit stays private (DEC-106, DEC-108, DEC-110).
> *Note for counsel:* cover-note question 6. Options: (a) as drafted, a perpetual licence limited to the Project Files; (b) put the Project Files under a permissive open-source licence, which conflicts with "never open source" (DEC-103) unless limited expressly to those files; (c) no right to publish, which would stop public repositories using the Kit.

K.3.3 **Records.** The Customer owns its Records. It may publish them and the read-only view the Kit produces from them as it chooses.

> *Record:* outside projects get a read-only GUI generated from their own records with the kit (DEC-102).

K.3.4 **Number of repositories.** [Repositories named in the Order Form] [Unlimited repositories of the Customer's organization].

> *Note:* nothing in the Kit counts repositories. Access depends only on the Kit Token.

## K.4 Restrictions

K.4.1 The Customer must not, and must not let anyone else:

- (a) commit, copy or publish the Kit Tools in a repository or anywhere else. The Kit Tools stay in the git-ignored `.sdd/kit/` directory;
- (b) give its Kit Token to anyone outside its organization or contractors, or store it anywhere other than a secret store that only its own workflows read;
- (c) redistribute, sell or sublicense the Kit Tools, or use them to run SDD processes for third parties as a service;
- (d) remove or bypass the Kit's signature and checksum verification; or
- (e) remove licence or copyright notices from the Kit.

> *Record:* a scheduled workflow in each project opens update pull requests. Kit releases are signed and their SHA-256 pinned, and the pin on the base branch keeps a pull request from swapping the tools unseen (DEC-105). In a public repository, pull requests from forks get no secret and so cannot fetch the Kit (DEC-105, DEC-110).

K.4.2 Clause 3.2 of the SDD Self-Hosted Licence applies to the Kit: nothing here restricts what applicable law permits regardless of contract.

## K.5 Delivery, versions and updates

K.5.1 CyberSkill publishes Kit Releases in its private registry and gives the Customer read access for the term, through a Kit Token or a grant to the Licensed Repository.

> *Record:* the package is `ghcr.io/cyberskill-official/sdd-kit`. CyberSkill's own repositories read it through the package's repository access, and outside customers with a read-only token (DEC-107, DEC-108). The registry accepts only classic tokens with `read:packages` (DEC-131 notes; `docs/guide/kit.md` §2).

K.5.2 Each Licensed Repository pins one Kit Release by version and SHA-256. Upgrades happen only when the Customer merges an update pull request, or runs the update command.

K.5.3 Kit Releases are named `YEAR.MONTH.BUILD` (the month the release was built, then a build number that counts up with every Kit Release), and their release notes begin with a line saying whether the Licensee must act before upgrading, after upgrading or not at all. [CyberSkill supports the newest Kit Release and every Kit Release published in the current or the previous calendar month; fixes ship in the newest Kit Release only.]

> *Open point:* the records set a support window for SDD (U-13 B, U-28 A), not for the kit; the bracket above proposes the same rule for it. When templates change, the kit's maintainer guide requires a release note whose first line is the operator-action line (spec §22, which replaced DEC-131's version bump).

K.5.4 **First contact and support.** By email to the address in the Order Form, [during business hours].

> *Record:* the kit's first-contact address is `info@cyberskill.world` (DEC-131).

## K.6 Data

The Kit runs in the Customer's repositories and CI only. It sends the Customer's records to no one. It contacts only CyberSkill's registry, and only to fetch Kit Releases with the Kit Token.

> *Record:* the installer sends the token only to the registry's own host, follows redirects without it, and uses https only (`docs/guide/kit.md`, "The token").
> *Open point:* the records do not say whether the registry operator (GitHub) logs fetches in a way CyberSkill can see. Counsel to decide whether to mention it.

## K.7 Term and termination

K.7.1 The Kit licence lasts for the term of the Order Form.

K.7.2 On termination, CyberSkill ends the Customer's registry access. The Customer stops running the Kit Tools and deletes its copies, including `.sdd/kit/` directories and cached archives. The Customer keeps its Records and its licence to the Project Files (Clause K.3.2).

> *Record:* enforcement is contract plus channel access only (U-12 A applies to SDD; DEC-105 notes that licence tokens allow monetization of the kit).

## K.8 Fees

[Included in the SDD fees] [Separate fee: [ ] per [repository / organization / year]].

> *Note:* commercial terms are Stephen's (decision sheet, item 1).

## Open points in this Schedule

1. Whether to license the Project Files as drafted (K.3.2), or another way.
2. The number of repositories (K.3.4) and the fee (K.8).
3. The kit's own support window (K.5.3).
4. Registry-side logging (K.6).
5. Whether the read-only kit token is made by the customer on its own account, or issued by CyberSkill. DEC-123 asks for a fine-grained read-only token, but the registry accepts only classic tokens. The wording of DEC-123 is left for Stephen to amend under `kit-token-replace` (DEC-131).
