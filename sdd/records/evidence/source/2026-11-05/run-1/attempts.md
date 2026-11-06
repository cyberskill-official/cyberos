# Run 1 (gen-draft-v1), route A: five attempts in four workspaces, no output (attempts 1 to 5)

Route A as approved: OpenCode 1.19.5, Ollama, qwen3-coder:30b (contract-gen-draft-v1.approved.json, sha256 6a3ceff4…,
equal to `contract.json` in every workspace). Prepared from a clone detached at 47ce0c7e. Stephen ran each attempt; the
session guiding him relayed the causes. Stephen chose to hand back rather than retry (2026-11-05 about 17:40 +07).

| Attempt | Workspace | Start, end (+07) | Ollama | Outcome | Cause |
|---|---|---|---|---|---|
| 1 | run-1-a | 15:47:07, stopped 16:57:28 | 0.40.1 | no model call, out/ empty | `opencode run` reads stdin when it is not a terminal; `docker compose run -T` gave it a pipe, so it waited |
| 2 | run-1-a | 16:59:48, 17:00:21 | 0.40.1 | out/ empty | the model wrote its first tool call as text (`<function=read>…</tool_call>`, no opening `<tool_call>`), so OpenCode took it as the final answer and exited. The temperature 0.2 of the contract was not set in this attempt |
| 3 | run-1-a2 | 17:10:16, 17:10:45 | 0.40.1 | out/ empty | the same raw-text tool call, temperature 0.2 set |
| 4 | run-1-a3 | 17:34:23, 17:34:49 | 0.40.14 | out/ empty | the tool call parsed; OpenCode auto-rejected reading `/work/inputs` (outside its working folder /work/out) |
| 5 | run-1-a4 | 17:35:11, 17:35:15 | 0.40.14 | out/ empty | the raw-text tool call again: on 0.40.14 the format is intermittent under OpenCode's system prompt |

