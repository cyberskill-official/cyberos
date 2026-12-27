# Third-party components of the SDD application

Facts for CyberSkill's lawyer, read on 2026-12-27 at commit `74e891fe3`. This list proposes no term, no notice text and no reading of a licence (DEC-192, DEC-224). It goes with [`licence-facts-brief.md`](licence-facts-brief.md). For versions and counts it replaces the lists in `third-party-notices-draft.md` of 2026-11-27.

## 1. How the list was made

- The names, versions and licences come from `app/package-lock.json` and `app/installer/package-lock.json`. Sections 3 and 4 leave out the packages that are marked as development packages.
- The licence files were read in installed copies of the application packages on a Mac. In the copy that was used for the production packages, they have the versions of the lock file. Where a package is installed, the licence in its `package.json` agrees with the lock file.
- Packages for other operating systems are not installed there, so only the lock file was read for them. This includes the Linux builds, which a release uses.
- The licences of the packages of the installer come from its lock file.
- This is the list of what can be in a release. It is not the list of what is in it. The only signed archive that we could read is an old candidate, built by GitHub on Linux on 2026-11-13. Section 7 says what it holds. No archive of the present code exists yet.

## 2. Components with an unclear licence, or a licence with conditions on distribution

| # | Component | What the files say | What is open |
|---|---|---|---|
| T-1 | `@img/sharp-libvips-*` 1.3.4, ten platform builds | LGPL-3.0-or-later. The README of the package names the libraries inside it. LGPLv3: libvips, glib, pango, fribidi, libexif, libheif, librsvg and proxy-libintl. MPL-1.1: cairo. BSD-2-Clause and the Alliance for Open Media Patent License 1.0: aom. FreeType License: freetype. zlib, IJG and BSD-3-Clause: mozjpeg. The others are under MIT, BSD and similar licences. The Mac build holds no licence file | Is the Linux build in the archive of the customer build? A build on a Mac traced the Mac version. The signed archive of 2026-11-13, with the same version of `sharp` in its lock file, holds no file of `sharp` or `libvips` |
| T-2 | `@img/sharp-win32-*` and `@img/sharp-wasm32` 0.35.5 | Apache-2.0 and LGPL-3.0-or-later. The `wasm32` build also names MIT | Not expected in a build on Linux. Not in the signed archive of 2026-11-13 |
| T-3 | `caniuse-lite` 1.0.30001814 | CC-BY-4.0, a licence that asks for attribution | A build on a Mac did not trace it. It is not in the signed archive of 2026-11-13 |
| T-4 | `@vercel/og`, inside `next` | MPL-2.0. The folder also holds a Noto Sans font file | A build on a Mac did not trace it. It is not in the signed archive of 2026-11-13 |
| T-5 | `@cyberskill/design` 3.3.2, CyberSkill's own package | UNLICENSED. The LICENSE file reserves all rights, says that further uses need a written grant, and speaks of materials "whose provenance/distribution review is recorded as pending" | Its compiled styles are in the application. Which materials have a review that is pending? Is one of them in the compiled styles? |
| T-6 | The fonts in `@cyberskill/design`: Be Vietnam Pro, JetBrains Mono and Manrope | SIL Open Font License 1.1, with a licence file for each. The notices file of the package contradicts itself: it lists the font files under `fonts/`, and it also says that version 3 ships no font files. The installed package holds font files | The style sheet that was built on a Mac with version 3.3.2 loads no font file. The signed archive of 2026-11-13 was built with version 2.8.0. It holds 33 font files and no font licence file |
| T-7 | `@next/env`, `client-only`, `is-node-process` and `@next/swc-*` | MIT in the lock file. The installed copies hold no licence file. `@next/swc-*` is a compiler for the build | Where is the licence text and the copyright line of each one? |
| T-8 | Code copied into `next` (section 6) | 15 entries have a `package.json` with no licence, and 8 have no `package.json`. Some entries that name a licence hold no licence text | The licence of each entry with no statement |
| T-9 | `app/src/domain/noteSecretRules.json` | An export of the default rules of the program gitleaks 8.30.1, with changes. The application holds it. We found no licence statement for these rules in the repository. We understand that gitleaks is under MIT, but we did not read that at its source | The licence of the rules and its copyright line |

