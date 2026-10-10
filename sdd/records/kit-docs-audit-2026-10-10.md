---
id: REC-KIT-DOCS-001
kind: audit annex
status: living record, dated 2026-10-10
purpose: the findings of the audit of the SDD kit's shipped documentation against its installer, configuration, workflows and gate (PRG-735), and what was done with each
derives_from: PRG-735; an independent audit by a sub-agent at bc1fdf52, read only, with runs in throw-away copies
---

# Kit documentation audit, 2026-10-10

The audit compared what ships in a release (the tools, `sdd/tools/templates/`, the approval workflows and `docs/guide/kit.md`) with what the code does, by building an archive, installing it into fake projects, scaffolding them with `init` and `adopt`, and running the tools, including common mistakes. The bootstrap recipe of the new guide was then run against the real registry (0.1.2): update, install, init, install, commit, `status.py --check` 0 failures, `verify` 0 problems.

## Code defects (fixed in code, with tests)

1. `sdd_view.py` exits 1 on a clean repository, because `status.py` prints no check summary when there is nothing to report; the gate's view step would fail every clean run. Confirmed on 0.1.2 in a real bootstrapped project.
2. Installed projects get messages and a generated block that name `sdd/tools/` paths they do not have (the live-view line, the stale-block failure, archive_evidence and configure hints, the tools' usage texts).
3. `adopt` with an existing `.gitignore` hints only at bytecode; `.sdd/` must be ignored or `git add -A` stages the installed kit.
4. The `next:` line of `init` and `adopt` omits `python3 sdd/kit.py install` and names one required check where two are needed.
5. The installed `review-evidence` workflow cannot install the kit on the pull request that adopts it (its base has no installer).
6. The update workflow can push its branch, fail to open the pull request, and then skip every later run.
7. `status.py` ends in a traceback on an invalid `sdd/sdd.toml`.
8. Nothing tells a project that `.sdd/kit` does not match its pin.
9. The kit's own tests ship and fail inside a project.

## Documentation (rewritten)

`docs/guide/kit.md` described the vendored form, which projects never get, and omitted the bootstrap, the installer's commands, GitHub setup, the review-evidence rules, forks and troubleshooting; it also described a secret scan and tools that are not shipped, an approver rule the code does not enforce, and a no-terminal rule with four silent exceptions. It is now a project guide: what a project commits, prerequisites, bootstrap, setup for new and existing projects, checking the values, the configuration reference without CyberOS's values, GitHub setup, CI, review evidence, daily use and updates, troubleshooting with the real messages, and what is not supported. CyberOS's release process, the vendored form, the kit's tests and CyberOS's secret scan moved to `docs/guide/kit-maintainers.md`, which is not shipped. The templates' comments and texts now name the installed paths, the working branch, the install step and the real approver rule.

## Not supported (stated as such in the guide, section 12)

Re-rendering scaffolded files on update; pinning an older release without its sha256; a public channel for the installer, the signer or the pin; fork contributions to a public repository; agent reviews as approvals; checking the GitHub side; a secret scan, code tests or a dependency audit; comparing schema snapshots.
