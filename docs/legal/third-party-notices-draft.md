# Third-party notices for SDD releases (draft)

> **DRAFT for legal review — not legal advice, grants nothing, not in force. Prepared by an AI assistant from the project records on 2026-11-27.**

The third-party notices that travel with the licence terms (DEC-224; plan §13 "Licence"; T-DIST01-11). Cover note: [`README.md`](README.md). This replaces the counts in §4 of the facts brief, which were taken on 2026-11-03.

## 1. How this list was made, and its limits

- **Production dependencies:** the production entries of `app/package-lock.json` (dev-only and dev-optional entries removed) and `app/installer/package-lock.json`, read 2026-11-27. Licences come from the lock file, or from the package's own `package.json` where the lock is silent.
- **What a release actually ships** (ADR-009 Decision 1; `sdd/tools/sdd_release.py` allow-list):
  - the Vercel build output (`app/config.json`, `app/static/…`, `app/functions/…`), where imported packages are compiled into the bundles;
  - `app-files/…`, the project files the server functions name in their `filePathMap`, including traced `node_modules` packages;
  - the installer's own files (`installer/…`), without its `node_modules`;
  - migrations, schema, catalog, guide, notes, notice and manifest, all CyberSkill's.
- **Which packages are traced** was read from the `*.nft.json` trace files of a local `next build` on macOS (`app/.next`, built 2026-11-27 02:09). A release is built on CI with `vercel build` on Linux. The platform packages differ, and Vercel's output can trace more or fewer files than `next build`. **The final list must be generated from a built release archive** (its `release.json` lists every file). No signed archive was opened for this draft.
- **Copyright lines** were read from each installed package's licence file. Packages for platforms other than this Mac (Linux builds of `sharp` and `libvips`) are not installed here, so their lines were not read.

## 2. Flags for counsel

| # | Item | Why it is flagged |
|---|---|---|
| **F-1** | `@img/sharp-libvips-<platform>` 1.3.4: **LGPL-3.0-or-later**. The package's README states that it bundles libvips, glib, pango, fribidi, libexif, libheif, librsvg and proxy-libintl under LGPLv3; cairo under **MPL-1.1**; aom with the Alliance for Open Media **Patent License 1.0**; the rest under MIT, BSD, zlib and libpng-style licences. Also `@img/sharp-win32-*` and `@img/sharp-wasm32` 0.35.5 (Apache-2.0 AND LGPL-3.0-or-later), which are not expected on a Linux build | **Copyleft (weak).** In the local build, the trace pulled `@img/sharp-libvips-darwin-arm64/lib/libvips-cpp.8.18.7.dylib` into the server output, through `sharp`, which Next.js uses for image optimisation. A Linux build is expected to trace `@img/sharp-libvips-linux-x64` the same way. LGPL needs its licence text (and the GPL-3.0 text it builds on), and terms that permit replacing and debugging the library (Clause 3.2 of the draft terms). SDD does not use the `next/image` component; only the `/_next/image` route path appears in its header and middleware rules. Whether image optimisation can be switched off so that `sharp` is not shipped is a technical option to test (decision sheet, item 8) |
| **F-2** | `@vercel/og` 0.7.2, vendored inside `next` (`next/dist/compiled/@vercel/og`): **MPL-2.0** | **Copyleft (file-level).** It was not in the local build's trace. Confirm it is absent from a built release. If it is present, MPL-2.0 needs its licence text and source availability of the MPL files |
| **F-3** | `caniuse-lite` 1.0.30001814: **CC-BY-4.0** | A data licence, attribution required if shipped. It is a build-time dependency of `next` and was not in the local trace, so it is probably not in a release. Confirm |
| **F-4** | Fonts Manrope, Be Vietnam Pro, JetBrains Mono in `@cyberskill/design/fonts/`: **SIL OFL 1.1** | SDD's stylesheet names these typefaces but loads no font file (see the design-system grant draft, Part C), so the files are not expected in a release. If any is present, the OFL text and copyright line must go with it, and the reserved font names apply |
| **F-5** | `@cyberskill/design` 3.3.2: **UNLICENSED** | CyberSkill's own. Covered by `ds-redistribution-grant`, not by a third-party notice. Its `THIRD-PARTY-NOTICES.md` contradicts itself on fonts: it lists font files shipped under `fonts/`, and later says "No font files ship in 3.x" |
| **F-6** | Packages whose installed copy has **no licence file**: `@next/env` 15.5.28 (MIT), `client-only` 0.0.1 (MIT), `is-node-process` 1.2.0 (MIT), `@img/sharp-libvips-*` (licensing stated in README only). The lock file also names seven `next/node_modules/@next/swc-*` entries with no licence; their top-level copies say MIT | **Unclear text.** The licence is stated in `package.json`, but there is no copyright line to reproduce. The `@next/swc-*` compilers are build-time only and are not expected in a release |
| **F-7** | Packages vendored inside `next` (`next/dist/compiled/`, 145 directories, 112 licence files; licences counted from their `package.json`: MIT 106, ISC 8, Apache-2.0 6, BSD-3-Clause 3, CC0-1.0 2, BSD-2-Clause 1, MPL-2.0 1, not stated 15) | 34 of them were in the local trace. Their own licence files sit inside the `next` package. The notices must cover the ones a release ships |
| **F-8** | `pg` and its 13 dependencies (installer) | Not inside the archive. The operator installs them from the npm registry with `npm ci --omit=dev --ignore-scripts` (`app/installer/package.json`). CyberSkill does not distribute them, but listing them is courteous and costs nothing |

