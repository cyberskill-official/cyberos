# T-MERGE01-16 read results and Stephen's answers (2026-12-12 22:1x +0700)

Read file: scratchpad/m16/stephen-read-m16.txt (Stephen ran stephen-read-m16.sh as zintaen).

- T16-Q1: org and cyberos actions/permissions/workflow: default_workflow_permissions read, can_approve_pull_request_reviews false. Already off; read-back only.
- T16-Q2 = A: environments copilot, Preview, Production: 0 secrets each, no protection rules, deployment_branch_policy null. Nothing to remove; read-back only.
- T16-Q3 = A: teams sdd-release (bypass of 26925953) and kit-release (bypass of 24803762) have one member each: zintaen. cyberskill-agent in neither; read-back only.
- T16-Q4 = A: App cyberskill-commit-identity (app_id 5795040) permissions members: read only; read-back only.
- T16-Q5: cyberos OIDC sub: use_default true, prefix repo:cyberskill-official/cyberos; org has no custom template (404). Stephen answered: no cloud trust (AWS, GCP, Azure) accepts a cyberos token. Read-back only; closed.
- New finding (outside T-MERGE01-16 text): third-party Apps installed on all repositories with wide write permissions (antigravity-for-github: administration, secrets, workflows write; vercel and cloudflare-workers-and-pages: administration write; several others workflows write). Stephen answered: open item app-permissions-review, handle in the next SDD-MERGE-01 revision; no change today.
