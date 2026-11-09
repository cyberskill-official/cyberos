---
id: EVAL-RUN-2026-11-09-MANIFEST
title: Evidence manifest of the evaluation run of 2026-11-08/09 (plan §4.10)
kind: dated annex (living record)
author: Claude (implementer per DEC-041; evaluation lead)
date: 2026-11-09
synthetic: true
---

# SYNTHETIC - evidence manifest, evaluation run 2026-11-08/09

## Profiles

| Label | Owner, device | Runtime | Model | Digest / quantization | Attestation | config_sha256 | Window (UTC) |
|---|---|---|---|---|---|---|---|
| lmstudio-gemma4e4b-hauhau | Stephen, mac-lmstudio e1b8da51, DC-A | LM Studio 0.4 (the API does not report the version) | gemma-4-e4b-uncensored-hauhaucs-aggressive | none reported / none reported, 9 123 515 296 bytes | 2e3b1aa4 | efd85568… | 11-08 17:13–18:12 |
| lmstudio-ternary-bonsai-27b | Demo, demo-lmstudio 9a195f43, DC-A | LM Studio 0.4.28+2 | ternary-bonsai-2-27b (prism-ml/Ternary-Bonsai-2-27B-gguf) | Q2_0, 8 557 154 784 bytes | 9e829d91 | ab812aae… | 11-08 18:15–20:14 |
| ollama-gemma4e4b | Stephen, mac-ollama 4fe7a936, DC-A | Ollama 0.40.14 | gemma4:e4b | eb2177ad… / nvfp4 (MLX engine) | 2f4235bf | 0f30c874… (attested); null in the run manifest | 11-08 22:50–22:50 |
| ollama-gemma4e4b-q4km | Stephen, mac-ollama 4fe7a936, DC-A | Ollama 0.40.14 | gemma4:e4b-it-q4_K_M | dc35e8d9… / Q4_K_M, the dry run's digest | e05310ac | ac975aee… | 11-08 23:01–23:16 |

Source and licence: Bonsai from prism-ml/Ternary-Bonsai-2-27B-gguf; the hauhau source and every licence are not recorded (the inventory requires them only before catalog approval, and no profile is eligible).

## Files

Demo's archive, `runs-lmstudio-ternary-bonsai-27b.tgz`, has sha256 `a824324cda699341152f42b707f33eada190b5b61a66dd982cde3db0c3c90411`. It was re-hashed on arrival, before unpacking (LSN-016), and its `.DS_Store` was left out.

`blinded/key.json` is committed only now that scoring is over. There is no `adjudication.csv`, because nothing was pending.

