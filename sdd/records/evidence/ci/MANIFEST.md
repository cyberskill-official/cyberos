# CI test reports in custody (RW-SAFE-03)

Downloaded 2026-10-04 from the GitHub Actions artifacts `vitest-report-<commit>` of every push run on `impl/first-wave` that still existed (retention was 30 days before 2026-10-04, 90 days after). Each file is the artifact's only member, byte-exact; the digest is SHA-256 of that file. `head = name` confirms the run tested the commit the artifact is named after. Interim custody until ADR-008 (revision v0.4) decides the long-term evidence store. Rows added after that download were added by `sdd/tools/archive_evidence.py`, each when a progress row cites it: the seven of 2026-10-07 (aef36aa3 … 7fb5c78f) were fetched selectively for evidence-scope and are pull-request merge commits standing for the task commits they contain, a mapping recorded in PRG-525. The column "Run created (UTC)" holds the artifact's creation time as the tool reads it, not the run's (aef36aa3: 06:57:00Z, run created 06:53:59Z; agent review on PR #265).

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
| `a1a3d50cefcb8f2486fe353ed9cf1d3b908adbe1` | yes | 2026-10-04T17:07:20Z | 37219177638 | 11309981219 | `0de9d6823565ae210be927a5c7aece94410fd60e8767b188d950a76e14d49958` | 218 | 218 | 0 | True |
| `09b3d25969465827ea432c3d7d31948fdb1f8ce5` | yes | 2026-10-04T17:10:40Z | 37219372015 | 11309382804 | `969f07d7c0736f7303a5b04839de1dfdc9690bda7955fc13aa85463f1b542731` | 233 | 233 | 0 | True |
| `55a9e30c7742063c29f8b67bed4a7de3626f9c8b` | yes | 2026-10-04T17:14:57Z | 37219633027 | 11309287275 | `eb8d28a9e7cb073865b3b29aca15ea4d3a6b06d7dbf37980c7c38997a0503eef` | 248 | 248 | 0 | True |
| `533c4e82e5ff0c1ace97dade3d6a23dd72e3451c` | yes | 2026-10-04T17:28:07Z | 37220424749 | 11309783838 | `c8beaafeb1b3b3eb29100fed87f14c3ed23ce1ed5f57f1a4e8319efa530feb66` | 259 | 259 | 0 | True |
| `365777555c5d588da3d3b1a4cc225685a3d38506` | yes | 2026-10-04T17:30:21Z | 37220567915 | 11309308323 | `32344e8aeac52ffe563e3897e8d8841a11570ceef5f47425efee5f45f0baa62b` | 282 | 279 | 0 | True |
| `69d46d282cd92d6f02b453f490d4953e35c71621` | yes | 2026-10-04T17:31:36Z | 37220635385 | 11309189059 | `a96991fa83155e24b79cb780c9319ff6b58740d3e59a87b10b08023c66308861` | 286 | 283 | 0 | True |
| `74bc7b76fb1c622854c23f078d3d1eab4cc108bd` | yes | 2026-10-04T17:33:36Z | 37220774767 | 11310153632 | `bad84b4d9367fbe5ae697a195073f82066a5608436ec5710f54fce12c837cd53` | 296 | 293 | 0 | True |
| `d184b0952a5d3a868d5c103490feb8fdbdd5dc1e` | yes | 2026-10-04T17:36:24Z | 37220953340 | 11309688348 | `d07e6735c10f528cd12246aba8e76f0cbf86aeb27893b3d36ef21693fb48c0ab` | 303 | 300 | 0 | True |
| `7958ea3876eff6a4b2a81faa0cd691985ad98619` | yes | 2026-10-04T17:36:17Z | 37220966240 | 11310352875 | `c2a60bda8957f84d0b17b05251ea18fe6365d98ac2c8858668db6d94e6f3bac3` | 303 | 300 | 0 | True |
| `b2dcffc1b5f2fc4dcfa625f5aeb347091b9adf82` | yes | 2026-10-04T17:47:47Z | 37221671956 | 11310790833 | `60924a41630ffc737c90033f0262af33feb6921329b08bd87b283024dbdda7f1` | 303 | 300 | 0 | True |
| `adf2b2a4d174b8404ee9ba808e3dfba8c8f379cc` | yes | 2026-10-04T17:48:34Z | 37221766741 | 11311140001 | `5d9447a54a06c1a17c0d182fb868188574cb0dc1daf0be637a10c4e67dd57564` | 303 | 300 | 0 | True |
| `09612172495e8652c6298cab71712e067c756078` | yes | 2026-10-04T17:48:10Z | 37221778082 | 11309539439 | `8520316c406676193557e5bbbfea88513c639f6878b75e7406d9e333d9c69b57` | 303 | 300 | 0 | True |
| `c2cc8e9e3cb4268ab15a91750f837836e516011d` | yes | 2026-10-04T17:50:55Z | 37221866292 | 11310641479 | `7bde9467f04df376a6d6402d20b3e7579c16214c03c95472e17e93c1e14d0aca` | 303 | 300 | 0 | True |
| `d3ee8180978b4cc01305bcccc2767193647655ba` | yes | 2026-10-04T17:53:14Z | 37222006837 | 11310571758 | `f952e5e0e80a17ae3fd472cdaca6d65bf5c7e2b3fdad2afd4a099f6f80e4d8d3` | 303 | 300 | 0 | True |
| `aef36aa38be5c77a7995916ef2b655d3b9f7eed0` | yes | 2026-10-05T06:57:00Z | 37274766287 | 11329877384 | `f5c618b21f7dfbe536937f48ebebd96fa6832dda86def6783dc31bbbcccba457` | 366 | 363 | 0 | True |
| `7b669c9b9da60d179b182acadc15d1ea546aa35c` | yes | 2026-10-05T07:34:56Z | 37278218022 | 11330962819 | `980fb3b17421235fb81ceb05c97c3c078930942df1aab1267342efb19b232d9f` | 408 | 405 | 0 | True |
| `f602b0a844974f67340ee81746697a170e411580` | yes | 2026-10-05T07:57:48Z | 37280360575 | 11332311497 | `215d47eac263e1e38d0a59739edccb68ed74b04b43c0eabd20603c9a3789465a` | 430 | 427 | 0 | True |
| `0bd736383022030361f0dceff8b73865c59bd6c1` | yes | 2026-10-05T09:07:53Z | 37287629874 | 11335047164 | `8df6e2fe79ae06526288df06db1aa1c79db8df5864e162d0f6d1b2b8f9dfc2dc` | 435 | 432 | 0 | True |
| `5cbac477206939e95446443231e77961d5435a42` | yes | 2026-10-05T09:31:55Z | 37290400906 | 11336540702 | `56ef4e508ab1c0448230f688bd6650ff6957a5bdaef26cd7603276557dfe81d1` | 437 | 434 | 0 | True |
| `66c653637ba29809c64690446c8b15145cf3f18c` | yes | 2026-10-05T10:22:01Z | 37295794995 | 11338642560 | `c6833f24195e74526291dab3dcd993f6858f3aca1bb1cc658179dd7768bd34ef` | 438 | 435 | 0 | True |
| `7fb5c78f29b082ca5f347b101016ec101da55a6c` | yes | 2026-10-05T10:44:53Z | 37298190934 | 11339179118 | `228c0cd42ef274cfb445a62454e8a007acfc5c149b912af36feb0b37b93a3ae5` | 445 | 442 | 0 | True |
| `b963c92449d08ef5525b9891bae1bc7a89ecd752` | yes | 2026-10-13T10:13:30Z | 38381393848 | 11804070575 | `0ab39884d1b888e2d0e34b5642ea1e74a20d14a4b7e3edaf0220a2301f4975c3` | 698 | 695 | 0 | True |
| `7a665c91cc9596f1f38e59ffcaddb330816e6f00` | yes | 2026-10-13T16:26:00Z | 38429702832 | 11830388681 | `0228c432151b6f488ead0fef3e061fac150330c630643372ada673fa6a067534` | 698 | 695 | 0 | True |
| `f0c724a7065a905fdf8ca859e251ec19ca6e0092` | no | 2026-10-22T15:18:22Z | 39803571923 | 12436084871 | `f8ddce61aca896c6f3a4d8a36a9a458e7cadf6eaa24b9d17944c8149b01dbdad` | 839 | 830 | 0 | True |
| `1ea09a5406cbb51ef375bd74d3f658f9b44001c7` | yes | 2026-10-22T17:24:28Z | 39821682349 | 12445655442 | `f1f255368528d8e435de77247de996fed5bb299da7d1cd93c0de157bf979a708` | 929 | 920 | 0 | True |
| `90f0a1b6679e5b3b0429f322592f396980e32003` | yes | 2026-10-27T16:05:12Z | 40536478541 | 12748923448 | `fe2e89177e3dc8dd2de369e80f70d3f29c6ea52b1c10f3b91a4279d23dc4df47` | 1026 | 1017 | 0 | True |
| `59bc9228acd6b86616d75670e50248ed7cb490e6` | yes | 2026-10-27T16:59:52Z | 40545277549 | 12751778719 | `888f76f59b7a03e0c8150dbaf1a461b03602b405d6dc64854fb9f3a20a36ba01` | 1052 | 1042 | 0 | True |
| `f6797ae1b382b1d9156e296e8a19679660cc8a54` | yes | 2026-10-27T18:45:29Z | 40562115836 | 12761867534 | `d2b6401b0929e0fd5247ce163c5c51b9127fd1fb87e9896d265260d21d01cf9c` | 1053 | 1043 | 0 | True |
| `4f33af21f5dc353e94ed907b42f48a2edda5cade` | yes | 2026-10-28T18:50:04Z | 40747842690 | 12842442989 | `7cee4f02e7f02e249fba4c8af83c71d8608aacd6dd49af50da4513130e1deb16` | 1166 | 1156 | 0 | True |
| `ff761fc12323c68ed6f6788d63afd82fc34d4341` | yes | 2026-10-28T19:48:08Z | 40756689400 | 12846861029 | `91dbd1056d4eae7cdc2c6fd01121dc6cca6f642f7763238bb6f255b84442cdad` | 1217 | 1207 | 0 | True |
| `81c8f49f7cf4524d53f4133b733c1ee88a71e937` | yes | 2026-10-28T21:07:59Z | 40768631207 | 12850903727 | `cdd7736a239a0f2af4d0897ab71300f26db9c99d31596bac9f895e4ed6945d38` | 1248 | 1238 | 0 | True |
| `cb6720153da6439b40a96e695a934224122f0f4e` | yes | 2026-10-30T17:17:52Z | 41096691589 | 12995919369 | `a3d2061e616601e0dbe741c1a5345542bf54457c77f0abf7f3a1128de6b52049` | 1264 | 1254 | 0 | True |
| `b3c2e3bffc1194eeff0a03ae6ffb7d6f1c8b9d20` | yes | 2026-10-30T18:30:54Z | 41106715585 | 13002161725 | `bfc2767db7d4322facd3b6a835810e5578e89b732643dba622e2c2a6c32dbbe9` | 1276 | 1266 | 0 | True |
| `efee5bf4a830be61c681521bf3f28e54d74c86e4` | yes | 2026-10-19T02:23:08Z | 39189228559 | 12159417318 | `0d423660b8bf55fae336b81ebf5e44e0b780793c1e6df68195ae32bbed019bee` | 797 | 788 | 0 | True |
| `83a51d6247f4f4d61c3724c9135e0117c6703f65` | yes | 2026-10-22T16:47:36Z | 39816222103 | 12442422699 | `9a33a600f6d10b46737effbf2916e9af81dcaf4ad2bf954c8bac99358b3211f2` | 899 | 890 | 0 | True |
| `281203c071f2fa3838337e454db149ca014df586` | yes | 2026-10-22T18:46:21Z | 39833737163 | 12450156945 | `ef031cef84627bfc4bed1564ce63a2a16cbc5eefc6c7dfbc03355029deee019f` | 975 | 966 | 0 | True |
| `ba96f149b19ab12cf8dd78527805b23b743f1c48` | yes | 2026-10-27T15:38:32Z | 40532293782 | 12746613442 | `e363f7ad74452e2b51f5723062a7734a555896612358ce05c3e436a8c0dc0b81` | 996 | 987 | 0 | True |
| `4a4d95a0217feea13863c55367757e16bbcb5cf9` | yes | 2026-11-01T18:15:58Z | 41335284577 | 13094424936 | `a0b3bad6965a34058b40f5933c6a4c8d8bdf2d6cf3ba1cba59f15c42c75a6ee9` | 1306 | 1296 | 0 | True |
| `3fcaf8b35d532e0cbcd0e0fb392871c03c69fbed` | yes | 2026-11-01T21:55:27Z | 41353954727 | 13102262516 | `ef2068a8e02e05e9b2bb41210bb415fe59573e7f93dee6f8b6fac188f06ac76f` | 1306 | 1296 | 0 | True |

