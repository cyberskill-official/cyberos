---
id: REC-NOTE01-DEV-003
kind: completion annex
date: 2026-12-25
status: the parts of T-NOTE01-03 that go outside the Files column of its task row, and the readings taken; cited by the task's completion row
derives_from: DEC-415
owner: Claude (implementer per DEC-041)
---

# T-NOTE01-03: deviations and readings for the records

Branch impl/note01-03-2026-12-25, from e9624b55c with f76dea15d (revision v0.45) and e174b125e (T-NOTE01-01) merged into it. The row is T-NOTE01-03 in tasks.md.

## Deviation: files outside the Files column

- `sdd/tools/kit_release.py` and `sdd/tools/test_kit_release.py`: the row says that the kit reads its release configuration, but no tool put one in a release. The option `--note-config` does this.
- `app/src/domain/errors.ts`, `app/src/domain/noteText.ts` and `app/src/app/api/v1/notes/send/route.ts`: the code of an address that is not correct, the field `note_address` in the answer, and the sentence that the screen shows.
- `app/.env.example`: each setting of the application has its line there.
- `app/tests/ui/note_preview.test.ts` and `app/e2e/notes.smoke.spec.ts`: plan row NOTE-01 names the first one. The second one reads the words that changed.
- `app/tests/support/note_address_cases.json`: one list of addresses for the tests of the kit and of the application.
- `app/tests/ui/core_screens_modules.test.ts` and `app/tests/ui/refused_controls.test.ts`: the merge of e174b125e with main left these two lists without the page `/notes` and without five codes of the notes. The lists have them now. This repair is not a part of the task.

## Readings

- With no origin, `send` of the kit writes the export file without `--export`. The requirement says that the send gives the export file. The place is `sdd/records/notes`, because the project-content rule does not read that folder, so a second `send` does not flag its own export. `--export FILE` still names another place.
- A release configuration that is not correct refuses the send with `[note:release-config]`. An old code, `no-origin`, is gone, because a missing origin is not a refusal now.
- The application stops a send when `MODULE_NOTE_ADDRESS` is not correct, as it does for `MODULE_ORIGIN`. No note is marked as sent before the operator corrects the setting. No refusal shows the value.
- With an origin, the screen and the kit name the address too. The page of a private repository answers "not found", and the export file is then the way out.
- An installed kit lies in the project of the customer, in `.sdd/kit/`, which git ignores. So the address of the release is on the disk of each person who installs the kit, and in the release archive, but in no commit.

## Not in this task

- The workflow `.github/workflows/kit-release.yml` does not give `--note-config` yet. A change under .github is not permitted to this task. Until that change, a release names no address, and the kit says to ask the operator.
- Plan row NOTE-01 says that a line of a project that the note does not name is not flagged. The application also reads the projects of the person who asks and of the writer, so it flags more. The open item of PRG-5024 has this, and revision v0.46 corrects the text.
