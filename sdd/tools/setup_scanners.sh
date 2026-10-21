#!/usr/bin/env bash
# One-time setup of the scanners the sdd gate runs (semgrep, gitleaks), at the exact versions it pins, so that
# sdd/tools/precheck.sh runs the whole gate on this machine (DEC-168). Installs into a per-user cache
# (SDD_TOOLS_CACHE, default ~/.cache/sdd): semgrep-<version>/ (a Python venv) and gitleaks-<version>/gitleaks;
# precheck.sh looks there when the commands are not on PATH. Nothing is installed system-wide and PATH is unchanged.
# gitleaks is checked against the release's checksums file, and on linux x64 also against the gate's own pin.
# Usage: sdd/tools/setup_scanners.sh   (re-running it skips what is already there)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
gate=.github/workflows/sdd-gate.yml
SEMGREP_VERSION="$(sed -n 's/^ *SEMGREP_VERSION: *\([0-9.]*\).*/\1/p' "$gate" | head -1)"
GITLEAKS_VERSION="$(sed -n 's/^ *GITLEAKS_VERSION: *\([0-9.]*\).*/\1/p' "$gate" | head -1)"
GITLEAKS_PIN="$(sed -n 's/^ *GITLEAKS_SHA256: *\([0-9a-f]*\).*/\1/p' "$gate" | head -1)"   # the gate's linux_x64 tarball
cache="${SDD_TOOLS_CACHE:-$HOME/.cache/sdd}"; mkdir -p "$cache"
sha256() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }

sem="$cache/semgrep-$SEMGREP_VERSION"
if [ -f "$sem/.complete" ]; then echo "semgrep $SEMGREP_VERSION: already in $sem"
else   # a venv cannot be moved once made, so it is built in place and marked complete at the end
  echo "semgrep $SEMGREP_VERSION: installing into $sem"
  rm -rf "$sem"; python3 -m venv "$sem"
  PIP_DISABLE_PIP_VERSION_CHECK=1 "$sem/bin/pip" install -q "semgrep==$SEMGREP_VERSION"
  touch "$sem/.complete"
fi

leaks="$cache/gitleaks-$GITLEAKS_VERSION"
if [ -x "$leaks/gitleaks" ]; then echo "gitleaks $GITLEAKS_VERSION: already in $leaks"
else
  case "$(uname -s)-$(uname -m)" in
    Linux-x86_64) plat=linux_x64 ;; Linux-aarch64|Linux-arm64) plat=linux_arm64 ;;
    Darwin-x86_64) plat=darwin_x64 ;; Darwin-arm64) plat=darwin_arm64 ;;
    *) echo "gitleaks: no release for $(uname -s)-$(uname -m); install gitleaks $GITLEAKS_VERSION yourself"; exit 1 ;;
  esac
  f="gitleaks_${GITLEAKS_VERSION}_${plat}.tar.gz"; url="https://github.com/gitleaks/gitleaks/releases/download/v${GITLEAKS_VERSION}"
  tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
  curl -sSfL -o "$tmp/$f" "$url/$f"; curl -sSfL -o "$tmp/sums" "$url/gitleaks_${GITLEAKS_VERSION}_checksums.txt"
  want="$(awk -v f="$f" '$2 == f {print $1}' "$tmp/sums")"; got="$(sha256 "$tmp/$f")"
  [ -n "$want" ] && [ "$got" = "$want" ] || { echo "gitleaks: $f does not match the release checksums"; exit 1; }
  if [ "$plat" = linux_x64 ] && [ "$got" != "$GITLEAKS_PIN" ]; then echo "gitleaks: $f does not match the gate's pin"; exit 1; fi
  mkdir -p "$tmp/x" && tar xzf "$tmp/$f" -C "$tmp/x" gitleaks
  rm -rf "$leaks"; mkdir -p "$leaks"; mv "$tmp/x/gitleaks" "$leaks/gitleaks"
  echo "gitleaks $GITLEAKS_VERSION: installed into $leaks (sha256 $got)"
fi
"$sem/bin/semgrep" --version >/dev/null && "$leaks/gitleaks" version >/dev/null && echo "both run; sdd/tools/precheck.sh will find them"
