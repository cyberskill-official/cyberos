# Gate 2 for SDD-VER-01 — delivery manifest, impl/first-wave at 58129c9a (DEC-317, DEC-326)

Written once by the analyst session of 2026-11-28 (Claude), from the records only, in the format of gate2-record-and-review.md §1, with gate2-ux01-delivery.md (accepted in DEC-298) as the worked example. It is never edited: a changed delivery is a new manifest. This is the first Gate 2 offered in one-person mode (C-32, DEC-283): no evidence review by a second person exists or is claimed; an independent agent review of this exact delivery is recorded before the verdict (C-37; DEC-327).

<!-- BEGIN DELIVERY MANIFEST -->
package:            SDD-VER-01 — T-VER01-01 to T-VER01-05 (tasks v0.21 §30, release names YEAR.MONTH.BUILD; baseline v0.5 D-044)
approved revision:  DEC-317 fdb14a1819f8d39ac64aacd0e3ec39e0e72b6630 (revision v0.23: spec v0.15 §22, plan v0.20 §20, tasks v0.20 §30) — the authorizing Gate 1 of every task below; DEC-326 31bee1e35b46a5e9aa2281db6d7ab697b0ca8d06 (revision v0.24: spec v0.16, plan v0.21, tasks v0.21) — the governing Gate 1, which restates REQ-VER-04, plan §20 and T-VER01-01 to the build (published, a shell's release) and to DEC-325 (a refused release tag)
delivered commit:   58129c9a5e931f03f97f106e46171734b6261d71 (impl/first-wave, merge of PR #597; app tree 44d598b656640d7b40a356c1fca52e961f610930) — every commit below is an ancestor of it
tasks:              T-VER01-01 · commits 4dd0877be4440e81fea53b45633008c9c6d66660, da672b0672a4656e3407275fa87dad2b9ef21434, 0820ba8988e13eaebb49f06364ed3dd95d3a7697, 943826aae9fdb05e4b263e3958b5452cb43f4953 (review fix) · completion row PRG-2354 · binding row PRG-2359, PRG-2361
tasks:              T-VER01-02 · commits 5b6f094c223a1a3f1f5059474e415080bfd2481d, 257036afc89cd558c33c3f907662212771e2316e · completion row PRG-2356 · binding row PRG-2359
tasks:              T-VER01-03 · commits 977340368099e10ecc88da44d8ee27cd92720a78, 170fe4b54efcf582ebb00e4cebadae26837a06e1 · completion row PRG-2355 · binding row PRG-2359
tasks:              T-VER01-04 · commits 1683d62f68a0e2ed3f55b6742244e5bb5aaafd5b, 8bbc1f7867592d8a253dfa7db3db109f5e6b05e5 · completion row PRG-2357 · binding row PRG-2359
tasks:              T-VER01-05 · commits cf2450c18f6031ef5cf41d3f2b56eb5df2eb2fa2, 39318f9468e0957418493640032aff1ccbc683bf · completion row PRG-2358 · binding row PRG-2359
follow-up commits:  PR #584 merge 916ad1be119aac3d1f92c30c6ea5f8d85ad7ee73 (head e8e3c192a07e3e2b3e39b3ca8f619a6e6ed54b10; it changes .github/workflows/sdd-release.yml and kit-release.yml, approved by code owner cyberskill-demo on that head, PRG-2369); PR #597 merge 58129c9a5e931f03f97f106e46171734b6261d71 (revision v0.24, text only)
CI reports:         58129c9a5e931f03f97f106e46171734b6261d71 (push run 46155988166, sdd gate success) · report-sha256:11f1cdc90a3f903337118e1f8d9c1f145343656a834533d642f1639c06372b2b · 2325/2297/0, 28 skipped · PRG-2424 (the application's suite, with tests/installer/preflight and tests/guide_operator of T-VER01-04 and -05)
tool tests:         sdd/tools test_release_names, test_release_notes, test_sdd_release, test_kit_release: 90/90 on Python 3.14 and 3.10 at cf2450c1 (PRG-2359); they write no report file, so none is stored; the sdd gate check ran on the delivered commit and succeeded (run 46155988166)
staging reports:    not applicable — the package changes no migration, database function, API route or domain module
migrations:         none
generated scope:    not applicable · changed units sdd/tools/{release_names.py,release_notes.py,sdd_release.py,kit_release.py} and their tests, .github/workflows/{sdd-release.yml,kit-release.yml}, app/apple/scripts/{check_build.sh,set_version.sh,release_notes.sh}, app/tests/installer/preflight.test.ts, app/tests/guide_operator.test.ts, docs/guide/{operator.md,kit-maintainers.md}, docs/legal · none is generated scope in the coverage inventory
agent review:       separate sdd-reviewer agent, three rounds on the branch (PRG-2361, PRG-2362): round 1 high 0, medium 5; no medium open in code at the merged head; posted on PR #584 under DEC-319 (issue comment 7228650631)
decided exceptions: DEC-320 (PR #584 merged with M-1, M-2 and M-4 open as text gaps); settled by revision v0.24 (PRG-2409, PRG-2411) and DEC-325
shell part:         T-VER01-04's shell part is checked by check_build.sh's self-test only (PRG-2357); no Xcode archive and no TestFlight upload has used set_version.sh or release_notes.sh; the phase close lets it be decided with SDD-APPS-01's evidence (tasks §30)
not verified:       the release workflows' steps on a real tag push; a release named in the new form (the first is the frozen 1.0.0 candidate, DEC-307); the owner's bypass-delete of a refused tag (DEC-325)
open findings:      none medium or higher; lows open to the 2026-12 monthly review: ver01-review-lows (PRG-2361)
outside this verdict: every other package's code in the delivered commit; open item e2e-base-failures (PRG-2396) concerns screens this package does not change
GOD overrides:      none recorded before the verdict; the verdict itself carries the one-person-mode override of C-32 (C-11 and the evidence reviewer's parts of C-12, C-35, C-36 and C-40)
<!-- END DELIVERY MANIFEST -->
