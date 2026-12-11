# Rule insights of the `.github` repository, reading of 2026-12-12 - classification

Reading: `2026-12-12.json` in this folder (SHA-256 84a10d75072f1407f80dc34e08716b64ce09ef9c3dfc9ce22b66836b21a8868d). Stephen ran it from his terminal (account zintaen). The coordinator received the output on 2026-12-12 at 01:13 +07. Command: `gh api --paginate --slurp "repos/cyberskill-official/.github/rulesets/rule-suites?rule_suite_result=bypass&time_period=month&per_page=100"`. One page, 11 rule suites. The file holds no token or other secret.

Rule (plan section 31 "Required workflows" item 4, DEC-491): a rule suite on `refs/heads/main` whose `after_sha` is the merge commit of a merged pull request, and whose `before_sha` is the first parent of that commit, is a bypass merge. Each other rule suite with the result `bypass` is a bypass outside a pull request. The agent token checked the parents with `gh api repos/cyberskill-official/.github/commits/<after_sha>` and the pull request with `gh api repos/cyberskill-official/.github/commits/<after_sha>/pulls` on 2026-12-12. The commands and their output, read again at 01:33 +07, are in 2026-12-12-commits-0133.txt in this folder.

Window: `time_period` `month`. The earliest rule suite is 2026-11-17 10:58:44 +07. This is the first reading. The reading before it is the change of the mode at 2026-12-11 12:26:34 +07 (version 62187106). That is less than 28 days before. So no gap item opens.

| Rule suite id | Pushed at (+07) | Actor | Ref | before_sha | after_sha | Parents of after_sha | Pull request (merge_commit_sha) | Class |
|---|---|---|---|---|---|---|---|---|
| 5736780984 | 2026-12-11 11:21:17 | zintaen | refs/heads/main | fe9bb2c83 | 0100db92d | fe9bb2c83, 28f6e6e18 | #21 (0100db92d) | bypass merge |
| 5737772929 | 2026-12-11 12:27:30 | zintaen | refs/heads/main | 0100db92d | b30430dbf | 0100db92d | #22 (b30430dbf), squash | bypass merge (squash, a miss of C-37, item dotgithub-squash-20-22-24) |
| 5737865997 | 2026-12-11 12:33:38 | zintaen | refs/heads/main | b30430dbf | 7b0a0c6fa | b30430dbf | #24 (7b0a0c6fa), squash | bypass merge (squash, a miss of C-37, item dotgithub-squash-20-22-24) |
| 5738039640 | 2026-12-11 12:44:59 | zintaen | refs/heads/main | 7b0a0c6fa | 514177115 | 7b0a0c6fa, 9ded8f05d | #23 (514177115) | bypass merge |
| 5738831490 | 2026-12-11 13:33:24 | zintaen | refs/heads/main | 514177115 | 6d1760b1a | 514177115, 4dacd12a3 | #25 (6d1760b1a) | bypass merge |
| 5740975944 | 2026-12-11 15:35:40 | zintaen | refs/heads/main | 6d1760b1a | 152027f15 | 6d1760b1a, da4b6fdee | #27 (152027f15) | bypass merge |
| 5741065617 | 2026-12-11 15:40:26 | zintaen | refs/heads/main | 152027f15 | d0e2bbd61 | 152027f15, 2ca442ac1 | #26 (d0e2bbd61) | bypass merge |
| 5166336769 | 2026-11-17 10:58:44 | Justin-CyberSkill | refs/heads/ci/commit-identity | 773847af3 | 7201f36af | 773847af3 | none; 7201f36af is not a merge commit | bypass outside a pull request |
| 5166798229 | 2026-11-17 11:28:23 | Justin-CyberSkill | refs/heads/ci/commit-identity-signed | 773847af3 | 9b8619812 | 773847af3 | none; 9b8619812 is a commit of #3 (merged as 014af53f1) | bypass outside a pull request |
| 5167193682 | 2026-11-17 11:54:02 | Justin-CyberSkill | refs/heads/ci/commit-identity-app | 014af53f1 | 33f42fde0 | 014af53f1 | none; 33f42fde0 is a commit of #4 (merged as debedd80d) | bypass outside a pull request |
| 5168385313 | 2026-11-17 13:08:51 | Justin-CyberSkill | refs/heads/ci/commit-identity-fix | debedd80d | 3899d017f | debedd80d | none; 3899d017f is a commit of #14 (merged as b40fbbed2) | bypass outside a pull request |

For #22 and #24 (squash merges), the merge commit has one parent, and `before_sha` is that parent. So the rule counts them as bypass merges.

The four rule suites of 2026-11-17 are pushes to branches that are not `main`. They came before ruleset 29248426 existed (created 2026-12-11 09:15:29 +07). The agent token cannot read which ruleset each one bypassed: `gh api repos/cyberskill-official/.github/rulesets/rule-suites/5166336769` gives HTTP 403 ("Resource not accessible by personal access token"; 2026-12-12-commits-0133.txt).

The six rulesets that apply to the `.github` repository today, read by the agent token on 2026-12-12 at about 01:15 +07 (evidence/ops/merge01-15-readback-2026-12-11/org-rulesets-conditions-2026-12-12-0114.txt):

- org-commit-identity (27433105) includes `refs/heads/main`, `refs/heads/staging` and `~DEFAULT_BRANCH`. It was last updated on 2026-12-11 at 13:54:39 +07. This update came after the last read-back of its rules and bypass list (step-a.txt, Stephen's terminal, 09:19 +07; PRG-3394). No record names it. Plan section 31 item 4 and T-MERGE01-15 say that `org-commit-identity` does not change. `.github` #25 changed commit-identity.yml at 13:33 +07 (PRG-3419). The agent token cannot read its bypass actors. Item org-commit-identity-1354 (PRG-3437) asks Stephen to read it back.
- org-require-signed-commits (27428207) includes `refs/heads/main`, `refs/heads/staging` and `~DEFAULT_BRANCH`. It was last updated on 2026-12-03.
- protect-long-lived-branches (27176481) includes `main` and other long-lived names, but no `ci/` name. It was last updated on 2026-12-03.
- baseline-default-branch (27043586) includes `~DEFAULT_BRANCH` only. It was last updated on 2026-12-03.
- lock-tags (27176482) applies to tags (`target` `tag`, include `~ALL`), not to branches (read at 01:27 +07, same evidence file). It was last updated on 2026-12-03.
- protect-dotgithub-main (29248426) includes `refs/heads/main` only (evidence/ops/merge01-15-readback-2026-12-11/ruleset-conditions-1610.txt). It was created on 2026-12-11.

So today no ruleset that applies to that repository includes `refs/heads/ci/*`. Their conditions on 2026-11-17 may have differed. Stephen can read each rule suite with `gh api repos/cyberskill-official/.github/rulesets/rule-suites/<id>`.
