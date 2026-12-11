Ruleset re-read from Stephen's terminal (zintaen) 2026-12-11 13:11 +07:
gh api repos/cyberskill-official/.github/rulesets/29248426 --jq '{updated_at,enforcement,bypass_actors,current_user_can_bypass}'
{"bypass_actors":[{"actor_id":null,"actor_type":"OrganizationAdmin","bypass_mode":"always"},{"actor_id":5,"actor_type":"RepositoryRole","bypass_mode":"always"},{"actor_id":9297971,"actor_type":"User","bypass_mode":"always"}],"current_user_can_bypass":"always","enforcement":"active","updated_at":"2026-12-11T12:26:34.429+07:00"}
The rules and conditions read by the agent token at 13:0x +07 are unchanged from a5. So the 12:26:34 edit changed the bypass mode of all three actors from pull_request to always. No decision row named it before.
Stephen's answers (AskUserQuestion, 2026-12-11 ~13:13-13:15 +07):
Q1 bypass mode now always vs C-37 v0.14 "For pull requests only": "Giu always, mo revision" = keep always and open revision v0.28.3 to change C-37 (Gate 1 needed); until then the ruleset differs from the approved text.
Q2 squash merges of .github #22 and #24 vs C-37 "Merge commits only": "Tat squash/rebase (Recommended)" = a decision row first, then Stephen turns off allow_squash_merge and allow_rebase_merge of the .github repository; #22 and #24 get read-back rows and one item; history is not rewritten.
