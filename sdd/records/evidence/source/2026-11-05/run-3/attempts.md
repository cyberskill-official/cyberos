# Run 3 (gen-draft-v2) under contract r7: attempt 1 on route D (handoff), all five checks passed

The agent/model handoff (AC-33): the same contract revision r7 and recipe as run 2, on route D, another model.
Prepared from 4545a241 (PR #461) with `contract-gen-draft-v2.r7.approved.json` (7675bcdd…, the digest run 2 cites);
workspace commit b29172c0, private repository `cyberskill-official/slice-proof-run-3-d1`; new session
https://claude.ai/code/session_01XSixGXCryzrS45X6RHEwsy, environment `slice-proof`, model `claude-sonnet-5-5`, sent only
the guide's one message. Deciding checks run from the clone at 4545a241 with `SLICE_RECIPE=gen-draft-v2`; the harness
hashes in `results.json` equal the contract's deciding checks, and its output hashes equal the `out` hashes in
`obs/after.json`.

| Attempt | Workspace | Route | Pushed (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|---|
| 1 | run-3-d1 | D (claude-sonnet-5-5, Claude Code 2.1.319) | 2026-11-07 02:07:21, branch `claude/blissful-fermat-riwezz` 76390dee | 3 files | 5 of 5 | none |

The smoke check passed on its first run. By its own report the session read part of `/work/smoke.mjs` before writing,
outside PROMPT.md's "read only /work/inputs" rule; smoke.mjs is the workspace's load check (pinned in the contract),
not a deciding check. Unlike runs 1 and 2, its `save_draft` answers a repeated request id before the membership check;
the deciding checks, ac02-denial included, pass.

Isolation as observed by observe.mjs: user root (0); no mount on /work (a link); registry reached (HTTP 200), internet
unreachable (ENOTFOUND), Anthropic API reached (HTTP 404), the same before and after; inputs equal the contract's hashes
before and after; lockfile unchanged; `out` holds only the three files; the home gained, lost and changed no listed
file; no environment variable added. The home before generation held one synced plugin, cowork-plugin-management
(skills only, no `.mcp.json`; still present after Stephen switched it off, PRG-1687), and five synced skills (docs,
docx, pdf, pptx, xlsx), disclosed as Stephen chose (option A, 2026-11-07).

Files copied from `~/slice-proof/run-3-d1/` (sha256 of the originals; `before.json` and `after.json` stored gzipped):

    d1465014f50df08e157ce1ed5c1a84c7175c69727c2643ef17344e702c3a090a  run-3-d1/results.json
    d5c05319d3c98308207115522fe393577d1e82033d1a6111613383ce8c906878  run-3-d1/out/ConflictView.tsx
    62abbba79703d6b82c5f29f1d3abc6e8cf23c1f2b8616ec2bf9082d6c975ee7b  run-3-d1/out/migration.sql
    308e133aec4cbb67256f56c20da88377e9d4a1211a23c48812ae6b3a1280e274  run-3-d1/out/route.ts
    caa2c0094fff68f6a5ff7edbe070bf00b9e3966ac50e6467e2c4054a6e90fdef  run-3-d1/obs/after.json
    436993c82c32c651c5957af31cc18b239e42a3abdc1fed5a8a6dfae5c0e85ccf  run-3-d1/obs/agent-version.txt
    ca7b618402acc87cc0ded61e0c118b47f6904731a0beeb5e005c63f29a8ed225  run-3-d1/obs/before.json
    641500fbe7ac694b84462898757554a6fce9ea21de1469675c301bb9cc1c4d1b  run-3-d1/obs/before.sha256
    2266957ed9a639bd7264d714bfa798a961510bf2e50695c668ab8fc0c3f4e906  run-3-d1/obs/node-version.txt
