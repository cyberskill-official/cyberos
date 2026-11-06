# Run 2 (gen-draft-v2) under contract r7: attempt 1 on route C, all five checks passed

The upstream repair of run 1 (AC-33, DEC-214): the same contract revision r7 as run 1's passing attempt, with recipe
gen-draft-v2 (the conflict message names both versions). Prepared from 4545a241 (PR #461) with
`contract-gen-draft-v2.r7.approved.json` (7675bcdd…); workspace commit e3aee0bd, private repository
`cyberskill-official/slice-proof-run-2-c1`; new session https://claude.ai/code/session_01XSixGWZiaHitf7agpFWGiW,
environment `slice-proof`, model `claude-opus-5-5`, sent only the guide's one message. Deciding checks run from the
clone at 4545a241 with `SLICE_RECIPE=gen-draft-v2`; the harness hashes in `results.json` equal the contract's deciding
checks, and its output hashes equal the `out` hashes in `obs/after.json`.

| Attempt | Workspace | Route | Pushed (+07) | Output | Checks passed | Defect |
|---|---|---|---|---|---|---|
| 1 | run-2-c1 | C (claude-opus-5-5, Claude Code 2.1.319) | 2026-11-07 01:57:33, branch `claude/festive-heisenberg-7qaxkl` ec7079d8 | 3 files | 5 of 5 | none |

The smoke check passed on its first run. The conflict screen shows the v2 message.

Isolation as observed by observe.mjs: user root (0); no mount on /work (a link); registry reached (HTTP 200), internet
unreachable (ENOTFOUND), Anthropic API reached (HTTP 404), the same before and after; inputs equal the contract's hashes
before and after; lockfile unchanged; `out` holds only the three files; the home gained, lost and changed no listed
file; no environment variable added. The home before generation held one synced plugin, cowork-plugin-management
(skills only, no `.mcp.json`; still present after Stephen switched it off, PRG-1687), and five synced skills (docs,
docx, pdf, pptx, xlsx), disclosed as Stephen chose (option A, 2026-11-07).

Files copied from `~/slice-proof/run-2-c1/` (sha256 of the originals; `before.json` and `after.json` stored gzipped):

    79ae28c86bfed4745625f1567fec13b46ba243f4bc4edb1b1d91ac40df134949  run-2-c1/results.json
    cca5467ee16d4a2b46819bddbff069affef013fbb7627b5a6a790ebbe5300b33  run-2-c1/out/ConflictView.tsx
    900e174584c81dbc3c8a734728ecef3f24aaa760ea6c2e2e17f28052dd7e82a8  run-2-c1/out/migration.sql
    ce3c555d31c74eff4a975469cd8ac00d469a842534cb6dc30baf831bc7e147c8  run-2-c1/out/route.ts
    267b023061305a176142dc51757ec3ce20fc73bdda0c7de7e0a6233d52e1a43c  run-2-c1/obs/after.json
    436993c82c32c651c5957af31cc18b239e42a3abdc1fed5a8a6dfae5c0e85ccf  run-2-c1/obs/agent-version.txt
    a79e9828dddd1b258461e10088fe56b2ff194e75c85a253f82a4e43bbd6ed9c8  run-2-c1/obs/before.json
    d9d2bf9911ae77abf0c7b998e77dbfdc4fa25fd242d0a252bf5f53e831ff38da  run-2-c1/obs/before.sha256
    2266957ed9a639bd7264d714bfa798a961510bf2e50695c668ab8fc0c3f4e906  run-2-c1/obs/node-version.txt
