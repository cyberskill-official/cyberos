# Evidence — SDD-APPS-01 (application shells)

Reports of the shell's tests, run on Stephen's Mac with Xcode (ADR-011 point 7: no CI macOS runner without his authorization).
Each folder is named after the commit tested; each file's SHA-256 is listed here and in the progress row that cites it. The test
reports are `xcrun xcresulttool get test-results summary|tests --compact` output of the run's result bundle; the Mac's hardware
device id is replaced by `redacted` before hashing (it identifies the machine and says nothing about the tests).

## a8901710a — T-APPS01-02 (Xcode 27.2, 27B52; macOS 27.2 SDK and iOS 27.2 SDK)

| File | SHA-256 | What |
|---|---|---|
| `a8901710a/macos-test-summary.json` | `ed11095e6bb3a8aafb05425ef93bcfb714449d2900c2c95a59ab9e14f8af61e6` | macOS: 17 tests, 16 passed, 1 skipped, 0 failed |
| `a8901710a/macos-test-list.json` | `9ee00dcb8ff430a8e2a5c1f34a12b529853b708b529f00b9b4bf6994f970c1da` | macOS: each test and its result |
| `a8901710a/ios-build.txt` | `42a2fe6d1a8244c3bb2204cc0d784c90abb2592e72e7d5c3df42c10156a9ecb3` | iOS: app and both test bundles built (`build-for-testing`, unsigned); not run |

Where each test ran: the 14 XCTest unit tests and the 3 XCUITest tests ran on macOS only. On iOS nothing ran: this Mac had no
iOS simulator runtime (`xcrun simctl list runtimes` empty), so the iOS target was built, not tested (pending `apps01-ios-tests`).
The skipped test is the XCUITest run against a local application (`SHELL_UITEST_ORIGIN`): the shell accepts only https, and no
local application with a certificate this Mac trusts was available (pending `apps01-local-https`).

## Deviations of T-APPS01-02 from the approved text, and choices it leaves open

1. **Offline web application caches** (ADR-011 point 5) are not removed: WebKit has no such data type any more
   (`WKWebsiteDataStore.allWebsiteDataTypes()` of the 27.2 SDKs does not list it; a unit test holds every removed type to that list).
   Disk, memory and fetch caches are removed as stated.
2. **CryptoKit** computes the challenge (SHA-256). It is one of Apple's frameworks, but ADR-011 point 1 names only SwiftUI, WebKit and
   AuthenticationServices.
3. **Downloads on iOS**: iOS has no save panel for a download stream, so the file lands in one temporary folder (`tmp/downloads`)
   and the system's export picker (`UIDocumentPickerViewController(forExporting:)`) saves it where the person chooses; the copy is
   removed after, when no picker can be shown, and the whole folder at every start and at "Sign out and forget" (from d51df34a1).
   macOS uses the save panel (`NSSavePanel`).
4. **"Sign out and forget this address"** is a menu item on macOS ("Installation" menu) and a toolbar menu on iOS, also on the
   "cannot reach" screen. It posts the installation's `/auth/signout` when it can, then removes every website data type and the address.
   An address change is this item followed by a new address.
5. **A start with no session** is decided from the cookie store: no `sb-*-auth-token` cookie for the stored origin's host.
6. **Bundle identifier** `org.example.cyberos.sdd` (and `.tests`, `.uitests`) is a placeholder until T-APPS01-06 names the organization's
   (DEC-312); no team is set.
7. **`-ShellUITestReset`**, a launch argument read only in DEBUG builds, starts the UI tests from the address entry.
8. **The health probe's answer** is accepted with status 200 or 503 (an installation whose database is down is still an installation).

## e7d6e7181 — T-APPS01-03

| File | SHA-256 | What |
|---|---|---|
| `e7d6e7181/check_build.txt` | `3af895bc6c55282b5d6a21b5f29d002ed5af4baf50472ae871fc1b6a347cf7a2` | the check's self-test; the check on the Debug builds made for testing, the Release builds of both platforms and a `--release` run without a tag; the release builder's exclusion test |

