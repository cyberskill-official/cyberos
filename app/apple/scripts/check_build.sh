#!/usr/bin/env bash
# T-APPS01-03 build check (spec section 20 REQ-APP-05, AC-76 build part; ADR-011 points 1, 5 and 6; plan section 18 "What the shell
# may not do"). Reads a built application's Info.plist, its signed entitlements (or, unsigned, the project's entitlements file) and
# the project file, and fails on:
#   - an App Transport Security key in Info.plist (ATS keeps its default, no exception);
#   - an entitlement beyond ADR-011 point 6: macOS the App Sandbox, outgoing network connections and user-selected files read-write;
#     iOS none; on both, only the ones code signing itself adds (application and team identifier, get-task-allow in a debug build,
#     the keychain access group Xcode derives from the identifier);
#   - a Swift package reference or package product in the project file (Apple's frameworks only);
#   - in the shell's sources (Shell/*.swift): a keychain call, a preference written under any key but the address, a user script, a
#     script message handler, page script run by the shell or a changed user agent (REQ-APP-04, REQ-APP-05).
# The three macOS entitlements must be true. With --release it also refuses get-task-allow (a debug build's) and requires the commit
# checked out to carry a tag apps-vYEAR.MONTH.BUILD-candidate.N whose YEAR.MONTH.BUILD is the build's shown version
# (CFBundleShortVersionString, no candidate suffix) and whose BUILD.N is its build field (CFBundleVersion) (T-VER01-04, REQ-VER-04;
# set_version.sh prints both for xcodebuild). As set_version.sh does, it first runs the name check with every apps-v* tag in git as
# published, so a tag that names a build already released is refused (ver01-review-lows L-5).
#
#   app/apple/scripts/check_build.sh <path to CyberOSSDD.app> [--release]
#   app/apple/scripts/check_build.sh --self-test      seeds each refusal into a copy and fails if the check lets one through
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
apple="$(cd "$here/.." && pwd)"
project="$apple/CyberOSSDD.xcodeproj/project.pbxproj"
entitlements_file="$apple/CyberOSSDD.entitlements"
names="$(cd "$apple/../../sdd/tools" && pwd)/release_names.py"   # the one parse of a shell tag (T-VER01-04)

MACOS_ALLOWED="com.apple.security.app-sandbox com.apple.security.network.client com.apple.security.files.user-selected.read-write"
SIGNING_ADDED="application-identifier com.apple.application-identifier com.apple.developer.team-identifier get-task-allow com.apple.security.get-task-allow beta-reports-active"

# Every temporary file is made in this directory. The trap removes it on each exit, a refusal included (lows batch N1 review, L-6).
work="$(mktemp -d "${TMPDIR:-/tmp}/check_build.XXXXXX")"; trap 'rm -rf "$work"' EXIT

fail() { echo "check_build: FAIL: $*" >&2; exit 1; }

