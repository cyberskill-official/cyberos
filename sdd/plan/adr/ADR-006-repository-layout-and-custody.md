---
id: ADR-006
title: Toolkit-neutral repository layout and Git custody of accepted records
status: decided (DEC-003 and DEC-005, Stephen Cheng, 2026-10-01); custody executed DEC-006
derives_from: baseline §1, §10, D-018; P02-0, P02-0.2
---

# ADR-006 — Repository layout and custody

**Context.** Accepted records need durable, access-controlled custody before the first Gate 1; the baseline requires one authoritative location per artifact and forbids assuming a Spec Kit or OpenSpec directory structure; the repository must be private for internal planning to live in it.

**Decision (Stephen).** `docs/product/` holds the frozen accepted record and its §11 evidence (never edited). Working artifacts follow the SDD lifecycle in a toolkit-neutral `sdd/` tree: `specs/<feature>/spec.md`, `plan/plan.md` with `plan/adr/`, `tasks/tasks.md`, `records/decisions.md` (append-only). Custody is the private repository `cyberskill-official/cyberos`, branch `codex/sdd-product-discovery` (force-push and deletion blocked), commit `e741369d`, annotated tag `baseline-v0.1-accepted`, plus an organization-controlled second copy (pending). Custodian: Stephen Cheng unless delegated.

(Revision v0.42, DEC-563, DEC-564) The constitution holds the rules for every module of CyberOS, so it is `docs/constitution.md`, outside the folder of one module. Before revision v0.42 it was `sdd/constitution.md`; the Gate 1 verdicts before the Gate 1 of revision v0.42 name commits that hold it at that path.

**Alternatives.** Drive-only custody (weaker tamper evidence, second authoritative location); deferral to Gate 1 (risk left open); a separate records repository (heavier administration than the pilot needs).

**Consequences.** Every `sdd/` artifact cites the accepted subject hash; bootstrap gate records are appended to `records/decisions.md` and loaded once under D-018; the legacy `main` branch's disposition remains a separate repository-hygiene decision.
