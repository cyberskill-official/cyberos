# Gate 2 for SDD-UX-01 — delivery manifest, impl/first-wave at 560d987c (DEC-291)

Written once by the analyst session of 2026-11-27 (Claude), from the records only, in the format of gate2-record-and-review.md §1, with gate2-dist01-delivery-2.md (accepted in DEC-277) as the worked example. It is never edited: a changed delivery is a new manifest.

<!-- BEGIN DELIVERY MANIFEST -->
package:            SDD-UX-01 — T-UX01-01 to T-UX01-09 (tasks v0.17 §26, the UX round: structure, flow and wording with nothing removed, DEC-281 (2))
approved revision:  DEC-291 2c7592f557cc8386d7427feda009ae37d6355184 (revision v0.20: spec v0.12, plan v0.17 §16, tasks v0.17 §26) — the authorizing and governing Gate 1 of every task below; no Gate 1 is recorded after it
delivered commit:   560d987c64cb6f2e1382f1f944129bc045dbbb7b (impl/first-wave, merge of PR #573; app tree 784b51215bd9496b58ff5f0022ccba67520749c2) — every commit below is an ancestor of it
tasks:              T-UX01-01 · commit 4ef77b8acd526f8ee3d258dc7d0fdb1677f57cf9 · completion row PRG-2150 · binding row PRG-2151, PRG-2203, PRG-2214
tasks:              T-UX01-02 · commit 133e3772821f14712eea2cbd9bb91b495b6a1149 · completion row PRG-2153 · binding row PRG-2154, PRG-2204, PRG-2214
tasks:              T-UX01-03 · commit ccafe528a679695873ce7a99588e59127c308cc6 · completion row PRG-2156 · binding row PRG-2157, PRG-2205, PRG-2214
tasks:              T-UX01-04 · commit b6dec4673a318c118209194124871a04837c3db1 · completion row PRG-2159 · binding row PRG-2160, PRG-2206, PRG-2214
tasks:              T-UX01-05 · commit fd35c38633e6f13f3d9c15c4b3e1c14750224743 · completion row PRG-2162 · binding row PRG-2163, PRG-2207, PRG-2214, PRG-2220, PRG-2223
tasks:              T-UX01-06 · commit 2047fee2ae14b86865442282bae5a76f737ea5e7 · completion row PRG-2165 · binding row PRG-2166, PRG-2208, PRG-2214
tasks:              T-UX01-07 · commit 2047fee2ae14b86865442282bae5a76f737ea5e7 · completion row PRG-2168 · binding row PRG-2169, PRG-2209, PRG-2214
tasks:              T-UX01-08 · commit 2047fee2ae14b86865442282bae5a76f737ea5e7 · completion row PRG-2171 · binding row PRG-2172, PRG-2210, PRG-2214
tasks:              T-UX01-09 · commit 2047fee2ae14b86865442282bae5a76f737ea5e7 · completion row PRG-2174 · binding row PRG-2175, PRG-2211, PRG-2214
follow-up commits:  PR #566 merge 0eeeb73e (the round), PR #568 merge f55ecbe4 (read-back and lows), PR #572 merge b1712ddb5b63736da98bc8cab2a460c110b3cea1 (evidence review F-UX-01 to -07, fixes on da064ffb524563e3d232fd492a9fc498809c062f; PRG-2201 to PRG-2211), PR #573 merge 560d987c (F-UX-08, fix on 93e87b2f37c908456152eb56e565e687b010a00d; PRG-2218 to PRG-2220)
e2e evidence:       93e87b2f37c908456152eb56e565e687b010a00d · SHA256SUMS sha256:3d7f2a07b13a8cb3cd3a6e6fe5d0974406ae850d13b21516a7995861e806fdb5 · Playwright 37/37, 92 accessibility scans, 0 problems (PRG-2220); da064ffb524563e3d232fd492a9fc498809c062f · SHA256SUMS sha256:cff89257b62247234cfecc0bf8f62b78ea81fb1e24e48f157ea7abbc79e48be4 (PRG-2203 to PRG-2211)
CI reports:         b1712ddb5b63736da98bc8cab2a460c110b3cea1 (push run 44745673644, T-UX01-01 to -09) · report-sha256:849208cf943081032d345f3052407922699cc6e13da9ea894bb6d399bbfadcc2 · 1764/1750/0 · PRG-2214
CI reports:         560d987c64cb6f2e1382f1f944129bc045dbbb7b (push run 45827860009, T-UX01-05) · report-sha256:74ef83b2299c512445504fb7404aef31e87302ed7042b46fa7ad3f325d9d3617 · 1767/1753/0 · PRG-2223
staging reports:    ef38bfb1b2561462cf45a2f53ef9dd0ac7463ced · report-sha256:1e894df04fac8bb4079493dbb2cd1f8239a2f819a8076e70736c0a0f918c4b54 · 1761/1746/0, 15 skipped · PRG-2197 (no database, API or domain change between ef38bfb1 and 560d987c)
migrations:         0112_home_queue_values.sql sha256:60f5b9e7f78111e131960801cde8e994b938054fd824d4e5fd060fface3c6dc6 (replaces the read-only resume_view only) · staging PRG-2196 · pilot PRG-2225 · main not pushed
generated scope:    not applicable · changed units app/src/app, app/src/ui, app/src/domain/export.ts (DEC-295), app/supabase/migrations, app/tests, app/e2e, docs/guide, docs/visual · none is generated scope in the coverage inventory
evidence review:    Demo, approve on 560d987c — review 6075430200 on PR #573, 0 blocking (after request changes in review 5992523675 on PR #568 and review 5997910619 on PR #572; F-UX-01 to F-UX-08 resolved)
walk-through:       Stephen walked the main journey on cyberos-preview.vercel.app (pilot at 0112) on 2026-11-26/27, with Demo's own-contribution reviews and assessments: draft, package, revision, Gate 1, delivery, Gate 2 on test records named "UX walk"; one primary at every step (PRG-2227)
decided exceptions: DEC-295 (the export constant follows the newest migration), DEC-296 (three pinned words stay until the 2026-12 review)
open findings:      none medium or higher; lows and non-blocking items open to the 2026-12 monthly review: ux01-01-review-lows to ux01-09-review-lows, pr566-review-lows, ux-fixes-review-lows, ux01-evidence-nb, ux01-evidence-nb2, ux-pinned-wording-review, ux01-walk-lows; spec debts spec-debt-DEC-293, spec-debt-DEC-295 to the next revision
outside this verdict: every other package's code in the delivered commit
GOD overrides:      none
<!-- END DELIVERY MANIFEST -->