No GPL (strong copyleft) package was found among the production dependencies.

## 3. Components expected in a release

### 3.1 Traced into the server output (`app-files/…`) in the local build

| Package | Version | Licence | Copyright line (from its licence file) |
|---|---|---|---|
| next (with traced parts of `next/dist/compiled`, F-7) | 15.5.28 | MIT | Copyright (c) 2025 Vercel, Inc. |
| @next/env | 15.5.28 | MIT | none in package (F-6) |
| react | 19.3.0 | MIT | Copyright (c) Meta Platforms, Inc. and affiliates. |
| react-dom | 19.3.0 | MIT | Copyright (c) Meta Platforms, Inc. and affiliates. |
| styled-jsx | 5.1.6 | MIT | Copyright (c) 2016-present Vercel, Inc. |
| @swc/helpers | 0.5.15 | Apache-2.0 | Copyright 2024 SWC contributors. |
| client-only | 0.0.1 | MIT | none in package (F-6) |
| sharp | 0.35.5 | Apache-2.0 | Apache-2.0 text, no copyright line |
| @img/sharp-<platform> (Linux x64 expected on CI; darwin-arm64 locally) | 0.35.5 | Apache-2.0 | Apache-2.0 text |
| @img/sharp-libvips-<platform> | 1.3.4 | LGPL-3.0-or-later, with bundled libraries (F-1) | README licensing table |
| @img/colour | 1.1.0 | MIT | Copyright (c) 2012 Heather Arthur |
| detect-libc | 2.1.2 | Apache-2.0 | Apache-2.0 text, no copyright line |
| semver | 7.8.6 | ISC | Copyright (c) Isaac Z. Schlueter and Contributors |

### 3.2 Imported by SDD's code and compiled into the bundles

| Package | Version | Licence | Copyright line |
|---|---|---|---|
| @supabase/supabase-js | 2.117.2 | MIT | Copyright (c) 2020 Supabase |
| @supabase/auth-js, functions-js, postgrest-js, realtime-js, storage-js | 2.117.2 | MIT | Copyright (c) 2020 Supabase |
| @supabase/ssr | 0.6.1 | MIT | Copyright (c) 2022-2023 Supabase, Inc. |
| @supabase/phoenix | 0.4.5 | MIT | Copyright (c) 2014 Chris McCord |
| iceberg-js | 0.8.1 | MIT | Copyright (c) 2025 Supabase |
| cookie | 1.1.1 | MIT | Copyright (c) 2012-2014 Roman Shtylman |
| tslib | 2.8.1 | 0BSD | Copyright (c) Microsoft Corporation. |
| @vercel/blob | 2.8.1 | Apache-2.0 | Copyright 2023 Vercel, Inc. |
| async-retry | 1.3.3 | MIT | Copyright (c) 2021 Vercel, Inc. |
| retry | 0.13.1 | MIT | Copyright (c) 2011 (as in file) |
| undici | 6.29.1 | MIT | Copyright (c) Matteo Collina and Undici contributors |
| is-buffer | 2.0.5 | MIT | Copyright (c) Feross Aboukhadijeh |
| is-node-process | 1.2.0 | MIT | none in package (F-6) |
| throttleit | 2.1.0 | MIT | Copyright (c) TJ Holowaychuk |
| @vercel/oidc | 3.8.10 | Apache-2.0 | Copyright 2017 Vercel, Inc. |
| nodemailer (email notices, T-DAY01-05; ADR-012; added 2026-11-28, no dependencies of its own) | 10.6.11 | MIT-0 | Copyright (c) 2011-2023 Andris Reinman |
| scheduler | 0.28.0 | MIT | Copyright (c) Meta Platforms, Inc. and affiliates. |
| @cyberskill/design (compiled CSS only) | 3.3.2 | UNLICENSED, CyberSkill's own (F-5) | not a third-party notice |

