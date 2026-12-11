DEC-490 read-back from Stephen's terminal (zintaen) 2026-12-11, output received 15:19 +07 (after PR #693 merged as 2eeef8cc51634bebea6a86e9d2a2d4842e37dbb3):
gh api -X PATCH repos/cyberskill-official/.github -F allow_squash_merge=false -F allow_rebase_merge=false --jq '{allow_merge_commit,allow_squash_merge,allow_rebase_merge}'
gh api repos/cyberskill-official/.github --jq '{allow_merge_commit,allow_squash_merge,allow_rebase_merge}'
{"allow_merge_commit": true, "allow_rebase_merge": false, "allow_squash_merge": false}
{"allow_merge_commit": true, "allow_rebase_merge": false, "allow_squash_merge": false}
