# Guide — checking a change locally before pushing

GitHub runs the `sdd gate` workflow on every pull request and on every merge into `impl/first-wave`; its `gate` job is the required check, and only GitHub can report it. Rehearsing locally saves paid minutes on runs that would fail. Two ways (Stephen's choice B, 2026-10-04):

## 1. `sdd/tools/precheck.sh` — fast, no Docker (use this by default)

```sh
sdd/tools/precheck.sh                  # backup files, governed paths, records check, docs check, stored reports, tool tests, audit, ESLint, schema snapshot, Semgrep, secret scan, typecheck + tests
sdd/tools/precheck.sh --skip-app       # records-only change
sdd/tools/precheck.sh --allow-partial  # run without Semgrep or gitleaks; the result says "partial"
```

Tests run on in-process PGlite: the script clears `STAGING_DATABASE_URL`, so it never touches the staging branch. Semgrep and gitleaks are checked first, against the versions the gate pins in `.github/workflows/sdd-gate.yml` (`pipx install semgrep==<SEMGREP_VERSION>`; gitleaks `<GITLEAKS_VERSION>`): one that is installed but cannot run, or is another version, fails; one that is missing stops the script with exit 2 before anything runs. `--allow-partial` runs the rest and ends with "precheck passed (partial: ...)"; the gate still runs both scanners on GitHub.

## 2. `act` — run the workflow file itself in Docker (when the workflow changes)

Setup once: install Docker Desktop and start it; `brew install act`. The repository's `.actrc` maps the `ubuntu-24.04` runner to the `catthehacker/ubuntu:act-24.04` image (a large first download), stores artifacts under `/tmp/act-artifacts` and runs amd64 containers on Apple silicon.

```sh
act push -W .github/workflows/sdd-gate.yml            # both jobs, as on a merge
act pull_request -W .github/workflows/sdd-gate.yml -j gate   # the gate job alone
```

Notes: act reports nothing to GitHub — the required check still runs there. The `app` job decides whether the change touched `app/` by comparing with the event's base; under act there is usually no base, so it runs the app checks. Never put staging or production credentials into act's environment or a `.secrets` file: the workflow needs none.