Whether the server-side helpers of `@vercel/oidc` are compiled in or left out (`@vercel/cli-exec` 1.0.1 and `@vercel/cli-config` 0.3.1, Apache-2.0; `jose` 5.10.0, MIT; `zod` 4.6.7, MIT; `execa` 5.1.1 and its dependencies, MIT/ISC/Apache-2.0; `xdg-app-paths`, `xdg-portable`, `os-paths`, MIT) depends on the bundler. Confirm on a built release.

### 3.3 Installed by the operator, not in the archive (F-8)

pg 8.23.1, pg-pool 3.14.0, pg-protocol 1.16.1, pg-types 2.2.0, pg-connection-string 2.14.1, pg-cloudflare 1.4.1 (optional), pgpass 1.0.5, postgres-array 2.0.0, postgres-bytea 1.0.1, postgres-date 1.0.7, postgres-interval 1.2.0, xtend 4.0.2 (all MIT); pg-int8 1.0.1, split2 4.2.0 (ISC).

### 3.4 Production dependencies not expected in a release

Not imported by SDD, or used only at build time. Listed so the review is complete.

| Package(s) | Version | Licence | Why not expected |
|---|---|---|---|
| @base-ui/react, @base-ui/utils | 1.9.0, 0.5.0 | MIT | dependencies of `@cyberskill/design`; SDD imports only its CSS |
| @floating-ui/core, dom, react-dom, utils | 1.8.0, 1.8.0, 2.1.9, 0.2.12 | MIT | through @base-ui |
| @babel/runtime, reselect, use-sync-external-store | 8.1.2, 5.3.0, 1.7.0 | MIT | through @base-ui |
| clsx | 2.1.1 | MIT | dependency of `@cyberskill/design` |
| @phosphor-icons/react | 2.1.10 | MIT | peer of `@cyberskill/design` (DEC-293); not imported by SDD |
| csstype | 3.2.3 | MIT | types only |
| postcss, nanoid, picocolors, source-map-js | 8.5.28, 3.3.20, 1.1.1, 1.2.2 | MIT, MIT, ISC, BSD-3-Clause | build-time CSS processing |
| caniuse-lite | 1.0.30001814 | CC-BY-4.0 | build-time (F-3) |
| @next/swc-* (10 platform builds) | 15.5.28 | MIT | build-time compiler (F-6) |
| @img/sharp-* and @img/sharp-libvips-* for other platforms; @emnapi/runtime 1.11.3 (MIT) | 0.35.5 / 1.3.4 | as F-1 | only the build platform's copy is traced |
| cross-spawn, which, isexe, path-key, shebang-command, shebang-regex, signal-exit, npm-run-path, onetime, mimic-fn, strip-final-newline, get-stream, is-stream, merge-stream, human-signals | various | MIT / ISC / Apache-2.0 | through `execa` (see the end of §3.2) |

## 4. Notice texts that must travel (for the final file)

Generate the final notices file from the built archive, copying each shipped package's own licence file verbatim. Until a tool does that, these are the texts the licences require:

1. **MIT, ISC, 0BSD, BSD-2/3-Clause.** The package's copyright line and its licence text, copied from the package's own licence file. For MIT, that is the copyright line followed by the standard permission notice ("Permission is hereby granted, free of charge, …") and the warranty disclaimer, as the file holds them.
2. **Apache-2.0** (`@swc/helpers`, `sharp`, `@img/sharp-*`, `detect-libc`, `@vercel/blob`, `@vercel/oidc` and others). The full Apache License 2.0 text, once. None of the shipped Apache-2.0 packages carries a `NOTICE` file in its installed copy (the only `NOTICE` files found belong to Playwright, a development tool). Section 4(d) therefore adds no further text.
3. **LGPL-3.0-or-later** (F-1). The full GNU LGPL v3 text and the GNU GPL v3 text it incorporates, the libvips package's licensing table, and a statement of where the corresponding source of the LGPL libraries can be obtained (counsel to confirm: an upstream link, or an offer).
4. **SIL OFL 1.1** (F-4, only if font files ship). Each font's copyright line and the OFL text from `@cyberskill/design/fonts/LICENSE-*.txt`.
5. **CC-BY-4.0** (F-3, only if shipped). "caniuse-lite: browser support data by the caniuse.com contributors, licensed CC BY 4.0", with a link to the licence.
6. **MPL-2.0** (F-2, only if shipped). The MPL-2.0 text and where the source of the covered files is available.

**Where the file goes.** The release allow-list has no path for a notices file today. See the licence-notice draft, note 2, and the decision sheet, item 7.
