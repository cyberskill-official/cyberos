# Slice proof: Gate 2 subject (T-SOURCE01-03, T-SOURCE01-04)

Drafted by the implementer for Stephen's verdict; the verdict itself is recorded by an analyst in
`sdd/records/decisions.md` (C-35). The slice and its exit conditions are architecture §8 (approved at Gate 1, DEC-229).
Everything below cites files in this folder; every pass was re-checked against the contract by the implementer.

## The exact output judged

| Run | Exit condition | Recipe, contract | Route, model | Output (repository, commit) | Checks | Manifest (sha256) |
|---|---|---|---|---|---|---|
| 1 | clean regeneration | gen-draft-v1, `contract-gen-draft-v1.r7.approved.json` 57cfd9b3 | C, claude-opus-5-5 | `slice-proof-run-1-c4` 78516fd9 | 5 of 5 | `run-1/run-1-c4/manifest.json` f9d443f0 |
| 2 | upstream repair survives regeneration | gen-draft-v2, `contract-gen-draft-v2.r7.approved.json` 7675bcdd | C, claude-opus-5-5 | `slice-proof-run-2-c1` ec7079d8 | 5 of 5 | `run-2/run-2-c1/manifest.json` 43a81356 |
| 3 | handoff to another model, same checks | gen-draft-v2, the same contract as run 2 | D, claude-sonnet-5-5 | `slice-proof-run-3-d1` 76390dee | 5 of 5 | `run-3/run-3-d1/manifest.json` 095892eb |

The output of each run is the three files under its `out/` (migration.sql, route.ts, ConflictView.tsx), with the
hashes in its manifest's `output_hashes`; the same files are copied beside the manifest. The repositories are private
under cyberskill-official and stay as they are. The deciding checks ran from the repository at 4545a241 (PR #461); their
harness hashes equal the contract's.

## Exit conditions (architecture §8)

| Condition | Evidence | Met |
|---|---|---|
| Clean regeneration passes all deciding checks | run 1 | yes |
| An upstream repair survives regeneration | run 2: the conflict-message rule changed in the recipe (gen-draft-v2, DEC-214); the output shows the new message and passes the same checks, which also fail the old message | yes |
| A handoff between two models within bounds passes the same checks | run 3, another model (Sonnet 5.5) on the same contract digest as run 2 | yes, see disclosure 3 |
| Manifests and isolation observations retained | the three `manifest.json` and each run's `obs/` (before/after gzipped) | yes |
| Gate 2 verdict on the exact output | this subject | your verdict |
| Patches and mismatched proofs rejected (AC-33, T-SOURCE01-04) | the Gate 2 condition AC-42, `app/tests/gate2.test.ts` "in scope, refused: … a proof for another configuration or output; a code-only patch" (SDD-EVID-01, merged) | by the product's tests, not by a run |
| Next bounded expansion named | architecture §8: package readiness + Gate 1 transition | named, not started |

## Disclosures for the verdict

1. **Synced claude.ai content in the cloud session.** §8 defines cloud isolation as no skills, MCP or rules beyond the
   pinned `.claude/settings.json`. In all three runs the session's home held one synced plugin
   (cowork-plugin-management, skills only, no MCP), which stayed after you switched it off, and five synced skills
   (docs, docx, pdf, pptx, xlsx). The ten plugins and seven MCP configurations of the earlier attempts were gone. Whether
   a session used any of them is not observable here; the session transcripts are at the URLs in the manifests.
2. **The contract changed twice after outputs were seen**, never its checks: r6 fixed the harness's own observation
   script (attempt 14 never generated), and r7 added one recipe sentence after attempts 15 and 16 failed only the schema
   probe (DEC-230). Run 1 passed on attempt 17; attempts 1 to 13 (local routes) and 14 to 16 stay recorded as failed.
3. **Run 3's model.** The workspace pinned claude-sonnet-5-5 and you read Sonnet 5.5 in the session, but the output
   commit's co-author line names Opus 5.5. The model actually served is not observable to the harness; the manifest
   records all three facts.
4. **Run 3 read part of `smoke.mjs`** (the workspace's load check, pinned in the contract, not a deciding check),
   outside PROMPT.md's "read only /work/inputs" rule, by the session's own report.
5. **Agent version** is recorded per run, not pinned: Claude Code 2.1.319 in all three runs (2.1.318 in attempt 15).
6. Behaviour is compared, not bytes (REQ-SRC-05): the three outputs differ from each other and all pass.

## Your options

- **Accept**: the three exact outputs prove the slice; T-SOURCE01-03 and -04 can close once the verdict is recorded
  and the next expansion is scheduled.
- **Accept with conditions**: for example, accept and require that the next expansion runs with no synced content in
  the session (disclosure 1) or with a record of the served model (disclosure 3).
- **Reject**: name the condition not met (for example disclosure 1 as an isolation breach) and the rerun that would
  meet it.
