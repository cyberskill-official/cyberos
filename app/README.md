# CyberOS SDD — application (first wave)

Implements the first wave approved at Gate 1 (package `2da52a92`, DEC-039) under the handoff bundle
`../sdd/plan/ops/handoff-first-wave.md` (DEC-041). The approved subject under `../sdd/` is the only source;
this directory is the only writable code location.

| Layer | Where | Rule |
|---|---|---|
| Schema and transitions | `supabase/migrations/*.sql` | Writes happen only in `security definer` functions that check identity, membership, admission, expected version and idempotency (`request_id`) — architecture §§2–3 |
| Domain | `src/domain/**` | Thin typed wrappers over the functions; fixed error taxonomy (401/403/404/409/412/422) |
| API | `src/app/api/v1/**` | Route handlers; session from the Supabase Auth cookie; service role only server-side |
| UI | `src/app/**` | Spec §13 states (conflict state keeps both versions) |
| Checks | `tests/**` | Vitest; migrations run under PGlite (in-process Postgres) with an `auth.uid()` shim until a Supabase branch exists (F-02) |

```sh
npm install
npm run typecheck
npm test            # writes tests/reports/vitest.json
cp .env.example .env.local   # fill from the password manager; never commit
npm run dev
```

Status and evidence live in `../sdd/records/progress.md` (PRG rows), never here.
