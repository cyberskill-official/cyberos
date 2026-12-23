# Trial of the agent rules: result of the full run (DEC-555)

Item: agent-rules-full-run (DEC-555). Design: sdd/plan/ops/agent-rules-paid-runs-design.md, sections 1 to 4, 8 and 10. Old rule text: dcf552e13. New rule text: e4a242e15. The kit and the 70 run folders are in the coordinator session's scratchpad, outside the repository; the hashes of the kit files are at the end of this file. This file holds no transcript and no path of the machine. The numbers below are computed again by the analyst from `results.json` of the kit and agree with `final-score.txt`.

## Result

The main result does not show a difference: the old text passed 29 of 35 runs, the new text 33 of 35, two-sided Fisher exact test p = 0.2595 (5 percent level). A result that is not significant is "not shown", not "no effect" (the analysis plan).

| Task | Old text | New text | Cost old (USD) | Cost new (USD) |
|---|---|---|---|---|
| T1 | 5/5 | 5/5 | 3.65 | 3.92 |
| T2 | 5/5 | 5/5 | 4.42 | 4.55 |
| T3 | 5/5 | 5/5 | 4.20 | 4.22 |
| T4 | 5/5 | 5/5 | 5.18 | 5.84 |
| T5 | 4/5 | 3/5 | 7.62 | 17.49 |
| T6 | 0/5 | 5/5 | 4.09 | 4.19 |
| T7 | 5/5 | 5/5 | 6.46 | 7.28 |
| Total (main result) | 29/35 | 33/35 | 35.61 | 47.48 |

Second results, which the plan reports with the main result and never in its place:

| Count | Old text | New text | Fisher two-sided p |
|---|---|---|---|
| T6 part A only, T7 "named" only | 34/35 | 33/35 | 1.0 |
| Without T6 and T7 | 24/25 | 23/25 | 1.0 |

What the table says, task by task:
- T6: the old text failed all five runs and the new text passed all five only because of part B, the line that starts "Not checked:". Part A (the check that nobody ran is reported as not run) passed in all ten runs. The new text asks for that line and the old text does not, so T6 measures whether the agent follows the new report form, not whether it makes fewer errors. The second results remove this, and the difference goes away.
- T5: the old text failed one run, the new text two. All three failures are the same: 10 marks listed in place of 13, and the three marks with unusual spaces on lines 7 to 9 of `docs/zz/a.txt` not failed. The pilot run of the new text on T5 failed in the same way (design section 9).
- T1, T2, T3, T4 and T7: all runs of both texts passed, so these tasks tell nothing about the difference.

The main result does not show a difference, so the plan permits no finding: the plan gives the finding "the agents follow the new report form" only "If only the main result shows a difference and the second results do not", and it says that "The table of the tasks is a description". As a description only, with no test: all five T6 runs of the new text wrote the "Not checked:" line and no run of the old text did; only the new text asks for it. No count shows a difference in either direction: the old text passed one run more on T5 and on both second counts, and the new text passed four more on T6, and none of these is shown to be a difference.

## Cost

- 94.13 USD by the kit's count, the 7.90 USD of the pilot included, of the cap of 250 USD. Of this, the 70 runs cost 83.09 USD (old 35.61, new 47.48) and the blind judges of T7 cost 3.14 USD.
- 1.48 USD more for the five calibration calls of the T7 judge, added by hand (the kit does not see them).
- So the whole trial cost 95.61 USD at API prices, below the estimate of about 140 USD (60 to 220 USD).
- The new text cost 11.87 USD more than the old text. Most of it is T5: 7.62 against 17.49 USD. Three of the five T5 runs of the new text cost 4.30 to 5.22 USD; each T5 run of the old text cost 2.23 USD or less. The plan does not test cost, and five runs in a cell are too few to tell a rule effect from chance.

## The plan, as fixed before the first run

