# SDD Self-Hosted Licence: draft terms

> **DRAFT for legal review — not legal advice, grants nothing, not in force. Prepared by an AI assistant from the project records on 2026-11-27.**

Answers open item `licence-terms-u11` (baseline v0.4 U-11; spec REQ-DIST-10; T-DIST01-11). Cover note: [`README.md`](README.md). Facts: [`licence-facts-brief.md`](licence-facts-brief.md).

**How to read this draft.**

- Text in **[square brackets]** is a choice the records do not settle. A *Note* under it gives the options.
- *Record* notes cite the fact a clause rests on. Delete them before use.
- *Open point* marks a place where the records are silent and the draft does not guess.

---

## Parties

This agreement is between:

- **[CyberSkill legal entity name]**, [registration number], [registered address] ("**CyberSkill**"); and
- **[Customer legal name]**, [registration number], [address] ("**Customer**").

> *Open point:* CyberSkill's legal name, registration and signatory are not in the records.

## 1. Defined terms

Each term is defined once, here.

| Term | Meaning |
|---|---|
| **Agreement** | These terms, the Order Form, Schedule K (when the Order Form includes the Kit) and Schedule 1 |
| **Order Form** | The signed form in Schedule 1 that names the Customer, the Installation, the fees and the term |
| **SDD** | CyberSkill's spec-driven delivery software, as delivered in Releases |
| **Release** | One signed archive of SDD for one version (`sdd-<version>.tar.gz`) with its signature file. A Release contains the built application, database migrations, schema snapshot, privilege catalog, installer, operator guide, release notes, licence notice and manifest (ADR-009 Decision 1) |
| **Release Candidate** | A Release marked as a candidate in its manifest. Candidates are for CyberSkill's own and test installations only and are never delivered under this Agreement (DEC-245, DEC-247) |
| **Installation** | One deployment of SDD serving one organization, on that organization's own Supabase project and Vercel project (D-027, U-07 A) |
| **Customer Accounts** | The Customer's own accounts with Supabase, Vercel, Google (sign-in) and any AI provider, and the hosting, keys and settings in them |
| **Customer Data** | Everything stored in or passing through the Installation: records, attachments, identities, exports, AI prompts and outputs (D-033) |
| **Channel** | The private package repository from which CyberSkill makes Releases available, and the read-only access CyberSkill grants to it |
| **Authorized Users** | People the Customer admits to the Installation with a Google work account in the Customer's configured sign-in domain (D-029, U-10 A) |
| **Supported Versions** | The newest build of SDD and every build published in the current or the previous calendar month (U-13 B, D-035 clause, U-28 A) |
| **Kit** | The SDD kit, licensed under Schedule K |
| **Design System** | `@cyberskill/design`, CyberSkill's user-interface package, whose compiled output is part of SDD (DEC-222, DEC-292) |
| **Third-Party Components** | Software in a Release that third parties own, listed in the third-party notices that travel with each Release |
| **Documentation** | The operator guide and release notes in a Release |
| **Confidential Information** | Defined in Clause 8 |

## 2. Licence grant

2.1 **Grant.** Subject to this Agreement and to payment of the fees, CyberSkill grants the Customer a non-exclusive, non-transferable, non-sublicensable licence, for the term in Clause 14, to:

- (a) install each Release received through the Channel as **one Installation** for the Customer's own organization;
- (b) run that Installation for the Customer's internal business purposes, for use by Authorized Users; and
- (c) copy a Release only as installing, upgrading, backing up and restoring the Installation needs.

> *Record:* one organization per installation; a second organization needs a second installation (D-027, REQ-DIST-01).

2.2 **Number of Installations.** [One production Installation] [plus [one] non-production Installation for testing upgrades].

> *Note:* Options: (a) one Installation only; (b) one production Installation plus one test Installation, which helps with upgrades because the records recommend a dry run and backup before each upgrade (D-030); (c) the number stated in the Order Form.

