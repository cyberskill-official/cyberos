#!/usr/bin/env bash
# One-time setup of the scanners the sdd gate runs (semgrep, gitleaks), at the exact versions it pins, so that
# sdd/tools/precheck.sh runs the whole gate on this machine (DEC-168). Installs into a per-user cache
# (SDD_TOOLS_CACHE, default ~/.cache/sdd): semgrep-<version>/ (a Python venv) and gitleaks-<version>/gitleaks;
# precheck.sh looks there before PATH. Nothing is installed system-wide and PATH is unchanged.
# Trust: a gitleaks download must match the SHA-256 pinned below for its platform (linux x64: the gate's own
# GITLEAKS_SHA256), not only the release's checksums file, so a release swapped together with its checksums is refused;
# a platform or version with no pin is refused (#326 review M-1). semgrep comes from PyPI over HTTPS at the pinned
# version, as the gate installs it. A cached tool counts only if it runs and reports the pinned version (review L-1).
# Usage: sdd/tools/setup_scanners.sh   (re-running it keeps what is already correct)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
gate=.github/workflows/sdd-gate.yml
SEMGREP_VERSION="$(sed -n 's/^ *SEMGREP_VERSION: *\([0-9.]*\).*/\1/p' "$gate" | head -1)"
GITLEAKS_VERSION="$(sed -n 's/^ *GITLEAKS_VERSION: *\([0-9.]*\).*/\1/p' "$gate" | head -1)"
GATE_PIN="$(sed -n 's/^ *GITLEAKS_SHA256: *\([0-9a-f]*\).*/\1/p' "$gate" | head -1)"   # the gate's linux_x64 tarball
pin() {   # <version> <platform>: the pinned SHA-256 of that release tarball, or nothing (refused). Update with the gate.
  case "$1 $2" in
    "$GITLEAKS_VERSION linux_x64") echo "$GATE_PIN" ;;
    "8.30.1 darwin_arm64") echo b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
    "8.30.1 darwin_x64")   echo dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709 ;;
    "8.30.1 linux_arm64")  echo e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080 ;;
  esac
}
cache="${SDD_TOOLS_CACHE:-$HOME/.cache/sdd}"; mkdir -p "$cache"
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
runs_as() { "$1" "${@:3}" 2>/dev/null | grep -Eo '[0-9]+\.[0-9]+\.[0-9]+' | head -1 | grep -qx "$2"; }   # <cmd> <version> <args…>

sem="$cache/semgrep-$SEMGREP_VERSION"
if [ -x "$sem/bin/semgrep" ] && runs_as "$sem/bin/semgrep" "$SEMGREP_VERSION" --version; then echo "semgrep $SEMGREP_VERSION: already in $sem"
else   # a venv cannot be moved once made, so it is built in place; a broken or wrong one is replaced
  echo "semgrep $SEMGREP_VERSION: installing into $sem"
  rm -rf "$sem"; python3 -m venv "$sem"
  PIP_DISABLE_PIP_VERSION_CHECK=1 "$sem/bin/pip" install -q "semgrep==$SEMGREP_VERSION"
  runs_as "$sem/bin/semgrep" "$SEMGREP_VERSION" --version || { echo "semgrep: the installed one does not report $SEMGREP_VERSION"; exit 1; }
fi

leaks="$cache/gitleaks-$GITLEAKS_VERSION"
if [ -x "$leaks/gitleaks" ] && runs_as "$leaks/gitleaks" "$GITLEAKS_VERSION" version; then echo "gitleaks $GITLEAKS_VERSION: already in $leaks"
else
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) plat=linux_x64 ;; Linux-aarch64|Linux-arm64) plat=linux_arm64 ;;
    Darwin-x86_64) plat=darwin_x64 ;; Darwin-arm64) plat=darwin_arm64 ;;
    *) plat="$(uname -s)-$(uname -m)" ;;
  esac
  want="$(pin "$GITLEAKS_VERSION" "$plat")"
  [ -n "$want" ] || { echo "gitleaks: no pinned SHA-256 for $GITLEAKS_VERSION on $plat in sdd/tools/setup_scanners.sh; add it from a verified source, or install gitleaks $GITLEAKS_VERSION yourself"; exit 1; }
  f="gitleaks_${GITLEAKS_VERSION}_${plat}.tar.gz"
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  curl -sSfL --proto '=https' -o "$tmp/$f" "https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}/$f"
  got="$(sha256 "$tmp/$f")"
  [ "$got" = "$want" ] || { echo "gitleaks: $f has SHA-256 $got, not the pinned $want: refused"; exit 1; }
  mkdir -p "$tmp/x" && tar xzf "$tmp/$f" -C "$tmp/x" gitleaks
  rm -rf "$leaks"; mkdir -p "$leaks"; mv "$tmp/x/gitleaks" "$leaks/gitleaks"
  runs_as "$leaks/gitleaks" "$GITLEAKS_VERSION" version || { echo "gitleaks: the installed one does not report $GITLEAKS_VERSION"; exit 1; }
  echo "gitleaks $GITLEAKS_VERSION: installed into $leaks (sha256 $got, pinned)"
fi
echo "both run at the gate's versions; sdd/tools/precheck.sh will find them"