# check <app> <project.pbxproj> <entitlements file> <sources folder> [--release]
check() {
  local app="$1" pbx="$2" ents="$3" src="$4" release="${5:-}"
  local plist platform
  if [[ -f "$app/Contents/Info.plist" ]]; then plist="$app/Contents/Info.plist"; platform=macos
  elif [[ -f "$app/Info.plist" ]]; then plist="$app/Info.plist"; platform=ios
  else fail "$app has no Info.plist (not a built application)"; fi

  # 1. App Transport Security: no key at all
  if plutil -extract NSAppTransportSecurity raw -o - "$plist" >/dev/null 2>&1 || plutil -p "$plist" | grep -q '"NSAppTransportSecurity"'; then
    fail "$plist has NSAppTransportSecurity: App Transport Security keeps its default, with no exception (ADR-011 point 5)"
  fi

  # 2. entitlements: the signed ones, else (unsigned build) the project's file for macOS
  local xml keys allowed k json
  if xml="$(codesign -d --entitlements :- "$app" 2>/dev/null)" && [[ -n "$xml" ]]; then :;
  elif [[ "$platform" == macos ]]; then xml="$(cat "$ents")";
  else xml=""; fi
  keys=""; json="{}"
  if [[ -n "$xml" ]]; then
    json="$(printf '%s' "$xml" | plutil -convert json -o - -)"
    keys="$(printf '%s' "$json" | /usr/bin/python3 -c 'import json,sys; print("\n".join(sorted(json.load(sys.stdin))))')"
  fi
  allowed="$SIGNING_ADDED"; [[ "$platform" == macos ]] && allowed="$allowed $MACOS_ALLOWED"
  for k in $keys; do
    [[ " $allowed " == *" $k "* ]] || fail "entitlement $k is not allowed on $platform (ADR-011 point 6)"
  done
  if [[ "$platform" == macos ]]; then
    for k in $MACOS_ALLOWED; do
      [[ "$(printf '%s' "$json" | /usr/bin/python3 -c "import json,sys; print(json.load(sys.stdin).get('$k') is True)")" == True ]] || fail "the macOS build lacks $k = true (ADR-011 point 6)"
    done
  fi
  if [[ "$release" == --release ]] && [[ "$(printf '%s' "$json" | /usr/bin/python3 -c "import json,sys; d=json.load(sys.stdin); print(d.get('get-task-allow') is True or d.get('com.apple.security.get-task-allow') is True)")" == True ]]; then
    fail "a release build carries get-task-allow = true (a debug build's entitlement)"
  fi

  # 2b. the shell's sources: no keychain, only the address in the preferences, nothing run in or read from a page
  local bad
  bad="$(grep -nE 'SecItem(Add|Update|CopyMatching|Delete)|kSecClass|WKUserScript|addUserScript|addScriptMessageHandler|WKScriptMessageHandler|customUserAgent|applicationNameForUserAgent|evaluateJavaScript|callAsyncJavaScript' "$src"/*.swift || true)"
  [[ -z "$bad" ]] || fail "the shell's sources call what REQ-APP-04/05 forbid: $bad"
  bad="$(grep -nE '(defaults|UserDefaults[^)]*\))\.set\(' "$src"/*.swift | grep -v 'forKey: Shell\.originKey)' || true)"
  [[ -z "$bad" ]] || fail "the shell stores a preference other than the address: $bad"

  # 3. no package: no Swift package reference or package product in the project
  if grep -Eq 'XCRemoteSwiftPackageReference|XCLocalSwiftPackageReference|XCSwiftPackageProductDependency|packageReferences|packageProductDependencies' "$pbx"; then
    fail "$pbx references a package: Apple's frameworks only (ADR-011 point 1)"
  fi

  # 4. a release build comes from a tag apps-vYEAR.MONTH.BUILD-candidate.N naming its version and build field
  if [[ "$release" == --release ]]; then
    local tag
    tag="$(git -C "$apple" tag --points-at HEAD | python3 "$names" shell-tag)" || fail "a release build needs the commit checked out to carry a tag apps-vYEAR.MONTH.BUILD-candidate.N"
    git -C "$apple" tag -l 'apps-v*' > "$work/published"
    check_version "$plist" "$tag" "$work/published"
    [[ -z "$(git -C "$apple" status --porcelain -- .)" ]] || fail "app/apple has changes not in the tagged commit"
  fi
  echo "check_build: OK $platform $(basename "$app"): no App Transport Security key, entitlements [${keys//$'\n'/ }], no package"
}