No package in the two lock files names the GPL or the AGPL.

## 3. Production packages of the application

The lock file has 105 production packages: 63 MIT, 19 Apache-2.0, 10 LGPL-3.0-or-later, 4 ISC, 3 Apache-2.0 AND LGPL-3.0-or-later, 1 UNLICENSED, 1 Apache-2.0 AND LGPL-3.0-or-later AND MIT, 1 CC-BY-4.0, 1 MIT-0, 1 BSD-3-Clause, 1 0BSD. A package here can be compiled in, copied next to the application, used only for the build, or not used on Linux.

| Component | Version | Licence |
|---|---|---|
| `@babel/runtime` | 8.1.2 | MIT |
| `@base-ui/react` | 1.9.0 | MIT |
| `@base-ui/utils` | 0.5.0 | MIT |
| `@cyberskill/design` | 3.3.2 | UNLICENSED |
| `@emnapi/runtime` | 1.11.3 | MIT |
| `@floating-ui/core` | 1.8.0 | MIT |
| `@floating-ui/dom` | 1.8.0 | MIT |
| `@floating-ui/react-dom` | 2.1.9 | MIT |
| `@floating-ui/utils` | 0.2.12 | MIT |
| `@img/colour` | 1.1.0 | MIT |
| `@next/env` | 15.5.29 | MIT |
| `@phosphor-icons/react` | 2.1.10 | MIT |
| `@supabase/auth-js` | 2.119.2 | MIT |
| `@supabase/functions-js` | 2.119.2 | MIT |
| `@supabase/phoenix` | 0.4.5 | MIT |
| `@supabase/postgrest-js` | 2.119.2 | MIT |
| `@supabase/realtime-js` | 2.119.2 | MIT |
| `@supabase/ssr` | 0.12.7 | MIT |
| `@supabase/storage-js` | 2.119.2 | MIT |
| `@supabase/supabase-js` | 2.119.2 | MIT |
| `@swc/helpers` | 0.5.15 | Apache-2.0 |
| `@vercel/blob` | 2.9.0 | Apache-2.0 |
| `@vercel/cli-config` | 0.3.1 | Apache-2.0 |
| `@vercel/cli-exec` | 1.0.1 | Apache-2.0 |
| `@vercel/oidc` | 3.8.10 | Apache-2.0 |
| `async-retry` | 1.3.3 | MIT |
| `caniuse-lite` | 1.0.30001814 | CC-BY-4.0 |
| `client-only` | 0.0.1 | MIT |
| `clsx` | 2.1.1 | MIT |
| `cookie` | 1.1.1 | MIT |
| `cross-spawn` | 7.1.2 | MIT |
| `execa` | 5.1.1 | MIT |
| `get-stream` | 6.0.1 | MIT |
| `human-signals` | 2.1.0 | Apache-2.0 |
| `iceberg-js` | 0.8.1 | MIT |
| `is-buffer` | 2.0.5 | MIT |
| `is-node-process` | 1.2.0 | MIT |
| `is-stream` | 2.0.1 | MIT |
| `isexe` | 2.0.0 | ISC |
| `jose` | 5.10.0 | MIT |
| `merge-stream` | 2.0.0 | MIT |
| `mimic-fn` | 2.1.0 | MIT |
| `nanoid` | 3.3.20 | MIT |
| `next` | 15.5.29 | MIT |
| `nodemailer` | 10.6.11 | MIT-0 |
| `npm-run-path` | 4.0.1 | MIT |
| `onetime` | 5.1.2 | MIT |
| `os-paths` | 4.4.0 | MIT |
| `path-key` | 3.1.1 | MIT |
| `picocolors` | 1.1.1 | ISC |
| `postcss` | 8.5.28 | MIT |
| `react` | 19.3.1 | MIT |
| `react-dom` | 19.3.1 | MIT |
| `reselect` | 5.3.0 | MIT |
| `retry` | 0.13.1 | MIT |
| `scheduler` | 0.28.0 | MIT |
| `sharp` | 0.35.5 | Apache-2.0 |
| `shebang-command` | 2.0.0 | MIT |
| `shebang-regex` | 3.0.0 | MIT |
| `signal-exit` | 3.0.7 | ISC |
| `source-map-js` | 1.3.0 | BSD-3-Clause |
| `strip-final-newline` | 2.0.0 | MIT |
| `styled-jsx` | 5.1.6 | MIT |
| `throttleit` | 2.1.0 | MIT |
| `tslib` | 2.8.1 | 0BSD |
| `undici` | 6.29.1 | MIT |
| `use-sync-external-store` | 1.7.0 | MIT |
| `which` | 2.0.2 | ISC |
| `xdg-app-paths` | 5.5.1 | MIT |
| `xdg-portable` | 7.3.0 | MIT |
| `zod` | 4.6.7 | MIT |

