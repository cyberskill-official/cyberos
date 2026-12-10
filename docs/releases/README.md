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
| Decisions recorded | DEC rows added in the range, by id and time only, never their title or other text (DEC-246) |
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

## SDD self-hosted releases (T-DIST01-03)

An SDD release is one signed archive per version, built by `sdd/tools/sdd_release.py` from a tagged commit (ADR-009 Decision 1). The tool reads everything it takes from the repository from git at that commit, never the working tree. The tool generates the privilege catalog itself (`app/scripts/privilege-catalog-json.mjs`, from `app/supabase/privilege-catalog.ts`, the file the catalog sweep imports; the file is not under `app/tests/` (DEC-477), so after the split of DEC-475 the build job runs no test code) and the release notes (this page's generator, over `--notes-from`..HEAD with the ledger at HEAD). The one input built outside it is the prebuilt application output (the Vercel build output, built output only, U-08 A), built in the same job from the same checkout: a file in it older than HEAD's commit is refused as a stale build. Build it on CI, not on a person's machine: a local build embeds the builder's own paths, which the deny-list refuses.

```sh
python3 sdd/tools/sdd_release.py build --version X.Y.Z --app-build app/.vercel/output --notes-from sdd-vW.X.Y [--candidate N]   # in a clean checkout of the tagged commit
python3 sdd/tools/sdd_release.py verify --archive sdd-X.Y.Z.tar.gz --signature sdd-X.Y.Z.tar.gz.sig --signer release-signer.pub
```

The archive holds `app/` (the application output), `app-files/` (the project files the output's functions name in their `.vc-config.json` `filePathMap`, their `node_modules` and `.next/server` files, which `vercel build` leaves outside the output; each stored once, the set equal to the functions' `filePathMap` paths, and written beside `.vercel/output` at deploy), `migrations/` (every migration, in order), `schema.snapshot.sql`, `privilege-catalog.json`, `kit.json` (the pinned kit release by name and version; the channel is the installer's pinned configuration), `installer/` (T-DIST01-04), `guide/operator.md` (T-DIST01-08), `release-notes.md`, `licence-notice.md` and `release.json`, which lists every other file with its SHA-256 and size, the version, the schema version (the latest migration) and the commit.

The build runs only in a clean checkout of the commit it names, because the catalog and the application build read the working tree: no tracked change, no untracked file outside `.gitignore`, no file marked assume-unchanged or skip-worktree, and no ignored `.env` file. `app/` holds the Vercel Build Output API's tree only (`config.json` of version 3, `static/`, `functions/`), with its dotfiles such as each function's `.vc-config.json`. `vercel build`'s own records of the build (`builds.json`, `diagnostics/`, `static/_next/__private/`) are left out, since they name the build host's paths and the deploy does not need them; the installer refuses an archive that holds one. The output still names the directory it was built in, so a release that is not a candidate is built on CI only. Next's build keys (the server-actions key and the preview-mode id and keys) are the same in every copy of a build, so the installer replaces them with keys of its own in every file it writes, and no two installations share them. A symlink inside it (the routes that share a function link to one `.func`) is stored once as a symlink member and listed in `release.json` with its target; one leading out of it, and a hard link to a file outside it, are refused. A source directory passed by mistake is refused too. The build refuses a path outside the allow-list, two names that differ only in case, and anything from `sdd/records/`, an approved-subject file, an `.env` file, a `.git` or `.vercel` directory or a special file, wherever it sits and in any case. It also refuses any file carrying a CyberSkill value from the source check's list: its name, the `cyberskill.world` domain and every address at it, its Supabase organization and project references, and its preview host. Only the documents a reader receives about the release (`licence-notice.md`, `release-notes.md`, `guide/operator.md`) may name the publisher; every other value is refused there too. Values are matched in any case, and also escaped, as UTF-16, gzip-compressed or base64-encoded, and a Supabase service-role key is refused too. One name is allowed (plan §13, DEC-239): the design system's package `@cyberskill/design`, in lower case exactly as written and only where a `/`, a quote, an escaped quote or the end of the text follows it; the scan removes that name alone and applies the list to the rest, so its subpath, `@cyberskill/design-x`, a mixed-case spelling, a base64 form and every other occurrence of the name stay refused. Until the installer and the operator guide exist, only a release candidate (`--candidate N`, marked so in `release.json` with its `candidate_number`) can be built, for CyberSkill's own and test installations. Until Stephen's licence terms are recorded (T-DIST01-11), `licence-notice.md` is a placeholder that grants nothing.

A static file that `vercel build` hard-links to its source under `app/.next` or `app/public` is accepted; a hard link to any other file is refused. Links are resolved the way the operating system resolves them, one path component at a time through every other link: a link that leaves its own top directory (`app/static` or `app/functions`), cycles or ends at nothing is refused, and so is a member beneath a link.

The tag workflow (T-DIST01-12) checks out with `fetch-depth: 0`, since a shallow clone drops commits from the notes, and passes the previous release tag (every `-candidate.N` tag skipped) as `--notes-from`; the first release passes the commit of the Gate 1 subject that authorized SDD-DIST-01. The installer (T-DIST01-04) extracts only after `verify`, with tarfile's `data` filter or its own check of each member's real path against the destination, writes no member through a link, creates links after every regular file, and refuses names that collide after Unicode normalisation or carry a backslash or a trailing dot or space.

Signing follows the kit's procedure: `ssh-keygen -Y sign -n sdd-release` with a key held in a protected environment. `verify` checks the signature against the pinned signer, then every member against the allow-list and against `release.json` (SHA-256 and size, none missing, none extra) and the manifest's format and version, with size bounds on decompression. The tag workflow is `.github/workflows/sdd-release.yml` (DEC-225, DEC-242): Stephen pushes `sdd-vX.Y.Z`, or `sdd-vX.Y.Z-candidate.N` for its release candidate N (N = 1, 2, … without a leading zero; DEC-247, so a version can have several candidates under a ruleset that never moves a tag; the unnumbered `-candidate` form is refused), on a commit of `impl/first-wave`; `build` runs `vercel build` offline (a stub project link, nothing deployed) and the tool above, `sign` signs with the secret `SDD_RELEASE_SIGNING_KEY` of the environment `release` and runs no repository code, and `verify` checks the signature against `app/installer/signer.pub` and keeps the archive and its signature as the run's artifact for 90 days. Until the release channel of T-DIST01-12 stores releases, that artifact is the only signed copy. The run stays successful after GitHub deletes the artifact. Thus the release keeps its BUILD number with no archive behind it, because release_names.py counts successful runs. The tag holder downloads the archive and its signature from each release run before the 90 days end, and keeps them (REC-AUDIT-006 TOOL-4). The header comment of `sdd-release.yml` does not yet say that the tag holder keeps each signed copy. A `[gate-change]` pull request updates it. The same pull request updates line 7 of the header of `kit-release.yml`, which still says that a published version is refused (REC-AUDIT-006 TOOL-1 lets a re-run with the same manifest pass). The installer pins that release key (fingerprint `SHA256:g98AYDWw4HItwqLcwa2Q9p7mh6SGznH7eQ6uF6CxOac`), which replaced DEC-185's candidate-only key. The release channel and the publishing step come with T-DIST01-12, under their own decision rows.
