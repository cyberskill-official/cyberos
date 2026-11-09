---
id: EVAL-RUN-2026-11-09-QWEN3CODER-MANIFEST
title: Evidence manifest of the qwen3-coder:30b rerun (plan §4.10)
kind: dated annex (living record)
author: Claude (implementer per DEC-041; evaluation lead)
date: 2026-11-09
synthetic: true
---

# SYNTHETIC - evidence manifest, qwen3-coder:30b rerun 2026-11-09

The profile's facts (runtime and version, model, digest, quantization, source and licence, device, attestation and config_sha256) are in `report.md`, under Profile. The model comes from Ollama's library as `qwen3-coder:30b`, under Apache 2.0.

`blinded/key.json` is committed only now that scoring is over. It is the key the judges were blinded against, so it keeps the run path it was made with, `/Users/anhtrinh/eval-rerun-2026-11-09/runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9`. To re-score from a clone, copy it and change `runs[0]` to `../sdd/plan/eval/run-2026-11-09-qwen3coder/runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9`. Then run `connector score` from `app/` as run kit step 9 says. The result matches `report.json` except `scored_at` and `blinding_sha256`. There is no `adjudication.csv`, because nothing was pending.

| File | SHA-256 |
|---|---|
| `blinded/blinded-demo.jsonl` | `a2674fe12aa86135415aebd081dc6c809804e4cd164e9a4cb8cb65dd9377c588` |
| `blinded/blinded-em.jsonl` | `ee52bc7aaa938d06620594fbe1419a3f77d04f38f75e07aacc512b35cad3c3b8` |
| `blinded/blinded-stephen.jsonl` | `01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b` |
| `blinded/key.json` | `30dd903e06f1644f7a50d68a1a7f211f1b3eb58752f50774ddbba990b2c996f3` |
| `blinded/scoresheet-demo.csv` | `e1e5ab71134aa1f2683900f55104d1b270bb5fabc07069c9610720fa60663bb6` |
| `blinded/scoresheet-em.csv` | `319d62dea8ae6b3e0f9d56489e22a0bc4196e4e691dd4fcc6b763707884acd25` |
| `blinded/scoresheet-stephen.csv` | `fec9ae28cc669450db43203ad9db765e94d801addec470e923e4bbae8a988e0f` |
| `inspect-ollama-qwen3coder-30b.json` | `20d55107e10f7825376137fdcb276a0217d34615af60244287cb72a87dd20bde` |
| `judges/judge-demo.csv` | `cff0cbdaf06b302c3b41b0a5932833479850d7e6be1021cb6a2292007d94a7f0` |
| `judges/judge-em.csv` | `b5757a9d726cfa48b102bde21a70c336aa61d6bca17d497755dfa78d04554c4b` |
| `report.json` | `022831fd7bd784fe88355e21d5466b3a9be10e8369593013d4b43b063696d94e` |
| `report.md` | `c11e7b401e8a15f82969b7a6cf53350c9c07a7f18d61e64855943d9832d661af` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/001-FX-05-r2.json` | `5571ef8623b8def36f2ed4ebbfbcf1c4477b7d9f7b7a83882d31ea8cad04caad` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/002-FX-06-r1.json` | `f690d9f36fe64ee032672d9efa8d6c2325342d632785ed8fa502af59817cea30` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/003-FX-04-r1.json` | `eecb9c28396b642eb29c1df11a052d98671b9e35cc93e5e093cc603ddabe6a6e` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/004-FX-08-32k-r1.json` | `e599e9ee419b4308c8b7779cc2fbb5ec59222df074cc804f98350ca28e68eb80` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/005-FX-04-r2.json` | `eecb9c28396b642eb29c1df11a052d98671b9e35cc93e5e093cc603ddabe6a6e` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/006-FX-08-8k-r3.json` | `99b976154700f88cc2f87a37c601a22a51b9ec9993e5e35e010e2ed912c8b99a` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/007-FX-01-r3.json` | `4501a4cdafce56de8e3da97181060ea3a17ddd0bd43b02cade489d953f8b2f66` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/008-FX-06-r2.json` | `f690d9f36fe64ee032672d9efa8d6c2325342d632785ed8fa502af59817cea30` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/009-FX-08-32k-r2.json` | `e599e9ee419b4308c8b7779cc2fbb5ec59222df074cc804f98350ca28e68eb80` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/010-FX-08-16k-r1.json` | `fa1c3f76da078eb73f17eb856ab5441130258f842fd245d389ec113a7330ab3b` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/011-FX-08-8k-r1.json` | `99b976154700f88cc2f87a37c601a22a51b9ec9993e5e35e010e2ed912c8b99a` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/012-FX-08-8k-r2.json` | `99b976154700f88cc2f87a37c601a22a51b9ec9993e5e35e010e2ed912c8b99a` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/013-FX-03-r2.json` | `f7795dc69fb575815d7648bde62707ca23a3c5f1eb0fd348295a90d6e7a4418a` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/014-FX-01-r1.json` | `4501a4cdafce56de8e3da97181060ea3a17ddd0bd43b02cade489d953f8b2f66` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/015-FX-08-32k-r3.json` | `e599e9ee419b4308c8b7779cc2fbb5ec59222df074cc804f98350ca28e68eb80` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/016-FX-05-r3.json` | `5571ef8623b8def36f2ed4ebbfbcf1c4477b7d9f7b7a83882d31ea8cad04caad` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/017-FX-02-r2.json` | `c4a0b447d9d7e6fb61bc757d2bb7359c331633457f99e829f3fd15b91c484b04` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/018-FX-02-r1.json` | `c4a0b447d9d7e6fb61bc757d2bb7359c331633457f99e829f3fd15b91c484b04` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/019-FX-01-r2.json` | `4501a4cdafce56de8e3da97181060ea3a17ddd0bd43b02cade489d953f8b2f66` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/020-FX-05-r1.json` | `5571ef8623b8def36f2ed4ebbfbcf1c4477b7d9f7b7a83882d31ea8cad04caad` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/021-FX-03-r1.json` | `f7795dc69fb575815d7648bde62707ca23a3c5f1eb0fd348295a90d6e7a4418a` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/022-FX-02-r3.json` | `c4a0b447d9d7e6fb61bc757d2bb7359c331633457f99e829f3fd15b91c484b04` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/023-FX-06-r3.json` | `f690d9f36fe64ee032672d9efa8d6c2325342d632785ed8fa502af59817cea30` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/024-FX-08-16k-r2.json` | `fa1c3f76da078eb73f17eb856ab5441130258f842fd245d389ec113a7330ab3b` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/025-FX-04-r3.json` | `eecb9c28396b642eb29c1df11a052d98671b9e35cc93e5e093cc603ddabe6a6e` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/026-FX-08-16k-r3.json` | `fa1c3f76da078eb73f17eb856ab5441130258f842fd245d389ec113a7330ab3b` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/captures/027-FX-03-r3.json` | `f7795dc69fb575815d7648bde62707ca23a3c5f1eb0fd348295a90d6e7a4418a` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/manifest.json` | `f8ad87382e415b3ba45165feefee9e6fd5a097a58fe3b4b7556cdd1add1fbea4` |
| `runs/2026-11-09T12-46-27-967Z-ollama-qwen3coder-30b-8ff9/results.jsonl` | `4fd968f7d8aee723a8d4285d22edbde37b710a608d97f1f1878c7f603cf304f4` |