### Packages for one platform

| Component | Version | Licence |
|---|---|---|
| `@img/sharp-darwin-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-darwin-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-freebsd-wasm32` | 0.35.5 | Apache-2.0 |
| `@img/sharp-libvips-darwin-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-darwin-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-arm` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-ppc64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-riscv64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-s390x` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linux-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linuxmusl-arm64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-libvips-linuxmusl-x64` | 1.3.4 | LGPL-3.0-or-later |
| `@img/sharp-linux-arm` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-ppc64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-riscv64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-s390x` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linux-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linuxmusl-arm64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-linuxmusl-x64` | 0.35.5 | Apache-2.0 |
| `@img/sharp-wasm32` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later AND MIT |
| `@img/sharp-webcontainers-wasm32` | 0.35.5 | Apache-2.0 |
| `@img/sharp-win32-arm64` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-win32-ia32` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@img/sharp-win32-x64` | 0.35.5 | Apache-2.0 AND LGPL-3.0-or-later |
| `@next/swc-darwin-arm64` | 15.5.29 | MIT |
| `@next/swc-darwin-x64` | 15.5.29 | MIT |
| `@next/swc-linux-arm64-gnu` | 15.5.29 | MIT |
| `@next/swc-linux-arm64-musl` | 15.5.29 | MIT |
| `@next/swc-linux-x64-gnu` | 15.5.29 | MIT |
| `@next/swc-linux-x64-musl` | 15.5.29 | MIT |
| `@next/swc-win32-arm64-msvc` | 15.5.29 | MIT |
| `@next/swc-win32-x64-msvc` | 15.5.29 | MIT |

### Packages that the lock file marks as development or optional

`detect-libc` and `semver` were in the files that a build on a Mac traced. The signed archive of 2026-11-13 holds no folder of them. The others are tools for tests and types.

| Component | Version | Licence |
|---|---|---|
| `@playwright/test` | 1.65.1 | Apache-2.0 |
| `@types/react` | 19.3.3 | MIT |
| `csstype` | 3.2.3 | MIT |
| `detect-libc` | 2.1.2 | Apache-2.0 |
| `playwright` | 1.65.1 | Apache-2.0 |
| `playwright-core` | 1.65.1 | Apache-2.0 |
| `semver` | 7.8.6 | ISC |

## 4. Packages of the installer

The archive holds the code of the installer and its lock file, not these packages. The operator gets them from the npm registry during the installation.

