# CI test reports in custody (RW-SAFE-03)

Downloaded 2026-10-04 from the GitHub Actions artifacts `vitest-report-<commit>` of every push run on `impl/first-wave` that still existed (retention was 30 days before 2026-10-04, 90 days after). Each file is the artifact's only member, byte-exact; the digest is SHA-256 of that file. `head = name` confirms the run tested the commit the artifact is named after. Interim custody until ADR-008 (revision v0.4) decides the long-term evidence store.

| Commit | head = name | Run created (UTC) | Run id | Artifact id | SHA-256 | Tests | Passed | Failed | Success |
|---|---|---|---|---|---|---|---|---|---|
| `461f5ec3b872` | yes | 2026-10-01T17:11:06Z | 36897380611 | 11180211780 | `9412e0ebe219ce794ff78f7fb2b38af6ce44d05dae56f955f8b69b61475cbfae` | 83 | 83 | 0 | True |
| `c0ccce280c68` | yes | 2026-10-01T17:13:32Z | 36897672490 | 11179912448 | `fa75907bbcaa01dd0eb71fe06553eccf250218571abc9b56c7ec4c66143e0205` | 83 | 83 | 0 | True |
| `ee00d093865f` | yes | 2026-10-01T18:09:53Z | 36904570504 | 11183166602 | `5d99408c34d13640d9625bf6d626c1d60c076eee9a881108682d2996037fbc00` | 83 | 83 | 0 | True |
| `d7c4e97128a2` | yes | 2026-10-02T16:51:51Z | 37036714931 | 11240666634 | `044fb5abfdedcf66b469c31a8b180c77e916740fc09fbc087d3f055110c3299b` | 83 | 83 | 0 | True |
| `1dd3922b7db9` | yes | 2026-10-02T18:29:51Z | 37047697008 | 11244728749 | `010fd484abeac6ab821bff5c60f8d419f0700ba745009dd735917a791bccec46` | 94 | 94 | 0 | True |
| `c0ea8496ec1d` | yes | 2026-10-03T06:06:18Z | 37101886387 | 11266642110 | `864c6bef37080c22e48a37617f96072e147894744a2796591217d6699d5b8c16` | 102 | 102 | 0 | True |
| `c94c7bf376e2` | yes | 2026-10-03T06:17:30Z | 37102502539 | 11266103246 | `04a6a5428102d94c48de9f255bf0374ca5154a2790632c90ec842ad4f28e6482` | 102 | 102 | 0 | True |
| `ca13a559df46` | yes | 2026-10-03T14:32:40Z | 37129890103 | 11276835700 | `26f830509190f5964431d14d9bd03664d2a3a86cfd9a6b035c2055b1cf7f5ff2` | 110 | 110 | 0 | True |
| `fa900d21fc6b` | yes | 2026-10-03T15:00:44Z | 37131613573 | 11277371107 | `b53399f99cac6b345622c79a38fa96f24b7131090e6220daa08c811205a19c03` | 119 | 119 | 0 | True |
| `38415676eae6` | yes | 2026-10-03T15:15:51Z | 37132556953 | 11277412733 | `a2c240ab3bf101c4eb3e78602c0f518f2221d7b5ed98ab62c00a18ec383fb761` | 126 | 126 | 0 | True |
| `12c9a97812ed` | yes | 2026-10-03T15:32:21Z | 37133504090 | 11277990217 | `60c51109f26d9303bba0135f5395bca5cc731338554662f1103a17c05a36d356` | 135 | 135 | 0 | True |
| `31eb1303a07c` | yes | 2026-10-03T15:47:00Z | 37134362242 | 11278011220 | `a06a9770940e8749a01e17496047d12f81a2c7bd0cedd5fca39b7c876cd1b448` | 146 | 146 | 0 | True |
| `6a89b9c11c89` | yes | 2026-10-03T16:04:13Z | 37135392989 | 11277872691 | `180df3318fb76e635fd10b523220e31f343784e0b14cbbbdb7dae92702d10c6a` | 159 | 159 | 0 | True |
| `131b55fbc056` | yes | 2026-10-03T17:24:31Z | 37140272984 | 11279758233 | `2724404bccb0eaf89f76b6252f3033a8d0fdc2002a457eab75e3cd5c9ee39348` | 186 | 186 | 0 | True |
| `0c039713b743` | yes | 2026-10-03T18:25:38Z | 37144036276 | 11281956227 | `8cc0d735ac5e8240278051cfc5e72c1099238472b80fed742dbc31a63a7da948` | 209 | 209 | 0 | True |
| `ea250a7ac573` | yes | 2026-10-03T19:04:41Z | 37146468898 | 11282084771 | `9cf70f3eb47b17f8460f607e0a84b6ac4b20878b50955e746ca71fe00785a547` | 217 | 217 | 0 | True |
| `ba367ddbd14b` | yes | 2026-10-03T21:08:06Z | 37153935614 | 11284843367 | `8eed7dd668bcf35c5abb11db1d276e77cdc8223d2166c2b9b97192ef479ef40e` | 218 | 218 | 0 | True |
| `1ffca17627da` | yes | 2026-10-03T21:24:45Z | 37154888702 | 11285690901 | `1f38169a570794feb3367fbe376b194f3198412c594f98b20591888738dd6f54` | 218 | 218 | 0 | True |
| `8c5fd6d6eeab` | yes | 2026-10-04T04:23:37Z | 37176772838 | 11293632781 | `398814f9d024fd0b779bf6a4d385e5110635c53ce9cc5e208ae21925c9d8af4a` | 218 | 218 | 0 | True |
| `80abdca97814` | yes | 2026-10-04T04:24:44Z | 37176862942 | 11293687700 | `ded3d1a2f55d190ff524d8ea0e9e8467daa565c12c00531dd1397bc1efa3621e` | 218 | 218 | 0 | True |
| `3e1a3bbf5a8b` | yes | 2026-10-04T05:07:00Z | 37178853006 | 11294365808 | `a0ace3d48d586fdc193edcc343d4301a8bc7579ad2a7b56233ff70c11db7b7c2` | 218 | 218 | 0 | True |

