# The stops of guard.py (staging push of 0174 to 0239)

A stop prints two lines and the program ends with exit 3. The first line is `STOP Snn:` and the reason. The second line starts with `STAGING:` and says if this run wrote to staging. The guard repairs nothing. Stop there, keep the output, and report it to Stephen (DEC-464). Correct the cause. Never change a check to pass it: a changed guard needs a new review and a new hash.

| Stop | What the operator sees | What it means and what to do | Staging |
|---|---|---|---|
| S01 | the mode must be one of ... | A wrong mode name. Read command.txt. | no write |
| S02 | the shell has database or TLS variables: ... | Unset them, or use a new shell. The values are not printed. | no write |
| S03 | commit ... is not on origin/main | The pull request is not merged, or the step merge-check did not run. | no write |
| S04 | origin/main has two migrations with the number ..., or a gap | The numbers on main are wrong. Give the files their right numbers on main first. | no write |
| S05 | origin/main and commit ... do not have the same files: ... | A migration changed on main after the pinned commit. Renew the pins and the review. | no write |
| S06 | the worktree, the branch, the tree of app/ or a file in app/ is not as pinned, or the run worktree has an env file | Make the run worktree again with command.txt. Never copy an env file into it. | no write |
| S07 | the local migrations are not exactly 0001 to 0239 with the pinned names | A file is missing, extra or renamed. Compare with make_pins.py. | no write |
| S08 | the SHA-256 of ... is not the pinned one | A migration changed. Find out who changed it. | no write |
| S09 | the CA file, config.toml or the Supabase CLI is not the pinned one | For the CLI: an update changed it. A new version needs new pins and a review. | no write |
| S10 | the packages are not installed | Run the step "once". | no write |
| S11 | a snapshot, a trigger, the forbidden privileges or the harness rows are not as pinned | A pin of the guard is wrong for this commit. Renew the pins and the review. | no write |
| S12 | env file missing or a link, or not exactly one STAGING_DATABASE_URL line | Stephen corrects the env file. The guard prints no line of it. | no write |
| S13 | STAGING_DATABASE_URL is not the session pooler of the staging project; no connection was made | The address names another project, host, port or database, or has no password. Stephen corrects it. | no write |
| S14 | staging does not hold exactly 0001 to 0173. Versions, latest, missing, not expected | Staging is behind, ahead or has a gap. After a failed push this is normal. A new "before" number needs new pins and a review. | no write |
| S15 | not "before": and the reasons (schema, grant, trigger, owner, GOD record, rows), or the read failed | Staging changed after its last read, or the connection dropped. For a dropped connection, run the mode again. For another reason, find who changed staging. A live GOD holding of a holder who is not admitted and is not a current identity: no migration ends it, and a new admission of the holder would give GOD back. Report it. To end it writes a GOD record entry, so the guard then needs new pins and a review. | no write |
| S16 | the dry run lists ... files | The CLI would push other files. Do not push. | no write |
| S17 | PUSH FAILED, the list after it, and the error of the file | The CLI applies each file in its own transaction. The files before the failed one stay, nothing of the failed file stays. If the connection dropped, the last file can be applied or not. Run the mode list. Correct the file with a decision of the coordinator, then a new guard for the rest. | the push started |
| S18 | staging does not hold exactly 0001 to 0239 | In the mode push: not all files are applied, see S17. In another mode: the push did not run, or only a part of it is applied. Run the mode list. | read the STAGING line |
| S19 | not "fresh" or not "tested": and the reasons | All files are applied, but the schema, a grant, the GOD record or a row is not as the repository says. Do not run the suite. Report it before any other step. The read can also fail because the connection dropped: run the mode list, then postcheck. Never push again. | read the STAGING line |
| S20 | the command failed, readonly-checks.mjs failed, or service_role can get a forbidden privilege | The connection dropped: if the STAGING line says that the push started or ended, run the mode list, then postcheck, and never push again. Else run the mode again. Another reason in the mode readonly: a privilege is wrong. Report it as a security finding. | read the STAGING line |
| S21 | failed test files: ... | A test failed. The push stays: nothing is rolled back. The guard still reads the state after the suite. Report the failed files to Stephen (DEC-587). A dropped connection (item staging-econnreset) allows a new run; the record names both runs. | the suite wrote test rows |
| S22 | the suite wrote no report, or the report does not name each test file once | The suite stopped early. Read the end of the output, then run it again. | the suite can have written test rows |

`STOPPED WITHOUT A STOP CODE` means that a person interrupted the run or that the guard itself has a fault. The `STAGING:` line and the error follow it. If the push started, run the mode `list` before any other step. The signals of Ctrl-C, `kill` and a closed terminal end the run this way, and the guard then ends the program that it started. `kill -9` prints nothing and does not end that program: look for it with `pgrep -fl wt-staging-0239` and `pgrep -fl 'supabase db push'` before any other step.

There is no way back to 0173: the repository has no reverse migrations, and this push makes no backup (DEC-588). The outputs of `dry-run` are the record of the state before. Staging holds test data only.

After the push and before the first test file, SDD is not entitled on staging ("fresh"). The first test file installs the entitlement of the test harness ("tested", DEC-571). These rows stay.
