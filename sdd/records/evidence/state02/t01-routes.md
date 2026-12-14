# T-STATE02-01: the routes and screens whose answer changes

This note is the delivery list of T-STATE02-01 (spec REQ-UI-02, AC-92; plan section 6 row 92). PRG-3606 cites it.

## What changes

The `reason` field of a refusal now carries the qualifier of its declaration. Before the change, a GOD refusal answered `not_owner`; now it answers `god:not_owner`. A team refusal answers `team:<code>`, a module refusal answers `module:<code>`, and the refusal of an off module answers `module:module_off`. Core, SDD, route, channel and agent refusals already carried their qualifier and do not change. A not-found answer (404) now carries no `reason` at all. The status-form refusal of `god:not_owner` (god.ts statusRefusalAnswer) answers `god:not_owner` too.

An override-rule refusal (`[C-06-membership]` and the other rule codes) answers its bare rule id, for example `C-06-membership`. That is its qualified form: the override list was declared before v0.26.5, so its codes keep their form (spec.md REQ-GOD-11; ADR-016-god-record.md; the C- ids are rule identifiers, spec.md section on rules). Its answer does not change.

## Routes whose refusals carry a GOD, team or module code

The list comes from the code: each route file, the domain functions it imports, the database functions those call (and the functions these call in turn), and the `[god:`, `[team:` and `[module:` tags that they raise. The generator is a read of the source at the commit of this delivery; it can name a route whose tagged refusal a request cannot reach.

| Route | Methods | Qualifiers |
|---|---|---|
| `/api/v1/admin/god/grants` | POST | god |
| `/api/v1/admin/god/revocations` | POST | god |
| `/api/v1/admin/identities` | POST | god |
| `/api/v1/admin/identities/[identityId]/answerable` | POST | god |
| `/api/v1/admin/identities/[identityId]/credentials` | POST | god |
| `/api/v1/admin/identities/[identityId]/retirement` | POST | god |
| `/api/v1/admin/maintenance` | POST | module |
| `/api/v1/admin/modules/[module]` | PUT | module |
| `/api/v1/admin/owner/handover` | POST | god |
| `/api/v1/admin/owner/recovery/cancel` | POST | god |
| `/api/v1/admin/profiles/[profileId]/member-keys/[userId]` | DELETE | module |
| `/api/v1/admin/profiles/[profileId]/organization-key` | DELETE POST | module |
| `/api/v1/admin/projects/[projectId]/members/[userId]` | DELETE | team |
| `/api/v1/admin/recovery-imports` | POST | module |
| `/api/v1/admin/separation` | PUT | module team |
| `/api/v1/admin/users/[userId]/admission` | DELETE | god |
| `/api/v1/attachments/[uploadId]/bind` | POST | module |
| `/api/v1/connector/claim` | POST | god |
| `/api/v1/connector/jobs/[jobId]/fail` | POST | god |
| `/api/v1/connector/jobs/[jobId]/renew` | POST | god |
| `/api/v1/connector/jobs/[jobId]/result` | POST | god |
| `/api/v1/connector/pair` | POST | god |
| `/api/v1/cron/export` | GET | module |
| `/api/v1/cron/inference` | GET | god |
| `/api/v1/cron/mirror` | GET | module |
| `/api/v1/cron/notices` | GET | module team |
| `/api/v1/deliveries/[deliveryId]` | GET | module |
| `/api/v1/exports` | POST | god module team |
| `/api/v1/god/acts` | POST | god |
| `/api/v1/god/acts/[actId]` | GET | god |
| `/api/v1/god/acts/[actId]/approval` | POST | god |
| `/api/v1/god/acts/[actId]/cancellation` | POST | god |
| `/api/v1/god/acts/[actId]/read` | POST | god |
| `/api/v1/god/direction-tokens` | POST | god |
| `/api/v1/god/direction-tokens/[tokenId]/revocation` | POST | god |
| `/api/v1/god/record` | GET | god |
| `/api/v1/god/record/corrections` | POST | god |
| `/api/v1/god/record/export` | GET | god module |
| `/api/v1/god/subjects/[kind]/[id]` | GET | god |
| `/api/v1/inference/requests` | POST | god |
| `/api/v1/keys` | DELETE POST | module |
| `/api/v1/ops/god-check` | GET | module |
| `/api/v1/packages/[packageId]/deliveries` | POST | module |
| `/api/v1/projections/[projectionId]` | GET | module |
| `/api/v1/projects/[projectId]/adapters` | GET POST | module |
| `/api/v1/projects/[projectId]/attachments` | POST | module |
| `/api/v1/projects/[projectId]/drafts` | GET POST | module |
| `/api/v1/projects/[projectId]/drafts/[draftId]` | GET PUT | module |
| `/api/v1/projects/[projectId]/members/[userId]` | DELETE | team |
| `/api/v1/revisions/[revisionId]/approve` | POST | team |
| `/api/v1/revisions/[revisionId]/independent-reviews` | POST | module team |
| `/api/v1/revisions/[revisionId]/overrides` | POST | god |
| `/api/v1/revisions/[revisionId]/projections` | GET POST | module |
| `/api/v1/revisions/[revisionId]/trace` | GET | team |
| `/api/v1/run-manifests/[runId]/proofs` | POST | team |
| `/api/v1/submissions/[submissionId]/accept` | POST | team |
| `/api/v1/submissions/[submissionId]/assessments` | POST | team |
| `/api/v1/submissions/[submissionId]/independent-reviews` | POST | module team |
| `/api/v1/submissions/[submissionId]/overrides` | POST | god |

## Routes that answer module:module_off

The route layer's module guard (app/src/app/api/_lib.ts) refuses every operation of a switchable module while it is off. These are the operations of SDD (app/src/domain/modules.ts, MODULES, id `sdd`): `/api/v1/admin/projects/*`, `/api/v1/admin/attestations`, `/api/v1/admin/recovery-imports`, `/api/v1/admin/separation`, `/api/v1/assumptions/*`, `/api/v1/attachments/*`, `/api/v1/attestations/*`, `/api/v1/connector/*`, `/api/v1/conversations/*`, `/api/v1/deliveries/*`, `/api/v1/devices/*`, `/api/v1/exports`, `/api/v1/findings/*`, `/api/v1/handoffs/*`, `/api/v1/inference/*`, `/api/v1/keys`, `/api/v1/me/*`, `/api/v1/objects/*`, `/api/v1/packages/*`, `/api/v1/projections/*`, `/api/v1/projects/*`, `/api/v1/proposals/*`, `/api/v1/questions/*`, `/api/v1/reviews/*`, `/api/v1/revisions/*`, `/api/v1/run-manifests/*` and `/api/v1/submissions/*`. EVOLVE declares no operation.

## Screens

- `app/src/ui/refusal.tsx`: the team sentence reads the bare code through `codeOf(data, "team")`.
- `app/src/app/god/acts/[actId]/StatementActions.tsx`: the act state reads `codeOf(data, "god") === "direction_missing"`.
- `app/src/ui/TurnCount.tsx` reads the off module from the message, not from the reason, so its answer does not change.
- `app/src/app/admin/AdminActions.tsx` reads `core:recovery_replaced`, which was qualified before, so its answer does not change.

No other screen reads `reason`.
