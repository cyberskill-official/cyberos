# Ruleset 27135947 and the agent-token reads for T-MERGE01-16 (2026-12-12)

## Ruleset 27135947 (owners-only-workflow-changes)

File: `readback-27135947-1140.txt` in this folder. It is a byte copy of the output that Stephen saved from his terminal (account zintaen) on 2026-12-12 at 11:40 +07. SHA-256 ef3f95e10dac4ca1bfb9c01fb609eaf5df26dc4124dc04b4faf0403ad4ca7a46. It holds no token or other secret.

Commands, as the coordinator reports them:

```
gh api orgs/cyberskill-official/rulesets/27135947 --jq '{id,name,target,source_type,enforcement,updated_at,bypass_actors,conditions,rules:[.rules[]|{type,parameters}]}'
gh api orgs/cyberskill-official/rulesets/27135947/history --jq '.[]|[.version_id,.actor.id,.updated_at]|@tsv'
```

What it shows:

- An organization ruleset with the target `push`. Enforcement is active. The condition includes `~ALL` repositories and excludes none.
- One rule, `file_path_restriction`, on `.github/workflows/**`, `.github/actions/**`, `.github/CODEOWNERS`, `CODEOWNERS` and `docs/CODEOWNERS`.
- One bypass actor: `OrganizationAdmin`, mode `always`.
- One version, 57511500, by user 339043721, on 2026-11-12 at 23:29:25 +07. The ruleset has not changed since.

This section tells to which repositories the ruleset applies. GitHub Docs say that a push ruleset blocks pushes "to a private or internal repository and that repository's entire fork network" (about-rulesets, "Push rulesets"; creating-rulesets-for-repositories-in-your-organization: "You can create a push ruleset for private or internal repositories in your organization"). The docs do not say what a push ruleset that targets all repositories does in a public repository. Agent-token reads of 2026-12-12 (`agent-token-reads-1143.txt` for the visibility of both repositories and for cyberos; `../rule-insights-dotgithub/2026-12-12-readback-0209.md` for the rulesets of `.github`):

- `cyberskill-official/cyberos` and `cyberskill-official/.github` are both public.
- 27135947 is not in the rulesets list (`includes_parents=true`) of either repository. The repository endpoint gives HTTP 404 for it.
- `.github` became public on 2026-12-05 (DEC-390). The four rule suites of 2026-11-17 that bypassed 27135947 (02:09 read-back; PRG-3432, PRG-3440) are from a time when that repository was private or internal (less visible than cyberos; DEC-390).

So, from the docs and these reads, 27135947 does not stop a push to these two repositories while they are public. It is not a second reason, next to DEC-440, that stops the agent account from pushing a workflow change today. The read-back of T-MERGE01-18 (a push of a workflow change to a test branch by the agent account) can pass while `cyberskill-official/cyberos` is public. If that repository becomes private or internal, 27135947 refuses each push that changes those paths by an account that is not an organization owner. Then that read-back cannot pass, and the agent cannot push its own workflow changes after DEC-440 ends. This is an inference from the docs. A direct read can test it. On 2026-12-11, after `.github` became public, six bypass merges on its `main` changed paths that 27135947 restricts (rule suites and pull requests: `../rule-insights-dotgithub/2026-12-12-classification.md`; changed files: `dotgithub-merge-files-1213.txt` in this folder, agent-token read of 2026-12-12 12:13 +07):

