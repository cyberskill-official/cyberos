#!/usr/bin/env bash
# T-APPS01-03 build check (spec section 20 REQ-APP-05, AC-76 build part; ADR-011 points 1, 5 and 6; plan section 18 "What the shell
# may not do"). Reads a built application's Info.plist, its signed entitlements (or, unsigned, the project's entitlements file) and
# the project file, and fails on:
#   - an App Transport Security key in Info.plist (ATS keeps its default, no exception);
#   - an entitlement beyond ADR-011 point 6: macOS the App Sandbox, outgoing network connections and user-selected files read-write;
#     iOS none; on both, only the ones code signing itself adds (application and team identifier, get-task-allow in a debug build,
#     the keychain access group Xcode derives from the identifier);
#   - a Swift package reference or package product in the project file (Apple's frameworks only).
# With --release it also requires the commit checked out to carry a tag apps-v<semver> equal to the build's version.
#
#   app/apple/scripts/check_build.sh <path to CyberOSSDD.app> [--release]
#   app/apple/scripts/check_build.sh --self-test      seeds each refusal into a copy and fails if the check lets one through
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
apple="$(cd "$here/.." && pwd)"
project="$apple/CyberOSSDD.xcodeproj/project.pbxproj"
entitlements_file="$apple/CyberOSSDD.entitlements"

MACOS_ALLOWED="com.apple.security.app-sandbox com.apple.security.network.client com.apple.security.files.user-selected.read-write"
SIGNING_ADDED="application-identifier com.apple.application-identifier com.apple.developer.team-identifier get-task-allow com.apple.security.get-task-allow keychain-access-groups"

fail() { echo "check_build: FAIL: $*" >&2; exit 1; }

# check <app> <project.pbxproj> <entitlements file> [--release]
check() {
  local app="$1" pbx="$2" ents="$3" release="${4:-}"
  local plist platform
  if [[ -f "$app/Contents/Info.plist" ]]; then plist="$app/Contents/Info.plist"; platform=macos
  elif [[ -f "$app/Info.plist" ]]; then plist="$app/Info.plist"; platform=ios
  else fail "$app has no Info.plist (not a built application)"; fi

  # 1. App Transport Security: no key at all
  if plutil -extract NSAppTransportSecurity raw -o - "$plist" >/dev/null 2>&1 || plutil -p "$plist" | grep -q '"NSAppTransportSecurity"'; then
    fail "$plist has NSAppTransportSecurity: App Transport Security keeps its default, with no exception (ADR-011 point 5)"
  fi

  # 2. entitlements: the signed ones, else (unsigned build) the project's file for macOS
  local xml keys allowed k
  if xml="$(codesign -d --entitlements :- "$app" 2>/dev/null)" && [[ -n "$xml" ]]; then :;
  elif [[ "$platform" == macos ]]; then xml="$(cat "$ents")";
  else xml=""; fi
  keys=""
  if [[ -n "$xml" ]]; then
    keys="$(printf '%s' "$xml" | plutil -convert json -o - - | /usr/bin/python3 -c 'import json,sys; print("\n".join(sorted(json.load(sys.stdin))))')"
  fi
  allowed="$SIGNING_ADDED"; [[ "$platform" == macos ]] && allowed="$allowed $MACOS_ALLOWED"
  for k in $keys; do
    [[ " $allowed " == *" $k "* ]] || fail "entitlement $k is not allowed on $platform (ADR-011 point 6)"
  done
  if [[ "$platform" == macos ]]; then
    for k in $MACOS_ALLOWED; do [[ $'\n'"$keys"$'\n' == *$'\n'"$k"$'\n'* ]] || fail "the macOS build lacks $k (ADR-011 point 6)"; done
  fi

  # 3. no package: no Swift package reference or package product in the project
  if grep -Eq 'XCRemoteSwiftPackageReference|XCLocalSwiftPackageReference|XCSwiftPackageProductDependency|packageReferences|packageProductDependencies' "$pbx"; then
    fail "$pbx references a package: Apple's frameworks only (ADR-011 point 1)"
  fi

  # 4. a release build comes from a tag apps-v<semver> equal to its version
  if [[ "$release" == --release ]]; then
    local version tag
    version="$(plutil -extract CFBundleShortVersionString raw -o - "$plist")"
    tag="$(git -C "$apple" tag --points-at HEAD | grep -E '^apps-v[0-9]+\.[0-9]+\.[0-9]+$' || true)"
    [[ -n "$tag" ]] || fail "a release build needs the commit checked out to carry a tag apps-v<semver>"
    [[ "$tag" == "apps-v$version" ]] || fail "tag $tag does not name the build's version $version"
    [[ -z "$(git -C "$apple" status --porcelain -- .)" ]] || fail "app/apple has changes not in the tagged commit"
  fi
  echo "check_build: OK $platform $(basename "$app"): no App Transport Security key, entitlements [${keys//$'\n'/ }], no package"
}

