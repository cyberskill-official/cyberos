# GitHub App installations of the organization: the reads of 2026-12-26 (DEC-601, DEC-619)

Each read is the list of the Apps installed on the organization cyberskill-official, by `gh api --paginate "orgs/cyberskill-official/installations?per_page=100"`, as zintaen. Only the App name and the repository selection are copied here. The column suspended_at was empty for every entry in each read. The entry without a name is an installation that the API returns with no fields; it is not identified.

## Read 1: before the changes, 02:13 +07 (23 entries)

The list that DEC-601 asked for (app-permissions-list), read by the analyst's script that Stephen ran. Permissions and repository names are not copied.

| App | Repositories |
|---|---|
| vercel | all |
| (no name, no fields) | - |
| devin-ai-integration | all |
| supabase | all |
| chatgpt-codex-connector | all |
| warp-factories | all |
| posthog | all |
| okara-coding-agent | all |
| cloudflare-workers-and-pages | all |
| aikido-security | all |
| aikido-pr-checks | all |
| aikido-issues | all |
| aikido-autofix | all |
| cursor | all |
| google-labs-stitch | all |
| claude | all |
| meta-muse-ai | all |
| blacksmith-sh | selected |
| strix-security | all |
| antigravity-for-github | all |
| cyberskill-commit-identity | selected |
| cs-team-portal-app | all |
| cyberskill-plugins-sync | all |

## Read 2: after the first removals, pasted by Stephen at 12:10:04 +07 (10 entries)

| App | Repositories |
|---|---|
| vercel | all |
| (no name, no fields) | - |
| supabase | all |
| cloudflare-workers-and-pages | all |
| google-labs-stitch | all |
| claude | all |
| blacksmith-sh | selected |
| cyberskill-commit-identity | selected |
| cs-team-portal-app | all |
| cyberskill-plugins-sync | all |

Then the coordinator asked for three more groups of changes: suspend supabase, cloudflare-workers-and-pages, google-labs-stitch, blacksmith-sh and cs-team-portal-app if nobody uses them; limit vercel, cyberskill-plugins-sync and claude to selected repositories; identify the entry without a name. Its full text is in the coordinator session transcript; it is not copied here because it names repositories other than cyberos.

## Read 3: pasted by Stephen at 12:14:06 +07 with the words "tôi nghĩ vầy là ổn" (7 entries)

| App | Repositories |
|---|---|
| vercel | all |
| (no name, no fields) | - |
| cloudflare-workers-and-pages | all |
| claude | all |
| cyberskill-commit-identity | selected |
| cs-team-portal-app | all |
| cyberskill-plugins-sync | selected |

Compared with read 2: supabase, google-labs-stitch and blacksmith-sh are gone, and cyberskill-plugins-sync is on selected repositories. vercel, cloudflare-workers-and-pages, claude and cs-team-portal-app stay on all repositories, and the entry without a name stays. No workflow of cyberos names Blacksmith; the coordinator reports that the code search of the organization finds none either.