- rule suites 5736780984 (#21) and 5741065617 (#26): `CODEOWNERS`;
- rule suites 5737772929 (#22) and 5737865997 (#24): `.github/workflows/sync-org-standards-plugin.yml`;
- rule suite 5738039640 (#23): `gate.yml` and `review-evidence.yml`;
- rule suite 5738831490 (#25): `commit-identity.yml`.

The `rule_evaluations` of these rule suites show whether GitHub evaluated 27135947 there. The agent token gets HTTP 403 on them, so Stephen's read script (`stephen-read-m16.sh` in this folder, part 7) reads them.

The change that the approved texts need (item ruleset-27135947-texts): plan section 31 item 4 and ADR-007 Decision 10 name the organization rulesets that apply to `main` of the `.github` repository. If the inference holds, they are correct today. The next revision adds one sentence that names 27135947, says that it applies only while a repository is private or internal, and gives the risk for T-MERGE01-18 if cyberos becomes private. If Stephen's read shows that 27135947 applies to public repositories, the texts miss it, and T-MERGE01-18 cannot pass while 27135947 applies to cyberos.

## Agent-token reads for T-MERGE01-16 (2026-12-12 11:43 to 11:44 +07)

File: `agent-token-reads-1143.txt` in this folder: each command, its time and its full output. The token is the token of `cyberskill-agent` (write role on cyberos). The file holds no secret value. The secret-list calls gave HTTP 403.

Read:

- The rulesets of cyberos with their source (`includes_parents=true`): five organization rulesets (27043586, 27176482, 27433105, 27428207, 27176481) and five repository rulesets (24664780, 24409527, 24803762, 24664981, 26925953).
- The rules on `impl/first-wave` and their rulesets.
- The environments of cyberos and their branch policies. `copilot`, `Preview` and `Production` have no deployment branch policy and no protection rule. `kit-release` and `release` have custom branch policies.
- The tag rulesets `protect-sdd-release-tags` (26925953, `refs/tags/sdd-v*`) and `protect-kit-release-tags` (24803762, `refs/tags/kit-v*`): rules creation, update and deletion, enforcement active. The token cannot read their bypass actors (`bypass_actors` null).
- The copy under `sdd/required-workflows/` on `impl/first-wave` has the same blob SHAs as the files in `.github/workflows/` on `main` of the `.github` repository: `gate.yml` 9059cc7fe7804dae3ea3ca6ea1c2bdd20522c7e4 and `review-evidence.yml` 2918168921b405c10452764064f30052931bd34e.

Not readable by the agent token (HTTP 403): the Actions workflow permissions of the organization and of cyberos (`can_approve_pull_request_reviews`), the Actions permissions of cyberos, the repository, organization and environment secrets, the repository variables, the organization rulesets, the App installations, the teams, the organization membership of the agent, and the rule suites of cyberos. The organization plan reads as null.

From the workflow files of cyberos at 107ee41fb: only `kit-release.yml` (environment `kit-release`) and `sdd-release.yml` (environment `release`) name an environment. No workflow asks for `id-token`. This describes only the workflow files. It does not read the cloud identity trusts. Each cloud account holds its own trusts. A branch workflow of any writer can ask for `id-token`. The required `commit-identity.yml` of the `.github` repository (blob 8cefad407eff290b058138a877ef93ffaf8166da) says that its App `cyberskill-commit-identity` has "Members: read only" and asks for `permission-members: read`.

## Stephen's read of 2026-12-12 22:08 +07 and his answers (DEC-501)

Files in this folder:

- `stephen-read-m16-2209-redacted.txt`: the output of `stephen-read-m16.sh`, run by Stephen as zintaen on 2026-12-12 from 22:08:39 to about 22:09 +07, with two changes: the name of a client repository (the repository of five selected organization secrets) becomes `[client repository, name redacted]`, and two team names that hold a client name become `[team name redacted]` (their team ids stay). SHA-256 of this copy aed06f5651d6801a12d6db7b63df1328f4371266a503170c7834146bfbcc9a80 before the gitleaks redaction of 2026-12-13 (next section), 6ba42982c10fdb1f4b4ab6df52227d152be8b26b02181982b16775383e6f3f87 after it. Since 2026-12-13 there is a third change: the secret names of the gitleaks redaction (next section). The unredacted output stays outside the repository, with its hash. It holds no secret value or token.
- `answers-2216.md`: the read results and Stephen's answers as the coordinator relayed them. SHA-256 2fa9fe3b0f9bf54cfc5043acd0ee53ffabe4d9a90a2e3442388f9d05ccbf7af5. Its T16-Q5 line says "Read-back only"; the read shows only the default subject claim, so the records treat T16-Q5 as Stephen's statement (DEC-501).

What the read shows:

- T16-Q1: "Allow GitHub Actions to create and approve pull requests" is already off at organization level and at cyberos level (`can_approve_pull_request_reviews` false). A read-back only.
- T16-Q2: the environments copilot, Preview and Production have 0 secrets each, no protection rule and no branch policy. Nothing to remove. A read-back only.
- T16-Q3: the teams sdd-release (bypass of ruleset 26925953) and kit-release (bypass of ruleset 24803762) each hold one member, zintaen. cyberskill-agent is in neither. A read-back only.
- T16-Q4: the App cyberskill-commit-identity (app_id 5795040) has the permission Members: read only. A read-back only.
- The organization's plan: Team, 13 seats, 12 filled.
- The secrets that a branch workflow of cyberos can read: no repository secret; the organization secrets `COMMIT_IDENTITY_APP_KEY`, `PLUGINS_SYNC_APP_ID` and `PLUGINS_SYNC_APP_PRIVATE_KEY`, each with the visibility "all". Plan section 31 "Required workflows" item 6 of plan v0.42 names only the first as an organization secret that stays readable, and gives no rule for the others. The App cyberskill-plugins-sync is on all repositories with contents, actions and pull_requests write. Q31 of the v0.29 manifest asks Stephen about the two plugins-sync secrets.
- Ruleset 27135947: it is in no rule evaluation of the six `.github` rule suites (5736780984, 5737772929, 5737865997, 5738039640, 5738831490, 5741065617), although each of those merges changed a path that it restricts, and it is in no ruleset list of cyberos (`targets=branch,tag,push`, `includes_parents=true`). GitHub evaluated it on 2026-11-17 (PRG-3440). So the read supports the inference of PRG-3444: while both repositories are public, 27135947 does not apply to them.
- T16-Q5: the cyberos OIDC subject claim is the default (`use_default` true, prefix `repo:cyberskill-official/cyberos`); the organization has no custom template (HTTP 404). Stephen states that no cloud trust (AWS, GCP or Azure) accepts a cyberos token. Closed.
- New item, outside the text of T-MERGE01-16: the organization has third-party Apps on all repositories of the organization with wide write permissions (for example antigravity-for-github: administration, secrets and workflows write; vercel and cloudflare-workers-and-pages: administration write; several others: workflows write). Stephen's answer: open item app-permissions-review, for the next revision of SDD-MERGE-01; no change today.

## Gitleaks redaction of 2026-12-13 (DEC-504)

What changed: in `stephen-read-m16-2209-redacted.txt`, and in the commits where the read has the name `stephen-read-m16-2209.txt`, each command `--jq {secret:"<name>",...}` now reads `--jq {secret:"[name as in the path]",...}`, and each output field `"secret":"<name>"` now reads `"secret":"[name as in the command above]"`. The name of each secret stays in the API path of the same command, so the read still shows which secret each line is about. Five commands changed, 10 lines. These 10 lines now differ from the output of `stephen-read-m16.sh` also in the secret name.

Why: the `gitleaks git` scan of the CI step (.github/gitleaks.toml, as sdd-gate.yml runs it) reported rule generic-api-key on two of these lines, because a name after `secret` looks like a key to the rule. The lines hold names only, no secret value; the findings are false positives. The same scan reported three more false positives in sdd/records/standing.md (an item name that ends in "secrets", then "PRG-3452" and a comma before the next item name), where the comma became a semicolon. CI fails on any finding. An allow-list for these false positives would need a change to .github/gitleaks.toml in its own pull request. The coordinator reports that Stephen allowed a signed rebuild with these text changes instead (DEC-504; whether he weighed the allow-list is not in the relay). After it, the `git` scan finds 0. The commit-object scan of the same step still finds one match, in the message of commit ef51d88c5 (PRG-3451), which the rebuild kept (open item rev029-gitleaks-message, PRG-3559). The third signed rebuild changes that message (DEC-506), and both scans then find 0. Evidence: evidence/ops/rev029-rebuild-2026-12-13/readback-signed-2026-12-13.txt.
