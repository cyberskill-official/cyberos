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
3. **Downloads on iOS**: iOS has no save panel for a download stream, so the file lands in a temporary folder and the system's export
   picker (`UIDocumentPickerViewController(forExporting:)`) saves it where the person chooses; the temporary copy is removed after.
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
