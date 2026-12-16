# CyberOS SDD — role guides

Short guides for the people and agents who work in CyberOS's spec-driven delivery (PLAN-RW-001, RW-ENF-06; slide 12 of the SDD seminar: "README, user guide"). Each guide says what the role decides, where it does it in the app, and what it records in the repository.

| Role | Who now | Guide |
|---|---|---|
| Project member (author, contributor) | every assigned member | [member.md](member.md) |
| Designated approver (Gate 1, Gate 2) | Stephen Cheng (DEC-013) | [approver.md](approver.md) |
| Second reviewer and evidence reviewer (QA) | The role of DEC-013 and DEC-067; it has no holder now (DEC-362); in one-person mode none, the independent agent review stands in (DEC-283, DEC-327) | [reviewer.md](reviewer.md) |
| Organization admin (S), GOD, release authority | Stephen Cheng (C-05, C-05a, DEC-062) | [org-admin.md](org-admin.md) |
| Implementing or analysing agent | Claude Code, Codex, Cursor driven by Stephen (DEC-041) | [agent.md](agent.md) |
| Operator of a self-hosted installation (install, upgrade, recover, uninstall) | the installing organization's operator | [operator.md](operator.md) — shipped in every release as `guide/operator.md` |
| Operator of a reference runner (`cyberos runner`) on a host the organization runs | the organization's runner operator; the organization owner registers its key and sets its caps | [runner.md](runner.md) - token permissions, isolation of the coding agent, signing key, caps and stop codes (T-RUN01-04) |
| Anyone pushing a change | — | [local-ci.md](local-ci.md) — check locally before pushing |
| Anyone starting another SDD repository | — | [kit.md](kit.md) — `sdd_init.py` and `sdd/sdd.toml` |
| Anyone changing or releasing the kit | Stephen Cheng tags releases (DEC-108, DEC-112) | [kit-maintainers.md](kit-maintainers.md) - building, testing, signing and releasing the kit (not shipped to projects) |

In the app, the "Help" link in the frame of every screen opens the glossary, the journey and the roles, generated from the screens' own declarations, with a read-only example; these guides add what the app does not say on screen. Each role guide's "First day" section names the first-run panel, the count, "More", email notices and help.

Lifecycle for every change: Constitution → Specification → Plan → Tasks → **Gate 1** → implementation → Verify → **Gate 2** → separately authorized release. Approval state is never read from a file header: it lives in the decision log (repository) and the app's decision records. Current facts: run `python3 sdd/tools/status.py`, and read `sdd/records/standing.md`.

Rules that apply to everyone: one question at a time and silence is never approval (C-26); AI output is a proposal, never an approval (C-08); a claim of review, acceptance or deployment needs its evidence (C-29).
