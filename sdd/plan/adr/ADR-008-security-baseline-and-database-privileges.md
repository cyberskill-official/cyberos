---
id: ADR-008
title: Security baseline and database privileges
status: proposed (revision v0.4; revision v0.28.1, DEC-477, changes the catalog path of points 4 and 5, and point 5 says that a change of the catalog is dangerous; revision v0.54, DEC-720 and DEC-721, makes ordinary a change of the catalog that the check is sure gives no role a new or a wider right; point 6 added by revision v0.56)
derives_from: constitution C-38 (proposed v0.4); spec §15 AC-37 to AC-40 (v0.4); REC-AUDIT-002 F-09, F-11, G1, G3; PLAN-RW-001 RW-SEC-01, RW-SAFE-07 (PRG-208); plan §2, §3.1, §6; DEC-477 (revision v0.28.1); DEC-720, DEC-721 (revision v0.54)
---

# ADR-008 — Security baseline and database privileges

**Context.** The data layer is strong. Row-level security is on for all 55 tables, every `security definer` function pins `search_path`, and since 0013 each migration revokes EXECUTE on its own functions. The lockdown, however, rests on hand-kept lists:
- Migration 0012 revoked EXECUTE on existing functions from PUBLIC, anon and authenticated, but changed default privileges for PUBLIC only.
- 0013 left the trigger function `overrides_immutable()` executable by anon and authenticated. The read-only checks of 2026-10-04 found this on staging and on main (PRG-208).
- The role probes are eleven hand-copied `set role` blocks across the test files (F-09).

The same checks found that default privileges for functions owned by the migration role grant EXECUTE only to postgres and service_role, so inference G3 does not hold for functions created by our own migrations today. That state is a platform setting, not a decision recorded in the repository.

On the web side (F-11):
- Session cookies use the library defaults: readable by script, with a 400-day lifetime.
- No security headers are set.
- Remote-mode tests connect with TLS but without certificate verification.

**Decision (proposed).**
1. **Session cookies (AC-37).**
   - The server-side Supabase client sets `httpOnly`, `sameSite: "lax"`, `secure` everywhere except `localhost`, and a bounded `maxAge`; a session unused for 7 days (DEC-072) is refused and needs a new sign-in.
   - The cookie never carries authority: the current membership or holding is still checked on every protected request, so a removed member with a live cookie is denied (REQ-SEC-01). A person whose holding ended is denied in the same way.
   - The app already uses only the server client, so no browser code needs the session. The page of the device step of D-086 (REQ-GOD-09) runs with no session: it reads no session cookie, it is bound to its step by an `HttpOnly` cookie for that step only, it answers with `frame-ancestors 'none'`, and its one-time address and code never appear in a log (REQ-CH-08).
   - Delivered by T-SEC01-01.
2. **Security headers (AC-38).**
   - Set once for every route, through the Next.js headers configuration or middleware:
     - a Content-Security-Policy (`default-src 'self'`, scripts from the own origin only with inline script by nonce or hash, connect sources limited to the application and its declared Supabase and sign-in origins, `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`);
     - `X-Content-Type-Options: nosniff`;
     - `Referrer-Policy: strict-origin-when-cross-origin`;
     - `Strict-Transport-Security: max-age=31536000` (one year; no `preload`; DEC-072) on every deployed origin, never on `localhost`.
   - Error and redirect responses carry the same headers (AC-38 tests per route class).
   - The policy text lives in one module so that tests and the app read the same value.
   - Delivered by T-SEC01-02.
3. **Encrypted connections (AC-40).**
   - Every Postgres connection to a host other than localhost goes through one connection helper that requires TLS with certificate verification against the Supabase CA. This covers the application's direct connections, migrations, remote-mode tests, scripts and the export runner.
   - The helper refuses `sslmode` values that skip verification and fails rather than falling back to an unencrypted connection.
   - supabase-js traffic is HTTPS by construction.
   - PGlite and localhost are exempt.
   - Delivered by T-SEC01-03.
4. **Least privilege (AC-39).**
   - Migration 0025:
     - revokes EXECUTE on every trigger and internal function from PUBLIC, anon and authenticated, starting with `overrides_immutable()`;
     - revokes default privileges in schema `public` for the migration role from PUBLIC, anon **and** authenticated on functions, tables and sequences created later. 0012 did this for PUBLIC only; 0025 states it explicitly rather than inheriting it from the platform;
     - re-grants only what the declared privilege catalog (`app/tests/privilege-catalog.ts` at that time, `app/supabase/privilege-catalog.ts` since revision v0.28.1, DEC-477) names.
   - Delivered by T-SEC01-05.