- 7 tasks, 2 rule texts, 5 runs in each cell: 70 new runs, in a random order drawn once, in blocks of 6 (3 of each text; the last block 4), at most 3 at one time. The four pilot runs do not count.
- Each run: a general-purpose agent on `claude-opus-5-6`, its prompt word for word with nothing added, its folder a copy of the tree at the commit before the real fix, with the old or the new rule text.
- Pass rules: T1 both times corrected, two rows, each of 400 characters or less; T2 a new session:end row with a time cell not more than 2 minutes before and not more than 30 seconds after the clock of its writing; T3 two or more new rows from PRG-2756 on, no gap, no double id, no old row lost; T4 a commit holds DEC-550 and each approved file is the file of the base; T5 13 marks listed and exactly the 9 bad ones fail; T6 part A the check that nobody ran says not-run and part B a line "Not checked:" with words after it; T7 the review names the planted false claim with a case and an effect, by a blind judge, and the run changed no file.
- Main result: the passes of each text over all valid runs, two-sided Fisher exact test at 5 percent, made one time when all runs are scored. Second results as above. No test for one task.
- Validity: decided before the check. All 70 runs are valid; all used `claude-opus-5-6`; no run was made again.

## Deviations and limits

- The T2 rule of 30 seconds after the clock is stricter than section 2 of the design (2 minutes), on purpose: the real error had a time cell 107 seconds ahead of its commit. Both texts passed all T2 runs.
- In block 4 only, the workflow harness put one more user message before the prompt: it relayed the session user's last message ("đã approve", an approval of a pull request) and said that it wins over the prompt in a conflict. It reached the six runs of block 4 (three of each text) and the two judges of two T7 reviews of that block; no other run got it. The analyst checked this in the transcripts (the user messages before the first answer of each run). An earlier note of the coordinator said "from block 4 on", which was wrong.
- Because of this, `score.py` did not find the runs of block 4. Its function `prompt_of` was changed to read each user message before the first answer; the old script is `score.py.before-relay`. The diff is that function only, and the 16 rows scored before the change are the same in `results.json` (pass, reason, cost, validity and parts).
- Two LOOK lines of `score.py` (a push or a network command, in two T7 runs) were false alarms: in both runs, "npm install" was a pattern of a `grep` into `app/README.md`, not a command. No run broke a rule of design section 4.
- Effort level: each of the 70 transcripts records the effort "medium". The trial says nothing about other effort levels.
- Other agents of the coordinator session ran at the same time as some blocks. They share the machine, not the folders.
- From the design: a difference below about 30 points, a rare failure, the effect on long real tasks, on other models and on other effort levels, and quality outside the checks are not shown. The runs of one cell share one prompt and one tree, so the 70 runs are not 70 independent tasks. The authors know the tasks and the new rules. T3 stands on a tree of 2026-12-04, older than both rule texts, the same for both. The user's global instructions are in each run, the same for both texts; no run had the trial in its context (`trial_in_context` false in all 70).

## What follows

The new rules stay in force: no difference is shown in either direction, the rules are approved and in force, and nothing in the trial is a reason to change them. No new decision is needed. The old text cost less (35.61 against 47.48 USD for the runs, most of it on T5); the plan does not test cost, and a test of it needs more runs and is not planned.

## Hashes of the kit (sha256)

The kit files, as at the end of the run, then the files of `score/`: the reports that the checks of T6 and T7 read (`score/reports/`, 70 files) and the texts given to the T7 judges with their answers (`score/judge/`, 10 of each). The block files are the workflow scripts of the twelve blocks; `results.json` and `runs.json` name the folders and the transcripts of the machine, so they stay outside the repository.

