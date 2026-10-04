---
id: @@CONST_ID@@
version: 0.1
adoption: derived from sdd/records/decisions.md (status tool) — a row containing "CONSTITUTION v0.1 — ADOPTED" adopts this text. This header is written before hashing and does not change at adoption
owner: @@OWNER@@
---

# @@TITLE@@ Constitution

Governing constraints for how @@TITLE@@ is specified, planned, built and accepted. Every clause cites the source it derives from (an accepted baseline section, a decision row `DEC-nnn`, or the owner's operating rule). Where this document and an accepted baseline disagree, the baseline governs and this document is corrected through a new revision.

## 1. Purpose and destination

- **C-01** <What the product is and is not; the outcome of the first usable increment.> [source]

## 2. Authority and roles

- **C-02** <Who approves (Gate 1), who accepts delivery (Gate 2), who reviews evidence; AI has no approval or acceptance authority.> [source]

## 3. Gates, evidence and change

- **C-03** Work proceeds Constitution → Specification → Plan → Tasks → Gate 1 → external implementation → Gate 2 → separately authorized release. [kit]
- **C-04** A Gate 1 verdict names an exact subject (a commit). Approved files are never edited; a change is a new revision that needs renewed Gate 1. [kit]
- **C-05** Reported completion is a report, never acceptance; only a Gate 2 verdict accepts. [kit]
- **C-06** Decisions and progress are append-only logs; the standing register says what is in force. [kit]

## 4. Constraints

- **C-07** <Technical, legal, cost or data constraints that bind every plan.> [source]

## 5. Amendment

- **C-08** This constitution changes only by a new version adopted in the decision log. [kit]