# check_version <Info.plist> <tag> <published tags file> [<build clock, ISO>]: the tag passes the name check against the published
# tags, the shown version is its YEAR.MONTH.BUILD and the build field its BUILD.N. The output of shell-version must be exactly the
# two settings; its errors are read apart from it (ver01-review-lows N-6).
check_version() {
  local plist="$1" tag="$2" published="$3" at="${4:-}" version build settings errors want_version want_build
  errors="$(mktemp "$work/errors.XXXXXX")"
  settings="$(python3 "$names" shell-version --tag "$tag" --published "$published" ${at:+--at "$at"} 2>"$errors")" \
    || fail "$(cat "$errors")"
  [[ "$settings" =~ ^MARKETING_VERSION=([0-9]+\.[0-9]+\.[0-9]+)\ CURRENT_PROJECT_VERSION=([0-9]+\.[0-9]+)$ ]] \
    || fail "[check-build:bad_settings] release_names.py shell-version printed '$settings', not MARKETING_VERSION=Y.M.B CURRENT_PROJECT_VERSION=B.N"
  want_version="${BASH_REMATCH[1]}"; want_build="${BASH_REMATCH[2]}"
  version="$(plutil -extract CFBundleShortVersionString raw -o - "$plist" 2>/dev/null || true)"
  build="$(plutil -extract CFBundleVersion raw -o - "$plist" 2>/dev/null || true)"
  [[ "$version" == "$want_version" ]] || fail "the build's version $version is not $want_version, the YEAR.MONTH.BUILD of tag $tag"
  [[ "$build" == "$want_build" ]] || fail "the build's build field $build is not $want_build, the BUILD.N of tag $tag"
}