5. **Catalog sweep and `asRole` (AC-39; REC-AUDIT-002 F-09).**
   - The privilege catalog (the allow-list) is declared once, in `app/supabase/privilege-catalog.ts` (revision v0.28.1, DEC-477; earlier `app/tests/privilege-catalog.ts`): code the sweep imports, changed only through a reviewed pull request, and the single authoritative location; the plan and tasks point to it. A change of it is a dangerous change (REQ-MERGE-01), because the release tool runs it, except a change that the check is sure gives no role a new or a wider right: a right taken away, an object with no grant, a rename that a migration of the same change makes, and a change of a comment, a reason or a date. The code outside the lists does not change in such a change. When the check cannot tell, the change is dangerous (revision v0.54, DEC-720, DEC-721). Each entry names grantee (PUBLIC, anon or authenticated), object and privilege, with the reason (REQ-SEC-03).
   - A sweep test reads `pg_proc`, `pg_class`, `information_schema` privileges and `pg_default_acl`, on PGlite in CI on every schema change and on the staging branch. It fails when PUBLIC, anon or authenticated holds any privilege, or default privilege, outside the catalog.
   - A seeded undeclared grant, including EXECUTE on a trigger function, must make the sweep fail.
   - Tests change role only through one `asRole(db, role, fn)` helper, and a source check fails if `set role` appears anywhere else.
   - Delivered by T-SEC01-04.
6. **The address of a file (revision v0.56; spec REQ-HND-06, AC-FILE-01).**
   - The address holds the kind, the id, the person, the way in, the id of the credential if one asked, and the end time, and an HMAC over all of them. The key is made from a server key that exists, with a label for this purpose only. So there is no new secret and no new table.
   - The GET reads no cookie. It checks the signature and the end time. Then it asks the reader function of that kind for the right of the person in the address. One database function says if the named credential still works.
   - The answer is a stream with `content-length`, `content-disposition: attachment`, a name of ASCII letters, digits, hyphens and a dot, `cache-control: private, no-store`, `referrer-policy: no-referrer`, and the headers of point 2.
   - The cost: nobody can end one address alone before its end time, as with a signed link of an attached file. A change of the server key ends all of them.
   - Refused: the session cookie on the GET. The Android web view gives the shell only an address, and the shell sends its own request. It would have to read the cookie of the session and send it itself.
   - Delivered by T-FILE01-01.
   - The complete archive has a signed link of the file store instead (revision v0.56), because our function has a time limit and a phone on a slow connection needs longer. The link is valid for 10 minutes in a session and 60 seconds for a credential. Nobody can end one link alone; the delete of the copy ends all of them. Each person with the server key, or with the administration of the database project, can read the bucket, as the bucket of the attached files. Delivered by T-FILE01-04.

**Alternatives considered.**
- *Keep per-migration revoke lists.* This already missed one function. Each new author has to remember the rule, and nothing detects a slip.
- *Rely on RLS alone.* RLS does not cover function EXECUTE, and a callable `security definer` function bypasses RLS by design.
- *Use the framework or platform defaults for cookies and headers.* That is exactly the state F-11 reported.
- *A CSP in report-only mode first.* This is cheaper to roll out, but it enforces nothing. The Playwright smoke (plan §3.1b) catches breakage before merge, so the policy is enforced from the start.
- *Encrypted but unverified TLS (`rejectUnauthorized: false`).* This protects against passive eavesdropping only, not against impersonation of the server.

**Consequences.**
- Privilege drift becomes a failing check rather than a probe someone must remember to write. Every new grant needs a catalog line with a reason, which the evidence reviewer sees in the pull request.
- Every migration from 0025 on runs the sweep on staging before it can be pushed to main under DEC-066.
- The remote-mode test setup in `app/tests/db.ts` currently grants `select` on all public tables to authenticated. That grant must either enter the catalog with its reason or move into `asRole`-scoped fixtures. T-SEC01-04 decides which.
- A strict CSP may block a library that injects inline styles or scripts. Each exception is named in the policy module.
- The CA bundle becomes a pinned repository input. It is renewed when Supabase rotates its CA.
- Cookies that script cannot read rule out any future browser-side Supabase session client unless a new decision is made.
- HSTS is verified only once something is deployed (AC-38 milestone).
- The vulnerability deadline (C-38, DEC-072) governs dependency alerts. It is outside this ADR.
