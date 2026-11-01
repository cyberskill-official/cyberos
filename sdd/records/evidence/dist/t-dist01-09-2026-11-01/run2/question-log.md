# T-DIST01-09 observer log

Observer: Stephen. Installer: Jay. Release: sdd 1.0.1 candidate, second run (DEC-189), Supabase project sdd-dist01-09-run2.
Started (date, time +07): 2026-11-01 10:52 +07
Ended (date, time +07): 2026-11-01 11:16 +07
Outcome (last installer line, or where the run stopped): installed: database verified and application deployed (sdd 1.0.1) — signed in as jay@cyberskill.world (S) and created first project "Jay first project"

Answer only with a pointer into the guide ("see section 2 step 3") or "the guide does not say". Never explain, never take
the keyboard. Log every question, including the ones answered by a pointer.

| # | Time | Guide section Jay was in | Jay's question or stumble (Jay's words) | Answer given | Guide gap? |
|---|---|---|---|---|---|
| 1 | 11:06 +07 | Section 5 | First `install` attempt refused with `refused: configuration: SDD_DATABASE_URL names another Supabase project than NEXT_PUBLIC_SUPABASE_URL` (`SDD_DATABASE_URL` still had run 1's project ref; fixed by copying `sdd-dist01-09-run2`'s session pooler string). | no question asked (installer message named the cause; see section 2 step 1 and section 3) | no |
| 2 | 11:08 +07 | Section 5 | Second `install` attempt refused with `refused: configuration: VERCEL_TOKEN cannot read VERCEL_PROJECT_ID in VERCEL_ORG_ID (HTTP 403)` (token from run 1 had been revoked; fixed by creating a new token under Account Settings → Tokens scoped to `sdd-test-installation`). | no question asked (installer message named the cause; see section 2 step 4) | no |