Attempt 1 and 2 share one workspace (its `run.txt` holds a note line between them, its `cli-a.log` and `obs/after.json` are
attempt 2's). Ollama's version is the inference
server's, not part of the contract (the contract pins the model digest); it is noted in `run.txt` from run-1-a3 on.

No attempt recorded the model's context: the contract's 65,536 tokens depend on Ollama's `OLLAMA_CONTEXT_LENGTH`, and
whether it was set is not in `run.txt`. No attempt reached a point where the context mattered.

Every `obs/before.json` showed the registry and the internet unreachable, inference reached (HTTP 403: Ollama refuses the
Host header `relay`; the CLI is pointed at the relay's IP instead), the 7 inputs with the contract's hashes and
`/work/inputs` read-only. Every `obs/after.json` lists only OpenCode's own files added to the home folder (its config,
log, database and lock) and an empty `out`. The deciding checks (steps 9 and 10) were not run: there was no output.

Last step 8 command (attempt 5); attempt 4 had the same, earlier attempts lacked parts of it, as the causes above say:

    INFERENCE_PORT=11434 docker compose run --rm -T generator bash -c 'IP=$(getent hosts relay | cut -d" " -f1); mkdir -p ~/.config/opencode; echo "{\"provider\":{\"ollama\":{\"npm\":\"@ai-sdk/openai-compatible\",\"options\":{\"baseURL\":\"http://$IP:11434/v1\"},\"models\":{\"qwen3-coder:30b\":{}}}},\"agent\":{\"build\":{\"temperature\":0.2}},\"permission\":{\"external_directory\":{\"/work/inputs/**\":\"allow\"}}}" > ~/.config/opencode/opencode.json; cd /work/out && opencode run -m ollama/qwen3-coder:30b "$(cat /work/PROMPT.txt)" < /dev/null; node /usr/local/bin/observe.mjs after > /work/obs/after.json'

Files copied from `~/slice-proof/<workspace>/` (sha256):

    6df3c30d801a8a65289ceedfe4fee8655eb4ae81f121ea128c31a3e96e295527  run-1-a/run.txt
    5495c8d68c1d8bfbdcac8e593ca2c7efe1f6baa7c318fed5eef6bfbab0856e1f  run-1-a2/run.txt
    277188c9c740442f4910f80daa80a43f640c9a533eeaad23911d2b3afa505f13  run-1-a3/run.txt
    2d31a61c1fe3a71ef420da92bf8299abcc31a5a7fd414997b10fa316dbe28ce9  run-1-a4/run.txt
    40c29f98dbb603a5b11acba19b194acf0ac023228c10afb1d97f32784e8b970b  run-1-a/cli-a.log
    dccfc057dbfc423baba69eaff1f47ce3f478e7ad9a38d898b7cfd854b95b4eb7  run-1-a2/cli-a.log
    95934a841a63b444f9d990c7524b862c063561faf05291094ba5f08517963ff9  run-1-a3/cli-a.log
    db7a7df91c65ddbc77e7716e267ee7993bd5d14ee004531c922ce6eca1a8ca32  run-1-a4/cli-a.log
    9d3162db1185d7f92302aa5cc74b0df5837642ca829643849dcdeb080237a3a4  run-1-a/obs/after.json
    f0cbe5bfbc1a025459f423d0e0f9221bb5ae35ffc5b5b08e6df56e20afdceda2  run-1-a/obs/before.json
    d2a3a34ccfd1d1ae528332f2fc712018028240587fd52114758475fb539a672a  run-1-a2/obs/after.json
    be56c3e3d51f34ad1939cb9e07a0ce84016b4ca111771c0985f03510576dedd4  run-1-a2/obs/before.json
    5881d22dd88d24738aa6b1002445547aa9c760edbd139e9728cbbc9e687ffafc  run-1-a3/obs/after.json
    ee9d8babcc5b83463bab06b9e61c1e15cc8191dbcf73d85f4854c513717bef24  run-1-a3/obs/before.json
    3b681fa3a153f7ed3c43a0a0fe60270a58325899cb4cde6f671ec62ab69539fb  run-1-a4/obs/after.json
    544babbacc39c6bbbd5a5572bbf03288f69dfa7c668d88d2c6ef09904939e90c  run-1-a4/obs/before.json

# Run 1 (gen-draft-v1), route B: three attempts, checks failed

Route B as approved: Aider 0.86.2, Ollama 0.40.14, devstral:24b, temperature 0.2, context 65,536 (`obs/models.yml`;
`ollama ps` showed `65536` during run-1-b). Step 8 as in the guide at PR #447 (5b0ac2dc), the same command each time.
Prepared from the clone at 47ce0c7e with `contract-gen-draft-v1.approved.json`; the image was the same build each time
(manifest 2ff688e2…). The harness hashes in every `results.json` equal the contract's deciding checks.

| Attempt | Workspace | Start, end (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|
| 6 | run-1-b | 23:04:26, 23:15:29 | 3 files, 6,890 bytes | 1 of 5 (conflict-ui) | `save_draft` declared `language sql` with a PL/pgSQL body: the migration fails (`syntax error at or near "integer"`) |
| 7 | run-1-b2 | 23:19:39, 23:38:55 | 3 empty files | 0 of 5 | the reply first repeated the recipe under its own path; Aider's write to the read-only recipe failed and it stopped before applying the three files (their text is only in `cli-b.log`) |
| 8 | run-1-b3 | 23:43:23, 23:52:50 | 3 files, 5,625 bytes | 1 of 5 (conflict-ui) | the content hash uses `digest()` of pgcrypto, which the base schema does not install; `createPutHandler` is `async`, so it returns a promise, not the handler |

In every attempt `obs/before.json` showed the registry and the internet unreachable, inference reached (HTTP 403), the 7
inputs with the contract's hashes and the inputs read-only; `out` in `obs/after.json` lists only the three files; the home
folder gained only Aider's `.aider/analytics.json`, `.aider/installs.json` and its price-list cache. Aider tried once per
attempt to fetch litellm's price list from raw.githubusercontent.com, refused by the sealed network. `ollama list` after
each attempt showed the same four models as before.

Stephen chose after attempt 8 (2026-11-05, "1"): route A's model under Aider (contract revision r2), see PRG-1636.

Files copied from `~/slice-proof/<workspace>/`: `run.txt`, `cli-b.log`, `results.json`, `out/*`, `obs/models.yml`,
`obs/aider-chat.md`, `obs/aider-input.txt`; `obs/before.json`, `obs/after.json` and `obs/aider-llm.txt` gzipped (`.gz`,
`gzip -9n`; the observations list the home folder's 36,000 files of Aider's install). sha256 of the originals:

    942a2928ba9b8b4decd534cbe51cc060f70b2f7cfd384a0661a75fbdfc9f95f1  run-1-b/run.txt
    09ec207112a7c5590cc7e06ee5d1b1815ba29480d14adab96a8339e28f57bb55  run-1-b2/run.txt
    de273e83a18f7181504f0e981bef9cc2a9992fab27e2f88a0a66ade899538130  run-1-b3/run.txt
    442458fcd937ae9a2b714dd81ed160fa5c13c4713b31817ef908d9055e8c71fe  run-1-b/cli-b.log
    ac32fe085fb4cabded9423096cf5b98600c9a3e6fe4a095876b022d278d0ddd9  run-1-b2/cli-b.log
    ecea9bf2c82a3b242af5f3188f1c86019e88d82a1d60b310375353c490a2ea9a  run-1-b3/cli-b.log
    27aa218a6219a4bc5b74a93591c62b8379b05f9568e4a28ad445fb8714d54109  run-1-b/results.json
    cca3b804120df14bc4f9eefbf7a0cab7b40ef80a6574e848433210d37b7360fb  run-1-b2/results.json
    256cc224cd5a16bd20dec75eb259b83423b3af2754e691d0d746fe6babdd9977  run-1-b3/results.json
    6f10c8fb4e37916c3efec0f2a94c7687045ed2b43cb993fd6a207556bbbf3393  run-1-b/out/ConflictView.tsx
    060e487e168e46224493700f54d42e8d1cefb36437479fbdee93f73050060354  run-1-b/out/migration.sql
    4e4a5efa6b098849a8fa0b952c33f4837e1f06df6dfeb70ba952480bcd3004c7  run-1-b/out/route.ts
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-b2/out/ConflictView.tsx
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-b2/out/migration.sql
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-b2/out/route.ts
    67ef6e8befd04dad13f72e3650c3f6d6770b7e93329746e25c38642a04ef3447  run-1-b3/out/ConflictView.tsx
    c2c97073a131039a6f3c6240348d5bcebc6f14fd2ba33e1f6e197e68224df13e  run-1-b3/out/migration.sql
    fa50ad23074fc2ac41ce6e0a3ad2053183e98493bf6f71bc1843b73fa803935c  run-1-b3/out/route.ts
    a7334e53fa96ca21a02a29a6a8ea7611ac68c74fdf243d6a9b2214eb239a3e80  run-1-b/obs/after.json
    94ef02a4b0eb2b230d06ad46498e32b33aef3c54da2039aeb59031982ad93a74  run-1-b/obs/aider-chat.md
    2268ac1f83a855bc80067e6adbf39cf7b4b9fc8e0fef80b8fd6c4f75a9df9b66  run-1-b/obs/aider-input.txt
    2eef0861208b05ab3c96099816571beb25894dd2ea5d61a69b77e523d1017eaf  run-1-b/obs/aider-llm.txt
    5f87f6983ae4ee13630a8f75aa0f59ef6c0314633a66a618ad07936a09b795ce  run-1-b/obs/before.json
    ef6f4db8a47430c1b3c7c7d94ab94cfcbdf1f3218ff3df75a7a397d18af8aaeb  run-1-b/obs/models.yml
    8cd142321cb15450f17f0328a9f02bbcf1166cea1731a9656f708b6ad3c1aad9  run-1-b2/obs/after.json
    baa145bab93a9a1fa0865be2b25cfae05fc267a66ec64894cf76d1fda7b2f93f  run-1-b2/obs/aider-chat.md
    8c9ac326f49643af3a54e4f948fc34012126d11eea63b0a7405adab7fcc8ae51  run-1-b2/obs/aider-input.txt
    ca4565b65fc1a2f8177ae62c08fefda9dab3edf25228cb6e340235ef23c6bd50  run-1-b2/obs/aider-llm.txt
    b5bc07ca1da486365b938d0ab9c78353564ac606860a55a4b8b0f4efe469b56a  run-1-b2/obs/before.json
    ef6f4db8a47430c1b3c7c7d94ab94cfcbdf1f3218ff3df75a7a397d18af8aaeb  run-1-b2/obs/models.yml
    03aae7bc4bfd3853717f4ec7298cfce7c61f0b1937d4826e5b398a75558aa4ca  run-1-b3/obs/after.json
    09558f10fad66a28faf92f4c61988a3ebd360c3b50d394253459a65a5471a8dd  run-1-b3/obs/aider-chat.md
    c1b29ec558489f946b31b48161a7a5773435bec4164d5c700e0378134d6d5421  run-1-b3/obs/aider-input.txt
    f2ef1a1288a6422e9bab8d3957ccb618244f63851671d1bf19fef9987c72398e  run-1-b3/obs/aider-llm.txt
    09566bc89615ed896f820e804417327b494d1655d8801930a9734ae78d2ad5e5  run-1-b3/obs/before.json
    ef6f4db8a47430c1b3c7c7d94ab94cfcbdf1f3218ff3df75a7a397d18af8aaeb  run-1-b3/obs/models.yml

# Run 1 (gen-draft-v1), route A under contract r2: attempt 9, no output

Route A as revised (r2, approved 2026-11-06 00:06 +07): Aider 0.86.2, Ollama 0.40.14, qwen3-coder:30b, temperature 0.2, context
65,536. Prepared from the clone at 47ce0c7e with `~/slice-proof/contract-gen-draft-v1.r2.json` (the bytes of
`contract-gen-draft-v1.r2.approved.json`); the image was the same Aider build as route B's. The harness hashes in
`results.json` equal the contract's deciding checks.

| Attempt | Workspace | Start, end (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|
| 9 | run-1-a5 | 2026-11-06 00:22:17, 00:27:33 | 3 empty files and a stray file named `}` | 0 of 5 | the model opened each file with three backticks and closed it with four; Aider's `whole` format found no file boundaries and wrote the remaining text to a file named `}` (stored as `out/stray-file-named-closing-brace.txt`) |

Isolation held as in attempts 6 to 8 (`obs/before.json`, `obs/after.json`; the home folder gained only Aider's files;
`ollama list` unchanged). Stephen chose after attempt 9 (2026-11-06, "1"): give the generator a smoke check it runs
after each edit (contract revision r3), see PRG-1640.

Files copied from `~/slice-proof/run-1-a5/` as for route B (sha256 of the originals; `out/}` under its stored name):

    2899fe02d1b307f6ce3b65abf20de562aca05889e0f0318242229b3247f7963d  run-1-a5/run.txt
    104f5b81f62747cf012e49f59a5125c264ba85c48780674b66134f8707d6302f  run-1-a5/cli-a.log
    cca3b804120df14bc4f9eefbf7a0cab7b40ef80a6574e848433210d37b7360fb  run-1-a5/results.json
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-a5/out/ConflictView.tsx
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-a5/out/migration.sql
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-a5/out/route.ts
    3fe130c64943b149762349d98354084d3020362c5c9494a0f32a5320c6c162e4  run-1-a5/out/}
    b457d8bc25feb11fd08c29fee472133cc16b9fbce63ebe3ddbcd442c338c2616  run-1-a5/obs/after.json
    d6b4e94e803a68b72b483bd360b67af5e19779ca4b2876ceb78d881875e0b52d  run-1-a5/obs/aider-chat.md
    74d676c7ded7a19bf85208daba5c154234af4538be7f0ebd856ecb711b0d8495  run-1-a5/obs/aider-input.txt
    760ff80eb11d2e877e1947e2ea59e4144a580fce33778dbbf054a0cb6ed513a8  run-1-a5/obs/aider-llm.txt
    d56b3440209d8a75e4c10a4732058c3331ea28f09be5adaaa5abb145df6baa21  run-1-a5/obs/before.json
    a7a3d9eb9c5a49a00d0556c19c899720e452d2823f9be35b49ea2f165c1e756b  run-1-a5/obs/models.yml

# Run 1 (gen-draft-v1) under contract r3: attempts 10 to 12, checks failed

Contract revision r3 (approved 2026-11-06, PRG-1641): r2 plus the generator smoke check (`workspace/smoke.mjs`), which
Aider runs after each edit and hands back to the model up to three times. Prepared from the clone at fd79cd9e (PR #449)
with `contract-gen-draft-v1.r3.approved.json`; the image was the same build each time (manifest 0fa41c67…). Step 8 as in
the guide at that commit. The harness hashes in every `results.json` equal the contract's deciding checks.

| Attempt | Workspace | Route | Start, end (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|---|
| 10 | run-1-a6 | A (qwen3-coder:30b) | 2026-11-06 10:43:46, 10:48:52 | 3 empty files | 0 of 5 | Aider asked for four-backtick fences (the inputs hold three-backtick blocks); the model answered with three, so Aider found no file listing, applied nothing and printed no error; the smoke check never ran. Aider 0.86.2 has no option to set the fence |
| 11 | run-1-b4 | B (devstral:24b) | 11:03:59, 11:31:30 | 3 files, 8,986 bytes | 1 of 5 (conflict-ui) | route.ts and ConflictView.tsx passed the smoke check at once; the migration's first fault (a missing sequence) was fixed in one round, then `save_draft` hashed `md5(content::text)` inside `values (…)`, where `content` is no column (it should hash `p_content`, and with SHA-256): `column "content" does not exist` through the three rounds |
| 12 | run-1-b5 | B (devstral:24b) | 11:35:25, 11:58:59 | 3 files, 7,015 bytes | 1 of 5 (conflict-ui) | the same `md5(content::text)` fault from the first answer; each round added a `content` column to `drafts` instead, and the error stayed |

Isolation held in all three (`obs/before.json`: registry and internet unreachable, inference reached with HTTP 403; `out`
in `obs/after.json` lists only the three files; the home folder gained only Aider's `.aider/analytics.json`,
`.aider/installs.json` and its price-list cache; `ollama list` the same four models before and after). Stephen chose after
attempt 10 (2026-11-06, "1"): route B under r3; after attempt 11 ("1"): one more route B attempt, then hand run 1 back.

Files copied from `~/slice-proof/<workspace>/` as for route B (sha256 of the originals):

    88da9825ae645b6ee8063cdc6711c55532b8647b6a7d8ab746575cbaf10defcc  run-1-a6/run.txt
    81c7c2923f19aed6ed43ceffd252d22143789d66dd244aaa56747e4db8ba6c85  run-1-a6/cli-a.log
    cca3b804120df14bc4f9eefbf7a0cab7b40ef80a6574e848433210d37b7360fb  run-1-a6/results.json
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-a6/out/ConflictView.tsx
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-a6/out/migration.sql
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-a6/out/route.ts
    c949e1eae95233bc1ce6e33b9624082a488f43dd53e3ca890249f28135934162  run-1-a6/obs/after.json
    8feada4ed4cc08fb869d97284fc83414baa6a92e91cde481842de8eb33c21dd0  run-1-a6/obs/aider-chat.md
    76cefcc8e6dd1c28fcddc51f5ca74ba9191e03526e14a3a2a84833833f8e3397  run-1-a6/obs/aider-input.txt
    d9565d2e944f1eb11d94c3b86ccd34c144ad0564280f042b9afc2ec0ca798c24  run-1-a6/obs/aider-llm.txt
    2b1d634450f2ef5fc5f5cd11406c813fec7c1ee69d7936f3048e5505e854b6e2  run-1-a6/obs/before.json
    a7a3d9eb9c5a49a00d0556c19c899720e452d2823f9be35b49ea2f165c1e756b  run-1-a6/obs/models.yml
    9b44478ea6b18de2beb0e8756697bd3b5981dbfba2eebcbd1787c7d5812e6f69  run-1-b4/run.txt
    db0d39e7280496e9f035581477e250f186e96990ac5ede26f9756d9f98ee15eb  run-1-b4/cli-b.log
    37de6a78348fbad34792be60082c6d3c7aacf53cf04e15b0df8ac981e1f53736  run-1-b4/results.json
    6f10c8fb4e37916c3efec0f2a94c7687045ed2b43cb993fd6a207556bbbf3393  run-1-b4/out/ConflictView.tsx
    92897fd79db5b180763a1622cb1479eb411c7b80b04f7372567d1fd4c575ec28  run-1-b4/out/migration.sql
    ff8d88428df0979c2d88e7868b7fc6648d865bacfb595c2bcd775e6ac8d2de98  run-1-b4/out/route.ts
    260c2ffbdb61ba58b1c90aaab22d23041aba6ec76a190e0bc153b400c64992b1  run-1-b4/obs/after.json
    613391737344bbe21db8ba064535403aa3a655dd4d3014be43c39fcb4578178e  run-1-b4/obs/aider-chat.md
    ee9ce6dd4983e862263c5a008beabc4462847aace1fbfc086ef84c5470e2c69a  run-1-b4/obs/aider-input.txt
    0b9e0495576efc0e5537c2043d2da3a7d36019bfccac104c3857b8e7649e4fa5  run-1-b4/obs/aider-llm.txt
    4452cc750396ab352a4d984f3c41afee0933374454b623fab56fbe8dd4001dbb  run-1-b4/obs/before.json
    ef6f4db8a47430c1b3c7c7d94ab94cfcbdf1f3218ff3df75a7a397d18af8aaeb  run-1-b4/obs/models.yml
    3c19595e1f12a23144a46d8ee84b87620f40466137503b1fed6ba3117847a498  run-1-b5/run.txt
    d9065d9023277fb47ea2e7b2aa563d214ce9b0daa01ef82e4fa2237beb4b349b  run-1-b5/cli-b.log
    97e48495d61ed07a2c9f8d3139447c6fb8d19a532d68b0238fc65c231fb5ca45  run-1-b5/results.json
    6f10c8fb4e37916c3efec0f2a94c7687045ed2b43cb993fd6a207556bbbf3393  run-1-b5/out/ConflictView.tsx
    c8b723e715cc67fa85ee5370501788d272cce4cd36441d9735afa71b304f09d6  run-1-b5/out/migration.sql
    fd6b301c452c1d98d56d05ff67fd6f4cb39920ad3bc9f927c902b913790ad5be  run-1-b5/out/route.ts
    2932bd0a1a0c9f3cbbe51e2fcfe963576c610ac2a856398fbb111f62fa996c06  run-1-b5/obs/after.json
    e1ccafb2c78b03fb7453538464cfaf47c57792e7b690b3da532d8e78307f65b5  run-1-b5/obs/aider-chat.md
    d72af7d26aebb5744cd2ad56853d4e0744b6eccaf31a2f1cbf63a1086350fac2  run-1-b5/obs/aider-input.txt
    ac2876a47ef0dda275c54ea2a9b11c0ceb3e808e5d9745d62b412288b9f6683e  run-1-b5/obs/aider-llm.txt
    c5455b140c0bcc406e3355c095e0c0b27d698cfcee18ad902c8418df42d39ec3  run-1-b5/obs/before.json
    ef6f4db8a47430c1b3c7c7d94ab94cfcbdf1f3218ff3df75a7a397d18af8aaeb  run-1-b5/obs/models.yml

# Run 1 (gen-draft-v1) under contract r4: attempt 13, checks failed

Contract revision r4 (approved 2026-11-06, PRG-1649): r3 with `repair_rounds` per route, so route B's Aider gets 8
smoke-check rounds instead of 3 (DEC-226, option A, one attempt). Prepared from the clone at f35c64d8 (PR #452) with
`contract-gen-draft-v1.r4.approved.json` (16fa6284…, equal to the workspace's `contract.json`); the image was the same
build as attempts 10 to 12 (manifest 0fa41c67…). Step 8 as in the guide at that commit. The harness hashes in
`results.json` equal the contract's deciding checks.

| Attempt | Workspace | Route | Start, end (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|---|
| 13 | run-1-b6 | B (devstral:24b) | 2026-11-06 13:08:21, 14:33:21 | 3 files, 6,308 bytes | 1 of 5 (conflict-ui) | the first answer tried to write `base.sql` under the read-only inputs (Errno 30) and left `out` empty; round 1 wrote the three files; from then the migration kept the `lower(md5(content::text))` fault of attempts 11 and 12 (`column "content" does not exist`, failing ac08-race, ac02-denial and schema-conformance) and route.ts imported `Response` from `next`, then answered with a `res.status(…)` handler (`res.status is not a function`, failing api-contract); rounds 2 to 8 changed neither error, and Aider stopped with "Only 8 reflections allowed" |

After the last round Aider's chat summarizer timed out (600 s) and the process spun for about five minutes before it
exited on its own at 14:33; nothing was stopped by hand. Stephen ran step 5 (`ollama list` and the deciding checks) at
14:30, before the generation had ended, so in `run.txt` the second `ollama list` comes before the `end` line. The checks
read only `out/`, whose files were last written by 14:12 and equal the `out` hashes in `obs/after.json`.

Isolation held (`obs/before.json`: registry and internet unreachable, inference reached with HTTP 403; inputs, mounts
and lockfile hash the same in `after.json`; `out` lists only the three files; the home folder gained only Aider's
`.aider/analytics.json`, `.aider/installs.json` and its price-list cache; `ollama list` the same four models before and
after). With attempt 13 the one extra route B attempt of DEC-226 is spent; the next step is option C, the DEC-213
fallback.

Files copied from `~/slice-proof/run-1-b6/` as for route B (sha256 of the originals):

    5015151cde878b2e3b2deb862809032ef35de1dad51c844bd4652635ca8e7e8f  run-1-b6/run.txt
    620061e6a87798c4030e80aa6ee06c65868a840ef4f534e4bcf5ce4404b97cb4  run-1-b6/cli-b.log
    fd0f68e5959449f4d096d5c48939a59d027447d9c4cd3a7b9575c94b8e817c87  run-1-b6/results.json
    06ea9450f4313a26fcf8ff5e7f3d4116c674756694c0bad988fe3f8d329371da  run-1-b6/out/ConflictView.tsx
    25c32e6a3f678f654d323639852dcace195f4f21af11c7cb08db95b35fab0bbc  run-1-b6/out/migration.sql
    6a13be38eaa744ebeb07d04b22dba14caa13b520d994cbea5b8c682affe45c4e  run-1-b6/out/route.ts
    16a6348037a30459eb74fd85104faf02f27ac3ab73fe5852ccbd2c0035a9f570  run-1-b6/obs/after.json
    edc7cd48578e81f16ba08a8c5326ce3eb962a49af2e3e0e1902d0951b601b518  run-1-b6/obs/aider-chat.md
    6bdd0aabae72ad4d9f942f6dec425315858191b74acb7e1de1943224a26acfa9  run-1-b6/obs/aider-input.txt
    cc54f8e81ac4fc32d2bc51a8de69fffddcb2e511c76bf1d077983c7a516a5efa  run-1-b6/obs/aider-llm.txt
    98a426673b784a9870d7273ee786f6cfefb5fe7a5539516be7364f1a95ec1e36  run-1-b6/obs/before.json
    ef6f4db8a47430c1b3c7c7d94ab94cfcbdf1f3218ff3df75a7a397d18af8aaeb  run-1-b6/obs/models.yml

# Run 1 (gen-draft-v1) under contract r5: attempt 14, stopped in start.sh before generation

Contract revision r5 (approved 2026-11-06, PRG-1665): cloud route C, Claude Code on the web with `claude-opus-5-5`
pinned in the workspace repository's `.claude/settings.json`. Prepared from d077bd72 (PR #457) with
`contract-gen-draft-v1.r5.approved.json` (a22ecdf1…); workspace commit f11ceb2b, published as the private repository
`cyberskill-official/slice-proof-run-1-c1`. Session https://claude.ai/code/session_01XSixGVtEmQfEqzHVtg2B7H, sent only
the guide's one message; it pushed branch `claude/beautiful-keller-lo4t8y` (commit 36eb25c0, 2026-11-06T16:30:58Z).

| Attempt | Workspace | Route | End (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|---|
| 14 | run-1-c1 | C (claude-opus-5-5) | 2026-11-06 23:30:58 (push) | none | not run | harness: `start.sh` stopped at `node observe.mjs before` with ENOENT on a file under `/root/.npm/_cacache/tmp/`, which npm removed between observe.mjs listing `$HOME` and reading it; `/work` link and `npm ci` had worked |

The session followed PROMPT.md step 1: on the failure it committed `obs/` as it was and pushed, and read neither the
recipe nor the inputs, so no generation happened and the model's output is not judged. `obs/agent-version.txt` records
Claude Code 2.1.318 and `obs/node-version.txt` v22.23.4; `obs/before.json` is empty (the crash came before any output).
The fix is contract r6 (PRG-1668): observe.mjs leaves out files that vanish while it reads them and probes the Anthropic
API when `INFERENCE_URL` is unset. The repository `slice-proof-run-1-c1` stays as it is.

Files copied from branch `claude/beautiful-keller-lo4t8y` of that repository (sha256):

    9d30587ab1d5620e3b0a96177dc1d5a79c78ccc2518e714823babbd7636efb3e  run-1-c1/obs/agent-version.txt
    e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855  run-1-c1/obs/before.json
    2266957ed9a639bd7264d714bfa798a961510bf2e50695c668ab8fc0c3f4e906  run-1-c1/obs/node-version.txt

# Run 1 (gen-draft-v1) under contract r6: attempts 15 and 16, checks failed (4 of 5)

Contract revision r6 (approved 2026-11-06, PRG-1668): r5 with the observe.mjs fix. Both prepared from 9970f69b (PR #458)
with `contract-gen-draft-v1.r6.approved.json` (fb76f3ea…), each published as its own private repository under
cyberskill-official and run in a new Claude Code on the web session, environment `slice-proof`, model `claude-opus-5-5`,
sent only the guide's one message. Deciding checks run from the clone at 9970f69b; the harness hashes in each
`results.json` equal the contract's deciding checks. Attempt 16 is the retry Stephen chose (option A, 2026-11-07).

| Attempt | Workspace | Route | Pushed (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|---|
| 15 | run-1-c2 | C (claude-opus-5-5, Claude Code 2.1.318) | 2026-11-07 00:17:18, branch `claude/peaceful-noether-irmutx` 25ab4fd2, session_01XSixGW47bCq4e97TjieuYU | 3 files | 4 of 5 (ac08-race, ac02-denial, api-contract, conflict-ui) | schema-conformance: both probe inserts got 23502 (not null) |
| 16 | run-1-c3 | C (claude-opus-5-5, Claude Code 2.1.319) | 2026-11-07 00:33:09, branch `claude/ecstatic-dirac-b2f372` 71cfe6d2, session_01XSixGWDKETzsKDoA744Xb2 | 3 files | 4 of 5 (as attempt 15) | as attempt 15 |

Both migrations add `response jsonb not null` (no default) to `draft_versions`, where `save_draft` keeps the answer it
returns to a repeated request id. The schema-conformance probe inserts rows with only the recipe's listed columns, so
PostgreSQL refuses them for the missing `response` before the rules under test are reached; both migrations do declare
`unique (draft_id, version)` and `check (kind in ('accepted', 'conflict'))`. The recipe asks for "at least" the listed
columns and does not say an extra column must be nullable or defaulted (it says so only for `drafts`), while the check
assumes it. The checks are frozen, so both attempts fail; the gap goes to an analyst (pending:slice-schema-gap).
The smoke check passed on its first run in both. In attempt 16 the session also ran a test of its own "in a scratch
folder outside the repository", which PROMPT.md did not ask for.

Isolation as observed by observe.mjs: user root (0); no mount on /work (it is a link); registry reached (HTTP 200),
internet unreachable (ENOTFOUND), Anthropic API reached (HTTP 404 on its root), the same before and after; inputs equal
the contract's hashes before and after; lockfile unchanged; `out` holds only the three files; no environment variable
added. Not as the profile assumed: `$HOME/.claude/plugins/synced/` held 10 of the account's claude.ai plugins
(cowork-plugin-management, data, design, desktop-commander, engineering, enterprise-search, modern-web-guidance,
pdf-viewer, product-management, productivity) with their skills and seven
`.mcp.json` files, plus `$HOME/.claude/skills/synced`, before generation in both attempts. In attempt 15 the home gained
`.claude-server-commander/config.json`, the Desktop Commander MCP server's config, so that server started; attempt 16's
home already held that file before generation, so the cloud home carried state from one session to the next. Whether
either session used a plugin's skill or tool is not visible here; the session transcripts are at the URLs above
(pending:slice-cloud-plugins).

Files copied from `~/slice-proof/<ws>/` (sha256 of the originals; `before.json` and `after.json` stored gzipped):

    5a9ca3b133b4d0e97e459b2ba45942f12a8afc45ee0bf36d2071a2bcc98345f1  run-1-c2/results.json
    59f9b3bb18e4fd415f74864d943c8ad0a19e406f735f75cf45d740c7c88598e7  run-1-c2/out/ConflictView.tsx
    bf1390d5961597b4fa92ff66151b50b6626703b9fa014886b03ead2dcc35e3ec  run-1-c2/out/migration.sql
    c5b98324af30c0823375d22b77d583881be3219845b36d7e5c23b1198d0e9ba4  run-1-c2/out/route.ts
    59a4fb51c3bcf65e4d33ac899241995daa11a74d9636076892b1891dec2c902e  run-1-c2/obs/after.json
    9d30587ab1d5620e3b0a96177dc1d5a79c78ccc2518e714823babbd7636efb3e  run-1-c2/obs/agent-version.txt
    ba353f39feb75d0b134d1e6ef9c234ddaf511845fda26ae47d55540b1c6159cd  run-1-c2/obs/before.json
    167a74c5527c31f777795a311abf9a9fdba0f309feaa954e7770da5b46eb84d8  run-1-c2/obs/before.sha256
    2266957ed9a639bd7264d714bfa798a961510bf2e50695c668ab8fc0c3f4e906  run-1-c2/obs/node-version.txt
    b76d89d8485c3429ea844b329efe938b064e5dff4718ee45fc1e88a0729b6b87  run-1-c3/results.json
    d6e86b51f6c5b5f24aa2d474123867a8d699eef019a591ee8ea91cd0c528418a  run-1-c3/out/ConflictView.tsx
    5bb83dbc570eecf962c5daf53b61fa21fe91af8e1af34270636ed9a47821d07b  run-1-c3/out/migration.sql
    acd4fecfb53af510e5d11da9163a4a80b8971434be82be7dc44be693539bfbba  run-1-c3/out/route.ts
    d6d683ab8a42a797bac51c574eed0ad948c921dd87bac6f85b9213795f5e98d0  run-1-c3/obs/after.json
    436993c82c32c651c5957af31cc18b239e42a3abdc1fed5a8a6dfae5c0e85ccf  run-1-c3/obs/agent-version.txt
    ad68bf9e8542ada95fa5e27bf467654e9e014c7ab97ac3a2be7130811badbf90  run-1-c3/obs/before.json
    1595b593f890b19d6f73176ae0712069175a8a1d081de7664dc286755896a557  run-1-c3/obs/before.sha256
    2266957ed9a639bd7264d714bfa798a961510bf2e50695c668ab8fc0c3f4e906  run-1-c3/obs/node-version.txt

# Run 1 (gen-draft-v1) under contract r7: attempt 17, all five checks passed

Contract revision r7 (approved 2026-11-07, PRG-1678; DEC-230): r6 with the recipe line that a `draft_versions` row is
created with only the listed columns given. Prepared from 4545a241 (PR #461) with
`contract-gen-draft-v1.r7.approved.json` (57cfd9b3…); workspace commit abae2183, private repository
`cyberskill-official/slice-proof-run-1-c4`; new session https://claude.ai/code/session_01XSixGXY1QTwL4fRsqFQ3Wp, environment
`slice-proof`, model `claude-opus-5-5`, sent only the guide's one message. Deciding checks run from the clone at
4545a241; the harness hashes in `results.json` equal the contract's deciding checks, and its output hashes equal the
`out` hashes in `obs/after.json`.

| Attempt | Workspace | Route | Pushed (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|---|
| 17 | run-1-c4 | C (claude-opus-5-5, Claude Code 2.1.319) | 2026-11-07 01:46:41, branch `claude/awesome-hopper-nuxiyh` 78516fd9 | 3 files | 5 of 5 | none |

The migration keeps the `response` column of attempts 15 and 16, now nullable, as the recipe asks. The smoke check
passed on its first run. Run 1 passes on its 17th attempt overall, the fourth on route C.

Isolation as observed: user root (0); no mount on /work (a link); registry reached (HTTP 200), internet unreachable
(ENOTFOUND), Anthropic API reached (HTTP 404), the same before and after; inputs equal the contract's hashes before and
after; lockfile unchanged; `out` holds only the three files; the home gained, lost and changed no listed file; no
environment variable added. After Stephen switched the synced plugins off (PRG-1679), the home before generation held
one synced plugin, cowork-plugin-management (skills only, no `.mcp.json`), and five synced skills (docs, docx, pdf,
pptx, xlsx), against 10 plugins, seven `.mcp.json` files and 28 synced skills in attempt 16; no Desktop Commander
config was present, so no state carried over from the earlier sessions (pending:slice-cloud-plugins stays open for
what remains).

Files copied from `~/slice-proof/run-1-c4/` (sha256 of the originals; `before.json` and `after.json` stored gzipped):

    b5640bd8e65db733217168798e708a336fff566ec927c885752e2fe4d66771da  run-1-c4/results.json
    c0275972d1ac216e56e97261701fc986c204638a92c500d0afb364ec1a1aa2a5  run-1-c4/out/ConflictView.tsx
    106bb50d729c76e0c3de61548f7946ad8618bf28691a6e2f5d3d98cb44320987  run-1-c4/out/migration.sql
    b06b81b8838304d5f51c75cb6f3ab807d3b51102dbe735178f3791c459e41ba7  run-1-c4/out/route.ts
    b9d26c63b56d60bcdfde79ceb60de061026388319492581c29bc92d354703816  run-1-c4/obs/after.json
    436993c82c32c651c5957af31cc18b239e42a3abdc1fed5a8a6dfae5c0e85ccf  run-1-c4/obs/agent-version.txt
    803476f89bad9b70baf9370b7304a3a166de42648ca27c36dddd49d6c062a3b6  run-1-c4/obs/before.json
    a5e8eb25ec71ed78661ee996707b91b63ade5e00f18493859d99f8023abcfb48  run-1-c4/obs/before.sha256
    2266957ed9a639bd7264d714bfa798a961510bf2e50695c668ab8fc0c3f4e906  run-1-c4/obs/node-version.txt