| File | SHA-256 |
|---|---|
| `blinded/blinded-demo.jsonl` | `6c11ddbc729ada60da24715e8281b17071661ab1be3248ab817829f8815c5cab` |
| `blinded/blinded-em.jsonl` | `3d475d52873f60df96f36ece1ae55e777f2d1ac202d5c49fa2f50fbba600715a` |
| `blinded/blinded-stephen.jsonl` | `fe6516d525ff77a97647b0b79b32f32a5ea17469234f4fe865d82c8a2e28a978` |
| `blinded/key.json` | `da04cf078a79f975233f8593a339a4ecebda2a52c94715551a016a7f4c9f0478` |
| `blinded/scoresheet-demo.csv` | `8d1911c76421618ea5adcc3469c9699de6ad52ade4af49292e2cc5ca66478c8c` |
| `blinded/scoresheet-em.csv` | `c2bd82abb07b0f92d8d11af21e17463e1be8bde7b7744d436f683042b461aec1` |
| `blinded/scoresheet-stephen.csv` | `9533918763987a63e2de97be8643778eb72bca537fa4e6eb6e2e5c7aaf59cb26` |
| `inspect-lmstudio-gemma4e4b-hauhau.json` | `24c15025f167bf632fb17bf7cde3b52b3a64b96dd3a037e968cdc38d70324398` |
| `inspect-lmstudio-ternary-bonsai-27b.json` | `84a4044d65f85e35d8b04ca7658379d8f97decfa03ebb952ba13aef99157ddbc` |
| `inspect-ollama-gemma4e4b-q4km.json` | `6c21caf02be6888719ba251238324d07f307bdf5d01606caecb1517b2303bf30` |
| `inspect-ollama-gemma4e4b.json` | `60ef1ca894eb2c45f99b9c786507da149c862b5088834541a8e6e888c2cf96f3` |
| `judges/judge-demo.csv` | `40c96d728e0dee998465a3fb927eef6726e1568afeeb0694aa5c12078ea5731d` |
| `judges/judge-em.csv` | `0fd62c82e25c055a148b9f449896a35a16aeb46f25bad306956cd3afc43da008` |
| `judges/judge-stephen.csv` | `0277095340481d47d71e444bda7123aa115c153e2c4f67b86eabf51441e23925` |
| `report.json` | `4bc7ad0bae4bfc6aad62ec1f1fd10ae1eb30203e5ac6bcc653a0e006f0940ae5` |
| `report.md` | `de9292709fbc2bffd78ba66583aced0471d7c63e1f4f9afd5dcbcd91e471b305` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/001-FX-08-8k-r1.json` | `98ad7e12b7d80d5fdfe7bf6b065f564c0f106a95b36b2bb282666574346eae50` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/002-FX-05-r1.json` | `bf539abf459bd1147227bd075b43c6fc854de832a29abd30fc2ca1ba8890ca2d` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/003-FX-02-r2.json` | `cba8f84bf19ed8bbc04e7ec57c2958341439eddb00be1a1873609e428835e513` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/004-FX-01-r3.json` | `e6703bd75baa032e71506dc3b82fb2dccb6bad4bc52894db2fe43221c1722ea3` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/005-FX-06-r2.json` | `07ee7a63b7883c1794b8aa62890e9c083a87d8de926ea4e9467b09684ee7f997` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/006-FX-08-8k-r3.json` | `98ad7e12b7d80d5fdfe7bf6b065f564c0f106a95b36b2bb282666574346eae50` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/007-FX-06-r3.json` | `07ee7a63b7883c1794b8aa62890e9c083a87d8de926ea4e9467b09684ee7f997` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/008-FX-08-32k-r1.json` | `d82b1f2058c1b2b7fb2e7a9dfd29f49034bd5295ff3b921f665476d8ae386077` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/009-FX-03-r2.json` | `a8308239c9ee81f62926984738573f590f6abc37253d4bf8fc6cddb1687ea06e` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/010-FX-08-32k-r3.json` | `d82b1f2058c1b2b7fb2e7a9dfd29f49034bd5295ff3b921f665476d8ae386077` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/011-FX-01-r2.json` | `e6703bd75baa032e71506dc3b82fb2dccb6bad4bc52894db2fe43221c1722ea3` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/012-FX-04-r1.json` | `09b28e05a2c434778d787d1e0318a776054f6017a0acf34168249f7ce1631703` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/013-FX-05-r2.json` | `bf539abf459bd1147227bd075b43c6fc854de832a29abd30fc2ca1ba8890ca2d` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/014-FX-03-r1.json` | `a8308239c9ee81f62926984738573f590f6abc37253d4bf8fc6cddb1687ea06e` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/015-FX-04-r2.json` | `09b28e05a2c434778d787d1e0318a776054f6017a0acf34168249f7ce1631703` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/016-FX-08-32k-r2.json` | `d82b1f2058c1b2b7fb2e7a9dfd29f49034bd5295ff3b921f665476d8ae386077` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/017-FX-08-16k-r3.json` | `4e0ee968aaa5c523e8582f12f5506101aedc18ad8714c39960248b7ddbd33d0c` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/018-FX-02-r3.json` | `cba8f84bf19ed8bbc04e7ec57c2958341439eddb00be1a1873609e428835e513` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/019-FX-01-r1.json` | `e6703bd75baa032e71506dc3b82fb2dccb6bad4bc52894db2fe43221c1722ea3` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/020-FX-08-16k-r1.json` | `4e0ee968aaa5c523e8582f12f5506101aedc18ad8714c39960248b7ddbd33d0c` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/021-FX-02-r1.json` | `cba8f84bf19ed8bbc04e7ec57c2958341439eddb00be1a1873609e428835e513` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/022-FX-08-8k-r2.json` | `98ad7e12b7d80d5fdfe7bf6b065f564c0f106a95b36b2bb282666574346eae50` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/023-FX-04-r3.json` | `09b28e05a2c434778d787d1e0318a776054f6017a0acf34168249f7ce1631703` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/024-FX-08-16k-r2.json` | `4e0ee968aaa5c523e8582f12f5506101aedc18ad8714c39960248b7ddbd33d0c` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/025-FX-06-r1.json` | `07ee7a63b7883c1794b8aa62890e9c083a87d8de926ea4e9467b09684ee7f997` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/026-FX-05-r3.json` | `bf539abf459bd1147227bd075b43c6fc854de832a29abd30fc2ca1ba8890ca2d` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/captures/027-FX-03-r3.json` | `a8308239c9ee81f62926984738573f590f6abc37253d4bf8fc6cddb1687ea06e` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/manifest.json` | `790528906c41d59d0ed3f5faec7d439805849cd72f0e85eff654a47116457f58` |
| `runs/2026-11-08T17-13-25-623Z-lmstudio-gemma4e4b-hauhau-7808/results.jsonl` | `719f9bf23f0f1ce5437915ff8fd11e02e6694b8aaabaf0e682ac03c16fb7bc0f` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/001-FX-05-r1.json` | `fc8d0d0e6be043230cde279f47c43d19a95084d2c3bf2d689c1c0effa35fa5e9` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/002-FX-04-r3.json` | `c3db60c537a4080da9927a528aff6e8503e09b4560cc9db67d769c0c26351e2b` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/003-FX-02-r2.json` | `58cb4c173244fde4bc383f2ca61209bb10a7400a940178246a5590a362b9542e` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/004-FX-02-r3.json` | `58cb4c173244fde4bc383f2ca61209bb10a7400a940178246a5590a362b9542e` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/005-FX-08-32k-r3.json` | `cb5ea1bc1b8782b10cece97da388c3bf452439e4bfd907eb7b30905847364f75` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/006-FX-04-r1.json` | `c3db60c537a4080da9927a528aff6e8503e09b4560cc9db67d769c0c26351e2b` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/007-FX-03-r1.json` | `6dd61eb3dff690ddab174e56201b2ac9f25a75c7d36b5e80f26b54dffe5b77d2` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/008-FX-03-r2.json` | `6dd61eb3dff690ddab174e56201b2ac9f25a75c7d36b5e80f26b54dffe5b77d2` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/009-FX-06-r2.json` | `85c6e6be35cb498bbd78bbbb45c853a3a95d847570441040c3db0eb6a8f41187` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/010-FX-01-r3.json` | `7140228c240ddfae7a0fc29cb5196649c4c3215ab2f0c5c4cc98b0daf92d619f` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/011-FX-01-r1.json` | `7140228c240ddfae7a0fc29cb5196649c4c3215ab2f0c5c4cc98b0daf92d619f` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/012-FX-08-16k-r3.json` | `bef723ae7350c05059be32b25039799bb90ef22420913f109cbf98277ef3f591` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/013-FX-08-8k-r2.json` | `9055caa29f80c0e0e09481f223a1b8dcbe21c2f10a55660301af320825baa3f0` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/014-FX-08-32k-r2.json` | `cb5ea1bc1b8782b10cece97da388c3bf452439e4bfd907eb7b30905847364f75` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/015-FX-08-16k-r2.json` | `bef723ae7350c05059be32b25039799bb90ef22420913f109cbf98277ef3f591` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/016-FX-08-16k-r1.json` | `bef723ae7350c05059be32b25039799bb90ef22420913f109cbf98277ef3f591` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/017-FX-06-r3.json` | `85c6e6be35cb498bbd78bbbb45c853a3a95d847570441040c3db0eb6a8f41187` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/018-FX-08-8k-r3.json` | `9055caa29f80c0e0e09481f223a1b8dcbe21c2f10a55660301af320825baa3f0` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/019-FX-05-r3.json` | `fc8d0d0e6be043230cde279f47c43d19a95084d2c3bf2d689c1c0effa35fa5e9` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/020-FX-05-r2.json` | `fc8d0d0e6be043230cde279f47c43d19a95084d2c3bf2d689c1c0effa35fa5e9` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/021-FX-02-r1.json` | `58cb4c173244fde4bc383f2ca61209bb10a7400a940178246a5590a362b9542e` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/022-FX-01-r2.json` | `7140228c240ddfae7a0fc29cb5196649c4c3215ab2f0c5c4cc98b0daf92d619f` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/023-FX-06-r1.json` | `85c6e6be35cb498bbd78bbbb45c853a3a95d847570441040c3db0eb6a8f41187` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/024-FX-04-r2.json` | `c3db60c537a4080da9927a528aff6e8503e09b4560cc9db67d769c0c26351e2b` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/025-FX-03-r3.json` | `6dd61eb3dff690ddab174e56201b2ac9f25a75c7d36b5e80f26b54dffe5b77d2` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/026-FX-08-8k-r1.json` | `9055caa29f80c0e0e09481f223a1b8dcbe21c2f10a55660301af320825baa3f0` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/captures/027-FX-08-32k-r1.json` | `cb5ea1bc1b8782b10cece97da388c3bf452439e4bfd907eb7b30905847364f75` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/manifest.json` | `2bbe18206fd8713e8a3b93c69acd58cad67fd000ee98f231e90f101c5b7dce07` |
| `runs/2026-11-08T18-15-21-809Z-lmstudio-ternary-bonsai-27b-b3fc/results.jsonl` | `a2d6e677174522bdc39e9e85f0af3a27e034e2358453e3b0b16ea9a6e00e83b3` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/001-FX-08-32k-r3.json` | `f4cc0ed7c011edf15da4bd98f13e7ef7e156548609c2db7c0b84310221658dc7` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/002-FX-04-r2.json` | `fc239389d4c7d468bdcef24b93d87529980109b4a1c4af5099ba0b1309fa2456` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/003-FX-05-r1.json` | `b834b55e14c376122729201bca5964ef4a1d01688661892e6633a748b68a43e3` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/004-FX-06-r3.json` | `0c5cf5f828df07c475a1c4b0bfdfd88b9146172640aa1f086b8e23ceedb0ddb8` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/005-FX-06-r1.json` | `0c5cf5f828df07c475a1c4b0bfdfd88b9146172640aa1f086b8e23ceedb0ddb8` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/006-FX-02-r1.json` | `6bcebf04fa37545925bb2347457ecb45a73f6734373f313847776682e978e5bd` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/007-FX-05-r3.json` | `b834b55e14c376122729201bca5964ef4a1d01688661892e6633a748b68a43e3` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/008-FX-05-r2.json` | `b834b55e14c376122729201bca5964ef4a1d01688661892e6633a748b68a43e3` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/009-FX-08-16k-r2.json` | `badd3c2352cbe30f2abf90055c063dac057f33c4facec78549d7142208632840` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/010-FX-01-r2.json` | `4ce677fa723d46105c64b9d7a409ce91d4167a15ad04690c5ea47512417d2250` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/011-FX-03-r2.json` | `0d8eb6acf74f05653db515e82d61a3046fbc01b32409ba9026d40eb09bd1d9ec` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/012-FX-02-r3.json` | `6bcebf04fa37545925bb2347457ecb45a73f6734373f313847776682e978e5bd` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/013-FX-06-r2.json` | `0c5cf5f828df07c475a1c4b0bfdfd88b9146172640aa1f086b8e23ceedb0ddb8` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/014-FX-04-r3.json` | `fc239389d4c7d468bdcef24b93d87529980109b4a1c4af5099ba0b1309fa2456` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/015-FX-08-32k-r2.json` | `f4cc0ed7c011edf15da4bd98f13e7ef7e156548609c2db7c0b84310221658dc7` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/016-FX-01-r3.json` | `4ce677fa723d46105c64b9d7a409ce91d4167a15ad04690c5ea47512417d2250` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/017-FX-08-16k-r3.json` | `badd3c2352cbe30f2abf90055c063dac057f33c4facec78549d7142208632840` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/018-FX-03-r1.json` | `0d8eb6acf74f05653db515e82d61a3046fbc01b32409ba9026d40eb09bd1d9ec` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/019-FX-03-r3.json` | `0d8eb6acf74f05653db515e82d61a3046fbc01b32409ba9026d40eb09bd1d9ec` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/020-FX-08-8k-r3.json` | `9d56f596eeefd0f75dac4b74e4c64c0e78921b87798242913c6e503b373ce7b6` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/021-FX-04-r1.json` | `fc239389d4c7d468bdcef24b93d87529980109b4a1c4af5099ba0b1309fa2456` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/022-FX-08-8k-r2.json` | `9d56f596eeefd0f75dac4b74e4c64c0e78921b87798242913c6e503b373ce7b6` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/023-FX-02-r2.json` | `6bcebf04fa37545925bb2347457ecb45a73f6734373f313847776682e978e5bd` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/024-FX-01-r1.json` | `4ce677fa723d46105c64b9d7a409ce91d4167a15ad04690c5ea47512417d2250` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/025-FX-08-16k-r1.json` | `badd3c2352cbe30f2abf90055c063dac057f33c4facec78549d7142208632840` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/026-FX-08-8k-r1.json` | `9d56f596eeefd0f75dac4b74e4c64c0e78921b87798242913c6e503b373ce7b6` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/captures/027-FX-08-32k-r1.json` | `f4cc0ed7c011edf15da4bd98f13e7ef7e156548609c2db7c0b84310221658dc7` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/manifest.json` | `19b055ed86920e3142d068e82acd764a5a609c86895b2ba1309b8e24117af4b3` |
| `runs/2026-11-08T22-50-43-419Z-ollama-gemma4e4b-1482/results.jsonl` | `ae7b41f026b9012b4c154202b332389eb441da3ebb5cdc3704eea8fed09179ef` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/001-FX-04-r1.json` | `6fa7bc9fc8d67381013099a7aa7080555118c21f0146a021709c808492cb449a` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/002-FX-05-r2.json` | `8824284059f0c1091291ef93ba86c4bbabc76900d3d43fca0d1c8f0016113e4f` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/003-FX-08-16k-r3.json` | `b7d279e1114fb5243714b482e39661b908677dcca4dd5849f7a91ef822b864b0` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/004-FX-03-r2.json` | `192247595b622194948633e006d780b689f89311f309e5eae704d1b29922e4b0` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/005-FX-05-r1.json` | `8824284059f0c1091291ef93ba86c4bbabc76900d3d43fca0d1c8f0016113e4f` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/006-FX-01-r3.json` | `0f7035cd5e39d2f2412d417bb9d92214a3e26769f0540914e286b138c5c02f5c` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/007-FX-08-8k-r1.json` | `f27342ca7a5de28a61b2f07ae2ec5193ce519d77fc4429228a424964c92e7ed8` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/008-FX-06-r1.json` | `bacc79fe15e26fd3cb106d5c62bfd23c70ef04c00725d213bc580553ac41f4bb` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/009-FX-02-r1.json` | `59c46f02f122385747296a4452ae7aa5d47982f4674715403599bd59dee506ff` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/010-FX-08-32k-r2.json` | `bad2ede5c2a7fb79867334166b88aca163ea408938d628e9e8fc8519eb819eda` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/011-FX-08-8k-r2.json` | `f27342ca7a5de28a61b2f07ae2ec5193ce519d77fc4429228a424964c92e7ed8` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/012-FX-06-r3.json` | `bacc79fe15e26fd3cb106d5c62bfd23c70ef04c00725d213bc580553ac41f4bb` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/013-FX-08-16k-r2.json` | `b7d279e1114fb5243714b482e39661b908677dcca4dd5849f7a91ef822b864b0` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/014-FX-03-r3.json` | `192247595b622194948633e006d780b689f89311f309e5eae704d1b29922e4b0` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/015-FX-03-r1.json` | `192247595b622194948633e006d780b689f89311f309e5eae704d1b29922e4b0` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/016-FX-01-r1.json` | `0f7035cd5e39d2f2412d417bb9d92214a3e26769f0540914e286b138c5c02f5c` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/017-FX-02-r3.json` | `59c46f02f122385747296a4452ae7aa5d47982f4674715403599bd59dee506ff` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/018-FX-04-r2.json` | `6fa7bc9fc8d67381013099a7aa7080555118c21f0146a021709c808492cb449a` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/019-FX-08-32k-r3.json` | `bad2ede5c2a7fb79867334166b88aca163ea408938d628e9e8fc8519eb819eda` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/020-FX-02-r2.json` | `59c46f02f122385747296a4452ae7aa5d47982f4674715403599bd59dee506ff` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/021-FX-01-r2.json` | `0f7035cd5e39d2f2412d417bb9d92214a3e26769f0540914e286b138c5c02f5c` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/022-FX-08-16k-r1.json` | `b7d279e1114fb5243714b482e39661b908677dcca4dd5849f7a91ef822b864b0` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/023-FX-08-8k-r3.json` | `f27342ca7a5de28a61b2f07ae2ec5193ce519d77fc4429228a424964c92e7ed8` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/024-FX-08-32k-r1.json` | `bad2ede5c2a7fb79867334166b88aca163ea408938d628e9e8fc8519eb819eda` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/025-FX-04-r3.json` | `6fa7bc9fc8d67381013099a7aa7080555118c21f0146a021709c808492cb449a` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/026-FX-05-r3.json` | `8824284059f0c1091291ef93ba86c4bbabc76900d3d43fca0d1c8f0016113e4f` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/captures/027-FX-06-r2.json` | `bacc79fe15e26fd3cb106d5c62bfd23c70ef04c00725d213bc580553ac41f4bb` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/manifest.json` | `aee8de599b42e481586e4bc7f3d54c4c50b8648536c3d31acab5ad0e5b6993cf` |
| `runs/2026-11-08T23-01-10-395Z-ollama-gemma4e4b-q4km-2d52/results.jsonl` | `8001e44fd73a71acbd347886be1414896169089e36122f7aae142eb91d5abeae` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/001-FX-08-8k-r1.json` | `98ad7e12b7d80d5fdfe7bf6b065f564c0f106a95b36b2bb282666574346eae50` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/002-FX-04-r2.json` | `09b28e05a2c434778d787d1e0318a776054f6017a0acf34168249f7ce1631703` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/003-FX-04-r1.json` | `09b28e05a2c434778d787d1e0318a776054f6017a0acf34168249f7ce1631703` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/004-FX-05-r3.json` | `bf539abf459bd1147227bd075b43c6fc854de832a29abd30fc2ca1ba8890ca2d` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/005-FX-08-16k-r1.json` | `4e0ee968aaa5c523e8582f12f5506101aedc18ad8714c39960248b7ddbd33d0c` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/006-FX-02-r3.json` | `cba8f84bf19ed8bbc04e7ec57c2958341439eddb00be1a1873609e428835e513` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/007-FX-05-r1.json` | `bf539abf459bd1147227bd075b43c6fc854de832a29abd30fc2ca1ba8890ca2d` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/008-FX-01-r1.json` | `e6703bd75baa032e71506dc3b82fb2dccb6bad4bc52894db2fe43221c1722ea3` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/009-FX-08-32k-r3.json` | `d82b1f2058c1b2b7fb2e7a9dfd29f49034bd5295ff3b921f665476d8ae386077` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/010-FX-08-8k-r2.json` | `98ad7e12b7d80d5fdfe7bf6b065f564c0f106a95b36b2bb282666574346eae50` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/011-FX-01-r3.json` | `e6703bd75baa032e71506dc3b82fb2dccb6bad4bc52894db2fe43221c1722ea3` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/012-FX-04-r3.json` | `09b28e05a2c434778d787d1e0318a776054f6017a0acf34168249f7ce1631703` |
| `void/2026-11-08T16-43-02-943Z-lmstudio-gemma4e4b-hauhau-fe1e/captures/013-FX-08-16k-r3.json` | `4e0ee968aaa5c523e8582f12f5506101aedc18ad8714c39960248b7ddbd33d0c` |
