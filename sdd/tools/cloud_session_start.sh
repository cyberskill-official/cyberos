#!/bin/bash
# SessionStart hook (.claude/settings.json): prepares a cloud Claude Code session (DEC-078, DEC-081, sdd/plan/ops/cloud-sessions.md).
# Exits at once outside the cloud, so local sessions are untouched. Never fails the session: every step ends in `|| true`.
[ "$CLAUDE_CODE_REMOTE" = "true" ] || exit 0
# Full history and tags, so status.py sees the custody tags and every commit the ledger cites (cloud clones are
# shallow and tagless: 24 false ledger failures on arrival, PRG-310).
if [ "$(git -C "$CLAUDE_PROJECT_DIR" rev-parse --is-shallow-repository 2>/dev/null)" = "true" ]; then
  git -C "$CLAUDE_PROJECT_DIR" fetch --quiet --unshallow --tags origin >/tmp/cloud-git-fetch.log 2>&1 || echo "cloud_session_start: git fetch --unshallow failed, see /tmp/cloud-git-fetch.log"
else
  git -C "$CLAUDE_PROJECT_DIR" fetch --quiet --tags origin >/tmp/cloud-git-fetch.log 2>&1 || echo "cloud_session_start: git fetch --tags failed, see /tmp/cloud-git-fetch.log"
fi
cd "$CLAUDE_PROJECT_DIR/app" 2>/dev/null || exit 0
# Install exactly the lockfile when node_modules is missing or older than it (the stale-node_modules failure of PRG-291).
if [ ! -f node_modules/.package-lock.json ] || [ package-lock.json -nt node_modules/.package-lock.json ]; then
  npm ci --no-audit --no-fund >/tmp/cloud-npm-ci.log 2>&1 || echo "cloud_session_start: npm ci failed, see /tmp/cloud-npm-ci.log"
fi
# Timestamps come from the clock in Asia/Saigon time (AGENTS.md, LSN-017); the VM has no TZ set.
echo "cloud_session_start: node $(node --version 2>/dev/null), supabase $(supabase --version 2>/dev/null || echo 'not installed'), now $(TZ=Asia/Ho_Chi_Minh date '+%Y-%m-%d %H:%M %z' 2>/dev/null || date -u -d '+7 hours' '+%Y-%m-%d %H:%M +07')"
exit 0