## Staging-branch runs (remote mode, run on Stephen's machine)

| Run | Tested commit | File | SHA-256 | Tests | Passed | Failed | Recorded in |
|---|---|---|---|---|---|---|---|
| 2026-10-04 04:12 +07 baseline | `ba367ddb` | `../staging/ba367ddb/vitest.json` | `98e23f5537c558de3b9c8c0eae1d21acaafe48b8971a3c1bf9a5ad9db8e94131` | 218 | 218 | 0 | PRG-187 |
| 2026-10-02 00:4x +07 first branch check | not recorded (before commit binding) | `../staging/PRG-051/vitest-staging.json` | `ca2e0265bb4c11f3fbc897244bae26deacb1f426aa0629855e00f2447e3eaaa7` | 83 | 83 | 0 | PRG-051 |

Other staging runs (PRG-085 … PRG-162) were recorded by counts only; their reports were overwritten on Stephen's machine and are not recoverable — a limit of the evidence before RW-ENF-04, stated here rather than reconstructed (C-17).

## Adding a report (from 2026-10-04, T-EVID01-02)

The custody decision is ADR-007 §8 (revision v0.4). Rows are added only by `sdd/tools/archive_evidence.py`, which copies the report byte-exact to `<ci|staging>/<full commit id>/vitest.json` and appends its row to the table above it belongs to: `fetch --commit <sha>` downloads the CI artifact `vitest-report-<sha>` (read-only, GitHub CLI) before it expires; `archive --kind staging --commit <sha> --report <file> --run "<when, what>" --progress PRG-nnn` stores a staging run. `verify` re-checks every digest; the records check (`status.py --check`) fails on a mismatch, on a stored file without a row, and on a progress row citing a `report-sha256:` that is not stored here. Stored files are never edited; a correction is a new file and a new row.
