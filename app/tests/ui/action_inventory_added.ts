// The requests the screens send that work packages added after the UX round, each with its task: the stored inventory
// (action_inventory.before.txt) stays as it was stored. Read by tests/ui/action_inventory.test.ts and e2e/walk_main.smoke.spec.ts.
export const ADDED_SINCE = [
  "DELETE /api/v1/admin/profiles/:param/organization-key", "POST /api/v1/admin/profiles/:param/organization-key",   // T-KEYS01-02 (REQ-KEY-04)
  "POST /api/v1/admin/profiles/:param/member-keys",   // T-KEYS01-02 (REQ-KEY-02)
  "DELETE /api/v1/admin/users/:param/admission", "DELETE /api/v1/admin/profiles/:param/member-keys/:param",   // T-KEYS01-06 (REQ-KEY-09, REQ-KEY-10)
  "DELETE /api/v1/keys", "POST /api/v1/keys",   // T-KEYS01-03 (REQ-KEY-03)
  "PUT /api/v1/admin/separation",   // T-TEAM01-01 (REQ-TEAM-07)
  "POST /api/v1/revisions/:param/independent-reviews", "POST /api/v1/submissions/:param/independent-reviews",   // T-TEAM01-02 (REQ-TEAM-05)
  "DELETE /api/v1/admin/projects/:param/members/:param",   // T-TEAM01-05 (REQ-TEAM-08)
  "GET /api/v1/me/turn",   // T-DAY01-04 (REQ-DAY-04, the count's read; REQ-DAY-12)
  "PUT /api/v1/me/notices",   // T-DAY01-05 (REQ-DAY-05)
  "DELETE /api/v1/account/keys", "POST /api/v1/account/notices-off",   // T-STATE02-05 (REQ-MOD-02, AC-100)
  "PUT /api/v1/admin/modules/:param",   // T-MOD01-02 (REQ-MOD-03)
  "POST /api/v1/admin/identities", "POST /api/v1/admin/identities/:param/credentials", "POST /api/v1/admin/identities/:param/retirement",   // T-GOD02-02 (REQ-GOD-02)
  "POST /api/v1/god/acts/:param/approval", "POST /api/v1/god/acts/:param/cancellation",   // T-GOD02-03 (REQ-GOD-04)
  "GET /api/v1/god/record/export",   // T-GOD02-06 (REQ-GOD-07 and REQ-GOD-08, the GOD record export on /god)
  "POST /api/v1/admin/identities/:param/answerable",   // T-GOD02-09 (REQ-GOD-02, another answerable person; revision v0.26.8)
  "POST /api/v1/god/direction-tokens/:param/revocation",   // T-GOD02-09 (REQ-GOD-09, the token's person or S revokes a token)
  "POST /api/v1/god/record/corrections",   // T-GOD02-09 (REQ-GOD-06, S corrects a GOD record entry by a new entry)
  "POST /api/v1/requests/:param/grant", "POST /api/v1/requests/:param/decline", "POST /api/v1/requests/:param/withdrawal",   // T-AGT01-03 (REQ-INB-01, REQ-INB-03)
  "PUT /api/v1/admin/update-check",   // T-ENT01-04 (REQ-UPD-01, the owner's switch of the update check)
  "PUT /api/v1/admin/entitlement/fetch",   // T-ENT01-03 (REQ-UPD-02, S's switch of the entitlement fetch)
  "PUT /api/v1/admin/remote-mcp",   // T-CH01-05 (REQ-CH-04, S's switch of remote MCP)
  "POST /api/v1/runners", "POST /api/v1/runners/:param/stop", "POST /api/v1/runners/:param/stop/clearance",   // T-RUN01-02 (REQ-RUN-03, REQ-RUN-04, REQ-RUN-07)
  "POST /api/v1/work-items", "POST /api/v1/work-items/:param/stop",   // T-RUN01-02 (REQ-RUN-07)
  "GET /api/v1/notes/preview", "POST /api/v1/notes", "POST /api/v1/notes/send", "PUT /api/v1/notes/:param",   // T-NOTE01-01 (REQ-NOTE-01, REQ-NOTE-02)
  "GET /api/v1/exports", "FETCH GET {url}",   // T-ENT01-07 (REQ-EXP-02): the next pages of a complete archive, and each attached file by its short link
];
/** The requests of the stored inventory that no screen sends now, each with its rule. */
export const REMOVED_SINCE = [
  "POST /api/v1/admin/owner/recovery/cancel",   // REQ-DIST-15: only the operator's command on the server stops an owner recovery
];
