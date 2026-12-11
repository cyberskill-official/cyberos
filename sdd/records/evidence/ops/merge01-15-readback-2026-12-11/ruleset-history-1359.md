Ruleset history read from Stephen's terminal (zintaen) 2026-12-11 13:59 +07:
gh api repos/cyberskill-official/.github/rulesets/29248426/history --jq '.[] | [.version_id, .actor.type, .actor.id, .updated_at] | @tsv'
62187106	User	9297971	2026-12-11T12:26:34.671+07:00
62168862	User	9297971	2026-12-11T09:19:01.534+07:00
62168469	User	9297971	2026-12-11T09:15:29.269+07:00
Three versions only, all by User 9297971 (zintaen). The a5 read after 09:19:01 showed bypass_mode pull_request for all three actors; the 13:11 re-read shows always. Version 62187106 (12:26:34) is the only later version, so it made the change.
Stephen's answer on the scope of Merge commits only (about 13:30 +07), a separate fact from the history read above:
Stephen's answer (AskUserQuestion, 2026-12-11 ~13:30 +07): "Merge commits only" of C-37 applies to the .github repository too ("Co, ap dung cho .github (Recommended)"). So .github #20, #22 and #24 (squash merges after C-37 v0.14 came into force) are misses of C-37 v0.14, in one item; no spec-debt for DEC-490.
