#!/usr/bin/env bash
# T-MERGE01-16 read-back, run by Stephen (zintaen, organization owner) from his terminal.
# It writes one file and prints its path. Every call returns names and settings only.
# The secret calls list secret names. GitHub does not return a secret value through these endpoints.
set -u
OUT=/private/tmp/claude-501/-Users-stephencheng-Projects-CyberSkill-cyberos/e197ff32-b5c0-482c-bbe0-decd559e6020/scratchpad/m16/stephen-read-m16.txt
O=cyberskill-official
R=cyberskill-official/cyberos
mkdir -p "$(dirname "$OUT")" || exit 1
run() { echo "## $(date '+%Y-%m-%d %H:%M:%S %z')"; echo "\$ gh api $*"; gh api "$@" 2>&1; echo "rc=$?"; echo; }
{
run user --jq '{login,id}'
# 1. Organization plan
run "orgs/$O" --jq '{plan:.plan.name,seats:.plan.seats,filled_seats:.plan.filled_seats}'
# 2. "Allow GitHub Actions to create and approve pull requests" (organization and cyberos)
run "orgs/$O/actions/permissions/workflow"
run "repos/$R/actions/permissions/workflow"
# 3. Secrets that a branch workflow of cyberos can read (names only)
run "repos/$R/actions/secrets?per_page=100" --jq '{total_count,names:[.secrets[].name]}'
run "repos/$R/actions/organization-secrets?per_page=100" --jq '{total_count,names:[.secrets[].name]}'
run "orgs/$O/actions/secrets?per_page=100" --jq '{total_count,secrets:[.secrets[]|{name,visibility}]}'
secrets=$(gh api "orgs/$O/actions/secrets?per_page=100" --jq '.secrets[]|select(.visibility=="selected")|.name' 2>/dev/null) || secrets=
for s in $secrets; do
  run "orgs/$O/actions/secrets/$s/repositories?per_page=100" --jq "{secret:\"$s\",total_count,repositories:[.repositories[].full_name]}"
done
for e in copilot Preview Production kit-release release; do
  run "repos/$R/environments/$e" --jq '{name,deployment_branch_policy,protection_rules}'
  run "repos/$R/environments/$e/secrets?per_page=100" --jq '{total_count,names:[.secrets[].name]}'
  run "repos/$R/environments/$e/deployment-branch-policies" --jq '[.branch_policies[]|{name,type}]'
done
# 4. Tag rulesets and their bypass teams; members of each bypass team
for id in 26925953 24803762; do
  run "repos/$R/rulesets/$id" --jq '{id,name,conditions,bypass_actors}'
done
run "orgs/$O/teams?per_page=100" --jq '.[]|[.id,.slug]|@tsv'
a=$(gh api "repos/$R/rulesets/26925953" --jq '.bypass_actors[]?|select(.actor_type=="Team")|.actor_id' 2>/dev/null) || a=
b=$(gh api "repos/$R/rulesets/24803762" --jq '.bypass_actors[]?|select(.actor_type=="Team")|.actor_id' 2>/dev/null) || b=
for t in $a $b; do
  slug=$(gh api "orgs/$O/teams?per_page=100" --jq ".[]|select(.id==$t)|.slug" 2>/dev/null) || slug=
  [ -n "$slug" ] || continue
  run "orgs/$O/teams/$slug/members?per_page=100" --jq "{team:\"$slug\",members:[.[].login]}"
done
# 5. App of COMMIT_IDENTITY_APP_KEY (cyberskill-commit-identity): installation permissions
run "orgs/$O/installations?per_page=100" --jq '.installations[]|{app_slug,app_id,repository_selection,permissions}'
# 6. OIDC: subject claim templates (Stephen reads the cloud side in each cloud console, as part 8 says)
run "orgs/$O/actions/oidc/customization/sub"
run "repos/$R/actions/oidc/customization/sub"
# 7. Push rulesets seen by an owner on cyberos (does 27135947 apply to this public repository?)
#    and the rule evaluations of the .github bypass merges of 2026-12-11 that changed paths 27135947 restricts
for id in 5736780984 5737772929 5737865997 5738039640 5738831490 5741065617; do
  run "repos/$O/.github/rulesets/rule-suites/$id" --jq '{id,ref,after_sha,result,rule_evaluations}'
done
run "repos/$R/rulesets?includes_parents=true&targets=branch,tag,push&per_page=100" --jq '.[]|[.id,.name,.target,.source_type,.enforcement]|@tsv'
} > "$OUT" 2>&1 || { echo "not written: $OUT"; exit 1; }
echo "written: $OUT"
# 8. Cloud identity trusts (OIDC). The GitHub API cannot read them.
#    Check each cloud account that CyberSkill uses (for example Vercel, Supabase, Google Cloud, AWS).
#    Find each identity provider or trust policy that accepts tokens from token.actions.githubusercontent.com.
#    Record if it can accept a token of cyberskill-official/cyberos.
#    It can when it has an exact subject, a wildcard (for example repo:cyberskill-official/*),
#    a condition on repository_owner only, or no subject condition.
#    Write the answer (account, result) at the end of the output file.
