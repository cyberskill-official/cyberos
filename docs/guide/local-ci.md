# Guide — checking a change locally before pushing

GitHub runs the `sdd gate` workflow on every pull request and on every merge into `impl/first-wave`; its `gate` job is the required check, and only GitHub can report it. Rehearsing locally saves paid minutes on runs that would fail. Two ways (Stephen's choice B, 2026-10-04):

## 1. `sdd/tools/precheck.sh` — fast, no Docker (use this by default)

```sh
sdd/tools/precheck.sh                  # the gate's checks; the script prints each step (see its header)
sdd/tools/precheck.sh --skip-app       # records-only change
sdd/tools/precheck.sh --allow-partial  # run without Semgrep or gitleaks; the result says "partial"
```

On a new machine run `sdd/tools/setup_scanners.sh` once: it installs the gate's exact semgrep and gitleaks into `~/.cache/sdd` (a gitleaks download must match the SHA-256 pinned in the script for its platform, the gate's own pin on linux x64; a platform without a pin is refused; a cached tool counts only if it runs at the pinned version), and precheck finds them there without any PATH change.

Tests run on in-process PGlite: the script clears `STAGING_DATABASE_URL`, so it never touches the staging branch. Semgrep and gitleaks are checked first, against the versions the gate pins in `.github/workflows/sdd-gate.yml` (`pipx install semgrep==<SEMGREP_VERSION>`; gitleaks `<GITLEAKS_VERSION>`): one that is installed but cannot run, or is another version, fails; one that is missing stops the script with exit 2 before anything runs. `--allow-partial` runs the rest and ends with "precheck passed (partial: ...)"; the gate still runs both scanners on GitHub. The script runs the tool tests once, on your `python3`; the gate also runs them on Python 3.10 (`python3.10 -m unittest <the same modules>` rehearses that).

## 2. `act` — run the workflow file itself in Docker (when the workflow changes)

The workflow has seven jobs: `governed-paths`, then `secret-preflight`, then `app`, `records`, `tools-py310` and `semgrep` in parallel, then `gate`, which needs all six and passes only when each reported success. Use act for what precheck cannot show: the YAML, the job graph, the actions' runtime and the artifact upload. It does not make the Python tests any faster.

Setup once: a running Docker daemon (Docker Desktop or OrbStack) and `brew install act`. The repository's `.actrc` maps the `ubuntu-24.04` runner to the `catthehacker/ubuntu:act-24.04` image (a large first download, not a full GitHub-hosted VM), stores artifacts under `/tmp/act-artifacts` and runs amd64 containers on Apple silicon (emulated, so slower). act does not follow the Docker context: with OrbStack, set `DOCKER_HOST` to its socket (`DOCKER_HOST=unix://$HOME/.orbstack/run/docker.sock`).

The governed-paths job fails closed without a readable base commit, and act's default event has none, so give it an event file with the real base and head (do not loosen the check for the emulator). For a pull request, from the branch's head:

```sh
base="$(git merge-base origin/impl/first-wave HEAD)"
printf '{"pull_request":{"number":1,"title":"<the pull request title, with [gate-change] if the change needs it>","base":{"sha":"%s"},"head":{"sha":"%s"}}}\n' \
  "$base" "$(git rev-parse HEAD)" > /tmp/act-pr.json
act pull_request -W .github/workflows/sdd-gate.yml -e /tmp/act-pr.json --env-file /dev/null --secret-file /dev/null
```

For a push, the event names the commit before it: `{"before":"<sha>","after":"<sha>"}` with `act push`. Always pass `-W .github/workflows/sdd-gate.yml`: the review-evidence workflows read live pull-request reviews through GitHub's API and cannot be rehearsed. `-j <job>` runs that job together with every job it needs, so `-j gate` runs all seven and `-j records` runs governed-paths, secret-preflight and records.

Notes: act reports nothing to GitHub, and it proves nothing about the ruleset, code owners, review-evidence or how GitHub treats a skipped or cancelled job; the required check still runs there. Leave act in its default mode, which copies the workspace into the container (no `--bind`); the workflow needs no Docker socket inside. Never put staging or production credentials into act's environment, a `.env` or a `.secrets` file: the workflow needs no secrets and no database (the app tests run on PGlite). Unverified: no act run of this workflow has been recorded (nor these commands), act runs the pinned v7 actions on the image's own Node runtime, and act documents artifact support for `upload-artifact` v3 and v4 while the gate pins v7, so whether the Vitest report uploads under act is unknown until a local run shows it; do not change the pinned action for act's sake.