The Debug build made for testing fails the check: Xcode adds `com.apple.security.temporary-exception.files.absolute-path.read-only`
to an application built to host tests. That build is never distributed; the check is meant for the archived build (T-APPS01-07),
and the Release builds of both platforms pass it. Signed entitlements are read with `codesign`; an unsigned iOS build has none, an
unsigned macOS build is read from the project's entitlements file. The iOS Release build here is unsigned (no Apple account yet,
T-APPS01-06), so its signed entitlements are checked only once T-APPS01-07 signs it.

## d51df34a1 — after the package's agent review (T-APPS01-01 to -03; Xcode 27.2, 27B52)

| File | SHA-256 | What |
|---|---|---|
| `d51df34a1/macos-test-summary.json` | `9e7c61eb61f2502b03ccff4d38268fcdc17e09446728f4403444c32298026c8a` | macOS 27.2: 20 tests, 19 passed, 1 skipped, 0 failed |
| `d51df34a1/macos-test-list.json` | `81637ef1da5b62ae5d3b673f5fcde04e610af9ab8b1c696ffaba2fcd8dcd1313` | macOS: each test and its result |
| `d51df34a1/ios-test-summary.json` | `98bd53963f8b410d785df53d5ba31f80237617c858b9ac18db984a072425330b` | iOS 27.2 simulator (iPhone 18 Pro): 20 tests, 19 passed, 1 skipped, 0 failed |
| `d51df34a1/ios-test-list.json` | `058f2bce6a7e534ba5aedfab04eb85ca329f9d3e02591d69bb4460aba562586a` | iOS: each test and its result |
| `d51df34a1/check_build.txt` | `a7fd69e383731d19d86782a47248a6181a21fa3352eed748ce8e161f2adf84d6` | self-test (15 seeded refusals), Release builds of both platforms, `--release` refusing an ad hoc build |

Where each test ran: all 17 XCTest unit and controller tests and the 3 XCUITest tests on macOS 27.2 and on the iOS 27.2 simulator.
The skipped test on both is the run against a local https application (pending `apps01-local-https`). Nothing ran on a device.

More deviations and choices, from the review round:

9. **Origin of the exchange**: the shell sets `Origin` to the stored origin on its exchange request; the server also lets through
   `Origin: null` with `Sec-Fetch-Site: none`, which is what WebKit sends for an application's own load and no page can send.
10. **about:, blob: and data:**: in the main frame only `about:blank` is shown; a `blob:` or `data:` navigation (the GUI's zip and
    export downloads) is kept only as a download, otherwise cancelled; ADR-011 point 3 does not name these schemes.
11. **One window on macOS** (`Window`, not `WindowGroup`): the one web view cannot be in two windows.
12. **The build check also reads the shell's sources**: no keychain call, no preference but the address, no user script, message
    handler, page script or user agent change; the macOS entitlements must be `true`; `--release` refuses `get-task-allow` set to `true`.

What row 76 asks that no automated test here covers (pending `apps01-row76-manual`, by hand in T-APPS01-04 and -05): that leaving
the foreground removes the caches (the scene-phase wiring and the removal of cache records: the controller test proves only that the
foreground path keeps local and session storage, and the unit test only which types are named), that opening an attachment shows
the save dialog and opens no system browser, and that a real sign-out leaves every website data type empty.

## e541c5a2a — after the re-review (T-APPS01-02 and -03 fixes; Xcode 27.2, 27B52)

| File | SHA-256 | What |
|---|---|---|
| `e541c5a2a/macos-test-summary.json` | `31c32bf94b7afe7242d823e988d5023d66633df4dda69ecf2b95010659d3cde1` | macOS 27.2: 20 tests, 19 passed, 1 skipped, 0 failed |
| `e541c5a2a/ios-test-summary.json` | `fcfc6e287889d6a98742fc4c6d2030b4d81fd1a6d79bd76ee2e384321d98cc30` | iOS 27.2 simulator (iPhone 18 Pro): 20 tests, 19 passed, 1 skipped, 0 failed |
| `e541c5a2a/check_build.txt` | `a58210dbc99117f34df70991e3b6ff2a8c070e23255401c604c15068a0818274` | the check's self-test |

Point to check in T-APPS01-07 (the first signed builds): distribution signing may add `keychain-access-groups` (the application's own
group), which the check refuses today; if it does, the check is widened to that one group by a reviewed change, never by hand.
