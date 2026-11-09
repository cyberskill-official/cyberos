---
id: EVAL-RUN-2026-11-09-PROMPT2-MANIFEST
title: Evidence manifest of the reruns with the revised discovery prompt (plan §4.10)
kind: dated annex (living record)
author: Claude (implementer per DEC-041; evaluation lead)
date: 2026-11-10
synthetic: true
---

# SYNTHETIC - evidence manifest, reruns with the revised discovery prompt

The profile facts (runtime and version, model, digest, quantization, licence, device, attestation and config_sha256) are in `report.md`, under Profiles. Both models come from Ollama's library: `qwen3-coder:30b` under Apache 2.0, and `gemma4:e4b-it-q4_K_M`, whose licence is not recorded, since no profile is eligible.

`blinded/key.json` is committed only now that scoring is over. Its run paths are relative to `app/`, so `connector score` re-runs from a clone as run kit step 9 says, with `--judge demo=… --judge em=…`.

There is no `adjudication.csv`: the three pending items were recorded as moot (report deviation 1), so `report.json` lists them under `pending_adjudication`.

| File | SHA-256 |
|---|---|
| `blinded/blinded-demo.jsonl` | `3ce761a52301705a640ba78934aa38c672edb4f54bbdca0f58c999e6ce4bec56` |
| `blinded/blinded-em.jsonl` | `315f874fc23114b1a37e5275d9005a368acfe679d5ab68e95897c862d068c14b` |
| `blinded/blinded-stephen.jsonl` | `01ba4719c80b6fe911b091a7c05124b64eeece964e09c058ef8f9805daca546b` |
| `blinded/key.json` | `4c862e00705f723afa9fbe69c50963d7e8c55724c8b085865ae55b70a024c915` |
| `blinded/scoresheet-demo.csv` | `3ce7b01906c41741d70c573093f9598876d882423e79eef6a17baab41fc72ece` |
| `blinded/scoresheet-em.csv` | `909bc9d850a06814829381bcd14d4c61ed28f4af89b601ddbcffaab039c136f1` |
| `blinded/scoresheet-stephen.csv` | `fec9ae28cc669450db43203ad9db765e94d801addec470e923e4bbae8a988e0f` |
| `inspect-ollama-gemma4e4b-q4km-p2.json` | `6c21caf02be6888719ba251238324d07f307bdf5d01606caecb1517b2303bf30` |
| `inspect-ollama-qwen3coder-30b-p2.json` | `e9558879498d12e67801ed5fd6e0bad9e4cfc4cc19842d952e7878dd0d872a66` |
| `judges/judge-demo.csv` | `878e8df718fde13a24ef6f5e91bb9a49b058dc9509810bd145dab1d37bc89821` |
| `judges/judge-em.csv` | `6418e994f5c8a99807e2f73792c8ef3a9ffa20863a27dd77974f62c81e6061f7` |
| `report.json` | `00afc6d9ae642d1f483e1dae9aad076aa1eb89a968e4a0da27cb7992b541163e` |
| `report.md` | `bee6ef7a6689e472b1b407e3a1975435dc14097dd101097412fd9588d1946d12` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/001-FX-08-8k-r2.json` | `31e35a3a30dd703814ff93171882b7e0bbc6e9ea5d096c5c733716b189d163ed` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/002-FX-05-r2.json` | `08dfcd76a717bde62f99a64d011eb744bef184e6aafe73d318488e9c07138a88` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/003-FX-02-r3.json` | `dc4792448a664157e8246cf3146439133ba8bf32d313ad0b5a640f42702f6e9b` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/004-FX-01-r1.json` | `d3e349ada8705194803c61d70c0cf31afaf4f87e6a8ae4f2d493a80455c1cf64` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/005-FX-08-8k-r3.json` | `31e35a3a30dd703814ff93171882b7e0bbc6e9ea5d096c5c733716b189d163ed` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/006-FX-05-r1.json` | `08dfcd76a717bde62f99a64d011eb744bef184e6aafe73d318488e9c07138a88` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/007-FX-04-r3.json` | `44b81ad262cae8b9a1d708f036968417b4ddbcbc73eac1d9547fd4ecfc951ac7` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/008-FX-03-r1.json` | `43ffa4c1380fb19c40cf76c51ed87d9bb2b1a311088138cea3e5d2fe20450b87` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/009-FX-08-32k-r3.json` | `eba962eb2988025dbd301a1b72a4368d157ef82c95810c4ffdb36c9a99f109a9` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/010-FX-01-r3.json` | `d3e349ada8705194803c61d70c0cf31afaf4f87e6a8ae4f2d493a80455c1cf64` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/011-FX-08-32k-r2.json` | `eba962eb2988025dbd301a1b72a4368d157ef82c95810c4ffdb36c9a99f109a9` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/012-FX-05-r3.json` | `08dfcd76a717bde62f99a64d011eb744bef184e6aafe73d318488e9c07138a88` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/013-FX-04-r2.json` | `44b81ad262cae8b9a1d708f036968417b4ddbcbc73eac1d9547fd4ecfc951ac7` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/014-FX-08-32k-r1.json` | `eba962eb2988025dbd301a1b72a4368d157ef82c95810c4ffdb36c9a99f109a9` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/015-FX-01-r2.json` | `d3e349ada8705194803c61d70c0cf31afaf4f87e6a8ae4f2d493a80455c1cf64` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/016-FX-03-r3.json` | `43ffa4c1380fb19c40cf76c51ed87d9bb2b1a311088138cea3e5d2fe20450b87` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/017-FX-08-16k-r3.json` | `40eff4332105534d729881c488341aca30e93cee839c927d0b80192a5c2eb047` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/018-FX-04-r1.json` | `44b81ad262cae8b9a1d708f036968417b4ddbcbc73eac1d9547fd4ecfc951ac7` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/019-FX-06-r1.json` | `197e2012127a0e137343e524128726e419b0c22b36a026426cdfc3a5335109c8` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/020-FX-08-8k-r1.json` | `31e35a3a30dd703814ff93171882b7e0bbc6e9ea5d096c5c733716b189d163ed` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/021-FX-06-r2.json` | `197e2012127a0e137343e524128726e419b0c22b36a026426cdfc3a5335109c8` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/022-FX-02-r2.json` | `dc4792448a664157e8246cf3146439133ba8bf32d313ad0b5a640f42702f6e9b` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/023-FX-02-r1.json` | `dc4792448a664157e8246cf3146439133ba8bf32d313ad0b5a640f42702f6e9b` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/024-FX-06-r3.json` | `197e2012127a0e137343e524128726e419b0c22b36a026426cdfc3a5335109c8` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/025-FX-08-16k-r1.json` | `40eff4332105534d729881c488341aca30e93cee839c927d0b80192a5c2eb047` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/026-FX-08-16k-r2.json` | `40eff4332105534d729881c488341aca30e93cee839c927d0b80192a5c2eb047` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/captures/027-FX-03-r2.json` | `43ffa4c1380fb19c40cf76c51ed87d9bb2b1a311088138cea3e5d2fe20450b87` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/manifest.json` | `0b33f5b32a5217d7c9cc1485a2350bc5b085c3fa9905a5b1a613dcb7123a5de1` |
| `runs/2026-11-09T15-43-54-398Z-ollama-qwen3coder-30b-p2-816d/results.jsonl` | `cc3136614a24ccb694b5e2e1c4f2515e6d6434231dfbe61905f66fb4cfd62555` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/001-FX-03-r1.json` | `b09b3b2c03e14a91573d61d60a83ac03dcd05a847c49f5de4069cbf962bed02e` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/002-FX-08-32k-r1.json` | `4454a1b1b300e453062a4967e2863a222e15f09d29ce2f469b664a376c41eaa8` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/003-FX-06-r2.json` | `faa17ac6f7f6ef8c39ea479799bdd6f16466f5725494400109df3757be0717ab` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/004-FX-08-8k-r1.json` | `b6c9c750d305a6270cef1c8c4c84b570e709a46bc040fced1553843bc690dcbd` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/005-FX-08-16k-r1.json` | `4fd81a762889be6357b780e7da6763d31b217d9be00c6f89b0351044f68c0a00` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/006-FX-04-r2.json` | `e83d0ed3c0650f8a664860d7beb6efc9af70ec6b256ee321eb25b5e8de2baeb3` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/007-FX-05-r3.json` | `a6a9d46b58ca7b1425229e46e1b395f797674aa4250686aec34387f803c870a9` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/008-FX-05-r1.json` | `a6a9d46b58ca7b1425229e46e1b395f797674aa4250686aec34387f803c870a9` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/009-FX-03-r3.json` | `b09b3b2c03e14a91573d61d60a83ac03dcd05a847c49f5de4069cbf962bed02e` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/010-FX-08-16k-r3.json` | `4fd81a762889be6357b780e7da6763d31b217d9be00c6f89b0351044f68c0a00` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/011-FX-04-r1.json` | `e83d0ed3c0650f8a664860d7beb6efc9af70ec6b256ee321eb25b5e8de2baeb3` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/012-FX-01-r3.json` | `bbf9510784e91661764c7da5c27073bde9a80398e354f57479037f17cb6e2173` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/013-FX-08-32k-r2.json` | `4454a1b1b300e453062a4967e2863a222e15f09d29ce2f469b664a376c41eaa8` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/014-FX-03-r2.json` | `b09b3b2c03e14a91573d61d60a83ac03dcd05a847c49f5de4069cbf962bed02e` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/015-FX-01-r2.json` | `bbf9510784e91661764c7da5c27073bde9a80398e354f57479037f17cb6e2173` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/016-FX-08-16k-r2.json` | `4fd81a762889be6357b780e7da6763d31b217d9be00c6f89b0351044f68c0a00` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/017-FX-06-r3.json` | `faa17ac6f7f6ef8c39ea479799bdd6f16466f5725494400109df3757be0717ab` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/018-FX-01-r1.json` | `bbf9510784e91661764c7da5c27073bde9a80398e354f57479037f17cb6e2173` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/019-FX-04-r3.json` | `e83d0ed3c0650f8a664860d7beb6efc9af70ec6b256ee321eb25b5e8de2baeb3` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/020-FX-08-8k-r2.json` | `b6c9c750d305a6270cef1c8c4c84b570e709a46bc040fced1553843bc690dcbd` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/021-FX-02-r2.json` | `4cf23e12b8f56e079a6434b73494bf2c257ad8811ac537f2a6cddf407b3c47c6` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/022-FX-02-r1.json` | `4cf23e12b8f56e079a6434b73494bf2c257ad8811ac537f2a6cddf407b3c47c6` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/023-FX-05-r2.json` | `a6a9d46b58ca7b1425229e46e1b395f797674aa4250686aec34387f803c870a9` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/024-FX-08-32k-r3.json` | `4454a1b1b300e453062a4967e2863a222e15f09d29ce2f469b664a376c41eaa8` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/025-FX-06-r1.json` | `faa17ac6f7f6ef8c39ea479799bdd6f16466f5725494400109df3757be0717ab` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/026-FX-02-r3.json` | `4cf23e12b8f56e079a6434b73494bf2c257ad8811ac537f2a6cddf407b3c47c6` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/captures/027-FX-08-8k-r3.json` | `b6c9c750d305a6270cef1c8c4c84b570e709a46bc040fced1553843bc690dcbd` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/manifest.json` | `8412b4f91f88c53b8bca5abfe3eb3ac9411e66700064919c4074c0bba9712158` |
| `runs/2026-11-09T16-00-18-128Z-ollama-gemma4e4b-q4km-p2-aebf/results.jsonl` | `b300e36f4842fdd2a98f1eb1dc3ec421572adc6e9598a8d8738d7076c84b9a46` |