self_test() {
  local tmp; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' RETURN
  # a minimal built macOS application and an iOS one, unsigned, from the project's own files
  mkdir -p "$tmp/mac.app/Contents" "$tmp/ios.app"
  printf '<?xml version="1.0" encoding="UTF-8"?><plist version="1.0"><dict><key>CFBundleShortVersionString</key><string>0.1.0</string></dict></plist>' > "$tmp/plist"
  cp "$tmp/plist" "$tmp/mac.app/Contents/Info.plist"; cp "$tmp/plist" "$tmp/ios.app/Info.plist"
  cp "$project" "$tmp/project.pbxproj"; cp "$entitlements_file" "$tmp/ents"
  expect_ok() { ( check "$@" ) >/dev/null 2>&1 || { echo "self-test: the clean case failed: $*" >&2; ( check "$@" ) ; exit 1; }; }
  expect_fail() { local why="$1"; shift; if ( check "$@" ) >/dev/null 2>&1; then echo "self-test: let through: $why" >&2; exit 1; fi; }
  expect_ok "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents"
  expect_ok "$tmp/ios.app" "$tmp/project.pbxproj" "$tmp/ents"
  # an App Transport Security exception
  for app in mac.app/Contents ios.app; do
    cp "$tmp/plist" "$tmp/$app/Info.plist"; plutil -insert NSAppTransportSecurity -json '{"NSAllowsArbitraryLoads":true}' "$tmp/$app/Info.plist"
    expect_fail "ATS exception in $app" "$tmp/${app%%/*}" "$tmp/project.pbxproj" "$tmp/ents"
    cp "$tmp/plist" "$tmp/$app/Info.plist"
  done
  # an extra entitlement, and a missing sandbox, on macOS
  cp "$tmp/ents" "$tmp/ents.extra"; /usr/libexec/PlistBuddy -c "Add :com.apple.security.network.server bool true" "$tmp/ents.extra"
  expect_fail "extra entitlement" "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents.extra"
  cp "$tmp/ents" "$tmp/ents.nosandbox"; /usr/libexec/PlistBuddy -c "Delete :com.apple.security.app-sandbox" "$tmp/ents.nosandbox"
  expect_fail "no sandbox" "$tmp/mac.app" "$tmp/project.pbxproj" "$tmp/ents.nosandbox"
  # a package reference
  sed 's#/\* Begin PBXProject section \*/#/* Begin XCRemoteSwiftPackageReference section */ /* End XCRemoteSwiftPackageReference section */\n&#' "$tmp/project.pbxproj" > "$tmp/project.pkg"
  expect_fail "package reference" "$tmp/mac.app" "$tmp/project.pkg" "$tmp/ents"
  echo "check_build: self-test OK (clean macOS and iOS pass; ATS exception, extra entitlement, missing sandbox and package reference fail)"
}

case "${1:-}" in
  --self-test) self_test ;;
  ""|-h|--help) sed -n '2,14p' "$0"; exit 2 ;;
  *) check "$1" "$project" "$entitlements_file" "${2:-}" ;;
esac
