# Design system redistribution grant (draft)

> **DRAFT for legal review — not legal advice, grants nothing, not in force. Prepared by an AI assistant from the project records on 2026-11-27.**

Answers open item `ds-redistribution-grant` (DEC-223; plan §13 "Licence"; standing register, "SDD 1.0.0 first"). Cover note: [`README.md`](README.md).

## 1. Facts from the records

| Fact | Source |
|---|---|
| The package is `@cyberskill/design`, CyberSkill's own design system, from the repository `cyberskill-official/design` | DEC-222, DEC-223 |
| SDD uses version **3.3.2**, pinned exactly. A later 3.x needs a decision row, a new major needs a revision, and nothing changes between the release-candidate freeze and 1.0.0 | DEC-292, plan §16; `app/package.json` |
| Major 3 has no element or variant. SDD keeps the identity "CyberOS Agent Spine" by name only | DEC-293 |
| The package is marked **UNLICENSED** | DEC-292; package `package.json` |
| Its `LICENSE` reads, in substance: copyright CyberSkill, all rights reserved except as granted in writing; no general right to use, redistribute, modify, sublicense or publish; a limited grant for named CyberSkill products is in `docs/consumer-grant.md`; further uses need a written grant from the rights holder; brand assets reserved | `app/node_modules/@cyberskill/design/LICENSE` |
| The consumer grant covers CyberSkill's own products, CyberOS Agent Spine among them. Redistribution outside those products, including shipping to others, is not covered | DEC-223; facts brief §5 |
| Use in CyberSkill's own and test installations is within the grant. A release carrying the package goes outside only after this item closes | plan §13 |
| SDD imports only the package's compiled stylesheet `@cyberskill/design/styles.css` | `app/src/app/layout.tsx` |
| The stylesheet names the typefaces Manrope, Be Vietnam Pro and JetBrains Mono by family only. It contains no `@font-face` rule and no `url(...)`, so no font file is loaded through it | `dist/styles.css` of 3.3.2 |

**Who owns it and who grants to whom.** The records and the package's `LICENSE` name CyberSkill as the rights holder of the design system. CyberSkill is also the publisher of SDD. So the grant is **internal**: CyberSkill, as rights holder of the design system, records in writing that SDD releases carrying the design system may go to outside organizations. CyberSkill, as SDD's publisher, then grants each customer a narrow sub-licence inside the SDD terms.

DEC-223 treats a change to the design system's register as "a maintainer decision in the design repository". So the internal record belongs in that repository, beside `docs/consumer-grant.md`. A decision row in CyberOS records that it was made.

> *Open points (not guessed):*
>
> 1. Whether the design repository's rights sit with the same legal entity that will sign the SDD licence, and whether every contributor's work is assigned to it.
> 2. Who signs for the rights holder.
> 3. The text of `docs/consumer-grant.md` itself. It is not shipped in the 3.3.2 package, whose `files` list leaves out `docs/`, so it was not read for this draft.
> 4. Which materials the `LICENSE` calls "pending" provenance or distribution review, and whether any reach SDD's compiled CSS.

---

## Part A: Internal grant record (for the design repository)

**Grant of redistribution rights: `@cyberskill/design` inside SDD releases**

Rights holder: [CyberSkill legal entity name] ("**Rights Holder**"). Acting by: [name, title]. Date: [ ].

A.1 **Product.** This grant adds to the consumer grant in `docs/consumer-grant.md`. It concerns SDD (spec-driven delivery), a module of CyberOS, which that grant already treats as part of the listed product "CyberOS Agent Spine" (DEC-223).

A.2 **What is granted.** The Rights Holder permits CyberSkill, as publisher of SDD, to:

- (a) include the compiled output of `@cyberskill/design`, versions [3.3.2 and any later 3.x adopted for SDD by a CyberOS decision row] [3.3.2 only], in the built application inside signed SDD release archives;
- (b) distribute those archives to outside organizations that hold a current SDD licence; and
- (c) sub-license those organizations under Part B, and no further.

A.3 **Limits.**

- (a) Only compiled output that the SDD build includes. No source, design files, tokens files, AI or tooling folders (`ai/`, `bin/`), or brand assets as standalone files.
- (b) No right for any customer to use the design system outside SDD, or to build its own products with it.
- (c) CyberSkill names, logos, Lumi, slogans and other brand assets stay reserved. Names that appear in the compiled output only identify the source.
- (d) Third-party materials keep their own licences (`THIRD-PARTY-NOTICES.md`). This grant does not relicense them.
- (e) [Materials whose provenance or distribution review is pending are excluded until that review is recorded as complete.]

A.4 **Term.** For as long as CyberSkill distributes SDD. Licences already given to customers under Part B continue for their own term after any withdrawal.

A.5 **Record.** This grant is recorded in the design repository beside `docs/consumer-grant.md`. A CyberOS decision row records it with the grant file's commit and SHA-256. That row closes `ds-redistribution-grant`.

Signed: [ ]

---

## Part B: Sub-licence clause for the customer terms

This text is Clause 10.2 of [`sdd-licence-terms-draft.md`](sdd-licence-terms-draft.md). It is repeated here so that the two documents can be reviewed together.

> **10.2 Design System.** A Release contains compiled output of CyberSkill's design system (`@cyberskill/design`). CyberSkill grants the Customer a non-exclusive, non-transferable right to use that output only as part of SDD in the Installation, for the term of this Agreement and under its restrictions. The Customer may not extract the design system's output from SDD, use it in any other product, or use CyberSkill's names, logos or brand assets. Third-party materials in it keep their own licences, as listed in the third-party notices.

---

## Part C: What else travels with it

- **Fonts (SIL Open Font License 1.1).** The package ships Manrope, Be Vietnam Pro and JetBrains Mono files under `fonts/`, with their licence texts. SDD's stylesheet does not load them (§1). So the font files are not expected in a release. This must be confirmed on a built release. If they are present, the OFL texts must travel with them (see [`third-party-notices-draft.md`](third-party-notices-draft.md), item F-4).
- **"Vendored runtimes (MIT)."** Plan §13 and the facts brief describe vendored MIT runtimes in the package. That description comes from major 2. The 3.3.2 `THIRD-PARTY-NOTICES.md` says no code is bundled and every dependency stays external. The npm dependencies of the package (`@base-ui/react`, `clsx`) and its peers are separate packages. SDD does not import them, because it imports only the stylesheet.
- **Release builder.** The builder allows exactly the package name `@cyberskill/design` in release files, and refuses every other use of the name (DEC-239). So this grant needs no change to the builder.