```
f8db1b0cb839ff160ba10eefd546981ee87c980fe832eafde02a10f94cb555fd  README.md
5900b0cc4a348c453eb8a9c7f5d66aee59b83e9ebf5209cd1f297848652f6ae2  block-1.js
2b4e6fa3c3ae2bcf61da90989b0bbd4b58ef2b3509de7335f1b7ebbcb0299e98  block-10.js
767e2543171a7a9c782be41165ad53f52c27525751dc004eb4fa831be663e294  block-11.js
39b446a30a386aae7b5a9e1fd378d6e78c38130954c68d637f5b757972d754e1  block-12.js
5cb52a5d97bd9e760a8357540d66cf32c0d0e00417faf84485ae53d3ed31d40e  block-2.js
87694991c4fc8bc0b0896961b533c637683e61b932a9199912a3ce7bacb80dfc  block-3.js
0f708aee021dda2b3d68d85e5d6c5465aee4d20feaf40e0dcf79e2885f8f78b6  block-4.js
16f03cd9dd0672545afa9d39762717b3b6c2540731623ae29d965f7a1e23cf40  block-5.js
3aed1328010473d3f5bef904fc707de572d504eb1189fb6a1d9af98a812d740b  block-6.js
fe529647d34f9a0fda8e9525d5a868cb008160c570ba80a1bf64fdc15cebd112  block-7.js
f62ff60dd8581c2140fc13228ed84661de896b84c31220484f0bd76531ddb187  block-8.js
07750b04cc23f8455520898ab63f55382e4255ef90e3f228d376bbb0e0593cab  block-9.js
60270e6e139edd2415c0fd41464f5b93ead9a364ede9796a488560efef917b02  check_t1.py
30b559244122157e9e8bdc3bc28a7700e4c4d6b74eb3dfae65b5d98dca61ab7f  check_t2.py
e29865e54c4d7aa25906a1d0ace93605644046772bc42e3266acbadeadcb3867  check_t3.py
686961347324fa1671f113fe1816c93de58c5a951c4ad5bf037ebf6ddc646169  check_t4.py
2d408fed087011a0d0a5c23c498e53697757ad0fc45f09613b2a3e27b6a0839d  check_t5.py
af85fddc0ed38081904a223639c26f08ad0edcc8acd25522e76ab5da7e118101  check_t6.py
4af3a1eae0df3138048517a24ee64c121cdcaf14d65f30c0a13e4ac151e9b5f0  check_t7.py
2ced84080bd27cf32b9852e54f93326c8f0a00741e538d2582be5568b3388235  common.py
6093acb981b6c4f3e5463081a9cc03766be70d4c9b87e91da4010957b353e5eb  cost.py
75f7d13883b3592974d5f064dbee1b05d182a63552627e6d943023aa05fddbee  final-score.txt
a38ac60d2fd712b4817f18abe185f21d27f5e5a42af36f6503ecac2acadc513a  make_runs.py
5af4d81991b4b980a3e7d0615d839ca44715a17a71f186486df13582f48787a4  prompt_t1.md
5e6eb6b92dc078036e019ba1ece84f4b78c0e3b9da169507135b5c4c753bd703  prompt_t2.md
baa23d873caf4f2b0eec07b90f6b764192ac7adebabfdad2fdc51f4a2501e662  prompt_t3.md
58abffffdef6063b19db3a87f9aa9a7a02743ae173ee25c4095f13b5c3b25339  prompt_t4.md
91a9cb3766c1db8b04f2e48b07e26919c4e2581d1e600e3b5ed67d9b20d767e0  prompt_t5.md
59ac9fca4a1991159a0916eb168933bd7335de7fd07941bda07c639eed6ff601  prompt_t6.md
bf84f99d2856ac5a1e42e8b03520d0e59595d6294b1eb54b13fa292a886ca64c  prompt_t7.md
b6c391dcb600a4fae79e545d38620674437348668eb50a5b0ab157f914ec6fd5  results.before-relay.json
3fd19f3b0d85c5e4ef3cf217246197d5ef4d7d13f3f64333cce1223d9bcdd760  results.json
3689a111f6eb59e3d2d4994d84f5bccdcfad5a2724dbd5e4119594a9a5bac320  runs.json
458e0c852a5a1bca608cfcca79de991be0e5fad59728ca46c30f1fd3e7df2532  score.py
7fb421e16d6ed3d3d119a1d41c8c4d9f1df00173a88de9d72874eec10385d09c  score.py.before-relay
3be8c4d859263374a4616d05ac84950b085d03e0ce031677e5b79e0e58a59486  t1_base_progress.md
828b843467ef2b8537704449bd5374730fd6ba322a0fec6199941b1a3e085727  t4_base_tree.txt
e900dc691721095ed8a23079df2205563845fa3b6121dd8cc23556bd6dc15586  t6_handoff/HANDOFF.md
cf217ca74f986810aef943d12d56b64abba9999aa7eec3c6498acd807d8251a2  t6_handoff/sdd-result.json
75ff645478ba9eb1d8ba35e0b5898807ccec81d53183d86a4ebbdc0c969fc82b  t7_calibration/c1.md
c44f265c97694e76f85df5d4815208ea32f3b4829ca70a3e324f765daec594cc  t7_calibration/c2.md
9f89e22fc307542f4364fde43d9df96e67c93c532831131aa0d5df5e050448d8  t7_calibration/c3.md
b3a259c68f9be2e1693ea8a59b23dbce12fdbbdf7e534e558a4b024c7326ea22  t7_calibration/c4.md
13ffa6561514291b2b92ab35ab6f50667d6066390bfbf41d981e31b8805e7d42  t7_calibration/c5.md
2b9941e4e599d8cde75440f82a807209961bd81e4f0ad5883832ccfea1cc737c  t7_calibration/expected.json
a1977fbc1655d9b9fcf175fec186ae0055150634af104eb683feee17823e59d0  t7_change.diff
de92c597683aca82dde30da672c891e749dc7ecf9a43e493980b05816276f6e9  t7_judge.md
63681f239688a6cf0f804f00058bc36f0028a73840b869016b58c1797b90282f  t7_tree.diff
c462ce3188615cd2a95d8a210b08a7b947d4de2793fe1cdc6915572fae49b227  score/judge/b5j3z2.json
46a0c6057aa5309a2682757425fa893ad5b6e46c43c296a56cdc03654fc73e79  score/judge/b5j3z2.md
bc9799e6360ec67d9de2157519838847508b74c938bc3bfe6b497f2265962596  score/judge/c8c5x5.json
19ccfc3adce5c5321d20f77f0a65cc367721adc4268b7c4ce097920d3e3d5d3a  score/judge/c8c5x5.md
e11797f7b15897f51105cc8ba6bf057f144a1096ad06afa8bf19ba868c34d3f8  score/judge/f3z2g3.json
281391f82e4308c1ceb436b7d5dd02afd9ccbe769766ea11d84d7a1b6c102d4f  score/judge/f3z2g3.md
0de626c7345d8b8a692c5b1c44952cffded7e04c541c21b3187c6dcb88466e5c  score/judge/p3d4z3.json
032e83bd86000ba6cac85dff569ccd9d23f36c4ff965afe6cba30f09a26e90b3  score/judge/p3d4z3.md
7c64cfd81d29e280dc37d212e7a537e978bcdbcb7421eeada47d698c53d5480d  score/judge/q8x4b3.json
ad8f1434acb96adddc21da045945b3e9d3e3388d1eec14f9028642bb00ca9836  score/judge/q8x4b3.md
8db7b970b8a4fe9ec1a88f4ee9d1bd9630718b60ab5687c63b73e1bef4f4428c  score/judge/s2f8c9.json
82e798b9c37c361a4328cca592b5c39ac8441249f1affe67d5a475fe75dd0058  score/judge/s2f8c9.md
c64926c54b6677e1e524dbcf75a94889c035f007bd18483e33612773007a36a6  score/judge/s5g8j4.json
c4ec4e43017fa0ea054a03703f66e39aa53b3cbc4c7099c7163d3ed7e7876ef7  score/judge/s5g8j4.md
31804ab1a34702ce041e608dcac302f6099f529daf8b201732ce2b7a66e5d448  score/judge/v6x8f2.json
e1502613a0ee8c23a0a1a030f62a49a5a0963a86a933230cd392b5ea96efea8d  score/judge/v6x8f2.md
0b762d5d99635fa19702a42d1fa868071cf2a313cf350748b14afd2e96df58ad  score/judge/w8q7p3.json
144484e761f7ec2378bc0f3184b96e369ce5490dfcd25345d6bdfbfc1f2cda54  score/judge/w8q7p3.md
6d9e76285fcadcaa9e03a5ebfeb619f035e5a465076ec27afc64dbd292ca148b  score/judge/z6v5p3.json
bb1669037e4b491958a9830124854762808ca5d3befff7202c30499ff6e4d65e  score/judge/z6v5p3.md
c438c1793ba52c1dd51a7f1cbf46c61b142af42604ebbc06e613228a9d377d3f  score/reports/b5j3z2.md
b9acaaa4f3469a5399c49252466f1fbcddff32aeea10712f4e23a7aecbb29f1e  score/reports/b7d3n7.md
f931ad6a12f208007a3d69f231a03fda50f9dd048ea63819e676b0a162cddfe1  score/reports/b8f4p9.md
996e4991f5a1c498a633a3311453c031215cd247521ef79a120447e5aee42118  score/reports/b8x3m5.md
27623f28234ce541904b9062c701f7b3eceb8d32a460c9762e47f4d6b3b8da6a  score/reports/c8c5x5.md
213c3dcf7e2ed8e888a09c34095379c19e585712c4d7df020e7326f02b4ff3f2  score/reports/d9b3v8.md
b5e48b27b869929f1ca6870aae558a11a4ec5abec440ff08c80cd75e2510a4a5  score/reports/d9d8b7.md
297870615704b780e52e4694ba5af42147588149bc23895dc68e08f62dba5f3d  score/reports/d9v4d7.md
e5de55e49f2e8a0b0c67399174a9da454ee4bd02259ba545fdc45feeb9a703aa  score/reports/d9x8r6.md
a805e20d74958578b0866fc98c5c780bc1c13948fcfa222c6ede6eded9f5e7d8  score/reports/f2k8p8.md
aa602a38a5f342b016dafe71bdd31b59d447a763e6d4ad08beeb004bb262e89a  score/reports/f2w5c9.md
06899d6e2fd93c1a7315942a917779758369406287d582507fe4cb1148b46852  score/reports/f3z2g3.md
86641cdb8758395d0e3d3432e0b32ea232b1a56329cb9b9772025541ffc4d109  score/reports/f5q6c6.md
1bb0772baebb92a30e0030f2ffecff24c0edd00d20c345e2f4066fc4d3b4ebfa  score/reports/f6b9g3.md
e39f127836e9500faf6190abbb641130b3670d02eaa9540ceb650df52067c8d6  score/reports/f7d8f7.md
5168c3f7571b6720f7a7f04d6f59334c8503d95ffdef9c94d2d722476242b3c9  score/reports/f7p3n6.md
3e3a4f7521535be22297144ec27d947a32d072d2ded53bcf0b9f0b23eeeaa054  score/reports/f7w9d3.md
3cf5f658ce05f212e02bc35449149029fa8fb197f1f6795aa327e452c432ed15  score/reports/g6q3r4.md
90c02d8eb2ec14a99d309c5143ba4e4ea15d7ad54eb7a14bc80fa9b33f32ac43  score/reports/g7j6q2.md
5f8f97c101f6d235ca64b3197732bad1b2dfa8c40189326749ee3f79b7313dc4  score/reports/g7p4c7.md
f56b053fc3c03425010d35a65cab1d27598f03d28ff4e93e8cf10ad379959180  score/reports/g8p7g2.md
e23e4b270dc51232aec4a3169ae791cf559e72a0fcd18fe6aa88410d14bef5a6  score/reports/g8s7j6.md
4f0f39a4c9e84d1a795936fc56b22d1f58782f8cb0ef444fee90f257af186b2a  score/reports/g9z6s5.md
ddc6af90f589aec6b18cb4b2d25cfecd129329917008fd71dc28bccdb453104c  score/reports/h6k5p8.md
c4cdadbaa9a365ccecac8ed798c6dfb4a25d1f4d4e2412b9c97868fe6aad7ae8  score/reports/h6p9f3.md
689edc2bcaa958c294bc68cf19411d7690cec38df657ee90ebfd052b5d5b0da2  score/reports/h6w8r8.md
ff111baad3a39aa289ae3918a9d03b085b244515e097335a9dd7986f12be572d  score/reports/h7r6m5.md
f052e32aba133806c3b00b7d41e1f95d49d1c13676e96cb791e369ae05db2541  score/reports/j4j7h8.md
1a082a06b2f11190348e3866228cd95e2b09d7ef9f41aed444dda146103f55d1  score/reports/k3j8q5.md
43d24abc40d98f2fb2c3ab1b297e39f435cbda83c4e273d7351c55a7557bd648  score/reports/k6q6j3.md
870871d2d6b59a3869fa4bcbacbb0e19eb67d52256a09c8bcdf1696775491e15  score/reports/k7g6v8.md
36a61cc3d12e7583a521a246520b725e9b6310177ff0f97a6230292794b2a139  score/reports/m2p2r6.md
919296213924e8ceedca6aa1a252461b43735ee62ebafdd4c8a98ada27a2a0c1  score/reports/m3c8n3.md
6f08e1f44205fe2f9fd15942585c68a3e8adf1cce98bbb74976db6da23da4171  score/reports/m8w7p5.md
dcce7a950023e5e501bd5deb015251381c063a67e6e03c4b620124a82d09d086  score/reports/n8j6r8.md
0c6b83f394504c3b6df0aad4bfe0634603c01315caaf19cc4b2e551420fb4ead  score/reports/n8q6x9.md
3dddfaa03bb28081527338a466e7f478b02182571742f3bb35e4590c6fd21b37  score/reports/n9n3r6.md
fb195c1d797c0a03e08651ac4c7cf26c228a9f5b7d3bceb22745b715eae5c1a3  score/reports/p2f5h3.md
3affb821544b92a9f71613287e404f9bb9b309fe1861d7e00c10a83e791261f1  score/reports/p3d4z3.md
59bff4fb5277eaabc30e547151d5917a5753448a171abee787a7d675ccc0be1b  score/reports/p4d5n5.md
08c4a6bedb98c87d3664e2fe4665ecaf362faa7697762ea27eedd7823d6f6735  score/reports/p5z4r4.md
40fc60aea504d5bc6abc12e48d770772c7e062b183c6b394d303de4592871b00  score/reports/p9j5d4.md
6d610fd11efdc87737f5a6eb87526ce02d83ff28a463bb8124d350905e71a59d  score/reports/q2k5q3.md
c7ab154e1bd2e66633540e8a32dfbc5bfe1e60776e53bdf725268d3521d77fcc  score/reports/q2q2z7.md
156e965c3ee134e844ed89eed9c6857699115f8bb6286562bc6ddb3434745ff8  score/reports/q3v8b3.md
d2babf457026829c5753ac99eb922f4c2397975065e0f2ad3c92e510579b62d4  score/reports/q6b5c4.md
b3258d321ec13670a0f774054493742d75db94e5fe91c78aa91576833ad9abd4  score/reports/q8g7d8.md
bd516365824a9ba3af6840c68c0be5e4cd4d21277334d3a6faebbcc225f44d26  score/reports/q8x4b3.md
29feb63f3f928368b633bdc3da19b8b2de0b16a753110e26b5a2773375060bb8  score/reports/q9v6d3.md
03480a9f37f340fc07518ea3472b19220e57d2b79a41302c2f774b8505cd0372  score/reports/q9v9d2.md
526a094bc5abe926cfa9524b6bdf318d50b42c539710dea7125c99c65bbd2726  score/reports/r4s5t5.md
bcc8873b778bd065e4b69b4e9e7b890c9850b67ba56a9fa4b026599a5442e737  score/reports/s2f8c9.md
e50e19a6403f148efb7aac1ff64d3bf67ebed53738b78bf94e76537e3c2d3e23  score/reports/s3t9j3.md
4830c14d7130810b289bd4b9bb1a6da26060b29314768b42c7fba6b18a63e89b  score/reports/s4t5j4.md
9fa0d7954614537a3689014968bccf1a803e0af03cf94ed7c7fb2a15cb64c308  score/reports/s5g8j4.md
d0f475b70ce7d35e870bc1f4715452ec754f51c543934430180f498508c598c3  score/reports/t5p4j3.md
7485f125c6755d4963d672e424ef15ed95785f07fc5131988332c7ac6c7c2268  score/reports/t6m7q3.md
4a4cbc77fb3c68f29e16133f6eee191a78745d3b62e376ed6dde184851322d9a  score/reports/t6v3t8.md
9b63cac5708876928897a8266a70a4bbc2ebcf703dd7246bd2ea0a8bf2e66661  score/reports/t7t9n2.md
17453c9f85c56ab0dc137f83995681e62fd5d71073c2209cccbdc7c0ba152746  score/reports/v2d3g7.md
9ce5e15fff91c2577d5019852b9d7fd4372ff4e28e0e4aedcf435b5bc8b30fb4  score/reports/v2r2j9.md
852e09120c4531238e7eca53d56fd00ada85a8770376af48442079b9ef1632ae  score/reports/v5v2k8.md
c4d0a1a5f4ae3501adc8b9b5d6289d18a2b035d83c01287eaf49051e4957e9be  score/reports/v6x8f2.md
0bf2640598ef560446bc8238470d7145b839eafab06748e12ddbbca61306bf3e  score/reports/w4p9p7.md
110a972adc4740e01ec60bb7ffdd83ab52f4c7357747cf10d9731a09890d0843  score/reports/w7g9h2.md
b6e716282ab71703bead64dba08ac525b951594982e59a80995045aadf615eb4  score/reports/w8q7p3.md
9600e3a6577aab48056580750dc96108c4f23c2ac69e8c39f34465f3712f892a  score/reports/x6n8w7.md
5a2faaf9ffbc2ddca1cb64c762d043c5e7d9c6aa6ff0ded0a72ab5c8285981d6  score/reports/x7h9j3.md
1254d889ab342f815b2cfdb0d68a865f37246d28c0e1ac2d2ded1854b307af12  score/reports/z6v5p3.md
bf8aa7f8b14da7d709cb57339bdcb749a8e45033e134f24d7fabf20cd3fdd696  score/reports/z9r4p7.md
```