## Staging-branch runs (remote mode, run on Stephen's machine)

| Run | Tested commit | File | SHA-256 | Tests | Passed | Failed | Recorded in |
|---|---|---|---|---|---|---|---|
| 2026-10-04 04:12 +07 baseline | `ba367ddb` | `../staging/ba367ddb/vitest.json` | `98e23f5537c558de3b9c8c0eae1d21acaafe48b8971a3c1bf9a5ad9db8e94131` | 218 | 218 | 0 | PRG-187 |
| 2026-10-02 00:4x +07 first branch check | not recorded (before commit binding) | `../staging/PRG-051/vitest-staging.json` | `ca2e0265bb4c11f3fbc897244bae26deacb1f426aa0629855e00f2447e3eaaa7` | 83 | 83 | 0 | PRG-051 |
| 2026-10-05 02:17 +07 p3-staging (0025–0027 applied, SSL enforced, --no-file-parallelism) | `9f2b8f971b2d92aa75ed671857894af9cddece9d` | `../staging/9f2b8f971b2d92aa75ed671857894af9cddece9d/vitest.json` | `cad9267c9a139299e00a2990688234822303280190b79634612f971ed23cc057` | 303 | 302 | 0 | PRG-291 |
| 2026-10-13 19:59:19-20:07:51 +07, remote suite against staging aizqfuyuyghzzwgyiffm after migrations 0036-0074, 696 passed 1 failed 1 skipped | `b963c92449d08ef5525b9891bae1bc7a89ecd752` | `../staging/b963c92449d08ef5525b9891bae1bc7a89ecd752/vitest.json` | `9614e602d8956d60f9e90fd89cca8efe867c9b9e895460299cb6c5cbdf972c90` | 698 | 696 | 1 | PRG-795 |
| 2026-10-13 21:35:25-21:43:10 +07, npm test remote mode on aizqfuyuyghzzwgyiffm under the PRG-794 guard (bucket test fix) | `a5ecfc84aa3511faad382505bbf9fa9e95a697bd` | `../staging/a5ecfc84aa3511faad382505bbf9fa9e95a697bd/vitest.json` | `1271493184b028e92ecb51b8fa9382473f7058057892f1dbaede6d3dfe2c54bc` | 698 | 697 | 0 | PRG-802 |
| 2026-10-13 21:45:01-21:53:17 +07, npm test remote mode on aizqfuyuyghzzwgyiffm under the PRG-794 guard (review follow-ups) | `8926eeec0590cbab9a1c7e66e1f6e43890dc26b6` | `../staging/8926eeec0590cbab9a1c7e66e1f6e43890dc26b6/vitest.json` | `b287f8891788991996b5a4f38cc2a964bcd49d76435d949c21ddb15502f712b9` | 698 | 697 | 0 | PRG-803 |
| 2026-10-13 22:09:56-22:18:20 +07, npm test remote mode on aizqfuyuyghzzwgyiffm under the PRG-794 guard (lint fix, head of the branch) | `a9b2e22dd1545ea4d936ead26ee5d43e8644a016` | `../staging/a9b2e22dd1545ea4d936ead26ee5d43e8644a016/vitest.json` | `01ba34ce358c3b55a7d3572e082d1cb5aa0ed03277aa4296d0be7fe04d092f9c` | 698 | 697 | 0 | PRG-804 |
| 2026-10-14 00:25:40-00:33:41 +07, npm test remote mode on aizqfuyuyghzzwgyiffm at 0075 under the PRG-794 guard (2 failed: event-trigger function selected) | `1d93b088471cde3dc60fbbe805657031198d379b` | `../staging/1d93b088471cde3dc60fbbe805657031198d379b/vitest.json` | `4d345c315aa3392cee84870c80d30bfc90b19fca7551ea7d82340681978cb5f9` | 714 | 711 | 2 | PRG-811 |
| 2026-10-14 00:58:10-01:06:25 +07, npm test remote mode on aizqfuyuyghzzwgyiffm at 0076 under the PRG-794 guard (the branch's code head) | `466d4f8e7e941299568db565569789b63621b7ca` | `../staging/466d4f8e7e941299568db565569789b63621b7ca/vitest.json` | `436aa661dbe8a283538078715ff1321ac218111f831cb021c3889ab3d3de218a` | 718 | 717 | 0 | PRG-813 |
| 2026-10-14 02:06:16-02:14:27 +07, npm test remote mode on aizqfuyuyghzzwgyiffm at 0078 under the PRG-794 guard (security fixes 0077, 0078) | `3e430f56e32922923dcdbe31f4b857556df946c2` | `../staging/3e430f56e32922923dcdbe31f4b857556df946c2/vitest.json` | `30303626b171c76a6de7e8f70dd66061a606a56019e2033d778fba5d12100288` | 721 | 720 | 0 | PRG-823 |
| npm test in remote mode against staging at 0080, 2026-10-15 01:04:03-01:13:58 +07, exit 0 | `4f85849085593a0d7de686a8f066480909a96e27` | `../staging/4f85849085593a0d7de686a8f066480909a96e27/vitest.json` | `5fceef7c3c225b76c2cc2ffdb624240ec124fd92f2de28418b257260949dcecf` | 730 | 729 | 0 | PRG-859 |
| npm test in remote mode against staging at 0082, 2026-10-15 13:43:35-13:51:13 +07, exit 0 | `43c60c1845a28a016dede60231a4cee5ab63489d` | `../staging/43c60c1845a28a016dede60231a4cee5ab63489d/vitest.json` | `f514a52bc26ef6140a461278cab33eb6614f78f237f805a70b70bca184762e87` | 747 | 746 | 0 | PRG-893 |
| npm test in remote mode against staging at 0085, 2026-10-19 09:40:46-09:48:48 +07, exit 0 | `efee5bf4a830be61c681521bf3f28e54d74c86e4` | `../staging/efee5bf4a830be61c681521bf3f28e54d74c86e4/vitest.json` | `1e8eae0d34e5d1c97cff6d4cb079deecdcbb7c15716cec601131d2a975550342` | 797 | 796 | 0 | PRG-1075 |
| npm test in remote mode against staging at 0087, 2026-10-22 00:24-00:51 +07; 4 failed by the 60 s limit, passed alone at 240 s (OPS-STAGING-0086-0087-20261022) | `c14ccc6cd88232759fc043868ab9dc62e5a5101f` | `../staging/c14ccc6cd88232759fc043868ab9dc62e5a5101f/vitest.json` | `2b4b800cd4776ece7659b0e681158c2ec06db7df36ef753271e2167aa11fcc67` | 819 | 814 | 4 | PRG-1181 |
| npm test in remote mode against staging at 0097, 2026-11-02; 145 files passed, 2 local-only skipped (OPS-STAGING-0089-0097-20261102) | `a44243ce2ceb9ed168816ff2b9fe2c63497f267a` | `../staging/a44243ce2ceb9ed168816ff2b9fe2c63497f267a/vitest.json` | `2bc294d542d401bb013ccb7d32019b45165a81681f6c2119fa8d769d70aa8915` | 1306 | 1272 | 0 | PRG-1499 |
| 2026-11-02 13:27-13:48 +07, remote suite on staging (guard-suite.py) | `3a378eed33cba129c045042458820b954b64a42e` | `../staging/3a378eed33cba129c045042458820b954b64a42e/vitest.json` | `a7de1d7d942c3cb931073433b3061dbb93d67deedb9bbd837cc13c072973f4be` | 1306 | 1272 | 0 | PRG-1515 |

Other staging runs (PRG-085 … PRG-162) were recorded by counts only; their reports were overwritten on Stephen's machine and are not recoverable — a limit of the evidence before RW-ENF-04, stated here rather than reconstructed (C-17).

## Adding a report (from 2026-10-04, T-EVID01-02)

The custody decision is ADR-007 §8 (revision v0.4). Rows are added only by `sdd/tools/archive_evidence.py`, which copies the report byte-exact to `<ci|staging>/<full commit id>/vitest.json` and appends its row to the table above it belongs to: `fetch --commit <sha>` downloads the CI artifact `vitest-report-<sha>` (read-only, GitHub CLI) before it expires; `archive --kind staging --commit <sha> --report <file> --run "<when, what>" --progress PRG-nnn` stores a staging run. `verify` re-checks every digest; the records check (`status.py --check`) fails on a mismatch, on a stored file without a row, and on a progress row citing a `report-sha256:` that is not stored here. Stored files are never edited; a correction is a new file and a new row.
