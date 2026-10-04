# Release notes

A release note in CyberOS is **generated from the records, never written by hand** (T-QUAL01-05; REC-AUDIT-002 13.5).
It is the release note of a C-33 bug fix and of a recorded release (spec AC-30); the release record itself — deployed
version, schema version and Supabase configuration snapshot — stays in the app and the logs (plan §3.1). Release
authority is separate from Gate 2 (DEC-062).

## Generate

```sh
python3 sdd/tools/release_notes.py <from>..<to>               # a commit range; <from> excluded
python3 sdd/tools/release_notes.py --gates DEC-061 DEC-075    # between the subject commits of two gate verdict rows
python3 sdd/tools/release_notes.py <from>..<to> --out docs/releases/<name>.md
```

The note lists, from `sdd/records/progress.md`, `sdd/records/decisions.md`, `sdd/tasks/tasks.md` and git only:

| Section | Source |
|---|---|
| Tasks bound to commits in the range | `commit:<sha> for:<task>` rows whose commit is in the range; the task's text in tasks.md; the binding row and the completion row |
| **UNBOUND** tasks | a task that a commit subject in the range names, or whose `reported complete` row was added in the range, with no binding to a commit in the range — listed, never omitted |
| Decisions recorded | DEC rows added in the range (bold title or first words, gate tokens) |
| Migrations added | files added under `app/supabase/migrations` in the range, SHA-256 at the end commit |
| Open items closed | `resolves:<id>` tokens in rows added to either log in the range |
| Schema digest | SHA-256 of `app/supabase/schema.snapshot.sql` at the end commit (T-QUAL01-02) |

Bindings are read from the ledger in the working tree by default (they are often appended after the commits they
bind); `--ledger <rev>` reads them at a fixed revision instead. An UNBOUND entry is a fact to fix in the records (a
binding row), not something to edit out of the note.

## Where notes go

A note that accompanies a recorded release or a C-33 bug fix is committed here as `docs/releases/<release or task>.md`,
generated with `--out` at the commit the release names, and cited by the row that records it. Fixture tests:
`python3 -m unittest sdd/tools/test_release_notes.py` (run by the sdd gate and `sdd/tools/precheck.sh`).
