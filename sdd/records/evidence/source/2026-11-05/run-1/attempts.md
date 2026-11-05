# Run 1 (gen-draft-v1), route A: five attempts in four workspaces, no output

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