self_test() {
  local tmp="$work/self-test"; mkdir "$tmp"
  # a minimal built macOS application and an iOS one, unsigned, from the project's own files
  mkdir -p "$tmp/mac.app/Contents" "$tmp/ios.app"
  printf '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>0.1.0</string></dict></plist>' > "$tmp/plist"
  cp "$tmp/plist" "$tmp/mac.app/Contents/Info.plist"; cp "$tmp/plist" "$tmp/ios.app/Info.plist"
  cp "$project" "$tmp/project.pbxproj"; cp "$entitlements_file" "$tmp/ents"; cp -R "$apple/Shell" "$tmp/src"
  expect_ok() { ( check "$@" ) >/dev/null 2>&1 || { echo "self-test: the clean case failed: $*" >&2; ( check "$@" ) ; exit 1; }; }
  expect_fail() { local why="$1"; shift; if ( check "$@" ) >/dev/null 2>&1; then echo "self-test: let through: $why" >&2; exit 1; fi; }
  expect_ok "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents" "$tmp/src"
  expect_ok "$tmp/ios.app" "$tmp/project.pbxproj" "$tmp/ents" "$tmp/src"
  # an App Transport Security exception
  for app in mac.app/Contents ios.app; do
    cp "$tmp/plist" "$tmp/$app/Info.plist"; plutil -insert NSAppTransportSecurity -json '{"NSAllowsArbitraryLoads":true}' "$tmp/$app/Info.plist"
    expect_fail "ATS exception in $app" "$tmp/${app%%/*}" "$tmp/project.pbxproj" "$tmp/ents" "$tmp/src"
    cp "$tmp/plist" "$tmp/$app/Info.plist"
  done
  # an extra entitlement, and a missing sandbox, on macOS
  cp "$tmp/ents" "$tmp/ents.extra"; /usr/libexec/PlistBuddy -c "Add :com.apple.security.network.server bool true" "$tmp/ents.extra"
  expect_fail "extra entitlement" "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents.extra" "$tmp/src"
  cp "$tmp/ents" "$tmp/ents.nosandbox"; /usr/libexec/PlistBuddy -c "Delete :com.apple.security.app-sandbox" "$tmp/ents.nosandbox"
  expect_fail "no sandbox" "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents.nosandbox" "$tmp/src"
  # a package reference
  sed 's#/\* Begin PBXProject section \*/#/* Begin XCRemoteSwiftPackageReference section */ /* End XCRemoteSwiftPackageReference section */\n&#' "$tmp/project.pbxproj" > "$tmp/project.pkg"
  expect_fail "package reference" "$tmp/mac.app" "$tmp/project.pkg" "$tmp/ents" "$tmp/src"
  # the sandbox entitlement present but false
  cp "$tmp/ents" "$tmp/ents.false"; /usr/libexec/PlistBuddy -c "Set :com.apple.security.app-sandbox false" "$tmp/ents.false"
  expect_fail "sandbox false" "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents.false" "$tmp/src"
  # each forbidden call or preference seeded into a copy of the sources
  local seed
  for seed in 'SecItemAdd(q as CFDictionary, nil)' 'let s = WKUserScript(source: "", injectionTime: .atDocumentEnd, forMainFrameOnly: true)' \
              'webView.configuration.userContentController.addScriptMessageHandler(h, contentWorld: .page, name: "x")' \
              'webView.customUserAgent = "x"' 'webView.evaluateJavaScript("document.body.innerText")' 'defaults.set(token, forKey: "token")'; do
    rm -rf "$tmp/src.bad"; cp -R "$tmp/src" "$tmp/src.bad"; printf '\nfunc seeded() { %s }\n' "$seed" >> "$tmp/src.bad/ShellController.swift"
    expect_fail "source: $seed" "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents" "$tmp/src.bad"
  done
  # the version and build field against the tag (T-VER01-04)
  printf '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>2027.1.3</string><key>CFBundleVersion</key><string>3.2</string></dict></plist>' > "$tmp/v.plist"
  printf 'apps-v0.1.0\napps-v2027.1.2\napps-v2027.1.3-candidate.1\napps-v2027.1.3-candidate.2\n' > "$tmp/published"
  local at=2027-01-20T00:00:00+00:00
  ( check_version "$tmp/v.plist" apps-v2027.1.3-candidate.2 "$tmp/published" "$at" ) >/dev/null 2>&1 || { echo "self-test: the version check refused a matching build" >&2; exit 1; }
  for t in apps-v2027.1.3 apps-v2027.1.3-candidate.1 apps-v2027.1.4-candidate.2 apps-v2027.01.3-candidate.2 apps-v0.1.0; do
    if ( check_version "$tmp/v.plist" "$t" "$tmp/published" "$at" ) >/dev/null 2>&1; then echo "self-test: let through: version against $t" >&2; exit 1; fi
  done
  # L-5: the same tag once build 3 is released (apps-v2027.1.3 published) names a build already released
  { cat "$tmp/published"; echo apps-v2027.1.3; } > "$tmp/published.released"
  if ( check_version "$tmp/v.plist" apps-v2027.1.3-candidate.2 "$tmp/published.released" "$at" ) >/dev/null 2>&1; then echo "self-test: let through: a candidate of a released build" >&2; exit 1; fi
  plutil -replace CFBundleShortVersionString -string 2027.1.3-candidate.2 "$tmp/v.plist"
  if ( check_version "$tmp/v.plist" apps-v2027.1.3-candidate.2 "$tmp/published" "$at" ) >/dev/null 2>&1; then echo "self-test: let through: a candidate suffix in the version" >&2; exit 1; fi
  # N-6: output that is not exactly the two settings is refused, never cut into parts
  local real_names="$names"
  printf 'print("MARKETING_VERSION=2027.1.3 CURRENT_PROJECT_VERSION=3.2 EXTRA=1")\n' > "$tmp/names.py"
  plutil -replace CFBundleShortVersionString -string 2027.1.3 "$tmp/v.plist"
  names="$tmp/names.py"
  local why; why="$( ( check_version "$tmp/v.plist" apps-v2027.1.3-candidate.2 "$tmp/published" "$at" ) 2>&1 >/dev/null || true)"
  names="$real_names"
  [[ "$why" == *"[check-build:bad_settings] "* ]] || { echo "self-test: let through: shell-version output with more than the two settings: $why" >&2; exit 1; }
  # L-6: a refusal leaves no temporary file
  mkdir "$tmp/tmpdir"
  if TMPDIR="$tmp/tmpdir" "$here/check_build.sh" "$tmp/no.app" >/dev/null 2>&1; then echo "self-test: let through: no application" >&2; exit 1; fi
  [[ -z "$(ls -A "$tmp/tmpdir")" ]] || { echo "self-test: a refusal left a temporary file" >&2; exit 1; }
  # apps01-review-lows V2: --release refuses get-task-allow (a debug build's entitlement); without --release it passes. The refusal
  # is read from the message, since a release check without a tag fails in any case
  cp "$tmp/ents" "$tmp/ents.debug"; /usr/libexec/PlistBuddy -c "Add :com.apple.security.get-task-allow bool true" "$tmp/ents.debug"
  expect_ok "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents.debug" "$tmp/src"
  why="$( ( check "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents.debug" "$tmp/src" --release ) 2>&1 >/dev/null || true)"
  [[ "$why" == *"a release build carries get-task-allow = true"* ]] || { echo "self-test: --release let through get-task-allow: $why" >&2; exit 1; }
  # set_version.sh: both settings from the tag, its name checked; release_notes.sh: the operator-action line first
  local got
  got="$("$here/set_version.sh" --tag apps-v2027.1.3-candidate.2 --tags <(printf 'apps-v0.1.0
apps-v2027.1.2
apps-v2027.1.3-candidate.1
') --at 2027-01-20T00:00:00+00:00)"
  [[ "$got" == "MARKETING_VERSION=2027.1.3 CURRENT_PROJECT_VERSION=3.2" ]] || { echo "self-test: set_version printed $got" >&2; exit 1; }
  # apps-v2027.1.3-candidate.2 with no published candidate 1: the number is not the next one (T-STATE02-07)
  for bad in "apps-v2027.1.4-candidate.1" "apps-v2027.1.3-candidate.2" "apps-v2027.2.3-candidate.1" "apps-v2027.1.3"; do
    if "$here/set_version.sh" --tag "$bad" --tags <(printf 'apps-v2027.1.2
') --at 2027-01-20T00:00:00+00:00 >/dev/null 2>&1; then
      echo "self-test: set_version let through $bad" >&2; exit 1; fi
  done
  printf 'Operator action: none; the shell only changes its icon.

What changed.
' > "$tmp/msg"
  "$here/release_notes.sh" "$tmp/notes" --message "$tmp/msg" >/dev/null
  # a candidate retried on the same commit: the newest build's highest candidate is the one taken
  [[ "$(printf 'apps-v2027.1.3-candidate.1\napps-v2027.1.3-candidate.2\napps-v2027.1.2\nkit-v2027.1.9\n' | python3 "$names" shell-tag)" == apps-v2027.1.3-candidate.2 ]] \
    || { echo "self-test: shell-tag did not take the retried candidate" >&2; exit 1; }
  [[ "$(head -n 1 "$tmp/notes/release-notes.md")" == "Operator action: none; the shell only changes its icon." && \
     "$(head -n 1 "$tmp/notes/what-to-test.txt")" == "Operator action: none; the shell only changes its icon." ]] || { echo "self-test: the notes do not begin with the line" >&2; exit 1; }
  printf 'Shell 2027.1.3
Operator action: none
' > "$tmp/msg"
  if "$here/release_notes.sh" "$tmp/notes2" --message "$tmp/msg" >/dev/null 2>&1; then echo "self-test: release_notes let through a message without the line first" >&2; exit 1; fi
  echo "check_build: self-test OK (clean macOS and iOS pass; ATS exception, extra entitlement, missing or false sandbox, package reference, keychain call, user script, message handler, user agent, page script and a second preference fail; the version and build field match the tag, which passes the name check; --release refuses get-task-allow; set_version and release_notes)"
}

case "${1:-}" in
  --self-test) self_test ;;
  ""|-h|--help) sed -n '2,18p' "$0"; exit 2 ;;
  *) check "$1" "$project" "$entitlements_file" "$apple/Shell" "${2:-}" ;;
esac