| Component | Version | Licence |
|---|---|---|
| `nodemailer` | 10.6.11 | MIT-0 |
| `pg` | 8.23.1 | MIT |
| `pg-cloudflare` | 1.4.1 | MIT |
| `pg-connection-string` | 2.14.1 | MIT |
| `pg-int8` | 1.0.1 | ISC |
| `pg-pool` | 3.14.0 | MIT |
| `pg-protocol` | 1.16.1 | MIT |
| `pg-types` | 2.2.0 | MIT |
| `pgpass` | 1.0.5 | MIT |
| `postgres-array` | 2.0.0 | MIT |
| `postgres-bytea` | 1.0.1 | MIT |
| `postgres-date` | 1.0.7 | MIT |
| `postgres-interval` | 1.2.0 | MIT |
| `split2` | 4.2.0 | ISC |
| `xtend` | 4.0.2 | MIT |

The command line tool in `cli/` names no third-party package.

## 5. Tools and services that the operator gets

The operator installs Node.js 22 or later, the Supabase CLI 2.119.0, the Vercel CLI 58.5.1, `tar` and OpenSSH from their own sources. They are not in the archive. The operator has its own accounts at Supabase, Vercel and Google.

## 6. Code copied into the package `next`

`next` holds copies of other packages in `dist/compiled`. The lock file does not name them. In version 15.5.28 the `package.json` files say: 105 MIT, 8 ISC, 6 Apache-2.0, 3 BSD-3-Clause, 2 CC0-1.0, 1 BSD-2-Clause and 1 MPL-2.0 (`@vercel/og`). 15 have no licence field and 8 have no `package.json`. The lock file now names version 15.5.29, and the count was not made again for it.

- With no licence field: `babel-packages`, `busboy`, `constants-browserify`, `ignore-loader`, `querystring-es3`, and the copies of `react`, `react-dom`, `react-server-dom` and `scheduler`. Some of them have a licence file.
- With no `package.json`: `@mswjs/interceptors`, `@next/react-refresh-utils`, `cssnano-simple`, `hash.js`, `image-detector`, `next-devtools`, `next-server` and `postcss-plugin-stub-for-cssnano-simple`.
- A build on a Mac traced these entries of the two lists: `@mswjs/interceptors`, `busboy`, `hash.js`, `image-detector` and `next-devtools`. It also traced `string-hash` (CC0-1.0).

## 7. The signed archive of 2026-11-13

GitHub built and signed the archive of candidate 3 of the old name 1.0.0 on 2026-11-13. A copy is in this public repository since 2026-11-14: `sdd/records/evidence/dist/dist01-run3-2026-11-14/sdd-1.0.0.tar.gz`, SHA-256 `2737b01044c9c8171185a5596ee5f2f7cb60dbe1fff58a8592879bfdcab88dd2`. Its signature is good with the release key. We read its list of files on 2026-12-27:

- It holds 728 files. Its licence state is `placeholder`.
- Package folders with third-party code: `next` 15.5.28, `react` 19.3.0, `react-dom` 19.3.0, `styled-jsx` 5.1.6, `@swc/helpers` 0.5.15 and `client-only` 0.0.1.
- Code copied into `next`: `@opentelemetry/api`, `babel`, `babel-code-frame`, `bytes`, `hash.js`, `jsonwebtoken`, `next-server`, `source-map`, `stacktrace-parser` and `ws`. This list differs from the one of the Mac build in section 6.
- 33 font files of the families Be Vietnam Pro, JetBrains Mono and Space Grotesk, from version 2.8.0 of the design system.
- No file with `sharp`, `libvips`, `@vercel/og` or `caniuse-lite` in its name.
- `licence-notice.md`, the placeholder, is the only file with a licence or a notice in its name. So the third-party code and the fonts in this archive have no separate licence file with them.

This archive is older than the present code. It does not hold the module core, the entitlement or version 3.3.2 of the design system. Other packages can be compiled into its bundles.

## 8. What was not checked

- An archive of the present code. The archive of candidate 1 of 2026.12.1 can replace section 7. A list for a customer build must come from the archive of that build.
- The Linux builds of `sharp` and `libvips`, their files and their licence texts.
- Which code is compiled into the bundles. A bundle does not name each package that it holds.
- The licence texts, word for word, against the licence names in the lock file.