2.3 **Users.** [Unlimited Authorized Users within the Customer's organization] [Up to [number] Authorized Users].

> *Note:* Nothing in the application counts or checks users (U-12 A). A cap is enforceable only by contract and audit.

2.4 **Contractors.** The Customer may let its contractors install, operate and upgrade the Installation for the Customer, if they are bound by obligations at least as protective as this Agreement. The Customer is responsible for them.

> *Record:* installation and upgrade are the customer operator's act (U-14 A). The 1.0 install was rehearsed by a person outside the development team using the operator guide alone (AC-DIST-01).

2.5 **Desktop and mobile apps.** [The macOS and iOS apps that display the Installation's web pages are licensed under this Agreement for Authorized Users.] [They are licensed separately.]

> *Open point:* the apps are in the 1.0.0 scope (D-037, DEC-284, DEC-287) and are distributed through TestFlight or directly to named testers, under Apple's own terms. The records do not say which licence covers them.

2.6 **Reserved rights.** Everything not expressly granted is reserved. SDD is licensed, not sold.

> *Record:* SDD is proprietary and privately distributed, never open source (D-032, DEC-103).

## 3. Restrictions

3.1 The Customer must not, and must not let anyone else:

- (a) distribute, sell, rent, lend, sublicense or otherwise make a Release, or any part of it, available to anyone outside the Customer's organization, except contractors under Clause 2.4;
- (b) run SDD for another organization, or as a hosted service for third parties;
- (c) give its Channel access to anyone else;
- (d) remove, change or hide the licence notice, the third-party notices or any copyright notice in a Release;
- (e) use a Release Candidate, or a Release that fails signature verification;
- (f) modify the built application, except configuration that the Documentation describes; or
- (g) reverse engineer, decompile or disassemble the built application, except as Clause 3.2 allows.

> *Record:* the application is delivered as built output only, and server bundles stay readable, so protection is mainly contractual (U-08 A, baseline R-15).

3.2 **What the law and third-party licences allow.** Clause 3.1 does not restrict anything that applicable law permits regardless of contract. It does not restrict anything that the licence of a Third-Party Component permits for that component. In particular, for components under the GNU Lesser General Public License (the `libvips` libraries used by the `sharp` image library), the Customer may modify that component, replace it with a modified version and reverse engineer the combination to debug such modifications.

> *Note for counsel:* see the notices draft, item F-1, and cover-note question 2. Whether the LGPL binaries are in the archive must be confirmed on a built Release.

3.3 **Modification.** [No modification of SDD is permitted beyond configuration.] [The Customer may make internal modifications at its own risk; CyberSkill has no support obligation for a modified Installation.]

> *Note:* U-11 lists "permitted use, modification and internal hosting" as open. The upgrade procedure checks every file against the manifest (ADR-009 Decision 2), so a modified Installation may not upgrade cleanly.

## 4. Delivery, upgrades and support

4.1 **Delivery.** CyberSkill makes each Release available through the Channel. It gives the Customer read access to the Channel for the term. A Release is delivered when it is available in the Channel to the Customer.

> *Record:* releases are delivered privately by grant (D-028, REQ-DIST-04). *Open point:* the Channel's exact form and how a customer is granted access are not set up (T-DIST01-12; decision sheet, item 4).

4.2 **Signature.** Each Release is signed by CyberSkill. The installer refuses a Release whose signature or file checksums do not verify. The Customer must not bypass that check.

> *Record:* DEC-225, DEC-242, AC-DIST-05.

4.3 **Upgrades are the Customer's act.** CyberSkill does not update an Installation. The Customer decides whether and when to upgrade, and performs the upgrade with the installer following the Documentation. An upgrade only goes forward. Going back to an earlier version is possible only by restoring a backup.

> *Record:* D-030, U-14 A. No automatic updates (REQ-DIST-12). Any help from CyberSkill is a screen-share with the Customer's hands on the keys, never CyberSkill credentials (U-14 A).

4.4 **Supported Versions.** CyberSkill supports the newest build of SDD and every build published in the current or the previous calendar month. Every fix, security fixes included, ships in the newest build and is not back-ported, so the Customer upgrades to the newest build to receive it; every Supported Version upgrades directly to the newest build. CyberSkill aims to publish fixes for critical vulnerabilities within 7 days and for high ones within 30 days of learning of them, as a published Release. Applying a fix is the Customer's act.

> *Record:* U-13 B, D-035, DEC-072, REQ-DIST-10.

4.5 **Support.** CyberSkill provides support for Supported Versions by email during business hours [in time zone [ ]], at the address stated in the Order Form. [Response targets: [critical: [ ] business hours; high: [ ]; other: [ ]].] [No response time is promised.]

> *Record:* email support in business hours (U-13 B, D-035, DEC-131). Response times are open (U-11).
> *Note:* the address cannot be printed inside a Release, because the build refuses the `cyberskill.world` domain in every release file (`sdd/tools/sdd_release.py`). State it in the Order Form.

4.6 **What support works from.** Support works from the diagnostics output the Customer chooses to send (version, schema version, check results, configuration digest). CyberSkill has no access to the Installation and does not ask for credentials.

> *Record:* REQ-DIST-08, D-033; operator guide §8.

4.7 **Releases included.** [All Releases published during the term are included in the fees.] [Releases published after the term are licensed separately.]

> *Note:* U-11 lists "support and update entitlement" as open.

## 5. Customer responsibilities

5.1 The Customer is responsible for:

- (a) its Customer Accounts: creating them, paying for them, securing them and keeping their keys secret;
- (b) the settings outside the Release that the operator guide lists. These include key rotation, sign-in provider settings, hosting access and database security defaults;
- (c) backups, recovery and uptime of its Installation, including choosing its own recovery targets;
- (d) applying upgrades and security fixes within the Supported Versions window;
- (e) admitting and removing Authorized Users, and the conduct of Authorized Users; and
- (f) having the rights it needs in Customer Data.

> *Record:* customer-side settings (D-034, REQ-DIST-09); recovery targets are the operator's (U-15 A); misconfiguration risk stays with the customer (baseline R-10).

5.2 **Vendor services.** Supabase, Vercel, Google and any AI provider are the Customer's suppliers, under the Customer's own contracts with them. CyberSkill is not responsible for their services, prices or changes.

> *Record:* vendor changes may break installations CyberSkill does not run (baseline R-16).

## 6. AI features

6.1 **Off by default.** A new Installation has no AI profile enabled. Every workflow works without AI.

> *Record:* U-16 B, REQ-DIST-08, ADR-009 Decision 5. Without a key, "AI is unavailable and every manual workflow stays usable" (D-036).

6.2 **The Customer's provider and keys.** If the Customer enables an AI profile, it uses an AI provider of the Customer's choice. The credential is either the organization's own key or, where the Customer's owner allows it, an Authorized User's own key. Prompts and outputs pass between the Installation and that provider under the Customer's contract with it. CyberSkill is not a party to that traffic and receives none of it.

> *Record:* D-036, DEC-288, D-033.

6.3 **Provider conditions.** Before a profile is enabled, the application shows the conditions CyberSkill expects of a provider: no training on the Customer's data, and retention of 30 days or less. CyberSkill cannot verify the Customer's provider contract. The Customer is responsible for confirming those conditions and for its provider's handling of Customer Data. Where the Customer's owner allows member keys, the Customer accepts that the provider settings of members' own accounts are not checked.

> *Record:* REQ-DIST-08, D-022; DEC-288 ("accepts that the provider settings of members' own accounts are not checked").

6.4 **Guidance only.** CyberSkill may publish guidance listing AI profiles it has evaluated. The guidance is documentation, not a warranty about any provider or model.

> *Record:* U-16 B.

## 7. Data

7.1 **CyberSkill receives no Customer Data.** Customer Data stays in the Customer Accounts. SDD makes no call to CyberSkill: no telemetry, no licence check and no update check.

> *Record:* D-033, REQ-DIST-08, AC-DIST-07.

7.2 **Shared for support.** If the Customer chooses to send CyberSkill diagnostics, logs or screen-share access, CyberSkill uses them only to provide support. It keeps them confidential under Clause 8 and deletes them [within [ ] days after the support case is closed].

> *Open point:* the records do not say how long CyberSkill keeps support material. Counsel to advise whether any data-protection terms are needed (cover-note question 8).

7.3 **Exit.** The Customer owns Customer Data. SDD's export function is the Customer's way to take its data out, during the term and after termination.

> *Record:* "The export contract of §8 is the customer's exit path" (REQ-DIST-08). The customer's data after termination is an open U-11 input.

## 8. Confidentiality

8.1 **Confidential Information** means non-public information one party gives the other under this Agreement. For CyberSkill it includes every Release, the Documentation, the Kit and the Channel access. For the Customer it includes Customer Data and diagnostics. It excludes information that is or becomes public without breach, that the recipient already lawfully had, or that the recipient develops independently.

8.2 The recipient uses Confidential Information only for this Agreement. It protects the information with at least reasonable care, and discloses it only to people who need it for this Agreement and are bound to keep it confidential, or where law requires.

8.3 These duties last [for the term and [five] years after it] [for trade secrets, as long as they remain trade secrets].

> *Note:* readable server bundles (baseline R-15) make confidentiality the main protection of the code.

## 9. Intellectual property

9.1 CyberSkill and its licensors own SDD, the Releases, the Documentation, the Kit and the Design System, and all rights in them.

9.2 The Customer owns Customer Data.

9.3 **Feedback.** CyberSkill may use suggestions the Customer gives about SDD without obligation, but does not acquire Customer Data or Confidential Information of the Customer by that use.

9.4 **Brand.** No right is granted to CyberSkill's names, logos or other brand assets, beyond leaving notices in place.

> *Record:* the Design System's `LICENSE` reserves "CyberSkill names, logos, Lumi, slogans and other brand assets".

## 10. Third-Party Components and the Design System

10.1 **Third-Party Components.** A Release contains Third-Party Components, each under its own licence, listed in the third-party notices that travel with the Release. Those licences govern those components. Nothing in this Agreement restricts a right those licences give. This Agreement grants no rights in them that their licences do not.

> *Record:* the notices travel with the terms (DEC-224). See [`third-party-notices-draft.md`](third-party-notices-draft.md).

10.2 **Design System.** A Release contains compiled output of the Design System. CyberSkill grants the Customer the right to use that output only as part of SDD in the Installation, under this Agreement. The Customer may not extract it or use it separately.

> *Record:* the package is UNLICENSED, and a release carrying it may go outside only after `ds-redistribution-grant` closes (DEC-223, plan §13). See [`design-system-redistribution-grant-draft.md`](design-system-redistribution-grant-draft.md).

10.3 **Kit.** The Kit is not inside a Release. A Release names the Kit version it pins. Use of the Kit is licensed under Schedule K.

> *Record:* the archive carries `kit.json` (name and version) only (`sdd/tools/sdd_release.py`; ADR-009 Decision 1). Baseline D-028 and spec REQ-DIST-03 say the release "contains the kit". That differs from the builder; see the cover note.

## 11. Fees

11.1 The Customer pays the fees in the Order Form: [annual subscription per Installation] [one-time licence fee plus annual support and upgrade fee] [other], [in advance], within [30] days of invoice, in [currency], exclusive of taxes.

> *Note:* commercial terms are Stephen's (decision sheet, item 1). In-app billing or licence purchase is out of 1.0 (REQ-DIST-12), so billing happens outside the product.

11.2 **Non-payment.** If fees remain unpaid [30] days after notice, CyberSkill may suspend the Customer's Channel access until payment.

> *Record:* the only enforcement is "no grant, no new releases" (U-12 A).

## 12. Warranty and disclaimer

12.1 **Limited warranty.** [For [90] days after delivery, each Release will substantially perform as described in its Documentation when installed and run on Supported Versions as the Documentation describes. The Customer's only remedy is that CyberSkill uses reasonable efforts to fix the failure in a later Release, or, if it cannot, [refunds the fees paid for the affected period].] [No limited warranty.]

12.2 **Disclaimer.** Except as Clause 12.1 states, and to the extent the law allows, SDD, the Releases, the Kit, the Documentation and any AI-related guidance are provided "as is". CyberSkill gives no other warranty, express or implied, including fitness for a particular purpose, merchantability or non-infringement. CyberSkill does not warrant that SDD is error-free, or that it will work with future versions of the Customer's vendor services.

> *Note:* U-11 lists warranty as open.

## 13. Liability

13.1 **Cap.** Each party's total liability under this Agreement is limited to [the fees paid in the 12 months before the claim] [a fixed amount of [ ]].

13.2 **Excluded losses.** Neither party is liable for indirect or consequential loss, loss of profit, revenue or data, or cost of replacement services. This applies even if the party knew of the risk.

13.3 **Not limited.** Clauses 13.1 and 13.2 do not limit [liability for breach of Clause 3 or Clause 8, the Customer's payment obligations,] or liability that law does not allow to be limited.

13.4 **Data loss.** Backups and recovery are the Customer's (Clause 5.1(c)). CyberSkill is not liable for loss of Customer Data, which it never holds.

> *Record:* D-033, U-15 A.

## 14. Term and termination

14.1 **Term.** This Agreement starts on the date in the Order Form and lasts [for [one] year, renewing automatically for further [one-year] periods unless either party gives [60] days' notice] [perpetually for Releases delivered, with support and new Releases for [one] year, renewable].

> *Note:* options and trade-offs are in the cover note §5 and the decision sheet, item 1.

14.2 **Termination for breach.** Either party may terminate on written notice if the other materially breaches and does not cure within [30] days of notice. Either party may also terminate on the other's insolvency.

14.3 **Effect.** On termination:

- (a) CyberSkill ends the Customer's Channel access;
- (b) [the Customer stops using SDD and deletes every Release and Installation within [30] days, and confirms that in writing] [the Customer may keep using the Releases received before termination, without support or new Releases];
- (c) the Customer may export Customer Data first, using SDD's export function; and
- (d) Clauses 3, 7.3, 8, 9, 12.2, 13, 15 and this Clause 14.3 survive.

> *Record:* nothing in the application checks a licence (U-12 A, D-032), so a duty to stop using SDD rests on contract alone. "Termination and the customer's data afterwards" is an open U-11 input.

## 15. Governing law and disputes

15.1 This Agreement is governed by the law of [jurisdiction].

15.2 Disputes go to [the courts of [place]] [arbitration under [institution] rules, seated in [place], in English].

> *Note:* options: (a) the law where CyberSkill is incorporated; (b) a neutral law used for cross-border software contracts; (c) the Customer's law. Courts or arbitration: for counsel. The records are silent.

## 16. General

16.1 **Assignment.** Neither party may assign this Agreement without the other's written consent, except to a successor of its whole business on notice.

16.2 **Notices.** Notices go in writing to the addresses in the Order Form.

16.3 **Entire agreement.** This Agreement is the whole agreement on its subject. It changes only in writing signed by both parties.

16.4 **Order of precedence.** If documents conflict: the Order Form first, then Schedule K for the Kit, then these terms, then the Documentation.

16.5 **Export control and sanctions.** [ ]

> *Open point:* the records are silent (cover-note question 10).

16.6 **Audit.** [On [30] days' notice, at most once a year, the Customer confirms in writing the number of Installations [and Authorized Users].]

> *Note:* there is no technical licence check (U-12 A). A written self-certification is the lightest form of audit.

---

## Schedule 1: Order Form (fields)

| Field | Value |
|---|---|
| Customer legal name, registration, address | [ ] |
| Customer's operator contact (who receives Release notices) | [ ] |
| Installation(s) licensed (Clause 2.2) | [ ] |
| Authorized User limit (Clause 2.3) | [ ] |
| Kit included (Schedule K) | [yes / no] |
| Start date and term (Clause 14.1) | [ ] |
| Fees, currency, invoicing (Clause 11) | [ ] |
| Support address and hours, response targets (Clause 4.5) | [ ] |
| How Channel access is granted to the Customer (Clause 4.1) | [ ] |
| Signatures | [ ] |

## Open points in this draft

1. CyberSkill's legal entity, address and signatory (Parties).
2. Every bracketed commercial choice: Clauses 2.2, 2.3, 3.3, 4.5, 4.7, 11, 12.1, 13.1, 14.1, 14.3(b) and 16.6.
3. Governing law and forum (Clause 15).
4. Whether the macOS and iOS apps sit here (Clause 2.5).
5. The Channel's form and how access is granted (Clause 4.1; T-DIST01-12).
6. How long support material is kept, and any data-protection terms (Clause 7.2).
7. Whether LGPL components ship, and the exact carve-out (Clause 3.2).
8. Source escrow (U-08 C): the draft has none. Add a clause if Stephen chooses escrow.
9. Export control and sanctions (Clause 16.5).
