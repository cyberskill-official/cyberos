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

So the finding is: the agents follow the new report form (T6 part B); the trial shows no difference in errors. The plan said this beforehand: "If only the main result shows a difference and the second results do not, the finding is 'the agents follow the new report form', not 'the agents make fewer errors'." Here not even the main result is significant.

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

The new rules stay in force: the trial shows no harm that the plan can detect, and the old text does no better on any count. No new decision is needed. The extra cost of the new text on T5 is noted here; a test of it needs more runs and is not planned.

## Hashes of the kit (sha256)

The kit files, as at the end of the run. The block files are the workflow scripts of the twelve blocks; `results.json` and `runs.json` name the folders and the transcripts of the machine, so they stay outside the repository.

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
```
